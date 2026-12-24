// 日常委托（2026-12-21 用户 m02333/m02535）：五条小活的回归测试。
// 盯三件事：①每种活的增量判定只认接单之后 ②经验走对线（讨伐→战斗，其余→炼金）
// ③送包裹不搬据点、到点自动结算 ④软上限按同类第几单抬高数量、经验金币不变。
import test from "node:test";
import assert from "node:assert/strict";
import { Store } from "../src/core/store.mjs";
import { settle } from "../src/core/world.mjs";
import { errandPanel } from "../src/core/errands.mjs";
import { levelsOf } from "../src/core/levels.mjs";
import { RECIPES } from "../src/core/alchemy.mjs";

const noon = Date.parse("2026-12-21T10:00:00+08:00");

function makeStore(now) {
  const s = new Store(":memory:", () => now.v);
  let rid = 0;
  const tx = (type, args) =>
    s.transact(
      { type, args, requestId: "t-" + String(++rid).padStart(8, "0") },
      { id: "test" },
    );
  const mutate = (fn) => {
    const x = s.raw();
    fn(x);
    s.db.prepare("UPDATE world SET json=? WHERE id=1").run(JSON.stringify(x));
  };
  return { s, tx, mutate };
}

test("面板五条 + 讨伐写清刷新地", () => {
  const now = { v: noon };
  const { s } = makeStore(now);
  const p = errandPanel(s.raw(), now.v);
  assert.equal(p.types.length, 5);
  const hunt = p.types.find((t) => t.type === "hunt");
  assert.ok(hunt.desc.includes("去「"), hunt.desc);
  s.close();
});

test("素材单：接单后补货能交，扣货、给炼金经验和金币", () => {
  const now = { v: noon };
  const { s, tx, mutate } = makeStore(now);
  tx("errand_accept", { type: "material" });
  const t = errandPanel(s.raw(), now.v).types.find((x) => x.type === "material");
  mutate((w) => {
    w.workshop.materials[t.target] = (w.workshop.materials[t.target] || 0) + t.need;
  });
  const exp0 = levelsOf(s.raw()).alchemy.exp;
  const gold0 = s.raw().workshop.gold;
  tx("errand_deliver", { type: "material" });
  const w = s.raw();
  assert.equal(w.workshop.materials[t.target] || 0, 0, "货要扣掉");
  assert.ok(
    levelsOf(w).alchemy.level > 1 || levelsOf(w).alchemy.exp > exp0,
    "要给炼金经验",
  );
  assert.ok(w.workshop.gold > gold0, "要给金币");
  s.close();
});

test("讨伐单：接单前的击杀不算数，交单会被拒", () => {
  const now = { v: noon };
  const { s, tx, mutate } = makeStore(now);
  // 接单前先记一批旧账（999 只），接单快照要把它算作"起点"，而不是可交的量
  mutate((w) => {
    w.tasks = w.tasks || { counters: {} };
    w.tasks.counters = w.tasks.counters || {};
    w.tasks.counters["kill:forest"] = 999;
  });
  tx("errand_accept", { type: "hunt" });
  assert.throws(() => tx("errand_deliver", { type: "hunt" }), /只打了 0 只/);
  s.close();
});

test("讨伐单：接单后打够数量能交，给的是战斗经验", () => {
  const now = { v: noon };
  const { s, tx, mutate } = makeStore(now);
  tx("errand_accept", { type: "hunt" });
  const t = errandPanel(s.raw(), now.v).types.find((x) => x.type === "hunt");
  mutate((w) => {
    w.tasks = w.tasks || { counters: {} };
    w.tasks.counters = w.tasks.counters || {};
    w.tasks.counters[`kill:${t.spot}`] =
      (w.tasks.counters[`kill:${t.spot}`] || 0) + t.need;
  });
  const lv0 = levelsOf(s.raw()).battle;
  tx("errand_deliver", { type: "hunt" });
  const lv1 = levelsOf(s.raw()).battle;
  assert.ok(lv1.exp > lv0.exp || lv1.level > lv0.level, "要给战斗经验");
  assert.equal(levelsOf(s.raw()).alchemy.exp, 0, "不该串到炼金线");
  s.close();
});

test("软上限：同类今天第 N 单要交的数量变大，经验金币不变", () => {
  const now = { v: noon };
  const { s, tx, mutate } = makeStore(now);
  const before = errandPanel(s.raw(), now.v).types.find((x) => x.type === "garden");
  tx("errand_accept", { type: "garden" });
  mutate((w) => {
    w.achievements.counters.gardenHarvest =
      (w.achievements.counters.gardenHarvest || 0) + before.need;
  });
  tx("errand_deliver", { type: "garden" });
  const after = errandPanel(s.raw(), now.v).types.find((x) => x.type === "garden");
  assert.equal(after.seq, 2);
  assert.ok(after.need > before.need, `第2单要求 ${after.need} 应大于第1单 ${before.need}`);
  assert.equal(after.exp, before.exp, "经验不能跟着变");
  assert.equal(after.gold, before.gold, "金币不能跟着变");
  s.close();
});

test("送包裹：没去过的城不许去；去过能上路；到点自动结算并清行程", () => {
  const now = { v: noon };
  const { s, tx, mutate } = makeStore(now);
  assert.throws(() => tx("errand_parcel", { city: "frostgate" }), /还没去过/);
  mutate((w) => {
    w.visitedCities = { ...(w.visitedCities || {}), frostgate: { at: now.v } };
    w.travel.current = null;
  });
  tx("errand_parcel", { city: "frostgate" });
  const trip = s.raw().travel.current;
  assert.ok(trip?.isParcel, "要挂一条送包裹行程");
  assert.equal(s.raw().travel.current.place.action, "parcel");
  now.v = trip.returnAt + 60000;
  mutate((w) => settle(w, now.v, []));
  const w = s.raw();
  assert.equal(w.travel.current, null, "回来要清掉行程");
  assert.ok(w.errands.history.some((h) => h.type === "package"), "要记一笔历史");
  s.close();
});

test("拆卷：没有的学会进配方书，已有的折成金币", () => {
  const now = { v: noon };
  const { s, tx, mutate } = makeStore(now);
  const curio = RECIPES.find(
    (r) => r[2] === "curio" && !s.raw().workshop.known.includes(r[0]),
  );
  mutate((w) => {
    errandPanel(w, now.v); // 先把 w.errands 建出来
    w.errands.scrolls.push({ uid: "scr-1", recipeId: curio[0], at: now.v });
  });
  tx("errand_open", { uid: "scr-1" });
  assert.ok(s.raw().workshop.known.includes(curio[0]), "要学会这张配方");
  mutate((w) => {
    w.errands.scrolls.push({ uid: "scr-2", recipeId: curio[0], at: now.v });
  });
  const gold0 = s.raw().workshop.gold;
  tx("errand_open", { uid: "scr-2" });
  assert.ok(s.raw().workshop.gold > gold0, "已经有了的折金币");
  s.close();
});
