/**
 * 技能树布局的「纯数据面」：分组常量、按 req 现算前置说明、按 id 查别名。
 *
 * 拆出来的目的：打断 progress.mjs ↔ skilltree-data.mjs 的循环依赖。
 *   · progress.mjs 依赖 layoutOf() 取栏位与现算 reqText；
 *   · skilltree-data.mjs 依赖 SKILL_TREE / GROUP_LABEL / seriesAliasesOf 算默认布局，
 *     以及 describeReq() 给每条节点写 reqText。
 * 把这两边共用的纯常量/纯函数下沉到这里（只依赖 levels.mjs），
 * progress 与 skilltree-data 都从这里 import，谁也不再 import 谁。
 */
import { tierMinLevel } from "./levels.mjs";

export const TREE_GROUPS = ["combat", "element", "life", "star", "alchemy"];

export const GROUP_LABEL = {
  combat: "战斗",
  element: "元素",
  life: "生命",
  star: "星空",
  alchemy: "炼金",
};

// 2026-11-20 用户 m09721：布局文件里存的 reqText 是「上次保存时」算的，而且当时
// describeReq 会把作者备注（node.note）也拼进去 —— 前端「前置」那行就变成了
// 「等级 20 级 · 本轮物理伤害+10%防御-10%」，把说明当成了条件。
// describeReq() 每次都按当前节点现算，所以 progress 与 skilltree-data 都用它。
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
