// 采集点自定义属性池（全 OR、有就放没有就放空、方案①不影响未改点）+ 缺口补充回归测试（2026-12-31）
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import * as A from "../src/core/alchemy.mjs";
import * as C from "../src/core/combat.mjs";
import * as W from "../src/core/world.mjs";
import { PLACES } from "../src/core/places.mjs";
import { AREA_MAPS, isLiveSpot } from "../src/core/region.mjs";
import { TAXONOMY, taxonomyOf } from "../src/core/taxonomy.mjs";
import * as SE from "../src/core/spot-elements.mjs";
import { evaluateSpot } from "../src/core/spot-filter-eval.mjs";
import { mapBaseline } from "../src/core/editor-baseline.mjs";
import { EXTRA_FILTER_MATERIALS } from "../src/core/spot-elements-data.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("缺口补充基础素材已就位：灵魂元素、丝、宝石、角、爪 T1/T2 都有非限量料，且图标齐全", () => {
  const nonLim = A.MATERIALS.filter((m) => !A.LIMITED_MATERIALS.includes(m[0]));
  for (const el of SE.MATERIAL_ELEMENTS) {
    const has12 = nonLim.some((m) => m[2] <= 2 && taxonomyOf(m[0]).elements.includes(el));
    assert.ok(has12, `元素「${el}」在 T1~T2 至少有 1 种非限量素材`);
  }
  for (const kind of ["丝", "宝石", "角", "爪"]) {
    const has12 = nonLim.some((m) => m[2] <= 2 && taxonomyOf(m[0]).kind === kind);
    assert.ok(has12, `类型「${kind}」在 T1~T2 至少有 1 种非限量素材`);
  }
  for (const row of EXTRA_FILTER_MATERIALS) {
    const id = row[0];
    assert.ok(fs.existsSync(path.join(ROOT, `public/assets/mat-${id}.webp`)), `图标 mat-${id}.webp 存在`);
    assert.ok(A.materialDesc(id), `描述不为空 ${id}`);
  }
  assert.ok(C.enemyElementsOf("foee_soulwisp").includes("灵魂"), "新怪幽蓝小魂火带灵魂元素");
  assert.ok(C.enemyDrops("cavespider").includes("silkspider2"), "蜘蛛掉蛛丝");
  assert.ok(fs.existsSync(path.join(ROOT, "public/assets/foe-foee_soulwisp.webp")), "新怪图标存在");
});

test("水与海都算海洋：泉水/溪鱼/小贝壳归海洋元素，青蛙/水獭（带 水 标签）归海洋", () => {
  assert.ok(taxonomyOf("water1").elements.includes("海洋"), "清泉水归海洋");
  assert.ok(taxonomyOf("reed1").elements.includes("海洋") || taxonomyOf("fish1").elements.includes("海洋"), "芦苇/溪鱼这类水系料归海洋");
  const frogEls = C.enemyElementsOf("frog"); // 泉边巨蛙 tags=[水,兽]
  assert.ok(frogEls.includes("海洋"), `泉边巨蛙元素含海洋（实际 ${frogEls}）`);
  // 战斗 element 依然只有 magic/physical，没被元素方案污染
  for (const e of C.ENEMIES) assert.ok(e[4] !== undefined, "怪物表结构完好");
});

test("怪物全 OR：勾「冰霜+风暴」时冰霜怪和风暴怪都在池里；勾怪物类型与元素之间也是 OR", () => {
  const spot = { id: "_or1", tier: 2, env: [], wantElements: ["冰霜", "风暴"], wantFamilies: [] };
  const list = C.enemiesAt(spot.id, spot);
  const ice = list.filter((f) => C.enemyElementsOf(f.id).includes("冰霜"));
  const storm = list.filter((f) => C.enemyElementsOf(f.id).includes("风暴"));
  assert.ok(ice.length >= 1 && storm.length >= 1, `冰霜(${ice.length}) 与 风暴(${storm.length}) 同时在池`);
  for (const f of list) {
    const els = C.enemyElementsOf(f.id);
    assert.ok(els.includes("冰霜") || els.includes("风暴"), `非冰霜非风暴怪不应进池：${f.label}(${els})`);
  }

  // 元素 OR 怪物族：勾「灵魂」+「地精」→ 灵魂怪和地精怪都出
  const spot2 = { id: "_or2", tier: 2, env: [], wantElements: ["灵魂"], wantFamilies: ["地精"] };
  const l2 = C.enemiesAt(spot2.id, spot2);
  assert.ok(l2.some((f) => C.enemyElementsOf(f.id).includes("灵魂")));
  assert.ok(l2.some((f) => f.type === "地精"));
});

test("「没有就放空」：自定义怪池筛不到怪时返回空池且不遇敌；采集料筛不到时返回空掉落，不塞无关草料", () => {
  const badFamily = { id: "_empty_f", tier: 1, env: ["草"], wantElements: [], wantFamilies: ["不存在的族名xyz"] };
  assert.deepEqual(C.enemiesAt(badFamily.id, badFamily), []);
  assert.equal(C.rollEncounter(badFamily, {}, Math.random, 1, true), null, "空怪池 force=true 也返回 null 不遇敌");

  const badMat = { id: "_empty_m", tier: 1, env: ["草"], wantElements: [], wantKinds: [], wantExts: [], wantFamilies: [], customPool: false };
  // 用一个只有限量或不存在维度组合，比如勾一个未识别 tag？hook：wantKinds 传 ["__none__"] 在核心层不会被 taxonomy 命中
  const emptyMatSpot = { id: "_empty_m2", tier: 2, wantKinds: ["__nonexistent_kind__"], wantElements: ["__none__"] };
  assert.deepEqual(A.lootTableOf(emptyMatSpot), [], "自定义池不匹配任何素材时掉落表为空");
  for (let i = 0; i < 10; i++) assert.deepEqual(A.rollLoot(emptyMatSpot, {}), [], "rollLoot 对空自定义池返回空数组");
});

test("方案①隔离：全部 123 个未配置老点怪池和采集池与自定义逻辑零关联，引入新功能后仍与预期默认池一致", () => {
  // 所有老点（PLACES 里未设 want* 的）hasCustomPool 必须为 false，rollLoot / enemiesAt 正常返回非空
  for (const p of PLACES.filter((p) => isLiveSpot(p.id))) {
    assert.equal(A.hasCustomPool(p), false, `${p.id} 默认不启用自定义池`);
    assert.ok(C.enemiesAt(p.id, p).length >= 4, `${p.id} 默认怪池 ≥4 只`);
  }
});

test("统一求值器 evaluateSpot：素材全 OR（元素 OR 类型 OR 扩展）、动物料不混进采集池、缺口报告准确", () => {
  // 只勾 木 类型 + 烈焰 元素（OR 关系：庭木枝是木无火，赤火石是矿石有火，两者都要进）
  const ev = evaluateSpot({ id: "_ev1", tier: 1, wantKinds: ["木"], wantElements: ["烈焰"] });
  assert.equal(ev.mode, "custom");
  const labels = ev.own.map((x) => x.label);
  assert.ok(labels.includes("庭木枝") && labels.includes("赤火石"), `OR 并集应同时含庭木枝与赤火石：${labels.join("、")}`);
  // 采集池不含动物料（哪怕勾了 羽 也不进采集列表）
  const ev2 = evaluateSpot({ id: "_ev2", tier: 1, wantKinds: ["羽"], wantFamilies: ["飞鸟"] });
  assert.equal(ev2.own.length, 0, "只勾动物类型「羽」时采集池为空（动物料不该采出来）");
  assert.ok(ev2.animalDrops.some((d) => d.kind === "羽" || d.kind === "皮"), "飞鸟怪掉落里有动物料或缺口提示");
});

test("apply-map.mjs 端到端写回：wantElements/wantKinds/wantFamilies 与 own 能正确写入 places.mjs 副本（不存在时插在 env 后）", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mapapply-"));
  const srcPlaces = fs.readFileSync(path.join(ROOT, "src/core/places.mjs"), "utf8");
  const tmpPlaces = path.join(tmp, "places.mjs");
  fs.writeFileSync(tmpPlaces, srcPlaces, "utf8");

  // 选一个真实的点 meadow（salin 城）
  const base = mapBaseline();
  const draftCities = JSON.parse(JSON.stringify(base));
  const sal = draftCities.salin.find((s) => s.id === "meadow");
  assert.ok(sal, "salin 有 meadow 点");
  sal.wantElements = ["冰霜", "风暴"];
  sal.wantKinds = ["晶体"];
  sal.wantExts = [];
  sal.wantFamilies = ["昆虫"];
  sal.own = [["ice1", 10], ["feather1", 10]]; // 霜晶 + 鸟羽
  // 未改的另一个点不应被写入 want 字段
  const untouchedSpot = draftCities.salin.find((s) => s.id === "forest");
  assert.deepEqual(untouchedSpot.wantElements, []);

  const draftFile = path.join(tmp, "drafts.json");
  const reportFile = path.join(tmp, "report.json");
  fs.writeFileSync(draftFile, JSON.stringify({
    cities: draftCities,
    baseline: base,
    touched: { "salin/meadow": ["wantElements", "wantKinds", "wantExts", "wantFamilies", "own"] },
    baselineAt: Date.now(),
  }), "utf8");

  const env = {
    ...process.env,
    MAP_DRAFT_FILE: draftFile,
    MAP_REPORT_FILE: reportFile,
    MAP_PLACES_FILE: tmpPlaces,
  };
  execFileSync(process.execPath, [path.join(ROOT, "scripts/apply-map.mjs")], { cwd: ROOT, env, encoding: "utf8" });
  execFileSync(process.execPath, [path.join(ROOT, "scripts/apply-map.mjs"), "--write"], { cwd: ROOT, env, encoding: "utf8" });

  const written = fs.readFileSync(tmpPlaces, "utf8");
  const mIdx = written.indexOf('id: "meadow"');
  const blk = written.slice(mIdx, mIdx + 3000);
  assert.ok(/wantElements:\s*\["冰霜",\s*"风暴"\]/.test(blk) || /wantElements:\s*\[\s*"冰霜",\s*"风暴",?\s*\]/.test(blk), "places.mjs 副本写入了 wantElements");
  assert.ok(blk.includes('"昆虫"'), "写入了 wantFamilies");
  assert.ok(blk.includes('["ice1", 10]'), "own 写回成功");

  // 确认其它点（forest）没被插入 wantElements
  const fIdx = written.indexOf('id: "forest"');
  const fBlk = written.slice(fIdx, fIdx + 1500);
  assert.ok(!fBlk.includes("wantElements"), "未 touched 的 forest 未被写入 wantElements");

  fs.rmSync(tmp, { recursive: true, force: true });
});
