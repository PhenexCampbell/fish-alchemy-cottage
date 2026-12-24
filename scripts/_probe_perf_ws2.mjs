import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync("E:/Other/alchemy-cottage/game/state/world.db", { readOnly: true });
const w = JSON.parse(db.prepare("select json from world where id = 1").get().json);
const now = Date.now();
const W = await import("../src/core/workshop.mjs");
const A = await import("../src/core/achievements.mjs");

const bench = (label, fn) => {
  const t = Date.now();
  const r = fn();
  console.log(`${label}: ${Date.now() - t} ms`);
  return r;
};

bench("recipes()", () => W.publicRecipes ? W.publicRecipes(w) : "n/a");
bench("shop(w,now)", () => W.shop(w, now));
bench("stall(w,now)", () => W.stall(w, now));
bench("commissionList", () => W.commissionList(w, now));
bench("questPanel", () => W.questPanel(w, now));
bench("achievementPanel", () => A.achievementPanel(w));
bench("achievementSummary", () => A.achievementSummary(w));
bench("talentPanel", () => W.talentPanel(w, now));
bench("publicWorkshop", () => W.publicWorkshop(w, now));
