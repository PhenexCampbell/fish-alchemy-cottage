// 成就 v3 探针：新 6 分类 / 10 级 / 战斗 10 族 / 收藏 / 汇总
import { DatabaseSync } from "node:sqlite";
import {
  ACHIEVEMENT_GROUPS, ACHIEVEMENT_CATEGORIES, ACHIEVEMENTS, LADDER_LEVELS,
  allAchievements, achievementSummary, achievementCategories, collectSetOf,
  ENEMY_FAMILY, familyCounterOf, achievementPoints,
} from "../src/core/achievements.mjs";

const db = new DatabaseSync("E:\\Other\\alchemy-cottage\\game\\state\\world.db", { readOnly: true });
const row = db.prepare("select json from world where id=1").get();
const w = JSON.parse(row.json);
db.close();

const all = allAchievements();
console.log("LADDER_LEVELS =", LADDER_LEVELS);
console.log("ACHIEVEMENT_GROUPS =", ACHIEVEMENT_GROUPS.join("/"));
console.log("categories =", ACHIEVEMENT_CATEGORIES.map((c) => c.cat).join("/"));
console.log("ACHIEVEMENTS(数量线) =", ACHIEVEMENTS.length, " allAchievements =", all.length);

const byGroup = {};
for (const a of all) byGroup[a.group] = (byGroup[a.group] || 0) + 1;
console.log("按组 =", JSON.stringify(byGroup));

// 每条线的档数必须是 10
const lines = {};
for (const a of ACHIEVEMENTS) (lines[a.key] ||= []).push(a.level);
const bad = Object.entries(lines).filter(([, ls]) => ls.length !== 10);
console.log("线数 =", Object.keys(lines).length, " 非10档的线 =", bad.length ? bad : "无");

console.log("ENEMY_FAMILY 覆盖 =", Object.keys(ENEMY_FAMILY).length, "族 → 10 键");
console.log("familyCounterOf(巨人) =", familyCounterOf("巨人"), " (恶魔) =", familyCounterOf("恶魔"), " (妖精) =", familyCounterOf("妖精"));

const s = achievementSummary(w);
console.log("total/claimed/claimable =", s.total, s.claimed, s.claimable);
console.log("points/cap =", s.points, s.cap);
console.log("每组可领 =", JSON.stringify(s.categories.map((c) => [c.cat, c.claimed, c.total, c.claimable])));

const cats = achievementCategories(w);
console.log("分类线数 =", JSON.stringify(cats.map((c) => [c.cat, c.lines.length])));

const col = collectSetOf(w);
console.log("收藏 =", JSON.stringify(Object.fromEntries(Object.entries(col).map(([k, v]) => [k, v.size]))));

// 逐条列前几条非零进度，确认回填生效
const panel = s;
console.log("---");
for (const c of cats) {
  for (const line of c.lines) {
    if (line.progress > 0) console.log(`  ${c.cat} ${line.name}: ${line.progress}/${line.next?.need ?? "?"} 已达 Lv.${line.cleared}`);
  }
}
