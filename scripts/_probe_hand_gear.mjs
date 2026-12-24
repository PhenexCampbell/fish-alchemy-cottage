import { RECIPES, recipeTier } from "../src/core/alchemy.mjs";
const rows = RECIPES.filter(r => r[2] === "gear").map(r => ({ id: r[0], name: r[1], t: recipeTier(r[0]), slot: r[5]?.slot, score: r[4], atk: r[5]?.atk, mag: r[5]?.mag }));
const hand = rows.filter(x => x.slot === "hand");
for (const t of [1,2,3,4,5]) {
  console.log("T"+t, hand.filter(x=>x.t===t).map(x=>`${x.id}:${x.name}:${x.score}:atk${x.atk??"-"}/mag${x.mag??"-"}`).join(" | ") || "(none)");
}
