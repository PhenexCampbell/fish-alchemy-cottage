import test from "node:test";
import assert from "node:assert/strict";
import { initial, apply, publicWorld } from "../src/core/world.mjs";
import * as regionModule from "../src/core/region.mjs";
import * as WS from "../src/core/workshop.mjs";
import * as A from "../src/core/alchemy.mjs";
import * as achievementsModule from "../src/core/achievements.mjs";
import { achievementPanel, claimAchievement } from "../src/core/achievements.mjs";
import { shopRule } from "../src/core/city.mjs";
import { chainById, blankProgress } from "../src/core/quests.mjs";
import { RECIPE_SOURCE } from "../src/core/progress.mjs";
import * as levelsModule from "../src/core/levels.mjs";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const actor = { owner: true, system: false };
const now = Date.UTC(2026, 10, 24, 8);
function world() {
  const w = initial(now);
  w.levels.alchemy.level = 100;
  w.levels.battle.level = 50;
  return w;
}
function cmd(w, type, args = {}) {
  const events = [];
  const snapshot = structuredClone(w);
  try { apply(w, { type, args }, actor, now, events); }
  catch (e) { Object.assign(w, snapshot); throw e; }
  return events;
}
function put(w, recipeId, score = 100) {
  const r = A.recipe(recipeId);
  assert.ok(r, recipeId);
  const q = A.qualityOf(score);
  const uid = `test-${w.workshop.goods.length}-${recipeId}`;
  w.workshop.goods.push({ uid, recipeId, label: r[1], category: r[2], score, quality: q.key, qualityLabel: q.label, value: A.priceOf(r[4], score), craftedAt: now });
  return uid;
}
function allowAll(w) {
  // 这是内容事务测试，不是升级考试；只绕过配方学习成本，实际 brew 仍做阶位/材料校验。
  w.workshop.known = A.RECIPES.map((r) => r[0]);
}
const goodsMap = (goods) => new Map(goods.map((g) => [g.uid, g]));
const effectOf = (id) => A.effectsOf({ hand: id }, goodsMap([{ uid: id, recipeId: id, score: 100 }]), [], []);
// 2026-12-23 用户 m03367 加了「主料（数量最多的标签槽）必须 ≥ 配方阶」的门槛：
// 标签槽要挑够阶的料，否则测试里的「一阶草做二阶装备」会被正当地拦下来。
function picksFor(recipeId, count = 1) {
  const tier = A.recipeTier(recipeId);
  // 门槛只管「主料」那一格（见 alchemy.mjs pickTierProblem）；副料槽不卡阶位，
  // 比如 clover_sword 的「果」槽目前没有 ≥3 阶的果料，就退回该标签最低阶的料。
  const main = A.mainTagSlot(recipeId);
  const out = [];
  for (const [slot, n] of A.recipe(recipeId)[3]) {
    // 注意：A.material(tag) 会退化成「该标签的第一个素材」，所以判「是不是写死的 id 槽」
    // 必须查 MATERIALS 里有没有这个 id，不能用 A.material(slot) 是否为真。
    let id = A.MATERIALS.some((m) => m[0] === slot) ? slot : null;
    if (!id) {
      const tagged = A.MATERIALS.filter((m) => (m[4] || []).includes(slot));
      const meaty = tagged.filter((m) => (m[2] || 1) >= Math.max(1, tier));
      const mustReach = main && main.want === slot;
      assert.ok(!mustReach || meaty.length, `${recipeId} 的主料槽「${slot}」找不到 ≥${tier} 阶的料`);
      const cand = (meaty.length ? meaty : tagged).sort((a, b) => a[2] - b[2] || a[3] - b[3]);
      assert.ok(cand.length, `${recipeId} 的槽「${slot}」找不到料`);
      id = cand[0][0];
    }
    for (let i = 0; i < n * count; i += 1) out.push(id);
  }
  return out;
}
function fillMaterials(w, recipeId, count = 1) {
  for (const id of picksFor(recipeId, count)) {
    w.workshop.materials[id] = (w.workshop.materials[id] || 0) + 1;
  }
}
function selectedFor(w, recipeId, count = 1) {
  return picksFor(recipeId, count);
}

test("六阶普通与专属武器都缩到同一量级，专属保留明显区间优势", () => {
  // 2026-12-06 用户 m00636：「比如武器x0.85 权重，四叶草权重是1.05类似这样，修改一下武器的基础伤害」
  // ⇒ 三类武器各乘自己的权重，断言跟着权重走，不再写死原始区间。
  const wN = A.WEAPON_BAND_WEIGHT.normal;
  const wC = A.WEAPON_BAND_WEIGHT.clover;
  const wW = A.WEAPON_BAND_WEIGHT.witch;
  for (const [id, min, max, w] of [
    ["gear_iron_axe", 15, 25, wN],
    ["clover_sword_agate", 135, 210, wC],
    ["witch6_star_06", 2925, 4500, wW],
  ]) {
    const e = { gear: effectOf(id).hand };
    // 权重乘进去会带零点几的取整误差，允许 ±1。
    assert.ok(Math.abs(Math.round(e.gear.damageMin / 1.7 / w) - min) <= 1, `${id}（100分品质倍率1.7，权重${w}）`);
    assert.ok(Math.abs(Math.round(e.gear.damageMax / 1.7 / w) - max) <= 1, id);
  }
  const normal = effectOf("gear_titan_axe").hand;
  const signature = effectOf("witch6_holy_26").hand;
  assert.ok(signature.damageMin > normal.damageMax * 1.5);
  assert.ok(signature.atk > normal.atk * 2);
});

test("共享部件与四叶草任务的先素坯后赋色是两条可独立完成的阶段", () => {
  const w = world(); allowAll(w);
  w.workshop.known.push("clover_sword");
  w.workshop.materials = { mithril4: 10, wood1: 10, herb1: 10, water1: 10 };
  // 2026-12-23：主料门槛上线后，原来那组「全一阶料」（herb1/stone1/berry1）已被正当地拦下。
  // 这条测的是「先素坯后赋色」两阶段能不能走通，所以主料「草×2」里放一件 3 阶月见草
  // 过门槛，其余仍用不带颜色标签的底料来炼素坯（副料槽不卡阶位）。
  const plainPicks = ["herb3", "herb2", "stone2", "stone2", "berry2", "berry2"];
  fillMaterials(w, "clover_sword");
  for (const id of plainPicks) w.workshop.materials[id] = (w.workshop.materials[id] || 0) + 1;
  const base = WS.craft(w, { recipeId: "clover_sword", count: 1, picked: plainPicks, slipMul: 1 }, now, []);
  assert.notEqual(base.quality, "fail");
  assert.ok(w.workshop.goods.some((g) => g.recipeId === "clover_sword"));
  assert.equal(A.recipeComponents("clover_sword").length, 0);
  assert.equal(A.recipeComponents("clover_sword_agate").length, 3);
  assert.equal(A.CLOVER_VARIANT_ROWS.filter((r) => /^clover_sword_(agate|amber|jade|aqua|fluor|obsidian|diamond)$/.test(r[0])).length, 7);
});

test("四叶草部件按UID消耗、颜色来自宝石、失败不吞部件、终身计数保留", () => {
  const w = world(); allowAll(w);
  w.workshop.materials = { mithril4: 8, wood1: 8 };
  const blade = put(w, "clover_sword", 100);
  const handle = put(w, "part_handle", 100);
  const gem = put(w, "part_gem_agate", 100);
  w.workshop.known.push("clover_sword_agate");
  const r = A.recipe("clover_sword_agate");
  fillMaterials(w, "clover_sword_agate");
  const before = structuredClone(w.workshop.materials);
  const made = WS.craft(w, { recipeId: "clover_sword_agate", count: 1, picked: selectedFor(w, "clover_sword_agate"), componentUids: [blade, handle, gem], slipMul: 1 }, now, []);
  assert.notEqual(made.quality, "fail");
  const good = w.workshop.goods.find((g) => !["clover_sword", "part_handle", "part_gem_agate"].includes(g.recipeId));
  assert.equal(good.tint, "agate");
  assert.equal(good.recipeId, "clover_sword_agate");
  assert.equal(w.workshop.materials.herb2 || 0, 0, "赋色药料应被消耗");
  assert.equal(w.workshop.materials.ore3 || 0, 0, "赋色属性料应被消耗");
  // 成就计数改读 counters（2026-11-24 重做）：老的 brewSucceeded/brewFailed 不再写入。
  assert.equal(w.achievements.counters.brew || 0, 1);
  assert.equal(w.achievements.counters.craftClover || 0, 1, "四叶草成品单独计一条制作线");
  for (const id of [blade, handle, gem]) assert.ok(!w.workshop.goods.some((g) => g.uid === id));

  const ids = [put(w, "clover_sword"), put(w, "part_handle"), put(w, "part_gem_agate")];
  w.workshop.materials = structuredClone(before);
  const failed = WS.craft(w, { recipeId: "clover_sword_agate", count: 1, picked: selectedFor(w, "clover_sword_agate"), componentUids: ids, forceSlip: true }, now, []);
  assert.equal(failed.quality, "fail");
  assert.equal(w.achievements.counters.brewFail || 0, 1);
  assert.equal(w.achievements.counters.brew, 1, "失败不该增加成功计数");
  for (const id of ids) assert.ok(w.workshop.goods.some((g) => g.uid === id));
});

test("卷轴消耗对应墨水，缺墨水在扣素材前整体拒绝", () => {
  const w = world(); allowAll(w);
  w.workshop.materials = {};
  fillMaterials(w, "scroll_magic", 2);
  const before = structuredClone(w.workshop.materials);
  assert.throws(() => cmd(w, "alchemy_brew", { recipeId: "scroll_magic", count: 1, picked: selectedFor(w, "scroll_magic"), slipMul: 1 }), /缺少.*墨水|炼金墨水|墨水/);
  assert.deepEqual(w.workshop.materials, before);
  const ink = put(w, A.SCROLL_INK.scroll_magic);
  cmd(w, "alchemy_brew", { recipeId: "scroll_magic", count: 1, picked: selectedFor(w, "scroll_magic"), componentUids: [ink], slipMul: 1 });
  assert.ok(w.workshop.goods.some((g) => g.recipeId === "scroll_magic"));
  assert.ok(!w.workshop.goods.some((g) => g.uid === ink));
});

// 成就（2026-11-24 两次重做）：口径已从「裸字段」改成「单调计数器 counters」，
// 又从「六组 35 条散条」改成「四分类 19 条线 × 7 档阶梯」（用户 m04487）。
// 旧断言要跟着改：
//   ① id 从 smith_parts → part_5 → **craftPart_lv1**（阶梯化后 id = `<key>_lv<档>`）；
//      奖励配方 2026-11-24 从孤儿 part_blade3 换成 part_gem_agate（见 achievements.mjs 孤儿审计注释）；
//   ② 素材满 99 不再 throw，而是把装不下的部分折金币 —— 领奖不该是又一场会失败的交易；
//   ③ 进度由 bump()/syncCounters() 推，不再看 achievements.brewSucceeded；
//   ④ 每档都带基础金币（Lv1 = 40），所以「重复配方折 60 金」现在是 40 + 60 = 100。
test("成就只领取一次；旧配方折金币，素材满99折金币不改档崩溃", () => {
  const w = world();
  w.workshop.known.push("part_gem_agate");
  w.workshop.crafted = { part_blade3: 5 };
  // 造档：老存档没有 counters，靠 syncCounters 从 crafted 回填 craftPart=5。
  w.achievements = { version: 1, gathered: 0, brewSucceeded: 0, brewFailed: 0, claimed: {} };
  w.workshop.gold = 0;
  const list = achievementPanel(w);
  const lv1 = list.find((x) => x.id === "craftPart_lv1");
  assert.ok(lv1, "craftPart_lv1 应在成就表里");
  assert.equal(w.achievements.counters.craftPart, 5, "syncCounters 应从 crafted 回填部件总数");
  assert.equal(lv1.progress, 1, "当前档位只显示到本档门槛，完整总数留在 counters");
  assert.equal(lv1.claimable, true);
  const first = claimAchievement(w, "craftPart_lv1", now, []);
  // 当前 craftPart Lv.1 发 120 金币 + 魔石 ×3；不再发玛瑙图纸。
  // 2026-12-24 成就阶梯金币加厚过（GOLD_BY_LEVEL 40/100/200… → 120/260/450…）。
  assert.equal(first.reward.gold, 120, "本档基础 120 金");
  assert.equal(first.reward.count, 3, "魔石应发 3 件");
  assert.equal(w.workshop.materials.magic3, 3);
  assert.equal(w.workshop.gold, 120);

  const gold = w.workshop.gold;
  assert.throws(() => claimAchievement(w, "craftPart_lv1", now, []), /已经领/);
  assert.equal(w.workshop.gold, gold, "重复领取不能改存档");

  // 素材满 99：溢出的部分按 12 金/件折金币，绝不 throw、也绝不改一半就停。
  w.achievements.counters.gather = 200;
  w.workshop.materials.herb1 = 99;
  w.workshop.materials.herb2 = 97;
  const gainBefore = w.workshop.gold;
  const r = claimAchievement(w, "gather_lv2", now, []);
  assert.equal(w.workshop.materials.herb2, 99, "只能塞到 99");
  assert.equal(r.reward.count, 2, "塞进去 2 件");
  assert.equal(r.reward.materialOverflowGold, 36, "剩下 3 件折 36 金");
  assert.equal(w.workshop.gold, gainBefore + 260 + 36, "本档 260 金 + 溢出折 36 金");
});

test("成就计数用单调计数器，不会因为历史被裁剪而倒退", () => {
  const w = world();
  // 卖出记 60 条就被裁，用 sales.length 当进度会卡在 60 不动。
  w.workshop.sales = new Array(60).fill(null).map((_, i) => ({ uid: `s${i}`, at: i }));
  w.achievements.counters.sell = 50;
  const { bump } = achievementsModule;
  bump(w, "sell", 1);
  assert.equal(w.achievements.counters.sell, 51, "计数器只增，不跟数组长度走");
  // 未知 key 直接报错，避免写了个没人读的计数器还以为在统计。
  assert.throws(() => bump(w, "no_such_counter"), /没有这个计数项/);
  // 计数器永不被 syncCounters 覆盖成更小的值（老存档回填时也一样）。
  w.achievements.counters.gather = 500;
  w.workshop.gained = { herb1: 3 };
  achievementPanel(w);
  assert.equal(w.achievements.counters.gather, 500, "回填只能抬不能压");
});

test("同种账目的数量变化也会刷新成就回填缓存", () => {
  const w = world();
  w.workshop.crafted = { gear_ironsword: 12, potion_heal: 15 };
  w.city.visits = { salin: 10 };
  w.achievements.counters.craftGear = 7;
  w.achievements.counters.craftPotion = 9;
  w.achievements.counters.cityVisit = 6;
  achievementPanel(w);
  assert.equal(w.achievements.counters.craftGear, 12);
  assert.equal(w.achievements.counters.craftPotion, 15);
  assert.equal(w.achievements.counters.cityVisit, 10);
  // 同一个存档对象再读一次仍保留缓存，且不会重复累加。
  achievementPanel(w);
  assert.equal(w.achievements.counters.craftGear, 12);
  assert.equal(w.achievements.counters.craftPotion, 15);
});

test("技能树专属配方不能通过通用学习入口绕过炼金点", () => {
  const w = world();
  assert.equal(RECIPE_SOURCE.potion_heal?.source, "tree");
  w.workshop.known = w.workshop.known.filter((id) => id !== "potion_heal");
  const gold = w.workshop.gold;
  assert.throws(() => cmd(w, "learn_recipe", { recipeId: "potion_heal" }), /炼金技法树/);
  assert.equal(w.workshop.gold, gold);
  assert.equal(w.workshop.known.includes("potion_heal"), false);
});

test("任务链按真实顺序提供下一阶配方，魔女四阶至六阶连续可达", () => {
  for (const chainId of ["clover", "witch"]) {
    const w = world(); allowAll(w);
    w.workshop.quests[chainId] = blankProgress();
    w.workshop.quests[chainId].accepted = true;
    // 2026-12-26：四叶草线改在玛拉利亚学园城的校长办公室接与交（用户 m02307）。
    if (chainId === "clover") { w.base = "manaliaacad"; w.visitedCities = { ...(w.visitedCities||{}), manaliaacad: true }; }
    const chain = chainById(chainId);
    const rewards = [];
    for (const stage of chain.stages) {
      // 2026-12-28 v2：一段可以是 source:"all" 的复合条件（备料 / 积分 / 开锅），逐项满足。
      const parts = stage.need.source === "all" ? stage.need.parts : [stage.need];
      const allPool = [...A.RECIPES, ...A.CLOVER_VARIANT_ROWS];
      for (const part of parts) {
        if (part.source === "task") {
          if (part.need.type === "gained") w.workshop.gained[part.need.material] = (w.workshop.gained[part.need.material] || 0) + part.count;
          else if (part.need.type === "creditsEarned") w.workshop.creditsEarned = Math.max(w.workshop.creditsEarned || 0, part.count);
          else if (part.need.type === "dockTicketsEarned") w.workshop.dockTicketsEarned = Math.max(w.workshop.dockTicketsEarned || 0, part.count);
          continue;
        }
        const candidates = allPool.filter((r) => typeof part.test === "function" && part.test({ recipeId: r[0] }));
        assert.ok(candidates.length, `${stage.id}没有可交内容`);
        if (part.source === "goods") {
          for (let i = 0; i < part.count; i++) put(w, candidates[i % candidates.length][0]);
        } else {
          for (let i = 0; i < part.count; i++) {
            const id = candidates[i % candidates.length][0];
            w.workshop.crafted[id] = (w.workshop.crafted[id] || 0) + 1;
          }
        }
      }
      const knownBefore = new Set(w.workshop.known);
      WS.questTurnIn(w, { chainId }, now, []);
      rewards.push(...(stage.reward.recipes || []));
      if (stage.need.source !== "goods" && stage.need.source !== "all") assert.ok(w.workshop.goods.length === 0, "制成里程碑不能吞库存");
      assert.ok([...knownBefore].every((id) => w.workshop.known.includes(id)));
    }
    assert.equal(w.workshop.quests[chainId].done.length, chain.stages.length);
    assert.ok(rewards.every((id) => A.recipe(id)));
  }
  const stages = chainById("witch").stages;
  for (let i = 1; i < stages.length - 1; i++) {
    const prior = new Set(stages.slice(0, i).flatMap((s) => s.reward.recipes || []));
    const candidates = A.RECIPES.filter((r) => stages[i].need.test({ recipeId: r[0] }));
    assert.ok(candidates.some((r) => prior.has(r[0]) || stages[i].need.test({ recipeId: "witch4_fire_01" })), `${stages[i].id}所需图纸必须已可获得`);
  }
});

test("四类商店统一城市规则，技能不再售卖或作为委托奖励", () => {
  const w = world();
  for (const list of [WS.shop(w, now), WS.smith(w, now), WS.stall(w, now)]) {
    assert.ok(list.every((it) => it.kind !== "skill"));
    assert.ok(list.every((it) => !String(it.recipeId || "").startsWith("witch") && !String(it.recipeId || "").startsWith("clover")));
  }
  // 2026-11-27 用户「撤掉」：任务链奖励的部件不再在铁匠铺上架。
  // 隔离规则 = RECIPE_SOURCE 是 quest/achievement 的东西，任何商店都不该出现。
  assert.ok(!WS.smith(w, now).some((it) => it.recipeId === "part_handle"));
  assert.ok(!A.weeklyCommissionFor("2026-W48", A.RECIPES.map((r) => r[0]), 6, "salin", [], 6, A.RECIPE_SOURCE)?.skillId);
  const none = shopRule("salin", "guild");
  const configured = A.shopFor("2026-11-24", { rule: { ...none, recipes: 0, materials: 0, limited: 0, gear: 0 }, source: A.RECIPE_SOURCE });
  assert.deepEqual(configured, []);
});

test("炼金经验：首炼只给一次 ×10，之后按品质加成（2026-11-27 用户拍板）", () => {
  const { cumExpFor, ALCHEMY_QUALITY_EXP, ALCHEMY_FIRST_CRAFT_MULT } = levelsModule;
  const gainOf = (w) => cumExpFor(w.levels.alchemy.level) + (w.levels.alchemy.exp || 0);
  const craftOnce = (w) => {
    for (const [slot, n] of A.recipe("potion_heal")[3]) {
      w.workshop.materials[slot] = Math.max(w.workshop.materials[slot] || 0, n);
    }
    const before = gainOf(w);
    WS.craft(w, { recipeId: "potion_heal", picked: A.recipe("potion_heal")[3].flatMap(([s, n]) => Array(n).fill(s)) }, now, []);
    const good = w.workshop.goods.at(-1);
    return { quality: good?.quality, gained: gainOf(w) - before };
  };
  const fresh = () => {
    const w = world();
    w.levels.alchemy.level = 1;
    w.levels.alchemy.exp = 0;
    w.workshop.crafted = {};
    w.levels.alchemy.level = 1;
    return w;
  };
  // 首炼：找到第一次「非失败」的炼成，经验应等于 品质倍率 × 30 × 10。
  let first = null;
  for (let i = 0; i < 200 && !first; i += 1) {
    const w = fresh();
    const r = craftOnce(w);
    if (r.quality && r.quality !== "fail") first = r;
  }
  assert.ok(first, "应能炼出非失败产物");
  const perBrew = 30 * (ALCHEMY_QUALITY_EXP[first.quality] ?? 1);
  assert.equal(first.gained, Math.round(perBrew * ALCHEMY_FIRST_CRAFT_MULT), `首炼应 ×${ALCHEMY_FIRST_CRAFT_MULT}`);

  // 老存档：该配方炼过 ⇒ 不再给首炼奖励，只按品质给。
  let repeat = null;
  for (let i = 0; i < 200 && !repeat; i += 1) {
    const w = fresh();
    w.workshop.crafted = { potion_heal: 50 };
    const r = craftOnce(w);
    if (r.quality && r.quality !== "fail") repeat = r;
  }
  assert.ok(repeat, "应能炼出非失败产物");
  assert.equal(repeat.gained, Math.round(30 * (ALCHEMY_QUALITY_EXP[repeat.quality] ?? 1)), "已炼过的配方不给首炼奖励");
  // 品质倍率必须真的分档（优良 > 普通，精品 > 优良）。
  assert.ok(ALCHEMY_QUALITY_EXP.fine > ALCHEMY_QUALITY_EXP.good);
  assert.ok(ALCHEMY_QUALITY_EXP.good > ALCHEMY_QUALITY_EXP.plain);
  assert.equal(ALCHEMY_QUALITY_EXP.fail, 0.5);
});

test("任务链与成就专属的配方不会出现在任何商店（四路隔离铁律）", () => {
  const w = world();
  const chains = ["clover", "witch"];
  const questIds = [];
  for (const chainId of chains) {
    const chain = chainById(chainId);
    for (const stage of chain?.stages || []) questIds.push(...(stage.reward?.recipes || []));
  }
  assert.ok(questIds.length >= 14, `任务链发图纸数量异常：${questIds.length}`);
  for (const id of questIds) {
    assert.equal(RECIPE_SOURCE[id]?.source, "quest", `${id} 应标为 quest 来源`);
  }
  // 四路实测：小卖部 / 铁匠铺 / 集市 都不能出现它们。
  const shops = [WS.shop(w, now), WS.smith(w, now), WS.stall(w, now)];
  for (const list of shops) {
    for (const it of list) {
      const src = RECIPE_SOURCE[it.recipeId]?.source;
      assert.ok(src !== "quest" && src !== "achievement", `商店不该出现 ${it.recipeId}（${src}）`);
    }
  }
  // 任务链专属的部件也不能通过通用学习入口绕过去。
  w.workshop.known = w.workshop.known.filter((id) => id !== "part_handle");
  assert.throws(() => WS.learn(w, { recipeId: "part_handle" }, now, []), /委托给|花钱学不到/);
});

test("2026-12-27 用户拍板：中间产物显示分两档、不能售卖；学费只对商店渠道收", () => {
  // ① 中间产物不再显示成「装备」：金属锭 → 素材（material）；共享部件 / 飞艇件 → 特殊物品（special）。
  for (const id of ["ingot_bronze", "ingot_moonbrass", "ingot_adamant"]) {
    assert.equal(WS.catOf(id, A.recipe(id)[2]), "material", `${id}应显示为素材`);
  }
  for (const id of ["part_handle", "part_gem_fluor", "ship_core4"]) {
    assert.equal(WS.catOf(id, A.recipe(id)[2]), "special", `${id}应显示为特殊物品`);
  }
  // 普通可穿戴装备还是 gear，工具还是 tool，别的分类不受影响。
  assert.equal(WS.catOf("gear_woodhelm", A.recipe("gear_woodhelm")[2]), "gear");
  assert.equal(WS.catOf("gear_pick", A.recipe("gear_pick")[2]), "tool");
  assert.equal(WS.catOf("potion_heal", A.recipe("potion_heal")[2]), "potion");
  assert.equal(WS.catOf("potion_meat", A.recipe("potion_meat")[2]), "food");

  // ② 40 件中间产物全部不可售卖（上架、直接卖、自动卖存货三路都拦）。
  const mids = A.RECIPES.filter((r) => r[5]?.ingot || r[5]?.type === "component");
  assert.equal(mids.length, 40, "中间产物数量（12 锭 + 20 毛坯 + 8 飞艇件）");
  for (const r of mids) assert.ok(WS.noSellReason(r[0]), `${r[0]}应被标为不可售`);
  // 普通能卖的（回复药水）不受影响。
  assert.equal(WS.noSellReason("potion_heal"), "");

  // ③ 学费只对商店（shop / smith）收；科技树 / 任务 / 天赋 /
  //    成就 / 学分兑换的配方 cost 报 0，且 learn() 拒绝（它们是点数或任务给的，不是花金币学的）。
  const pub = WS.publicWorkshop(world(), now);
  for (const r of pub.recipes) {
    const src = RECIPE_SOURCE[r.id]?.source || "";
    if (src === "shop" || src === "smith") assert.ok(r.cost > 0, `${r.id}（${src}）应该收钱`);
    else assert.equal(r.cost, 0, `${r.id}（${src}）不该报出学费`);
  }
  // 贤者之石走天赋「等价」：不能直接拿金币学。
  const wt = world();
  wt.workshop.gold = 100000;
  assert.throws(() => WS.learn(wt, { recipeId: "sage_stone" }, now, []), /等价|天赋/);
  // 真商店货照收：配方小铺的 curio 与铁匠铺的锭都能花钱学，学完扣金币。
  const wb = world();
  wb.workshop.gold = 100000;
  const before = wb.workshop.gold;
  const res = WS.learn(wb, { recipeId: "ingot_bronze" }, now, []);
  assert.equal(res.cost, A.recipe("ingot_bronze")[4] * A.RECIPE_LEARN_FACTOR);
  assert.equal(wb.workshop.gold, before - res.cost);
  // 炼好的锭不能直接卖掉。
  const ws = world();
  ws.workshop.goods.push({ uid: "mid-ingot", recipeId: "ingot_bronze", label: "青铜锭", category: "gear", score: 80, quality: "good", qualityLabel: "优良", value: 80 });
  assert.throws(() => WS.sellDirect(ws, { uid: "mid-ingot" }, now, []), /不能卖/);
});

test("旧低阶金属锭、三类墨水和配方槽都有真实下游", () => {
  for (const id of ["ingot_iron", "ingot_steel", "ingot_mithril", "ingot_adamant", "ingot_stariron", "ingot_abyss"]) {
    assert.ok(A.recipe(id), `${id}不存在`);
    // 2026-11-24 修：锭不再是「槽位」（锭是成品，不住在 MATERIALS 里，写进槽位会让
    // brew() 的 material() 查不到 ⇒ 13 个部件全都炼不出来）。现在由 effect.ingotPart
    // 声明，recipeComponents() 翻成 role:"ingot" 的共享部件槽，按 uid 从 goods 里取。
    assert.ok(
      A.RECIPES.some((r) => r[5]?.ingotPart === id),
      `${id}没有配方消耗`,
    );
    assert.ok(
      A.RECIPES.some((r) => A.recipeComponents(r[0]).some((c) => c.role === "ingot" && c.recipeId === id)),
      `${id}没有翻成部件槽`,
    );
  }
  // 回归护栏：任何一个部件的锭槽都必须能在 REC 里查到中文名（否则界面会念 ingot_xxx）。
  for (const r of A.RECIPES) {
    for (const c of A.recipeComponents(r[0])) {
      if (c.role !== "ingot") continue;
      assert.ok(A.recipe(c.recipeId)?.[1], `${r[0]}的锭槽没有中文名：${c.recipeId}`);
      assert.ok(Number(c.count) > 0, `${r[0]}的锭数量错误`);
    }
  }
  for (const id of ["potion_ink_magic", "potion_ink_crystal", "potion_ink_dragon"]) assert.ok(Object.values(A.SCROLL_INK).includes(id), `${id}未接卷轴`);
  for (const r of A.RECIPES) {
    for (const [slot, count] of r[3]) {
      assert.ok(A.material(slot)?.[0] || A.recipe(slot), `${r[0]}槽位不存在：${slot}`);
      assert.ok(Number.isFinite(count) && count > 0, `${r[0]}数量错误`);
    }
    const tier = A.recipeTier(r[0]);
    assert.ok(tier >= 1 && tier <= 6, `${r[0]}阶位错误`);
    assert.ok(r[1] && A.describeEffect(r[5]), `${r[0]}缺名称或说明`);
    const icon = fileURLToPath(new URL(`../public/assets/good-${r[0]}.webp`, import.meta.url));
    assert.ok(existsSync(icon), `${r[0]}缺图标`);
  }
});

test("锭能为部件投料：炼锭 -> 拿锭炼部件 -> 部件进武器", () => {  const w = world(); allowAll(w);
  w.workshop.materials = { ore2: 8, scrap1: 8, wood1: 8, silk2: 8, core3: 8 };
  w.workshop.known.push("ingot_bronze", "part_handle");
  const ingot = WS.craft(w, { recipeId: "ingot_bronze", picked: ["ore2", "ore2", "scrap1"] }, now, []);
  assert.ok(ingot, "青铜锭应能炼成");
  assert.ok(w.workshop.goods.some((g) => g.uid === ingot.uid), "锭进 goods");
  assert.equal(w.workshop.materials.ingot_bronze, undefined, "锭不进 materials");
  const part = WS.craft(
    w,
    { recipeId: "part_handle", picked: ["wood1", "wood1", "silk2"], componentUids: [ingot.uid] },
    now,
    [],
  );
  assert.ok(part, "★ 用锭应能炼成武器把手（这条以前一直是绿的但功能是坏的）");
  assert.ok(!w.workshop.goods.some((g) => g.uid === ingot.uid), "锭炼成后从 goods 里消失");
  // 缺锭要明确拒绝，并且不许先扣基础素材。
  const before = structuredClone(w.workshop.materials);
  assert.throws(
    () => WS.craft(w, { recipeId: "part_handle", picked: ["wood1", "wood1", "silk2"], componentUids: [] }, now, []),
    /缺少部件/,
  );
  assert.deepEqual(w.workshop.materials, before, "缺锭失败不该吞掉基础素材");
});

test("每一阶都有普通纯法杖与普通近战主手（2026-11-24 补 T5/T6）", () => {
  // 背景：T5/T6 原来一把纯 staff 都没有（T5 是 hybrid×2+melee×1、T6 是 hybrid×3+melee×1），
  // 而 hybrid 技能的 requires 只认 hybrid ⇒ 纯法系到这两阶没有自己的主手升级线。
  const isPlain = (id) => !/^(clover_|witch[456]_)/.test(id);
  const byTier = {};
  for (const r of A.RECIPES) {
    const e = r[5] || {};
    if (e.slot !== "hand" || !isPlain(r[0])) continue;
    const kind = A.weaponKindOf({ ...e, recipeId: r[0] });
    const t = A.recipeTier(r[0]);
    byTier[t] = byTier[t] || {};
    byTier[t][kind] = (byTier[t][kind] || 0) + 1;
  }
  for (const t of [1, 2, 3, 4, 5, 6]) {
    assert.ok((byTier[t]?.staff || 0) >= 1, `T${t} 没有普通纯法杖：${JSON.stringify(byTier[t])}`);
    assert.ok((byTier[t]?.melee || 0) >= 1, `T${t} 没有普通近战主手：${JSON.stringify(byTier[t])}`);
  }
  // 这两把是 2026-11-24 补的，兵种/握持必须显式登记（不能靠 atk/mag 兜底）。
  for (const id of ["gear_ether_staff", "gear_worldbranch"]) {
    const r = A.recipe(id);
    assert.ok(r, `${id} 不存在`);
    assert.equal(A.weaponKindOf({ ...r[5], recipeId: id }), "staff", `${id} 该是纯法杖`);
    assert.equal(A.weaponGripOf(id), "two", `${id} 该是双手`);
    assert.ok(r[5].damageMax > 0, `${id} 该有伤害区间`);
    assert.ok(A.recipeDesc(id).length > 0, `${id} 缺描述`);
  }
});

test("飞空艇八件套：四阶 / 任务专属 / 四店不卖 / 八段发图纸 / 集齐航程减半（2026-11-29）", () => {
  // 背景（用户 m03036 抓出来的）：上一版八件标「S 阶」，材料却是坠星核/世界树的树皮/
  // 神魂玉这些六阶料，按 recipeTier 算实际是 EX，且只在 Lv.84+ 的六阶点采得到。
  // 改成 M 版：八件全吃三阶料，做出来是四阶；图纸只走任务链，八件炼成过航程减半。
  const parts = A.SHIP_PARTS;
  assert.equal(parts.length, 8, "八件套应有 8 个部件");
  for (const id of parts) {
    const r = A.recipe(id);
    assert.ok(r, `${id} 不存在`);
    assert.equal(A.recipeTier(id), 4, `${id} 该是四阶（M）`);
    assert.equal(RECIPE_SOURCE[id]?.source, "quest", `${id} 该是任务专属，不许商店卖`);
    for (const [want] of r[3]) {
      assert.ok(
        A.MATERIALS.some((m) => m[0] === want && m[2] <= 3),
        `${id} 的槽位「${want}」不该是高阶料`,
      );
    }
  }
  const ctx = { known: [...parts], city: "salin", alchemyTier: 6, battleTier: 6, source: RECIPE_SOURCE, rule: {} };
  for (const fn of [A.shopFor, A.stallFor, A.smithFor, A.recipeShopFor]) {
    const items = fn("2026-11-29", ctx);
    assert.ok(!items.some((it) => parts.includes(it.id || it.recipeId)), `${fn.name} 在卖飞空艇部件`);
  }
  const chain = chainById("airship");
  assert.ok(chain, "没有「云海造船」这条浮空群岛主线（原 airship 线）");
  assert.equal(chain.stages.length, 8, "八段：一件一段");
  const w = world();
  // 2026-12-28：浮空群岛主线——35 级、到过云港、在云港空港船坞接与交（同四叶草线的口径）。
  assert.equal(chain.needCity, "skyport");
  // 2026-12-28 v2（用户 m08156 B）：浮空主线改成炼金等级 40 开启（不再是战斗 35）。
  assert.equal(chain.minLevel || 0, 0);
  assert.equal(chain.minAlchemyLevel, 40);
  w.visitedCities = { ...(w.visitedCities || {}), skyport: true };
  w.base = "skyport";
  assert.equal(WS.hasOwnAirship(w), false, "空档不该有自己的飞空艇");
  WS.questAccept(w, { chainId: "airship" }, now);
  assert.ok(w.workshop.known.includes("ship_core4"), "接取时该先给动力炉图纸");
  let dockEarned = 0;
  chain.stages.forEach((st, i) => {
    const needId = parts[i];
    w.workshop.crafted[needId] = (w.workshop.crafted[needId] || 0) + 1;
    // v2：备料（累计到手）+ 累计工票门槛也一起满足
    for (const part of st.need.parts || []) {
      if (part.source === "task" && part.need.type === "gained") w.workshop.gained[part.need.material] = part.count;
      if (part.source === "task" && part.need.type === "dockTicketsEarned") w.workshop.dockTicketsEarned = part.count;
    }
    const got = WS.questTurnIn(w, { chainId: "airship" }, now + i * 1000, []);
    dockEarned += got.dockTickets || 0;
  });
  assert.equal(dockEarned, 37, "八段共给 37 张船坞工票（2/3/4/4/5/5/6/8）");
  assert.equal(w.workshop.dockTickets, 37, "工票进的是独立的船坞工票池，不混学园学分");
  assert.equal(WS.hasOwnAirship(w), true, "八件都炼成过才算装好");
  assert.ok(w.workshop.known.includes("ship_lamp4"), "最后一件的图纸要发全");
  // 航程减半：自己的船 45 分钟，别人的班次还是 90 分钟（码头面板在 public.inn.airship）。
  const pub = publicWorld(w, now);
  assert.equal(pub.inn.airship.own, true);
  assert.equal(pub.inn.airship.ms, 45 * 60000);
  const w2 = world();
  assert.equal(publicWorld(w2, now).inn.airship.own, false);
  assert.equal(publicWorld(w2, now).inn.airship.ms, 90 * 60000);
  // 真的飞一趟：任务的 returnAt 必须是 45 分钟以后。
  // 2026-12-27 用户 m03483：飞空艇只在各区域主城 + 浮空群岛各城，霜脊关没有码头了 ⇒
  // 改从萨林（托里斯汀主城）飞到浮空群岛的云港。
  // （w 此时在云港；先搬回萨林再飞，才能测 45 分钟的跨大区域航程。）
  w.base = "salin";
  const ev = [];
  apply(w, { type: "travel_city", args: { city: "skyport", airship: true } }, actor, now, ev);
  assert.equal(w.travel.current.returnAt - now, 45 * 60000, "自己的飞空艇该是 45 分钟");
  assert.equal(w.travel.current.place.actionLabel, "开自己的飞空艇");
});

test("飞空艇新规（2026-12-27 用户 m03483）：只在区域主城 + 浮空群岛各城有码头；浮空群岛只能搭飞空艇", () => {
  // 用户原话：「飞空艇要改，只有几个区域的主城才能用飞空艇，但是浮空群岛每个城市必须用飞空艇，
  // 马车不行因为是浮空岛」。
  const { cityHasAirship, NATIONS } = regionModule;
  const all = NATIONS.flatMap((n) => n.cities.map((c) => ({ ...c, nation: n.id })));
  const hasDock = all.filter((c) => cityHasAirship(c.id));
  // 码头只在：托里斯汀主城萨林、马纳利亚主城马纳利亚学园城、浮空群岛全部 7 城。
  const tristainDocks = hasDock.filter((c) => c.nation === "tristain").map((c) => c.id);
  const manaliaDocks = hasDock.filter((c) => c.nation === "manalia").map((c) => c.id);
  const skyDocks = hasDock.filter((c) => c.nation === "skyisle").map((c) => c.id);
  assert.deepEqual(tristainDocks, ["salin"], "托里斯汀只有主城萨林有飞空艇码头");
  assert.deepEqual(manaliaDocks, ["manaliaacad"], "马纳利亚只有主城学园城有飞空艇码头");
  assert.deepEqual(
    skyDocks.sort(),
    ["anvil", "cloudtop", "duneport", "goldwheat", "gullport", "lampwick", "skyport"],
    "浮空群岛每座城都要有飞空艇码头",
  );
  assert.equal(hasDock.length, 9, "共 9 座城有飞空艇码头");
  // 有飞空艇码头的三个大区域，主城名字要和首都字段对得上（云港 → 卡拉米尔云港）。
  // 焰心帝国/奥瑞旧邦/孤灯群岛还没开放（城市不在 CITY_IDS 里），不检查。
  for (const n of NATIONS) {
    if (!n.cities.some((c) => cityHasAirship(c.id))) continue;
    assert.ok(n.cities.some((c) => c.label === n.capital), `${n.label} 的 capital「${n.capital}」在 city 的 label 里找不到对应项`);
  }

  const at = (base) => {
    const w = world();
    w.base = base;
    w.workshop.gold = 1000;
    w.visitedCities = { ...(w.visitedCities || {}), [base]: true };
    return w;
  };
  const travel = (base, args) => {
    const w = at(base);
    const ev = [];
    apply(w, { type: "travel_city", args }, actor, now, ev);
    return { w, trip: w.travel.current };
  };
  const fails = (base, args, re) => {
    const w = at(base);
    const ev = [];
    assert.throws(() => apply(w, { type: "travel_city", args }, actor, now, ev), re);
  };

  // ① 主城 ↔ 浮空群岛各城：能直飞（90 分钟，没自己的船）
  for (const [from, to] of [["salin", "skyport"], ["salin", "goldwheat"], ["skyport", "salin"], ["manaliaacad", "duneport"], ["salin", "manaliaacad"]]) {
    const { trip } = travel(from, { city: to, airship: true });
    assert.ok(trip?.airship, `${from} → ${to} 该能搭飞空艇`);
    assert.equal(trip.returnAt - now, 90 * 60000);
  }
  // ② 非主城（陆地城）没有码头：不能飞；得先回本区主城；飞也只飞到主城/浮空群岛
  fails("frostgate", { city: "manaliaacad", airship: true }, /没有飞空艇码头.*只有主城.*回萨林/);
  fails("frostgate", { city: "skyport", airship: true }, /回萨林/);
  fails("salin", { city: "frostgate", airship: true }, /飞空艇只到各区域的主城和浮空群岛各城/);
  fails("manaliaacad", { city: "pinewind", airship: true }, /玛卡镇没有飞空艇码头/);
  // ③ 同区陆地城之间照旧走路 / 马车（不关飞空艇的事）
  assert.equal(travel("salin", { city: "frostgate" }).trip.returnAt - now, 40 * 60000);
  const c = travel("salin", { city: "frostgate", coach: true });
  assert.equal(c.trip.coach, true);
  assert.equal(c.trip.returnAt - now, 20 * 60000);
  // ④ 浮空群岛内部：只能搭飞空艇；走路、马车、传送阵全拦
  const sky = travel("skyport", { city: "goldwheat", airship: true });
  assert.ok(sky.trip?.airship, "浮空群岛城里之间能搭飞空艇");
  assert.equal(sky.trip.returnAt - now, 90 * 60000);
  fails("skyport", { city: "goldwheat" }, /浮空群岛各城只能搭飞空艇/);
  fails("skyport", { city: "goldwheat", coach: true }, /浮空岛.*马车/);
  fails("skyport", { city: "goldwheat", teleport: true }, /传送阵通不了浮在云上的岛/);
  // 去过（住过）的浮空城也不给传送 —— 传送阵冷却与否都不影响
  const wSkyVisited = at("salin");
  wSkyVisited.visitedCities.skyport = true;
  assert.throws(
    () => apply(wSkyVisited, { type: "travel_city", args: { city: "skyport", teleport: true } }, actor, now, []),
    /只能搭飞空艇/,
  );
  // ⑤ 浮空群岛 ↔ 别的区域：也只能飞，且目的地要有码头
  fails("skyport", { city: "salin" }, /只能搭飞空艇/);
  fails("skyport", { city: "frostgate", airship: true }, /霜脊关没有飞空艇码头/);
  fails("skyport", { city: "salin", coach: true }, /浮空岛.*马车/);
  // ⑥ 公开给前端的数据：每个能去的城的码头标记 + 浮空群岛标记 + 本城有没有码头
  const pub = publicWorld(at("salin"), now);
  assert.equal(pub.inn.airship.here, true, "萨林有码头");
  assert.equal(pub.inn.airship.ports.length, 9, "飞空艇能去的城只有 9 座");
  const byId = Object.fromEntries(pub.inn.cities.map((x) => [x.id, x]));
  assert.equal(byId.frostgate.hasAirship, false);
  assert.equal(byId.salin.hasAirship, true);
  assert.equal(byId.skyport.hasAirship, true);
  assert.equal(byId.skyport.skyisle, true);
  assert.equal(byId.frostgate.skyisle, false);
  assert.equal(publicWorld(at("frostgate"), now).inn.airship.here, false, "霜脊关没有码头");
  assert.equal(publicWorld(at("skyport"), now).inn.airship.here, true, "云港有码头");
});

test("浮空群岛主线「云海造船」（2026-12-28 v2）：炼金 40 级 + 到过云港 + 人在云港才接得了；接/交/工票都在空港船坞", () => {
  const w = world();
  const q = () => WS.questPanel(w).find((l) => l.id === "airship");
  // 没到过云港、等级不够 —— 都接不了，并给出能看懂的拒绝理由
  assert.equal(q().name, "云海造船");
  assert.equal(q().accepted, false);
  w.visitedCities = { ...(w.visitedCities || {}), skyport: true };
  w.base = "skyport";
  w.levels.alchemy.level = 30;
  assert.equal(q().canAccept, false);
  assert.match(q().why, /炼金等级到 Lv\.40/);
  // 战斗等级不再管：炼金 40 就够了
  w.levels.battle.level = 5;
  w.levels.alchemy.level = 40;
  w.visitedCities = {};
  assert.equal(q().canAccept, false);
  assert.match(q().why, /卡拉米尔云港/);
  // 到过云港、等级够，但人不在云港 ⇒ 仍然办不了
  w.visitedCities = { ...(w.visitedCities || {}), skyport: true };
  w.base = "salin";
  assert.equal(q().canAccept, true, "canAccept 只看等级+到过云港");
  assert.throws(() => WS.questAccept(w, { chainId: "airship" }, now), /卡拉米尔云港.*空港船坞/);
  // 人到云港就能接
  w.base = "skyport";
  WS.questAccept(w, { chainId: "airship" }, now);
  assert.equal(q().accepted, true);
  assert.equal(w.workshop.known.includes("ship_core4"), true, "接下先学着动力炉图纸");
  // 离开云港后交不了
  w.base = "salin";
  w.workshop.crafted.ship_core4 = 1;
  // v2：第一段还要备料（累计到手）—— 山铜×15、火晶×10
  w.workshop.gained = { ...(w.workshop.gained || {}), ore3: 15, fire3: 10 };
  assert.throws(() => WS.questTurnIn(w, { chainId: "airship" }, now, []), /卡拉米尔云港.*空港船坞/);
  // 云港里交第一段：金币 + 2 张工票，工票和学园学分是两个池子
  w.base = "skyport";
  const goldBefore = w.workshop.gold;
  const creditsBefore = w.workshop.credits;
  const got = WS.questTurnIn(w, { chainId: "airship" }, now, []);
  assert.equal(got.gold, 400);
  assert.equal(got.dockTickets, 2);
  assert.equal(w.workshop.gold, goldBefore + 400);
  assert.equal(w.workshop.credits, creditsBefore, "船坞工票不混学园学分");
  assert.equal(w.workshop.dockTickets, 2);
  assert.equal(w.workshop.dockTicketsEarned, 2, "工票累计总账 +2");
  // 面板数据：船坞线单独给 shipyardChains、不算 principalChains；公会那边不重复摆
  const pub = publicWorld(w, now);
  assert.deepEqual(pub.workshop.shipyardChains.map((l) => l.id), ["airship"]);
  assert.ok(!pub.workshop.principalChains.some((l) => l.id === "airship"));
  assert.equal(pub.workshop.questLines.find((l) => l.id === "airship").shipyard, true);
  assert.equal(pub.workshop.questLines.find((l) => l.id === "clover").shipyard, false);
  // 老存档：没有 dockTickets / dockBought 字段也能自动补齐
  const w2 = world();
  delete w2.workshop.dockTickets;
  delete w2.workshop.dockBought;
  w2.base = "skyport";
  assert.throws(() => WS.redeemDock(w2, { id: "dock_pack_fire" }, now, []), /船坞工票不够/);
  assert.equal(w2.workshop.dockTickets, 0, "ensure 会补 0");
  assert.deepEqual(w2.workshop.dockBought, {}, "ensure 会补空对象");
});

test("船坞工票（2026-12-28 7B/v2）：浮空 7 城每日委托多给 3/2/1 张；到云港空港船坞换料包 + 每日限量的云海药水配方", () => {
  // ① 浮空七城各给 3/2/1，其他城（萨林 / 玛拉利亚）0
  const skyCities = ["goldwheat", "skyport", "anvil", "lampwick", "cloudtop", "gullport", "duneport"];
  for (const city of skyCities) {
    const w = world();
    w.base = city;
    const list = WS.commissionList(w, now);
    assert.deepEqual(
      list.map((c) => c.dockTickets),
      [3, 2, 1],
      `${city} 的每日委托该按 3/2/1 给工票`,
    );
    assert.deepEqual(list.map((c) => c.credits), [0, 0, 0], `${city} 不该给学园学分`);
  }
  for (const city of ["salin", "manaliaacad", "pinewind"]) {
    const w = world();
    w.base = city;
    assert.deepEqual(WS.commissionList(w, now).map((c) => c.dockTickets), [0, 0, 0], `${city} 没有船坞工票`);
  }
  // ② 交一单云港委托：拿到 3 张工票
  {
    const w = world();
    w.base = "skyport";
    const c = WS.commissionList(w, now).find((x) => !x.claimed);
    put(w, c.recipeId);
    const ev = cmd(w, "claim_commission", { index: c.index });
    assert.equal(w.workshop.dockTickets, 3);
    assert.equal(w.workshop.credits, 0);
    assert.ok(ev.some((e) => e.type === "commission_claimed"));
  }
  // ③ 兑换只在云港；票不够/满仓被拒，票不扣
  {
    const w = world();
    w.workshop.dockTickets = 20;
    w.base = "salin";
    assert.throws(() => WS.redeemDock(w, { id: "dock_pack_fire" }, now, []), /空港船坞/);
    assert.equal(w.workshop.dockTickets, 20);
    w.base = "skyport";
    assert.throws(() => WS.redeemDock(w, { id: "nope" }, now, []), /没有这一项/);
    // 火晶：2 张/份？
    w.workshop.dockTickets = 3;
    assert.throws(() => WS.redeemDock(w, { id: "dock_pack_fire" }, now, []), /船坞工票不够/);
    assert.equal(w.workshop.dockTickets, 3);
    w.workshop.dockTickets = 4;
    const r = WS.redeemDock(w, { id: "dock_pack_fire" }, now, []);
    assert.equal(r.ok, true);
    assert.equal(w.workshop.dockTickets, 0);
    assert.equal(w.workshop.materials.fire3, 2);
    assert.equal(w.workshop.found.fire3, now);
    // 满仓（已有 99 份）装不下：整单拒掉，不扣票
    w.workshop.dockTickets = 10;
    w.workshop.materials.hide3 = 98;
    assert.throws(() => WS.redeemDock(w, { id: "dock_pack_hide" }, now, []), /装不下了/);
    assert.equal(w.workshop.dockTickets, 10);
    assert.equal(w.workshop.materials.hide3, 98);
    // 四样缺料都在兑换单上、都是浮空采不到的
    const got = [...new Set(WS.DOCK_SHOP.filter((x) => x.give).flatMap((x) => Object.keys(x.give)))].sort();
    assert.deepEqual(got, ["fire3", "hide3", "silk3", "tusk3"]);
    assert.equal(WS.DOCK_SHOP.some((x) => /gear_|ship_/.test(x.id)), false, "7B：只换料，不上装备/飞艇图纸");
    assert.equal(WS.dockShop(w).every((it) => it.icon && (it.kind === "recipe" || it.contents.length > 0)), true);
  }
});

test("魔女的武装：四叶草走完后解封（2026-12-28 全流程模拟发现 sealed 残留），不再永远接不了", () => {
  const w = world();
  const q = () => WS.questPanel(w).find((l) => l.id === "witch");
  // 没走完四叶草线：接不了，理由是「要先交完四叶草-4」，而不是封存文案
  assert.equal(q().sealed, "");
  assert.equal(q().canAccept, false);
  assert.match(q().why, /四叶草/);
  // 走完四叶草：可以接，接了就学会四阶魔女装备图纸
  w.workshop.quests.clover = { accepted: true, done: ["clover-1", "clover-2", "clover-3", "clover-4", "clover-5", "clover-6"], acceptedAt: now };
  assert.equal(q().canAccept, true);
  WS.questAccept(w, { chainId: "witch" }, now);
  assert.equal(q().accepted, true);
  assert.ok(A.RECIPES.some((r) => /^witch4_/.test(r[0])), "魔女四阶装备配方存在");
  // 第一段：炼成一件四阶魔女护具即可交（按制成记录，不吞装备）
  w.workshop.crafted.witch4_hat = 1;
  const got = WS.questTurnIn(w, { chainId: "witch" }, now, []);
  assert.equal(got.gold, 600);
  assert.equal(w.workshop.known.includes("part_blade4"), true, "第一段给四阶刃部/法器核心图纸");
});

test("2026-12-28 v2（用户 m08156 A–F）：四叶草 6 段炼金 35 起 / 云海造船 8 段炼金 40 起；备料读累计、积分读终身总账、开锅不吞库存", () => {
  // ① 两条线都是炼金等级开局（不是战斗等级）；等级不够给出明确理由
  {
    const w = world();
    w.levels.alchemy.level = 30;
    w.levels.battle.level = 99;
    w.base = "manaliaacad";
    w.visitedCities = { manaliaacad: true };
    const q = () => WS.questPanel(w).find((l) => l.id === "clover");
    assert.equal(q().canAccept, false);
    assert.match(q().why, /炼金等级到 Lv\.35/);
    w.levels.alchemy.level = 35;
    assert.equal(q().canAccept, true, "炼金 35 就能接四叶草线（战斗等级不管）");
  }
  // ② 四叶草：段 1 只备料（累计 gained，不扣库存）；清空库存也照样算采过
  {
    const w = world();
    w.levels.alchemy.level = 35;
    w.levels.battle.level = 1;
    w.base = "manaliaacad";
    w.visitedCities = { manaliaacad: true };
    WS.questAccept(w, { chainId: "clover" }, now);
    w.workshop.gained = { herb3: 3, herb1: 8, stone1: 8, berry1: 8 };
    w.workshop.materials = {}; // 花的精光，累计还在
    const st = () => WS.questPanel(w).find((l) => l.id === "clover").stages[0];
    assert.equal(st().ready, true, "累计采到够了就能交备料段");
    assert.equal(st().conditions.length, 4);
    assert.equal(st().conditions.every((c) => c.ok), true);
    WS.questTurnIn(w, { chainId: "clover" }, now, []);
    assert.deepEqual(w.workshop.materials, {}, "备料段不扣库存");
    // 段 2 开锅：炼 1 把素坯；按制成总账，不吞成品
    w.workshop.crafted.clover_sword = 1;
    const st2 = () => WS.questPanel(w).find((l) => l.id === "clover").stages[1];
    assert.equal(st2().ready, true);
    WS.questTurnIn(w, { chainId: "clover" }, now, []);
    // 段 3：炼金 38 才开；学分读终身总账（花掉也照样算）
    w.levels.alchemy.level = 38;
    w.workshop.creditsEarned = 30;
    w.workshop.credits = 0; // 花光余额
    const st3 = () => WS.questPanel(w).find((l) => l.id === "clover").stages[2];
    assert.equal(st3().ready, true, "累计获得 30 学分，余额 0 也能交");
    assert.match(w.workshop.creditsEarned >= 30 ? "ok" : "", /ok/);
  }
  // ③ 四叶草七色必须是不重样的 7 个配方（distinct）
  {
    const w = world();
    w.base = "manaliaacad";
    w.visitedCities = { manaliaacad: true };
    w.levels.alchemy.level = 45;
    w.workshop.quests.clover = { accepted: true, done: ["clover-1", "clover-2", "clover-3"], acceptedAt: now };
    w.workshop.creditsEarned = 60;
    w.workshop.crafted = { clover_sword_agate: 7 };
    const s4 = WS.questPanel(w).find((l) => l.id === "clover").stages[3];
    assert.equal(s4.ready, false, "同一张图纸做 7 次不算七色");
    w.workshop.crafted = { clover_sword_agate: 1, clover_staff_amber: 1, clover_bow_jade: 1, clover_sword_aqua: 1, clover_staff_fluor: 1, clover_bow_obsidian: 1, clover_sword_diamond: 1 };
    assert.equal(WS.questPanel(w).find((l) => l.id === "clover").stages[3].ready, true);
  }
  // ④ 云海造船：段 1 炼成但没备料 → 交不了；备料只读累计；第一段交完 +2 工票进累计总账；等级不够后续段锁着
  {
    const w = world();
    w.levels.alchemy.level = 45;
    w.base = "skyport";
    w.visitedCities = { skyport: true };
    WS.questAccept(w, { chainId: "airship" }, now);
    w.workshop.crafted.ship_core4 = 1;
    const a = () => WS.questPanel(w).find((l) => l.id === "airship");
    assert.equal(a().stages[0].ready, false, "光有成品没备料不算");
    assert.match(a().stages[0].why, /还需 15（山铜）/);
    w.workshop.gained = { ore3: 15, fire3: 10 };
    assert.equal(a().stages[0].ready, true);
    WS.questTurnIn(w, { chainId: "airship" }, now, []);
    assert.equal(w.workshop.dockTicketsEarned, 2, "工票累计总账 +2");
    assert.equal(w.workshop.dockTickets, 2);
    // 第 2 段炼金 40 可做（当前 45）；把等级调回 41 → 第 3 段（42 才开）在到达后会被锁住
    w.workshop.crafted.ship_balloon4 = 1;
    w.workshop.gained = { ...w.workshop.gained, hide3: 20, silk3: 15 };
    assert.equal(a().stages[1].ready, true);
    WS.questTurnIn(w, { chainId: "airship" }, now, []);
    w.levels.alchemy.level = 41;
    w.workshop.crafted.ship_keel4 = 1;
    w.workshop.gained = { ...w.workshop.gained, wood3: 50, ore3: 30 };
    w.workshop.dockTicketsEarned = 20;
    const s3 = a().stages[2];
    assert.equal(s3.locked, true, "炼金 41 < 42，第 3 段锁着");
    assert.equal(s3.ready, false);
    assert.match(s3.why, /炼金等级 Lv\.42/);
    w.levels.alchemy.level = 42;
    assert.equal(a().stages[2].ready, true);
  }
  // ⑤ 投料量加大（用户 E）：龙骨铁木 50、山铜 15；动力炉火晶 10；所有飞艇件单槽 ≤ 99（不超过堆叠上限）
  {
    assert.deepEqual(A.recipe("ship_keel4")[3], [["wood3", 50], ["ore3", 15]]);
    assert.deepEqual(A.recipe("ship_core4")[3], [["ore3", 15], ["fire3", 10]]);
    for (const id of A.SHIP_PARTS) for (const [, n] of A.recipe(id)[3]) assert.ok(n <= 99, `${id} 单槽 ${n} 超过 99 上限`);
    assert.equal(A.mainTagSlot("ship_keel4"), null, "飞艇件仍是写死素材 id 的槽，不吃标签槽阶位闸");
  }
  // ⑥ 限购（用户 C）：装备每件终身限兑 1 次；学园药水配方每周限量；云海药水配方每天限量；料包仍不限
  {
    const w = world();
    w.base = "manaliaacad";
    w.workshop.credits = 100;
    WS.redeemCredit(w, { id: "gear_credit_belt" }, now, []);
    assert.throws(() => WS.redeemCredit(w, { id: "gear_credit_belt" }, now, []), /限兑一次/);
    w.workshop.credits = 100;
    const r = WS.redeemCredit(w, { id: "potion_acad_focus" }, now, []);
    assert.equal(r.kind, "recipe");
    assert.equal(w.workshop.known.includes("potion_acad_focus"), true, "兑的是学会配方");
    assert.throws(() => WS.redeemCredit(w, { id: "potion_acad_focus" }, now, []), /每周限兑一张/);
    const nextWeek = now + 8 * 86400000;
    const r2 = WS.redeemCredit(w, { id: "potion_acad_night" }, nextWeek, []);
    assert.equal(r2.kind, "recipe");
    assert.throws(() => WS.redeemCredit(w, { id: "potion_acad_night" }, nextWeek, []), /每周限兑一张/);
    const w2 = world();
    w2.base = "skyport";
    w2.workshop.dockTickets = 20;
    const d = WS.redeemDock(w2, { id: "dock_recipe_soda" }, now, []);
    assert.equal(d.kind, "recipe");
    assert.equal(w2.workshop.known.includes("potion_sky_soda"), true);
    assert.throws(() => WS.redeemDock(w2, { id: "dock_recipe_soda" }, now, []), /每天限兑一张/);
    // 料包不限次数：同一天连买两次都成
    WS.redeemDock(w2, { id: "dock_pack_fire" }, now, []);
    WS.redeemDock(w2, { id: "dock_pack_fire" }, now, []);
  }
});
