import { allAchievements, ACHIEVEMENT_POINT_CAP } from "../src/core/achievements.mjs";
const all = allAchievements();
const total = all.reduce((n, a) => n + (a.points || 0), 0);
const byGroup = {};
for (const a of all) byGroup[a.group] = (byGroup[a.group] || 0) + (a.points || 0);
console.log("total points =", total, " current CAP =", ACHIEVEMENT_POINT_CAP);
console.log("by group =", JSON.stringify(byGroup));
console.log("count =", all.length);
