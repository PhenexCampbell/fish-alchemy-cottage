// 老存档兼容：模拟「已经领过 points_40/100/280/450」的存档，确认战斗点/炼金点不被倒扣。
import { DatabaseSync } from "node:sqlite";
import { achievementSummary, achievementBonusPoints } from "../src/core/achievements.mjs";

const db = new DatabaseSync("E:/Other/alchemy-cottage/game/state/world.db", { readOnly: true });
const w = JSON.parse(db.prepare("select json from world where id = 1").get().json);
db.close();

const before = achievementBonusPoints(w);
console.log("原存档 bonus:", JSON.stringify(before));

// 造一个老存档：把 4 个旧里程碑 id 标成已领
const w2 = JSON.parse(JSON.stringify(w));
w2.achievements = w2.achievements || {};
w2.achievements.claimed = {
  ...(w2.achievements.claimed || {}),
  points_40: "2026-11-20T00:00:00.000Z",
  points_100: "2026-11-20T00:00:00.000Z",
  points_280: "2026-11-20T00:00:00.000Z",
  points_450: "2026-11-20T00:00:00.000Z",
};
const after = achievementBonusPoints(w2);
console.log("补上 4 个旧档后 bonus:", JSON.stringify(after));
console.log("期望 battle +3 / alchemy +3（points_40:战1 points_100:炼1 points_280:双1 points_450:双1）");
console.log("实际增量: battle", after.battle - before.battle, " alchemy", after.alchemy - before.alchemy);
const s = achievementSummary(w2);
console.log("summary 仍可跑: points=", s.points, "Lv.", s.milestoneLevel, "queue=", JSON.stringify(s.milestoneQueue.map((m) => m.id)));
