// 定位「小屋打开巨慢」：测 achievementSummary / publicWorld 的耗时，看是不是 achieved 计算爆了
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
const t0 = Date.now();
const db = new DatabaseSync("E:/Other/alchemy-cottage/game/state/world.db", { readOnly: true });
const row = db.prepare("select json from world where id = 1").get();
const loadMs = Date.now() - t0;
const w = JSON.parse(row.json);
console.log(`load world.json: ${loadMs} ms, ${(row.json.length / 1e6).toFixed(1)} MB`);

const A = await import("../src/core/achievements.mjs");
let t = Date.now();
A.syncCounters(w);
console.log("syncCounters x1:", Date.now() - t, "ms");

t = Date.now();
for (let i = 0; i < 10; i++) A.syncCounters(w);
console.log("syncCounters x10:", Date.now() - t, "ms");

t = Date.now();
const sum = A.achievementSummary(w);
console.log("achievementSummary:", Date.now() - t, "ms  points=", sum.points, "cap=", sum.cap, "claimable=", sum.claimable);

t = Date.now();
A.achievementPanel(w);
console.log("achievementPanel:", Date.now() - t, "ms");

t = Date.now();
A.achievementCategories(w);
console.log("achievementCategories:", Date.now() - t, "ms");

t = Date.now();
const c = A.collectSetOf(w);
console.log("collectSetOf:", Date.now() - t, "ms", Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v.size])));
