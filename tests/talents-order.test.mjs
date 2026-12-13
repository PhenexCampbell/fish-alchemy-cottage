// 天赋顺序门槛（用户 m03712「天赋需要按照顺序，不点第一层第二层不允许点」）
//
// 口径：前置 = 同一系里**视觉上一层**（按 state/talents-layout.json 的 row 排完序的前一格），
// 不是代码数组顺序。这条测试把三件事钉住：
//   1) 第一层随便点；
//   2) 第二层没点第一层 → 拒绝，且报错里点名要先点哪个；
//   3) 点过第一层之后第二层就开；快照里第二层带 needLabel、canRank=false。
import test from "node:test";
import assert from "node:assert/strict";

import {
  TALENTS_OF,
  canRankUp,
  prevTalentIdOf,
  talentOrderCheck,
  talentSnapshot,
} from "../src/core/talents.mjs";
import { layoutRowsOf } from "../src/core/talent-layout.mjs";

const LV = 100; // 20 点，点数不会是瓶颈

test("天赋顺序：第一层随便点，第二层没点第一层就点不了", () => {
  const order = layoutRowsOf("travel").map((r) => r.id);
  assert.ok(order.length >= 2, "旅行系应该有布局");
  const first = order[0];
  const second = order[1];

  // 第一层：没有前置
  assert.equal(prevTalentIdOf(first), "", "第一层不该有前置");
  assert.equal(canRankUp({}, first, LV).ok, true, "第一层应该能点");

  // 第二层：上一层没点 ⇒ 拒
  const blocked = canRankUp({}, second, LV);
  assert.equal(blocked.ok, false);
  assert.match(blocked.why, /先点/, "报错要说清是先点上一层");

  // 点过第一层之后 ⇒ 开
  assert.equal(canRankUp({ [first]: 1 }, second, LV).ok, true, "上一层点过后第二层应该能点");
});

test("天赋顺序：前置按视觉顺序算，不是代码数组顺序", () => {
  // 战斗系布局 row 顺序是 combat_slot7 → t_armorbreak → t_combo → t_dualwield …
  const order = layoutRowsOf("combat").map((r) => r.id);
  assert.equal(order[0], "combat_slot7", "战斗第一层应该是布局 row=0 那个");
  const codeOrder = TALENTS_OF.combat.map((t) => t.id);
  assert.notDeepEqual(order, codeOrder, "布局顺序和代码顺序本来就不是一回事，这条测试防的就是有人改成代码顺序");
  assert.equal(prevTalentIdOf("t_combo"), "t_armorbreak", "连击的前置是视觉上一层「破甲」");
});

test("天赋顺序：只点了第三层的老存档，第四层照样开（前置看相邻那一格）", () => {
  const order = layoutRowsOf("combat").map((r) => r.id);
  const third = order[2];
  const fourth = order[3];
  const ranks = { [third]: 1 };
  assert.equal(talentOrderCheck(ranks, fourth).ok, true);
  assert.equal(canRankUp(ranks, fourth, LV).ok, true);
});

test("天赋顺序：快照里没轮到的格子带 needLabel 且 canRank=false", () => {
  const snap = talentSnapshot(LV, {});
  const branch = snap.branches.find((b) => b.key === "combat");
  const rows = branch.talents;
  assert.equal(rows[0].canRank, true, "第一层能点");
  assert.equal(rows[0].needLabel, "");
  assert.equal(rows[1].canRank, false, "第二层没轮到");
  assert.equal(rows[1].needLabel, rows[0].label, "needLabel 应该是上一层名字");
});