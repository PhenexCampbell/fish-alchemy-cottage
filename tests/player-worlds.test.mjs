import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Store } from "../src/core/store.mjs";
import { makeServer } from "../src/server.mjs";
import { removeTestDirectory } from "./helpers.mjs";

test("multiple accounts have independent worlds; test maps never touch host", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fatfish-accounts-"));
  const file = path.join(dir, "world.db");
  const players = path.join(dir, "players");
  let store, server;
  try {
    store = new Store(file);
    ({ server } = makeServer({ allowedOrigins: ["http://test.local"], players: { database: players } }, { store }));
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const base = `http://127.0.0.1:${server.address().port}`;
    const post = async (route, body = {}, cookie = "") => {
      const r = await fetch(`${base}/api/room-${route}`, { method: "POST", headers: { origin: "http://test.local", "content-type": "application/json", cookie }, body: JSON.stringify(body) });
      return { status: r.status, body: await r.json(), cookie: r.headers.get("set-cookie")?.split(";")[0] || cookie };
    };
    const hostBefore = store.raw();
    const fish = await post("select-account", { account: "host" });
    assert.equal(fish.body.identity.playerId, "host");
    assert.equal((await post("state", {}, fish.cookie)).body.city.id, hostBefore.base);
    const testAccount = await post("select-account", { account: "test" });
    assert.equal(testAccount.body.identity.playerId, "test");
    const testState = await post("state", {}, testAccount.cookie);
    assert.ok(testState.body.revision >= 0);
    assert.equal(Object.keys(testState.body.cities).length, 21);
    assert.ok(Object.values(testState.body.cities).every((c) => c.sandbox));
    assert.ok(testState.body.gather.places.every((p) => p.here && p.tierOk));
    const visit = await post("action", { command: { type: "city_visit", args: { place: "fountain" }, requestId: "test-account-fountain-001" } }, testAccount.cookie);
    assert.equal(visit.body.ok, true);
    assert.equal(visit.body.city.visited.fountain, 1);
    assert.equal(store.raw().city.visits.fountain || 0, 0);
    const back = await post("state", {}, fish.cookie);
    assert.equal(back.body.revision, store.raw().revision);
    assert.equal(back.body.city.visited.fountain || 0, 0);
    assert.ok(fs.existsSync(path.join(players, "test", "world.db")));
    const firstGuest = await post("select-account", { account: "guest" });
    const secondGuest = await post("select-account", { account: "guest" });
    assert.notEqual(firstGuest.body.identity.playerId, secondGuest.body.identity.playerId);
    assert.equal((await post("state", {}, firstGuest.cookie)).body.city.id, "salin");

    // 旧入口「访客进入」(enter) 也必须返回带 playerId 的身份，切回鱼鱼后界面才认得当前是哪个账号
    const viaEnter = await post("enter", { qq: "" });
    assert.equal(viaEnter.body.identity.playerId, "host");
    // 已有测试档若丢了 sandbox 或 visitedCities 不全，重开时要补齐
    const { PlayerStores } = await import("../src/core/player-stores.mjs");
    const ps = new PlayerStores({ root: dir, primary: store, database: players });
    ps.open("test");
    const testStore = ps.stores.get("test");
    const tw = testStore.raw();
    tw.sandbox = null;
    tw.visitedCities = { salin: true };
    testStore.db.prepare("UPDATE world SET json=? WHERE id=1").run(JSON.stringify(tw));
    ps.prepareTest(testStore);
    const fixed = testStore.raw();
    assert.equal(fixed.sandbox.allMaps, true);
    assert.equal(Object.keys(fixed.visitedCities).length, 21);
    ps.close();
  } finally {
    if (server) await new Promise((r) => server.close(r));
    if (store) store.close();
    await new Promise((r) => setTimeout(r, 120));
    removeTestDirectory(dir);
  }
});
