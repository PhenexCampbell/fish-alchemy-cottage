/* 地图编辑器「校验 → 应用」闭环（方案④，2027-01-01）
 *
 * 用户 m00305/m00340 的规矩「我保存后，你要校验再应用，不直接保存」——
 * 现在编辑器的终点从「保存草稿 → 人工跑脚本」变成页面上的两个按钮：
 *   ① 校验改动（不写入）：只跑 apply-map 的干跑，不动源码
 *   ② 应用到游戏：先校验（0 error / 0 conflict）→ 备份 → --write → --verify
 *
 * 为什么走子进程而不是把 apply-map 抽成纯函数：
 *   apply-map.mjs 会 import 当前源码（places.mjs / region.mjs / combat.mjs），
 *   Node 的 ESM 缓存按模块实例算 —— 一旦核心进程自己 import 过 places.mjs，
 *   在同一个进程里再改那三个文件，重新 import 拿到的还是旧值，校验就会误报。
 *   子进程每次都从磁盘重新读，和人工跑 `node scripts/apply-map.mjs` 100% 同一条路。
 *
 * 所有文件路径（草稿 / 报告 / places / combat / region / 备份目录）都可用环境变量覆盖 ——
 * 测试只用环境变量指到临时目录，绝不碰线上 state/ 和真实 src/core/*.mjs。
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { ROOT } from "./config.mjs";

const APPLY_SCRIPT = path.join(ROOT, "scripts", "apply-map.mjs");
const MAX_STDOUT = 512 * 1024;
const TIMEOUT_MS = 60 * 1000;

export const MAP_DRAFT_FILE = () => process.env.MAP_DRAFT_FILE || path.join(ROOT, "state", "map-drafts.json");
export const MAP_REPORT_FILE = () => process.env.MAP_REPORT_FILE || path.join(ROOT, "state", "apply-map-report.json");
export const MAP_PLACES_FILE = () => process.env.MAP_PLACES_FILE || path.join(ROOT, "src", "core", "places.mjs");
export const MAP_COMBAT_FILE = () => process.env.MAP_COMBAT_FILE || path.join(ROOT, "src", "core", "combat.mjs");
export const MAP_REGION_FILE = () => process.env.MAP_REGION_FILE || path.join(ROOT, "src", "core", "region.mjs");
// 备份目录（places/combat/region 的 .bak 落这里；默认就是 state/）
export const MAP_BACKUP_DIR = () => process.env.MAP_BACKUP_DIR || path.join(ROOT, "state");

/** 跑 scripts/apply-map.mjs 的一个子进程；utf8、60s 超时，绝不抛异常 */
export function runApplyMap(args = [], opts = {}) {
  const timeout = opts.timeout || TIMEOUT_MS;
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(process.execPath, [APPLY_SCRIPT, ...args], {
        cwd: ROOT,
        env: { ...process.env },
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
      });
    } catch (e) {
      resolve({ ok: false, code: -1, timedOut: false, stdout: "", stderr: String((e && e.message) || e) });
      return;
    }
    let out = "", err = "", finished = false;
    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      try { child.kill(); } catch {}
      resolve({ ok: false, code: -1, timedOut: true, stdout: out, stderr: err + "\n[超时 60s，已终止校验进程]" });
    }, timeout);
    timer.unref?.();
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (d) => { if (out.length < MAX_STDOUT) out += d; });
    child.stderr.on("data", (d) => { if (err.length < MAX_STDOUT) err += d; });
    child.on("error", (e) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve({ ok: false, code: -1, timedOut: false, stdout: out, stderr: err + "\n" + String((e && e.message) || e) });
    });
    child.on("close", (code, signal) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve({ ok: code === 0, code: code == null ? -1 : code, signal: signal || "", timedOut: false, stdout: out, stderr: err });
    });
  });
}

function readJsonSafe(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")); } catch { return null; }
}

function readReport() {
  const r = readJsonSafe(MAP_REPORT_FILE());
  if (!r || typeof r !== "object") return null;
  return r;
}

/* 中文标签：同一个字段可能写两处源文件（label 在 places 和 region 各一份） */
function fieldLabel(target, field) {
  if (target === "regionLabel") return field + "（区域图）";
  if (target === "places" && field === "label") return field + "（工房/日志）";
  if (target === "region") return field + "（区域图坐标）";
  if (target === "combat") return field + "（战斗）";
  return field;
}

const brief = (v) => {
  if (Array.isArray(v)) return v.length > 6 ? `[${v.length} 项]` : JSON.stringify(v);
  return v;
};

function buildSummary(report) {
  const plan = Array.isArray(report.plan) ? report.plan : [];
  const moved = Array.isArray(report.moved) ? report.moved : [];
  const errs = Array.isArray(report.errors) ? report.errors : [];
  const notes = Array.isArray(report.notes) ? report.notes : [];
  const bySpot = new Map();
  for (const p of plan) {
    const k = `${p.cid}/${p.id}`;
    if (!bySpot.has(k)) bySpot.set(k, { key: k, cid: p.cid, id: p.id, fields: [] });
    bySpot.get(k).fields.push({
      field: p.field,
      target: p.target || "",
      fieldLabel: fieldLabel(p.target, p.field),
      from: brief(p.from),
      to: brief(p.to),
    });
  }
  // 冲突 = 保存草稿之后源码也动过同一字段（三方比对：基线≠源码 且 草稿≠源码）
  const conflicts = moved.map((m) => ({
    cid: m.cid, id: m.id, field: m.field,
    base: brief(m.base), src: brief(m.src), draft: brief(m.draft),
    reason: `${m.cid}/${m.id}·${m.field}：保存草稿时源码是 ${brief(m.base)}，现在源码成了 ${brief(m.src)}，草稿里写的是 ${brief(m.draft)} —— 两边都动过`,
  }));
  return {
    plan: Array.from(bySpot.values()),
    errors: errs.map(String),
    warnings: notes.map(String),
    conflicts,
    conflictCount: conflicts.length,
    ignoredNonUi: (report.ignoredNonUi || []).length,
    ready: errs.length === 0 && conflicts.length === 0,
  };
}

function countsOf(summary, report) {
  const plan = summary.plan.reduce((n, x) => n + x.fields.length, 0);
  return {
    plan,
    spots: summary.plan.length,
    errors: summary.errors.length,
    conflicts: summary.conflictCount,
    warnings: summary.warnings.length,
    ignoredNonUi: summary.ignoredNonUi,
  };
}

/* 同一个进程里 校验/应用 串行化：应用期间别让另一个校验读到写一半的源码 */
let chain = Promise.resolve();
function withLock(fn) {
  const p = chain.then(fn, fn);
  chain = p.then(() => undefined, () => undefined);
  return p;
}

async function checkInner() {
  const draftFile = MAP_DRAFT_FILE();
  if (!fs.existsSync(draftFile)) {
    return {
      ok: false, ready: false,
      error: "读不到地图草稿（state/map-drafts.json）——先在编辑器里点一次「保存到服务器」",
      counts: { plan: 0, spots: 0, errors: 0, conflicts: 0, warnings: 0, ignoredNonUi: 0 },
      plan: [], errors: [], warnings: [], conflicts: [], touched: {}, lines: [],
    };
  }
  const raw = readJsonSafe(draftFile);
  const touched = raw && raw.touched && typeof raw.touched === "object" ? raw.touched : {};
  const r = await runApplyMap([]);
  const report = readReport();
  const lines = r.stdout.trim().split(/\r?\n/).slice(0, 400);
  if (!r.ok) {
    const errText = r.timedOut
      ? "校验超时（60 秒）——草稿过大或源码加载太慢"
      : (r.stderr.trim().split(/\r?\n/).filter(Boolean).slice(-4).join(" ") || "校验脚本执行失败（exit " + r.code + "）");
    return {
      ok: false, ready: false, error: errText, code: r.code, timedOut: !!r.timedOut,
      counts: { plan: 0, spots: 0, errors: report && report.errors ? report.errors.length : 0, conflicts: report && report.moved ? report.moved.length : 0, warnings: 0, ignoredNonUi: 0 },
      plan: [], errors: report && Array.isArray(report.errors) ? report.errors : [], warnings: [], conflicts: [], touched, lines,
      stdout: r.stdout, stderr: r.stderr,
    };
  }
  if (!report) {
    return {
      ok: false, ready: false, error: "校验脚本没写出报告文件（state/apply-map-report.json）",
      counts: { plan: 0, spots: 0, errors: 0, conflicts: 0, warnings: 0, ignoredNonUi: 0 },
      plan: [], errors: [], warnings: [], conflicts: [], touched, lines,
    };
  }
  const summary = buildSummary(report);
  return {
    ok: true,
    ready: summary.ready,
    generatedAt: report.generatedAt || null,
    baselineAt: report.baselineAt || null,
    draftFile: report.draftFile || "",
    counts: countsOf(summary, report),
    plan: summary.plan,
    errors: summary.errors,
    warnings: summary.warnings,
    conflicts: summary.conflicts,
    touched,
    touchedCount: Object.values(touched).reduce((n, a) => n + (Array.isArray(a) ? a.length : 0), 0),
    lines,
  };
}

/** 校验（只读，不改源码；会刷新 state/apply-map-report.json） */
export function checkMapDraft() {
  return withLock(checkInner);
}

async function applyInner() {
  // 这里的「校验」必须是此刻的：先跑一遍只读 check，不信任旧报告。
  const chk = await checkInner();
  if (!chk.ok) return { ok: false, applied: false, error: chk.error || "校验失败，未写入", check: chk };
  if (chk.counts.errors > 0 || chk.counts.conflicts > 0) {
    return {
      ok: false, applied: false,
      error: chk.counts.errors ? `有 ${chk.counts.errors} 条错误，不能应用` : `有 ${chk.counts.conflicts} 处冲突（保存草稿后源码也改过同一字段），不能应用`,
      check: chk,
    };
  }
  if (chk.counts.plan === 0) {
    return { ok: true, applied: false, noop: true, message: "没有要写回的改动（草稿里动过的字段已经和源码一致）", check: chk };
  }

  // 备份：places 必存到 state/places.bak-<时间戳>.mjs（用户点名）；combat / region 也顺手各备一份。
  const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
  const backups = [];
  try {
    const bakDir = MAP_BACKUP_DIR();
    fs.mkdirSync(bakDir, { recursive: true });
    const targets = [
      { role: "places", from: MAP_PLACES_FILE(), to: path.join(bakDir, `places.bak-${stamp}.mjs`) },
      { role: "combat", from: MAP_COMBAT_FILE(), to: path.join(bakDir, `combat.bak-${stamp}.mjs`) },
      { role: "region", from: MAP_REGION_FILE(), to: path.join(bakDir, `region.bak-${stamp}.mjs`) },
    ];
    for (const x of targets) {
      if (fs.existsSync(x.from)) { fs.copyFileSync(x.from, x.to); backups.push(x); }
    }
  } catch (e) {
    return { ok: false, applied: false, error: "备份失败，已中止（没写任何源码）：" + String((e && e.message) || e), check: chk, backups };
  }

  const w = await runApplyMap(["--write"]);
  if (!w.ok) {
    return {
      ok: false, applied: false,
      error: "写回失败：" + (w.stderr.trim().split(/\r?\n/).filter(Boolean).slice(-3).join(" ") || "exit " + w.code),
      check: chk, backups, stdout: w.stdout, stderr: w.stderr,
    };
  }
  const v = await runApplyMap(["--verify"]);
  // --verify 不写报告：差异数只能从它的 stdout 读（「复查：0 差异」/「还有 N 处未写」）。
  const vm = v.stdout.match(/还有\s*(\d+)\s*处未写/);
  const verifyDiff = /复查：0 差异/.test(v.stdout) ? 0 : vm ? Number(vm[1]) : null;
  if (!v.ok) {
    return {
      ok: false, applied: true,
      error: "写回后复查没通过（verify exit " + v.code + "）",
      check: chk, backups,
      verify: { ok: false, diff: verifyDiff, stdout: v.stdout, stderr: v.stderr },
    };
  }
  return {
    ok: true,
    applied: true,
    message: "源码已写回（places.mjs / region.mjs / combat.mjs），verify 复查 0 差异。",
    counts: chk.counts,
    changes: chk.plan,
    check: chk,
    backups,
    verify: { ok: true, diff: verifyDiff, stdout: v.stdout },
    restartRequired: true,
    restartHint: "源码已改，需要重启核心（3203）才会生效：关掉旧的 node src/server.mjs 再重新启动即可。本接口不会自动 kill 线上 3203。",
  };
}

/** 应用：先校验（0 error / 0 conflict）→ 备份 → --write → --verify */
export function applyMapDraft() {
  return withLock(applyInner);
}
