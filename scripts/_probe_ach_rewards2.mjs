// 看武器配方结构 + 药水配方，给里程碑奖励选型
import { RECIPES, WEAPON_KIND, recipeTier, recipe, material, RECIPE_DESC } from "../src/core/alchemy.mjs";
console.log("RECIPES 样例[0..3]:", JSON.stringify(RECIPES.slice(0, 3)));
console.log("WEAPON_KIND:", JSON.stringify(WEAPON_KIND).slice(0, 600));
// 找 T1..T5 的剑 / 法杖
const kinds = ["gear_sword", "gear_staff", "gear_gemwand", "gear_dagger", "gear_ironsword", "gear_dragonfang"];
for (const k of kinds) {
  const rows = RECIPES.filter((r) => r[0] === k || (Array.isArray(r) && r[2] === k));
  if (rows.length) console.log(k, "→", JSON.stringify(rows.slice(0, 3)));
}
console.log("--- 所有 gear_ 开头的配方 id（前 40）---");
console.log(RECIPES.filter((r) => String(r[0]).startsWith("gear_")).slice(0, 40).map((r) => `${r[0]}(${r[1]})t${recipeTier(r[0])}`).join(" "));
console.log("--- clover / witch 武器 ---");
console.log(RECIPES.filter((r) => /clover|witch/.test(String(r[0]))).slice(0, 40).map((r) => `${r[0]}(${r[1]})t${recipeTier(r[0])}`).join(" "));
