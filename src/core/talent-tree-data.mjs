// ── 天赋树：布局默认值 + 校验 + 文案（用户 m03848） ──────────────────
//
// 口径（用户原话）：
//   · m03848「这个是天赋，20个天赋，每个只加一点，不要3点或者4系
//     每个系8个技能这样最多点出2系+1系一半就行了，除了等级之外，
//     以后成就也可以加天赋点，这样就更灵活
//     改成垂直排列加上占位图标，不用等级限制，反正每5级一个天赋点，
//     你加一个天赋树编辑器，我会写说明和改名字，你确定测试好后再补一个新图标」
//   ⇒ 4 系 × 8 个 = 32 个天赋，每个 **只 1 级**（不再有 3 级 / 4 级）。
//      20 点 = 2 系点满 + 第 3 系 4 个。
//   ⇒ 竖着排一列，不用等级门槛（点数够了就能点）。
//   ⇒ 编辑器管「名字 / 说明 / 图标 / 顺序」；效果数值仍在 talents.mjs。
//
// 「以后成就也可以加天赋点」⇒ talentPointsTotal 不再只看等级，
// 另加 `bonusPoints`（成就/任务给的点，目前恒为 0，字段先留好）。

import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../config.mjs";
import { TALENT_BRANCHES, TALENTS, TALENT_BY_ID, TALENT_SLOTS_PER_BRANCH } from "./talents.mjs";
import { talentLayoutRaw, TALENT_LAYOUT_SCHEMA } from "./talent-layout.mjs";

const ICON_DIR = path.join(ROOT, "public", "assets");

/** 占位图标：还没配图的槽位用这一张（用户「加上占位图标」） */
export const TALENT_PLACEHOLDER_ICON = "talent-placeholder";

function iconNames() {
  try {
    return fs
      .readdirSync(ICON_DIR)
      .filter((f) => f.startsWith("talent-") && f.endsWith(".webp"))
      .map((f) => f.slice(0, -5))
      .sort();
  } catch {
    return [];
  }
}

/** 默认布局：每个天赋按 branches 顺序竖排一行。
 *  代码里现在只有 21 个（用户要 32 个），缺的槽位用 `slot-only` 占位 —— 
 *  编辑器里能看见它们，可以改名/写说明，但还没接效果。 */
export function talentTreeDefaults() {
  const occupied = new Map();
  for (const t of TALENTS) {
    const arr = occupied.get(t.branch) || [];
    arr.push(t);
    occupied.set(t.branch, arr);
  }
  const branches = TALENT_BRANCHES.map((b) => {
    const own = occupied.get(b.key) || [];
    const rows = [];
    for (let i = 0; i < TALENT_SLOTS_PER_BRANCH; i++) {
      const t = own[i];
      rows.push({
        id: t ? t.id : `${b.key}_slot${i + 1}`,
        label: t ? t.label : "",
        branch: b.key,
        row: i,
        icon: TALENT_PLACEHOLDER_ICON,
        note: "",
        desc: t ? t.desc : "",
        placeholder: !t,
      });
    }
    return { key: b.key, label: b.label, desc: b.desc, rows };
  });
  return {
    schema: TALENT_LAYOUT_SCHEMA,
    generatedAt: Date.now(),
    slotsPerBranch: TALENT_SLOTS_PER_BRANCH,
    branches,
    enums: { icons: iconNames(), placeholder: TALENT_PLACEHOLDER_ICON },
  };
}

function withText(layout) {
  for (const b of layout.branches || []) {
    for (const r of b.rows || []) {
      r.reqText = r.placeholder
        ? "空槽位（还没接效果，可以在编辑器里改名写说明）"
        : "点数够了就能点";
    }
  }
  return layout;
}

/** 生效布局：文件里有的按文件，缺的按默认补齐。 */
export function talentLayoutOf() {
  const base = talentTreeDefaults();
  const raw = talentLayoutRaw();
  if (!raw) return withText(base);
  const byId = new Map();
  for (const b of raw.branches || []) {
    for (const r of b.rows || []) if (r && r.id) byId.set(r.id, r);
  }
  for (const b of base.branches) {
    for (const r of b.rows) {
      const hit = byId.get(r.id);
      if (!hit) continue;
      for (const k of ["label", "icon", "note", "desc", "row"]) {
        if (hit[k] !== undefined) r[k] = hit[k];
      }
      // 代码里已有这条天赋 ⇒ 永远不是占位
      if (TALENT_BY_ID.has(r.id)) r.placeholder = false;
    }
    (b.rows || []).sort((x, y) => (Number(x.row) || 0) - (Number(y.row) || 0));
  }
  return withText(base);
}

/** 校验：重名 / 空名字 / 行号重复或越界 / 图标文件不存在 */
export function validateTalentLayout(layout) {
  const errors = [];
  const warnings = [];
  const seen = new Map();
  const iconSet = new Set(iconNames());
  for (const b of layout.branches || []) {
    const rows = new Set();
    for (const r of b.rows || []) {
      const label = String(r.label || "").trim();
      if (!label && !r.placeholder) {
        errors.push(`${b.label}：第 ${(Number(r.row) || 0) + 1} 个天赋没写名字。`);
      }
      if (label) {
        if (seen.has(label)) errors.push(`「${label}」重名了（${seen.get(label)} 和 ${b.label}）。`);
        else seen.set(label, b.label);
      }
      const row = Number(r.row);
      if (!Number.isFinite(row)) errors.push(`${b.label}：有条天赋没说排第几行。`);
      else if (row < 0 || row >= TALENT_SLOTS_PER_BRANCH) {
        errors.push(`${b.label}：「${label}」的行号 ${row} 超出一列 ${TALENT_SLOTS_PER_BRANCH} 格。`);
      } else if (rows.has(row)) {
        errors.push(`${b.label}：第 ${row + 1} 行挤了两个天赋。`);
      } else rows.add(row);
      const icon = String(r.icon || "");
      if (icon && iconSet.size && !iconSet.has(icon)) {
        warnings.push(`${b.label}「${label}」：找不到图标 assets/${icon}.webp，先按占位图画。`);
      }
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}

/** 编辑器/前端都用这一句 */
export function describeTalentReq(node, points) {
  if (node?.placeholder) return "空槽位（还没接效果）";
  const left = Number(points?.left) || 0;
  return left > 0 ? `点数够了就能点（还剩 ${left} 点）` : "没有多余的天赋点了";
}

/** 编辑器里要的「分类 + 图标 + 每个格子的当前样子」 */
export function talentEditorData() {
  const layout = talentLayoutOf();
  const total = TALENTS.length;
  return {
    layout,
    layout2: null,
    stats: {
      slots: (layout.branches || []).reduce((a, b) => a + (b.rows || []).length, 0),
      wired: total,
      placeholder: (layout.branches || []).reduce(
        (a, b) => a + (b.rows || []).filter((r) => r.placeholder).length,
        0,
      ),
    },
  };
}
