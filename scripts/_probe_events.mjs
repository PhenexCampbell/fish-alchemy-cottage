import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync("E:/Other/alchemy-cottage/game/state/world.db", { readOnly: true });
const cols = db.prepare("pragma table_info(events)").all();
console.log("events cols:", cols.map(c => c.name).join(","));
const rows = db.prepare("select * from events order by rowid desc limit 40").all();
for (const r of rows) {
  const s = JSON.stringify(r);
  console.log(s.length > 300 ? s.slice(0, 300) + "..." : s);
}
