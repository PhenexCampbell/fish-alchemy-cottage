#!/usr/bin/env node
/* apply-map.mjs —— 地图编辑器草稿的「校验 / 写回」器。
 *
 * 用户 m00305：「我保存后，你要校验再应用，不直接保存」→ 编辑器只存草稿，写回必须过这一道。
 * 用户 m00340：「顺便地图编辑器也改成这样」。
 *
 * 用法（在 game/ 下跑）：
 *   node scripts/apply-map.mjs                 只校验：出「改前 → 改后」表，写 state/apply-map-report.json
 *   node scripts/apply-map.mjs --write         应用：要求 30 分钟内的报告、且报告里没有 error
 *   node scripts/apply-map.mjs --verify        写完之后复查：只报差异（应当 0 处）
 *
 * 为什么是**三方比对**（草稿 / 基线 / 当前源码）：
 *   草稿是某个时刻的快照。等要写回时源码可能已经往前走过了 ——
 *   2026-11-14 存的草稿 vs 11-16 改过的 places.mjs，实测 22 处字段对不上。
 *   只比「草稿 vs 源码」根本分不清哪处是用户改的、哪处是源码自己改的，
 *   直接写回就会把源码后来的改动盖回旧值。
 *
 *   所以保存草稿时服务端会一起存一份 baseline（见 core/editor-baseline.mjs），
 *   然后逐字段判：
 *     草稿 == 基线            → 用户没动过，不管（源码怎么变都听源码）
 *     草稿 != 基线，且 == 源码 → 已经写过 / 无差异，不管
 *     草稿 != 基线，且基线 == 源码 → 纯用户改动，写
 *     草稿 != 基线，且基线 != 源码，且草稿 != 源码 → 两边都改了，**报冲突，不写**
 *
 * 派生字段不当独立意图：
 *   own  —— 编辑器每次保存都会按 env+tier 重算一遍，所以只在 env/tier 真变了才认
 *   safe —— 编辑器把 safe 当成 danger<10 的副产物，只在 danger 真变了才认
 *
 * 写回目标：
 *   region.mjs  AREA_MAPS 里的 x / y（百分比坐标）
 *   places.mjs  PLACES 里的 label / tier / terrain / env / own / min / max / battles / boss
 *   combat.mjs  DANGER（危险度）/ SAFE（安全区）
 * 不自动处理：草稿里新冒出来的点（缺 scene / action / loot，得人工决定）、
 *             用户删掉的点（真删块风险大，只报出来，要删单独说）。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DRAFT_FILE = process.env.MAP_DRAFT_FILE || path.join(ROOT, "state", "map-drafts.json");
const REPORT_FILE = process.env.MAP_REPORT_FILE || path.join(ROOT, "state", "apply-map-report.json");
const SOURCES = {
  places: process.env.MAP_PLACES_FILE || path.join(ROOT, "src", "core", "places.mjs"),
  region: process.env.MAP_REGION_FILE || path.join(ROOT, "src", "core", "region.mjs"),
  combat: process.env.MAP_COMBAT_FILE || path.join(ROOT, "src", "core", "combat.mjs"),
};
// 备份目录默认仍是 ROOT/_backup；测试用 MAP_BACKUP_DIR 指到临时目录。
const BACKUP_ROOT = process.env.MAP_BACKUP_DIR || path.join(ROOT, "_backup");
const REPORT_MAX_AGE_MS = 30 * 60 * 1000;

const argv = process.argv.slice(2);
const WRITE = argv.includes("--write");
const VERIFY = argv.includes("--verify");

const rel = (p) => path.relative(ROOT, p).replace(/\\/g, "/");

/* ---------- 读源码（当前真相） ---------- */
const { pathToFileURL } = await import("node:url");
const PLACES = process.env.MAP_PLACES_FILE
  ? (await import(pathToFileURL(process.env.MAP_PLACES_FILE).href)).PLACES
  : (await import("../src/core/places.mjs")).PLACES;
const { AREA_MAPS } = await import("../src/core/region.mjs");
const { MATERIALS } = await import("../src/core/alchemy.mjs");
import { MATERIAL_ELEMENTS, MONSTER_FAMILIES, MATERIAL_KINDS, MATERIAL_EXTS } from "../src/core/taxonomy.mjs";
const { SAFE } = await import("../src/core/combat.mjs");
const { mapBaseline } = await import("../src/core/editor-baseline.mjs");

const SRC = mapBaseline(PLACES); // { 城市id: [spot] }，和草稿同构
const placeById = new Map(PLACES.map((p) => [p.id, p]));
const matById = new Map(MATERIALS.map((m) => [m[0], m]));
const TAG_SET = new Set(MATERIALS.flatMap((m) => m[4] || []));
const EL_SET = new Set(MATERIAL_ELEMENTS);
const FAM_SET = new Set(MONSTER_FAMILIES);
const KIND_SET = new Set(MATERIAL_KINDS);
const EXT_SET = new Set(MATERIAL_EXTS);
let areaSpotCount = 0;
for (const area of Object.values(AREA_MAPS)) areaSpotCount += (area.spots || []).length;

/* ---------- 读草稿 ---------- */
let raw = null;
try {
  raw = JSON.parse(fs.readFileSync(DRAFT_FILE, "utf8"));
} catch {
  console.error("读不到草稿：" + rel(DRAFT_FILE));
  console.error("先在编辑器里点一次「保存到服务器」。");
  process.exit(1);
}
const draftCities = raw.cities && typeof raw.cities === "object" ? raw.cities : {};
const BASE = raw.baseline && typeof raw.baseline === "object" ? raw.baseline : null;
const TOUCHED = raw.touched && typeof raw.touched === "object" ? raw.touched : null;

if (!BASE || !TOUCHED) {
  console.error("这份草稿是旧版编辑器存的（没有「你动过哪些字段」的记录）：" + rel(DRAFT_FILE));
  console.error("");
  console.error("没有这份记录就分不清「你改的」和「保存时顺手带出去的旧快照」——");
  console.error("硬写回会把源码后来的改动盖回旧值（实测会误伤 20 多处）。");
  console.error("");
  console.error("解决：打开 /map-editor.html 点一次「保存到服务器」，再回来跑这个校验。");
  process.exit(1);
}

/* ---------- 差异计算 ---------- */
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const PLAN = [];      // 要写的
const MOVED = [];     // 源码在用户保存之后也动过同一字段（提示，不拦）
const GONE = [];      // 基线有、源码没了
const ERRORS = [];
const NOTES = [];
const NEW_SPOTS = [];
const DELETED = [];

/* 地图编辑器表单里**没有**这几个输入框：kind / actionLabel / desc。
 * 草稿里之所以有它们，是保存时把整条 spot 一起存了。绝不写回。 */
const NON_UI_FIELDS = ["kind", "actionLabel", "desc"];
const ignoredNonUi = [];

const baseSpot = (cid, id) => (BASE[cid] || []).find((s) => s && s.id === id) || null;
const srcSpot = (cid, id) => (SRC[cid] || []).find((s) => s && s.id === id) || null;
const touchedOf = (cid, id) => TOUCHED[`${cid}/${id}`] || [];

/* 只写「用户在编辑器里真动过、且和源码现在不一样」的字段。
 * touched 是唯一判据 —— 它由编辑器逐字段记录，不靠猜。
 * 基线只用来给一句提示（源码在保存之后也动过它），不参与决定写不写。
 *
 * srcKey：拿源码里哪个键来比。默认同 field，但 label 有讲究 ——
 *   同一个点在 region.mjs（区域图标签，编辑器显示的就是它）和 places.mjs
 *   （工房/日志/来源面板用它）各存一份，72 个点里 71 个一样、只有 greenhollow
 *   一个不一致。写 places 时要跟 placeLabel 比，写 region 时要跟 label 比。 */
function consider(cid, id, touchedKey, field, D, target, srcKey) {
  if (D === undefined) return;
  if (!touchedOf(cid, id).includes(touchedKey)) return; // 没动过 → 不听草稿
  const S = srcSpot(cid, id);
  if (!S) return;
  const K = srcKey || field;
  const pick = (S2) =>
    field === "x" ? S2.x :
    field === "y" ? S2.y :
    field === "min" ? S2.minutes?.[0] :
    field === "max" ? S2.minutes?.[1] :
    field === "danger" ? S2.danger :
    field === "safe" ? S2.safe :
    S2[K];
  const sVal = pick(S);
  const norm = (v) => (field === "danger" || field === "safe" ? Number(v) : v);
  if (eq(norm(D), norm(sVal))) return; // 已经是这个值
  PLAN.push({ cid, id, field, from: sVal, to: D, target });
  const B = baseSpot(cid, id);
  if (B) {
    const bVal = pick(B);
    if (!eq(norm(bVal), norm(sVal))) MOVED.push({ cid, id, field, base: bVal, src: sVal, draft: D });
  }
}

let draftSpotCount = 0;
const seen = new Set();

for (const cid of Object.keys(draftCities)) {
  const list = draftCities[cid];
  if (!Array.isArray(list)) continue;
  if (!AREA_MAPS[cid]) {
    ERRORS.push(`${cid}：草稿里有这座城市，但 region.mjs 的 AREA_MAPS 没这座城`);
    continue;
  }
  if (!BASE[cid]) {
    ERRORS.push(`${cid}：基线里没有这座城市（保存时区域还没做出来？）`);
    continue;
  }
  for (const d of list) {
    draftSpotCount++;
    if (!d || !d.id) {
      ERRORS.push(`${cid}：草稿里有一个没 id 的点`);
      continue;
    }
    const key = `${cid}/${d.id}`;
    if (seen.has(key)) ERRORS.push(`${key}：草稿里重复出现`);
    seen.add(key);

    const B = baseSpot(cid, d.id);
    const S = srcSpot(cid, d.id);
    if (!B) {
      NEW_SPOTS.push(`${key}${d.label ? "（" + d.label + "）" : ""}`);
      continue;
    }
    if (!S) {
      // 基线有、源码没有 → 源码后来把它删了，草稿还留着。不写。
      GONE.push(`${key}（源码里已经没有这个点了）`);
      continue;
    }

    const T = touchedOf(cid, d.id);

    /* 坐标 */
    const dX = Number(d.x), dY = Number(d.y);
    if (d.x !== undefined && d.y !== undefined) {
      if (!isFinite(dX) || !isFinite(dY) || dX < 0 || dX > 100 || dY < 0 || dY > 100) {
        ERRORS.push(`${key}：坐标超出 0–100（${d.x}, ${d.y}）`);
      } else {
        consider(cid, d.id, "xy", "x", dX, "region");
        consider(cid, d.id, "xy", "y", dY, "region");
      }
    }

    /* 采集点属性 */
    /* label 有两份拷贝（region.mjs 区域图标签 / places.mjs 工房与日志用），
     * 编辑器显示的是 region 那份，所以两处一起写，不然「地图上改了、工房还是老名字」。 */
    consider(cid, d.id, "label", "label", d.label, "places", "placeLabel");
    consider(cid, d.id, "label", "label", d.label, "regionLabel", "label");
    if (d.tier !== undefined) {
      if (!Number.isInteger(d.tier) || d.tier < 1 || d.tier > 6) ERRORS.push(`${key}：tier 不是 1–6 的整数（${d.tier}）`);
      else consider(cid, d.id, "tier", "tier", d.tier, "places");
    }
    /* 等级（用户 m03259：填 Lv.1~100，阶位/危险/时长/轮次都由它算）。
     * places.mjs 里原来没有这个字段，写回时按「tier 后面插一行」处理（见下面 places 段）。 */
    if (d.level !== undefined && d.level !== null && d.level !== "") {
      const lv = Number(d.level);
      if (!Number.isInteger(lv) || lv < 1 || lv > 100) ERRORS.push(`${key}：level 不是 1–100 的整数（${d.level}）`);
      else consider(cid, d.id, "level", "level", lv, "places");
    }
    if (d.terrain !== undefined) {
      if (typeof d.terrain !== "string" || !d.terrain) ERRORS.push(`${key}：terrain 为空`);
      else consider(cid, d.id, "terrain", "terrain", d.terrain, "places");
    }
    if (d.battles !== undefined) {
      if (!Number.isInteger(d.battles) || d.battles < 1 || d.battles > 6) ERRORS.push(`${key}：battles 不是 1–6 的整数（${d.battles}）`);
      else consider(cid, d.id, "battles", "battles", d.battles, "places");
    }
    consider(cid, d.id, "boss", "boss", !!d.boss, "places");
    if (Array.isArray(d.minutes) && d.minutes.length === 2) {
      const mn = Number(d.minutes[0]), mx = Number(d.minutes[1]);
      if (!isFinite(mn) || !isFinite(mx) || mn < 0 || mx < 0) ERRORS.push(`${key}：时长不是非负数（${d.minutes.join("~")}）`);
      else if (mx < mn) ERRORS.push(`${key}：时长上限小于下限（${mn}~${mx}）`);
      else {
        consider(cid, d.id, "minutes", "min", mn, "places");
        consider(cid, d.id, "minutes", "max", mx, "places");
      }
    }

    if (Array.isArray(d.env)) {
      const bad = d.env.filter((t) => !TAG_SET.has(t));
      if (bad.length) ERRORS.push(`${key}：env 里有素材标签表里没有的「${bad.join("、")}」`);
      else consider(cid, d.id, "env", "env", d.env, "places");
    }

    /* own：2026-12-31 起用户可在编辑器勾选元素/类型/扩展/怪物族直接决定 own 与怪池，
     * 不再只挂在 env/tier 上——只要 env/tier/wantElements/wantKinds/wantExts/own 任一被改过，就认编辑器算好的 own。 */
    if (Array.isArray(d.own) && (T.includes("own") || T.includes("env") || T.includes("tier") || T.includes("wantElements") || T.includes("wantKinds") || T.includes("wantExts"))) {
      const bad = d.own.filter((o) => !Array.isArray(o) || !matById.has(o[0]) || !(Number(o[1]) > 0));
      if (bad.length) ERRORS.push(`${key}：own 里有不存在的素材 id 或非法权重（${bad.map((o) => (o && o[0]) || "?").join("、")}）`);
      else consider(cid, d.id, "own", "own", d.own, "places");
    }

    /* 自定义属性池勾选：wantElements / wantKinds / wantExts / wantFamilies（仅这些真正写进 places.mjs 的筛选维度） */
    for (const [fld, set, label] of [["wantElements", EL_SET, "元素"], ["wantKinds", KIND_SET, "素材类型"], ["wantExts", EXT_SET, "扩展"], ["wantFamilies", FAM_SET, "怪物类型"]]) {
      if (d[fld] === undefined) continue;
      if (!Array.isArray(d[fld])) { ERRORS.push(`${key}：${fld} 不是数组`); continue; }
      const bad = d[fld].filter((v) => !set.has(v));
      if (bad.length) { ERRORS.push(`${key}：${label} ${fld} 含未知项 ${bad.join("、")}`); continue; }
      consider(cid, d.id, fld, fld, [...new Set(d[fld])], "places");
    }

    /* 编辑器改不了的字段：只报出来，绝不写回 */
    for (const f of NON_UI_FIELDS) {
      if (d[f] !== undefined && !eq(d[f], S[f])) ignoredNonUi.push(`${key}.${f}`);
    }

    /* 危险度 / 安全区。safe 也是派生值（danger<10 的副产物），只在 danger 真动过才认 */
    if (d.danger !== undefined) {
      const dv = Number(d.danger);
      if (!isFinite(dv) || dv < 0 || dv > 100) ERRORS.push(`${key}：danger 超出 0–100（${d.danger}）`);
      else consider(cid, d.id, "danger", "danger", dv, "combat");
    }
    if (d.safe !== undefined && T.includes("danger")) {
      consider(cid, d.id, "danger", "safe", !!d.safe, "combat");
    }
  }
}

/* 基线有、草稿没有 = 用户在编辑器里删掉了这个点 */
for (const cid of Object.keys(BASE)) {
  for (const b of BASE[cid] || []) {
    if (!b || !b.id) continue;
    if (!seen.has(`${cid}/${b.id}`)) DELETED.push(`${cid}/${b.id}`);
  }
}

/* 源码有、基线没有 = 保存之后才新加的点（正常，不是问题） */
const addedSince = [];
for (const cid of Object.keys(SRC)) {
  for (const s of SRC[cid] || []) {
    if (!baseSpot(cid, s.id)) addedSince.push(`${cid}/${s.id}`);
  }
}

const stalePlace = PLACES.filter((p) => !Object.values(SRC).some((l) => l.some((s) => s.id === p.id)));

if (NEW_SPOTS.length) {
  NOTES.push(`草稿里有 ${NEW_SPOTS.length} 个基线没有的点，本次不写（新增点缺 scene / action / loot，要人工定）：${NEW_SPOTS.join("、")}`);
}
if (DELETED.length) {
  NOTES.push(`基线里有、草稿里没有的 ${DELETED.length} 个点，本次不写（可能是你这轮没重存过草稿，也可能你删了 —— 要删点跟我说，我单独处理）：${DELETED.join("、")}`);
}
if (addedSince.length) {
  NOTES.push(`保存草稿之后源码新加了 ${addedSince.length} 个点（草稿里没有，正常）：${addedSince.join("、")}`);
}
if (stalePlace.length) {
  NOTES.push(`没画进任何城区图的采集点（不参与本编辑器）：${stalePlace.map((p) => p.id).join("、")}`);
}

/* ---------- 打印 ---------- */
const fmt = (v) => {
  if (v === undefined || v === null) return "—";
  if (Array.isArray(v)) {
    if (!v.length) return "[]";
    if (Array.isArray(v[0])) return v.map((o) => `${o[0]}×${o[1]}`).join(" ");
    return v.join(" ");
  }
  if (typeof v === "string" && v.length > 34) return JSON.stringify(v.slice(0, 32) + "…");
  return JSON.stringify(v);
};

/* 同一个字段可能要写两处源文件（label 在 places 和 region 各有一份）。
 * 打印时把目标标出来，免得看到两行一摸一样的 label 犯迷糊。 */
const fieldLabel = (c) => {
  const base = c.field.padEnd(10);
  if (c.target === "regionLabel") return base + "（区域图）";
  if (c.target === "places" && c.field === "label") return base + "（工房/日志）";
  return base;
};

const bySpot = new Map();
for (const p of PLAN) {
  const k = `${p.cid}/${p.id}`;
  if (!bySpot.has(k)) bySpot.set(k, []);
  bySpot.get(k).push(p);
}

const total = PLAN.length;
console.log(`地图草稿校验 · ${new Date().toLocaleString("zh-CN")}`);
console.log(`草稿 ${Object.keys(draftCities).length} 城 / ${draftSpotCount} 点 ｜ 基线 ${raw.baselineAt ? new Date(raw.baselineAt).toLocaleString("zh-CN") : "?"} ｜ 源码 PLACES ${PLACES.length} 点 / AREA_MAPS ${areaSpotCount} 个坐标`);
console.log(`（只写你在编辑器里真动过的字段。草稿里其它字段是保存时顺手存的旧快照，不写。）`);
console.log("");
console.log(`一、要写回的改动：${total} 处（涉及 ${bySpot.size} 个点）`);
for (const [k, list] of bySpot) {
  console.log(`  ${k}`);
  for (const c of list) console.log(`      ${fieldLabel(c)} ${fmt(c.from)}  →  ${fmt(c.to)}`);
}
if (!total) console.log("  （无）—— 你动过的字段都已经和源码一致");
console.log("");
console.log(`二、你保存之后源码也动过同一字段：${MOVED.length} 处`);
if (MOVED.length) {
  console.log("  （这些我按你的草稿写，但源码那边后来的改动会被盖掉 —— 自己看一眼值对不对）");
  for (const c of MOVED) {
    console.log(`  ~ ${c.cid}/${c.id}.${c.field}  你存草稿时 ${fmt(c.base)} ｜ 源码现在是 ${fmt(c.src)} ｜ 你要 ${fmt(c.draft)}`);
  }
} else console.log("  （无）");
console.log("");
console.log(`三、错误：${ERRORS.length} 条${ERRORS.length ? "（有错不许写）" : ""}`);
for (const e of ERRORS) console.log("  ✗ " + e);
if (!ERRORS.length) console.log("  （无）");
if (GONE.length) {
  console.log("");
  console.log(`四、源码里已经没有的点：${GONE.length} 个（草稿还留着，不写）`);
  for (const g of GONE) console.log("  · " + g);
}
if (NOTES.length) {
  console.log("");
  console.log("五、提示（不算错误，不影响写回）");
  for (const n of NOTES) console.log("  · " + n);
}
if (ignoredNonUi.length) {
  console.log("");
  console.log(`六、编辑器里改不了的字段：${ignoredNonUi.length} 处（草稿里的这些值是保存时带出去的旧快照，忽略了）`);
  console.log("  " + ignoredNonUi.join("、"));
}

const report = {
  generatedAt: new Date().toISOString(),
  draftFile: rel(DRAFT_FILE),
  baselineAt: raw.baselineAt || null,
  counts: { plan: PLAN.length, moved: MOVED.length, errors: ERRORS.length, spots: bySpot.size },
  plan: PLAN, moved: MOVED, errors: ERRORS, notes: NOTES, ignoredNonUi,
};

if (VERIFY) {
  const ok = total === 0 && !ERRORS.length;
  if (!ok) console.log(`\n复查：还有 ${total} 处未写、${ERRORS.length} 条错误`);
  else console.log("\n复查：0 差异");
  process.exit(ok ? 0 : 2);
}

if (!WRITE) {
  fs.writeFileSync(REPORT_FILE, JSON.stringify(report, null, 1), "utf8");
  console.log("");
  console.log(`报告已写：${rel(REPORT_FILE)}`);
  console.log("说「应用」我再跑 --write（它会先复查报告是不是 30 分钟内的）。");
  process.exit(0);
}

/* ---------- --write ---------- */
if (ERRORS.length) {
  console.error("\n有错误，不写。");
  process.exit(1);
}
let rpt = null;
try { rpt = JSON.parse(fs.readFileSync(REPORT_FILE, "utf8")); } catch {}
if (!rpt) {
  console.error("\n没有校验报告。先跑一遍不带参数的 `node scripts/apply-map.mjs` 看看要改什么。");
  process.exit(1);
}
const age = Date.now() - new Date(rpt.generatedAt).getTime();
if (!(age >= 0) || age > REPORT_MAX_AGE_MS) {
  console.error(`\n校验报告已过期（${Math.round(age / 60000)} 分钟前）。为了不改到你没看过的东西，请重新校验一次。`);
  process.exit(1);
}
if (!total) {
  console.log("\n没有要改的，不写。");
  process.exit(0);
}

/* 1. 备份 */
const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
const bakDir = path.join(BACKUP_ROOT, "apply-map-" + stamp);
fs.mkdirSync(bakDir, { recursive: true });
for (const f of Object.values(SOURCES)) fs.copyFileSync(f, path.join(bakDir, path.basename(f)));
console.log(`\n已备份到 ${rel(bakDir)}`);

/* 2. 按行 patch */
const readLines = (f) => fs.readFileSync(f, "utf8").split(/\r?\n/);
const writeLines = (f, lines) => fs.writeFileSync(f, lines.join("\n"), "utf8");

const placesPlan = new Map(); // id -> {field: to}
const regionPlan = new Map(); // cid/id -> {x,y}
const regionLabelPlan = new Map(); // id -> label（REGION_PLACES 里那份标签）
const combatPlan = new Map(); // id -> {danger, safe}
for (const p of PLAN) {
  if (p.target === "places") {
    if (!placesPlan.has(p.id)) placesPlan.set(p.id, {});
    placesPlan.get(p.id)[p.field] = p.to;
  } else if (p.target === "region") {
    const k = `${p.cid}/${p.id}`;
    if (!regionPlan.has(k)) regionPlan.set(k, {});
    regionPlan.get(k)[p.field] = p.to;
  } else if (p.target === "regionLabel") {
    regionLabelPlan.set(p.id, p.to);
  } else {
    if (!combatPlan.has(p.id)) combatPlan.set(p.id, {});
    combatPlan.get(p.id)[p.field] = p.to;
  }
}

/* --- places.mjs --- */
if (placesPlan.size) {
  const lines = readLines(SOURCES.places);
  for (const blk of placeBlocks(lines)) {
    const ch = placesPlan.get(blk.id);
    if (!ch) continue;
    for (const [field, val] of Object.entries(ch)) {
      const span = fieldSpan(lines, blk, field);
      if (!span) {
        /* level 是 2026-11-27 新加的字段（用户 m03259 把「1-6 阶」改成「填 Lv.1~100」），
         * places.mjs 里老点都没有这一行 —— 不报错，插在 tier 后面。
         * 其他字段缺了才是真问题（说明源码结构变了，别乱写）。 */
        if (field === "wantElements" || field === "wantKinds" || field === "wantExts" || field === "wantFamilies") {
          const envSpan = fieldSpan(lines, blk, "env");
          if (!envSpan) { ERRORS.push(`${blk.id}：places.mjs 找不到 env 字段，没法插 ${field}`); continue; }
          const linesToAdd = renderPlaceField(field, val, { start: 0, end: 0 });
          lines.splice(envSpan.end + 1, 0, ...linesToAdd);
          const againN = placeBlocks(lines).find((b) => b.id === blk.id);
          if (againN) { blk.start = againN.start; blk.end = againN.end; }
          continue;
        }
        if (field === "level") {
          const tierSpan = fieldSpan(lines, blk, "tier");
          if (!tierSpan) {
            ERRORS.push(`${blk.id}：places.mjs 里既没有 level 也没有 tier，没法插 level`);
            continue;
          }
          lines.splice(tierSpan.end + 1, 0, "    level: " + String(val) + ", // 等级 Lv.1~100（编辑器按它算阶位/危险/时长/轮次）");
          const again0 = placeBlocks(lines).find((b) => b.id === blk.id);
          if (again0) { blk.start = again0.start; blk.end = again0.end; }
          continue;
        }
        ERRORS.push(`${blk.id}：places.mjs 里找不到字段 ${field}，没写`);
        continue;
      }
      lines.splice(span.start, span.end - span.start + 1, ...renderPlaceField(field, val, span));
      /* splice 会挪动后面的下标，重新找这个块的结束行 */
      const again = placeBlocks(lines).find((b) => b.id === blk.id);
      if (again) { blk.start = again.start; blk.end = again.end; }
    }
  }
  if (ERRORS.length) {
    console.error("\n写 places.mjs 时出问题，已停：" + ERRORS.join("；"));
    console.error("备份在 " + rel(bakDir) + "，可以原样拷回。");
    process.exit(1);
  }
  writeLines(SOURCES.places, lines);
  console.log(`places.mjs 已写 ${placesPlan.size} 个点`);
}

/* --- region.mjs（一次读、两处写：AREA_MAPS 的坐标 + REGION_PLACES 的标签） --- */
if (regionPlan.size || regionLabelPlan.size) {
  const lines = readLines(SOURCES.region);

  /* 1) AREA_MAPS 里的 { id: "xx", x: 1, y: 2 }, */
  if (regionPlan.size) {
    let cid = null, inArea = false, hits = 0;
    for (let i = 0; i < lines.length; i++) {
      if (/^export const AREA_MAPS = \{/.test(lines[i])) { inArea = true; continue; }
      if (!inArea) continue;
      if (/^\};/.test(lines[i])) { inArea = false; continue; }
      const cm = lines[i].match(/^  ([\w-]+): \{$/);
      if (cm) { cid = cm[1]; continue; }
      const sm = lines[i].match(/^(\s*\{ id: ")([\w-]+)("[^]*?x: )([\d.]+)(, y: )([\d.]+)( \},)$/);
      if (!sm || !cid) continue;
      const w = regionPlan.get(`${cid}/${sm[2]}`);
      if (!w) continue;
      const nx = w.x !== undefined ? w.x : sm[4];
      const ny = w.y !== undefined ? w.y : sm[6];
      lines[i] = sm[1] + sm[2] + sm[3] + nx + sm[5] + ny + sm[7];
      hits++;
    }
    if (hits < regionPlan.size) ERRORS.push(`region.mjs 只写了 ${hits}/${regionPlan.size} 个坐标 —— 检查 AREA_MAPS 的格式`);
    else console.log(`region.mjs 已写 ${hits} 个坐标`);
  }

  /* 2) 区域图上的标签（它是区域图上画的那个名字）
   *
   * 注意：这些点**不在 REGION_PLACES 那个字面量里**，而是分散在几个源数组上：
   *   NEAR  单行：{ id: "forest", label: "低语森林", x: 14, y: 49 },
   *   FAR   多行：{
   *                 id: "frostridge",
   *                 label: "霜脊山",
   *   REGION_PLACES 里则是 ...NEAR.map(...) / ...FAR.map(...) 展开来的，
   *   所以按「REGION_PLACES 段里找 id+label」扫是扫不到的（踩过：写回静默漏掉 region 那一半）。
   *
   * ⇒ 改成整文件扫「带 label 的对象」，两种写法都认：
   *   单行：{ id: "x", label: "y", ... }   —— 一行里 id 和 label 都有
   *   多行：^\s*id: "x",$ 之后、块结束前的 ^\s*label: "y",$
   * 只有带 label 的地方才动，AREA_MAPS 里那些 { id, x, y } 不带 label 自然不被碰。
   */
  if (regionLabelPlan.size) {
    const left = new Map(regionLabelPlan);
    let curId = null, hits = 0;
    for (let i = 0; i < lines.length; i++) {
      const L = lines[i];
      /* 单行写法 */
      const one = L.match(/^(\s*\{ id: "([\w-]+)",\s*label: )("(?:[^"\\]|\\.)*")(.*)$/);
      if (one) {
        if (left.has(one[2])) {
          lines[i] = one[1] + JSON.stringify(left.get(one[2])) + one[4];
          left.delete(one[2]);
          hits++;
        }
        curId = null;
        continue;
      }
      /* 多行写法：先记住当前对象的 id，遇到它的 label 行再改 */
      const im = L.match(/^\s*id: "([\w-]+)",\s*$/);
      if (im) { curId = im[1]; continue; }
      const lm = L.match(/^(\s*label: )("(?:[^"\\]|\\.)*")(,\s*)$/);
      if (lm && curId && left.has(curId)) {
        lines[i] = lm[1] + JSON.stringify(left.get(curId)) + lm[3];
        left.delete(curId);
        hits++;
      }
    }
    if (left.size) ERRORS.push("region.mjs 里找不到这些点的标签，没写：" + [...left.keys()].join("、"));
    else console.log(`region.mjs 已写 ${hits} 个区域图标签`);
  }

  writeLines(SOURCES.region, lines);
}

/* --- combat.mjs --- */
if (combatPlan.size) {
  const lines = readLines(SOURCES.combat);
  const dangerWant = new Map(), safeWant = new Map();
  for (const [id, ch] of combatPlan) {
    if (ch.danger !== undefined) dangerWant.set(id, ch.danger);
    if (ch.safe !== undefined) safeWant.set(id, ch.safe);
  }
  let inDanger = false, dangerHits = 0;
  for (let i = 0; i < lines.length; i++) {
    if (/^export const DANGER = \{/.test(lines[i])) { inDanger = true; continue; }
    if (!inDanger) continue;
    if (/^\};/.test(lines[i])) { inDanger = false; continue; }
    const m = lines[i].match(/^(\s+)([\w-]+): (\d+),(.*)$/);
    if (!m) continue;
    if (!dangerWant.has(m[2])) continue;
    lines[i] = m[1] + m[2] + ": " + dangerWant.get(m[2]) + "," + m[4];
    dangerHits++;
    dangerWant.delete(m[2]);
  }
  if (dangerWant.size) ERRORS.push("DANGER 里找不到这些点，没写：" + [...dangerWant.keys()].join("、"));
  /* SAFE 是单行常量 */
  if (safeWant.size) {
    const cur = new Set(Object.keys(SAFE).filter((k) => SAFE[k]));
    for (const [id, v] of safeWant) {
      if (v) cur.add(id);
      else cur.delete(id);
    }
    for (let i = 0; i < lines.length; i++) {
      if (/^export const SAFE = \{/.test(lines[i])) {
        lines[i] = "export const SAFE = { " + [...cur].map((k) => `${k}: 1`).join(", ") + " };";
        break;
      }
    }
  }
  writeLines(SOURCES.combat, lines);
  console.log(`combat.mjs 已写 危险度 ${dangerHits} 个 / 安全区 ${safeWant.size} 处`);
}

/* 3. 复查 */
if (ERRORS.length) {
  console.error("\n写回过程中出问题：" + ERRORS.join("；"));
  console.error("备份在 " + rel(bakDir) + "，可以原样拷回。");
  process.exit(1);
}
console.log("\n复查（新起一个进程重新 import 源码，和草稿再比一次）：");
const chk = spawnSync(process.execPath, [fileURLToPath(import.meta.url), "--verify"], { stdio: "inherit" });
if (chk.status !== 0) {
  console.error(`\n复查没通过（exit ${chk.status}）。备份在 ${rel(bakDir)}。`);
  process.exit(1);
}
console.log("\n写回完成，复查 0 差异。");
console.log("⚠️ 3203 要重启才生效（core 是启动时 import 的）。");

/* ---------- 行级工具 ---------- */

/* 把 PLACES 切成一个个点块：{ id, start, end }（下标含首尾） */
function placeBlocks(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^  \{\s*$/.test(lines[i])) continue;
    let end = -1;
    for (let j = i + 1; j < lines.length; j++) {
      if (/^  \},?\s*$/.test(lines[j])) { end = j; break; }
    }
    if (end < 0) break;
    let id = null;
    for (let j = i + 1; j < end; j++) {
      const m = lines[j].match(/^\s{4}id:\s*"([^"]+)",\s*$/);
      if (m) { id = m[1]; break; }
    }
    if (id) out.push({ id, start: i, end });
    i = end;
  }
  return out;
}

/* 找字段在块里的行范围。数组/对象型的按 [ { 配平（own 有 9 处是跨行的） */
function fieldSpan(lines, blk, field) {
  for (let i = blk.start + 1; i < blk.end; i++) {
    const m = lines[i].match(new RegExp("^\\s{4}" + field + ":\\s*"));
    if (!m) continue;
    let depth = 0, started = false, end = i;
    for (let j = i; j < blk.end; j++) {
      const s = lines[j];
      for (const ch of s) {
        if (ch === "[" || ch === "{") { depth++; started = true; }
        else if (ch === "]" || ch === "}") depth--;
      }
      if (started && depth === 0) { end = j; break; }
      if (!started) { end = i; break; }
    }
    return { start: i, end };
  }
  return null;
}

/* 渲染成和原文件同样的风格：标量单行，数组原来是单行就单行、原来跨行就跨行 */
function renderPlaceField(field, value, span) {
  const multi = span.end > span.start;
  const q = (s) => JSON.stringify(s);
  if (Array.isArray(value)) {
    if (value.length && Array.isArray(value[0])) {
      if (multi) return ["    " + field + ": [", ...value.map((o) => `      [${q(o[0])}, ${o[1]}],`), "    ],"];
      return ["    " + field + ": [" + value.map((o) => `[${q(o[0])}, ${o[1]}]`).join(", ") + "],"];
    }
    if (multi) return ["    " + field + ": [", ...value.map((t) => "      " + q(t) + ","), "    ],"];
    return ["    " + field + ": [" + value.map(q).join(", ") + "],"];
  }
  if (typeof value === "string") return ["    " + field + ": " + q(value) + ","];
  return ["    " + field + ": " + String(value) + ","];
}
