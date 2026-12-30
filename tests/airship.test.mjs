import test from "node:test";
import assert from "node:assert/strict";
import { Store } from "../src/core/store.mjs";
import { SHIP_PARTS } from "../src/core/alchemy.mjs";

let nowMs = Date.now();
let seq = 1;

function grantShip(s) {
  const w = s.raw();
  w.workshop.crafted = w.workshop.crafted || {};
  for (const id of SHIP_PARTS) w.workshop.crafted[id] = 1;
  w.workshop.materials = { herb1: 30, water1: 30 };
  w.workshop.known = Array.from(new Set([...(w.workshop.known || []), "potion_heal"]));
  w.base = "salin";
  w.energy = 40;
  w.hunger = 50;
  w.stock.tomato = 3;
  s.db.prepare("UPDATE world SET json=? WHERE id=1").run(JSON.stringify(w));
}

const run = (s, type, args = {}) => s.transact({ requestId: `test-airship-${seq++}-${Math.random().toString(36).slice(2)}`, type, args }, { id: "tester" });

test("飞空艇：未造齐八件套不能上船；造齐后在有码头城市可上船，卧室睡觉与景观去逛逛生效", () => {
  const s = new Store(":memory:", () => nowMs);
  assert.throws(() => run(s, "airship_act", { act: "board" }), /还没造出/);
  grantShip(s);
  // 在没有码头的城市不能上自己的飞空艇
  {
    const w = s.raw(); w.base = "frostgate";
    s.db.prepare("UPDATE world SET json=? WHERE id=1").run(JSON.stringify(w));
  }
  assert.throws(() => run(s, "airship_act", { act: "board" }), /没有飞空艇码头/);
  {
    const w = s.raw(); w.base = "salin";
    s.db.prepare("UPDATE world SET json=? WHERE id=1").run(JSON.stringify(w));
  }
  const r1 = run(s, "airship_act", { act: "board" });
  assert.equal(r1.airship.aboard, true);
  assert.equal(r1.location, "airship");
  // 卧室睡觉
  const eBefore = r1.energy;
  const r2 = run(s, "airship_act", { act: "sleep" });
  assert.ok(r2.energy > eBefore, `energy ${r2.energy} > ${eBefore}`);
  // 纯介绍景观位「去逛逛」：第一次有文本，重复逛同日不重复发奖励
  const r3 = run(s, "airship_act", { act: "stroll", spotId: "corridor" });
  assert.ok(r3.ok === true || r3.airship?.strollNotes?.corridor, JSON.stringify(r3.airship?.strollNotes));
  assert.ok(r3.airship.strollNotes.corridor, "strollNotes 记录了见闻");
});

test("飞空艇：温室不需设为激活家也能种/收，航行45分钟途中吃喝炼金正常，到港自动留在船上", () => {
  const s = new Store(":memory:", () => nowMs);
  grantShip(s);
  // 家设成 salin，基地换到 manaliaacad（且当前不是家），但先上船（manaliaacad 有码头）后回 base 校验
  {
    const w = s.raw();
    w.base = "manaliaacad"; w.home = "salin";
    w.garden.seeds.moss = 5;
    s.db.prepare("UPDATE world SET json=? WHERE id=1").run(JSON.stringify(w));
  }
  run(s, "airship_act", { act: "board" });
  // 船停在 manaliaacad，家却在 salin：在船上温室应能种地（3A）
  const rg = run(s, "garden_plant_all", {});
  assert.ok(rg.airship.aboard);
  // 驾驶台起航去萨林
  const rf = run(s, "travel_city", { city: "salin", airship: true });
  assert.equal(rf.airship.flying, true);
  assert.equal(rf.airship.aboard, true);
  assert.equal(rf.airship.trip.returnAt - rf.airship.trip.departedAt, 45 * 60000);
  // 航行途中喝茶（库存 milk_tea 准备 2 份）
  {
    const w = s.raw(); w.stock.milk_tea = 2; w.hunger = 50;
    s.db.prepare("UPDATE world SET json=? WHERE id=1").run(JSON.stringify(w));
  }
  const rt = run(s, "activity", { name: "tea" });
  assert.equal(rt.airship.flying, true);
  // 航行途中在炼金工房开锅（不带便携锅，用船上储物箱存货）
  const rb = run(s, "alchemy_brew", { recipeId: "potion_heal", picked: ["herb1", "water1"], count: 1 });
  assert.ok(rb.ok);
  // 航行途中禁下船
  assert.throws(() => run(s, "airship_act", { act: "leave" }), /飞在天上呢/);
  // 时间快进到航程结束 +1 分钟，settle 后应到港且 aboard=true、base=salin
  nowMs += 46 * 60000;
  const rs = s.snapshot();
  assert.equal(rs.airship.flying, false);
  assert.equal(rs.airship.aboard, true);
  assert.equal(rs.airship.base, "salin");
  // 下船进港
  const rl = run(s, "airship_act", { act: "leave" });
  assert.equal(rl.airship.aboard, false);
  assert.notEqual(rl.location, "airship");
  s.db.close();
});
