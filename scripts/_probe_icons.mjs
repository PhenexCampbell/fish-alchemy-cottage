import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { achievementSummary } from "../src/core/achievements.mjs";
const db = new DatabaseSync("E:/Other/alchemy-cottage/game/state/world.db", { readOnly: true });
const w = JSON.parse(db.prepare("select json from world where id=1").get().json);
db.close();
const s = achievementSummary(w);
for (const c of s.categories) {
  const p = `E:/Other/alchemy-cottage/game/public/assets/${c.icon}.webp`;
  console.log(c.cat, "icon=" + c.icon, fs.existsSync(p) ? "OK" : "MISSING", c.done + "/" + c.total);
}
console.log("--- regions ---");
for (const r of s.regions) console.log(r.name, r.total, JSON.stringify(r.cities?.[0] || null));
console.log("--- milestone queue ---");
console.log(JSON.stringify(s.milestoneQueue, null, 1));
