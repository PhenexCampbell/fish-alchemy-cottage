/**
 * 技能树「生效布局」的读取层（2026-11-19 用户 m01884）。
 *
 * 单独拆一个文件，是为了不打环：
 *   progress.mjs  ←（读布局）  skilltree-runtime.mjs
 *   progress.mjs  →（这个）    skilltree-data.mjs（只做默认值 / 校验 / 生成）
 * skilltree-data.mjs 要 SKILL_TREE 才能算默认布局，所以它 import progress；
 * 而 progress 又要知道「玩家现在这套树长什么样」，只能从布局文件读。
 * 把「读文件」抽到这里，两边都能用，谁也不用 import 谁。
 *
 * 布局文件不存在时一切回落成「没有布局」——老逻辑照常跑。
 */
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../config.mjs";

/** 校验过、真在跑的那份布局。 */
export const LAYOUT_FILE = path.join(ROOT, "state", "skilltree-layout.json");
/** 编辑器存草稿的地方。 */
export const DRAFT_FILE = path.join(ROOT, "state", "skilltree-drafts.json");

let cache = { at: -1, data: null, checkedAt: 0 };
const STAT_TTL_MS = 2000;

/**
 * 读生效布局（按 mtime 缓存 —— snapshot 每个 tick 都可能调）。
 * 返回 null 表示「没有自定义布局」，调用方按老规则走。
 */
export function layoutRaw() {
  // 2027-01-02 性能修复：一次 publicWorkshop 会调 layoutRaw/layoutNodeOf 上万次，
  // 原来每次都同步 fs.statSync，实测一轮快照光 stat 就吃 145ms CPU 并阻塞文件读取。
  // 改为 2 秒内沿用上次缓存结果，2 秒后再 statSync 一次看 mtime 有没有变（编辑器保存最多晚 2 秒生效）。
  const nowMs = Date.now();
  if (cache.data && nowMs - cache.checkedAt < STAT_TTL_MS) return cache.data;
  let stat = null;
  try {
    stat = fs.statSync(LAYOUT_FILE);
  } catch {
    cache.checkedAt = nowMs;
    return null;
  }
  cache.checkedAt = nowMs;
  if (cache.data && cache.at === stat.mtimeMs) return cache.data;
  try {
    const data = JSON.parse(fs.readFileSync(LAYOUT_FILE, "utf8"));
    if (!data || typeof data !== "object" || !data.nodes) return null;
    // 用 mtime 当版本号：文件换了内容这边就知道该重算了
    data.layoutAt = stat.mtimeMs;
    cache = { at: stat.mtimeMs, data, checkedAt: nowMs };
    return data;
  } catch {
    return null;
  }
}

/** 某条技能在布局里的节点（没有布局 / 没这条 → null）。 */
export function layoutNodeOf(id) {
  const l = layoutRaw();
  return (l && l.nodes && l.nodes[id]) || null;
}

/**
 * 布局里这个节点配的阶位（1~6）。
 * 2026-12-12 用户 m12537「炼金术的等级和我配置的好像不匹配」：
 * 编辑器画的是布局里手配的 tier，游戏这边却一直用 recipeTier(基础价值) 现算，
 * 45 张卡两边字母不一样（药草汤/火油爆弹 编辑器 C、游戏 B …）。
 * 用户裁决「以编辑器配置为准」⇒ 取布局的 tier，没配或不合法就回落源码算的。
 */
export function layoutTierOf(id) {
  const n = layoutNodeOf(id);
  const t = Number(n && n.tier);
  if (!Number.isFinite(t)) return null;
  const r = Math.round(t);
  return r >= 1 && r <= 6 ? r : null;
}

/** 把布局清空缓存（apply 脚本写完文件后调一下也行，不过 mtime 变化本来就够）。 */
export function resetLayoutCache() {
  cache = { at: -1, data: null };
}
