// 验证：里程碑「实物」奖励真的进背包（用户 m01869 否掉图纸形态）
import { DatabaseSync } from "node:sqlite";
import { ACHIEVEMENT_MILESTONES, claimAchievement, achievementState } from "../src/core/achievements.mjs";

const db = new DatabaseSync("E:/Other/alchemy-cottage/game/state/world.db", { readOnly: true });
const row = db.prepare("select json from world where id=1").get();
db.close();
const w = JSON.parse(row.json);

const before = (w.workshop.goods || []).length;
const events = [];
// 先造出足够点数：直接领 Lv.1~Lv.9 需要 points >= need，先把 points 抬上去
// （points 来自成就本身，这里不改它，只挑已经够门槛的：need<=89 的都够）
const targets = ACHIEVEMENT_MILESTONES.filter((m) => m.need <= 89);
console.log("need<=89 的级数:", targets.map((m) => m.level).join(","));
for (const m of targets) {
  try {
    const g = claimAchievement(w, m.id, Date.now(), events);
    console.log(m.id, "lv" + m.level, JSON.stringify(g));
  } catch (e) {
    console.log(m.id, "FAIL", e.message);
  }
}
const after = (w.workshop.goods || []).length;
console.log(`goods: ${before} -> ${after}`);
const newOnes = (w.workshop.goods || []).slice(before);
for (const g of newOnes) console.log("  新成品:", g.label, g.qualityLabel, "fromAchievement=", g.fromAchievement);
