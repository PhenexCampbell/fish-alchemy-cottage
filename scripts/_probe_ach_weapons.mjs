// 列出所有武器配方（按 tier 排序）+ 药水配方
import { RECIPES, WEAPON_KIND, recipeTier } from "../src/core/alchemy.mjs";
const wk = new Set(Object.keys(WEAPON_KIND));
const weapons = RECIPES.filter((r) => wk.has(String(r[0])))
  .map((r) => ({ id: r[0], name: r[1], tier: recipeTier(r[0]), kind: WEAPON_KIND[r[0]], cost: r[4] }))
  .sort((a, b) => a.tier - b.tier || a.cost - b.cost);
console.log("武器总数 =", weapons.length);
for (const t of [1, 2, 3, 4, 5]) {
  const rows = weapons.filter((w) => w.tier === t);
  console.log(`T${t}(${rows.length}):`, rows.map((w) => `${w.id}:${w.name}:${w.cost}`).join(" | "));
}
console.log("\n--- 药水/卷轴（potion 类）---");
const potions = RECIPES.filter((r) => r[2] === "potion").map((r) => ({ id: r[0], name: r[1], tier: recipeTier(r[0]), cost: r[4] }));
for (const t of [1, 2, 3, 4, 5]) {
  const rows = potions.filter((p) => p.tier === t);
  if (rows.length) console.log(`T${t}:`, rows.map((p) => `${p.id}:${p.name}`).join(" | "));
}
console.log("\n--- 素材按 tier 名 ---");
const { MATERIALS } = await import("../src/core/alchemy.mjs");
for (const t of [1, 2, 3, 4, 5]) {
  const rows = MATERIALS.filter((m) => m[2] === t);
  console.log(`T${t}(${rows.length}):`, rows.map((m) => `${m[0]}:${m[1]}`).join(" "));
}
