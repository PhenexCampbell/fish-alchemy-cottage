// 读 cpuprofile，按（self time）聚合出最热的函数
import fs from "node:fs";
const dir = "E:/Other/alchemy-cottage/game/_prof";
const file = fs.readdirSync(dir).filter((f) => f.endsWith(".cpuprofile")).sort().pop();
const prof = JSON.parse(fs.readFileSync(`${dir}/${file}`, "utf8"));
const nodes = new Map(prof.nodes.map((n) => [n.id, n]));
const self = new Map();
const dt = prof.timeDeltas || [];
const samples = prof.samples || [];
for (let i = 0; i < samples.length; i++) {
  const id = samples[i];
  const d = dt[i] || 0;
  self.set(id, (self.get(id) || 0) + d);
}
const rows = [];
for (const [id, us] of self) {
  const n = nodes.get(id);
  if (!n) continue;
  const cf = n.callFrame;
  rows.push({ us, name: cf.functionName || "(anon)", url: (cf.url || "").split("/").pop(), line: cf.lineNumber });
}
rows.sort((a, b) => b.us - a.us);
console.log("top 25 self time:");
for (const r of rows.slice(0, 25)) console.log(`${(r.us / 1000).toFixed(0).padStart(6)} ms  ${r.name}  ${r.url}:${r.line}`);
