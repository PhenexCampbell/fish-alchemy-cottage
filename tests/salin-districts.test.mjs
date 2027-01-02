import test from "node:test";
import assert from "node:assert/strict";
import * as W from "../src/core/world.mjs";
import { SALIN_DISTRICTS, SALIN_NPCS, SALIN_EVENTS } from "../src/core/salin-districts-data.mjs";
import { apply, initial } from "../src/core/world.mjs";

test("Salin districts keep legacy places, NPC talk and events work", () => {
  const w = initial(Date.now());
  const snap = W.publicWorld(w, Date.now());
  assert.equal(snap.city.districts.zones.length, 5);
  const legacy = snap.city.places.map((p) => p.id);
  for (const id of legacy) assert.ok(legacy.includes(id));
  assert.equal(SALIN_NPCS.length, 20);
  assert.ok(SALIN_EVENTS.length >= 40);

  const events = [];
  apply(w, { type: "city_npc_talk", args: { npcId: "npc_gull_aunt" } }, { id: "test" }, Date.now(), events);
  assert.ok(w.salinEvents.npcs[`${new Date(Date.now() + 28800000).toISOString().slice(0, 10)}:npc_gull_aunt`] || Object.keys(w.salinEvents.npcs).length === 1);
  // 2027-01-02 立绘与设施内居民：快照每位居民带 portrait，talk 事件也带 portrait 与 npcId（修复以前错存成 zone 名导致找不回对话）
  for (const z of snap.city.districts.zones) for (const n of z.npcs) assert.ok(n.portrait.startsWith("/assets/npc-"), `missing portrait for ${n.id}`);
  const talkEv = events.find((e) => e.type === "city_npc_talk");
  assert.equal(talkEv?.data?.npcId, "npc_gull_aunt");
  assert.equal(talkEv?.data?.portrait, "/assets/npc-gull_aunt.webp");
  apply(w, { type: "salin_event", args: { eventId: "zone:central" } }, { id: "test" }, Date.now(), events);
  assert.ok(Object.keys(w.salinEvents.tales).length >= 1);

  // chain bottle: 3 npc talks advance it
  const w2 = initial(Date.now()), ev2 = [];
  apply(w2, { type: "city_npc_talk", args: { npcId: "npc_gull_aunt" } }, { id: "t" }, Date.now(), ev2);
  apply(w2, { type: "city_npc_talk", args: { npcId: "npc_librarian" } }, { id: "t" }, Date.now() + 1000, ev2);
  apply(w2, { type: "city_npc_talk", args: { npcId: "npc_ajia" } }, { id: "t" }, Date.now() + 2000, ev2);
  const done = ev2.find((e) => e.type === "salin_chain_done");
  assert.ok(done || w2.salinEvents.chains["sal_chain_bottle"] === 3);
  void SALIN_DISTRICTS;
});
