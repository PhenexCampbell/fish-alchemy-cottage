// 50 级里程碑探针：校验门槛阶梯、每轮奖励节奏、以及 summary 里 milestoneQueue 只给一条。
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import {
  ACHIEVEMENT_MILESTONES,
  ACHIEVEMENT_MILESTONE_TOP,
  ACHIEVEMENT_POINT_CAP,
  achievementSummary,
  rewardText,
} from "../src/core/achievements.mjs";

console.log("=== 50 级阶梯 ===");
console.log("条数:", ACHIEVEMENT_MILESTONES.length, "顶格分:", ACHIEVEMENT_MILESTONE_TOP);
for (const m of ACHIEVEMENT_MILESTONES) {
  if ([1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50].includes(m.level)) {
    console.log(`Lv.${String(m.level).padStart(2)} need=${String(m.need).padStart(4)}  ${m.label}  ${rewardText(m.reward)}`);
  }
}

console.log("\n=== 每 10 级一轮的奖励节奏（看是不是 10 格循环）===");
for (let lv = 1; lv <= 10; lv += 1) {
  const m = ACHIEVEMENT_MILESTONES[lv - 1];
  console.log(`Lv.${lv} → ${rewardText(m.reward)}`);
}
console.log("--- 第 2 轮 ---");
for (let lv = 11; lv <= 20; lv += 1) {
  const m = ACHIEVEMENT_MILESTONES[lv - 1];
  console.log(`Lv.${lv} → ${rewardText(m.reward)}`);
}

console.log("\n=== 用真存档跑 summary ===");
const db = new DatabaseSync("E:/Other/alchemy-cottage/game/state/world.db", { readOnly: true });
const row = db.prepare("select json from world where id = 1").get();
const w = JSON.parse(row.json);
db.close();
const s = achievementSummary(w);
console.log("points:", s.points, "/ cap:", s.cap, " milestoneLevel:", s.milestoneLevel, "/", s.milestoneTotal, " claimedLevels:", s.milestoneClaimed);
console.log("nextMilestone:", s.nextMilestone && `${s.nextMilestone.label} need=${s.nextMilestone.need}`);
console.log("milestoneQueue 条数:", s.milestoneQueue.length);
for (const m of s.milestoneQueue) {
  console.log(`  ${m.id} ${m.label} need=${m.need} claimable=${m.claimable} claimed=${m.claimed} → ${m.rewardText}`);
}
console.log("旧 milestone 数（应仍 50）:", s.milestones.length);
