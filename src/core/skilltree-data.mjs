/**
 * 技能树「位置 / 阶位 / 前置条件」的数据面（2026-11-19 用户 m01884）。
 *
 * 用户原话：
 *   「技能树我要你能显示这样的UI效果，给我做一个技能树编辑器，我要可以指定技能图标位置，
 *     等级，前置条件。
 *     前置条件一个是箭头指定的，上一级学会才能学；还有一个就是指定学会某个技能才能学习
 *     （一般是元素战技，比如学会火球才能学习）（可能是多个技能）；还有就是某一个属性
 *     点了多少点，比如烈焰，或者整个元素系。
 *     这几种情况会同时出现（条件写到明细说明就行了，技能树上只显示 图标+名字）」
 *
 * 所以这里把「布局」从代码里拆出来：一条技能在树上的 (列, 行)、用什么图标、
 * 要满足哪几类前置，全部是一个 JSON。老代码里位置是「按 tier 排」硬算的
 * （workshop.ts 的 byTier 分组），前置只有一条「同系上一阶」的规则
 * （progress.mjs canLearnSkill 里的 invested >= 5 / prevTier 那两段）。
 *
 * 三份数据：
 *   defaults  —— 从 SKILL_TREE 现算出来的默认布局（编辑器第一次打开看到的就是它，
 *                和现在游戏里排的完全一致，不会因为编辑器自带抄本而漂）。
 *   layout    —— 校验过后真正生效的那份，存 state/skilltree-layout.json，
 *                由 scripts/apply-skilltree.mjs 从草稿写出来（编辑器自己一行不碰）。
 *   drafts    —— 编辑器里改到一半的草稿，存 state/skilltree-drafts.json。
 *
 * 铁律跟另外几个编辑器一样：编辑器只存草稿，写回要过校验 + 人工点头（用户 m00305）。
 */
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../config.mjs";
import {
  SKILL_TREE,
  TREE_GROUPS,
  GROUP_LABEL,
  ALCHEMY_TREE,
  seriesAliasesOf,
} from "./progress.mjs";
import { MAX_TIER, TIER_KEY, TIER_LABEL, tierMinLevel } from "./levels.mjs";
// 布局的真值/草稿路径只有一份，定义在 skilltree-runtime.mjs（那边不 import progress，
// 所以 progress 也能反过来读它，不会打环）。
import { LAYOUT_FILE, DRAFT_FILE, layoutRaw } from "./skilltree-runtime.mjs";

export { LAYOUT_FILE, DRAFT_FILE };

/**
 * 一条技能的默认前置。
 *
 * 老规则（progress.mjs canLearnSkill）里的「等级」搬过来当默认值；
 * 「同系上一阶」「同系点满 5 点跳过」两条**不再默认挂**（用户 m04611 / m05300）。
 * 「指定技能」「属性点数」两条老规则里没有，默认留空。
 */
function defaultReqOf(node) {
  return {
    // 上一级（同列上一行的节点）要学会几条。0 = 不要求。
    // 用户 m04611「上一级学会不要默认」+ m04638「这个默认全是 0」
    // ⇒ 默认一条都不挂，线由他自己拖。
    prev: 0,
    // 显式指定的箭头来源：编辑器里拖箭头拖到谁身上就记谁的 id。
    // 用户 m04611「有时候上一级在左边或者右边或者在上面几行」
    // ⇒ 不能再写死「同列上一行」，得让他自己指。
    prevFrom: [],
    // 另外点名要求学会的技能 id（可多个，全都要）。
    skills: [],
    // 属性点数门槛：[{ kind:"series"|"group", name:"烈焰", n:5 }]
    attrs: [],
    // 最低等级。0 = 用 tier 的默认值（tierMinLevel）。
    level: 0,
  };
}

/**
 * 从 SKILL_TREE 现算一份默认布局。
 *
 * 分列：一个「系」一列（元素页是 奥术/烈焰/冰霜…，炼金页是 采集/炼金/料理…）。
 * 分行：同列的技能按 tier 从小到大往下排；同一 tier 有多个时依次往下错开一行，
 *      这样默认就**不会重叠**（老 UI 是同 tier 并排一行，挤的时候一格名字要压成两行）。
 * 连边：req.prev > 0 的，从同列上一行的节点连一条箭头过来。
 */
// 炼金页的列：技能按 attr 并成 采集/炼金/生活/战斗 四列（和游戏里 ATTR_COLUMN 同一套），
// 配方节点按品类落 药剂/卷轴/装备 三列。用户 m03332「你还是先把编辑器做出来我再排」
// ⇒ 炼金页那 127 个配方节点也必须进编辑器，否则这一页他根本没得排。
const ALCHEMY_COLS = ["采集", "炼金", "生活", "战斗", "药剂", "卷轴", "装备"];
const ATTR_COLUMN = {
  采集: "采集",
  炼金: "炼金",
  料理: "生活",
  文艺: "生活",
  实用: "生活",
  鉴定: "生活",
  制作: "生活",
  战斗: "战斗",
};
const CAT_COLUMN = { potion: "药剂", scroll: "卷轴", gear: "装备" };

export function skillTreeDefaults() {
  const nodes = {};
  const groups = {};
  const edges = [];

  for (const g of TREE_GROUPS) {
    const list = Object.values(SKILL_TREE).filter((n) => n.group === g);
    // 炼金页的配方节点（一条配方一个点）：和 treeSnapshot 里那批是同一份数据。
    const recipeNodes =
      g === "alchemy"
        ? Object.values(ALCHEMY_TREE).map((r) => ({
            id: r.key,
            label: r.label,
            kind: "recipe",
            cat: r.cat,
            tier: r.tier,
            cost: r.cost || 1,
            icon: r.cat === "potion" ? "potion" : r.cat === "scroll" ? "scroll" : "gear",
            iconImg: `/assets/good-${r.recipeId}.webp`,
            recipeId: r.recipeId,
          }))
        : [];
    if (!list.length && !recipeNodes.length) continue;

    let ordered;
    if (g === "alchemy") ordered = ALCHEMY_COLS.slice();
    else
      ordered = [...new Set(list.map((n) => n.series))].sort((a, b) =>
        String(a).localeCompare(String(b), "zh"),
      );

    const colNameOf = (n) =>
      n.kind === "recipe"
        ? CAT_COLUMN[n.cat] || "装备"
        : g === "alchemy"
          ? ATTR_COLUMN[n.attr] || "生活"
          : n.series;

    groups[g] = { label: GROUP_LABEL[g] || g, cols: ordered };

    for (const colName of ordered) {
      const col = ordered.indexOf(colName);
      const inCol = [...list, ...recipeNodes]
        .filter((n) => colNameOf(n) === colName)
        .sort((a, b) => a.tier - b.tier || String(a.id).localeCompare(String(b.id)));
      let cursor = 0;
      for (const n of inCol) {
        // 行号**顺序排、不留空行**：原来按 tier 强行占位（row = tier-1）会在
        // 「系里只有三阶和五阶」时留下两条空行，箭头从空格子拉出来就是断的
        // （校验器会报「上面那格是空的」）。阶位单独存在 node.tier 上，
        // 前端在该行首次出现新阶位时画一条阶位分隔线，视觉上仍然是「一层一层」。
        const row = cursor;
        // 配方节点默认没有任何前置（老 canUnlockNode 只卡点池和等级），
        // 别因为「二阶」就凭空给它加一条「上一级学会」，那是改玩法不是排版。
        const req =
          n.kind === "recipe"
            ? {
                prev: 0,
                skills: [],
                attrs: [],
                level: 0,
                hidden: false,
              }
            : defaultReqOf(n);
        nodes[n.id] = {
          id: n.id,
          label: n.label,
          kind: n.kind || "skill",
          group: g,
          series: colName,
          tier: n.tier,
          col,
          row,
          icon: n.icon || "physical",
          iconImg: n.iconImg || "",
          cost: n.cost || 1,
          pool: n.pool || (g === "alchemy" ? "alchemy" : "battle"),
          req,
          note: "",
        };
        cursor = row + 1;
      }
      // 「上一级学会」这条老规则只有在**真有一条更低阶的技能**时才成立：
      // ①战技那种一阶两条的，第二条上面是同阶的，谈不上「上一级」；
      // ②某个系最低就是三阶（比如「冰霜」只有 C 以上），它顶上根本没格子。
      // 默认 prev 已经是 0（用户 m04611「上一级学会不要默认」），这里只兜住
      // 手工把 req.prev 设回 1 的老布局，别让箭头从空格子拉出来。
      for (const n of inCol) {
        if (!nodes[n.id].req.prev) continue;
        const lower = inCol.some((x) => x.tier < n.tier);
        if (!lower) nodes[n.id].req.prev = 0;
      }
    }
  }

  // 箭头：req.prev > 0 的连到同列上一行；req.prevFrom 有值就以它为准（用户 m04611 拖出来的）
  for (const n of Object.values(nodes)) {
    const from = Array.isArray(n.req.prevFrom) ? n.req.prevFrom.filter(Boolean) : [];
    if (from.length) {
      for (const src of from) if (nodes[src]) edges.push({ from: src, to: n.id, kind: "prev" });
      continue;
    }
    if (!n.req.prev) continue;
    const up = Object.values(nodes).find(
      (x) => x.col === n.col && x.group === n.group && x.row === n.row - 1,
    );
    if (up) edges.push({ from: up.id, to: n.id, kind: "prev" });
  }

  return withReqText({
    version: 1,
    schema: LAYOUT_SCHEMA,
    generatedAt: Date.now(),
    groups,
    nodes,
    edges,
    enums: {
      maxTier: MAX_TIER,
      tierKey: TIER_KEY,
      tierLabel: TIER_LABEL,
      tierMinLevel: Object.fromEntries(
        Array.from({ length: MAX_TIER }, (_, i) => [i + 1, tierMinLevel(i + 1)]),
      ),
      groups: TREE_GROUPS.map((g) => ({ key: g, label: GROUP_LABEL[g] || g })),
      // 每一页有哪几列（编辑器右栏的「列」下拉、拖拽的边界都靠它）
      cols: Object.fromEntries(
        TREE_GROUPS.filter((g) => groups[g]).map((g) => [g, groups[g].cols]),
      ),
      pools: [
        { key: "battle", label: "战斗点" },
        { key: "alchemy", label: "炼金点" },
      ],
      // 属性门槛可以按「系」（烈焰 / 奥术…）或按「整个分类」（element / combat…）
      attrKinds: [
        { key: "series", label: "系（比如 烈焰）" },
        { key: "group", label: "分类（比如 元素）" },
      ],
      // 能用的图标（public/assets/el-*.webp）—— 编辑器里换图标就从这个表选
      icons: iconNames(),
    },
  });
}

/** public/assets 下所有 el-*.webp 的名字（去掉 el- 前缀和扩展名）。 */
function iconNames() {
  try {
    return fs
      .readdirSync(path.join(ROOT, "public", "assets"))
      .filter((f) => /^el-[a-z0-9-]+\.webp$/i.test(f))
      .map((f) => f.slice(3, -5))
      .sort();
  } catch {
    return ["physical"];
  }
}

/** 给每条节点补一句「前置是什么」的明细说明（树上只显示图标+名字，条件写在这儿）。 */
export function withReqText(layout) {
  const nodes = layout?.nodes || {};
  for (const n of Object.values(nodes)) n.reqText = describeReq(n, nodes);
  return layout;
}

/** 布局结构版本：炼金页纳入配方节点后从 1 → 2（见 migrateLayout）。 */
export const LAYOUT_SCHEMA = 2;

let cache = { at: 0, data: null };

/**
 * 老布局迁移（用户 m03332：炼金页 127 个配方节点也要进编辑器）。
 *
 * schema 1 的布局里只有 245 条技能、没有配方节点，炼金页是 8 列（料理/文艺/实用/鉴定/制作）。
 * schema 2 改成 7 列（采集/炼金/生活/战斗/药剂/卷轴/装备）+ 127 个配方节点。
 * 两套列含义完全不同，老位置（col/row）挪过来会整片撞格 —— 所以：
 *   位置（col/row）与 groups.cols 一律用新默认重建；
 *   用户自己调过的东西（req / icon / tier / cost / pool / note / hidden）按 id 原样保留。
 * 配方节点在老文件里不存在，自然就是新默认的位置。
 */
function migrateLayout(raw, base) {
  const version = Number(raw?.schema || raw?.version || 1);
  if (version >= LAYOUT_SCHEMA) return null; // 不用迁
  const outNodes = JSON.parse(JSON.stringify(base.nodes));
  const keep = ["req", "icon", "tier", "cost", "pool", "note", "hidden"];
  let kept = 0;
  for (const [id, old] of Object.entries(raw?.nodes || {})) {
    const cur = outNodes[id];
    if (!cur) continue; // 老文件里已经不在树的节点（比如被删掉的配方）
    let touched = false;
    for (const f of keep) {
      if (old[f] === undefined) continue;
      if (JSON.stringify(old[f]) === JSON.stringify(cur[f])) continue;
      cur[f] = old[f];
      touched = true;
    }
    if (touched) kept++;
  }
  return {
    version: LAYOUT_SCHEMA,
    // cols 一律用新版默认：迁移只在 schema 变化时跑一次，而 schema 1→2 恰好改了列语义
    // （炼金页 8 列 → 7 列），沿用旧列会让配方节点错位。
    // 用户在编辑器里增删/改过的列（m04215）写在 schema 2 的文件里，永远不会再走这条迁移。
    groups: Object.fromEntries(
      Object.entries(base.groups).map(([g, gd]) => [
        g,
        { ...(raw?.groups?.[g] || {}), cols: gd.cols, label: gd.label },
      ]),
    ),
    nodes: outNodes,
    edges: base.edges,
    migratedFrom: version,
    keptNodes: kept,
  };
}

/**
 * 取生效中的布局：state/skilltree-layout.json 有就读它，没有就现算一份默认的。
 * 读文件那一层在 skilltree-runtime.mjs（按 mtime 缓存），这里只做「补齐 + 补明细」。
 */
export function layoutOf() {
  const raw = layoutRaw();
  if (!raw) {
    if (!cache.data) cache = { at: 0, data: skillTreeDefaults() };
    return cache.data;
  }
  const at = raw.layoutAt || 1;
  if (cache.data && cache.at === at) return cache.data;
  const base = skillTreeDefaults();
  // 老版本布局：结构变了，先迁移再用（见 migrateLayout）
  const migrated = migrateLayout(raw, base);
  if (migrated) {
    cache = { at, data: withReqText(migrated) };
    return cache.data;
  }
  // 缺字段的老布局：用默认值补齐，别让前端读到 undefined
  const out = {
    ...base,
    ...raw,
    groups: { ...base.groups, ...(raw.groups || {}) },
    nodes: { ...base.nodes, ...(raw.nodes || {}) },
    edges: Array.isArray(raw.edges) ? raw.edges : base.edges,
  };
  // 编辑器里删掉的分类（用户 m04908 要能删分类）：base.groups 里还会带着它，
  // 所以这里按 groupsOff 名单摘掉，再把落在那个分类里的节点挪进仓库（hidden）。
  const off = Array.isArray(raw.groupsOff) ? raw.groupsOff.filter((g) => typeof g === "string") : [];
  if (off.length) {
    for (const g of off) delete out.groups[g];
    for (const id of Object.keys(out.nodes)) {
      const n = out.nodes[id];
      if (n && off.includes(n.group)) {
        out.nodes[id] = { ...n, hidden: true };
      }
    }
  }
  cache = { at, data: withReqText(out) };
  return cache.data;
}

/** 校验器（编辑器里点「校验」和 scripts/apply-skilltree.mjs 共用这一份）。 */
export function validateLayout(layout) {
  const errs = [];
  const warns = [];
  const nodes = layout?.nodes || {};
  const groups = layout?.groups || {};
  const ids = Object.keys(nodes);
  if (!ids.length) errs.push("一条技能都没有。");

  // ① 位置重叠（hidden 的节点不占画面，别让它还去撞别人）
  const seen = new Map();
  for (const n of Object.values(nodes)) {
    if (n.hidden) continue;
    if (!groups[n.group]) {
      errs.push(`${n.label || n.id}：分类「${n.group}」不存在。`);
      continue;
    }
    if (!Number.isInteger(n.row) || n.row < 0)
      errs.push(`${n.label || n.id}：位置不合法（列 ${n.col} / 行 ${n.row}）。`);
    // 2026-11-20 用户 m04611「我要加一个半列的效果这样可以交替排版」：
    // 列号允许 0.5 的半格步长，所以不能再要求整数，也不能拿它直接当列下标比。
    if (!Number.isFinite(n.col) || Math.abs(n.col * 2 - Math.round(n.col * 2)) > 1e-6)
      errs.push(`${n.label || n.id}：列必须是整格或半格（现在是 ${n.col}）。`);
    if (n.col >= groups[n.group].cols.length)
      errs.push(
        `${n.label || n.id}：列 ${n.col} 超出了「${groups[n.group].label}」的 ${groups[n.group].cols.length} 列。`,
      );
    const k = `${n.group}:${n.col}:${n.row}`;
    if (seen.has(k)) errs.push(`${n.label || n.id} 和 ${seen.get(k)} 挤在同一格（列 ${n.col} 行 ${n.row}）。`);
    else seen.set(k, n.label || n.id);
  }

  // ② 前置：点名的技能得存在、不能点自己、不能成环
  // 2026-12-30 审计：prevFrom 以前只在 req.prev>0 时校验 —— 而编辑器拖的箭头就是
  // prevFrom（req.prev 常常是 0），漏过去的悬空 prevFrom 会在 canLearnSkill 里
  // 变成「要先学会『xxx』」的死锁。两个方向都要查：
  //   · 目标不在 nodes 里（被删/手写错）→ 错；
  //   · 目标是编辑器自建的 custom 占位节点（SKILL_TREE 里没有真技能，学不了）→ 错。
  const byId = nodes;
  for (const n of Object.values(nodes)) {
    for (const s of n.req?.skills || []) {
      if (!byId[s]) errs.push(`${n.label || n.id}：点名要求的技能「${s}」不在树里。`);
      if (s === n.id) errs.push(`${n.label || n.id}：前置点了自己。`);
    }
    const fromAll = Array.isArray(n.req?.prevFrom) ? n.req.prevFrom.filter(Boolean) : [];
    for (const s of fromAll) {
      if (!byId[s]) errs.push(`${n.label || n.id}：箭头来源「${s}」不在树里。`);
      else if (s === n.id) errs.push(`${n.label || n.id}：箭头指回了自己。`);
      else if (byId[s].custom) errs.push(`${n.label || n.id}：箭头来源「${byId[s].label || s}」是编辑器自建节点（没有真技能），学会不了。`);
    }
    if (n.req?.prev > 0) {
      const from = fromAll;
      if (!from.length) {
        const up = Object.values(nodes).find(
          (x) => x.col === n.col && x.group === n.group && x.row === n.row - 1,
        );
        if (!up) warns.push(`${n.label || n.id}：说要「上一级学会」，但它上面那格是空的（箭头会断）。`);
      }
    }
  }
  // 环检测（prev 箭头 + 点名要求一起看）
  const adj = new Map(ids.map((id) => [id, []]));
  for (const n of Object.values(nodes)) {
    const from = Array.isArray(n.req?.prevFrom) ? n.req.prevFrom.filter(Boolean) : [];
    if (from.length) {
      for (const s of from) if (byId[s]) adj.get(n.id).push(s);
    } else if (n.req?.prev > 0) {
      const up = Object.values(nodes).find(
        (x) => x.col === n.col && x.group === n.group && x.row === n.row - 1,
      );
      if (up) adj.get(n.id).push(up.id);
    }
    for (const s of n.req?.skills || []) if (byId[s]) adj.get(n.id).push(s);
  }
  const state = new Map();
  const dfs = (id, trail) => {
    if (state.get(id) === "done") return false;
    if (state.get(id) === "doing") {
      errs.push(`前置绕成环了：${[...trail, id].map((x) => byId[x]?.label || x).join(" → ")}`);
      return true;
    }
    state.set(id, "doing");
    for (const nx of adj.get(id) || []) if (dfs(nx, [...trail, id])) return true;
    state.set(id, "done");
    return false;
  };
  for (const id of ids) if (!state.has(id)) dfs(id, []);

  // ③ 属性门槛：名字得是这个分类下真有的系
  for (const n of Object.values(nodes)) {
    for (const a of n.req?.attrs || []) {
      if (a.kind === "series") {
        const cols = groups[n.group]?.cols || [];
        if (!cols.includes(a.name))
          warns.push(`${n.label || n.id}：要求「${a.name}」系点数，但「${groups[n.group]?.label}」下没有这个系。`);
      } else if (a.kind === "group") {
        if (!groups[a.name]) errs.push(`${n.label || n.id}：要求的分类「${a.name}」不存在。`);
      }
      if (!(a.n > 0)) errs.push(`${n.label || n.id}：属性门槛要写大于 0 的点数。`);
    }
  }

  // ④ 图标存不存在（技能拼 /assets/el-<icon>.webp，配方节点拼自己的成品图）
  for (const n of Object.values(nodes)) {
    if (n.kind === "recipe") {
      const img = n.iconImg || "";
      if (!img) continue;
      const rel = img.replace(/^\/+/, "");
      if (!fs.existsSync(path.join(ROOT, "public", rel)))
        warns.push(`${n.label || n.id}：成品图 ${img} 没有这张图，会显示成空白。`);
      continue;
    }
    const p = path.join(ROOT, "public", "assets", `el-${n.icon}.webp`);
    if (!fs.existsSync(p)) warns.push(`${n.label || n.id}：图标 el-${n.icon}.webp 没有这张图，会显示成空白。`);
  }

  return { ok: errs.length === 0, errors: errs, warnings: warns };
}

/** 把一条节点的前置翻成一句人话（树上看不到条件，全靠这句）。 */
export function describeReq(node, nodes) {
  const r = node.req || {};
  const byId = nodes || {};
  const parts = [];
  const lv = r.level > 0 ? r.level : tierMinLevel(node.tier || 1);
  // 2026-11-25 用户 m15254：「前置 Lv. 20 / 学会「圣光术」 这边也改下」
  // ⇒ 等级写成 `Lv. N`（原来是「等级 N 级」），前置技能写成 `学会「X」`
  //   （原来是「接在「X」后面」）。两段之间用 ` · ` 连，前端会拆成两行。
  if (lv > 1) parts.push(`Lv. ${lv}`);
  const from = Array.isArray(r.prevFrom) ? r.prevFrom.filter(Boolean) : [];
  if (from.length) {
    // 用户 m04611：箭头可以拖到任意格子（左边/右边/上面几行都行）
    const names = from.map((s) => `「${byId[s]?.label || s}」`);
    parts.push(`学会${names.join(" 或 ")}`);
  } else if (r.prev > 0) {
    // 2026-11-20 用户 m05300「本系多少点跳过不需要这设置」⇒ 这句不再带豁免文案
    parts.push(`本系先学 ${r.prev} 条`);
  }
  for (const s of r.skills || [])
    parts.push(`学会「${byId[s]?.label || s}」`);
  for (const a of r.attrs || []) {
    const nm =
      a.kind === "group"
        ? (GROUP_LABEL[a.name] || a.name) + "（整类）"
        : a.name;
    parts.push(`${nm}点了 ${a.n} 点`);
  }
  // 2026-11-20 用户 m07185：「备注只是说明，不要放到技能描述中」。
  // 备注（node.note）只在编辑器里作者自己看，绝不能混进这句——
  // 游戏里「前置」那一行曾经变成「等级 20 级 · 本轮物理伤害+10%防御-10%」，读起来像条件。
  // 编辑器侧另有自己的 descReqOf()，那边保留备注，不受这里影响。
  // 2026-11-25 用户 m16179 给了新模板：「前置：炼金 Lv.20 / 学会「XXXX」/（没有前置就显示无）」
  // ⇒ 没前置时只写一个「无」，不再写「没有前置」四个字。
  return parts.length ? parts.join(" · ") : "无";
}

/** 一条技能可以被哪些系认领（用于「属性点」下拉） */
export function seriesOfGroup(group) {
  return [...new Set(Object.values(SKILL_TREE).filter((n) => n.group === group).map((n) => n.series))].sort(
    (a, b) => String(a).localeCompare(String(b), "zh"),
  );
}

export { seriesAliasesOf };
