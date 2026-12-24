// 50 级门槛与「当前 89 点落在第几级」核对（2026-11-26 m02286 每级翻倍后）
import { DatabaseSync } from "node:sqlite";
import { ACHIEVEMENT_MILESTONES, ACHIEVEMENT_MILESTONE_TOP, achievementSummary } from "../src/core/achievements.mjs";

const db = new DatabaseSync("E:/Other/alchemy-cottage/game/state/world.db", { readOnly: true });
const row = db.prepare("select json from world where id = 1").get();
const w = JSON.parse(row.json);
db.close();

console.log("TOP =", ACHIEVEMENT_MILESTONE_TOP, " 条数 =", ACHIEVEMENT_MILESTONES.length);
const pick = [1, 2, 3, 4, 5, 10, 20, 30, 40, 50];
for (const lv of pick) {
  const m = ACHIEVEMENT_MILESTONES[lv - 1];
  console.log(`Lv.${lv} need=${m.need} reward=${JSON.stringify(m.reward)}`);
}
const s = achievementSummary(w);
console.log("本档 points =", s.points, " 已达等级 =", s.milestoneLevel, " / ", s.milestoneTotal);
console.log("queue =", JSON.stringify(s.milestoneQueue.map((m) => ({ id: m.id, need: m.need, prevNeed: m.prevNeed, claimable: m.claimable, rewardText: m.rewardText }))));
// 全部内容做满落在第几级
const all = s.cap;
const lvAtAll = ACHIEVEMENT_MILESTONES.filter((m) => all >= m.need).length;
console.log("内容全清 =", all, "点 → 落在 Lv.", lvAtAll);
