// 一次性：看每个分类里「系 × 阶」的分布，决定魔兽式天赋树的列/行怎么排。
import { SKILL_TREE, ALCHEMY_TREE, TREE_GROUPS, GROUP_LABEL } from "../src/core/progress.mjs";
import { recipeTier } from "../src/core/alchemy.mjs";

const skills = Object.values(SKILL_TREE);
const byGroup = new Map();
for (const s of skills) {
  if (!byGroup.has(s.group)) byGroup.set(s.group, []);
  byGroup.get(s.group).push(s);
}

for (const g of TREE_GROUPS) {
  const list = byGroup.get(g) || [];
  if (g !== "alchemy") {
    const series = new Map();
    for (const s of list) {
      if (!series.has(s.series)) series.set(s.series, []);
      series.get(s.series).push(s);
    }
    // 每个系里「同阶多条」的有多少个系
    let multi = 0;
    for (const [name, arr] of series) {
      const t = new Map();
      for (const s of arr) t.set(s.tier, (t.get(s.tier) || 0) + 1);
      if ([...t.values()].some((n) => n > 1)) multi++;
    }
    const tiers = new Set(list.map((s) => s.tier));
    console.log(
      `${g} ${GROUP_LABEL[g]} 技能 ${list.length} · 系 ${series.size} · 同阶多条系 ${multi} · 阶 ${[...tiers].sort((a, b) => a - b).join(",")}`,
    );
    for (const [name, arr] of [...series.entries()].sort((a, b) => b[1].length - a[1].length)) {
      const t = {};
      for (const s of arr) t[s.tier] = (t[s.tier] || 0) + 1;
      console.log(
        `   ${name}(${arr.length}) 阶分布 ${Object.keys(t).sort().map((k) => `${k}:${t[k]}`).join(" ")}`,
      );
    }
  } else {
    const nodes = Object.values(ALCHEMY_TREE);
    console.log(`alchemy 炼金 技能 ${list.length} · 技法节点 ${nodes.length}`);
    const cats = {};
    for (const n of nodes) cats[n.cat] = (cats[n.cat] || 0) + 1;
    console.log(`   节点按 cat: ${JSON.stringify(cats)}`);
    const series = new Map();
    for (const s of list) {
      if (!series.has(s.series)) series.set(s.series, []);
      series.get(s.series).push(s);
    }
    for (const [name, arr] of series) console.log(`   加成系 ${name}(${arr.length}) tiers ${arr.map((s) => s.tier).join(",")}`);
  }
}
