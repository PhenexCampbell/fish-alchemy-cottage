import fs from "node:fs";
const p = "src/core/achievements.mjs";
let s = fs.readFileSync(p, "utf8");
const i = s.indexOf("export const ACHIEVEMENT_MILESTONES");
const j = s.indexOf("// ── 分类完成点数");
console.log("start", i, "end", j);
console.log(s.slice(i - 700, i));
