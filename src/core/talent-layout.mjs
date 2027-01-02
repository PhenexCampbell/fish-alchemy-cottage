// ── 天赋布局（编辑器改的东西都落在这里） ────────────────────────────
//
// 单独一层，不 import 任何东西 —— `talents.mjs` 和 `talent-tree-data.mjs`
// 都要读它，放这儿才不会打环（skilltree 那边踩过一次）。
//
// 两个文件：
//   state/talents-layout.json  ← 校验通过的真值，游戏和编辑器都读它
//   state/talents-drafts.json  ← 编辑器草稿，`scripts/apply-talents.mjs` 才写回上面那个
//
// 用户 m03848：「你加一个天赋树编辑器，我会写说明和改名字」
// ⇒ 编辑器只管「名字 / 说明 / 图标 / 上下顺序」，效果数值仍在 talents.mjs 里写死。

import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../config.mjs";

export const TALENT_LAYOUT_FILE = path.join(ROOT, "state", "talents-layout.json");
export const TALENT_DRAFT_FILE = path.join(ROOT, "state", "talents-drafts.json");

export const TALENT_LAYOUT_SCHEMA = 1;

let cache = { at: -1, data: null, checkedAt: 0 };
const STAT_TTL_MS = 2000;

export function resetTalentLayoutCache() {
  cache = { at: -1, data: null, checkedAt: 0 };
}

/** 读生效布局；文件不在或读坏了就返回 null（调用方退回代码里的默认值）。
 *  2027-01-02 性能修复：2 秒内复用上次结果不重复 statSync，避免快照循环里成千上万次磁盘 stat 阻塞事件循环。 */
export function talentLayoutRaw() {
  const nowMs = Date.now();
  if (cache.data && nowMs - cache.checkedAt < STAT_TTL_MS) return cache.data;
  let st;
  try {
    st = fs.statSync(TALENT_LAYOUT_FILE);
  } catch {
    cache.checkedAt = nowMs;
    return null;
  }
  cache.checkedAt = nowMs;
  if (cache.at === st.mtimeMs) return cache.data;
  try {
    const data = JSON.parse(fs.readFileSync(TALENT_LAYOUT_FILE, "utf8"));
    data.layoutAt = st.mtimeMs;
    cache = { at: st.mtimeMs, data, checkedAt: nowMs };
    return data;
  } catch {
    return null;
  }
}

/** 某条天赋在布局里的那一份（没摆过返回 null）。
 *  布局文件的结构是 `{branches:[{key,label,desc,rows:[{id,label,desc,icon,row,note}]}]}`，
 *  所以要把 branches 摊平按 id 找 —— 早先写成读 `raw.talents[id]`，
 *  那个字段根本不存在，导致编辑器改的名字/说明从来没进过游戏（2026-11-20 修）。 */
export function layoutTalentOf(id) {
  const raw = talentLayoutRaw();
  if (!raw) return null;
  for (const b of raw.branches || []) {
    for (const r of b.rows || []) {
      if (r && r.id === id) return r;
    }
  }
  return null;
}

/** 布局里某一系的所有格子（按 row 排好序）；没有布局返回空数组。 */
export function layoutRowsOf(branchKey) {
  const raw = talentLayoutRaw();
  if (!raw) return [];
  const b = (raw.branches || []).filter((x) => x.key === branchKey)[0];
  if (!b) return [];
  return (b.rows || []).slice().sort((x, y) => (Number(x.row) || 0) - (Number(y.row) || 0));
}
