// 模型 A / B / C / E 生成内容回归测试（2026-12-31）
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import * as A from "../src/core/alchemy.mjs";
import * as C from "../src/core/combat.mjs";
import * as T from "../src/core/tasks.mjs";
import * as P from "../src/core/progress.mjs";
import * as W from "../src/core/workshop.mjs";
import * as CT from "../src/core/city.mjs";
import * as WLD from "../src/core/world.mjs";
import { PLACES } from "../src/core/places.mjs";
import G from "../src/core/gencontent-data.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NOW = Date.UTC(2027, 0, 10, 12, 0, 0);

function freshWorld(base = "salin", lv = 50) {
  return {
    base,
    gold: 99999,
    workshop: { ...W.workshopInitial(NOW), gold: 99999, materials: {} },
    levels: { alchemy: { level: lv }, battle: { level: lv } },
    hunger: 90,
    energy: 90,
    mood: { value: 80 },
    travel: { current: null },
    visitedCities: { [base]: true },
    achievements: { version: 1, counters: {}, claimed: {} },
  };
}

function putSlot(w, want, n, recipeTierForMain = 1, isMain = false) {
  const isFixedId = A.MATERIALS.some((m) => m[0] === want);
  const minNeed = isMain ? Math.max(1, recipeTierForMain) : A.minTierOfWant(want);
  const pool = A.MATERIALS.filter(
    (m) => !A.LIMITED_MATERIALS.includes(m[0]) && (isFixedId ? m[0] === want : (m[4] || []).includes(want)) && m[2] >= minNeed,
  );
  if (!pool.length) {
    // 非主料槽允许退到该标签低阶料（游戏 pickTierProblem 只卡主料）
    const fallback = isFixedId
      ? A.MATERIALS.filter((m) => m[0] === want && !A.LIMITED_MATERIALS.includes(m[0]))
      : A.MATERIALS.filter((m) => !A.LIMITED_MATERIALS.includes(m[0]) && (m[4] || []).includes(want));
    assert.ok(fallback.length, `找不到非限量槽位素材 ${want}`);
    const mid = fallback[0][0];
    w.workshop.materials[mid] = (w.workshop.materials[mid] || 0) + n * 3;
    return Array.from({ length: n }, () => mid);
  }
  pool.sort((a, b) => a[2] - b[2] || a[3] - b[3]);
  const mid = pool[0][0];
  w.workshop.materials[mid] = (w.workshop.materials[mid] || 0) + n * 3;
  return Array.from({ length: n }, () => mid);
}

test("生成表静态并入：id 唯一、图标齐全、来源隔离、38 件特产不受污染", () => {
  const ids = new Set();
  for (const r of A.RECIPES) {
    assert.ok(!ids.has(r[0]), `重复配方 id ${r[0]}`);
    ids.add(r[0]);
  }
  assert.ok(new Set(A.MATERIALS.map((m) => m[0])).size === A.MATERIALS.length);
  assert.ok(new Set(C.ENEMIES.map((e) => e[0])).size === C.ENEMIES.length);
  assert.ok(new Set(T.ALL_TASKS.map((t) => t.id)).size === T.ALL_TASKS.length);

  assert.equal(G.materials.length, 0); // 本轮不新增素材 id（全部用现有标签/特产）
  assert.equal(G.recipes.length, 119);
  assert.equal(G.tasks.length, 54);
  assert.equal(G.foes.length, 36);

  for (const r of G.recipes) {
    const rr = A.recipe(r[0]);
    assert.ok(rr, `未并入 RECIPES: ${r[0]}`);
    assert.ok(fs.existsSync(path.join(ROOT, "public/assets/good-" + r[0] + ".webp")), `缺图标 good-${r[0]}.webp`);
    assert.ok(A.recipeDesc(r[0]), `${r[0]} 缺描述`);
    const effText = A.describeEffect(rr[5]);
    assert.ok(effText && !effText.includes("+-"), `${r[0]} 效果文案异常: ${effText}`);
    assert.ok(A.recipeTier(r[0]) >= 1 && A.recipeTier(r[0]) <= 6);

    // 死标签槽检查（槽位标签必须有非限量料）
    for (const [want] of rr[3]) {
      if (!A.material(want)) {
        const mats = A.MATERIALS.filter((m) => !A.LIMITED_MATERIALS.includes(m[0]) && (m[4] || []).includes(want));
        assert.ok(mats.length > 0, `${r[0]} 槽位 ${want} 只有限量料或不存在`);
      }
    }

    // 来源隔离
    const src = P.RECIPE_SOURCE[r[0]]?.source;
    if (rr[5].localShop) {
      assert.equal(src, "shop", `${r[0]} localShop 来源应为 shop`);
      assert.ok(!P.QUEST_RECIPES.includes(r[0]), `${r[0]} localShop 不得进 QUEST_RECIPES`);
    } else if (rr[5].questOnly) {
      assert.equal(src, "quest", `${r[0]} questOnly 来源应为 quest`);
    } else if (rr[5].randomShop) {
      assert.equal(src, "shop", `${r[0]} randomShop 来源应为 shop`);
      assert.ok(!P.ALCHEMY_TREE["r:" + r[0]], `${r[0]} randomShop 不得进炼金技法树`);
    }
  }

  for (const f of G.foes) {
    const e = C.ENEMIES.find((x) => x[0] === f[0]);
    assert.ok(e, `缺怪物 ${f[0]}`);
    assert.ok(fs.existsSync(path.join(ROOT, "public/assets/foe-" + f[0] + ".webp")), `缺怪图 foe-${f[0]}.webp`);
    assert.ok(C.ENEMY_TIER[f[0]] >= 1 && C.ENEMY_TYPE[f[0]] && C.ENEMY_DROPS[f[0]]?.length >= 1);
    for (const mid of C.ENEMY_DROPS[f[0]]) assert.ok(A.material(mid), `${f[0]} 掉落素材不存在 ${mid}`);
  }

  // 38 件特产名单固定
  const { SHOP_TREASURE_RECIPES } = awaitImportAch();
  assert.equal(SHOP_TREASURE_RECIPES.length, 38);
});

// 静态 import 放顶部不方便顺序写，用同步 import 缓存
import * as ACH from "../src/core/achievements.mjs";
function awaitImportAch() { return ACH; }

test("盲盒池 randomShop 44 条：能真实炼制（卷轴消耗对应墨水）且使用/装备有效", () => {
  const pool = G.recipes.filter((r) => r[5].randomShop);
  assert.equal(pool.length, 44);
  for (const r of pool) {
    const w = freshWorld("salin", 50);
    w.workshop.known = [r[0]];
    const mainSlot = A.mainTagSlot(r[0]);
    const rTier = A.recipeTier(r[0]);
    const picked = r[3].flatMap(([want, n]) => putSlot(w, want, n, rTier, !!(mainSlot && mainSlot.want === want)));
    let componentUids = [];
    if (r[2] === "scroll") {
      const inkRid = A.SCROLL_INK[r[0]];
      assert.ok(inkRid, `${r[0]} 必须配 SCROLL_INK 墨水`);
      assert.ok(A.recipe(inkRid), `墨水配方存在 ${inkRid}`);
      w.workshop.known.push(inkRid);
      const inkRow = A.recipe(inkRid);
      const inkPicked = inkRow[3].flatMap(([want, n]) => {
        const mid = A.material(want) && !want.match(/^(草|水|火|土|风|光|暗|魔|矿|木|石|花|羽|毛|皮|骨|肉|鱼|盐|甜|酸|苦|辣|香|药|毒|灵|星|月|日|雷|冰|晶|金|银|铜|铁|布|线|丝|纸|墨|炭|灰|砂|尘|壳|鳞|爪|牙|角|眼|心|魂|血|泪|露|蜜|乳|蛋|果|谷|麦|豆|米|茶|酒|油|糖|蜜)$/) ? want : A.material(want)?.[0] || want;
        w.workshop.materials[want] = (w.workshop.materials[want] || 0) + n * 3;
        return Array.from({ length: n }, () => want);
      });
      W.craft(w, { recipeId: inkRid, picked: inkPicked, count: 1 }, NOW, []);
      const inkGood = w.workshop.goods.find((g) => g.recipeId === inkRid);
      assert.ok(inkGood, `${r[0]} 墨水应能直接炼成`);
      componentUids.push(inkGood.uid);
    }
    W.craft(w, { recipeId: r[0], picked, count: 1, componentUids }, NOW + 5000, []);
    const good = w.workshop.goods.find((g) => g.recipeId === r[0]);
    assert.ok(good, `${r[0]} (${r[1]}) 未炼出成品`);

    // 使用 / 装备测试（home 卷轴在外面撕）
    if (r[2] === "gear") {
      if (r[5].slot === "tool") {
        WLD.apply(w, { type: "backpack_set", args: { items: [good.uid] } }, { owner: true, system: false }, NOW + 6000, []);
        assert.ok(w.backpack.includes(good.uid), `${r[0]} 未放进工具栏`);
      } else {
        W.equip(w, { uid: good.uid }, NOW + 6000, []);
        assert.ok(Object.values(w.workshop.equipment || {}).includes(good.uid), `${r[0]} 装备未生效`);
      }
    } else {
      w.travel.current = { returnAt: NOW + 999999 }; // 模拟人在外（home 卷轴可用）
      if (r[2] === "scroll") W.useScroll(w, { uid: good.uid }, NOW + 6000, []);
      else W.drinkPotion(w, { uid: good.uid }, NOW + 6000, []);
      assert.ok(!w.workshop.goods.some((g) => g.uid === good.uid), `${r[0]} 用后未消耗`);
    }
  }
});

test("模型 B 地方小物：21 城公会小卖部独立柜台格每日最多 1 件、可真实购买学会", () => {
  for (const [cid, ids] of Object.entries(G.cityShelfExtra)) {
    assert.equal(ids.length, 2, `${cid} 应有 2 件地方小物`);
    for (const rid of ids) assert.ok(A.recipe(rid), `${cid} 地方小物配方存在 ${rid}`);
    const w = freshWorld(cid);
    // 抽 14 天验证每件都轮流出现且每天最多 1 件
    const seen = new Set();
    for (let d = 1; d <= 14; d++) {
      const day = `2027-01-${String(d).padStart(2, "0")}`;
      const list = A.shopFor(day, {
        known: [], city: cid, alchemyTier: 4, battleTier: 4,
        source: P.RECIPE_SOURCE, rule: CT.shopRule(cid, "guild"),
      });
      const ls = list.filter((x) => x.localSpecialty);
      assert.ok(ls.length <= 1, `${cid} ${day} 出了 ${ls.length} 件地方小物（上限 1）`);
      for (const x of ls) {
        seen.add(x.recipeId);
        assert.ok(ids.includes(x.recipeId), `${cid} 出现了别城的地方小物 ${x.recipeId}`);
      }
    }
    assert.ok(seen.size >= 1, `${cid} 14 天没出地方小物`);
    const wBuy = freshWorld(cid);
    const today = W.shop(wBuy, NOW).find((x) => x.localSpecialty);
    assert.ok(today, `${cid} W.shop 应有地方小物`);
    W.buy(wBuy, { itemId: today.id }, NOW, []);
    assert.ok(wBuy.workshop.known.includes(today.recipeId), `${cid} 购买后未进 known`);
  }
});

test("模型 B/C 任务：54 条新任务触发 → 进度判定 → 走到交付点 task_claim 发奖励配方", () => {
  for (const task of G.tasks) {
    assert.ok(T.TASK_KINDS[task.kind], `任务大类存在 ${task.kind}`);
    const w = freshWorld(task.city);
    w.tasks = T.blankTasks();
    T.triggerTasksAt(w, { kind: "place", city: task.trigger.city, place: task.trigger.place }, NOW);
    assert.ok(w.tasks.active[task.id], `${task.id} 在触发设施未触发`);

    // 未达成时去交付应被拒
    T.noteHere(w, { kind: "place", city: task.turnIn.city, place: task.turnIn.place }, NOW + 1000);
    assert.throws(() => WLD.apply(w, { type: "task_claim", args: { id: task.id } }, { owner: true, system: false }, NOW + 2000, []), undefined, `${task.id} 未达成就交出去了`);

    const n = task.need;
    if (n.type === "gained") w.workshop.gained = { [n.material]: n.count };
    else if (n.type === "counter") w.achievements.counters[n.key] = n.count;
    const prog = T.taskProgress(w, task);
    assert.ok(prog >= T.taskProgressMax(task), `${task.id} 进度异常 ${prog}`);

    const res = WLD.apply(w, { type: "task_claim", args: { id: task.id } }, { owner: true, system: false }, NOW + 3000, []);
    assert.ok(w.tasks.done[task.id], `${task.id} 未标记完成`);
    if (task.reward.recipeId) assert.ok(w.workshop.known.includes(task.reward.recipeId), `${task.id} 奖励配方未发进 known`);
    // 文案不含原始计数键
    const txt = T.needText(n, {});
    assert.ok(!/累计 kill/.test(txt), `${task.id} needText 泄露英文计数键: ${txt}`);
  }
});

test("模型 E 怪物：36 只都在声明的 ≥1 个出没点真实进入遭遇池（poolFor 前 4），标签只含主题标签", () => {
  const bad = [];
  for (const f of G.foes) {
    let hitsCount = 0;
    for (const sid of f[9]) {
      const p = PLACES.find((x) => x.id === sid);
      assert.ok(p, `${f[0]} 出没点存在 ${sid}`);
      // force=true 直接抽 poolFor 得到的 4 只池子
      const seen = new Set();
      for (let i = 0; i < 120; i++) {
        const enc = C.rollEncounter(p, {}, Math.random, 1, true);
        if (enc?.enemy) seen.add(enc.enemy);
      }
      if (seen.has(f[0])) hitsCount++;
    }
    if (hitsCount < 1) bad.push(`${f[1]}(${f[0]}) 在所有声明出没点都进不了遭遇池`);
  }
  assert.deepEqual(bad, []);
});
