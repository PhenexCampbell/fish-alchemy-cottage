import test from "node:test";
import assert from "node:assert/strict";
import { Store } from "../src/core/store.mjs";
import { MENU, GEAR, dailySupply } from "../src/core/catalog.mjs";
const actor = { id: "daily-guest" };
test("Beijing-day supply is stable across visits and rotates at midnight, with four meals and two drinks", () => {
  const before = Date.parse("2026-11-05T23:59:59+08:00"),
    after = before + 1000;
  const a = dailySupply(before),
    b = dailySupply(after);
  assert.equal(a.day, "2026-11-05");
  assert.equal(b.day, "2026-11-06");
  assert.deepEqual(a, dailySupply(before - 3600000));
  assert.notDeepEqual(a.food, b.food);
  // 小物不再轮换：可选池已经空了（只剩三件常备），哪天都是这三件。
  assert.deepEqual(a.gear, b.gear);
  for (const s of [a, b]) {
    assert.equal(s.food.length, 6);
    assert.equal(new Set(s.food).size, 6);
    assert.equal(
      s.food.filter((id) => MENU.find((x) => x[0] === id)[2] === 30).length,
      4,
    );
    // 随身小物：2026-11-17 用户 m03116 第 2 条「只留炼金套装/露营套装/旅行干粮」，
    // 相机/雨伞/小地图/小毯子这些小物按「A 全删」移除，所以现在只剩三件常备。
    assert.equal(s.gear.length, 3);
    for (const id of ["tent", "ration", "portable_pot"])
      assert.ok(s.gear.includes(id));
  }
});
test("old inventory and packed items survive a new day; unavailable menu submissions fail without decrementing anything", () => {
  let now = Date.parse("2026-11-05T23:59:59+08:00");
  const store = new Store(":memory:", () => now);
  const doCommand = (type, args, id) =>
    store.transact({ type, args, requestId: id }, actor);
  try {
    const today = dailySupply(now),
      tomorrow = dailySupply(now + 1000),
      oldItem = today.food.find((id) => !tomorrow.food.includes(id));
    doCommand(
      "restock",
      { item: oldItem, menuDay: today.day },
      "daily-food-before-midnight",
    );
    const original = store.raw().stock[oldItem];
    now += 1000;
    assert.equal(
      store.snapshot().kitchen.items.find((x) => x.id === oldItem).count,
      original,
    );
    assert.throws(
      () =>
        doCommand(
          "restock",
          { item: oldItem, menuDay: today.day },
          "daily-stale-selection-001",
        ),
      /已更新/,
    );
    assert.throws(
      () =>
        doCommand(
          "restock",
          { item: oldItem, menuDay: tomorrow.day },
          "daily-hidden-selection-01",
        ),
      /没有供应/,
    );
    assert.equal(store.raw().stock[oldItem], original);
    const allowed = tomorrow.food[0],
      cmd = {
        type: "restock",
        args: { item: allowed, menuDay: tomorrow.day },
        requestId: "daily-repeated-food-001",
      };
    store.transact(cmd, actor);
    store.transact(cmd, actor);
    assert.equal(store.raw().stock[allowed], 1);
    // 三件常备天天供应，所以「昨天带了、今天还在」用 tent 验；
    // 「今天没供应的不许塞」这条已经没法用小物触发（可选池空了），
    // 改成断言三件都在 tomorrow.gear 里 —— 供应端不再有「今天不供应」的情况。
    const retained = "tent";
    const raw = store.raw();
    raw.backpack = ["portable_pot", retained];
    store.db
      .prepare("UPDATE world SET json=? WHERE id=1")
      .run(JSON.stringify(raw));
    doCommand(
      "backpack_set",
      { items: ["portable_pot", retained], menuDay: tomorrow.day },
      "daily-retain-existing-001",
    );
    assert.ok(
      store.snapshot().packing.items.find((x) => x.id === retained)
        .packed,
    );
    for (const id of GEAR.map((x) => x[0])) assert.ok(tomorrow.gear.includes(id));
  } finally {
    store.close();
  }
});
test("new meal ids work on a six-item legacy save and training remains a manual activity", () => {
  let now = Date.parse("2026-11-05T12:00:00+08:00");
  const s = new Store(":memory:", () => now);
  try {
    const raw = s.raw();
    raw.stock = {
      tomato: 1,
      wings: 0,
      pork: 0,
      soup: 0,
      milk_tea: 0,
      lemon: 0,
    };
    s.db.prepare("UPDATE world SET json=? WHERE id=1").run(JSON.stringify(raw));
    s.transact(
      {
        type: "restock",
        args: { item: "curry_rice" },
        requestId: "legacy-new-recipe-0001",
      },
      actor,
    );
    assert.equal(s.raw().stock.curry_rice, 1);
    assert.equal(s.raw().stock.tomato, 1);
    s.transact(
      {
        type: "activity",
        args: { name: "train" },
        requestId: "new-training-activity-001",
      },
      actor,
    );
    now += 60000;
    assert.equal(s.snapshot().activity.name, "train");
    assert.equal(s.snapshot().activity.manual, true);
  } finally {
    s.close();
  }
});
