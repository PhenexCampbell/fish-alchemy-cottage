import { MATERIALS, RECIPES, recipeTier } from "../src/core/alchemy.mjs";
const matTier = (id) => { const m = MATERIALS.find(x=>x[0]===id); return m ? m[2] : null; };
const byT = new Map();
for (const m of MATERIALS) { const t = m[2]; if (!byT.has(t)) byT.set(t, []); if (byT.get(t).length < 8) byT.get(t).push(`${m[0]}:${m[1]}`); }
console.log("MATERIAL sample by tier:");
for (const t of [1,2,3,4,5,6]) console.log(" T"+t, (byT.get(t)||[]).join(" | "));
const pots = RECIPES.filter(r=>r[2]==="potion").map(r=>({id:r[0],name:r[1],t:recipeTier(r[0])}));
console.log("\nPOTION by tier:");
for (const t of [1,2,3,4,5]) console.log(" T"+t, pots.filter(p=>p.t===t).slice(0,6).map(p=>`${p.id}:${p.name}`).join(" | "));
