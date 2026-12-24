import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync("E:/Other/alchemy-cottage/game/state/world.db", { readOnly: true });
const row = db.prepare("select json from world where id=1").get();
const w = JSON.parse(row.json);
const hist = Array.isArray(w.travel?.history) ? w.travel.history : [];
console.log("history len:", hist.length);
for (const t of hist.slice(-6)) {
  console.log(JSON.stringify({
    place: t.place?.id, label: t.place?.label,
    battleCount: t.battleCount,
    hasBattle: !!t.battle,
    battleLabel: t.battle?.label, outcome: t.battle?.outcome,
    battles: Array.isArray(t.battles) ? t.battles.map(b => `${b.label}:${b.outcome}`) : null,
    battleExp: t.battleExp,
    loot: (t.loot || []).length,
    returnedAt: t.returnedAt,
  }));
}
console.log("--- current trip:", JSON.stringify(w.travel?.trip ? { place: w.travel.trip.place?.id, battleCount: w.travel.trip.battleCount, battles: w.travel.trip.battles, battle: w.travel.trip.battle } : null));
console.log("--- gather:", JSON.stringify(w.gather ? { phase: w.gather.phase, battle: w.gather.battle, destination: w.gather.destination } : null));
console.log("--- counters hunt:", w.achievements?.counters?.hunt, "huntBoss:", w.achievements?.counters?.huntBoss);
console.log("--- enemiesBeaten keys:", Object.keys(w.enemiesBeaten || {}).length);
const lv = w.levels || {};
console.log("--- levels:", JSON.stringify(lv));
