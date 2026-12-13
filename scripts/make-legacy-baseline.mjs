/* 生成「旧草稿当时的源码长什么样」快照。
 *
 * 为什么需要这个：地图编辑器 11-14 存下的那份草稿没有记录「用户动过哪些字段」，
 * 而源码在 11-16/11-17 之后又被改过很多（掉落改自动池、加 battles/boss…）。
 * 只比「草稿 vs 现在源码」根本分不清哪处是用户改的、哪处是源码后来改的 ——
 * 拿它认领会把源码改动盖回旧值（实测会误伤 20 多处）。
 *
 * 有了这份快照就能三方比对：
 *   草稿 ≠ 快照 && 快照 == 现在源码  → 确实是用户改的，可以安全认领
 *   草稿 ≠ 快照 && 快照 ≠ 现在源码  → 两边都改过，冲突，得人看
 *   草稿 == 快照 && 快照 ≠ 现在源码  → 源码后来自己变的，绝不认领
 *
 * 用法：node scripts/make-legacy-baseline.mjs --from=<老 src/core 目录> [--out=state/legacy-baseline.json]
 * 只在迁移老草稿时跑一次，产物是普通 JSON，跟着 state/ 一起留着。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GAME = path.join(HERE, "..");
const ROOT = path.join(GAME, "..");

const arg = (name, def) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : def;
};
const FROM = arg("from", path.join(ROOT, "_backup", "2026-11-14_2349", "src", "core"));
const OUT = path.resolve(GAME, arg("out", path.join("state", "legacy-baseline.json")));

const placesFile = path.join(FROM, "places.mjs");
const combatFile = path.join(FROM, "combat.mjs");
if (!fs.existsSync(placesFile)) {
  console.error("找不到 " + placesFile);
  process.exit(1);
}

/* ---------- 从源文本里读字段值 ----------
 * 不能直接 import 老 combat.mjs（它 import 的 ./alchemy.mjs 是老版本，容易连带失败），
 * 所以这里按行扫文本。值一律是字面量，用 new Function 求值即可。 */
function stripComment(s) {
  let inStr = false;
  let quote = "";
  for (let i = 0; i < s.length - 1; i++) {
    const c = s[i];
    if (inStr) {
      if (c === "\\") i++;
      else if (c === quote) inStr = false;
    } else if (c === '"' || c === "'") {
      inStr = true;
      quote = c;
    } else if (c === "/" && s[i + 1] === "/") {
      return s.slice(0, i);
    }
  }
  return s;
}

/* 从第 i 行的 `field:` 后面把值表达式整段读出来（可能跨行），去掉结尾逗号 */
function readExpr(lines, i, field) {
  const line = lines[i];
  const at = line.indexOf(field + ":");
  if (at < 0) return null;
  let rest = stripComment(line.slice(at + field.length + 1));
  let depth = 0;
  let inStr = false;
  let quote = "";
  let out = "";
  for (let idx = 0; idx < rest.length; idx++) {
    const c = rest[idx];
    if (inStr) {
      out += c;
      if (c === "\\") {
        out += rest[++idx];
      } else if (c === quote) inStr = false;
      continue;
    }
    if (c === '"' || c === "'") {
      inStr = true;
      quote = c;
      out += c;
      continue;
    }
    if (c === "[" || c === "{") depth++;
    if (c === "]" || c === "}") depth--;
    if (c === "," && depth === 0) break;
    out += c;
  }
  out = out.trim();
  if (!out) return null;
  try {
    return new Function("return (" + out + ");")();
  } catch {
    return null;
  }
}

/* ---------- 读 places.mjs ---------- */
const pLines = fs.readFileSync(placesFile, "utf8").split(/\r?\n/);
const places = {};
let cur = null;
for (let i = 0; i < pLines.length; i++) {
  const l = pLines[i];
  if (/^  \{\s*$/.test(l)) {
    cur = {};
    continue;
  }
  if (/^  \},?\s*$/.test(l)) {
    if (cur && cur.id) places[cur.id] = cur;
    cur = null;
    continue;
  }
  if (!cur) continue;
  for (const f of ["id", "label", "terrain", "tier", "battles", "boss", "min", "max"]) {
    if (new RegExp("^\\s{4}" + f + ":").test(l)) {
      const v = readExpr(pLines, i, f);
      if (v !== null) cur[f] = v;
    }
  }
  for (const f of ["env", "own"]) {
    if (new RegExp("^\\s{4}" + f + ":").test(l)) {
      /* own / env 可能是跨行数组 */
      let j = i;
      let buf = [];
      let depth = 0;
      do {
        buf.push(stripComment(pLines[j]));
        depth += (pLines[j].match(/\[/g) || []).length - (pLines[j].match(/\]/g) || []).length;
        j++;
      } while (depth > 0 && j < pLines.length);
      const text = buf.join(" ").replace(/^\s*\w+:\s*/, "");
      const cut = text.replace(/,\s*$/, "");
      try {
        cur[f] = new Function("return (" + cut + ");")();
      } catch {
        cur[f] = undefined;
      }
    }
  }
}

/* ---------- 读 combat.mjs 的 DANGER ---------- */
const danger = {};
if (fs.existsSync(combatFile)) {
  const cLines = fs.readFileSync(combatFile, "utf8").split(/\r?\n/);
  const start = cLines.findIndex((l) => /^export const DANGER = \{/.test(l));
  if (start >= 0) {
    for (let i = start + 1; i < cLines.length; i++) {
      if (/^\};/.test(cLines[i])) break;
      const m = stripComment(cLines[i]).match(/^\s*([\w-]+):\s*(\d+)/);
      if (m) danger[m[1]] = Number(m[2]);
    }
  }
}

/* ---------- 组装：按城分组，和 /api/map-baseline 的形状对齐 ---------- */
const regionFile = path.join(FROM, "region.mjs");
let areaMaps = {};
if (fs.existsSync(regionFile)) {
  const rLines = fs.readFileSync(regionFile, "utf8").split(/\r?\n/);
  const start = rLines.findIndex((l) => /^export const AREA_MAPS = \{/.test(l));
  let city = null;
  if (start >= 0) {
    for (let i = start + 1; i < rLines.length; i++) {
      const l = rLines[i];
      if (/^\};/.test(l)) break;
      const c = l.match(/^  ([\w-]+): \{/);
      if (c) {
        city = c[1];
        areaMaps[city] = areaMaps[city] || {};
        continue;
      }
      const s = l.match(/^\s*\{ id: "([\w-]+)", x: ([\d.]+), y: ([\d.]+) \},/);
      if (s && city) areaMaps[city][s[1]] = { x: Number(s[2]), y: Number(s[3]) };
    }
  }
}

const cities = {};
for (const [cid, spots] of Object.entries(areaMaps)) {
  cities[cid] = [];
  for (const sid of Object.keys(spots)) {
    const p = places[sid];
    if (!p) continue;
    cities[cid].push({
      id: sid,
      x: spots[sid].x,
      y: spots[sid].y,
      label: p.label,
      tier: p.tier,
      terrain: p.terrain,
      battles: p.battles != null ? p.battles : null,
      boss: p.boss != null ? p.boss : null,
      minutes: [p.min, p.max],
      danger: danger[sid] != null ? danger[sid] : null,
      env: p.env || null,
    });
  }
}

const out = {
  takenAt: "2026-11-14T18:11:00+08:00",
  from: path.relative(ROOT, FROM).replace(/\\/g, "/"),
  note:
    "旧草稿（state/map-drafts.json，2026-11-14 18:06 保存）当时的源码快照。" +
    "只用于三方比对判断「这处差异是用户改的还是源码后来改的」，不参与运行时逻辑。",
  cities,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out, null, 1), "utf8");

const spots = Object.values(cities).reduce((n, v) => n + v.length, 0);
console.log("已写 " + path.relative(ROOT, OUT));
console.log("  来源：" + out.from);
console.log("  " + Object.keys(cities).length + " 城 / " + spots + " 个点 / DANGER " + Object.keys(danger).length + " 条");
