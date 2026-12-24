// 审一遍所有成就奖励：凡 recipeId / itemRecipeId 落在 ALCHEMY_TREE 里的一律报红。
import { allAchievements, ACHIEVEMENT_MILESTONES, rewardText } from "../src/core/achievements.mjs";
import { recipe, recipeTier } from "../src/core/alchemy.mjs";
import { ALCHEMY_TREE, RECIPE_SOURCE } from "../src/core/progress.mjs";

const inTree = new Set();
for (const node of Object.values(ALCHEMY_TREE || {})) {
  if (node && node.recipeId) inTree.add(node.recipeId);
}

let bad = 0;
const rows = [];
for (const a of allAchievements()) {
  const r = a.reward || {};
  for (const key of ["recipeId", "itemRecipeId"]) {
    const id = r[key];
    if (!id) continue;
    const rc = recipe(id);
    const tree = inTree.has(id);
    const src = RECIPE_SOURCE?.[id]?.source || "?";
    rows.push({ who: a.id, key, id, name: rc ? rc[1] : "缺失", tree, src, tier: rc ? recipeTier(id) : "-" });
    if (tree || !rc) bad += 1;
  }
}
console.log("=== 非里程碑成就的图纸/实物奖励 ===");
for (const x of rows) {
  console.log(`${x.tree || x.name === "缺失" ? "[红]" : "[ok]"} ${x.who} ${x.key}=${x.id}(${x.name}) tree=${x.tree} src=${x.src} T${x.tier}`);
}
console.log("bad =", bad);

console.log("\n=== 50 级里程碑奖励表 ===");
for (const m of ACHIEVEMENT_MILESTONES) {
  const r = m.reward || {};
  let flag = "";
  if (r.recipeId) flag = inTree.has(r.recipeId) ? "[红-图纸在树]" : "[图纸-不在树]";
  if (r.itemRecipeId) flag = inTree.has(r.itemRecipeId) ? "[红-成品在树]" : "[实物-不在树]";
  if (r.materialId) flag = "[素材]";
  console.log(`Lv${String(m.level).padStart(2)} need=${String(m.need).padStart(4)} | ${rewardText(r)} ${flag}`);
}

const withRecipe = ACHIEVEMENT_MILESTONES.filter((m) => {
  const r = m.reward || {};
  return r.recipeId || r.itemRecipeId;
});
console.log(`\n里程碑里带 recipeId/itemRecipeId 的格数 = ${withRecipe.length}`);
console.log(`其中踩线（在树里）= ${withRecipe.filter((m) => inTree.has((m.reward || {}).recipeId || (m.reward || {}).itemRecipeId)).length}`);
console.log(`库里带「图纸」字样的奖励文案条数 = ${ACHIEVEMENT_MILESTONES.filter((m) => /图纸/.test(rewardText(m.reward || {}))).length}`);
