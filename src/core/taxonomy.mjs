// 素材的三层分类（元素 / 类型 / 扩展）+ 怪物族 + 地形。
//
// 2026-11-18 用户 m04420 第 2 条：「图2编辑器的属性类型你还没有换成最新的那些 元素属性，
// 怪物类型，素材类型，扩展类型，地形那几个新改的」。
//
// 这套词表以前只活在 workspace 的 _tax11.json 里（120 条素材的人工分类），任何 core
// 模块都没读过它 —— 所以地图编辑器里的标签分组还是很久以前的六大类，和现在的数据对不上。
// 现在搬进 core，编辑器通过 /api/*-defaults 现读，不再各自抄一份。
//
// 注意：这里只放「分类」本身，**不改 MATERIALS 的 tags**。素材标签仍是 40 个玩法标签
// （木/草/兽/火/魔…），配方槽按标签匹配；元素/类型/扩展是给人看的图鉴维度，不参与配方。
//
// 2026-11-18 补：_tax11.json 只覆盖了当时那 120 条，之后新加的 24 条五/六阶素材
// （aether5 / voidcore6 / titanbone6 …）不在里面，这次按名字和标签一起补齐，现在 144/144 全有分类。

/** 元素：素材身上带的属性元素。 */
export const MATERIAL_ELEMENTS = [
  "烈焰", "奥术", "暗影", "海洋", "神圣", "星辰", "风暴", "空间", "灵魂", "冰霜", "巨龙",
];

/** 类型：素材的物性分类。 */
export const MATERIAL_KINDS = [
  "木", "草", "叶", "果", "砂石", "矿石", "金属", "液体", "鱼", "壳", "骨", "皮", "其他",
  "盐", "晶体", "菌", "种", "花", "肉", "羽", "宝石", "角", "蛋", "爪", "毛", "鳞", "丝",
];

/** 扩展：类型之外的附加属性。 */
export const MATERIAL_EXTS = ["甜", "机械", "魔法", "毒", "酸", "药", "布"];

/** 怪物族（与 combat.mjs 的 ENEMY_TYPE 对得上，这里给编辑器当选项用）。 */
export const MONSTER_FAMILIES = [
  "元素生物", "昆虫", "鱼", "野兽", "飞鸟", "妖精", "幽灵", "地精",
  "植物", "巨龙", "构造体", "恶魔", "巨人", "飞龙",
];

/** 地形键（与 places.mjs 的 TERRAINS 同键；中文名请读 TERRAINS 的 label）。 */
export const TERRAIN_KEYS = [
  "forest", "field", "mountain", "cliff", "cave", "mine", "ruins",
  "dungeon", "lake", "river", "spring", "marsh", "sea",
];

/**
 * 每个素材的三层分类：`{ [matId]: { elements: [], kind: "", exts: [] } }`。
 *
 * 没有元素就空数组、没有扩展也空数组，这是正常状态 —— 用户 m01025 明确说过
 * 「别硬添加元素属性」，不要为了填满而乱标。
 */
export const TAXONOMY = {
  // ── 一阶（_tax11.json 原样） ──
  wood1: { elements: [], kind: "木", exts: [] },
  herb1: { elements: [], kind: "草", exts: [] },
  leaf1: { elements: [], kind: "叶", exts: [] },
  berry1: { elements: [], kind: "果", exts: ["甜"] },
  stone1: { elements: [], kind: "砂石", exts: [] },
  ore2: { elements: [], kind: "矿石", exts: [] },
  ore3: { elements: ["烈焰"], kind: "金属", exts: [] },
  water1: { elements: [], kind: "液体", exts: [] },
  fish1: { elements: [], kind: "鱼", exts: [] },
  shell1: { elements: [], kind: "壳", exts: [] },
  shell2: { elements: [], kind: "壳", exts: [] },
  fang1: { elements: [], kind: "骨", exts: [] },
  hide1: { elements: [], kind: "皮", exts: [] },
  scrap1: { elements: [], kind: "金属", exts: [] },
  gear2: { elements: ["奥术"], kind: "其他", exts: ["机械"] },
  core3: { elements: ["奥术"], kind: "矿石", exts: ["魔法"] },
  pow2: { elements: ["暗影", "奥术"], kind: "其他", exts: ["毒", "魔法"] },
  salt1: { elements: ["海洋"], kind: "盐", exts: ["甜"] },
  glass2: { elements: ["神圣"], kind: "晶体", exts: [] },
  cap1: { elements: [], kind: "菌", exts: [] },
  glow2: { elements: ["神圣"], kind: "菌", exts: ["魔法"] },
  grain1: { elements: [], kind: "种", exts: [] },
  flower1: { elements: [], kind: "花", exts: ["甜"] },
  honey2: { elements: [], kind: "液体", exts: ["甜"] },
  fire3: { elements: ["烈焰"], kind: "晶体", exts: [] },
  sulphur2: { elements: ["烈焰"], kind: "矿石", exts: ["酸", "毒"] },
  obs3: { elements: ["烈焰"], kind: "矿石", exts: [] },
  star3: { elements: ["星辰"], kind: "砂石", exts: [] },
  moon2: { elements: ["星辰"], kind: "草", exts: [] },
  dew2: { elements: ["神圣"], kind: "液体", exts: [] },

  // ── 二阶 ──
  wood2: { elements: [], kind: "木", exts: [] },
  herb3: { elements: [], kind: "草", exts: [] },
  fish2: { elements: [], kind: "鱼", exts: [] },
  crab2: { elements: [], kind: "肉", exts: [] },
  clay1: { elements: [], kind: "砂石", exts: [] },
  silk2: { elements: [], kind: "金属", exts: [] },
  resin2: { elements: [], kind: "液体", exts: ["甜"] },
  ember2: { elements: ["烈焰"], kind: "砂石", exts: [] },
  feather2: { elements: ["风暴"], kind: "羽", exts: [] },
  pearl3: { elements: ["神圣"], kind: "宝石", exts: [] },
  magic3: { elements: ["星辰"], kind: "晶体", exts: ["魔法"] },
  hide2: { elements: [], kind: "皮", exts: [] },
  hide3: { elements: [], kind: "皮", exts: [] },
  bone2: { elements: [], kind: "骨", exts: [] },
  bone3: { elements: [], kind: "骨", exts: [] },
  horn2: { elements: [], kind: "角", exts: [] },
  tusk3: { elements: [], kind: "骨", exts: [] },
  meat1: { elements: [], kind: "肉", exts: [] },
  meat2: { elements: [], kind: "肉", exts: [] },
  apple1: { elements: [], kind: "果", exts: ["甜"] },
  grape1: { elements: [], kind: "果", exts: ["甜"] },
  berry2: { elements: [], kind: "果", exts: ["甜"] },
  peach2: { elements: [], kind: "果", exts: ["甜"] },
  lemon1: { elements: ["暗影"], kind: "果", exts: ["酸"] },
  grass1: { elements: [], kind: "草", exts: [] },
  herb2: { elements: [], kind: "草", exts: ["药"] },
  moss2: { elements: [], kind: "草", exts: [] },
  reed1: { elements: [], kind: "草", exts: [] },
  feather1: { elements: ["风暴"], kind: "羽", exts: [] },
  egg1: { elements: [], kind: "蛋", exts: [] },
  stone2: { elements: [], kind: "砂石", exts: [] },
  grass2: { elements: [], kind: "草", exts: [] },
  moss3: { elements: [], kind: "草", exts: [] },
  herb4: { elements: ["神圣"], kind: "草", exts: [] },
  herb5: { elements: ["暗影"], kind: "草", exts: ["药", "毒"] },
  root2: { elements: [], kind: "草", exts: ["药"] },
  flower2: { elements: ["神圣"], kind: "花", exts: [] },
  flower3: { elements: ["暗影"], kind: "花", exts: ["毒"] },
  flower4: { elements: ["星辰"], kind: "花", exts: [] },
  apple2: { elements: [], kind: "果", exts: ["甜"] },
  orange1: { elements: [], kind: "果", exts: ["甜", "酸"] },
  melon2: { elements: [], kind: "果", exts: ["甜"] },
  nut1: { elements: [], kind: "种", exts: [] },
  cap2: { elements: [], kind: "菌", exts: [] },
  cap3: { elements: ["暗影"], kind: "菌", exts: [] },
  glow3: { elements: ["神圣"], kind: "菌", exts: ["魔法"] },
  wood3: { elements: [], kind: "木", exts: [] },
  branch1: { elements: [], kind: "木", exts: [] },
  bark2: { elements: [], kind: "木", exts: ["药"] },
  stone3: { elements: [], kind: "砂石", exts: [] },
  ore4: { elements: ["神圣"], kind: "金属", exts: [] },
  gem2: { elements: ["神圣", "空间"], kind: "宝石", exts: [] },
  sand1: { elements: [], kind: "砂石", exts: [] },
  crystal1: { elements: ["空间", "神圣"], kind: "晶体", exts: [] },
  water2: { elements: [], kind: "液体", exts: ["药"] },
  salt2: { elements: ["海洋"], kind: "盐", exts: [] },
  coral2: { elements: ["海洋"], kind: "壳", exts: [] },
  fish3: { elements: ["神圣"], kind: "鱼", exts: [] },
  eel1: { elements: [], kind: "鱼", exts: [] },
  shell3: { elements: ["海洋"], kind: "壳", exts: [] },
  claw2: { elements: [], kind: "爪", exts: [] },
  tail1: { elements: [], kind: "皮", exts: [] },
  wool2: { elements: [], kind: "毛", exts: [] },
  milk1: { elements: [], kind: "液体", exts: [] },
  scale2: { elements: ["海洋"], kind: "鳞", exts: [] },
  slime2: { elements: [], kind: "液体", exts: [] },
  feather3: { elements: ["神圣", "风暴"], kind: "羽", exts: [] },
  ink1: { elements: ["奥术"], kind: "液体", exts: ["魔法"] },
  ash1: { elements: [], kind: "其他", exts: [] },
  wax1: { elements: [], kind: "其他", exts: ["甜"] },
  essence3: { elements: ["灵魂", "奥术"], kind: "其他", exts: ["魔法"] },
  starstone3: { elements: ["星辰"], kind: "矿石", exts: [] },
  dragonsaliva3: { elements: ["奥术"], kind: "液体", exts: [] },
  glass3: { elements: ["烈焰"], kind: "砂石", exts: [] },
  bloodink3: { elements: ["奥术"], kind: "液体", exts: ["魔法"] },
  silk3: { elements: ["神圣"], kind: "丝", exts: ["布"] },
  royaljelly2: { elements: [], kind: "液体", exts: ["甜", "药"] },
  moonstone3: { elements: ["神圣"], kind: "宝石", exts: [] },
  plume2: { elements: ["风暴", "神圣"], kind: "羽", exts: [] },
  deepcoral3: { elements: ["海洋", "神圣"], kind: "壳", exts: [] },

  // ── 冰原 / 龙 ──
  ice1: { elements: ["冰霜"], kind: "晶体", exts: [] },
  ice2: { elements: ["冰霜", "空间"], kind: "晶体", exts: [] },
  ice3: { elements: ["冰霜", "奥术"], kind: "晶体", exts: [] },
  ice4: { elements: ["冰霜", "空间", "神圣"], kind: "晶体", exts: [] },
  dragon1: { elements: ["巨龙"], kind: "鳞", exts: [] },
  dragon2: { elements: ["巨龙"], kind: "鳞", exts: [] },
  dragon3: { elements: ["巨龙"], kind: "鳞", exts: [] },
  dragon4: { elements: ["巨龙", "星辰"], kind: "宝石", exts: [] },
  snow1: { elements: ["冰霜"], kind: "毛", exts: [] },
  frostmoss2: { elements: ["冰霜"], kind: "草", exts: [] },

  // ── 五阶（2026-11-18 按名字与标签补的分类） ──
  aether5: { elements: ["星辰", "奥术"], kind: "晶体", exts: ["魔法"] },
  stariron5: { elements: ["星辰", "烈焰"], kind: "金属", exts: [] },
  voidbloom5: { elements: ["空间", "奥术", "灵魂"], kind: "花", exts: [] },
  phoenixfeather5: { elements: ["烈焰", "神圣"], kind: "羽", exts: [] },
  dragonbone5: { elements: ["巨龙"], kind: "骨", exts: [] },
  abyssscale5: { elements: ["海洋"], kind: "鳞", exts: [] },
  moontear5: { elements: ["星辰", "神圣"], kind: "宝石", exts: [] },
  frostcore5: { elements: ["冰霜", "奥术"], kind: "晶体", exts: [] },
  thunderore5: { elements: ["风暴"], kind: "矿石", exts: [] },
  spiritwood5: { elements: ["灵魂"], kind: "木", exts: ["药"] },
  goldsand5: { elements: ["神圣"], kind: "砂石", exts: [] },
  bloodamber5: { elements: ["奥术"], kind: "液体", exts: ["甜"] },

  // ── 六阶（同上） ──
  eternal6: { elements: ["星辰", "神圣"], kind: "晶体", exts: ["魔法"] },
  dragonheart6: { elements: ["巨龙", "奥术"], kind: "宝石", exts: [] },
  voidcore6: { elements: ["空间", "奥术", "灵魂"], kind: "晶体", exts: ["魔法"] },
  worldstone6: { elements: ["神圣"], kind: "矿石", exts: [] },
  abyssgate6: { elements: ["暗影", "奥术"], kind: "骨", exts: [] },
  phoenixheart6: { elements: ["烈焰", "神圣"], kind: "羽", exts: [] },
  starfall6: { elements: ["星辰", "烈焰", "空间"], kind: "矿石", exts: [] },
  frosteternal6: { elements: ["冰霜", "灵魂"], kind: "晶体", exts: [] },
  lifeseed6: { elements: ["神圣"], kind: "种", exts: ["药"] },
  soulgem6: { elements: ["灵魂", "神圣"], kind: "宝石", exts: [] },
  worldbark6: { elements: ["神圣"], kind: "木", exts: ["药"] },
  titanbone6: { elements: ["神圣"], kind: "骨", exts: [] },
};

// 2026-12-31（用户拍板「水和海都算海洋」）：带「水」标签、原本未标元素的水系素材归入「海洋」元素，
// 这样勾「海洋」时水系素材与海洋怪能对上。同时登记编辑器补充的新素材分类。
const WATER_MAT_IDS_FOR_OCEAN = ["water1","fish1","shell1","shell2","salt1","glass2","dew2","fish2","crab2","pearl3","moss2","moss3","cap3","water2","salt2","coral2","fish3","fish_bass","shell3","milk1","scale2","slime2","ink1","bloodink3","deepcoral3","abyssscale5","water4","acid2","acid3","acid4","acid5","acid6"];
for (const id of WATER_MAT_IDS_FOR_OCEAN) {
  if (TAXONOMY[id] && !TAXONOMY[id].elements.includes("海洋")) TAXONOMY[id] = { ...TAXONOMY[id], elements: [...TAXONOMY[id].elements, "海洋"] };
}
Object.assign(TAXONOMY, {
  stonefire1: { elements: ["烈焰"], kind: "矿石", exts: [] },
  soulherb1: { elements: ["灵魂"], kind: "草", exts: [] },
  soulcrys2: { elements: ["灵魂"], kind: "晶体", exts: [] },
  sunlily1: { elements: ["神圣"], kind: "花", exts: [] },
  stardust1: { elements: ["星辰"], kind: "砂石", exts: [] },
  winddown1: { elements: ["风暴"], kind: "羽", exts: [] },
  spacegem2: { elements: ["空间"], kind: "晶体", exts: [] },
  silkspider2: { elements: [], kind: "丝", exts: ["布"] },
  gemcolor2: { elements: ["神圣"], kind: "宝石", exts: [] },
  hornmini1: { elements: [], kind: "角", exts: [] },
  clawmini1: { elements: [], kind: "爪", exts: [] },
});

/** 某个素材的三层分类，没有就返回空的（新增素材还没分类时的正常状态）。 */
export function taxonomyOf(id) {
  return TAXONOMY[id] || { elements: [], kind: "", exts: [] };
}

/** 分类统计：给编辑器页头和探针用。 */
export function taxonomyStats() {
  const kinds = {};
  const elements = {};
  const exts = {};
  let unclassified = 0;
  for (const v of Object.values(TAXONOMY)) {
    if (!v.kind) unclassified++;
    kinds[v.kind] = (kinds[v.kind] || 0) + 1;
    for (const e of v.elements) elements[e] = (elements[e] || 0) + 1;
    for (const x of v.exts) exts[x] = (exts[x] || 0) + 1;
  }
  return { total: Object.keys(TAXONOMY).length, unclassified, kinds, elements, exts };
}
