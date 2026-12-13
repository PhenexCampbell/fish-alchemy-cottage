// 内容编辑器（素材 / 配方 / 装备 / 技能树）的「默认值」快照。
//
// 为什么要有这个文件：`game/src/client/*.ts` 不 import core，浏览器拿不到 MATERIALS /
// RECIPES / SKILLS；而编辑器如果自带一份抄本，core 改了它不会跟着变 —— rect-editor 就是
// 这么歪的（用户 m06030「这个公告板没有在编辑器上」）。所以这里**现读现算**，编辑器
// 每次打开都拉到最新的一份，页面上显示的数字永远等于游戏里真正在跑的数字。
//
// 只读：这里一个字段都不写，写回要靠 scripts/apply-content.mjs。
import {
  MATERIALS,
  MATERIAL_DESC,
  RECIPES,
  RECIPE_DESC,
  SKILLS,
  SKILL_TIER,
  WEAPON_GRIP,
  WEAPON_KIND,
  GRIP_LABEL,
  GEAR_KIND_LABEL,
  CATEGORIES,
  SKILL_CATS,
  RECIPE_TIER_BASE,
  recipeTier,
  lootTableOf,
  LIMITED_MATERIALS,
} from "./alchemy.mjs";
import { PLACES } from "./places.mjs";
import { RECIPE_SOURCE, SKILL_TREE } from "./progress.mjs";
import { MAX_TIER, TIER_KEY, tierMinLevel } from "./levels.mjs";

// 素材 → 出处（采集点 id + 权重）。用 lootTableOf 而不是 place.own：前者是运行时真值
// （按阶摊过低阶池），面板上「这个素材从哪来」就是它算出来的那张表。
function sourceIndex() {
  const out = new Map();
  for (const place of PLACES) {
    let table = [];
    try {
      table = lootTableOf(place) || [];
    } catch {
      table = [];
    }
    const sum = table.reduce((n, [, w]) => n + (Number(w) || 0), 0) || 1;
    for (const [id, w] of table) {
      if (!out.has(id)) out.set(id, []);
      out.get(id).push({
        place: place.id,
        label: place.label,
        tier: place.tier,
        // 权重换成百分比，面板上读起来比裸数字直观；保留两位小数。
        pct: Math.round(((Number(w) || 0) / sum) * 10000) / 100,
      });
    }
  }
  return out;
}

const LIMITED = new Set((LIMITED_MATERIALS || []).map((m) => (Array.isArray(m) ? m[0] : m)));

function materialRows(src) {
  return MATERIALS.map((m) => {
    const [id, name, tier, value, tags] = m;
    const from = src.get(id) || [];
    return {
      id,
      name,
      tier,
      value,
      tags: Array.isArray(tags) ? tags.slice() : [],
      desc: MATERIAL_DESC[id] || "",
      limited: LIMITED.has(id),
      sources: from,
      // 一条配方槽都没引用它 —— 不是错误，但编辑器要标出来（方案第五节第 2 条）
      usedByRecipes: 0,
    };
  });
}

function recipeRows() {
  return RECIPES.map((r) => {
    const [id, name, cat, slots, base, effect] = r;
    const src = RECIPE_SOURCE[id] || null;
    return {
      id,
      name,
      cat,
      // 槽：["草",1] 这种 want 既可能是标签也可能是具体素材 id
      slots: (slots || []).map(([want, n]) => ({ want, n })),
      base,
      effect: effect && typeof effect === "object" ? { ...effect } : {},
      desc: RECIPE_DESC[id] || "",
      tier: recipeTier(id),
      source: src && src.source ? src.source : "shop",
      node: src && src.node ? src.node : "",
    };
  });
}

function skillRows() {
  // SKILL_TREE 是 { id: node } 的对象（progress.mjs:84 从 SKILLS 派生），不是数组。
  const treeById = new Map(Object.values(SKILL_TREE).map((n) => [n.id, n]));
  return Object.entries(SKILLS).map(([id, sk]) => {
    const node = treeById.get(id) || null;
    return {
      id,
      label: sk.label || id,
      kind: sk.kind || "attack",
      cat: sk.cat || "",
      element: sk.element || "",
      power: sk.power ?? null,
      cost: sk.cost ?? null,
      desc: sk.desc || "",
      tier: SKILL_TIER[id] || 1,
      // series / group 都是派生的（progress.mjs:seriesOf + BATTLE_GROUPS 过滤），
      // 编辑器只显示、不直接写；改它们要改 attr / cat
      series: node ? node.series : "",
      group: node ? node.group : "",
      layer: node ? node.layer : null,
      inTree: !!node,
      // 除上面之外的所有效果字段（heal / guard / weaken / pierce / crit ...）
      extra: Object.fromEntries(
        Object.entries(sk).filter(
          ([k]) => !["label", "kind", "cat", "element", "power", "cost", "desc"].includes(k),
        ),
      ),
    };
  });
}

export function contentDefaults() {
  const src = sourceIndex();
  const materials = materialRows(src);
  const recipes = recipeRows();
  const skills = skillRows();

  // 素材被多少条配方槽引用（按标签引用也算，但只在标签命中时计数）
  const byId = new Map(materials.map((m) => [m.id, m]));
  const tagCount = new Map();
  for (const r of recipes) {
    for (const s of r.slots) {
      if (byId.has(s.want)) byId.get(s.want).usedByRecipes += 1;
      else tagCount.set(s.want, (tagCount.get(s.want) || 0) + 1);
    }
  }

  const tagCatalog = [...new Set(materials.flatMap((m) => m.tags))].sort();
  // 每个标签下有哪些素材（配方槽选「标签」时需要知道它代表什么）
  const tagMembers = {};
  for (const t of tagCatalog) tagMembers[t] = materials.filter((m) => m.tags.includes(t)).map((m) => m.id);

  const grips = {};
  const kinds = {};
  for (const r of recipes) {
    if (r.cat !== "gear") continue;
    if (WEAPON_GRIP[r.id]) grips[r.id] = WEAPON_GRIP[r.id];
    if (WEAPON_KIND[r.id]) kinds[r.id] = WEAPON_KIND[r.id];
  }

  return {
    generatedAt: Date.now(),
    enums: {
      maxTier: MAX_TIER,
      tierKey: TIER_KEY,
      tierMinLevel: Object.fromEntries(
        Array.from({ length: MAX_TIER }, (_, i) => [i + 1, tierMinLevel(i + 1)]),
      ),
      categories: CATEGORIES.slice(),
      skillCats: { ...SKILL_CATS },
      gearSlots: Object.keys(GEAR_KIND_LABEL).map((k) => ({ key: k, label: GEAR_KIND_LABEL[k] })),
      grips: Object.entries(GRIP_LABEL).map(([k, v]) => ({ key: k, label: v })),
      recipeTierBase: RECIPE_TIER_BASE.slice(),
    },
    materials,
    recipes,
    skills,
    grips,
    kinds,
    tagCatalog,
    tagMembers,
    // 只提到标签、没点到具体素材的槽有多少条 —— 面板上要说清「这不是坏数据」
    tagOnlySlotCount: [...tagCount.values()].reduce((n, v) => n + v, 0),
  };
}
