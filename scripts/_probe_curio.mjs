import { RECIPES, recipeTier } from "../src/core/alchemy.mjs";
const curio = RECIPES.filter(r=>r[2]==="curio");
console.log("curio count", curio.length);
for (const t of [1,2,3,4,5]) console.log(" T"+t, curio.filter(r=>recipeTier(r[0])===t).slice(0,10).map(r=>`${r[0]}:${r[1]}`).join(" | "));
console.log("\nall categories:", [...new Set(RECIPES.map(r=>r[2]))].join(","));
