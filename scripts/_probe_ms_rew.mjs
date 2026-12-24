import { RECIPES, recipe, recipeTier, qualityOf, priceOf } from "../src/core/alchemy.mjs";
const want = ["gear_woodsword","gear_staff","gear_silverblade","gear_bloodwand","gear_ether_blade","curio_bell","curio_lens","curio_orb2","curio_moonstone","curio_star_chart","potion_heal","potion_clear","potion_mana2","potion_element","potion_ether"];
for (const id of want) { const r = recipe(id); console.log(id, r ? `OK t${recipeTier(id)} ${r[1]} cat=${r[2]} base=${r[4]}` : "MISSING"); }
console.log("--- scroll by tier ---");
for (const r of RECIPES) { if (r[2]!=="scroll") continue; const t=recipeTier(r[0]); if (t>=3) console.log(`t${t} ${r[0]} ${r[1]} base=${r[4]}`); }
