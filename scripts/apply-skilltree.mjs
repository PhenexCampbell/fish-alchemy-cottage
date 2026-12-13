/**
 * 把技能树草稿写成生效布局（2026-11-19 用户 m01884）。
 *
 * 编辑器只存草稿（state/skilltree-drafts.json），真生效必须跑这个脚本 ——
 * 用户 m00305「我保存后，你要校验再应用，不直接保存」。
 *
 * 用法：
 *   node scripts/apply-skilltree.mjs            # 只校验 + 打印将要改什么（默认不动文件）
 *   node scripts/apply-skilltree.mjs --write    # 真写 state/skilltree-layout.json
 *
 * 铁律（用户 m00340）：只写 touched 里列出的字段，没动过的字段一律保持原样，
 * 免得「改了一个位置，顺便把 200 条前置全重排一遍」。
 */
import fs from "node:fs";
import path from "node:path";
import {
  DRAFT_FILE,
  LAYOUT_FILE,
  LAYOUT_SCHEMA,
  layoutOf,
  validateLayout,
  withReqText,
} from "../src/core/skilltree-data.mjs";

const WRITE = process.argv.includes("--write");

function fail(msg) {
  console.error("✗ " + msg);
  process.exit(1);
}

function uniq(arr) {
  const out = [];
  for (const x of arr) if (x && out.indexOf(x) < 0) out.push(x);
  return out;
}

/**
 * 逐字段比对草稿节点和生效布局节点，返回真正不一样的字段名。
 *
 * 为什么要这一步：编辑器的 touched 是"相对上次保存草稿"的，保存成功后它就清零了
 * （见 skilltree-editor.js save() 里 `S.touched = {}`）。于是发生过这种情况：
 * 用户第一次摆位置→存草稿（touched 清空）→第二次只改 22 条→存草稿→apply，
 * 第一次那 20 条摆位因为"没标记"被整批忽略，合并后新旧位置撞格。
 * 按字段比对能兜住，同时仍然守住用户 m00340「只写动过的字段」。
 */
function diffFields(next, prev) {
  const out = [];
  const num = (v) => (typeof v === "number" ? v : Number(v) || 0);
  if (num(next.col) !== num(prev.col) || num(next.row) !== num(prev.row)) out.push("pos");
  if ((next.group || "") !== (prev.group || "") || (next.series || "") !== (prev.series || "")) out.push("pos");
  if (JSON.stringify(next.req || null) !== JSON.stringify(prev.req || null)) out.push("req");
  if ((next.icon || "") !== (prev.icon || "")) out.push("icon");
  if (num(next.tier) !== num(prev.tier)) out.push("tier");
  if (num(next.cost) !== num(prev.cost)) out.push("cost");
  if ((next.pool || "") !== (prev.pool || "")) out.push("pool");
  if ((next.note || "") !== (prev.note || "")) out.push("note");
  if (!!next.hidden !== !!prev.hidden) out.push("hidden");
  return out;
}

if (!fs.existsSync(DRAFT_FILE)) fail(`没有草稿：${DRAFT_FILE}\n先在技能树编辑器里点「保存草稿」。`);

let drafts;
try {
  drafts = JSON.parse(fs.readFileSync(DRAFT_FILE, "utf8"));
} catch (e) {
  fail(`草稿不是合法 JSON：${e.message}`);
}

const layout = drafts.layout;
if (!layout || typeof layout !== "object") fail("草稿里没有 layout。");
if (!layout.nodes || typeof layout.nodes !== "object") fail("草稿里没有 nodes。");

const check = validateLayout(layout);
if (check.errors.length) {
  console.error(`✗ 校验没过，${check.errors.length} 条错误：`);
  for (const e of check.errors.slice(0, 40)) console.error("  · " + e);
  if (check.errors.length > 40) console.error(`  … 还有 ${check.errors.length - 40} 条`);
  process.exit(1);
}
if (check.warnings.length) {
  console.warn(`⚠ ${check.warnings.length} 条警告（不影响写入）：`);
  for (const w of check.warnings.slice(0, 20)) console.warn("  · " + w);
  if (check.warnings.length > 20) console.warn(`  … 还有 ${check.warnings.length - 20} 条`);
}

// 只把 touched 里列出的字段合进当前生效布局
const current = layoutOf();
const touched = drafts.touched && typeof drafts.touched === "object" ? drafts.touched : null;
const out = {
  // schema 必须跟着写：只写 version:1 会让 layoutOf() 把这份文件当成老布局，
  // 下次加载走 migrateLayout 把用户摆好的位置全按默认重建（2026-11-20 实测这个坑）。
  schema: LAYOUT_SCHEMA,
  version: LAYOUT_SCHEMA,
  generatedAt: Date.now(),
  // 列定义也一样：先整份拿当前生效的，只覆盖 touched 里点了的那几页
  groups: JSON.parse(JSON.stringify(current.groups || {})),
  nodes: {},
  edges: Array.isArray(layout.edges) ? layout.edges : current.edges,
};

const ids = Object.keys(layout.nodes);
let posChanged = 0;
let reqChanged = 0;
let iconChanged = 0;
let tierChanged = 0;
let hiddenChanged = 0;
// 草稿里没有、要从生效布局里删掉的节点数（2026-11-22：编辑器里把占位换成真节点时会走这条路）
let removedCount = 0;
// 没被编辑器标记、但和生效布局真的不一样、被兜进来的节点数（2026-11-20 加的兜底）
let staleMerged = 0;

if (!touched) {
  // 没有 touched（老草稿 / 手工导出的）：整份覆盖，但要报出来
  console.warn("⚠ 草稿里没有 touched，按「整份覆盖」处理。");
  out.nodes = layout.nodes;
  posChanged = reqChanged = iconChanged = tierChanged = ids.length;
} else {
  // 先把当前生效布局整份拿过来（没动过的节点必须原样保留），
  // 再只把 touched 提到的字段合进去 —— 否则草稿里没标 touched 的 200 多条会整批消失。
  // 深拷贝：后面 withReqText 会就地写 reqText，别把 layoutOf() 的缓存对象改脏。
  out.nodes = JSON.parse(JSON.stringify(current.nodes));
  for (const id of ids) {
    const next = layout.nodes[id];
    const prev = current.nodes[id];
    if (!prev) {
      // 新加的节点：整条写进去
      out.nodes[id] = next;
      posChanged++;
      continue;
    }
    // 2026-11-20 踩到的真问题：编辑器「保存草稿」成功后会把 touched 清零（那是它自己的
    // 「相对上次保存改了什么」），于是**上一次保存过、但从没 apply 过的改动会失去标记**。
    // 用户这次就是：先加列摆位置存了一次草稿，之后只改动 22 条，apply 时那 20 条早期
    // 摆位全被当成"没动过"，结果合并后新旧位置撞格（炽焰切割 和 电光一闪 挤在同一格）。
    // ⇒ 除了 touched，再按字段跟生效布局真比一遍，差异字段也算待写入。
    // 这不违反用户 m00340「别顺手把 200 条前置全重排」：比对是按字段的，相等的字段不写。
    const fields = uniq((touched[id] || []).concat(diffFields(next, prev)));
    if (!fields.length) continue;
    if (!(touched[id] || []).length) staleMerged++;
    const merged = { ...prev };
    for (const f of fields) {
      if (f === "pos") {
        merged.col = next.col;
        merged.row = next.row;
        // 换树（用户 m04908「移到其他树」）：group / series 跟位置一起搬，
        // 否则技能会留在原来的分类里，下一页加载又"回去了"。
        if (next.group) merged.group = next.group;
        if (next.series) merged.series = next.series;
        posChanged++;
      } else if (f === "req") {
        merged.req = next.req;
        reqChanged++;
      } else if (f === "icon") {
        merged.icon = next.icon;
        iconChanged++;
      } else if (f === "tier") {
        merged.tier = next.tier;
        tierChanged++;
      } else if (f === "cost") {
        merged.cost = next.cost;
      } else if (f === "pool") {
        merged.pool = next.pool;
      } else if (f === "note") {
        merged.note = next.note;
      } else if (f === "hidden") {
        // 用户在编辑器里点「移出树」：只打标记，源码里的定义一个字不动
        // （用户 m03332「省料3%我们就没这个设定」—— 不想要的整条从树上拿掉）
        merged.hidden = !!next.hidden;
        if (merged.hidden) hiddenChanged++;
      }
    }
    out.nodes[id] = merged;
  }
  // 草稿里删掉的节点：真的从结果里删掉。
  // ⚠️ 2026-11-22 修：这里原来只 console.warn 不动 out.nodes，于是「在编辑器里把
  // 占位节点换成真节点」这种操作会**新旧两条同时存在**（旧 new_xxx 留在原位、
  // 新 sb_xxx 也写到同一格）——validate 报「冶炼精通 和 冶炼精通 挤在同一格」，
  // 而报错的两条里有一条永远看不见（treeSnapshot 只吐源码里存在的 id）。
  // 加一道保险：一次删掉超过现有节点数一半时拒绝执行（那说明草稿是过期/残缺的
  // 旧快照，整批删会把用户排好的树全清掉）。
  const removed = Object.keys(current.nodes).filter((id) => !layout.nodes[id]);
  if (removed.length) {
    if (removed.length > Object.keys(current.nodes).length / 2) {
      fail(
        `草稿里缺了 ${removed.length} / ${Object.keys(current.nodes).length} 条节点，` +
          `像是过期或残缺的旧快照，拒绝按「删除」处理。\n` +
          `  · 先在编辑器里重新保存一次草稿，或检查 state/skilltree-drafts.json 是不是旧的。`
      );
    }
    console.warn(`⚠ 有 ${removed.length} 条从草稿里删掉了：${removed.join(", ")}`);
    for (const id of removed) delete out.nodes[id];
    removedCount = removed.length;
  }
}

// 新增 / 删除分类（2026-11-20 用户 m04908）：编辑器用两个专用 touched id 记 ——
//   "groups+" = 新加的分类 key 列表，"groups-" = 删掉的分类 key 列表。
// layoutOf() 会用 base.groups 补齐，所以删掉的分类必须写进 groupsOff，否则下次加载又回来。
// 顺序要紧：新分类必须**先**落进 out.groups，后面那段「整页列定义」才认得它
// （实测：先跑 cols 那段会报「列定义里有个不存在的分类」并把新页的列名丢掉）。
let groupsAdded = 0;
let groupsRemoved = 0;
const addKeys = Array.isArray(touched?.["groups+"]) ? touched["groups+"] : [];
for (const g of addKeys) {
  const gd = layout.groups?.[g];
  if (!gd) continue;
  out.groups[g] = JSON.parse(JSON.stringify(gd));
  groupsAdded++;
}
const delKeys = Array.isArray(touched?.["groups-"]) ? touched["groups-"] : [];
const groupsOff = Array.isArray(current.groupsOff) ? current.groupsOff.slice() : [];
for (const g of delKeys) {
  if (out.groups[g]) {
    delete out.groups[g];
    groupsRemoved++;
  }
  if (!groupsOff.includes(g)) groupsOff.push(g);
}
if (groupsOff.length) out.groupsOff = groupsOff;

// 整页的列定义（用户 m04215「我要可以自由移动列」）：
// 编辑器用 "group:<key>" 这个专用 touched id 记「这一页的列名/列序动过了」，
// 只覆盖 groups[g].cols，别的页一个字不动。
let colsChanged = 0;
for (const key of Object.keys(touched || {})) {
  if (!key.startsWith("group:")) continue;
  const g = key.slice(6);
  const nextCols = layout.groups?.[g]?.cols;
  if (!Array.isArray(nextCols)) continue;
  if (!out.groups[g]) {
    console.warn(`⚠ 列定义里有个不存在的分类「${g}」，跳过。`);
    continue;
  }
  const before = JSON.stringify(out.groups[g].cols || []);
  if (before === JSON.stringify(nextCols)) continue;
  out.groups[g].cols = nextCols.slice();
  colsChanged++;
}

// 同一类兜底（节点那份是 diffFields，这里针对列定义）：
// 编辑器保存草稿会清 touched，于是「加过列/挪过列但还没 apply」的页会失去 group: 标记。
// 2026-11-20 实测：战斗页已经被加到 5 列、技能也摆在列 4，但 touched 里没有 group:combat，
// 于是只写 1 列 → 合并后 31 条「列 4 超出了「战斗」的 1 列」。
// 列定义按内容和生效布局比一遍，真不一样才算改过，仍然守住 m00340「只写动过的」。
let labelsChanged = 0;
for (const [g, gd] of Object.entries(layout.groups || {})) {
  if (!out.groups[g]) continue; // 新分类前面已经整份写过了
  // 分类改名（用户 m02702「把炼金改成精通」「生命改成能量」）：
  // 编辑器只把 label 存在草稿的 groups 里，没有专门的 touched 通道，
  // 所以这里跟列定义一样按内容比一遍 —— 真不一样才写，仍然守住「只写动过的」。
  const nextLabel = gd?.label;
  if (nextLabel && out.groups[g].label !== nextLabel) {
    out.groups[g].label = nextLabel;
    labelsChanged++;
  }
  const nextCols = gd?.cols;
  if (!Array.isArray(nextCols)) continue;
  const before = JSON.stringify(out.groups[g].cols || []);
  if (before === JSON.stringify(nextCols)) continue;
  out.groups[g].cols = nextCols.slice();
  colsChanged++;
}
if (labelsChanged) console.log(`分类名改了 ${labelsChanged} 个`);

console.log(`节点 ${ids.length} 条（位置 ${posChanged} / 前置 ${reqChanged} / 图标 ${iconChanged} / 阶位 ${tierChanged} / 拿掉 ${hiddenChanged}）`);
if (removedCount) console.log(`删除节点 ${removedCount} 条（草稿里没有的）`);
if (staleMerged) console.log(`其中 ${staleMerged} 条是"没标记但真不一样"，按字段比对兜进来的（编辑器保存草稿会清 touched）。`);
if (colsChanged) console.log(`列定义改了 ${colsChanged} 页`);
if (groupsAdded || groupsRemoved) console.log(`分类：新增 ${groupsAdded} 个 / 删除 ${groupsRemoved} 个`);
console.log(`箭头 ${out.edges.length} 条`);
console.log(`目标文件：${LAYOUT_FILE}`);

if (!WRITE) {
  console.log("\n（这是预览，没有写文件。确认无误后加 --write。）");
  process.exit(0);
}

// 已退役分类（groupsOff 点名）里的节点必须重新打 hidden ——
// layoutOf() 加载时确实会给它们打 hidden，但草稿里那些节点是 hidden:false，
// 上面按 diffFields 合并会把 false 写回来，于是合并后的二次校验报一大堆
// 「分类「g_diy」不存在」（2026-11-24 实测 172 条，--write 直接放弃写入）。
// 这里按 layoutOf() 同一套规则再盖一遍，语义与读取侧完全一致。
const offForNodes = Array.isArray(out.groupsOff) ? out.groupsOff : [];
if (offForNodes.length) {
  for (const id of Object.keys(out.nodes)) {
    const n = out.nodes[id];
    if (n && offForNodes.includes(n.group)) out.nodes[id] = { ...n, hidden: true };
  }
}

// 明细说明是按前置现算的，合并之后必须重算一遍 ——
// 草稿里那份 reqText 是改之前算的，直接沿用会写出「条件改了、说明还是老的」。
withReqText(out);

const after = validateLayout({ ...out, groups: out.groups });
if (after.errors.length) fail(`合并后又出现 ${after.errors.length} 条错误，已放弃写入：\n  · ${after.errors.slice(0, 5).join("\n  · ")}`);

fs.mkdirSync(path.dirname(LAYOUT_FILE), { recursive: true });
fs.writeFileSync(LAYOUT_FILE, JSON.stringify(out, null, 1), "utf8");
console.log(`\n✓ 已写入 ${LAYOUT_FILE}`);
console.log("（游戏里 Ctrl+F5 强刷就能看到新树。）");
