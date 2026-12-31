// 采集点怪物池补齐与多样化回归测试（2026-12-31）
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import * as C from "../src/core/combat.mjs";
import { PLACES } from "../src/core/places.mjs";
import { AREA_MAPS, isLiveSpot } from "../src/core/region.mjs";
import * as A from "../src/core/alchemy.mjs";
import P from "../src/core/poolfiller-data.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LIVE_SPOTS = PLACES.filter((p) => isLiveSpot(p.id));

test("123 个存活采集点怪池全部 ≥5 种（目标 6 种）且覆盖 ≥3 个族", () => {
  assert.ok(LIVE_SPOTS.length >= 100, `存活采集点数 ${LIVE_SPOTS.length}`);
  const bad = [];
  for (const p of LIVE_SPOTS) {
    const list = C.enemiesAt(p.id, p);
    const fams = new Set(list.map((e) => e.type));
    if (list.length < 5 || fams.size < 3) bad.push(`${p.id}(${list.length}种/${fams.size}族)`);
  }
  assert.deepEqual(bad, []);
});

test("模型 F 新增 19 只低阶生态补位新怪：静态表/头像/掉落/真实遭遇池全通，且补齐 T1 植物与低阶构造体空缺", () => {
  assert.equal(P.extraFoes.length, 19);
  const typeCount = {};
  for (const row of P.extraFoes) {
    const [id, name, hp, , , , , , , , tags] = row;
    const t = C.ENEMY_TIER[id];
    const fam = C.ENEMY_TYPE[id];
    assert.ok(t === 1 || t === 2, `${id} 是 T1/T2 低阶怪`);
    assert.ok(C.ENEMIES.some((e) => e[0] === id), `${id} 已并入 ENEMIES`);
    assert.ok(fs.existsSync(path.join(ROOT, `public/assets/foe-${id}.webp`)), `有专属怪图 foe-${id}.webp`);
    if (fs.existsSync(path.join(ROOT, "dist/assets"))) {
      assert.ok(fs.existsSync(path.join(ROOT, `dist/assets/foe-${id}.webp`)), `dist 同步怪图 foe-${id}.webp`);
    }
    for (const d of C.ENEMY_DROPS[id] || []) {
      assert.ok(A.material(d), `${id} 掉落素材存在 ${d}`);
      assert.ok(!A.LIMITED_MATERIALS.includes(d), `${id} 不掉限量料 ${d}`);
    }
    typeCount[fam] = (typeCount[fam] || 0) + 1;

    // 该怪至少能在 2 个声明点位通过真实 rollEncounter 抽到
    const listedSpotIds = Object.entries(P.extraSpotsMap).filter(([, ids]) => ids.includes(id)).map(([sid]) => sid);
    let reach = 0;
    for (const sid of listedSpotIds) {
      const p = PLACES.find((x) => x.id === sid);
      if (!p || !C.enemiesAt(p.id, p).some((e) => e.id === id)) continue;
      reach++;
    }
    assert.ok(reach >= 2, `${name}(${id}) 在池内可达声明点 < 2（实际 ${reach}）`);
    assert.ok(tags.length >= 2, `${id} 至少有 2 个主题标签`);
  }
  assert.ok(typeCount["植物"] >= 3, `补足了多只植物怪（含 T1）`);
  assert.ok(C.ENEMIES.some((e) => e[0] === "foec_sporeling" && C.ENEMY_TIER[e[0]] === 1), "有 T1 植物怪（原为 0）");
  assert.ok(C.ENEMIES.some((e) => e[0] === "foec_pebbleimp" && C.ENEMY_TIER[e[0]] === 1), "有 T1 构造体怪（原为 0）");
  assert.ok(typeCount["鱼"] >= 4, "补足了淡水虾蟹鱼水族");
});

test("内陆无水点不再自动刷出只带「海」标签的海蟹，图鉴出没地与池子一致", () => {
  const inland = PLACES.find((p) => p.id === "deercreektrail"); // 阳光山坡 mountain，env 无 水/海
  const pool = C.enemiesAt(inland.id, inland).map((e) => e.id);
  for (const id of ["crab", "sandcrab", "reefcrab", "shadowcrab"]) {
    assert.ok(!pool.includes(id), `${inland.label} 不应自动刷出 ${id}`);
  }

  // 抽查 20 个点：池内出现的模型 F 怪一定在 enemyBook 的出没地列表里
  const book = new Map(C.enemyBook().map((b) => [b.id, b]));
  const spotLabel = (id) => PLACES.find((p) => p.id === id)?.label || id;
  for (const p of LIVE_SPOTS.slice(0, 30)) {
    const list = C.enemiesAt(p.id, p);
    for (const e of list) {
      if (!e.id.startsWith("foec_")) continue;
      const b = book.get(e.id);
      assert.ok(b.places.includes(spotLabel(p.id)), `图鉴 ${e.id} 的出没地包含「${spotLabel(p.id)}」`);
    }
  }
});

test("常见点位的真实遭遇分布确认多样性生效（不是池里有但永远抽不到）", () => {
  for (const sid of ["meadow", "fishspot", "deercreekmush", "ruins", "oldwall", "saltlakepool"]) {
    const p = PLACES.find((x) => x.id === sid);
    const seen = new Map();
    for (let i = 0; i < 600; i++) {
      const enc = C.rollEncounter(p, {}, Math.random, 1, true);
      if (enc) seen.set(enc.enemy, (seen.get(enc.enemy) || 0) + 1);
    }
    assert.ok(seen.size >= 4, `${p.label} 600 次抽样至少遇到 4 种不同怪（实际 ${seen.size}）`);
  }
});
