import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync("E:/Other/alchemy-cottage/game/state/world.db", { readOnly: true });
const w = JSON.parse(db.prepare("select json from world where id = 1").get().json);
const A = await import("../src/core/achievements.mjs");

let t = Date.now();
A.achievementPoints(w);
console.log("achievementPoints:", Date.now() - t, "ms");

t = Date.now();
A.allAchievements().forEach((a) => A.doneOf(w, a));
console.log("allAchievements+doneOf x1:", Date.now() - t, "ms");

t = Date.now();
const list = A.achievementPanel(w);
console.log("achievementPanel:", Date.now() - t, "ms");

// 数一次 syncCounters 到底被调了多少次
let n = 0;
const orig = A.syncCounters;
t = Date.now();
A.achievementSummary(w);
console.log("achievementSummary total:", Date.now() - t, "ms");

const W = await import("../src/core/workshop.mjs");
t = Date.now();
const pub = W.publicWorkshop(w);
console.log("publicWorkshop:", Date.now() - t, "ms", "keys:", Object.keys(pub).length);
