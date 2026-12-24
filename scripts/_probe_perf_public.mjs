import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync("E:/Other/alchemy-cottage/game/state/world.db", { readOnly: true });
const w = JSON.parse(db.prepare("select json from world where id = 1").get().json);
const now = Date.now();
const A = await import("../src/core/achievements.mjs");
const W = await import("../src/core/workshop.mjs");
const Wd = await import("../src/core/world.mjs");

const bench = (label, fn, n = 3) => {
  fn(); // warm
  const t = Date.now();
  for (let i = 0; i < n; i++) fn();
  console.log(`${label}: ${((Date.now() - t) / n).toFixed(1)} ms/次`);
};

bench("achievementSummary", () => A.achievementSummary(w));
bench("achievementPanel", () => A.achievementPanel(w));
bench("publicWorld", () => Wd.publicWorld(w, now));
bench("publicWorkshop", () => W.publicWorkshop(w, now));
