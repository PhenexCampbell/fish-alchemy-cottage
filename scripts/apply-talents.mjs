// ── 把天赋树草稿写回生效布局 ──────────────────────────────────────
//
//   node scripts/apply-talents.mjs          只校验 + 预览，不写
//   node scripts/apply-talents.mjs --write  真写 state/talents-layout.json
//
// 用户 m00305「我保存后，你要校验再应用，不直接保存」：
//   编辑器只写 state/talents-drafts.json，这一步才碰生效文件。
// 用户 m00340：只改 touched 里列出的字段，其余一个字不动
//   —— 天赋的效果数值在 src/core/talents.mjs，这里从来不动它。

import fs from "node:fs";
import path from "node:path";
import { talentTreeDefaults, validateTalentLayout } from "../src/core/talent-tree-data.mjs";
import { TALENT_DRAFT_FILE, TALENT_LAYOUT_FILE, resetTalentLayoutCache } from "../src/core/talent-layout.mjs";

const WRITE = process.argv.includes("--write");

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

const draftFile = TALENT_DRAFT_FILE;
const draft = readJson(draftFile);
if (!draft || !draft.layout) {
  console.error("没有草稿：" + draftFile);
  console.error("先在编辑器里点「保存草稿」再跑这个脚本。");
  process.exit(1);
}

const check = validateTalentLayout(draft.layout);
if (check.errors.length) {
  console.error("校验没过，先改这些：");
  for (const e of check.errors) console.error("  ✗ " + e);
  process.exit(1);
}

const current = readJson(TALENT_LAYOUT_FILE) || talentTreeDefaults();
// 2026-11-23 踩过：编辑器保存后 touched 会变成空对象 {}（0 个键），
// 而 `!touched` 对 {} 是 false ⇒ 走 touched 分支、又一个字段都不拷，
// 结果「预览 0/0/0/0/0、写盘什么也没变」，用户改了名字/说明却全部丢失。
// 所以空对象要跟 null 一样当成「没有 touched」，走整份覆盖。
const touched =
  draft.touched && typeof draft.touched === "object" && Object.keys(draft.touched).length
    ? draft.touched
    : null;

const counts = { label: 0, desc: 0, note: 0, icon: 0, row: 0 };
const out = {
  version: 1,
  schema: draft.layout.schema || current.schema || 1,
  generatedAt: Date.now(),
  slotsPerBranch: draft.layout.slotsPerBranch || current.slotsPerBranch || 8,
  branches: [],
};

if (!touched) {
  console.warn("草稿里没有 touched —— 整份覆盖（保留代码里已接效果的天赋标记）。");
  out.branches = JSON.parse(JSON.stringify(draft.layout.branches || []));
} else {
  // 没动过的行必须原样保留 —— 这里踩过：从空对象开始累，结果只写出改过的那几条。
  const byId = new Map();
  for (const b of current.branches || []) {
    for (const r of b.rows || []) byId.set(r.id, r);
  }
  for (const b of draft.layout.branches || []) {
    (b.rows || []).forEach((r) => {
      const merged = JSON.parse(JSON.stringify(byId.get(r.id) || r));
      for (const f of touched[r.id] || []) {
        if (!(f in counts)) continue;
        merged[f] = r[f];
        counts[f]++;
      }
      byId.set(r.id, merged);
    });
  }
  for (const b of current.branches || []) {
    const rows = (b.rows || []).map((r) => byId.get(r.id) || r);
    // 草稿里新加的格子（不太可能，但别丢）
    for (const r of rows) if (!byId.has(r.id)) rows.push(r);
    out.branches.push({ key: b.key, label: b.label, desc: b.desc, rows });
  }
}

// 合并后再校验一遍才落盘
const again = validateTalentLayout(out);
if (again.errors.length) {
  console.error("合并后校验没过，没写盘：");
  for (const e of again.errors) console.error("  ✗ " + e);
  process.exit(1);
}

const rows = out.branches.reduce((a, b) => a + (b.rows || []).length, 0);
console.log(
  `天赋 ${out.branches.length} 系 / ${rows} 格（名字 ${counts.label} / 说明 ${counts.desc} / 备注 ${counts.note} / 图标 ${counts.icon} / 行号 ${counts.row}）`,
);
if (again.warnings.length) {
  for (const w of again.warnings) console.log("  ! " + w);
}

if (!WRITE) {
  console.log("\n只是预览，没写盘。要真写回加 --write：");
  console.log("  node scripts/apply-talents.mjs --write");
  process.exit(0);
}

fs.mkdirSync(path.dirname(TALENT_LAYOUT_FILE), { recursive: true });
// 先备份旧的
if (fs.existsSync(TALENT_LAYOUT_FILE)) {
  fs.copyFileSync(TALENT_LAYOUT_FILE, TALENT_LAYOUT_FILE.replace(/\.json$/, ".bak.json"));
}
fs.writeFileSync(TALENT_LAYOUT_FILE, JSON.stringify(out, null, 1), "utf8");
resetTalentLayoutCache();
console.log("✓ 已写入 " + TALENT_LAYOUT_FILE);
console.log("（游戏里 Ctrl+F5 强刷就能看到新名字。）");
