// 看现有武器/药水/材料，供 50 级里程碑奖励选型
const A = await import("../src/core/alchemy.mjs");
const tierOf = (id) => {
  try { return A.recipeTier(id); } catch { return null; }
};
const weapons = A.RECIPES.filter((r) => (A.GEAR_KIND_LABEL?.[r[2]] || "") === "" && /^gear_/.test(r[0]));
console.log("gear 配方数 =", weapons.length);
const byKind = {};
for (const r of A.RECIPES) {
  if (!/^gear_/.test(r[0])) continue;
  const k = A.recipeComponents ? "" : "";
  const kind = r[2];
  byKind[kind] = (byKind[kind] || 0) + 1;
}
console.log("gear 按 kind:", JSON.stringify(byKind));
console.log("GEAR_KIND_LABEL:", JSON.stringify(A.GEAR_KIND_LABEL));
// 武器：kind 是 sword/staff/bow 等
const wk = Object.keys(A.WEAPON_KIND || {});
console.log("WEAPON_KIND keys:", JSON.stringify(wk).slice(0, 300));
const wpnRecipes = A.RECIPES.filter((r) => wk.includes(r[2])).slice(0, 40).map((r) => `${r[0]}|${r[1]}|kind=${r[2]}|tier=${tierOf(r[0])}`);
console.log("武器配方样例:", wpnRecipes.slice(0, 20).join("\n"));
console.log("--- LIMITED_MATERIALS ---");
const lim = A.LIMITED_MATERIALS || [];
console.log(Array.isArray(lim) ? lim.join(", ") : JSON.stringify(lim).slice(0, 400));
console.log("--- 材料按阶 ---");
const mats = A.MATERIALS.map((m) => ({ id: m[0], name: m[1], tier: m[2] }));
for (const t of [1, 2, 3, 4, 5]) {
  console.log(`T${t}:`, mats.filter((m) => m.tier === t).slice(0, 14).map((m) => `${m.id}(${m.name})`).join(" "));
}
