// 读存档里的成就状态（只读）——注意 world.db 在 game/state 下，不是根目录 state。
import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync("E:/Other/alchemy-cottage/game/state/world.db", { readOnly: true });
const tables = db.prepare("select name from sqlite_master where type = 'table'").all().map((r) => r.name);
console.log("tables:", tables.join(", "));
const cols = db.prepare("pragma table_info(world)").all().map((c) => c.name);
console.log("world cols:", cols.join(", "));
const row = db.prepare("select * from world where id = 1").get();
console.log("row keys:", Object.keys(row).join(", "));
const dataKey = cols.includes("data") ? "data" : cols.includes("json") ? "json" : null;
if (dataKey) {
  const w = JSON.parse(row[dataKey]);
  const s = w.achievements || {};
  console.log("claimed:", JSON.stringify(s.claimed || {}));
  console.log("counters:", JSON.stringify(s.counters || {}));
  console.log("gold:", w.workshop?.gold);
  console.log("top keys:", Object.keys(w).join(", "));
}
