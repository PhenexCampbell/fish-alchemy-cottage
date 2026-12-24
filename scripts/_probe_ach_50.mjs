// 算成就点上限 / 当前点，并列出可用于里程碑奖励的素材与武器图纸
import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync("E:/Other/alchemy-cottage/game/state/world.db", { readOnly: true });
const w = JSON.parse(db.prepare("select json from world where id = 1").get().json);
const A = await import("../src/core/achievements.mjs");
const list = A.allAchievements();
const maxPoints = list.reduce((n, a) => n + (a.points || 0), 0);
const cur = A.achievementPoints(w);
console.log("条目数 =", list.length, "| 全部拿满的点数 =", maxPoints, "| 当前点数 =", cur);
console.log("ACHIEVEMENT_POINT_CAP =", A.ACHIEVEMENT_POINT_CAP);
const byGroup = {};
for (const a of list) byGroup[a.group] = (byGroup[a.group] || 0) + (a.points || 0);
console.log("按组点数:", JSON.stringify(byGroup));

// 50 级门槛
const stepOf = (lv) => (lv <= 10 ? 10 : lv <= 20 ? 15 : lv <= 30 ? 20 : lv <= 40 ? 28 : 40);
const needOf = (lv) => { let t = 0; for (let i = 1; i <= lv; i++) t += stepOf(i); return t; };
const marks = [1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50];
console.log("50 级门槛:", marks.map((l) => `Lv${l}=${needOf(l)}`).join(" "));
let reach = 0;
for (let i = 1; i <= 50; i++) if (maxPoints >= needOf(i)) reach = i;
console.log("当前内容能到 Lv" + reach, "| 余额", maxPoints - needOf(reach), "| 距下一级", needOf(reach + 1) - maxPoints);
