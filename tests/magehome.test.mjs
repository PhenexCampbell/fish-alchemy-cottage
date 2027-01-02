import test from "node:test";
import assert from "node:assert/strict";
import { initial, apply, publicWorld } from "../src/core/world.mjs";

test("云港魔导工房：不能直接设为家，须走完产权任务并支付10W金币购买", () => {
  const w = initial(Date.now());
  w.base = "skyport";
  w.visitedCities = { skyport: true };
  w.city.visits = { tower: 1 };

  // 1. 直接 set_home 到 skyport 必须拒绝
  assert.throws(
    () => apply(w, { type: "set_home", args: { city: "skyport" } }, { id: "t" }, Date.now(), []),
    /魔导工房还不能直接安家/,
  );

  // 2. 地点 id 仍是 tower，但名字已是「魔导工房」且 enter = magehome
  const snap0 = publicWorld(w, Date.now());
  const tower = snap0.city.places.find((p) => p.id === "tower");
  assert.equal(tower.label, "魔导工房");
  assert.equal(tower.enter, "magehome");

  // 3. 未买完时，若老存档 home 意外是 skyport，publicWorld 的 home 也回退到 salin
  w.home = "skyport";
  assert.equal(publicWorld(w, Date.now()).region.home, "salin");
  w.home = "salin";

  // 4. 公会普通列表与船坞面板都不包含这条专属线（走 guild.ts 的过滤口径：!principal && !shipyard）
  const ql = publicWorld(w, Date.now()).workshop.questLines || [];
  assert.ok(ql.every((l) => l.mageHome || l.homeLine !== "magehome"), "line 应标记 mageHome 以供面板隔离");
  w.levels.alchemy = { level: 40, xp: 0 };

  // 5. 接取产权任务（必须在 skyport）
  w.base = "salin";
  assert.throws(() => apply(w, { type: "quest_accept", args: { chainId: "magehome" } }, { id: "t" }, Date.now(), []), /魔导工房/);
  w.base = "skyport";
  apply(w, { type: "quest_accept", args: { chainId: "magehome" } }, { id: "t" }, Date.now(), []);

  const ev = [];
  const now = Date.now();
  // 第一阶段：魔石20 山铜20 魔导卷轴2（用终身 craftedAt 模拟炼成）
  w.workshop.gained = { ...(w.workshop.gained || {}), core3: 30, ore3: 30, wood3: 50, fire3: 40 };
  w.workshop.craftedAt = { ...(w.workshop.craftedAt || {}), scroll_arcane: { count: 5, at: now - 1000 }, potion_heal: { count: 20, at: now - 500 } };
  w.workshop.crafted = { ...(w.workshop.crafted || {}), scroll_arcane: 5, potion_heal: 20 };
  w.workshop.gold = 105000;
  // 第3段要 5 次委托历史
  w.workshop.claimHistory = Array.from({ length: 5 }, (_, i) => ({ at: now - 5000 + i, reward: 100, quest: "" }));
  // 第5段要累计击杀 30（counters.hunt）
  w.achievements = w.achievements || {};
  w.achievements.counters = { ...(w.achievements.counters || {}), hunt: 50 };

  for (let i = 0; i < 5; i++) {
    apply(w, { type: "quest_turnin", args: { chainId: "magehome" } }, { id: "t" }, now + i * 1000, ev);
  }
  // 5 段交完，但还没买，依然不能设为家
  assert.throws(
    () => apply(w, { type: "set_home", args: { city: "skyport" } }, { id: "t" }, now + 6000, []),
    /不能直接安家/,
  );

  // 前5段奖励金币已全部入账（1500+2000+2500+3500+5000=14500，加上初始105000=119500）
  const goldAfterFive = w.workshop.gold;
  assert.equal(goldAfterFive, 105000 + 14500);
  // 第6段：10W 金币房款扣款（阶段奖励 gold=0）
  apply(w, { type: "quest_turnin", args: { chainId: "magehome" } }, { id: "t" }, now + 7000, ev);
  assert.equal(w.workshop.gold, goldAfterFive - 100000);

  // 买完后可以设为家，且 homeScene 在后端 home=skyport
  apply(w, { type: "set_home", args: { city: "skyport" } }, { id: "t" }, now + 8000, []);
  assert.equal(publicWorld(w, now + 9000).region.home, "skyport");
});
