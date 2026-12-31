// 采集点「属性勾选 → 刷什么怪 / 采什么料 / 掉什么动物素材」统一规则（2026-12-31）
//
// 用户拍板（m05294 / m05329 / m05342）：
//   · 全 OR，不是 AND：
//       - 勾多个元素（如 冰霜 + 风暴）→ 冰霜怪或风暴怪都出；
//       - 元素 与 怪物族（wantElements / wantFamilies）之间也是 OR：命中任一维度即进池；
//       - 素材同理：勾了元素、类型、扩展时，「命中元素 OR 命中类型 OR 命中扩展」的素材都会进采集池（有就放）；
//       - 一个都不匹配时「没有就放空」—— 不拿无关素材/怪硬凑数；同时把「未匹配上的勾选标签」列为缺口（gap）如实报告。
//   · 地形不卡手动勾选的怪：勾了什么怪就刷什么怪（仍守「阶位窗口」避免 1 阶点刷 5 阶龙，及「海蟹不进无水内陆」底线）。
//   · 方案 ①：只对带 `wantElements` 或 `wantFamilies` 或 `wantKinds` 或 `wantExts` 且非空、或显式 `customPool: true` 的点生效。
//       未在编辑器里启用「自定义属性池」的老点 → 完全走原 poolFor / placePool 逻辑，零变化。

import { MATERIAL_ELEMENTS, MATERIAL_KINDS, MATERIAL_EXTS, MONSTER_FAMILIES, TAXONOMY } from "./taxonomy.mjs";

/** 动物素材类型：严格从「本点刷出的怪」掉落（用户 m01131「有狼才产狼牙、有龙才产龙鳞」）。 */
export const ANIMAL_KINDS = ["骨", "皮", "肉", "羽", "角", "蛋", "爪", "毛", "鳞", "丝"];
const ANIMAL_KIND_SET = new Set(ANIMAL_KINDS);
export const isAnimalKind = (kind) => ANIMAL_KIND_SET.has(kind);
/** 素材是否为「动物产出」（按 taxonomy.kind 判断；未分类时回退到标签是否带「兽」）。 */
export function isAnimalMaterial(id, matRow) {
  const k = TAXONOMY[id]?.kind || "";
  if (k) return ANIMAL_KIND_SET.has(k);
  const tags = matRow?.[4] || [];
  return tags.includes("兽") || tags.includes("龙");
}

/** 元素 → 玩法标签映射（把选中的 11 元素词表转成该属性怪/料可能带的标签，用于 env 标签同步，不用于卡死勾选怪）。 */
export const ELEMENT_TO_TAGS = {
  烈焰: ["火"],
  奥术: ["魔"],
  暗影: ["暗", "酸"],
  海洋: ["水", "海"],
  神圣: ["光"],
  星辰: ["星"],
  风暴: ["风"],
  空间: ["空", "晶"],
  灵魂: ["灵"],
  冰霜: ["冰"],
  巨龙: ["龙"],
};

/** 怪物元素：按 tag 映射（水、海都算海洋——用户 m05375 拍板「水和海都算海洋」）+ 族补充。 */
const TAG_TO_FOE_ELEMENT = {
  火: "烈焰",
  冰: "冰霜",
  风: "风暴",
  光: "神圣",
  魔: "奥术",
  灵: "灵魂",
  星: "星辰",
  星辉: "星辰",
  海: "海洋",
  水: "海洋",
  龙: "巨龙",
  酸: "暗影",
};

/** 由标签 + 族推导怪物的元素列表（纯函数，可独立测）。 */
export function deriveFoeElements(tags = [], family = "") {
  const out = [];
  for (const t of tags || []) {
    const el = TAG_TO_FOE_ELEMENT[t];
    if (el && !out.includes(el)) out.push(el);
  }
  // 族级补充：巨龙/飞龙带 巨龙，恶魔带 暗影，幽灵带 灵魂（没有显式标签元素时才补族默认，避免普通怪全带元素）
  if (!out.length) {
    if (family === "巨龙" || family === "飞龙") out.push("巨龙");
    else if (family === "恶魔") out.push("暗影");
    else if (family === "幽灵") out.push("灵魂");
  }
  return out;
}

/** 素材的元素列表（来自 TAXONOMY）。 */
export function materialElementsOf(id) {
  return TAXONOMY[id]?.elements || [];
}

/** 地形默认勾选表（编辑器切换地形时带出的初值；均已在 T1~T3 有素材库存验证，供细调）。 */
export const TERRAIN_DEFAULTS = {
  forest: {
    label: "森林", elements: ["神圣"], kinds: ["木", "草", "叶", "花", "菌", "果"], exts: [],
    families: ["植物", "昆虫", "野兽", "飞鸟", "妖精"], env: ["木", "草", "花", "菌", "果", "药"],
  },
  field: {
    label: "田野", elements: ["神圣"], kinds: ["草", "花", "果", "种"], exts: ["甜"],
    families: ["昆虫", "飞鸟", "野兽", "植物"], env: ["草", "花", "谷", "甜", "果"],
  },
  mountain: {
    label: "山地", elements: ["冰霜", "烈焰"], kinds: ["砂石", "晶体", "矿石"], exts: [],
    families: ["野兽", "巨人", "巨龙", "飞鸟", "地精", "元素生物"], env: ["石", "矿", "火", "冰", "土"],
  },
  cliff: {
    label: "悬崖", elements: ["风暴"], kinds: ["砂石", "晶体", "矿石"], exts: ["机械"],
    families: ["飞鸟", "野兽", "飞龙", "元素生物"], env: ["石", "矿", "风", "羽", "晶"],
  },
  cave: {
    label: "洞穴", elements: ["暗影"], kinds: ["砂石", "晶体", "矿石", "菌"], exts: ["酸"],
    families: ["昆虫", "野兽", "幽灵", "地精", "恶魔"], env: ["矿", "石", "菌", "酸", "灵"],
  },
  mine: {
    label: "矿洞", elements: ["烈焰", "奥术"], kinds: ["砂石", "矿石", "金属", "晶体", "宝石"], exts: ["机械"],
    families: ["构造体", "地精", "昆虫", "元素生物"], env: ["矿", "石", "火", "机", "晶"],
  },
  ruins: {
    label: "遗迹", elements: ["奥术", "星辰"], kinds: ["砂石", "晶体"], exts: ["魔法"],
    families: ["幽灵", "构造体", "妖精", "恶魔"], env: ["石", "魔", "星", "光", "灵"],
  },
  dungeon: {
    label: "地下城", elements: ["暗影", "奥术"], kinds: ["矿石", "砂石", "骨"], exts: ["魔法", "毒"],
    families: ["恶魔", "幽灵", "地精", "巨龙", "构造体"], env: ["魔", "火", "矿", "灵", "骨"],
  },
  lake: {
    label: "湖泊", elements: ["海洋"], kinds: ["鱼", "壳", "液体", "晶体"], exts: [],
    families: ["鱼", "元素生物", "妖精", "飞鸟"], env: ["水", "鱼", "海", "草"],
  },
  river: {
    label: "河流", elements: ["海洋"], kinds: ["鱼", "液体", "壳"], exts: [],
    families: ["鱼", "昆虫", "野兽", "元素生物"], env: ["水", "鱼", "草", "海"],
  },
  spring: {
    label: "泉眼", elements: ["海洋"], kinds: ["液体", "草", "晶体", "壳"], exts: ["药"],
    families: ["元素生物", "妖精", "鱼", "野兽"], env: ["水", "草", "药", "海", "灵"],
  },
  marsh: {
    label: "沼泽", elements: ["暗影"], kinds: ["草", "菌", "液体"], exts: ["毒", "酸"],
    families: ["植物", "昆虫", "幽灵", "野兽", "恶魔"], env: ["水", "草", "菌", "酸", "毒"],
  },
  sea: {
    label: "海洋", elements: ["海洋"], kinds: ["壳", "鱼", "盐", "液体"], exts: [],
    families: ["鱼", "飞鸟", "元素生物"], env: ["海", "水", "鱼", "盐"],
  },
};

/** 素材是否命中勾选（全 OR：元素 OR 类型 OR 扩展；都没勾 = true）。 */
export function materialHitsSelection(id, matRow, sel) {
  const we = sel.wantElements || [];
  const wk = sel.wantKinds || [];
  const wx = sel.wantExts || [];
  if (!we.length && !wk.length && !wx.length) return true;
  const tax = TAXONOMY[id] || { elements: [], kind: "", exts: [] };
  if (we.length && tax.elements.some((e) => we.includes(e))) return true;
  if (wk.length && wk.includes(tax.kind)) return true;
  if (wx.length && tax.exts.some((x) => wx.includes(x))) return true;
  return false;
}

/** 单个维度是否在该素材上「有至少一个勾选项落空」（用于统计缺口：勾了它却一颗都没有 → 报缺口）。 */
export function materialCoversAny(id, kindOrEl, dim) {
  const tax = TAXONOMY[id] || { elements: [], kind: "", exts: [] };
  if (dim === "elements") return tax.elements.includes(kindOrEl);
  if (dim === "kinds") return tax.kind === kindOrEl;
  if (dim === "exts") return tax.exts.includes(kindOrEl);
  return false;
}

/** 怪物是否命中勾选（全 OR：元素 OR 怪物族；都没勾 = true）。兼容对象 {id,type,elements} 或数组行 [id,label,...tags]。 */
export function foeHitsSelection(foe, sel, foeElementsOf, enemyTypeOf) {
  const we = sel.wantElements || [];
  const wf = sel.wantFamilies || [];
  if (!we.length && !wf.length) return true;
  const id = Array.isArray(foe) ? foe[0] : foe.id;
  const fam = Array.isArray(foe) ? enemyTypeOf(id) : (foe.type || enemyTypeOf(id));
  const els = (!Array.isArray(foe) && foe.elements) ? foe.elements : foeElementsOf(id);
  if (we.length && els.some((e) => we.includes(e))) return true;
  if (wf.length && wf.includes(fam)) return true;
  return false;
}

/** 该点是否启用了「自定义属性池」。四个勾选数组至少一个非空即启用；全部不勾时恢复该点原本默认池（符合直觉）。 */
export function hasCustomPool(spec) {
  if (!spec || typeof spec !== "object") return false;
  return (
    !!(spec.wantElements && spec.wantElements.length) ||
    !!(spec.wantFamilies && spec.wantFamilies.length) ||
    !!(spec.wantKinds && spec.wantKinds.length) ||
    !!(spec.wantExts && spec.wantExts.length)
  );
}

/** 由筛中的采集料推导玩法 env 标签（给任务/AI 看点位属性用，取筛中料出现频次最高的前 6 个标签）。 */
export function deriveEnvTagsFromMats(matRows) {
  const cnt = new Map();
  for (const m of matRows) {
    for (const t of m[4] || []) cnt.set(t, (cnt.get(t) || 0) + 1);
  }
  return [...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([t]) => t);
}

export { TAXONOMY, MATERIAL_ELEMENTS, MATERIAL_KINDS, MATERIAL_EXTS, MONSTER_FAMILIES };
