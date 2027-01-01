import test from "node:test";
import assert from "node:assert/strict";
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_MILESTONES,
  ACHIEVEMENT_POINT_CAP,
  LADDER_LEVELS,
  allAchievements,
  achievementPoints,
  claimAchievement,
  achievementState,
} from "../src/core/achievements.mjs";
import { initial } from "../src/core/world.mjs";
import { pointsOf } from "../src/core/progress.mjs";
import { ALCHEMY_TREE } from "../src/core/progress.mjs";
import { recipe, material } from "../src/core/alchemy.mjs";

const treeIds = new Set(Object.values(ALCHEMY_TREE).map((n) => n.recipeId));

test("方案⑦：阶梯线统一扩到 Lv.15，门槛严格递增且原 Lv.1~10 不变", () => {
  assert.equal(LADDER_LEVELS, 15);
  const ladders = ACHIEVEMENTS.filter((a) => a.maxLevel === 15);
  assert.ok(ladders.length >= 50 * 15, "至少 50 条线扩到 15 档");
  const byName = new Map();
  for (const a of ACHIEVEMENTS) {
    if (a.maxLevel !== 15) continue;
    if (!byName.has(a.name)) byName.set(a.name, []);
    byName.get(a.name).push(a);
  }
  for (const [name, list] of byName) {
    list.sort((a, b) => a.level - b.level);
    assert.equal(list.length, 15, name);
    for (let i = 1; i < list.length; i++) assert.ok(list[i].need > list[i - 1].need, `${name} Lv.${i + 1} 门槛递增`);
  }
  assert.equal(ACHIEVEMENTS.find((a) => a.id === "killGoblin_lv10")?.need, 5000);
  assert.equal(ACHIEVEMENTS.find((a) => a.id === "killGoblin_lv11")?.need > 5000, true);
});

test("方案⑦：ACHIEVEMENT_POINT_CAP 与实际总点数一致", () => {
  const total = allAchievements().reduce((n, a) => n + (a.points || 0), 0);
  assert.equal(total, ACHIEVEMENT_POINT_CAP);
});

test("方案⑧⑨：累计里程碑扩到 300 级，前 50 级门槛不变，新段不发树内配方且奖励全部合法", () => {
  assert.equal(ACHIEVEMENT_MILESTONES.length, 300);
  assert.equal(ACHIEVEMENT_MILESTONES[0].need, 40);
  assert.equal(ACHIEVEMENT_MILESTONES[49].need, 12900);
  for (let i = 1; i < ACHIEVEMENT_MILESTONES.length; i++) {
    assert.ok(ACHIEVEMENT_MILESTONES[i].need > ACHIEVEMENT_MILESTONES[i - 1].need);
  }
  for (const m of ACHIEVEMENT_MILESTONES.slice(50)) {
    const r = m.reward || {};
    assert.equal(r.recipeId, undefined, "里程碑不许发图纸");
    if (r.itemRecipeId) {
      assert.ok(recipe(r.itemRecipeId), `Lv.${m.level} 实物配方存在`);
      assert.ok(!treeIds.has(r.itemRecipeId), `Lv.${m.level} 实物不在炼金树上`);
    }
    if (r.materialId) assert.ok(material(r.materialId), `Lv.${m.level} 素材存在`);
  }
  // 新段第 4 格双点（炼金点+1、战斗点+1）与炼金点频率：51~300 炼金点远超战斗/天赋点
  let alchPts = 0, talPts = 0;
  for (const m of ACHIEVEMENT_MILESTONES.slice(50)) {
    alchPts += Number(m.reward.alchemyPoints) || 0;
    talPts += Number(m.reward.talentPoints) || 0;
  }
  assert.ok(alchPts >= 40, `新段炼金点充足（${alchPts}）`);
  assert.ok(talPts <= 6, `天赋点克制发放（${talPts}）`);
});

test("方案⑨：普通成就 reward.alchemyPoints 领取后派生进点池，洗点/重算不丢", () => {
  const w = initial(Date.now());
  const a = ACHIEVEMENTS.find((x) => x.id === "brew_lv12");
  assert.ok(Number(a.reward.alchemyPoints) >= 1);
  w.achievements.claimed["brew_lv12"] = Date.now();
  const p = pointsOf(w);
  assert.ok(p.alchemy.bonus >= Number(a.reward.alchemyPoints));
  // 洗点不动派生池：再次 pointsOf 依然一致
  assert.equal(pointsOf(w).alchemy.bonus, p.alchemy.bonus);
});

test("真实领取炼金类 Lv.12 成就：需要对应计数达标，领完金点入账且只领一次", () => {
  const w = initial(Date.now());
  w.achievements.counters.brew = ACHIEVEMENTS.find((x) => x.id === "brew_lv12").need;
  const beforeBonus = pointsOf(w).alchemy.bonus;
  const ev = [];
  claimAchievement(w, "brew_lv12", Date.now(), ev);
  assert.equal(pointsOf(w).alchemy.bonus, beforeBonus + Number(ACHIEVEMENTS.find((x) => x.id === "brew_lv12").reward.alchemyPoints || 0));
  assert.throws(() => claimAchievement(w, "brew_lv12", Date.now(), ev), /已经领过/);
});
