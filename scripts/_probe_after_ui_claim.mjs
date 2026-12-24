import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync("E:/Other/alchemy-cottage/game/state/world.db", { readOnly: true });
const w = JSON.parse(db.prepare("select json from world where id=1").get().json);
console.log("gold:", w.workshop.gold);
console.log("claimed:", Object.keys(w.achievements.claimed || {}).join(","));
console.log("talentBonus:", w.workshop.talentBonus);
const rows = db.prepare("select json from events order by rowid desc limit 6").all();
db.close();
for (const r of rows) {
  const j = JSON.parse(r.json);
  console.log("EVENT", j.type || j.kind, JSON.stringify(j).slice(0, 200));
}
