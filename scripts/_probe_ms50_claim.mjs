// 里程碑领取链路探针（不动真存档：把 json 读出来打一份深拷贝在内存里跑）
import { DatabaseSync } from "node:sqlite";
import { achievementSummary, claimAchievement, achievementBonusPoints, ACHIEVEMENT_MILESTONES } from "../src/core/achievements.mjs";

const db = new DatabaseSync("E:/Other/alchemy-cottage/game/state/world.db", { readOnly: true });
const raw = db.prepare("select json from world where id = 1").get().json;
db.close();
const w = JSON.parse(raw);

const show = (tag) => {
  const s = achievementSummary(w);
  const q = s.milestoneQueue[0];
  console.log(
    `${tag}  points=${s.points} Lv.${s.milestoneLevel} · 已领级 ${s.milestoneClaimed}/${s.milestoneTotal} · queue=${s.milestoneQueue.length}` +
      (q ? ` → [${q.id} ${q.label} need=${q.need} claimable=${q.claimable}] ${q.rewardText}` : ""),
  );
  return s;
};

show("初始");
const gold0 = Number(w.workshop.gold) || 0;

// 连续领 8 级，看队列是不是一级一级往下刷、奖励真的进包。
for (let i = 0; i < 8; i += 1) {
  const s = achievementSummary(w);
  const q = s.milestoneQueue[0];
  if (!q || !q.claimable) {
    console.log("没有可领的了，停在", q?.id, q?.need);
    break;
  }
  const events = [];
  const out = claimAchievement(w, q.id, new Date().toISOString(), events);
  console.log(`  领取 ${q.label} → ${JSON.stringify(out.reward)} | 事件 ${events.length} 条 | 金币 ${gold0} → ${w.workshop.gold}`);
  show(`  领后`);
}

console.log("\n=== 50 级全领完的点数账（在拷贝上模拟，算出不能点满）===");
const bonus = achievementBonusPoints(w);
console.log("bonus:", JSON.stringify(bonus));
console.log("talentBonus(落盘):", w.workshop.talentBonus);
const allTalent = ACHIEVEMENT_MILESTONES.reduce((a, m) => a + (Number(m.reward?.talentPoints) || 0), 0);
const allBattle = ACHIEVEMENT_MILESTONES.reduce((a, m) => a + (Number(m.reward?.battlePoints) || 0), 0);
const allAlchemy = ACHIEVEMENT_MILESTONES.reduce((a, m) => a + (Number(m.reward?.alchemyPoints) || 0), 0);
console.log(`50 级总共发：天赋点 ${allTalent} / 战斗点 ${allBattle} / 炼金点 ${allAlchemy}`);
let sumGold = 0;
for (const m of ACHIEVEMENT_MILESTONES) sumGold += Number(m.reward?.gold) || 0;
console.log(`50 级总共发金币 ${sumGold}`);
