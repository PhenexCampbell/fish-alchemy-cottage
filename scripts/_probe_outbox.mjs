import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync("E:/Other/alchemy-cottage/game/state/world.db", { readOnly: true });
const t = db.prepare("select name from sqlite_master where type='table'").all();
console.log("tables:", t.map(x=>x.name).join(","));
for (const tb of ["outbox","requests"]) {
  try {
    const rows = db.prepare(`select * from ${tb} order by rowid desc limit 12`).all();
    console.log(`--- ${tb} ${rows.length}`);
    for (const r of rows) { const s = JSON.stringify(r); console.log(s.length>260?s.slice(0,260)+"...":s); }
  } catch(e) { console.log(tb, "ERR", e.message); }
}
