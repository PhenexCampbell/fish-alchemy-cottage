// 2027-01-01 方案④：地图编辑器「校验 → 应用」接口测试。
// 全程用环境变量指到临时目录（草稿 / 报告 / places / combat / region / 备份），
// 绝不碰线上 state/ 与真实 src/core/*.mjs。最后再断言真实文件一个字节没变。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { makeServer } from "../src/server.mjs";
import { Store } from "../src/core/store.mjs";
import { removeTestDirectory } from "./helpers.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REAL = {
  draft: path.join(ROOT, "state", "map-drafts.json"),
  report: path.join(ROOT, "state", "apply-map-report.json"),
  places: path.join(ROOT, "src", "core", "places.mjs"),
  combat: path.join(ROOT, "src", "core", "combat.mjs"),
  region: path.join(ROOT, "src", "core", "region.mjs"),
};
const ENV_KEYS = ["MAP_DRAFT_FILE", "MAP_REPORT_FILE", "MAP_PLACES_FILE", "MAP_COMBAT_FILE", "MAP_REGION_FILE", "MAP_BACKUP_DIR"];
const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");

async function setupTmp() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fatfish-mapapply-"));
  for (const [name, src] of [["places.mjs", REAL.places], ["combat.mjs", REAL.combat], ["region.mjs", REAL.region]]) {
    fs.copyFileSync(src, path.join(tmp, name));
  }
  // 源码包里不含私人草稿 state/map-drafts.json：不存在时用 PLACES 合成一份最小草稿
  let draft;
  if (fs.existsSync(REAL.draft)) {
    draft = JSON.parse(fs.readFileSync(REAL.draft, "utf8"));
  } else {
    const { PLACES } = await import("../src/core/places.mjs");
    const salinList = PLACES.filter((p) => String(p.id || "").length).slice(0, 6);
    // 按真实草稿结构（字段与 apply-map.mjs 对齐）
    const mkRow = (pl) => {
      const copy = {};
      for (const k of ["id","label","tier","terrain","env","min","max","battles","boss","danger","x","y","own","safe","bossEnemy","wantElements","wantKinds","wantExts","wantFamilies"]) {
        if (pl[k] !== undefined) copy[k] = pl[k];
      }
      return copy;
    };
    // 用编辑器同源的数据结构（直接读 src/map-apply.mjs 或 apply-map 使用的草稿行键）
    const allList = ["meadow","forest","backhill","barn","redcliff"].map((id) => PLACES.find((p) => p.id === id)).filter(Boolean);
    const rows = allList.map(mkRow);
    draft = { cities: { salin: rows }, baseline: { salin: JSON.parse(JSON.stringify(rows)) } };
  }
  // 只留 salin 一座城，省得校验整份 21 城草稿 —— 被测点：salin/meadow。
  const salin = draft.cities.salin;
  assert.ok(Array.isArray(salin), "线上草稿里应有 salin 城");
  const meadow = salin.find((s) => s.id === "meadow");
  assert.ok(meadow, "salin 应有 meadow");
  const base = JSON.parse(JSON.stringify(draft));
  base.cities = { salin };
  base.baseline = { salin: (draft.baseline && draft.baseline.salin) || [] };
  base.touched = { "salin/meadow": ["boss"] };
  fs.writeFileSync(path.join(tmp, "drafts.json"), JSON.stringify(base, null, 1), "utf8");
  return { tmp, draft: base, meadow };
}

function writeDraft(tmp, draft) {
  fs.writeFileSync(path.join(tmp, "drafts.json"), JSON.stringify(draft, null, 1), "utf8");
}

async function withServer(env, fn) {
  const saved = {};
  for (const k of ENV_KEYS) saved[k] = process.env[k];
  for (const k of ENV_KEYS) delete process.env[k];
  Object.assign(process.env, env);
  const store = new Store();
  const { server } = makeServer({ allowedOrigins: ["http://test.local"] }, { store });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + server.address().port;
  const post = (p, body = {}, origin = "http://test.local") =>
    fetch(base + p, {
      method: "POST",
      headers: { "content-type": "application/json", ...(origin ? { origin } : {}) },
      body: JSON.stringify(body),
    });
  try {
    return await fn({ base, post });
  } finally {
    await new Promise((r) => server.close(r));
    store.close();
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
}

test("map-apply-check：0 错误 → 返回 plan/摘要，只校验不写源码；apply 写回临时副本并 verify 0 差异", async () => {
  const realBefore = Object.fromEntries(Object.entries(REAL).filter(([, f]) => fs.existsSync(f)).map(([k, f]) => [k, sha(f)]));
  const { tmp, draft, meadow } = await setupTmp();
  const env = {
    MAP_DRAFT_FILE: path.join(tmp, "drafts.json"),
    MAP_REPORT_FILE: path.join(tmp, "report.json"),
    MAP_PLACES_FILE: path.join(tmp, "places.mjs"),
    MAP_COMBAT_FILE: path.join(tmp, "combat.mjs"),
    MAP_REGION_FILE: path.join(tmp, "region.mjs"),
    MAP_BACKUP_DIR: path.join(tmp, "backup"),
  };
  try {
    // 在草稿里把 meadow 的 boss 反过来（并记 touched），基线/源码都还是原值 → 纯用户改动，无冲突。
    const baseBoss = !!(draft.baseline.salin.find((s) => s.id === "meadow") || {}).boss;
    meadow.boss = !baseBoss;
    writeDraft(tmp, draft);
    const placesBefore = sha(path.join(tmp, "places.mjs"));

    await withServer(env, async ({ post }) => {
      const r = await post("/api/map-apply-check");
      assert.equal(r.status, 200);
      const res = await r.json();
      assert.equal(res.ok, true, JSON.stringify(res).slice(0, 300));
      assert.equal(res.ready, true);
      assert.equal(res.counts.errors, 0);
      assert.equal(res.counts.conflicts, 0);
      assert.ok(res.counts.plan >= 1, "应至少 1 处要写回");
      const spot = res.plan.find((p) => p.key === "salin/meadow");
      assert.ok(spot, "plan 里应有 salin/meadow");
      const f = spot.fields.find((x) => x.field === "boss");
      assert.ok(f && f.from === baseBoss && f.to === !baseBoss, "boss 字段改前→改后应正确");
      assert.ok(f.fieldLabel.includes("boss"));
      assert.ok(fs.existsSync(env.MAP_REPORT_FILE), "校验应写出报告到临时报告路径");
      // 校验不写源码
      assert.equal(sha(path.join(tmp, "places.mjs")), placesBefore, "check 不能改 places 副本");
      assert.equal(fs.existsSync(path.join(tmp, "places.bak-")), false);

      // 应用到临时副本
      const ar = await post("/api/map-apply");
      assert.equal(ar.status, 200);
      const a = await ar.json();
      assert.equal(a.ok, true, JSON.stringify(a).slice(0, 300));
      assert.equal(a.applied, true);
      assert.equal(a.verify.ok, true);
      assert.equal(a.verify.diff, 0, "verify 复查应为 0 差异");
      assert.equal(a.restartRequired, true);
      assert.ok(a.backups.some((b) => b.role === "places" && fs.existsSync(b.to)), "应备份 places 到临时备份目录");
      const written = fs.readFileSync(path.join(tmp, "places.mjs"), "utf8");
      const idx = written.indexOf('id: "meadow"');
      assert.ok(idx >= 0);
      const blk = written.slice(idx, idx + 900);
      assert.ok(new RegExp("boss:\\s*" + (!baseBoss)).test(blk), "临时 places 应写入 boss 新值");
    });

    // 真实文件全程没动
    for (const [k, f] of Object.entries(REAL).filter(([k]) => realBefore[k])) assert.equal(sha(f), realBefore[k], "真实文件被改了：" + k);
  } finally {
    removeTestDirectory(tmp);
  }
});

test("map-apply：冲突（基线≠源码且草稿≠源码）被拦下，不写任何文件", async () => {
  const { tmp, draft, meadow } = await setupTmp();
  const env = {
    MAP_DRAFT_FILE: path.join(tmp, "drafts.json"),
    MAP_REPORT_FILE: path.join(tmp, "report.json"),
    MAP_PLACES_FILE: path.join(tmp, "places.mjs"),
    MAP_COMBAT_FILE: path.join(tmp, "combat.mjs"),
    MAP_REGION_FILE: path.join(tmp, "region.mjs"),
    MAP_BACKUP_DIR: path.join(tmp, "backup"),
  };
  try {
    // 制造冲突：基线里 boss 与当前源码不同（模拟「保存草稿之后源码也改过同一字段」）。
    const baseSpot = draft.baseline.salin.find((s) => s.id === "meadow");
    const srcBoss = !!meadow.boss;
    baseSpot.boss = !srcBoss; // 基线 ≠ 源码
    meadow.boss = !srcBoss; // 草稿 = 基线方向（≠源码）
    writeDraft(tmp, draft);
    const placesBefore = sha(path.join(tmp, "places.mjs"));

    await withServer(env, async ({ post }) => {
      const r = await post("/api/map-apply-check");
      const res = await r.json();
      assert.equal(res.ok, true);
      assert.equal(res.ready, false, "有冲突时 ready 必须 false");
      assert.ok(res.counts.conflicts >= 1, "应报出冲突数");
      assert.ok(res.conflicts.some((c) => c.id === "meadow" && c.field === "boss"), "冲突明细应包含 meadow.boss");
      assert.ok(typeof res.conflicts[0].reason === "string" && res.conflicts[0].reason.includes("两边都动过"));

      const ar = await post("/api/map-apply");
      assert.equal(ar.status, 409);
      const a = await ar.json();
      assert.equal(a.ok, false);
      assert.equal(a.applied, false);
      assert.ok(String(a.error).includes("冲突"), "应说明因冲突被拦");
      assert.equal(sha(path.join(tmp, "places.mjs")), placesBefore, "冲突时绝不能写 places");
      assert.equal(fs.existsSync(path.join(tmp, "backup")), false, "冲突时不应产生备份");
    });
  } finally {
    removeTestDirectory(tmp);
  }
});

test("map-apply：校验错误被拦下不写文件；非白名单 Origin 被 403", async () => {
  const { tmp, draft, meadow } = await setupTmp();
  const env = {
    MAP_DRAFT_FILE: path.join(tmp, "drafts.json"),
    MAP_REPORT_FILE: path.join(tmp, "report.json"),
    MAP_PLACES_FILE: path.join(tmp, "places.mjs"),
    MAP_COMBAT_FILE: path.join(tmp, "combat.mjs"),
    MAP_REGION_FILE: path.join(tmp, "region.mjs"),
    MAP_BACKUP_DIR: path.join(tmp, "backup"),
  };
  try {
    meadow.tier = 9; // 非法：tier 必须是 1-6 的整数
    draft.touched = { "salin/meadow": ["tier"] };
    writeDraft(tmp, draft);
    const placesBefore = sha(path.join(tmp, "places.mjs"));

    await withServer(env, async ({ post }) => {
      const r = await post("/api/map-apply-check");
      const res = await r.json();
      assert.equal(res.ok, true, "脚本校验本身能跑完");
      assert.equal(res.ready, false);
      assert.ok(res.counts.errors >= 1);
      assert.ok(res.errors.some((e) => e.includes("tier")), "错误文案应指出 tier 非法");
      assert.equal(res.counts.conflicts, 0);

      const ar = await post("/api/map-apply");
      assert.equal(ar.status, 409);
      const a = await ar.json();
      assert.equal(a.ok, false);
      assert.equal(a.applied, false);
      assert.ok(String(a.error).includes("错误"));
      assert.equal(sha(path.join(tmp, "places.mjs")), placesBefore, "有错误时绝不能写 places");
      assert.equal(fs.existsSync(path.join(tmp, "backup")), false);

      // Origin 白名单：沿用 map-editor 一组接口的 originOK
      const evil = await post("/api/map-apply-check", {}, "http://evil.local");
      assert.equal(evil.status, 403);
      const evil2 = await post("/api/map-apply", {}, "http://evil.local");
      assert.equal(evil2.status, 403);
    });
  } finally {
    removeTestDirectory(tmp);
  }
});
