import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync("E:/Other/alchemy-cottage/game/state/world.db", { readOnly: true });
const w = JSON.parse(db.prepare("select json from world where id = 1").get().json);
const now = Date.now();
const W = await import("../src/core/workshop.mjs");

const bench = (label, fn, n = 1) => {
  const t = Date.now();
  let r;
  for (let i = 0; i < n; i++) r = fn();
  console.log(`${label}: ${((Date.now() - t) / n).toFixed(0)} ms/次`);
  return r;
};

const pub = bench("publicWorkshop", () => W.publicWorkshop(w, now));
console.log("  keys:", Object.keys(pub || {}).length);
