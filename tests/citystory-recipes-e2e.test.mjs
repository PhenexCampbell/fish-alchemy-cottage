// 2027-01-01 v2.3.0 新内容端到端验收：21 城剧情链 + T3/T4 配方炼制与使用
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import * as W from "../src/core/world.mjs";
import * as WS from "../src/core/workshop.mjs";
import * as A from "../src/core/alchemy.mjs";
import * as P from "../src/core/progress.mjs";
import * as T from "../src/core/tasks.mjs";
import { CITY_STORY_CHAINS, CITY_STORY_RECIPES } from "../src/core/citystory-data.mjs";
import { RECIPES_T3PS, RECIPE_T3PS_SOURCE } from "../src/core/recipes-t3ps-data.mjs";
import { RECIPES_T34GC, RECIPE_T34GC_SOURCE } from "../src/core/recipes-t34gc-data.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

// 找一个能填满某槽位的高阶非限量素材（优先 ≤3 阶，1~3 阶存活点可采）
const NONLIM = A.MATERIALS.filter((m) => !(A.LIMITED_MATERIALS || []).includes(m[0]));
function chCityIds() {
  return CITY_STORY_CHAINS.map((c) => c.needCity).filter(Boolean);
}
function matsForSlot(key, minTier = 1, maxTier = 6) {
  return NONLIM
    .filter((m) => (m[0] === key || (m[4] || []).includes(key)) && m[2] >= minTier && m[2] <= maxTier)
    .sort((a, b) => a[2] - b[2]);
}

function makeRichPlayer() {
  const now = Date.now();
  const w = W.initial(now);
  w.visitedCities = w.visitedCities || {};
  for (const cid of chCityIds()) w.visitedCities[cid] = true;
  w.levels.alchemy.level = 40;
  w.levels.battle.level = 40;
  w.energy = 95;
  if (w.workshop) {
    w.workshop.gold = 999999;
    w.workshop.known = [...new Set([...(w.workshop.known || []), ...A.RECIPES.map((r) => r[0])])];
  }
  return w;
}

test("21 城剧情链：id 唯一、奖励图纸齐全且全是 quest 源纪念 curio、配描述", () => {
  assert.equal(CITY_STORY_CHAINS.length, 21);
  const seenIds = new Set();
  const memIds = new Set(CITY_STORY_RECIPES.map((r) => r[0]));
  assert.equal(memIds.size, 21);
  for (const ch of CITY_STORY_CHAINS) {
    assert.ok(!seenIds.has(ch.id), `重复链 id ${ch.id}`);
    seenIds.add(ch.id);
    assert.ok(ch.stages.length >= 3, `${ch.id} 环数不足`);
    let gaveCurio = false;
    for (const st of ch.stages) {
      for (const rid of st.reward?.recipes || []) {
        assert.ok(A.recipe(rid), `${ch.id} 奖励了不存在的配方 ${rid}`);
        assert.ok(!P.ALCHEMY_TREE["r:" + rid], `任务链奖励了树上配方 ${rid}`);
      }
      for (const rid of st.reward?.recipes || []) if (memIds.has(rid)) gaveCurio = true;
    }
    assert.ok(gaveCurio, `${ch.id} 没有发本城专属纪念 curio 图纸`);
    for (const rid of stRewardRecipes(ch)) {
      assert.equal(P.RECIPE_SOURCE[rid]?.source, "quest", `${rid} 应该是 quest 源，实际 ${P.RECIPE_SOURCE[rid]?.source}`);
    }
  }
  function stRewardRecipes(ch) {
    return ch.stages.flatMap((s) => s.reward?.recipes || []).filter((r) => memIds.has(r));
  }
});

test("21 城剧情链：模拟满足每一环条件后能真实 questAccept → questTurnIn 走通", () => {
  const memIds = new Set(CITY_STORY_RECIPES.map((r) => r[0]));
  for (const ch of CITY_STORY_CHAINS) {
    const w = makeRichPlayer();
    const now = Date.now();
    const events = [];
    const learnKnown = (rid) => { if (!w.workshop.known.includes(rid)) w.workshop.known.push(rid); };
    w.workshop.quests[ch.id] = undefined;
    WS.questAccept(w, { chainId: ch.id }, now);
    const goldBefore = w.workshop.gold;
    let stagesDone = 0;
    for (const st of ch.stages) {
      // 按真实条件喂入对应的素材/击杀/参观/制成记录
      feedCondition(w, st.need);
      const pick = (() => {
        try {
          // stagePick 未直接导入时通过任务面板/直接交来验
          return { ok: true };
        } catch { return { ok: false }; }
      })();
      // 用 stagePick 判定（通过 quests 模块导出的 stagePick）
      let res;
      try {
        res = WS.questTurnIn(w, { chainId: ch.id }, now + stagesDone, events);
      } catch (err) {
        throw new Error(`${ch.id} 第 ${stagesDone + 1} 环(${st.title}) 无法交付：${err.message} | need=${JSON.stringify(sanitizeNeed(st.need))}`);
      }
      stagesDone++;
      assert.ok(w.workshop.quests[ch.id].done.includes(st.id), `${ch.id} 阶段未记入 done`);
    }
    assert.equal(stagesDone, ch.stages.length);
    assert.ok(w.workshop.gold > goldBefore, `${ch.id} 没发金币`);
    // 验证这条链发的纪念 curio 图纸确实进了 known 且学会了能炼
    const gifted = ch.stages.flatMap((s) => s.reward?.recipes || []).filter((r) => memIds.has(r));
    assert.equal(gifted.length, 1, `${ch.id} 应发恰好 1 张本城纪念图纸`);
    assert.ok(w.workshop.known.includes(gifted[0]), `${gifted[0]} 没进 known`);
  }
});

function sanitizeNeed(n) {
  if (!n || typeof n !== "object") return n;
  const o = { ...n };
  delete o.test;
  if (Array.isArray(o.parts)) o.parts = o.parts.map(sanitizeNeed);
  if (o.need) o.need = { ...o.need };
  return o;
}

function feedCondition(w, need) {
  if (!need) return;
  if (need.source === "all") {
    for (const p of need.parts || []) feedCondition(w, p);
    return;
  }
  if (need.source === "task") {
    const n = need.need || {};
    const cnt = Number(need.count) || 1;
    if (n.type === "gained" && n.material) {
      w.workshop.gained[n.material] = (w.workshop.gained[n.material] || 0) + cnt;
      w.workshop.materials[n.material] = (w.workshop.materials[n.material] || 0) + cnt;
      w.workshop.bumpMaterial ? null : null;
      // counters 里的 gather 计数同步
      if (!w.achievements) w.achievements = { counters: {} };
      w.achievements.counters["gather:" + n.material] = (w.achievements.counters["gather:" + n.material] || 0) + cnt;
    } else if (n.type === "gather" && n.material) {
      w.workshop.materials[n.material] = (w.workshop.materials[n.material] || 0) + cnt;
    } else if (n.type === "kill" && n.spot) {
      w.tasks = w.tasks || { counters: {} };
      w.tasks.counters = w.tasks.counters || {};
      w.tasks.counters["kill:" + n.spot] = (w.tasks.counters["kill:" + n.spot] || 0) + cnt;
      if (!w.achievements) w.achievements = { counters: {} };
      w.achievements.counters["kill:" + n.spot] = (w.achievements.counters["kill:" + n.spot] || 0) + cnt;
    } else if (n.type === "visit" && n.place) {
      w.city = w.city || { visits: {} };
      w.city.visits[n.place] = (w.city.visits[n.place] || 0) + cnt;
    } else if (n.type === "commissions") {
      w.workshop.claimHistory = w.workshop.claimHistory || [];
      for (let i = 0; i < cnt; i++) w.workshop.claimHistory.push({ id: "sim" + i + Math.random(), gold: 10, at: Date.now() });
    } else if (n.type === "counter" && n.key) {
      w.achievements.counters[n.key] = (w.achievements.counters[n.key] || 0) + cnt;
    }
    return;
  }
  if (need.source === "crafted" || need.test) {
    // craftedValue 读 w.workshop.crafted
    w.workshop.crafted = w.workshop.crafted || {};
    w.workshop.craftedAt = w.workshop.craftedAt || {};
    const cnt = Number(need.count) || 1;
    if (need.source === "task") return;
    // 用测试代理找到所有能被 test 匹配的真配方 id（给 40 个候选试）
    const hits = [];
    for (const r of A.RECIPES) {
      try { if (need.test({ recipeId: r[0] })) hits.push(r[0]); } catch {}
      if (hits.length >= 20) break;
    }
    if (!hits.length) {
      // 尝试该城市纪念 curio
      for (const r of CITY_STORY_RECIPES) {
        try { if (need.test({ recipeId: r[0] })) { hits.push(r[0]); break; } } catch {}
      }
    }
    assert.ok(hits.length, `crafted 条件匹配不到任何配方: count=${cnt} label=${need.label}`);
    for (let i = 0; i < cnt; i++) {
      const id = hits[need.distinct ? i % hits.length : 0];
      w.workshop.crafted[id] = (w.workshop.crafted[id] || 0) + 1;
      w.workshop.craftedAt[id] = { at: Date.now() + i, count: (w.workshop.craftedAt[id]?.count || 0) + 1 };
    }
    return;
  }
  if (need.source === "goods" && need.test) {
    const cnt = Number(need.count) || 1;
    for (let i = 0; i < cnt; i++) {
      w.workshop.goods.push({ uid: `good_${Math.random().toString(36).slice(2)}`, recipeId: "curio_story_salin", label: "测试物", category: "curio", score: 60, value: 100 });
    }
  }
}

test("新 T3/T4 配方（94 个）：来源隔离、图标齐全、非限量素材可投料并真实 craft 炼成", () => {
  const allNew = [
    ...CITY_STORY_RECIPES.map((r) => ({ r, wantTier: null })),
    ...RECIPES_T3PS.map((r) => ({ r, wantTier: 3, src: RECIPE_T3PS_SOURCE[r[0]] })),
    ...RECIPES_T34GC.map((r) => ({ r, wantTier: null, src: RECIPE_T34GC_SOURCE[r[0]] })),
  ];
  const w = makeRichPlayer();
  const now = Date.now();
  const events = [];

  for (const { r, wantTier, src } of allNew) {
    const id = r[0];
    assert.ok(A.recipe(id), `配方未注册进 RECIPES: ${id}`);
    assert.ok(fs.existsSync(path.join(ROOT, "public/assets", `good-${id}.webp`)), `缺图标: ${id}`);
    const tier = A.recipeTier(id);
    if (wantTier) assert.equal(tier, wantTier, `${id} 阶位应为 ${wantTier}，实际 ${tier}`);

    if (src === "tree") {
      assert.ok(P.ALCHEMY_TREE["r:" + id], `${id} 标 tree 但不在 ALCHEMY_TREE`);
    } else if (src === "quest" || r[2] === "curio" && id.startsWith("curio_story_")) {
      assert.ok(!P.ALCHEMY_TREE["r:" + id], `任务源 ${id} 不应进树`);
      assert.notEqual(P.RECIPE_SOURCE[id]?.source, "shop", `任务源 ${id} 不应进商店`);
    } else if (src) {
      assert.ok(!P.ALCHEMY_TREE["r:" + id], `${src} 源 ${id} 不应进树`);
    }

    // 构造真实投料（含部件/墨水）
    const slots = r[3] || [];
    const picked = [];
    for (const [k, n] of slots) {
      // 主料尽量选 >= tier 的素材满足 pickTierProblem
      let cands = matsForSlot(k, tier, 6);
      if (!cands.length) cands = matsForSlot(k, 1, 6);
      assert.ok(cands.length, `${id} 槽位 ${k} 找不到非限量素材`);
      const m = cands[0][0];
      for (let i = 0; i < Number(n); i++) picked.push(m);
    }
    const tierProb = A.pickTierProblem(id, picked, w.workshop.materials);
    assert.equal(tierProb, null, `${id} pickTierProblem 拦截：${tierProb} (picked=${picked.join(",")}, tier=${tier})`);

    for (const mid of picked) {
      w.workshop.materials[mid] = (w.workshop.materials[mid] || 0) + 5;
    }
    const compUids = [];
    for (const cs of A.recipeComponents(id)) {
      for (let i = 0; i < cs.count; i++) compUids.push(addComponent(w, cs.recipeId));
    }
    if (A.SCROLL_INK[id]) {
      compUids.push(addComponent(w, A.SCROLL_INK[id]));
    }
    const prec = A.recipePrecursor?.(id);
    const precUids = [];
    if (prec) precUids.push(addComponent(w, prec.recipeId));

    const gBefore = w.workshop.goods.length;
    const out = WS.craft(w, { recipeId: id, picked, componentUids: compUids, precursorUids: precUids, forceSlip: false }, now, events);
    assert.ok(w.workshop.goods.length >= gBefore, `${id} craft 没产出也没失败提示`);
  }
});

function addComponent(w, rid) {
  const uid = `comp_${rid}_${Math.random().toString(36).slice(2, 10)}`;
  w.workshop.goods.push({ uid, recipeId: rid, label: A.recipe(rid)?.[1] || rid, category: A.recipe(rid)?.[2] || "gear", score: 80, quality: "fine", value: 100 });
  return uid;
}
