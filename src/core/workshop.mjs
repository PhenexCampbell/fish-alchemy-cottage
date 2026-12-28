// 炼金工房的运行时状态：储物箱、炼金锅、商品架、装备、金币、配方书。
// world.mjs 只负责把命令转进来，具体规则都在这。
import { createHash, randomUUID } from "node:crypto";
// 日常委托（2026-12-21）：五条小活的面板数据。errands.mjs 会反向 import 这里的 ensure，
// 两个都是函数声明、只在调用时互相用，循环引用安全。
import { errandPanel } from "./errands.mjs";
import {
  MATERIALS,
  RECIPES,
  START_RECIPES,
  RECIPE_LEARN_FACTOR,
  material,
  recipe,
  brew,
  qualityOf,
  qualityMultiplier,
  priceOf,
  scaleEffectForQuality,
  effectsOf,
  commissionFor,
  commissionListFor,
  weeklyCommissionFor,
  weekKeyOf,
  WEEKLY_NEED_COUNT,
  WEEKLY_NEED_SCORE,
  shopFor,
  recipeShopFor,
  smithFor,
  stallFor,
  withinTier,
  marketFor,
  marketPrice,
  materialDesc,
  recipeDesc,
  bagHasCamp,
  describeEffect,
  describeSkill,
  // 2026-11-25 用户 m15202：消耗单独一行。
  describeCost,
  skill,
  SKILLS,
  SKILL_CATS,
  skillIcon,
  recipeTier,
  recipeTierRaw,
  recipeComponents,
  SCROLL_INK,
  skillTier,
  weaponGripOf,
  recipePrecursor,
  CLOVER_VARIANT_ROWS,
  // 2026-11-24 用户 m00571：集齐鲸鱼八件（不算武器）自带「甩尾」。
  // 判据在 alchemy.mjs（whaleSetComplete），这里只负责往技能栏里补一条。
  WHALE_SKILL,
  whaleSetComplete,
  isSetSkill,
  // 2026-11-29 用户 m03102：自己的飞空艇（八件套），判定见下面 hasOwnAirship()。
  SHIP_PARTS,
  // 2026-12-23 用户 m03367：二阶用一阶料「偷工减料」——主料阶位门槛。
  pickTierProblem,
  mainTagSlot,
  CREDIT_RECIPES,
} from "./alchemy.mjs";
// 具名任务链（任务包 9）：三条线、阶段前置、幂等领取。数据与判定都在 quests.mjs，
// 这里只负责「接取 / 交付 / 发奖」三件事把状态改掉。
import {
  QUEST_CHAINS,
  QUEST_START_RECIPES,
  chainById,
  stageOf,
  blankProgress,
  canAccept,
  pickForStage,
  stagePick,
  atPrincipalOffice,
  isPrincipalChain,
  isShipyardChain,
} from "./quests.mjs";
import { commissionDayKey, bjHour } from "./clock.mjs";
import { placesForTag, sourcesOf, sourcePlan, tagReach, matReach, acquirePlan, tagTopPlaces, tagTopPlacesAnywhere } from "./sources.mjs";
import { TALENTS, TALENT_BY_ID, TALENT_MAX_RANK, TALENT_BRANCHES, TALENTS_OF, talentPointsTotal, talentPointsSpent, rankOf, canRankUp, applyTalents, talentSnapshot, TALENT_BRANCH_LABEL } from "./talents.mjs";
// 用户 m03848「我会写说明和改名字」⇒ 天赋的名字/说明/图标从布局文件读，不写死在代码里。
import { layoutTalentOf } from "./talent-layout.mjs";
import { shopRule } from "./city.mjs";
import { ensureGarden, seedShopFor, seedLabel as gardenSeedLabel, seedForDay } from "./garden.mjs";
import { ensurePond, fryShopFor } from "./fishpond.mjs";
// 用户 m13207「技能要和装备绑定」：卡片上要标「这条要法杖 / 要兵器 / 要魔导器」，
// 判定只写一份在 combat.mjs 里（战斗与面板必须同一套口径）。
import { skillAllowed, weaponKindOf, WEAPON_LABEL, BASE_STATS } from "./combat.mjs";
import { vitalsMax, pickVital, HP_BASE, MP_BASE, SP_BASE } from "./vitals.mjs";
// 2026-11-23 用户 m11081：临时增益（药水/卷轴挂的那层），见 buffs.mjs 头部注释。
import { ensureBuffs, addBuff, activeBuffs, sumBuffs, consumeBattle, consumeTrip, describeBuffs } from "./buffs.mjs";
import {
  ALCHEMY_EXP,
  ALCHEMY_FAIL_EXP,
  ALCHEMY_FIRST_CRAFT_MULT,
  ALCHEMY_QUALITY_EXP,
  TIER_LABEL,
  TIER_QUALITY_BONUS,
  TIER_OVERSHOOT_PENALTY,
  addExp,
  levelGrowth,
  levelsOf,
  tierMinLevel,
  tierOfLevel,
} from "./levels.mjs";
// 技能树 / 炼金技法树（2026-11-17）。点池、前置、配方来源都在 progress.mjs 里，
// 这里只管把命令转成状态变更，判定一份就够。
import {
  SKILL_TREE,
  ALCHEMY_TREE,
  TREE_GROUPS,
  GROUP_LABEL,
  treeGroupOf,
  canLearnSkill,
  canUnlockNode,
  pointsOf,
  treeSnapshot,
  // 用户 m05744 第 4 条「配方明细要显示获取方式」：哪张配方从哪儿来
  // （技能树里学的 / 小卖部买的 / 委托给的），只有 progress.mjs 算得准。
  RECIPE_SOURCE,
} from "./progress.mjs";
// 「这张配方在技能树里有没有位置」要读生效布局（用户 m09080 的 DIY 页）。
// 走 skilltree-runtime 而不是 progress：那边只读文件、不 import 任何人，
// 所以从这里 import 不会成环（progress 也是这么用的）。
import { layoutRaw } from "./skilltree-runtime.mjs";
import { achievementPanel, achievementSummary, bump, recipeCategoryOf } from "./achievements.mjs";
// 任务（2026-11-24 用户 #e0b58f88）：任务 ≠ 委托，数据与判定都在 tasks.mjs。
import { taskPanel } from "./tasks.mjs";

// 2026-11-12 用户 m16144：「储物箱不用上限，单素材99上限就行了」
// 原来 999 格的总量上限取消（999 本来也等于没有），改成每样素材各自封顶 STACK_MAX 份。
export const STACK_MAX = 99;
export const STORAGE_BASE = 999;
// 炸锅产出的「不明产物」用一张固定图，不用原配方的图标
export const FAIL_ICON = "/assets/good-fail.webp";
export const SHELF_LIMIT = 8; // 商品架最多摆 8 件，多了显得挤
// 十个装备位（2026-11-17 用户 m03116 第 1 条）：
// 「取消尾巴装备栏，取消2个工具装备栏，改成2个饰品栏+3个炼金装备（使用类的，
//   比如爆弹，强酸药剂，魔法炮等等，一轮战斗（到打完BOSS）每种只能使用一次，
//   相当于2次技能）… 炼金装备不加消耗永久使用，不然太麻烦了」
// ⇒ 主手 / 副手 / 手部 / 护甲 / 脚部 各 1，饰品 × 2，炼金装备 × 3，一共 10 个。
//   采 集 工 具（原来占 tool1/tool2 的那 15 件）不穿身上了，全搬到「工具」页，
//   跟露营套装/干粮放一起，10 格混放。
// kind 是「这件东西属于哪一类」，recipe 的 effect.slot 写 kind；
// id 是「穿在哪一格」，同 kind 的多格共用一套装备品类。
export const SLOT_DEFS = [
  { id: "hand", kind: "hand", label: "主手" },
  { id: "offhand", kind: "offhand", label: "副手" },
  // 2026-11-18 用户 m06394：装备栏加到 12 格，多出「头部」「腰部」。
  // 原话：「你现在部分装备是头冠腰带但是没有对应的装备栏装备在护甲就很奇怪」
  // ⇒ 草帽/花冠/生命之冠/以太面纱/魔女帽·面纱·冠 这 13 件从护甲改成 head，
  //   炼金围裙/三件魔女长裙/皮腰带 这 5 件改成 waist（皮腰带原来还错挂在饰品格）。
  // 老存档不用手写迁移：下面 ensure() 那段「品类不匹配就摘下重放」会按
  // recipe.effect.slot 把放错的自动挪到对应品类的空格里。
  { id: "head", kind: "head", label: "头部" },
  { id: "charm", kind: "charm", label: "护甲" },
  { id: "gloves", kind: "gloves", label: "手部" },
  { id: "waist", kind: "waist", label: "腰部" },
  { id: "foot", kind: "foot", label: "脚部" },
  { id: "trinket1", kind: "trinket", label: "饰品一" },
  { id: "trinket2", kind: "trinket", label: "饰品二" },
  { id: "alchemy1", kind: "alchemy", label: "炼金一" },
  { id: "alchemy2", kind: "alchemy", label: "炼金二" },
  { id: "alchemy3", kind: "alchemy", label: "炼金三" },
  // 2026-11-17 尾巴整批删除（用户 m02472「把尾巴装备取消」）⇒ 第 10 格 tail 移除。
  // 2026-11-17 tool1/tool2 移除（用户 m03116 第 1 条）⇒ 采集工具搬去工具栏。
];
export const SLOTS = SLOT_DEFS.map((d) => d.id);
const SLOT_BY_ID = new Map(SLOT_DEFS.map((d) => [d.id, d]));
const SLOT_LABEL = Object.fromEntries(SLOT_DEFS.map((d) => [d.id, d.label]));
// 老存档的格子名 → 新的第一格。tool 那套已经没有对应格子了，
// 留着这条只是让 ensure() 有机会把老存档里 tool1/tool2 上的东西摘下来（见下面 TOOL_RETIRED）。
const LEGACY_SLOT = { tool: "tool1", trinket: "trinket1" };
export const kindOfSlot = (id) => SLOT_BY_ID.get(id)?.kind || null;
const slotsOfKind = (kind) => SLOT_DEFS.filter((d) => d.kind === kind).map((d) => d.id);
// 委托按「早上 6 点」换日（用户 m11068：「委托也是早上刷新」），
// 市场/小卖部等别的地方仍用北京时间零点（它们各自用 alchemy 里的 dayOf）。
const dayOf = (now) => commissionDayKey(now);

// 周 key（2026-W45）→ 那一周周一中午（北京时间）的时间戳，用来给历史的周委托排序。
// 注意：weekKeyOf 用的是 ISO 周（周一是第一天），所以基准要按 ISO 规则找年份里第一个周四。
function weekStartAt(key) {
  const m = /^(\d{4})-W(\d{2})$/.exec(key);
  if (!m) return 0;
  const year = +m[1];
  const no = +m[2];
  // ISO 8601：1 月 4 日必定在第一周。
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Day = (jan4.getUTCDay() + 6) % 7; // 周一=0
  const week1Mon = jan4.getTime() - jan4Day * 86400000;
  return week1Mon + (no - 1) * 7 * 86400000 + 4 * 3600000; // +4h ≈ 北京时间中午
}

// 成品分类的中文名（图鉴/配方架共用一套）。服务端出一份，
// 免得前端再重复维护一遍（用户 m05744 第 4 条加了成品图鉴，分类要显示中文）。
const GOOD_CATEGORY_LABEL = {
  potion: "药水",
  // 2026-11-23 用户 m09958（配方架「肉羹」详情截图）+ 追问后拍板：
  // 菜、汤、糕点、饮品这一批标「食物」，回复药水这类还叫「药水」；
  // 三种墨水不能喝、是写卷轴的原料，标「材料」。
  food: "食物",
  ink: "材料",
  scroll: "卷轴",
  gear: "装备",
  // 2026-11-19 用户 m02553 第 1 条「图1装备和工具类型分开」：
  // 采集工具（矿工灯/镐/鱼竿/背篓…）在配方表里都挂在 category="gear" 名下，
  // 于是配方架、炼金大锅里它们跟刀剑护甲挤在同一个「装备」页签里。
  // 这里单独给它们一个显示用分类 `tool`（见 catOf），价格/行情仍旧走 gear —— 
  // CATEGORIES 里没有 tool，改 category 本身会让 marketPrice 找不到行情行。
  tool: "工具",
  curio: "小物",
  skill: "技能",
  // 2026-12-27 用户拍板（中间产物显示分类）：金属锭归「素材」，共享部件 / 飞艇件归「特殊物品」。
  material: "素材",
  special: "特殊物品",
};

// 显示用分类（用户 m02553 第 1 条）：采集工具从「装备」里拆出来单列一档。
// 判据只看配方效果里的 slot === "tool" —— 那就是「背在工具栏里、出门才生效」的那 15 张，
// 跟穿在身上 12 格的装备是两回事。
//
// 2026-11-23 用户 m09958（配方架「肉羹」详情截图「类型改成食物」）+ 追问后拍板：
// 「只有菜、汤、糕点、饮品算食物（约 11 条），回复药水这类药仍叫药水」+「墨水改成材料」。
// 判据没法靠字段推 —— 回复药水也带 hunger(25)，但它算药；
// 所以这一档用白名单点名，加进新菜要来这里补 id。
const FOOD_RECIPES = new Set([
  // 用户点名的那 11 条
  "potion_meat", "potion_nutri", "potion_wool", "potion_sea", "potion_deep",
  "potion_apple", "potion_jelly", "potion_grill", "potion_pancake", "potion_stew",
  "potion_honey", "potion_starfall",
  // 同一批补进来的汤 / 茶（字面上就是「汤」「茶」，和药水不是一类）
  "potion_herbbrew", "potion_moontea", "potion_tea",
  // 2026-12-23 恶搞食物（m07933）：饭、汤、炖菜、咖啡、汽水、辣椒
  "food_leftover", "food_spicysoup", "food_sourstew", "food_jittercoffee",
  "food_starsoda", "food_dragonchili",
]);

export function catOf(recipeId, category) {
  if (category === "gear") {
    const eff = recipe(recipeId)?.[5] || {};
    if (eff.slot === "tool") return "tool";
    // 2026-12-27 用户拍板：中间产物不再和刀剑护甲混在一起显示。
    // 只改显示分类（cat），底层 category 仍是 gear —— 行情/配方数据不动。
    if (eff.ingot) return "material"; // 金属锭算素材
    if (eff.type === "component") return "special"; // 毛坯 / 飞艇件算特殊物品
  }
  if (category === "potion") {
    const e = recipe(recipeId)?.[5] || {};
    if (e.type === "ink") return "ink";
    if (FOOD_RECIPES.has(recipeId)) return "food";
  }
  return category;
}

// DLC 配方（2026-11-22 用户 m05249）：「DLC那个是非技能学的配方只是列出来，
// 不需要在技能栏显示，你把比如小玩具这种配方全部放DLC 魔女武装和四叶草系列也是」。
// 判据和 progress.mjs 的 isQuestOnlyRecipe 同源（四叶草 clover_ / 魔女武装 witch4~6_），
// 再加小玩具这一类（curio）。这三批不进技能树、不能花炼金点学，只在成品图鉴里列出来。
export function isDlcRecipe(recipeId, category) {
  if (category === "curio") return true;
  return /^clover_/.test(recipeId) || /^witch[456]_/.test(recipeId);
}

// 「这张配方在技能树里能不能看见」（2026-11-23 用户 m09080
// 「把小物还有没有放到技能树的配方全部丢到DIY里面，至少我知道有哪些」）。
// 判据就是生效布局里的节点：有节点且没 hidden 才算树里看得见。
// 布局文件不存在（老存档 / 没做过编辑器）时一律当成「都在树里」，
// 这时只按 isDlcRecipe 判，行为和以前完全一样。
export function isTreeRecipe(recipeId) {
  const lay = layoutRaw();
  if (!lay || !lay.nodes) return true;
  const n = lay.nodes[`r:${recipeId}`];
  return !!(n && !n.hidden);
}

// 图鉴里「算 DIY」= 技能树里看不见的，全部算。
// 用户的说法是「至少我知道有哪些」—— 所以 DIY 页要是「树外全量清单」，
// 不能只挑小玩具/魔女/四叶草三批，否则那些被 hidden 掉的普通配方就谁也看不见了。
export function isDiyRecipe(recipeId, category) {
  return isDlcRecipe(recipeId, category) || !isTreeRecipe(recipeId);
}

// 「这件东西能不能卖」（2026-12-03 用户：「任务给的限定物品有没有标注不能出售，
// 比如四叶草的部件」）。任务/成就给的限定件卖掉等于把任务线换成了几枚金币，
// 所以统一在这里判一次，上架、工房卖、工会柜台卖三条路共用同一条判据。
export function noSellReason(recipeId) {
  const id = String(recipeId || "");
  if (!id) return "";
  const eff = recipe(id)?.[5] || {};
  // 2026-12-27 用户拍板：中间产物（金属锭 / 共享部件 / 飞艇件）不能售卖。
  if (eff.ingot || eff.type === "component") return "特殊物品";
  if (/^part_/.test(id)) return "任务部件";
  // 只锁「任务给的限定件」；成就发的图纸做出来的套装是正常装备，能卖。
  if (eff.questOnly) return "任务专属";
  if (/^clover_/.test(id) || /^witch[456]_/.test(id)) return "任务专属";
  return "";
}

// 配方获取方式的中文（用户 m05744 第 4 条）。三个来源来自 progress.mjs 的 RECIPE_SOURCE：
//   tree  = 炼金技能树里花炼金点学的
//   shop  = 配方小铺 / 装饰品类里买的
//   quest = 委托给的（四叶草、魔女武装那一批，学不了只能做任务拿）
const RECIPE_SOURCE_LABEL = {
  tree: "炼金技能树里学（花炼金点）",
  shop: "配方小铺买",
  quest: "委托给（学不了）",
  // 2026-11-23：贤者之石走炼金天赋「等价」解锁，不在树上也不在货架上。
  talent: "炼金天赋「等价」点出来",
  // 2026-12-12 鱼鱼 fb:mxkes8vw：青铜锭这些金属锭是铁匠铺的柜上卖的，
  // 原来这张表漏了 smith 键 ⇒ 面板/摘要都落进「还不清楚怎么来的」或「成就给的（买不到）」。
  smith: "铁匠铺的柜上买（六座城卖的不是同一批）",
  // 2026-11-24 用户 m00360：南方海角八城的城市成就发图纸（鲸鱼八件套）。
  // 这条不是「买不到」而是「不该买」—— 走遍八城本身就是奖励前提。
  achievement: "成就给的（走遍南方海角八城）",
  // 学园学分兑换（2026-12-26 用户 m02307）。
  credit: "学园学分兑换（校长办公室）",
};

export function workshopInitial(now) {
  return {
    gold: 120,
    // 学园学分（2026-12-26 用户 m02307）：学校委托额外给、到校长室兑换 3.5 阶装备。
    credits: 0,
    creditBought: {}, // 校长室兑换记录：货品 id → 已兑次数
    // 船坞工票（2026-12-28 浮空群岛主线）：浮空各城每日委托 + 云海造船各段给，到空港船坞换补给。
    dockTickets: 0,
    dockBought: {}, // 船坞兑换记录：货品 id → 已兑次数
    // 2026-12-28 v2（用户 m08156 F「就用现在的」）：学园学分 / 船坞工票的「累计获得」总账。
    // 只增不减 —— 花掉不影响任务链的累计门槛（creditsEarned / dockTicketsEarned）。
    creditsEarned: 0,
    dockTicketsEarned: 0,
    // 2026-12-28 v2 限购（用户 m08156 C）：按「本周 / 今天」记的已兑次数，刷新周期自然归零。
    creditPeriod: {}, // id → { key, n }
    dockPeriod: {},
    materials: {}, // id → 数量
    goods: [], // 成品，见 makeGood()
    equipment: {
      hand: null,
      offhand: null,
      // 2026-11-18 用户 m06394「装备栏再加 头部 腰部这样一共12个栏」：这两格是新的，
      // 老存档由 ensure() 里的「品类不匹配就摘下重放」补齐，新档直接给 null。
      head: null,
      gloves: null,
      charm: null,
      waist: null,
      foot: null,
      trinket1: null,
      trinket2: null,
      alchemy1: null,
      alchemy2: null,
      alchemy3: null,
    },
    known: [...START_RECIPES],
    skills: [], // 用战斗点学会的战斗技能，永久可用
    // 2026-11-17 用户 m03974「炼金技能用的是炼金等级的技能点和战斗无关别搞混淆了」：
    // 炼金技法树的节点单独存一份，跟战斗技能完全分开两套点池。
    alchemyNodes: [],
    // 2026-11-17 用户 m03193「天赋还没做每5级一个点，天赋分为战斗/魔法/炼金/旅行
    //   每种5个天赋技能…到100级最后一个点」：天赋单独一格，记「天赋 id → 已点级数」。
    //   点池按战斗等级算（每 5 级 1 点，满级 20 点），跟战斗技能点、炼金技法点都不共池。
    talents: {},
    crafts: 0,
    sales: [],
    learnedAt: {},
    found: {}, // 图鉴：素材 id → 第一次捡到的时间
    // 用户 m05744 第 4 条「素材要显示……累计获取数量」：found 只记第一次到手的时间，
    // 数量得另开一本总账（储物箱里的 count 会被炼金扣掉，拿它当「累计获取」是错的）。
    gained: {}, // 图鉴：素材 id → 累计到手件数
    // 用户 m05744 第 4 条「成品要显示炼成数量（以后做成就用）」：按配方累计成功炼成的件数。
    // 失败品不算（炸锅炸出来的是另一回事，记在 fails 里）。
    crafted: {}, // 图鉴：配方 id → 累计炼成件数
    fails: [], // 失败品收藏：每次炸锅留一条，纯记录，东西照样进成品库能卖
    claimedDay: "",
    claimedDaily: {}, // 每日委托一天多单：日期 → 已交的序号数组（2026-11-08）
    weekClaimed: "", // 已经交过的周委托（周 key，如 2026-W46）
    // 历史委托：每交一次记一条，委托面板底下的「历史委托」读它（2026-11-08 用户要求）
    claimHistory: [],
    shopBought: {}, // 工会小卖部：货品 id → 买过的日期（每天每种限一次）
    stallBought: {}, // 集市摊子：货品 id → 买过的日期（用户 m20910）
    // 具名任务链（任务包 9）：chainId → { accepted: bool, done: [stageId…] }。
    // 只有 done 里的阶段算交过，交过才发奖、才解锁下一阶段 —— 所以这里天然幂等：
    // 同一个 stageId 不会进数组两次（发奖前会查）。
    quests: {},
    seededAt: now,
  };
}

const goodsById = (w) =>
  new Map((w.workshop.goods || []).map((g) => [g.uid, g]));
// 当前炼金阶位（等级系统，用户 m02685/m03197）。
// 委托派单、配方门槛都用它 —— 别各处再自己算一遍 ceil(level/10)。
const myTier = (w) => tierOfLevel(levelsOf(w).alchemy.level);
export const effects = (w) => {
  // 老存档（从旧小屋复制来的 world.db）里没有 workshop 字段，settle 一上来就会
  // 通过这里问装备加成 —— 所以这里得先把结构补全，不能假定调用方已经 ensure 过。
  const s = ensure(w);
  // 2026-11-17 用户 m03116 第 2 条：采集工具挪到工具栏了，`w.backpack` 里
  // 记的是它们那几件成品的 uid，得一起算进加成（见 effectsOf 的 carried 参数）。
  const out = effectsOf(w.workshop.equipment, goodsById(w), s.skills, w.backpack || []);
  // 2026-11-24 用户 m00571：「集齐一套（不算武器）额外的甩尾技能」。
  // 必须补在 :334 拍 gear 快照**之前** —— 否则面板「装备加成」里看不到这条，
  // 玩家会以为套装没生效（战斗里却放得出来），那种「面板与实战不一致」是最难查的。
  if (whaleSetComplete(w) && !out.skills.includes(WHALE_SKILL)) {
    out.skills.push(WHALE_SKILL);
  }
  // 2026-11-17 用户 m03116 第 4 条：「把所有属性全部显示，前面是总属性，
  // 装备加成的后面用括号 HP 30 (+10)」⇒ 得留一份「纯装备 + 技能」的数。
  // 这一份必须在叠等级成长与天赋**之前**拍下来，否则括号里会混进等级。
  out.gear = { ...out, attrBoost: { ...(out.attrBoost || {}) }, skills: [...(out.skills || [])] };
  // 2026-11-17 用户 m03116 第 1 条：三格炼金装备是「使用类」的独一档 ——
  // 它们不参与被动加成，而是战斗里能手动放的一手（`combat.fight()` 读 stats.alchemyGear）。
  // 「一轮战斗（到打完BOSS）每种只能使用一次」由 fight() 内部的 usedAlchemy 记账，
  // 这里只负责把穿着的三件挑出来。
  {
    const all = goodsById(w);
    out.alchemyGear = [];
    for (const slot of slotsOfKind("alchemy")) {
      const uid = w.workshop.equipment?.[slot];
      if (!uid) continue;
      const g = all.get(uid);
      if (!g) continue;
      const e = recipe(g.recipeId)?.[5] || {};
      out.alchemyGear.push({
        uid,
        slot,
        label: g.label,
        // 2026-11-19 任务包 12：用户 m03116 第 1 条的原话是「每种只能使用一次」，
        // 而记账一直按 uid —— 于是同一款爆弹带两件就能放两次。带上种类（配方 id），
        // fight() 那边按 uid **和**种类两头查，才是「每种一次」。
        recipeId: g.recipeId,
        use: e.use || "burst",
        element: e.element === "magic" ? "magic" : "physical",
        power: e.power || 1.5,
        pierce: e.pierce || 0,
        weaken: e.weaken || 0,
        // 2026-11-23 用户 m11081 补的四种新用法（原来只透传上面五个字段，
        // 所以 drain/barrier/purge 的数值到了 combat 那边全是 undefined）：
        //   heal      —— 回血比例（治疗结晶 / 净化）
        //   drainMp   —— 吸魔比例（按魔力上限算）
        //   restoreMp —— 净化直接回的魔力绝对值
        //   guard     —— 结界给自己叠的减伤
        heal: e.heal || 0,
        drainMp: e.drainMp || 0,
        restoreMp: e.restoreMp || 0,
        guard: e.guard || 0,
      });
    }
  }
  // 战斗等级的属性成长（用户 m03383「战斗等级提升后属性值好像没加？」）。
  // 加在这里而不是 fight() 里，是为了让面板显示的数、真正进战斗的数完全一致。
  const growth = levelGrowth(levelsOf(w).battle.level);
  out.atk += growth.atk;
  out.mag += growth.mag;
  out.def += growth.def;
  out.mdef += growth.mdef;
  out.spd += growth.spd;
  // 2026-11-13 用户 m01589 拍板第 5 条 B「HP 加上等级加成」：每级 +2，
  // 和装备/技能给的 hp 一起在 combat.fight() 里叠到精力上（见 maxHpOf）。
  out.hp += growth.hp;
  // 2026-11-16 用户 m14267：HP / MP / SP 三条分开，后两条也跟着等级长。
  // 魔力上限跟魔攻走、体力上限跟物攻走；随战斗属性统一 1/10，防止等级只缩攻击不缩资源。
  // 高等级仍需靠技能树与装备决定资源续航，而不是无限烧蓝烧体。
  out.mp = (out.mp || 0) + growth.mag * 0.3;
  out.sp = (out.sp || 0) + growth.atk * 0.3;
  // 2026-11-24：MP 池整体 ×1.5 + 常驻回蓝 +6%。
  // 起因：法系在三、四阶头目点整趟败率 83%（沉塔遗迹 / 龙眠雪山）。逐场日志显示
  // 不是伤害不够、也不是太脆 —— 是打头目前蓝已经见底（残蓝 1~4 点），最后两回合只能普攻。
  // 实测：MP×1.5 单独把 t3 败率从 14/420 降到 1/420、t4 从 10/300 降到 2/300；
  // 再叠 +6% 回蓝后两者都归零。SP 不跟着改（物理那条线本来就不缺体力）。
  //
  // 2026-12-07 用户 m02508「A方案」：常驻回蓝 6% → 9%。
  // 起因：那次只修到三、四阶，五阶之后又缺回来了。逐场数过：魔法技均价按阶
  // 9 / 15 / 24 / 37 / 54 / 78 点，蓝池 48 / 64 / 81 / 97 / 113 / 121，
  // 满蓝只够放 5.1 / 4.3 / 3.4 / 2.7 / 2.1 / 1.6 发，回满一发要
  // 3.1 / 3.7 / 4.8 / 6.1 / 7.6 / 11.1 回合 —— 越到高阶回蓝越跟不上消耗。
  // 跑真实连战（含场间扎营回 50%）后只有 T4 和 T5 缺蓝：T4 有 12.6% 的手
  // 在平A、T5 有 20.4%，收场蓝剩 0~2 点；T3 / T6 不缺。
  // 实测 6% → 9% 后：T4 通关率 57% → 100%、T5 78% → 100%，平A占比全部归零，
  // T6 不受影响（本来就 100%）。比「高阶消耗打折」干净：打折方案 T5/T6 能到
  // 100% 但 T4 只到 70%，因为 T4 是蓝池小 + 消耗高双碰头。
  // 只动回蓝、不动任何技能数值与消耗。
  out.mp = Math.round(out.mp * 1.5);
  out.mpRegen = Math.min(0.2, (out.mpRegen || 0) + 0.09);
  // 2026-12-07 用户 m02826「6%」：给物理线补一条常驻回体，和魔力对齐。
  // 起因：战技吃体力、魔法吃魔力，两条都是「放技能」，但上面那行只给了魔力 ——
  // 体力每回合回 0 点，五阶体力池 89、技能平均耗 27 体，**满体力只够放 3 发**，
  // 之后整场只能普攻。五阶头目战实测：12 次出手累计 12599 点，头目 13128 血，
  // 差 529 点因为体力先见底而输；四阶 / 六阶同样栽在这一点上。
  // 定档实测（严格连战口径，必须真的打到头目并打赢，每格 80 趟）：
  //   不回  → 三阶 85% / 四阶 11% / 五阶 3%  / 六阶 13%
  //   回 3% → 三阶 99% / 四阶 35% / 五阶 50% / 六阶 65%（四、五阶仍不够）
  //   回 6% → 三阶 98% / 四阶 98% / 五阶 95% / 六阶 98%（四~六阶普攻占比全部归零）
  //   回 9% → 全 99~100%（等于把难度抹平，五阶那点紧张感没了）
  // 取 6%：刚好够用，五阶还留 5% 败率。
  // 只动体力回复，不动任何技能耗体、不动兵器数值、不碰魔法侧（法系看 mpRegen）。
  out.spRegen = Math.min(0.2, (out.spRegen || 0) + 0.06);
  out.growth = growth;
  // 2026-11-17 用户 m03193/m03928：天赋四系（战斗/魔法/炼金/旅行）的加成也汇总进来。
  // 单独存一份原值 `talent`，因为战斗里「连击 / 怒气转伤 / 绝境反杀」这类要在
  // fight() 内部按回合动态算，不能直接拍进 atk/mag（拍进去就等于常驻）。
  const tl = applyTalents(s.talents);
  out.talent = tl;
  out.pierce = (out.pierce || 0) + tl.pierce;
  out.first = (out.first || 0) + tl.first;
  out.extra = (out.extra || 0) + tl.extra;
  out.duration = Math.max(0.6, Math.min(1.15, out.duration + tl.duration));
  out.bonus = (out.bonus || 0) + tl.bonus;
  // 魔力上限跟魔攻走（见上），天赋的「魔力涌流」按百分比再抬一档。
  if (tl.mpBoost) out.mp = Math.round(out.mp * (1 + tl.mpBoost));
  // 战意沸腾：开场那一份由 fight 结算，持续回体在总效果里只占一半。
  if (tl.spStart) out.spRegen = Math.min(0.2, (out.spRegen || 0) + tl.spStart / 2);
  // 2026-11-23 用户 m09224 新增的四条常驻侧天赋（战斗/炼金/旅行各一条）：
  //   「魔法精通」法术省蓝 → mpCostRate 打折（combat.mjs 里 clamp 0.3~1，这里先算好）；
  //   「口才」买入折扣 → 单独一个 buyRate，卖出那侧走 effects.sellBonus，别混；
  //   「夜行」夜行精力减免 → nightFree（world.mjs 的 nightHour 那段读）；
  //   「休息」旅社恢复加成 → innRest（world.mjs 的 inn 分支读）。
  // 这些字段都在 effects() 的外层（battleStats 之外的地方也要能读到），所以拍在 out 上。
  if (tl.mpSave) out.mpCostRate = Math.max(0.5, (out.mpCostRate ?? 1) * (1 - tl.mpSave));
  out.nightFree = Math.max(0, Number(tl.nightFree) || 0);
  out.innRest = Math.max(0, Number(tl.innRest) || 0);
  out.huntExp = Math.max(0, Number(tl.huntExp) || 0);
  out.sellBonus = Math.min(0.4, (out.sellBonus || 0) + (Number(tl.haggle) || 0));
  out.buyRate = Math.max(0, Number(tl.haggleBuy) || 0);
  out.eyeGather = Math.max(0, Number(tl.eyeGather) || 0);
  out.weirdFish = Math.max(0, Number(tl.weirdFish) || 0);
  out.sageRecipe = (tl.sageRecipe || 0) > 0;
  // 2026-11-23 用户 m11081：把生效中的临时增益（buffs.mjs）叠进来。
  // 字段名和 effectsOf() 汇总出的完全一致，所以这里只是相加 —— combat 那边不用改。
  // 用兵营药/力量药这类挂上 atkPct/defPct/magPct/mdefPct/pierce/guard/extra/rare。
  const bf = sumBuffs(w);
  for (const [k, v] of Object.entries(bf)) {
    if (!Number.isFinite(v) || !v) continue;
    out[k] = (out[k] || 0) + v;
  }
  // 界面上那句「现在挂着什么」，以及战斗/出门要扣次数的时机判断。
  out.buffs = describeBuffs(w);
  return out;
};

export function ensure(w) {
  if (!w.workshop || typeof w.workshop !== "object")
    w.workshop = workshopInitial(Date.now());
  const s = w.workshop;
  if (typeof s.credits !== "number" || !Number.isFinite(s.credits)) s.credits = 0;
  if (!s.creditBought || typeof s.creditBought !== "object") s.creditBought = {};
  if (typeof s.dockTickets !== "number" || !Number.isFinite(s.dockTickets)) s.dockTickets = 0;
  if (!s.dockBought || typeof s.dockBought !== "object") s.dockBought = {};
  // 2026-12-28 v2：累计总账（老档没有 —— 拿现有余额兜底当起点，总比全 0 好）。
  if (typeof s.creditsEarned !== "number" || !Number.isFinite(s.creditsEarned))
    s.creditsEarned = Math.max(0, Number(s.credits) || 0);
  if (typeof s.dockTicketsEarned !== "number" || !Number.isFinite(s.dockTicketsEarned))
    s.dockTicketsEarned = Math.max(0, Number(s.dockTickets) || 0);
  if (!s.creditPeriod || typeof s.creditPeriod !== "object") s.creditPeriod = {};
  if (!s.dockPeriod || typeof s.dockPeriod !== "object") s.dockPeriod = {};
  if (!s.materials) s.materials = {};
  if (!Array.isArray(s.goods)) s.goods = [];
  if (!s.equipment) s.equipment = workshopInitial(Date.now()).equipment;
  // 老存档只有四格（hand/foot/charm/tool），后来的档有六格（多了 offhand/trinket）。
  // 工具和饰品现在各拆成两格：老的那件迁到「一」，第二格留空。
  for (const [from, to] of Object.entries(LEGACY_SLOT)) {
    if (Object.prototype.hasOwnProperty.call(s.equipment, from)) {
      if (!s.equipment[to]) s.equipment[to] = s.equipment[from];
      delete s.equipment[from];
    }
  }
  // 2026-11-17 用户 m03116 第 1 条：tool1/tool2 两个装备格撤掉了，采集工具搬去工具栏。
  // 老存档里那两格上的东西不能就这么丢掉（都是花材料炼的），迁进 s.tools。
  if (!Array.isArray(s.tools)) s.tools = [];
  for (const old of ["tool1", "tool2"]) {
    const uid = s.equipment?.[old];
    if (uid && !s.tools.includes(uid)) s.tools.push(uid);
    if (s.equipment) delete s.equipment[old];
  }
  for (const slot of SLOTS)
    if (!Object.prototype.hasOwnProperty.call(s.equipment, slot))
      s.equipment[slot] = null;
  // 别处可能留着已经不认识的格子名，一并清掉，免得「穿在 ghost 上」看不见。
  for (const key of Object.keys(s.equipment))
    if (!SLOT_BY_ID.has(key)) delete s.equipment[key];
  // 手套以前算「手上」，老档里它可能还挂在主手格 —— 按品类把位置纠正过来。
  // 两段式：先把放错的都摘下来，再逐件找对应品类的空格，避免互相覆盖。
  const byUid = new Map(s.goods.map((g) => [g.uid, g]));
  const misplaced = [];
  for (const id of SLOTS) {
    const uid = s.equipment[id];
    if (!uid) continue;
    const g = byUid.get(uid);
    // 悬空 uid（那件成品已经不在了）：直接清掉
    if (!g) {
      s.equipment[id] = null;
      continue;
    }
    const kind = recipe(g.recipeId)?.[5]?.slot;
    if (!kind || !slotsOfKind(kind).length) continue; // 看不出品类就先不动
    // 2026-11-23 用户 m09224「双持」：副手格本来只收盾（kind "offhand"），
    // 现在点了双持 / 泰坦之握之后副手能放兵器（recipe 的 kind 是 "hand"）。
    // 所以「副手格 + hand 品类」是合法组合，不能被当成放错位置挪回主手。
    const kindOk =
      kind === SLOT_BY_ID.get(id).kind || (SLOT_BY_ID.get(id).kind === "offhand" && kind === "hand");
    if (!kindOk) {
      s.equipment[id] = null;
      misplaced.push([uid, kind]);
    }
  }
  for (const [uid, kind] of misplaced) {
    const targets = slotsOfKind(kind);
    // 2026-11-23 用户 m09224：兵器（kind "hand"）有主副手两个可用格。放错位置时
    // 先找自己品类那一格（hand），但副手格如果空着且点了双持，也是合法落点 ——
    // 之前这里会把它硬塞回主手，等于每次 ensure() 都把副手武器摘掉。
    const tlFix = applyTalents(s.talents || {});
    const dualFix = (tlFix.dualWield || 0) > 0 || (tlFix.titanGrip || 0) > 0;
    const pool = kind === "hand" && dualFix ? ["hand", "offhand"] : targets;
    const to = pool.find((x) => !s.equipment[x]) || pool[0];
    s.equipment[to] = uid;
  }
  if (!Array.isArray(s.known) || !s.known.length)
    s.known = [...START_RECIPES];
  if (!Array.isArray(s.skills)) s.skills = [];
  // 2026-11-18 用户 m03384/m03386 把技能表整批换成设定集的 210 条（sb001…sb210）之后，
  // 老存档里的技能 id（final_shot / tail_whip / assault / herbalist / windmill 这批）
  // 在 SKILLS 里一个都查不到 —— 不清理的话「已学会的技能」那页永远显示 0 个，
  // 而且技能页签里看到的是空的（用户 m06394 刚加的页签，一进去就空着像坏了）。
  // 学过的点不退，只把查不到的 id 剔掉。
  if (s.skills.some((id) => !SKILLS[id])) s.skills = s.skills.filter((id) => SKILLS[id]);
  if (!Array.isArray(s.alchemyNodes)) s.alchemyNodes = [];
  // 2026-11-17 用户 m02472：技法树从「品类×阶」的 16 个聚合节点改成一条配方一个节点
  // ⇒ 老存档里的 gear2 / potion1 这些 key 在 ALCHEMY_TREE 里已经查不到了，
  //   留着会被 pointsOf 算成花掉的点数（还显示不出来）。这里清掉，
  //   已经学会的配方留在 s.known 里不动 —— 学过的不会因为节点没了就变回没学过。
  else s.alchemyNodes = s.alchemyNodes.filter((k) => ALCHEMY_TREE[k]);
  if (!s.talents || typeof s.talents !== "object") s.talents = {};
  // 2026-11-13 用户 m00440：技能卷轴那一整类配方取消了（技能改成买来即会 / 周委托给）。
  // 老存档里可能还留着 skill_* 的「已学会配方」和没吃掉的卷轴成品 —— 那些 id 已经
  // 在 RECIPES 里查不到了，留着会在配方架/成品库里渲染成一行空白，这里顺手清掉。
  if (s.known.some((id) => !recipe(id)))
    s.known = s.known.filter((id) => recipe(id));
  if (s.goods.some((g) => g.category === "skill" || !recipe(g.recipeId)))
    s.goods = s.goods.filter((g) => g.category !== "skill" && recipe(g.recipeId));
  if (!Array.isArray(s.sales)) s.sales = [];
  if (!s.found || typeof s.found !== "object") s.found = {};
  // 用户 m05744 第 4 条：图鉴要显示「累计获取数量」与「累计炼成数量」。
  // 老存档没有这两本账 —— 拿储物箱余量兜底当起点，总比全 0 好（至少不会出现
  // 「箱子里有 12 个、图鉴写着到手 0 个」这种自相矛盾的画面）。
  if (!s.gained || typeof s.gained !== "object") s.gained = { ...s.materials };
  if (!s.crafted || typeof s.crafted !== "object") s.crafted = {};
  if (!Array.isArray(s.fails)) s.fails = [];
  if (typeof s.weekClaimed !== "string") s.weekClaimed = "";
  if (!Array.isArray(s.claimHistory)) s.claimHistory = [];
  // 每日委托从「一天一单」改成「一天三单」：老档的 claimedDay 表示那天的单已交，
  // 迁到 claimedDaily（只算第 0 单，另外两单照常可接）。
  if (!s.claimedDaily || typeof s.claimedDaily !== "object") s.claimedDaily = {};
  if (s.claimedDay && !Array.isArray(s.claimedDaily[s.claimedDay]))
    s.claimedDaily[s.claimedDay] = [0];
  // 加「历史委托」之前交过的单没有记录，这里补回来：claimedDay / weekClaimed 还留着日期，
  // 拿那天的委托公式重算一遍就能知道交的是哪件、拿了多少 —— 不补的话老档打开是空的。
  if (s.claimedDay && !s.claimHistory.some((h) => !h.weekly && h.day === s.claimedDay)) {
    const old = commissionFor(s.claimedDay, s.known);
    if (old)
      s.claimHistory.push({
        at: Date.parse(s.claimedDay + "T12:00:00+08:00") || 0,
        weekly: false,
        day: s.claimedDay,
        recipeId: old.recipeId,
        label: recipe(old.recipeId)[1],
        reward: old.reward,
      });
  }
  if (s.weekClaimed && !s.claimHistory.some((h) => h.weekly && h.day === s.weekClaimed)) {
    const oldW = weeklyCommissionFor(s.weekClaimed, s.known);
    if (oldW)
      s.claimHistory.push({
        at: weekStartAt(s.weekClaimed),
        weekly: true,
        day: s.weekClaimed,
        recipeId: oldW.recipeId,
        label: recipe(oldW.recipeId)[1],
        reward: oldW.reward,
      });
  }
  if (!s.shopBought || typeof s.shopBought !== "object") s.shopBought = {};
  // 集市（用户 m20910）是后来加的，老存档没这个字段。
  if (!s.stallBought || typeof s.stallBought !== "object") s.stallBought = {};
  // 具名任务链（任务包 9）是后来加的，老档没有 —— 给空对象，不能给 undefined，
  // 否则 questPanel() 里 `quests[chain.id].done` 直接炸。
  if (!s.quests || typeof s.quests !== "object") s.quests = {};
  // 从旧档补图鉴：箱子里已有的素材说明她捡到过，只是那时候还没有图鉴。
  for (const id of Object.keys(s.materials))
    if (!s.found[id]) s.found[id] = s.seededAt || Date.now();
  return s;
}

export function storageUsed(w) {
  const s = ensure(w);
  return Object.keys(s.materials).length + s.goods.length;
}
export function storageMax(w) {
  // 2026-11-12 用户 m16144：箱容量不再设上限（只按「多少格」展示，不做拦截）。
  void w;
  return Infinity;
}

// ── 采集回来的素材进箱 ───────────────────────────────
export function addMaterials(w, ids, events, at, tripId) {
  const s = ensure(w);
  const added = [];
  const dropped = [];
  for (const id of ids) {
    if (!material(id)) continue;
    // 用户 m16144：总量不设限，但同一样素材最多 99 份，再多就装不下了。
    if ((s.materials[id] || 0) >= STACK_MAX) {
      dropped.push(id);
      continue;
    }
    s.materials[id] = (s.materials[id] || 0) + 1;
    if (!s.found[id]) s.found[id] = at;
    // 用户 m05744 第 4 条：图鉴要「累计获取数量」（以后做成就用）——
    // 不能拿 s.materials[id] 顶，那个数会被炼金/卖掉扣下去。
    if (!s.gained || typeof s.gained !== "object") s.gained = {};
    s.gained[id] = (s.gained[id] || 0) + 1;
    // 用户 m03131「旅社…只能练成当前旅途中的材料」：记下每样料最后一次到手的时间，
    // 旅社炼金只认「这趟上路之后」的料。
    if (!w.matAt || typeof w.matAt !== "object") w.matAt = {};
    w.matAt[id] = at;
    added.push(id);
  }
  for (const id of added) {
    events.push({
      id: randomUUID(),
      type: "material_gained",
      at,
      data: { item: id, tripId },
    });
  }
  if (dropped.length) {
    events.push({
      id: randomUUID(),
      type: "storage_full",
      at,
      data: { dropped, tripId },
    });
  }
  return added;
}

// ── 炼金 ─────────────────────────────────────────────
function makeGood(w, recipeId, result, now, extra = null) {
  const r = recipe(recipeId);
  const s = ensure(w);
  const g = {
    uid: randomUUID(),
    recipeId,
    label: result.label,
    baseLabel: r[1],
    category: r[2],
    score: result.score,
    quality: result.quality,
    qualityLabel: result.qualityLabel,
    value: result.value,
    tint: result.tint || null,
    price: null, // 非 null = 已上架
    craftedAt: now,
  };
  // 分步合成（任务包 10）：把前件留下的痕迹记在成品上，
  // 前端详情页可以据此说「这一件是从某一件素坯赋色来的」，也方便日后做图鉴。
  if (extra) Object.assign(g, extra);
  s.goods.push(g);
  return g;
}

// 一次最多炼 BATCH_MAX 份：素材按份数扣，每份独立摇品质（可能连炸两次）
export const BATCH_MAX = 5;

// 自己的飞空艇（2026-11-29 用户 m03102 定的收益 A）：
// 八件套每样都「炼成过」就算装好了船 —— 判定用炼制账本而不是当前手上的成品，
// 跟任务链同一口径（「按你的炼制记录结算，不会吃掉你的装备」），卖掉也不会失去航程。
// 部件 id 顺序与 SHIP_PARTS / 任务链八段一致（alchemy.mjs 的 SHIP_PARTS）。
export function hasOwnAirship(w) {
  const done = w?.workshop?.crafted || {};
  for (const id of SHIP_PARTS) if (!(Number(done[id]) > 0)) return false;
  return true;
}

/* 投料对不上时，把「哪一格缺、缺的是什么标签、你投的那几样各有什么标签」说清楚。
 * 2026-11-27 鱼鱼反馈 fb:mwsyp3sy：「羽毛风铃要兽+草，我投鸟羽+发光菌，
 * 它只回一句『储物箱里没有这种素材』——鸟羽明明在柜子里，到底缺什么看不出来」。
 * 实测确认：鸟羽(兽/羽) 能顶「兽」，发光菌(菌/光) 顶不了「草」，
 * 所以真正的问题是**第二格缺草**，不是「没有这种素材」。
 * ⇒ 原来的两句报错（`储物箱里没有这种素材` / `投料和配方对不上`）都是「症状」，
 *   玩家听完不知道该换什么。这里复刻 brew() 的槽位匹配顺序，逐格找断点。 */
function explainPick(rid, picked, materials) {
  const slots = recipe(rid)?.[3] || [];
  const pool = [...(picked || [])];
  const tagsOf = (id) => (material(id)?.[4] || []).map((t) => `${t}`);
  const nameOf = (id) => material(id)?.[1] || id;
  // 2026-12-02 鱼鱼 fb:mwsyp3sy 续：光说「第 2 格差草」还不够 —— 她要知道**柜里哪样能顶**。
  const ownedWithTag = (want) =>
    Object.entries(materials || {})
      .filter(([id, n]) => Number(n) > 0 && (material(id)?.[4] || []).includes(want))
      .map(([id, n]) => `${nameOf(id)}×${n}`);
  for (const [want, n] of slots) {
    for (let i = 0; i < n; i += 1) {
      const idx = pool.findIndex((id) => {
        const m = material(id);
        return m && (id === want || (m[4] || []).includes(want));
      });
      if (idx < 0) {
        const floaters = pool.map((id) => `${nameOf(id)}(${tagsOf(id).join("/") || "无标签"})`);
        const needTxt = slots.map(([w, c]) => `${w}×${c}`).join("、");
        const canUse = ownedWithTag(want);
        const hint = canUse.length
          ? `；你柜里带「${want}」的还有：${canUse.join("、")}，换一个投进去就行`
          : `；柜里也没有带「${want}」的素材，得先去采或者买`;
        return `投料和配方对不上：这一锅要「${needTxt}」，第 ${slots.findIndex((s) => s[0] === want) + 1} 格差「${want}」${
          floaters.length ? `——你投的 ${floaters.join("、")} 里没有带「${want}」标签的` : ""
        }${hint}`;
      }
      pool.splice(idx, 1);
    }
  }
  return "投料和配方对不上";
}

export function craft(w, args, now, events) {
  const s = ensure(w);
  // 便携式炼金套装（用户 m02471）：「背包额外加一个装备，便携式炼金套装，
  // 可以途中搅大锅，不用等回来再炼成」。所以在外面也允许开锅，只要包里带着它。
  const away = !!w.travel.current;
  // 2026-11-22：便携锅也可能是炼出来的 gear_camp_pot（按 uid 记），判定走 bagHasCamp。
  if (
    away &&
    !bagHasCamp(
      { backpack: w.travel.current.backpack || [], workshop: s },
      "pot",
    )
  )
    throw Error("她还在外面，炼金锅没人生火（带上便携式炼金套装就能在路上搅锅）");
  const rid = args.recipeId;
  if (!s.known.includes(rid)) throw Error("这张配方还没学会");
  const picked = Array.isArray(args.picked) ? args.picked : [];
  // 旅社里开锅（用户 m03131）：「背包（素材箱）只能练成当前旅途中的材料」——
  // 在旅社借用大锅时，只认这趟上路之后到手的料，箱子里的陈年存货不给用。
  if (args.atInn && w.travel?.current === null) {
    const since = Number(w.journeySince) || 0;
    const stale = picked.filter((id) => (Number(w.matAt?.[id]) || 0) < since);
    if (stale.length) {
      const names = stale.map((id) => material(id)?.[1] || id).join("、");
      throw Error(`旅社的锅只烧这趟路上采的料，${names}是存货`);
    }
  }
  const wantsComponents = recipeComponents(rid).length > 0 || !!SCROLL_INK[rid];
  if (wantsComponents && !Array.isArray(args.componentUids)) throw Error(`请选择对应的成品部件${SCROLL_INK[rid] ? "（炼金墨水）" : ""}`);
  const count = Math.max(
    1,
    Math.min(BATCH_MAX, Math.round(Number(args.count) || 1)),
  );
  // 批量要按份数校验：每样素材都得够 count 份
  for (const id of picked) {
    if (!(s.materials[id] > 0))
      throw Error(`储物箱里已经没有「${material(id)?.[1] || id}」了`);
    if (s.materials[id] < count)
      throw Error(`素材不够，${count} 份要 ${count} 个这种素材`);
  }
  // ── 分步合成的前件（任务包 10）────────────────────────────────
  // 只能拿储物箱里「没穿在身上、没摆上架」的那一件；一次炼几份就要几件前件，
  // 而且必须按 uid 逐件点，不能拿同一件凑数（这就是「仅消耗选中 uid」）。
  const prec = recipePrecursor(rid);
  let precUids = [];
  if (prec) {
    const ask = Array.isArray(args.precursorUids)
      ? args.precursorUids.map((x) => String(x))
      : args.precursorUid
        ? [String(args.precursorUid)]
        : [];
    const worn = new Set(Object.values(s.equipment || {}).filter(Boolean));
    const byUid = new Map(s.goods.map((g) => [g.uid, g]));
    if (ask.length < count) {
      throw Error(
        `「${prec.label}」要先炼出 ${count} 件素坯才能赋色（现在就选了 ${ask.length} 件）`,
      );
    }
    const seen = new Set();
    for (const uid of ask.slice(0, count)) {
      if (seen.has(uid)) throw Error("同一件素坯不能重复投进两锅里");
      seen.add(uid);
      const g = byUid.get(uid);
      if (!g) throw Error("储物箱里没有这件素坯");
      if (g.recipeId !== prec.recipeId) {
        throw Error(`这一件是「${g.baseLabel || g.label}」，不是「${prec.label}」`);
      }
      if (worn.has(uid)) throw Error("这件素坯正穿在身上，先取下来再赋色");
      if (g.price != null) throw Error("这件素坯还摆在货架上，先下架再赋色");
      precUids.push(uid);
    }
  }
  // ── 共享部件 / 卷轴墨水：按槽位逐项校验 UID，旧素坯机制仍兼容。
  const componentSlots = [...recipeComponents(rid)];
  const inkId = SCROLL_INK[rid];
  if (inkId) componentSlots.push({ recipeId: inkId, count: 1, role: "ink" });
  const componentGoods = [];
  const componentGroups = [];
  const componentUids = Array.isArray(args.componentUids) ? args.componentUids.map(String) : [];
  const usedComponentUids = new Set();
  for (const slot of componentSlots) {
    const group = [];
    for (let i = 0; i < slot.count * count; i++) {
      const uid = componentUids.shift();
      const g = s.goods.find((x) => x.uid === uid);
      if (!g) throw Error(`缺少部件：${slot.recipeId ? recipe(slot.recipeId)?.[1] || slot.recipeId : "元素宝石"}`);
      const ge = recipe(g.recipeId)?.[5] || {};
      const matches = slot.recipeId ? g.recipeId === slot.recipeId : slot.color ? !!ge.color : false;
      if (!matches || usedComponentUids.has(uid)) throw Error("部件类型不对，或同一件被重复使用");
      if (Object.values(s.equipment).includes(uid) || g.price != null) throw Error("已装备或上架的部件不能投入");
      usedComponentUids.add(uid);
      group.push(g);
      componentGoods.push(g);
    }
    componentGroups.push({ ...slot, goods: group });
  }
  // 等级门槛（用户 m02685：「等级不够练成 2 级物品失败率提高」）：
  // 不硬拦，越阶炼就扣品质分、还更容易炸锅。差 1 阶 -14，差 2 阶 -28。
  const lv = levelsOf(w);
  const rtier = recipeTierRaw(rid);
  const pTier = tierOfLevel(lv.alchemy.level);
  const overshoot = Math.max(0, rtier - pTier);
  // 熟练度奖励：做得越多，品质越稳（上限 +16）。
  // 2026-11-09 用户 m12050 指出炼金围裙的「品质 +6」原来被整个丢掉了，
  // 这里把装备加成叠进来（也一并受上限约束，别让它无限涨）。
  // 2026-11-17 用户 m03193：炼金天赋「火候」的 +bonus 也走这条（它本来就在 effects().bonus 里）。
  const effW = effects(w);
  // 熟练度（看她炼过多少锅）单独算一档，上限 +16；
  // 技能/装备/天赋给的 bonus 另算一档，上限 +10，**不再被熟练度那 16 分吞掉**。
  // 2026-11-18 用户 m00516「B A档」补了 7 条炼金职业精通（金属炼成/药剂精通/…都走 bonus），
  // 而老存档 crafts 早就过 32 锅（这份存档 84 锅），原来那句
  // `Math.min(16, 熟练度 + 加成)` 会让新学的一整列加成**一点效果都没有**。
  const craftSkillBonus = Math.min(10, Math.max(0, effW.bonus));
  const craftBonus = Math.min(16, Math.floor(s.crafts / 2)) + craftSkillBonus;
  // 等级给的那一档单独加，不跟熟练度抢那 16 分的上限（否则练满 20 锅以后等级毫无用处）。
  const levelBonus = TIER_QUALITY_BONUS[pTier] - overshoot * TIER_OVERSHOOT_PENALTY;
  // 炼金天赋的「稳手 / 省料 / 余量 / 心得」（用户 m03193 / m03848）。
  const talentA = effW.talent || {};
  // 「稳手」降炸锅概率、「余量」多出一件 —— 这两条以前只在文案里写了、没接线，
  // 2026-11-20 用户 m03848 把天赋改成每条只 1 点，点了必须真生效才说得过去。
  // 2026-11-22 用户 m02702：药剂精通备注「提高药水成功率和品质」——
  //   成功率走这条 slipMul（和天赋「稳手」同一个落点），品质走下面的 bonusByKind。
  const slipMul = Math.max(
    0.25,
    1 - (Number(talentA.brewSuccess) || 0) - (Number(effW.brewSuccess) || 0),
  ) * (args.slipMul === undefined ? 1 : Math.max(0, Number(args.slipMul) || 0));
  const extraGoodP = Math.max(0, Number(talentA.extraGood) || 0);
  // 2026-11-22 用户 m02702：精通里「分门别类的品质加成」（雕刻精通 → 卷轴类）。
  //   `bonusByKind` 的键是配方类别（potion / scroll / gear / curio），见 recipe(rid)[2]。
  const kindOfRecipe = recipe(rid)?.[2] || "";
  const kindBonus = Math.min(8, Math.max(0, Number(effW.bonusByKind?.[kindOfRecipe]) || 0));
  // 2026-11-23 用户 m09224 把天赋「火候」从「品质分 +30」改成「品质分 +20%」
  // ⇒ bonus 不再是一刀切的加分，而是把这一锅的加成整体抬两成。
  const qualityPct = Math.max(0, Number(talentA.qualityPct) || 0);
  const bonus = Math.round((craftBonus + levelBonus + kindBonus) * (1 + qualityPct));
  const results = [];
  for (let i = 0; i < count; i++) {
    // 品质继承（任务包 10）：这一锅用的是第 i 件素坯，它的分数决定赋色起点。
    // 拿一件「完美」素坯去赋色，出来明显比拿「普通」素坯强 —— 否则玩家不会愿意
    // 先把素坯炼好，分步合成又变成纯手续。
    // 映射：素坯 60 分（优良）为基准，每差 4 分传 1 分，上限 ±10。
    let precItem = null;
    let inherited = 0;
    const body = componentGroups.find((x) => x.role === "body")?.goods[i];
    if (body) inherited = Math.max(-10, Math.min(10, Math.round((Number(body.score) - 60) / 4)));
    if (prec) {
      precItem = s.goods.find((g) => g.uid === precUids[i]) || null;
      if (!precItem) throw Error("储物箱里没有这件素坯");
      inherited = Math.max(-10, Math.min(10, Math.round((Number(precItem.score) - 60) / 4)));
    }
    // 2026-12-23 用户 m03367：先查阶位门槛，再进 brew ——
    //   不然「二阶用一阶料」会被 brew 当成合法投料，直接炼出二阶成品。
    const tierProblem = pickTierProblem(rid, picked, s.materials);
    if (tierProblem) throw Error(tierProblem);
    const result = brew(rid, picked, { bonus: bonus + inherited, slipMul, componentGoods, forceSlip: args.forceSlip ?? null });
    if (!result) throw Error(explainPick(rid, picked, s.materials));
    // 四叶草定色（用户 m02553 第 3 条）：brew() 按这锅投进去的属性料算出实际产出
    // 是哪一个赋色版，成品要按 result.recipeId 落库，不能还用投进去的那张素坯配方 id，
    // 否则图鉴/图标/名字全都停在「素坯」上。
    const outRid = result.recipeId || rid;
    if (!recipe(outRid)) throw Error(`成品配方不存在：${outRid}`);
    // 炼金天赋「省料」（用户 m03193）：有概率这一锅不扣料。
    // 2026-11-19 任务包 8：制作类职业精通（手艺/木工/锻造/裁缝/制皮/雕刻/机械/医药）
    // 也走这条 —— effects().materialSave 已在 alchemy.mjs 里封顶 40%，两者直接相加。
    // 2026-11-23 用户 m09224 备注「2个及以上才触发，15%少一份物品素材，并且需要有提示触发省料」
    // ⇒ 只在 count ≥ 2 时开这条；触发时写一条事件，面板才能提示「省料」。
    const saveChance = Math.min(0.4, (Number(talentA.materialSave) || 0) + (Number(effW.materialSave) || 0));
    const saveOne = count >= 2 && saveChance > 0 && Math.random() < saveChance;
    if (saveOne) {
      events.push({
        id: randomUUID(),
        type: "material_saved",
        at: now,
        data: { recipeId: rid, chance: saveChance },
      });
    }
    if (!saveOne) {
      for (const id of picked) {
        s.materials[id]--;
        if (s.materials[id] <= 0) delete s.materials[id];
      }
    }
    const good = makeGood(w, outRid, result, now, precItem
      ? {
          fromUid: precItem.uid,
          fromRecipeId: precItem.recipeId,
          fromScore: precItem.score,
        }
      : null);
    // 前件消耗（任务包 10）：**炸锅不吞素坯** —— 料是废了，但那件素坯还在，
    // 可以重新赋色。只有真炼成了才把素坯从储物箱里拿掉。
    if (result.quality !== "fail") {
      const consume = new Set(componentGroups.flatMap((g) => g.goods.filter((_, index) => index % count === i).map((g) => g.uid)));
      if (precItem) consume.add(precItem.uid);
      if (consume.size) s.goods = s.goods.filter((g) => !consume.has(g.uid));
    }
    s.crafts++;
    // 成就计数（2026-11-24 重做）：`brewSucceeded/brewFailed` 是老字段（v1），
    // 新成就是读 counters 的单调计数器 —— 老字段不再写入，只由
    // achievementState() 为旧存档并进去。
    if (result.quality === "fail") bump(w, "brewFail", 1);
    else {
      bump(w, "brew", 1);
      if (result.quality === "perfect") bump(w, "brewPerfect", 1);
      // 部件 / 四叶草 / 魔女 三条制作线各自计数（成就的「制作」组靠它们）。
      // 素坯与赋色都算四叶草/魔女，但部件（part_*）单独归到 craftPart。
      for (const id of new Set([rid, outRid])) {
        if (!id) continue;
        if (id.startsWith("part_")) bump(w, "craftPart", 1);
        else if (id.startsWith("clover_")) bump(w, "craftClover", 1);
        else if (/^witch[456]_/.test(id)) bump(w, "craftWitch", 1);
        // 用户 m02676 第 3 条：按装备/工具/药水/食物/炼金装备分线计数。
        // 这里不能沿用「part_/clover_/witch_ 前缀」粗分，要按 recipeCategoryOf 判。
        const category = recipeCategoryOf(id);
        const counter = { potion: "craftPotion", food: "craftFood", gear: "craftGear", tool: "craftTool", alchemyGear: "craftAlchemyGear" }[category];
        if (counter) bump(w, counter, 1);
      }
    }
    // ⚠️ 必须在写 crafted 账本**之前**判断「这次是不是该配方的第一次炼成」：
    // 下面 s.crafted[rid] += 1 一执行，就再也分不出首炼了。
    // 用户 2026-11-27 拍板：「该配方从未炼成」时给一次 ×10，后续恢复。
    // 用 crafted 账本本身判断，不另存标记 ⇒ 老存档已炼过的配方不会补发，天然幂等。
    const isFirstCraft = result.quality !== "fail" && !(Number(s.crafted?.[rid]) > 0);
    if (result.quality !== "fail") {
      if (!s.crafted || typeof s.crafted !== "object") s.crafted = {};
      // 素坯与赋色各记一次：任务链的「先素坯」不能因为自由定色而永久跳过。
      s.crafted[rid] = (s.crafted[rid] || 0) + 1;
      if (outRid !== rid) s.crafted[outRid] = (s.crafted[outRid] || 0) + 1;
      if (!s.craftedAt || typeof s.craftedAt !== "object") s.craftedAt = {};
      for (const id of new Set([rid, outRid])) {
        const row = s.craftedAt[id] || { at: now, count: 0 };
        row.at = now; row.count++;
        s.craftedAt[id] = row;
      }
    }
    // 炼成经验（用户「一级的物品，每次+10点，二级+20点」）：
    // 按产物的阶位给，跟投料好坏无关 —— 炼高阶本来就该更值钱。
    // 「心得」天赋（用户 m03193）按百分比再加一档。
    const expMul = 1 + (talentA.alchemyExp || 0);
    // 2026-11-27 用户拍板：首炼 ×10 + 品质加成（失败 0.5 / 普通 1 / 优良 1.5 / 精品 2 / 完美 2.5）。
    // 顺序：阶位基准 → 品质倍率 → 首炼 ×10 → 天赋百分比，最后取整。
    // 失败品只给 ALCHEMY_FAIL_EXP，不参与品质与首炼加成（它本来也不算「炼成」）。
    const qualityExpMul = ALCHEMY_QUALITY_EXP[result.quality] ?? 1;
    const gain = result.quality === "fail"
      ? ALCHEMY_FAIL_EXP
      : Math.round(
          (ALCHEMY_EXP[rtier] || 10) *
            qualityExpMul *
            (isFirstCraft ? ALCHEMY_FIRST_CRAFT_MULT : 1) *
            expMul,
        );
    const grown = addExp(lv.alchemy, gain);
    if (grown.levels) {
      events.push({
        id: randomUUID(),
        type: "level_up",
        at: now,
        data: { track: "alchemy", level: grown.level, tiers: grown.levels },
      });
    }
    // 炸锅留个念：失败品照样能卖，但会被单独收进「失败品收藏」。
    if (result.quality === "fail") {
      s.fails.push({
        uid: good.uid,
        recipeId: rid,
        baseLabel: recipe(rid)?.[1] || rid,
        label: result.label,
        score: result.score,
        at: now,
      });
      if (s.fails.length > 40) s.fails = s.fails.slice(-40);
      events.push({
        id: randomUUID(),
        type: "brew_failed",
        at: now,
        data: { uid: good.uid, recipeId: rid, score: result.score },
      });
    }
    events.push({
      id: randomUUID(),
      type: "brewed",
      at: now,
      data: {
        uid: good.uid,
        recipeId: rid,
        score: result.score,
        quality: result.quality,
      },
    });
    results.push(good);
    // 炼金天赋「余量」：锅底总会多留一点 —— 按概率多出一件同样的成品。
    // 以前这条只在文案里写着、没接线（用户 m03848 把天赋压成每条 1 点后必须真生效）。
    // 2026-11-23 用户 m09224 备注「只针对消耗品，药水，卷轴，食物这些」⇒ 装备不算。
    //   （食物在配方表里也是 potion 类，所以这两类就够了。）
    const consumable = kindOfRecipe === "potion" || kindOfRecipe === "scroll";
    if (extraGoodP > 0 && consumable && result.quality !== "fail" && Math.random() < extraGoodP) {
      const spare = makeGood(w, outRid, result, now, null);
      spare.label = good.label;
      results.push(spare);
      events.push({
        id: randomUUID(),
        type: "brew_extra",
        at: now,
        data: { uid: spare.uid, recipeId: outRid },
      });
    }
  }
  // 单份时保持原来的返回形状，批量时返回数组（apply 里也只是丢弃这个返回值）
  return count === 1 ? results[0] : results;
}

// ── 商品架 ───────────────────────────────────────────
export function shelf(w, args, now, events) {
  const s = ensure(w);
  const good = goodsById(w).get(args.uid);
  if (!good) throw Error("没有这件成品");
  if (good.price != null) throw Error("已经上架了");
  if (Object.values(s.equipment).includes(good.uid))
    throw Error("这件正装备着，先取下吧");
  // 2026-12-24（鱼鱼 fb:my0vudk9）：工具栏里的东西能摆上货架就迟早被卖掉，
  // 卖完 uid 从 backpack 失效，看着像整件工具蒸发了。统一在入口拦住。
  if ((Array.isArray(w.backpack) ? w.backpack : []).includes(good.uid))
    throw Error("这件正放在工具栏里，先拿下来再上架");
  const noSell = noSellReason(good.recipeId);
  if (noSell) throw Error(`「${good.label}」是${noSell}，不能摆上货架`);
  const listed = s.goods.filter((g) => g.price != null).length;
  if (listed >= SHELF_LIMIT) throw Error("商品架摆满了");
  const price = Math.round(Number(args.price));
  if (!Number.isFinite(price) || price < 1 || price > 9999)
    throw Error("定价要在 1~9999 之间");
  good.price = price;
  events.push({
    id: randomUUID(),
    type: "shelved",
    at: now,
    data: { uid: good.uid, price },
  });
  return good;
}

export function unshelf(w, args, now, events) {
  const s = ensure(w);
  const good = goodsById(w).get(args.uid);
  if (!good) throw Error("没有这件成品");
  if (good.price == null) return null;
  good.price = null;
  events.push({
    id: randomUUID(),
    type: "unshelved",
    at: now,
    data: { uid: good.uid },
  });
  return good;
}

// 卖掉：真扣货、真进钱。actor 记下是谁买的（群友来买时能看到）。
export function sell(w, args, now, events, actor) {
  const s = ensure(w);
  const good = goodsById(w).get(args.uid);
  if (!good) throw Error("没有这件成品");
  if (good.price == null) throw Error("这件还没上架");
  if (Object.values(s.equipment).includes(good.uid))
    throw Error("这件正装备着");
  if ((Array.isArray(w.backpack) ? w.backpack : []).includes(good.uid))
    throw Error("这件正放在工具栏里，先拿下来再卖");
  const noSell = noSellReason(good.recipeId);
  if (noSell) throw Error(`「${good.label}」是${noSell}，不能卖`);
  // 上架标价只是标价，真正到手多少看当天行情（热门类目加价、滞销类压价）。
  const market = marketFor(dayOf(now));
  // 2026-11-19 任务包 8：鉴定类职业精通（文物/珠宝）接在这里 ——
  // 看得出成色，收货的人给价就不一样。已封顶 +25%。
  const judged = Math.round(marketPrice(good.price, good.category, market) * (1 + (effects(w).sellBonus || 0)));
  const paid = judged;
  s.gold += paid;
  s.goods = s.goods.filter((g) => g.uid !== good.uid);
  const sale = {
    uid: good.uid,
    label: good.label,
    category: good.category,
    asked: good.price,
    price: paid,
    at: now,
    buyer: actor?.verifiedQQ ? "verified" : actor?.system ? "system" : "guest",
  };
  s.sales.push(sale);
  if (s.sales.length > 60) s.sales = s.sales.slice(-60);
  bump(w, "sell", 1);
  w.mood = {
    ...w.mood,
    value: Math.max(0, Math.min(100, (w.mood?.value ?? 60) + 2)),
  };
  events.push({ id: randomUUID(), type: "sold", at: now, data: sale });
  return sale;
}

// 工会柜台直接卖：不用先上架，按当前行情估个价当场成交。
// 上架那条路留着不动（工房里还能挂商品架给人看），这里是「省事那条」。
export function sellDirect(w, args, now, events, actor) {
  const s = ensure(w);
  const good = goodsById(w).get(args.uid);
  if (!good) throw Error("没有这件成品");
  if (Object.values(s.equipment).includes(good.uid))
    throw Error("这件正装备着，先取下来");
  if ((Array.isArray(w.backpack) ? w.backpack : []).includes(good.uid))
    throw Error("这件正放在工具栏里，先拿下来再卖");
  const noSell = noSellReason(good.recipeId);
  if (noSell) throw Error(`「${good.label}」是${noSell}，不能卖`);
  const market = marketFor(dayOf(now));
  // 没上架就按成品自身的估价卖（上架过的按标价算，玩家自己定的价更值钱）
  const base = good.price != null ? good.price : good.value;
  // 2026-11-19 任务包 8：鉴定类精通同样加成 —— 两条卖路不能一条吃一条不吃，
  // 否则玩家会发现「上架反而亏」。
  const paid = Math.round(marketPrice(base, good.category, market) * (1 + (effects(w).sellBonus || 0)));
  s.gold += paid;
  s.goods = s.goods.filter((g) => g.uid !== good.uid);
  const row = {
    uid: good.uid,
    label: good.label,
    category: good.category,
    asked: base,
    price: paid,
    at: now,
    via: "guild",
    buyer: actor?.verifiedQQ ? "verified" : actor?.system ? "system" : "guest",
  };
  s.sales.push(row);
  if (s.sales.length > 60) s.sales = s.sales.slice(-60);
  bump(w, "sell", 1);
  w.mood = {
    ...w.mood,
    value: Math.max(0, Math.min(100, (w.mood?.value ?? 60) + 2)),
  };
  events.push({ id: randomUUID(), type: "sold", at: now, data: row });
  return row;
}

// ── 喝药水（用户 m14499 第 4 条选 A）────────────────────
// 成品药水原来只能卖，`consume()` 只认冰箱里的食物 —— 一锅药炼出来除了换钱毫无用处。
// 这里让药水真的能喝：按配方 effect 的 hunger/energy/mood 落到她身上。
// 只收 potion 类；生效后就从成品库里消失（跟卖掉一样，但不进 sales）。
export function drinkPotion(w, args, now, events) {
  const s = ensure(w);
  const good = goodsById(w).get(args.uid);
  if (!good) throw Error("没有这件成品");
  const r = recipe(good.recipeId);
  if (!r) throw Error("这件东西不是药");
  if (r[2] !== "potion") throw Error(`「${good.label}」不是能喝的药`);
  if (Object.values(s.equipment).includes(good.uid))
    throw Error("这件正装备着，先取下来");
  const eff = r[5] || {};
  const clamp = (n) => Math.max(0, Math.min(100, n));
  // 品质越高，喝下去越补（和装备属性用同一套分档倍率，见 QUALITY_MULTIPLIER）
  const q = qualityMultiplier(good.score || 0);
  const gained = {};
  if (eff.hunger) {
    const v = Math.round(eff.hunger * q);
    w.hunger = clamp((w.hunger || 0) + v);
    gained.饱食 = v;
  }
  if (eff.energy) {
    const v = Math.round(eff.energy * q);
    w.energy = clamp((w.energy || 0) + v);
    gained.精力 = v;
  }
  if (eff.mood) {
    const v = Math.round(eff.mood * q);
    w.mood = { ...w.mood, value: clamp((w.mood?.value ?? 60) + v) };
    gained.心情 = v;
  }
  // 2026-11-17：药水原来只认 hunger/energy/mood，hp/mp/sp 三个字段被丢掉了 ——
  // potion_eternal 明明写着 hp:60，喝下去却不回血。三条战斗资源补上，
  // 上限跟 world.mjs 同一套（vitalsMax + pickVital，未写过当满）。
  const caps = vitalsMax(effects(w));
  const addVital = (key, label) => {
    const raw = Number(eff[key]) || 0;
    if (!raw) return;
    const max = caps[key];
    const now = pickVital(w[key], max);
    const v = Math.max(0, Math.min(max, now + Math.round(raw * q))) - now;
    if (v <= 0) return;
    w[key] = now + v;
    gained[label] = v;
  };
  addVital("hp", "生命");
  addVital("mp", "魔力");
  addVital("sp", "体力");
  // 2026-11-23 用户 m11081「什么各种药剂卷，炼金物品什么的」：
  // 属性增益药（力量/守护/魔力/破甲/幸运）喝下去不是立刻加数值，而是挂一段临时增益
  // （`eff.buff` + `eff.battles`/`eff.trips`，见 buffs.mjs）。
  // 单独判断：这类药可能一个 vital 都不回（potion_str 就只有 buff），
  // 所以不能靠上面的 `gained` 为空就报「喝下去没什么用」。
  let buffed = null;
  if (eff.buff && typeof eff.buff === "object" && Object.keys(eff.buff).length) {
    buffed = addBuff(
      w,
      {
        label: good.label,
        recipeId: good.recipeId,
        data: eff.buff,
        battles: Number(eff.battles) || 0,
        trips: Number(eff.trips) || 0,
        note: r[6] || "",
      },
      now,
    );
  }
  if (!Object.keys(gained).length && !buffed) throw Error(`「${good.label}」喝下去没什么用`);
  s.goods = s.goods.filter((g) => g.uid !== good.uid);
  events.push({
    id: randomUUID(),
    type: "potion_drunk",
    at: now,
    data: { uid: good.uid, label: good.label, recipeId: good.recipeId, gained, buff: buffed ? buffed.data : null },
  });
  return { label: good.label, gained, buff: buffed };
}

// ── 撕卷轴（2026-11-23 用户 m11081）──────────────────────
// 原话：「什么各种药剂卷，炼金物品什么的」。卷轴从 11-09 做出来就一直撕不开 ——
// `alchemy.mjs` 那条注释写得直白：「卷轴效果和 scroll_gather 那几个一样，目前只是
// describeEffect 里的文案，没有真正接上执行逻辑」。这里把它接上。
//
// 三种落地方式：
//   · home  —— 立刻收队回家。在外面撕开就直接结算这一趟（采到的东西照常带回去）。
//   · buff  —— 出门前贴一张，挂若干趟采集增益（满载/鸿运卷轴）。
//   · spell —— 封着一手战术。撕开 = 把它记进 w.scrollSpell，进战斗当一手放（见 combat）。
// 只认 scroll 类；生效后从成品库里消失（和喝药一样）。
export function useScroll(w, args, now, events) {
  const s = ensure(w);
  const good = goodsById(w).get(args.uid);
  if (!good) throw Error("没有这件成品");
  const r = recipe(good.recipeId);
  if (!r) throw Error("这件东西不是卷轴");
  if (r[2] !== "scroll") throw Error(`「${good.label}」不是卷轴`);
  if (Object.values(s.equipment).includes(good.uid))
    throw Error("这件正装备着，先取下来");
  const eff = r[5] || {};
  const q = qualityMultiplier(good.score || 0);
  const out = { label: good.label, kind: "", gained: {}, buff: null };

  if (eff.type === "home") {
    // 只有「人在外面」才有意义；在家的撕开纯属浪费，直接拦下别让她白撕。
    const trip = w.travel.current;
    if (!trip) throw Error("人就在家，这张撕了也没用");
    out.kind = "home";
    consumeOne(s, good.uid);
    events.push({
      id: randomUUID(),
      type: "scroll_used",
      at: now,
      data: { uid: good.uid, label: good.label, recipeId: good.recipeId, kind: "home" },
    });
    // 把这一趟的归期直接砍到现在 —— settle() 下一拍就会走 arrive() 收队，
    // 路程、采到的东西、照片都按正常回家那套结算（不另开一条回家分支）。
    trip.returnAt = Math.min(trip.returnAt || now, now);
    if (trip.camping) trip.camping = null;
    out.homeAt = now;
    return out;
  }

  if (eff.buff && typeof eff.buff === "object" && Object.keys(eff.buff).length) {
    const buffed = addBuff(
      w,
      {
        label: good.label,
        recipeId: good.recipeId,
        data: eff.buff,
        battles: Number(eff.battles) || 0,
        trips: Number(eff.trips) || 0,
        note: r[6] || "",
      },
      now,
    );
    out.kind = "buff";
    out.buff = buffed;
    if (!buffed) throw Error(`「${good.label}」撕开没什么效果`);
    consumeOne(s, good.uid);
    events.push({
      id: randomUUID(),
      type: "scroll_used",
      at: now,
      data: { uid: good.uid, label: good.label, recipeId: good.recipeId, kind: "buff" },
    });
    return out;
  }

  if (eff.spell && typeof eff.spell === "object") {
    // 封着的战术：记在一个槽上（同时只能封一张，撕新的会顶掉旧的 ——
    // 否则攒一背包卷轴可以一次性放十手，那不是「一次性道具」）。
    const sp = eff.spell;
    const spell = {
      label: good.label,
      recipeId: good.recipeId,
      use: sp.use || "burst",
      element: sp.element === "magic" ? "magic" : "physical",
      power: Number(sp.power) || 1.5,
      damageMin: Number(sp.damageMin) || 0,
      damageMax: Number(sp.damageMax) || 0,
      atkScale: Number(sp.atkScale) || 0,
      magScale: Number(sp.magScale) || 0,
      heal: Number(sp.heal) || 0,
      guard: Number(sp.guard) || 0,
      weaken: Number(sp.weaken) || 0,
      pierce: Number(sp.pierce) || 0,
    };
    const replaced = w.scrollSpell && w.scrollSpell.label ? w.scrollSpell.label : "";
    w.scrollSpell = spell;
    // 旅途中撕开也立即写入本次远征；不再等下一次出门才生效。
    if (w.trip && typeof w.trip === "object") w.trip.scrollSpell = { ...spell };
    out.kind = "spell";
    out.spell = spell;
    out.replaced = replaced;
    consumeOne(s, good.uid);
    events.push({
      id: randomUUID(),
      type: "scroll_used",
      at: now,
      data: { uid: good.uid, label: good.label, recipeId: good.recipeId, kind: "spell" },
    });
    return out;
  }

  throw Error(`「${good.label}」撕开没什么效果`);
}

// 从成品库里扣掉一件（喝药 / 撕卷轴共用）。
function consumeOne(s, uid) {
  s.goods = s.goods.filter((g) => g.uid !== uid);
}

// ── 打工（用户 m14499 第 2 条选 A）──────────────────────
// 「城内固定活：一次 40~90 金币，占 2 小时，她自己判断去」。
// 不新建地点（城里九处还没做成能进的房间），而是当成一次「出门上班」：
// 走 w.travel 那套，所以路程、回来时间、播报都自动复用。
// ⚠️ 用户 m19507：零活必须跟着当地的店铺走。
// 「霜脊关没有咖啡厅」—— 原来一份全局 JOBS 硬套五座城，在要塞里也能去咖啡厅端盘子。
// 现在每个城只从自己城里真实存在的设施里挑活；place 必须是该城 cityPlacesOf() 里的 id。
export const JOBS_BY_CITY = {
  salin: [
    ["harbor", "港口搬货", 228, "在码头帮人搬箱子上船，一箱一箱往上扛"],
    ["eatery", "饭馆帮工", 156, "端盘子、擦桌子，顺带闻了一整天炖肉和烘焙的香味"],
    ["market", "集市看摊", 192, "替摊主看了一会儿摊，把水果按大小摆整齐"],
    ["library", "图书馆理书", 144, "把还回来的书按编号插回架子，踮脚够了半天"],
    ["craft", "工匠街打下手", 264, "给铁匠递工具、拉风箱，火星子溅了一袖子"],
    ["castle", "王城跑腿", 210, "往宫墙下送了几趟文书，卫兵只扫了一眼就放行"],
  ],
  frostgate: [
    ["harbor", "城门口扛货", 216, "在城门洞里帮商队卸车，盐包压得肩膀发酸"],
    ["market", "关下市集看摊", 174, "替皮货摊看了一下午，把盐袋码成一垛"],
    ["guild", "军营帮工", 204, "给哨所搬了几箱箭矢，顺便听了一肚子山那边的事"],
    ["alchemy", "军需工坊打下手", 252, "给修器械的师傅递锉刀、添炭，炉子一天没熄"],
    ["school", "瞭望塔抄写", 138, "在哨塔下层替人抄了几页名册，窗户小，风从石缝灌进来"],
    ["command", "指挥所传令", 186, "抱着口令条在中层石屋之间来回跑，腿都快跑断了"],
  ],
  mirror: [
    ["port", "湖码头卸鱼", 210, "平底船靠岸就搭手卸鱼，一筐一筐往岸上递"],
    ["market", "长街商铺看铺", 168, "守在鱼干铺门口，把油布叠得整整齐齐"],
    ["orchard", "果园摘果", 180, "踩着梯子摘苹果和李子，衣襟上蹭了一片果汁"],
    ["church", "教堂打扫", 132, "擦了一下午彩绘玻璃下的长凳，钟响了两回"],
    ["guild", "湖畔公会帮工", 198, "把渔网摊在门口晾，顺手记了几笔委托"],
    ["alchemy", "熔炉工房看火", 246, "替人守着半地下的熔炉，热气从格栅里一直往外冒"],
  ],
  hollow: [
    ["windmill", "风车磨坊扛麦袋", 222, "把磨好的面粉一袋袋码到门口，眉毛都白了"],
    ["stable", "马厩喂马", 150, "铡草、添料、刷马背，空气里全是草料味"],
    ["alchemy", "铁匠铺拉风箱", 258, "给老铁匠鼓了一下午风，炭火味比城里的更糙"],
    ["market", "石板集市看摊", 162, "替人看着鸡蛋和自酿酒的摊子，把菜码整齐"],
    ["school", "教堂扫堂", 126, "把石板屋顶下那半间学堂扫了一遍，钟只有一口"],
    ["port", "水车磨房推磨", 174, "帮着往磨眼里添谷子，水车咕噜咕噜转了一天"],
  ],
  redcliff: [
    ["port", "海边绞盘推矿车", 270, "跟着铁链一起使劲，把矿车往船上推，手心全是锈"],
    ["fishdock", "渔船码头卸鱼", 204, "渔船靠岸就搭手，渔网摊在岸上晒，鱼腥压过了硫磺味"],
    ["market", "鱼市棚摆摊", 168, "早晨帮着摆鱼，其余时间守着杂货摊，棚顶还漏风"],
    ["guild", "矿区公会抄账", 192, "替人抄了几页矿车账，墙上的结构图看得眼晕"],
    ["alchemy", "熔炼坊筛矿渣", 264, "把矿渣筛了一遍又一遍，鼻子被熏得发酸"],
    ["harbor", "矿洞口送灯油", 216, "往矿洞口送了两趟灯油，木支架被压得吱吱响"],
  ],
  // ── 用户 m04249 新加的三城（2026-11-13）──
  // 报酬档次照旧五城的中上水平（×3 那批之后）：湖畔镇偏低、工匠城最高、山城中等。
  mosstone: [
    ["port", "码头搭手卸鱼", 192, "在石阶码头接船，一筐筐湖鱼往上递，鞋底全打湿了"],
    ["market", "晒网集市看摊", 168, "替人守着一摊湖货，把渔网收拢再摊开，晒了一下午"],
    ["harbor", "芦苇滩割苇", 150, "在浅滩割了一捆芦苇，裤脚被水泡透了"],
    ["guild", "码头公会抄单", 174, "把进出港的船记在册子上，墨水被风吹干得很快"],
    ["inn", "石阶旅社帮厨", 162, "削了一下午湖鱼和野根，灶上一直响着"],
    ["quarry", "碎石坑搬料", 210, "把碎石坑里切好的料一块块搬上牛车，手套磨破了"],
  ],
  amberhold2: [
    ["alchemy", "大锻炉拉风箱", 270, "替师傅鼓了一整天风，脸被炉火烤得发烫"],
    ["rails", "环炉工坊扶轨", 246, "顺着窄轨跟车跑，空车回来的时候得搭手扶一把"],
    ["market", "铁砧集市看摊", 204, "守着一摊自家打的铁器，敲两下铁砧就当讲价"],
    ["guild", "矿工公会抄账", 228, "把矿脉图和缺人的告示抄了一遍，手上全是石墨"],
    ["harbor", "后山通道清渣", 252, "把旧道里积的矿屑一车车推出来，衣服上一层灰"],
    ["inn", "炉边旅社劈柴", 186, "把一整垛木料劈成细柴，走廊里堆到齐腰"],
  ],
  deercreek: [
    ["port", "吊篮渡口扶绳", 216, "守着吊篮的绳，上下货的时候搭手，手心勒出红印"],
    ["market", "绳桥集市传篮", 186, "隔着绳桥用篮子传东西，来回传到胳膊发酸"],
    ["harbor", "藤桥补板", 228, "给缺了两块板的藤桥换上新的，蹲着敲了一下午钉子"],
    ["roots", "农肥堆场翻土", 174, "在树根缝里翻了一遍落叶，捡出一筐菌子"],
    ["guild", "枝上公会送信", 204, "抱着几封信用吊篮和绳桥跑了一圈，腿都是软的"],
    ["alchemy", "树洞工房刮胶", 240, "把树洞里熏了半年的树胶一块块刮下来，手上黏得张不开"],
  ],
  // ── 2026-12-25：马纳利亚 6 城 + 浮空群岛 7 城的零活（place 全部是本城设施 id）──
  pinewind: [
    ["market", "林缘集市看摊", 192, "替摊主守着一摊药草和干粮，进林子的人来问路就指给他们"],
    ["inn", "玛卡旅社跑堂", 168, "端了一天的热汤和麦酒，大堂里全是讲森林里的事的人"],
    ["alchemy", "铁匠铺拉风箱", 246, "给师傅鼓了一下午风，炉火烤得脸发烫，锤声没停过"],
    ["shop", "药剂店晒药", 174, "把刚收的草药摊在门口晒，一筐一筐翻了一遍"],
    ["guild", "冒险者公会抄布告", 186, "把新贴的委托抄到册子上，字写得飞快"],
  ],
  manaliaacad: [
    ["inn", "学园宿舍帮工", 162, "给客房换了床单，走廊里来往的都是夹着书的学生"],
    ["guild", "学园公会送信", 186, "抱着几封回执在回廊里跑，把导师的批条送到各处"],
    ["library", "尖顶图书馆理架", 144, "把还回来的书按编号插回架子，踮脚够了半天"],
    ["alchemy", "炼金实验室洗瓶", 228, "洗了一整天烧瓶和试管，手上全是淡淡的药味"],
    ["eatery", "学院食堂帮厨", 156, "端着托盘在长桌间来回，收摊时厨子塞给她两个面包"],
    ["school", "校长办公室整理学籍", 198, "在长桌边把一摞学籍册按年级排好，菲娜校长翻了翻说做得挺齐整"],
  ],
  stonestep: [
    ["inn", "法拉旅社帮厨", 162, "削了一下午药材和根茎，灶台边全是药香"],
    ["guild", "法拉公会抄价", 174, "把当日的药材收购价抄上木牌，站了半天"],
    ["alchemy", "炼金工坊看火", 246, "守着火候添炭，师傅教她认了几种最容易烧过头的药草"],
    ["shop", "药材铺分拣", 180, "把新收的药材按成色分堆，手上全是草汁"],
    ["herbfield", "药草田除草", 156, "在田里蹲了半天，把杂草一根根挑出来"],
    ["market", "草药集市看摊", 168, "替摊主看着一摊药草，把成捆的草码整齐"],
  ],
  bluebay: [
    ["inn", "麦香旅社帮工", 150, "换了一下午的麦秸床垫，全身都是谷壳"],
    ["guild", "平原公会记册", 168, "把当天的农活委托一条条登记下来，字写得发酸"],
    ["market", "谷物集市扛袋", 222, "把一袋袋麦子从车上扛到摊边，肩膀都红了"],
    ["shop", "大谷仓过秤", 192, "帮人一袋袋过秤记数，谷粒撒了一地"],
    ["windmill", "风车磨坊添麦", 180, "往磨眼里添了一下午麦子，眉毛都白了"],
    ["thresh", "麦田割麦", 162, "跟着人把一垄麦子割完，胳膊晒得发红"],
  ],
  saltlake: [
    ["inn", "山谷旅社倒水", 168, "给下工的矿工和铁匠端茶倒水，大堂里总是热的"],
    ["guild", "矿工公会抄账", 186, "替人抄了几页矿车账，墙上的矿脉图看得眼晕"],
    ["smith", "熔炉铁匠铺拉风箱", 270, "给老铁匠鼓了一整天风，脸被炉火烤得通红"],
    ["shop", "宝石加工铺擦石头", 198, "把加工好的宝石一颗颗擦亮，摆回小绒布上"],
    ["market", "矿石集市搬筐", 228, "把一筐筐矿石从车边码到摊上，手指被划了几道口子"],
    ["school", "山谷瀑布下捡石子", 126, "在瀑布下的浅潭里摸了一下午卵石，挑出几颗颜色亮的"],
  ],
  greenstone: [
    ["inn", "暖灯旅社劈柴", 174, "把一垛木料劈成细柴，冻僵的手慢慢暖了回来"],
    ["guild", "关隘公会抄雪线", 186, "把当天的雪线消息抄上木牌，过路的人都围过来看"],
    ["market", "补给集市看摊", 168, "守着一摊厚手套和干粮，棚顶的雪积了一层"],
    ["shop", "补给商店搬货", 192, "把一箱箱补给从后面搬到货架上，喘出的气都是白的"],
    ["gate", "关隘大门扫雪", 150, "把门洞下的雪铲到路边，手冻得几乎握不住锹"],
    ["school", "城墙望楼巡查", 204, "跟着哨兵在望楼上转了几圈，雪谷的风刮得耳朵疼"],
  ],
  goldwheat: [
    ["inn", "湖滨旅社跑堂", 168, "给来度假的客人端茶送水，窗外的湖面亮了一整天"],
    ["guild", "湖畔公会抄路线", 180, "把环湖路线抄成纸交给游客，嘴都说干了"],
    ["market", "花田集市看摊", 168, "替人看着一摊湖鱼和鲜花，把花束扎得整整齐齐"],
    ["eatery", "湖景饭馆端菜", 186, "端着刚捞上来的鱼在露台上穿来穿去，湖风很舒服"],
    ["port", "湖滨栈桥搭手", 198, "在栈桥上接船，帮人把货一筐筐往上递"],
    ["view", "观景台收门票", 144, "在观景台的小窗口收了一下午门票，风景看了个够"],
  ],
  skyport: [
    ["inn", "云港旅社帮工", 168, "给客房换床单，窗外的系泊塔上缆绳一天都没停过响"],
    ["guild", "空港公会抄班次", 192, "把飞空艇的班次一条条抄上黑板，字总是被手擦花"],
    ["port", "系泊空港搭手", 246, "在栈台上给飞空艇系缆、递货，风大得差点站不稳"],
    ["market", "云上集市看摊", 174, "替摊主守着一摊从浮岛运下来的稀奇货，听了一肚子奇闻"],
    ["warehouse", "货运仓库搬箱", 234, "把一箱箱货码上货架，麻袋把肩膀压得发酸"],
    ["dock", "船坞码头擦艇壳", 210, "把新打磨的艇壳擦了一遍，木头的纹路亮得很"],
  ],
  anvil: [
    ["inn", "营火旅社添柴", 174, "给大堂的篝火添了一晚上柴，听冒险者讲了一晚上遗迹"],
    ["guild", "探险者公会抄草图", 198, "把墙上的遗迹草图临了一份，线条画得歪歪扭扭"],
    ["market", "补给集市看摊", 168, "守着一摊火把和绳索，来问价的人不少"],
    ["shop", "补给品商店搬货", 192, "把新到的干粮和药水搬上货架，货箱比人还沉"],
    ["ruin", "遗迹石门外捡碎料", 240, "在石门外的碎砾里翻了一下午，挑出来几块带符文的石片"],
    ["camp", "帐篷营地帮搭架", 180, "跟着人把一顶帐篷的支架重新立好，手上全是木刺"],
  ],
  lampwick: [
    ["inn", "星湾旅社收拾天窗", 162, "把旅社的天窗擦了一遍，夜里能看见整片星河"],
    ["guild", "前哨公会登记", 180, "替人把进岛的登记一条条抄好，问东问西的人不少"],
    ["market", "星湾集市看摊", 168, "守着一摊灯油和航海图，把摊布压了又压"],
    ["shop", "船具补给上货", 192, "把成捆的帆布和缆索码上货架，绳头勒得手疼"],
    ["port", "浮空栈台接缆", 210, "在灯塔脚下的栈台上接飞空艇的缆绳，风里带着水汽"],
  ],
  cloudtop: [
    ["inn", "云顶木屋劈柴", 186, "把整垛木料劈成细柴，屋外的山风一直没停"],
    ["guild", "云顶公会抄湖区图", 198, "把墙上的湖区草图临了一份，标出几个值得去的点"],
    ["herb", "药材研究屋晒草", 186, "把新采的发光草摊开晒，屋子里的光一明一暗"],
    ["tent", "补给帐篷理货", 174, "把干粮、绳索和伤药分门别类码好，帐篷里矮得直不起腰"],
    ["market", "营地集市看摊", 180, "替人看着一摊稀有材料，讲价声比风还急"],
    ["lake", "云顶湖畔钓鱼", 192, "在湖边蹲了一下午，钓上来两条不认识的鱼"],
  ],
  gullport: [
    ["inn", "重建旅社帮工", 162, "给新砌的客房刷墙，满屋子都是木料和石灰的味道"],
    ["guild", "复兴公会记工", 174, "把当天的招工和上工名单一条条记下来，纸用了一大摞"],
    ["workshop", "木工坊推刨子", 240, "跟着师傅推了一下午刨子，刨花堆到了脚边"],
    ["shop", "建材行搬料", 192, "把钉子、合页和木板一捆捆搬上货架，掌柜忙得没空抬头"],
    ["market", "工坊集市看摊", 168, "守着一摊新打的家具，问价的多是来重建的工匠"],
    ["scaffold", "脚手架递料", 204, "在两层架子之间递了一下午木料，下来时腿都是软的"],
  ],
  duneport: [
    ["inn", "花藤旅社换花", 162, "把大堂花瓶里的花换成新开的，满屋子都是甜香"],
    ["guild", "温室公会抄图谱", 186, "把各种魔法植物的图谱临了一份，画得手都酸了"],
    ["greenhouse", "玻璃温室修枝", 228, "在穹顶下面剪了一下午的花枝，身上缠满了藤"],
    ["shop", "炼金材料店分瓶", 186, "把新到的材料按颜色分装进小瓶，贴上手写的标签"],
    ["arcade", "拱廊商铺看摊", 168, "替人看着一摊香精和花种，闻了一下午各种味道"],
    ["garden", "魔法植物园浇水", 174, "拎着水壶把整片苗圃浇了一遍，光落在花叶上很漂亮"],
  ],
};
export const JOBS = JOBS_BY_CITY.salin;
export const JOB_HOURS = 2;

export function jobsOf(city = "salin") {
  return JOBS_BY_CITY[city] || JOBS_BY_CITY.salin;
}

export function jobFor(day, seed = "", city = "salin") {
  const pool = jobsOf(city);
  const sorted = [...pool].sort((a, b) =>
    createHash("sha256")
      .update("job:" + day + (city || "") + seed + a[0])
      .digest("hex")
      .localeCompare(
        createHash("sha256").update("job:" + day + (city || "") + seed + b[0]).digest("hex"),
      ),
  );
  const [place, label, pay, wish] = sorted[0];
  return { place, label, pay, wish, city };
}

export function work(w, args, now, events) {
  const s = ensure(w);
  if (w.travel.current) throw Error("她还在外面呢");
  if (w.mood?.value != null && w.mood.value < 25)
    throw Error("今天实在提不起劲，先歇一会儿吧");
  if ((w.energy || 0) < 25) throw Error("太累了，先吃点东西睡一觉");
  const job = jobFor(dayOf(now), args?.seed || "", w.base || "salin");
  const hours = JOB_HOURS * (effects(w).duration || 1);
  const back = now + Math.round(hours * 3600000);
  // 走 travel 那套：这样「在外面」的状态、回家播报、便条全都能复用，
  // 不用为打工单独造一套状态机。
  w.travel.current = {
    id: randomUUID(),
    place: {
      id: job.place,
      label: job.label,
      kind: "city",
      action: "work",
      actionLabel: "干活",
    },
    intent: { action: "work", destination: job.place, reason: job.label, wish: job.wish },
    departedAt: now,
    returnAt: back,
    note: `去${job.label}，${JOB_HOURS} 小时后回来`,
    phase: "away",
    isJob: true,
    jobPay: job.pay,
  };
  // workshop 里没有 world 的 `event()` 帮手（那在 world.mjs），直接 push 同形状的。
  events.push({
    id: randomUUID(),
    type: "departed",
    at: now,
    data: { tripId: w.travel.current.id, intent: w.travel.current.intent },
  });
  return { label: job.label, pay: job.pay, back };
}

export function finishJob(w, now, events) {
  const trip = w.travel.current;
  if (!trip?.isJob) return null;
  const s = ensure(w);
  const pay = Math.max(20, Math.round((trip.jobPay || 50) * (0.9 + Math.random() * 0.2)));
  s.gold += pay;
  w.energy = Math.max(0, (w.energy || 0) - 18);
  w.travel.current = null;
  w.travel.lastReturnedAt = now;
  w.travel.history = Array.isArray(w.travel.history) ? w.travel.history : [];
  w.travel.history.push({ ...trip, returnedAt: now, earned: pay });
  if (w.travel.history.length > 80) w.travel.history = w.travel.history.slice(-80);
  events.push({
    id: randomUUID(),
    type: "job_done",
    at: now,
    // tripId 必须带上：播报要按它找回这条行程（2026-11-10 修，以前只有 label/pay，
    // payload 里 tripId 是 undefined，播报端 findTrip 直接落空）。
    data: { tripId: trip.id, label: trip.place.label, pay },
  });
  // 完成零工那条成就线（用户 m02676 第 6 条）：打工真正结算一次才算一次。
  bump(w, "workDone", 1);
  return { label: trip.place.label, pay };
}

// ── 装备 ─────────────────────────────────────────────
// 穿的时候槽位可以不指定：给了 kind（或只给 uid）就自己找空位，
// 两个工具/两个饰品都是这么填进去的。指定 slot 时必须是同一 kind 的格子。
export function equip(w, args, now, events) {
  const s = ensure(w);
  let slot = args.slot;
  if (slot && !SLOT_BY_ID.has(slot)) throw Error("装备位无效");
  if (args.uid === null || args.uid === undefined || args.uid === "") {
    if (!slot) throw Error("取下时要说是哪个装备位");
    const prev = s.equipment[slot];
    s.equipment[slot] = null;
    if (prev)
      events.push({
        id: randomUUID(),
        type: "unequipped",
        at: now,
        data: { slot, uid: prev },
      });
    return null;
  }
  const good = goodsById(w).get(args.uid);
  if (!good) throw Error("没有这件成品");
  if (good.price != null) throw Error("在架上卖着，卖完再说吧");
  const r = recipe(good.recipeId);
  if (r?.[2] !== "gear") throw Error("这件不是装备");
  const kind = r[5]?.slot;
  const baseTargets = slotsOfKind(kind);
  if (!baseTargets.length) throw Error("这件不知道穿哪儿");
  // ── 主副手互斥（用户 m07430）──────────────────────────────
  // 「法杖是双手的，你主手装了副手就不了装了，双手剑也是，
  //   单手剑双持你要点天赋才能使用，不然只能带盾牌」
  // ⇒ 单手武器在点了「双持」天赋后，两个手格都能放；没点就只有主手能放。
  const grip = weaponGripOf(good.recipeId);
  const tl0 = applyTalents(s.talents || {});
  const dualOK = (tl0.dualWield || 0) > 0;
  // 2026-11-23 用户 m09224 空槽「泰坦之握」：「可以双持双手武器」，备注「加成和双持一样」
  // ⇒ 点了之后双手武器也能一手一把（副手同样算五成），否则双手武器占两手。
  const titanOK = (tl0.titanGrip || 0) > 0;
  const gripOfUid = (uid) => (uid ? weaponGripOf(goodsById(w).get(uid)?.recipeId) : null);
  const twoGripOK = (g) => g === "one" || (g === "two" && titanOK);
  const targets =
    kind === "hand" && dualOK && twoGripOK(grip) ? ["hand", "offhand"] : baseTargets;
  if (slot) {
    if (!targets.includes(slot)) {
      if (kind === "hand" && slot === "offhand" && !dualOK)
        throw Error("双持要先点「双持」天赋，否则副手只能带盾");
      throw Error(`这件是${SLOT_BY_ID.get(slot).label}，穿不到别的位置`);
    }
  } else {
    // 没指定：已经在某一格穿着就换那格；否则找空格；都满就顶掉第一格。
    slot =
      targets.find((id) => s.equipment[id] === good.uid) ||
      targets.find((id) => !s.equipment[id]) ||
      targets[0];
  }
  // 同一件不能同时占两格（两个工具位很容易踩）。
  for (const id of SLOTS) if (s.equipment[id] === good.uid) s.equipment[id] = null;
  const handGrip = gripOfUid(s.equipment.hand);
  const offGrip = gripOfUid(s.equipment.offhand);
  if (slot === "offhand") {
    if (handGrip === "two" && !titanOK) throw Error("主手是双手武器，副手腾不出来");
    if (grip !== "shield" && !dualOK)
      throw Error("副手放武器要先把「双持」天赋点亮，否则只能带盾");
  }
  if (slot === "hand") {
    if (grip === "shield") throw Error("盾只能放副手");
    // 双手武器上主手 ⇒ 副手自动卸下（而不是报错），跟大多数游戏一致。
    // 2026-11-23 用户 m09224「泰坦之握」点了之后不卸，两把双手武器一手一把。
    if (grip === "two" && s.equipment.offhand && !titanOK) s.equipment.offhand = null;
    if (grip === "one" && offGrip && offGrip !== "shield" && !dualOK)
      throw Error("副手已经拿着一把武器，双持要先点「双持」天赋");
    // 泰坦之握下主手放双手武器，副手那把也必须是双持得动的（不能是盾）
    if (grip === "two" && titanOK && offGrip && offGrip === "shield")
      throw Error("副手是盾，双手武器两把握不了");
  }
  s.equipment[slot] = good.uid;
  events.push({
    id: randomUUID(),
    type: "equipped",
    at: now,
    data: { slot, kind, uid: good.uid, label: good.label },
  });
  return good;
}

// ── 学会一个技能（战斗点） ───────────────────────────────
// 2026-11-17 用户 m03974：「炼金技能用的是炼金等级的技能点和战斗无关别搞混淆了」。
// 战斗技能一律走「战斗等级给的点」，1 技能 1 点；前置规则与系内 5 点豁免在 progress.mjs。
// 用户 m03031：「改科技树加点模式外加任务，不是花钱买」⇒ 这里不再收金币。
export function learnSkill(w, args, now, events) {
  const s = ensure(w);
  const sk = skill(args.skillId);
  if (!sk) throw Error("没有这个技能");
  const chk = canLearnSkill(w, args.skillId);
  if (!chk.ok) throw Error(chk.why);
  s.skills.push(args.skillId);
  events.push({
    id: randomUUID(),
    type: "skill_learned",
    at: now,
    data: { skillId: args.skillId },
  });
  return { skillId: args.skillId, label: sk.label };
}

// ── 点一个炼金技法节点（炼金点） ─────────────────────────
// m02472 之后一个节点只对应一张配方（node.recipeId），点一下就进配方书（免费，不花金币）。
export function unlockAlchemyNode(w, args, now, events) {
  const s = ensure(w);
  const key = args.nodeKey;
  const chk = canUnlockNode(w, key);
  if (!chk.ok) throw Error(chk.why);
  const node = ALCHEMY_TREE[key];
  s.alchemyNodes.push(key);
  const got = [];
  for (const rid of node.tree) {
    if (s.known.includes(rid)) continue;
    s.known.push(rid);
    s.learnedAt[rid] = now;
    got.push(rid);
  }
  events.push({
    id: randomUUID(),
    type: "alchemy_node",
    at: now,
    data: { nodeKey: key, label: node.label, recipes: got },
  });
  return { nodeKey: key, label: node.label, recipes: got };
}

// ── 天赋（四系 × 8 个 × 1 级，每 5 级 1 点）─────────────────
// 用户 m03848「20个天赋，每个只加一点…每个系8个技能这样最多点出2系+1系一半」
//   ⇒ 每个天赋只有 1 级；总点数 = 等级给的 20 + 成就给的（s.talentBonus）。
/** 成就/任务额外给的天赋点（现在还没有成就系统，恒 0，字段先留好） */
export function talentBonusOf(s) {
  return Math.max(0, Number(s && s.talentBonus) || 0);
}

export function upgradeTalent(w, args, now, events) {
  const s = ensure(w);
  const id = args.talentId;
  const lv = levelsOf(w);
  const bonus = talentBonusOf(s);
  const chk = canRankUp(s.talents, id, lv.battle.level, bonus);
  if (!chk.ok) throw Error(chk.why);
  const t = TALENT_BY_ID.get(id);
  const next = rankOf(s.talents, id) + 1;
  s.talents[id] = next;
  // 2026-11-23 用户 m09224 空槽「等价」：「获取贤者之石配方」，备注「如果洗点自动失效」
  // ⇒ 点上的那一刻把 sage_stone 写进已学清单；洗点时再摘掉（见 respecTalents）。
  if (t.field === "sageRecipe" && !s.known.includes("sage_stone")) {
    s.known.push("sage_stone");
    s.learnedAt["sage_stone"] = now;
  }
  const lay = layoutTalentOf(id) || {};
  events.push({
    id: randomUUID(),
    type: "talent_up",
    at: now,
    data: { talentId: id, label: lay.label || t.label, branch: t.branch, rank: next },
  });
  return { talentId: id, label: lay.label || t.label, rank: next, branch: t.branch };
}

/** 洗点：把已投的天赋点全部吐回来（花金币，价格 = 已花点数 × 200）。 */
export function respecTalents(w, args, now, events) {
  const s = ensure(w);
  const spent = talentPointsSpent(s.talents);
  if (!spent) throw Error("还没点过天赋");
  const cost = spent * 200;
  if (s.gold < cost) throw Error(`洗点要 ${cost} 金币，现在只有 ${s.gold}`);
  s.gold -= cost;
  s.talents = {};
  // 2026-11-23 用户 m09224「等价」备注「如果洗点自动失效」⇒ 洗点把贤者之石一起收回。
  if (s.known.includes("sage_stone")) {
    s.known = s.known.filter((x) => x !== "sage_stone");
    delete s.learnedAt.sage_stone;
  }
  events.push({
    id: randomUUID(),
    type: "talent_respec",
    at: now,
    data: { refunded: spent, cost },
  });
  return { refunded: spent, cost };
}

/**
 * 洗技能点（2026-11-29 鱼鱼 fb:mx14ddlz：她前期点散了，想全压元素系重来）。
 * 和 respecTalents 同一口径：价格 = 已学点数 × 200 金币，洗完点自动回到点数池
 * （点数池是按「学了几条」派生的，见 progress.mjs 的 pointsOf）。
 * 炼金系技能与技法树节点不动 —— 那条线吃炼金点，和战斗点是两套。
 */
export function respecSkills(w, args, now, events) {
  const s = ensure(w);
  const learned = (s.skills || []).filter(
    (id) => SKILL_TREE[id] && SKILL_TREE[id].pool === "battle",
  );
  if (!learned.length) throw Error("还没学过战斗技能，不用洗");
  const cost = learned.length * 200;
  if (s.gold < cost) throw Error(`洗点要 ${cost} 金币，现在只有 ${s.gold}`);
  const before = learned.map((id) => ({ id, label: skill(id)?.label || id }));
  s.gold -= cost;
  s.skills = s.skills.filter((id) => !learned.includes(id));
  events.push({
    id: randomUUID(),
    type: "skill_respec",
    at: now,
    data: { refunded: learned.length, cost, skills: before },
  });
  return { refunded: learned.length, cost, skills: before };
}

/** 天赋面板数据（前端天赋页读这个） */
export function talentPanel(w) {
  const s = ensure(w);
  const lv = levelsOf(w);
  return talentSnapshot(lv.battle.level, s.talents, talentBonusOf(s));
}

// ── 配方书 ───────────────────────────────────────────
export function learn(w, args, now, events) {
  const s = ensure(w);
  const rid = args.recipeId;
  const r = recipe(rid);
  if (!r) throw Error("没有这张配方");
  if (s.known.includes(rid)) throw Error("已经学会了");
  // 用户 m00188 任务包 4（配方来源隔离）：任务专属（quest）只能靠委托给。
  // 四叶草 / 魔女武装那 181 张如果也能花钱自学，「只能靠任务拿」这套设定就是假的，
  // 而且委托图纸奖励也会跟着失去意义。
  if (RECIPE_SOURCE[rid]?.source === "quest")
    throw Error("这张是委托给的，花钱学不到 —— 等委托派到它");
  // 2026-11-24 用户 m00360：鲸鱼八件只能由南方海角八城的城市成就发图纸。
  // 光靠 shopRecipes() 不上架是不够的 —— learn() 是另一条入口，能绕过货架直接学。
  if (RECIPE_SOURCE[rid]?.source === "achievement")
    throw Error("这张是成就给的，买不到 —— 走遍南方海角八城才有");
  // 2026-12-26：学园学分装备只能到校长办公室学分兑换，不能被学/买/抽到。
  if (RECIPE_SOURCE[rid]?.source === "credit" || r[5]?.creditOnly)
    throw Error("这张是学园学分兑换专属，买不到也学不到 —— 去玛拉利亚学园城的校长办公室换");
  // 技能树配方只能花炼金点在树上解锁；通用学习入口不能绕过这条成长线。
  if (RECIPE_SOURCE[rid]?.source === "tree")
    throw Error("这张要去炼金技法树解锁，不能直接花钱学");
  // 2026-12-27 用户拍板（配方学费）：科技树 / 任务委托 / 天赋都是点数或任务给的，不收钱；
  // 只有商店（配方小铺 / 铁匠铺）卖的那批才真要付金币。贤者之石走天赋「等价」，不能花钱学。
  if (RECIPE_SOURCE[rid]?.source === "talent")
    throw Error("这张是炼金天赋「等价」点出来的，不能花钱学 —— 去天赋里点");
  // 等级门槛（用户 m02685）：高阶配方要炼金等级够才学得会，硬拦。
  const lv = levelsOf(w);
  const needTier = recipeTier(rid);
  const myTier = tierOfLevel(lv.alchemy.level);
  if (needTier > myTier)
    throw Error(
      // 2026-12-06 修：门槛等级一直按 (tier-1)*10+1 报（三阶会写 21 级），
      // 实际档位是 20 级一档（levels.mjs 的 tierMinLevel），照旧写会让人白练。
      `这张要${TIER_LABEL[needTier]}配方（炼金等级 ${tierMinLevel(needTier)} 级）`,
    );
  const cost = r[4] * RECIPE_LEARN_FACTOR;
  if (s.gold < cost) throw Error(`金币不够，要 ${cost} 枚`);
  s.gold -= cost;
  s.known.push(rid);
  s.learnedAt[rid] = now;
  // 成就：学会配方那条线（2026-11-26 用户 m01240 第 8 条「先做能回填的」里的一条）。
  // 老存档由 syncCounters 从 known.length 回填，这里只管往后每学一张 +1。
  bump(w, "learnRecipe", 1);
  events.push({
    id: randomUUID(),
    type: "recipe_learned",
    at: now,
    data: { recipeId: rid, cost },
  });
  return { recipeId: rid, cost };
}

// ── 每日委托（一天三单，2026-11-08 用户 m06987「每日委托要多条」）──
// 每城独立（用户 m03131）：「每个城市的委托是独立的，每天也不一样（按照城市附近特产）」。
// 记账 key 用「城:日期」，于是霜脊关的单不会占掉萨林的额度。
function commissionKey(w, now) {
  const city = w?.base || "salin";
  return `${city}:${dayOf(now)}`;
}
export function commissionList(w, now) {
  const s = ensure(w);
  const city = w.base || "salin";
  const day = dayOf(now);
  const claimed = s.claimedDaily?.[commissionKey(w, now)] || [];
  // 正穿在身上的那件不能拿去交委托（claim 里会抛「这件正装备着」）。
  // 以前 have 只数「库里有几件」，没排除装备中的，于是自动打工每 5 分钟
  // 把同一单反复挑出来、反复撞 400（2026-11-10 修，用户 m00790 选 A）。
  const equipped = new Set(Object.values(s.equipment || {}).filter(Boolean));
  // 用户 m00188 任务包 4：把来源表传下去，图纸奖励才不会再抽到技能树专属的配方。
  return commissionListFor(day, s.known, myTier(w), city, RECIPE_SOURCE).map((c) => ({
    ...c,
    claimed: claimed.includes(c.index),
    // 2026-12-26：玛拉利亚一带（学园委托）多给学分，写在单子上。
    credits: schoolCreditFor(city, c.index),
    // 2026-12-28：浮空群岛各城的每日委托多给船坞工票（船坞线）。
    dockTickets: dockTicketFor(city, c.index),
    have: s.goods.some(
      (g) => g.recipeId === c.recipeId && !equipped.has(g.uid),
    ),
  }));}
// 老接口：给「今天还有没有活」这类判断用，返回第一单未交的，全交完返回 null。
export function commission(w, now) {
  const list = commissionList(w, now).filter((c) => !c.claimed);
  return list[0] || null;
}
export function claim(w, now, events, args = {}) {
  const s = ensure(w);
  const city = w.base || "salin";
  const day = dayOf(now);
  const key = commissionKey(w, now);
  const list = commissionListFor(day, s.known, myTier(w), city, RECIPE_SOURCE);
  if (!list.length) throw Error("今天没有委托");
  const idx =
    typeof args.index === "number"
      ? args.index
      : args.id
        ? list.findIndex((c) => c.id === args.id)
        : list.findIndex((c) => !(s.claimedDaily?.[key] || []).includes(c.index));
  const c = list[idx];
  if (!c) throw Error("没有这一单");
  const done = s.claimedDaily?.[key] || [];
  if (done.includes(c.index)) throw Error("这一单已经交过了");
  const r = recipe(c.recipeId);
  // 优先挑没穿在身上的那件；全都穿着才算真的交不了。
  const owned = s.goods
    .filter((g) => g.recipeId === c.recipeId)
    .sort((a, b) => b.score - a.score);
  const cand =
    owned.find((g) => !Object.values(s.equipment).includes(g.uid)) || owned[0];
  if (!cand) throw Error(`库里没有「${r[1]}」，先做一件出来`);
  if (Object.values(s.equipment).includes(cand.uid))
    throw Error("这件正装备着，先取下来再交");
  s.goods = s.goods.filter((g) => g.uid !== cand.uid);
  s.gold += c.reward;
  // 2026-12-26 用户 m02307：「学校的委托额外学分报酬，可以到校长室兑换」。
  // 玛拉利亚一带（国别 manalia）的每日委托多给一份学分；其他城没有。
  const creditGain = schoolCreditFor(city, c.index);
  if (creditGain > 0) {
    s.credits += creditGain;
    // 2026-12-28 v2：任务链「累计获得学分」门槛读这本终身总账（花掉不减）。
    s.creditsEarned = (Number(s.creditsEarned) || 0) + creditGain;
  }
  // 2026-12-28：浮空群岛各城的每日委托多给船坞工票。
  const dockGain = dockTicketFor(city, c.index);
  if (dockGain > 0) {
    s.dockTickets = (Number(s.dockTickets) || 0) + dockGain;
    s.dockTicketsEarned = (Number(s.dockTicketsEarned) || 0) + dockGain;
  }
  if (!s.claimedDaily || typeof s.claimedDaily !== "object") s.claimedDaily = {};
  s.claimedDaily[key] = [...done, c.index];
  // 兼容老字段：第一单交掉时也写上 claimedDay（历史回填、旧代码都读它）
  if (c.index === 0) s.claimedDay = day;
  // 2026-11-09 用户 m12050：限量素材从委托里出 —— 每单搭一份采集地拿不到的素材。
  const bonusGained = [];
  if (c.bonusMaterial && material(c.bonusMaterial)) {
    // 用户 m16144：单素材 99 份上限，委托搭赠同样受它约束。
    let addedBonus = 0;
    if ((s.materials[c.bonusMaterial] || 0) < STACK_MAX) {
      s.materials[c.bonusMaterial] = (s.materials[c.bonusMaterial] || 0) + 1;
      addedBonus = 1;
    }
    if (!s.found[c.bonusMaterial]) s.found[c.bonusMaterial] = now;
    // 2026-12-28 v2：累计到手总账也记一笔（任务链「备料」读 gained）。
    if (addedBonus) {
      if (!s.gained || typeof s.gained !== "object") s.gained = {};
      s.gained[c.bonusMaterial] = (Number(s.gained[c.bonusMaterial]) || 0) + 1;
    }
    bonusGained.push(c.bonusMaterial);
    events.push({
      id: randomUUID(),
      type: "material_gained",
      at: now,
      data: { item: c.bonusMaterial, from: "commission" },
    });
  }
  // 用户 m13588「种子可以在…委托…获得」：第二单额外搭一包种子。
  // 种子单独一份存货，不能混进 materials（否则会被配方当素材抓走）。
  if (c.index === 1) {
    const seedId = seedForDay(day);
    const gd = ensureGarden(w);
    gd.seeds[seedId] = (gd.seeds[seedId] || 0) + 1;
    events.push({
      id: randomUUID(),
      type: "garden_seed_gained",
      at: now,
      data: { seed: seedId, label: gardenSeedLabel(seedId), from: "commission" },
    });
  }
  // 用户 m04863：「委托就不要配方了，换成给成品或者素材，目前配方数量不够那么多用」
  // ⇒ 原来第一单搭一张图纸（直接把配方塞进 known），现在改成搭**一件成品**：
  //   按派单时算好的 c.bonusGood 造一件「优良」品质的东西放进库房。
  //   图纸不再由委托产出 —— 它们只从任务链 / 技能树 / 店里来。
  let bonusGood = null;
  if (c.bonusGood && recipe(c.bonusGood)) {
    const gr = recipe(c.bonusGood);
    const score = 70; // 优良品固定分：跟小卖部买成品、集市买成品同一档
    const quality = qualityOf(score);
    // 成品走 goods，不占素材仓位（素材才有 99 份上限），这里不做额外拦截。
    bonusGood = makeGood(
      w,
      c.bonusGood,
      {
        label: gr[1],
        score,
        quality: quality.key,
        qualityLabel: quality.label,
        value: priceOf(gr[4], score),
        tint: null,
      },
      now,
      { fromCommission: true },
    );
  }
  s.claimHistory.push({
    at: now,
    weekly: false,
    // index 以前没存，历史里只能靠 recipeId 认（用户在查「第几单」时对不上）
    index: c.index,
    day,
    recipeId: c.recipeId,
    label: r[1],
    reward: c.reward,
    quality: cand.quality,
    qualityLabel: cand.qualityLabel,
    score: cand.score,
    bonusLabel: c.bonusLabel || "",
    // 用户 m04863：搭赠从「图纸」换成「成品」，历史里也记一笔，方便查。
    bonusGoodLabel: bonusGood ? bonusGood.label : "",
    // 2026-12-26：学校委托额外学分也记进历史（没给学分的城是 0）。
    credits: creditGain || 0,
    dockTickets: dockGain || 0,
  });
  bump(w, "quest", 1);
  events.push({
    id: randomUUID(),
    type: "commission_claimed",
    at: now,
    data: {
      recipeId: c.recipeId,
      reward: c.reward,
      uid: cand.uid,
      bonusMaterial: c.bonusMaterial || "",
      bonusLabel: c.bonusLabel || "",
      bonusGoodLabel: bonusGood ? bonusGood.label : "",
    },
  });
  return {
    recipeId: c.recipeId,
    reward: c.reward,
    index: c.index,
    bonusMaterial: c.bonusMaterial || "",
    bonusLabel: c.bonusLabel || "",
    bonusGood: c.bonusGood || "",
    bonusGoodLabel: bonusGood ? bonusGood.label : "",
    credits: creditGain || 0,
    dockTickets: dockGain || 0,
  };
}

// ── 具名任务链（任务包 9，2026-11-19）────────────────────────────
// 跟下面的「商会每日三单」是两套东西：
//   · 每日委托 = 按日期随机抽、做完就没了、有额度；
//   · 任务链   = 有名字、有阶段顺序、交过就不会再出现、跨天跨周都算数。
// 放在 claim 之前，因为两者都往 claimHistory 里写。
export function questPanel(w) {
  const s = ensure(w);
  const worn = new Set(Object.values(s.equipment || {}).filter(Boolean));
  return QUEST_CHAINS.map((chain) => {
    const prog = s.quests?.[chain.id] || blankProgress();
    const done = Array.isArray(prog.done) ? prog.done : [];
    // 「当前阶段」= 第一个还没交的阶段。全部交完就是 null（这条线走完了）。
    const current = chain.stages.find((st) => !done.includes(st.id)) || null;
    const accept = canAccept(chain, s.quests || {}, w);
    // 奖励预览：接取前也能看见每一阶段给什么（用户要求「交了才知道」不行）。
    const stages = chain.stages.map((st, i) => {
      const isDone = done.includes(st.id);
      const isCurrent = current && current.id === st.id;
      const pick = isCurrent ? stagePick(st, w) : null;
      return {
        id: st.id,
        index: i,
        title: st.title,
        hint: st.hint,
        needCount: st.need.count,
        needDistinct: !!st.need.distinct,
        // 2026-12-03：任务链条件可能是「素材/击杀/通关/委托/头目」，
        // 把这类条件的中文名给前端，面板上就能写成「还需 12（后山的野兽）」。
        needLabel: st.need.label || "",
        consumesGoods: st.need.source === "goods",
        progress: isCurrent && pick ? (pick.progress ?? pick.picked.length) : 0,
        // 2026-12-28 v2：多条件段（备料 / 积分门槛 / 开锅）逐项进度 + 炼金等级门槛 + 是否被等级锁着。
        minAlchemyLevel: Number(st.minAlchemyLevel) || 0,
        locked: isCurrent && pick ? !!pick.locked : false,
        conditions: isCurrent && pick && Array.isArray(pick.conditions)
          ? pick.conditions.map((c) => ({ label: c.label || "", progress: c.progress, need: c.need, ok: !!c.ok, kind: c.kind || "" }))
          : [],
        reward: st.reward,
        done: isDone,
        current: !!isCurrent,
        // 只给当前阶段算「够不够交」，别的阶段算出来会误导（素材还没攒到那一步）。
        ready: isCurrent ? !!(pick && pick.ok) : false,
        why: isCurrent && pick ? pick.why : "",
        pickedUids: isCurrent && pick ? pick.picked.map((g) => g.uid) : [],
      };
    });
    return {
      id: chain.id,
      name: chain.name,
      desc: chain.desc,
      unlock: chain.unlock || null,
      // 用户 m05506：封存的线（四叶草 / 魔女）前端要能整块收起来，别占着任务页。
      sealed: chain.sealed || "",
      // 2026-12-26：校长室线（四叶草 / 学园线）由校长办公室接取与交付，公会那边不重复摆。
      principal: isPrincipalChain(chain),
      // 2026-12-28：船坞线（云海造船）由云港空港船坞接取与交付，公会那边同样不重复摆。
      shipyard: isShipyardChain(chain),
      needCity: chain.needCity || "",
      minLevel: Number(chain.minLevel) || 0,
      // 2026-12-28 v2：炼金等级开启（四叶草 35 / 云海造船 40）。
      minAlchemyLevel: Number(chain.minAlchemyLevel) || 0,
      accepted: !!prog.accepted,
      canAccept: accept.ok,
      why: accept.why,
      doneCount: done.length,
      totalCount: chain.stages.length,
      allDone: done.length >= chain.stages.length,
      stages,
    };
  });
}

// 接一条任务链：只是把 accepted 打开，不动东西、不发奖。
export function questAccept(w, args, now = Date.now()) {
  const s = ensure(w);
  const chain = chainById(args?.chainId);
  if (!chain) throw Error("没有这条任务");
  const prog = s.quests[chain.id] || (s.quests[chain.id] = blankProgress());
  if (prog.accepted) throw Error("这条任务已经接了");
  const gate = canAccept(chain, s.quests, w);
  if (!gate.ok) throw Error(gate.why);
  const here = atPrincipalOffice(w, chain);
  if (!here.ok) throw Error(here.why);
  prog.accepted = true;
  prog.acceptedAt = now;
  for (const rid of QUEST_START_RECIPES[chain.id] || []) {
    if (!recipe(rid)) throw Error(`入门图纸不存在：${rid}`);
    if (!s.known.includes(rid)) s.known.push(rid);
  }
  return { chainId: chain.id, name: chain.name };
}

// 交当前阶段：从储物箱里按规矩挑几件扣掉，发钱，记 done。
// 幂等：已经交过的阶段再交一次直接抛错（不是静默成功）。
export function questTurnIn(w, args, now, events) {
  const s = ensure(w);
  const chain = chainById(args?.chainId);
  if (!chain) throw Error("没有这条任务");
  const prog = s.quests[chain.id];
  if (!prog || !prog.accepted) throw Error("这条任务还没接");
  const atOffice = atPrincipalOffice(w, chain);
  if (!atOffice.ok) throw Error(atOffice.why);
  if (!Array.isArray(prog.done)) prog.done = [];
  const stage = chain.stages.find((st) => !prog.done.includes(st.id));
  if (!stage) throw Error("这条线已经走完了");
  // 允许前端指定 uid（玩家自己挑），但必须仍是这一阶段认的东西。
  const worn = new Set(Object.values(s.equipment || {}).filter(Boolean));
  let picked = [];
  // 2026-12-28 v2：source:"all" 的复合段只核进度（累计），不扣任何东西；
  // 其中若嵌了 gather 类型（旧式学园段），照旧把素材交出去。
  if (stage.need.source === "task" || stage.need.source === "all") {
    // 素材/击杀/通关/委托/头目这类条件：只核进度（交给任务系统算），不消耗成品。
    const check = stagePick(stage, w);
    if (!check.ok) throw Error(check.why);
    if (stage.need.source === "all") {
      for (const part of stage.need.parts || []) {
        if (part?.source === "task" && part.need?.type === "gather" && part.need?.material) {
          const want = Number(part.count) || 1;
          const have = Number(s.materials?.[part.need.material]) || 0;
          if (have < want) throw Error(`素材不够：要 ${want} 个，现在 ${have} 个`);
          s.materials[part.need.material] = have - want;
        }
      }
    } else {
    // 只有「搜集素材」这一类要真的把素材交出去，其余都是累计计数，不扣东西。
    const spec = stage.need.need || {};
    if (spec.type === "gather" && spec.material) {
      const want = Number(stage.need.count) || 1;
      const have = Number(s.materials?.[spec.material]) || 0;
      if (have < want) throw Error(`素材不够：要 ${want} 个，现在 ${have} 个`);
      s.materials[spec.material] = have - want;
    }
    }
  } else if (stage.need.source !== "goods") {
    const check = stagePick(stage, w);
    if (!check.ok) throw Error(check.why);
  } else if (Array.isArray(args?.uids) && args.uids.length) {
    const byUid = new Map(s.goods.map((g) => [g.uid, g]));
    const seen = new Set();
    for (const uid of args.uids) {
      if (seen.has(uid)) throw Error("同一件不能交两次");
      seen.add(uid);
      const g = byUid.get(String(uid));
      if (!g) throw Error("库里没有这件");
      if (!stage.need.test(g)) throw Error(`「${g.label}」不算这一阶段要的东西`);
      if (worn.has(g.uid)) throw Error("这件正装备着，先取下来再交");
      if (g.price != null) throw Error("这件还摆在货架上，先下架再交");
      picked.push(g);
    }
    if (stage.need.distinct && new Set(picked.map((g) => g.recipeId)).size < stage.need.count)
      throw Error(`要 ${stage.need.count} 种不一样的`);
    if (picked.length !== stage.need.count)
      throw Error(`这一阶段要交 ${stage.need.count} 件，现在选了 ${picked.length} 件`);
  } else {
    const auto = pickForStage(stage, s.goods, worn);
    if (!auto.ok) throw Error(auto.why || "还凑不齐");
    picked = auto.picked;
  }
  const uids = new Set(picked.map((g) => g.uid));
  s.goods = s.goods.filter((g) => !uids.has(g.uid));
  const gold = Math.max(0, Math.round(stage.reward?.gold || 0));
  s.gold += gold;
  // 2026-12-26：学园线的每一段都带学分（校长室的任务，学分进同一个池子，去校长室兑换）。
  const creditGain = Math.max(0, Math.round(stage.reward?.credits || 0));
  if (creditGain > 0) {
    s.credits = (Number(s.credits) || 0) + creditGain;
    s.creditsEarned = (Number(s.creditsEarned) || 0) + creditGain;
  }
  // 2026-12-28：云海造船每一段给船坞工票（浮空群岛的「地区货币」，到空港船坞换补给）。
  const dockGain = Math.max(0, Math.round(stage.reward?.dockTickets || 0));
  if (dockGain > 0) {
    s.dockTickets = (Number(s.dockTickets) || 0) + dockGain;
    s.dockTicketsEarned = (Number(s.dockTicketsEarned) || 0) + dockGain;
  }
  for (const rid of stage.reward?.recipes || []) {
    if (!recipe(rid)) throw Error(`任务图纸不存在：${rid}`);
    if (!s.known.includes(rid)) s.known.push(rid);
  }
  prog.done.push(stage.id);
  // 任务链的交付也写进「历史委托」，面板底下那栏能看到（跟商会委托排在一起）。
  s.claimHistory.push({
    at: now,
    weekly: false,
    day: "",
    recipeId: picked[0]?.recipeId || "",
    label: `${chain.name} · ${stage.title}`,
    reward: gold,
    quality: picked[0]?.quality,
    qualityLabel: picked[0]?.qualityLabel,
    score: picked[0]?.score,
    count: picked.length,
    quest: chain.id,
    stage: stage.id,
    credits: creditGain || 0,
    dockTickets: dockGain || 0,
  });
  bump(w, "quest", 1);
  events.push({
    id: randomUUID(),
    type: "quest_stage_done",
    at: now,
    data: {
      chain: chain.id,
      stage: stage.id,
      gold,
      count: picked.length,
    },
  });
  const next = chain.stages.find((st) => !prog.done.includes(st.id)) || null;
  return {
    chainId: chain.id,
    name: chain.name,
    stage: stage.id,
    title: stage.title,
    gold,
    credits: creditGain || 0,
    dockTickets: dockGain || 0,
    count: picked.length,
    labels: picked.map((g) => g.label),
    next: next ? { id: next.id, title: next.title } : null,
    allDone: !next,
  };
}

// ── 每周委托：一周一单，奖励是日委托的两倍多 ──────────
export function weeklyCommission(w, now) {
  const s = ensure(w);
  // 每周委托也按据点城分开（用户 m15791）。
  // 2026-11-13 用户 m00440：顺带把「还没学会的技能」当奖励带上（周长才给技能）。
  return weeklyCommissionFor(
    weekKeyOf(now),
    s.known,
    myTier(w),
    w.base || "salin",
    s.skills,
    tierOfLevel(levelsOf(w).battle.level),
  );
}
// 「够格能交的周委托成品」——面板和交货必须共用这一个函数，否则两边口径会打架。
// includeEquipped=false（默认）：能交的（穿在身上的不算，交出去人就裸了）。
// includeEquipped=true：只数「够格但正穿着」的，用来告诉面板「另外还有 N 件穿着」。
function qualifiedWeekly(s, recipeId, minScore, includeEquipped = false) {
  const equipped = new Set(Object.values(s.equipment).filter(Boolean));
  return s.goods.filter((g) => {
    if (g.recipeId !== recipeId) return false;
    if (g.score < minScore) return false;
    const worn = equipped.has(g.uid);
    return includeEquipped ? worn : !worn;
  });
}
export function claimWeekly(w, now, events) {
  const s = ensure(w);
  const key = weekKeyOf(now);
  const c = weeklyCommission(w, now);
  if (!c) throw Error("这周没有周委托");
  if (s.weekClaimed === key) throw Error("这周的委托已经交过了");
  const r = recipe(c.recipeId);
  // 周委托加难：要三件，品质得在「优良」以上（用户 m06987；阈值走 QUALITY_TIERS 的 good.min）
  const need = c.need || WEEKLY_NEED_COUNT;
  const minScore = c.minScore ?? WEEKLY_NEED_SCORE;
  const pool = qualifiedWeekly(s, c.recipeId, minScore).sort(
    (a, b) => b.score - a.score,
  );
  if (pool.length < need) {
    const worn = qualifiedWeekly(s, c.recipeId, minScore, true).length;
    const extra = worn ? `（另有 ${worn} 件够格但正穿着，先取下就能交）` : "";
    throw Error(
      `周委托要 ${need} 件「${r[1]}」，品质得优良以上（分数 ≥${minScore}），库里只有 ${pool.length} 件够格${extra}`,
    );
  }
  const take = pool.slice(0, need);
  const uids = new Set(take.map((g) => g.uid));
  s.goods = s.goods.filter((g) => !uids.has(g.uid));
  s.gold += c.reward;
  s.weekClaimed = key;
  // ⚠️ 2026-11-28 用户 m02377「1.退」：周委托**不再发技能**。
  // 原本这里会 `s.skills.push(c.skillId)`，只靠上游 `weeklyCommissionFor()` 返回空 skillId
  // 来保证不送 —— 那是「约定」，不是闸：上游哪天又把 skillId 填回来，这里就照发不误
  // （鱼鱼 11-22 / 11-23 就是这么白拿了 sb006 / sb001）。
  // 现在改成硬闸：**任何来源都不许绕过技能树发技能**（技能只能花点在技能树学）。
  // 留一条事件记录，方便以后排查「技能怎么多出来的」。
  let skillId = "";
  if (c.skillId && !s.skills.includes(c.skillId)) {
    events.push({
      id: randomUUID(),
      type: "skill_denied",
      at: now,
      data: { skillId: c.skillId, from: "weekly", reason: "技能只能从技能树学" },
    });
  }
  s.claimHistory.push({
    at: now,
    weekly: true,
    day: key,
    recipeId: c.recipeId,
    label: r[1],
    reward: c.reward,
    quality: take[0].quality,
    qualityLabel: take[0].qualityLabel,
    score: take[0].score,
    count: need,
    skillId,
  });
  bump(w, "weekQuest", 1);
  bump(w, "quest", 1);
  events.push({
    id: randomUUID(),
    type: "commission_claimed",
    at: now,
    data: { recipeId: c.recipeId, reward: c.reward, uid: take[0].uid, weekly: true },
  });
  return {
    recipeId: c.recipeId,
    reward: c.reward,
    week: key,
    count: need,
    skillId,
    skillLabel: skillId ? skill(skillId)?.label || skillId : "",
  };
}

// ── 工会小卖部：买东西 ───────────────────────────────
// 每天每种限买一次（shopBought 记日期），货单本身每天重摇（见 alchemy.shopFor）。
// 用户 m12773「湖畔工坊不是炼金工坊，你就当成一个小店，有炼金配方可以买」。
// 原来所有 craft 类地点（军需工坊 / 熔炉工房 / 铁匠铺 / 大锻炉 / 树洞工房…）
// 的 enter 全是 workshop，点「进去」就把人塞回自己的炼金工房 —— 定位是错的。
// 现在分两种：自家工房那座城、id=alchemy 的点，还是进工房；
// 别城的 craft 点进「配方小铺」，只卖配方。
export function shopAt(base, city, placeId) {
  return !city || city === base || placeId === "alchemy";
}
export function isAt(state, city, placeId) {
  const base = state?.base || "salin";
  const c = city || base;
  const p = placeId || (c === base ? "alchemy" : "");
  return { base, city: c, place: p, shop: shopAt(base, c, p) };
}

export function shop(w, now) {
  const s = ensure(w);
  const day = dayOf(now);
  // 用户 m15791「每个城镇的工会贩卖物品…不一样」：货单按据点城摇，
  // 素材优先本地货（见 alchemy.shopFor 的 city 参数）。
  // 用户 m18422：越阶的技能书/配方不上架 —— 阶位由这里算好传进去，
  // 免得 shopFor 自己去猜炼金/战斗等级（它只有 known/skills 两个数组）。
  const lv = levelsOf(w);
  const base = shopFor(day, {
    known: s.known,
    skills: s.skills,
    city: w.base || "salin",
    alchemyTier: tierOfLevel(lv.alchemy.level),
    battleTier: tierOfLevel(lv.battle.level),
    rule: shopRule(w.base || "salin", "guild"),
    // 用户 m00188 任务包 4：任务专属配方不许上小卖部。
    source: RECIPE_SOURCE,
  });
  // 后花园的种子（用户 m13588「种子可以在市场买」）：每天固定两种，
  // 不占 shopFor 那 7 件的位置 —— 种子是长期玩法，不该跟技能书抢格子。
  // 后院鱼苗（用户 m00703 第 11 条）：每天一种，再单开一格。
  // 用户 m07819「没有学会的都显示未学会」：卡片要能标「已学会 / 未学会」，
  // 所以这里把学没学过算进快照。技能书看 s.skills、配方看 s.known，
  // 素材/成品/种子/鱼苗不是「学」出来的，一律 false（前端也不会给它们打这个标签）。
  // 2026-12-21 用户 m02535 第 2 条选 A（+B+C+D）：鱼苗每天 1 种 → 3 种，每种一买 3 只。
  // 一天只出一种鱼苗的话，养鱼日常根本排不上队（4 个池子等一包苗）。
  const fryRows = fryShopFor(day, 3).map((it) => ({ ...it, count: 3 }));
  return [...base, ...seedShopFor(day, 2), ...fryRows].map((it) => {
    const learned =
      it.kind === "skill"
        ? s.skills.includes(it.skillId)
        : it.kind === "recipe"
          ? s.known.includes(it.recipeId)
          : false;
    // 用户 m01163：种子/鱼苗本身没有阶位概念，统一按一阶（C 绿）上色，
    // 至少有边框，不会跟商品混在一起显得没做完。
    const tier = it.tier || 1;
    // 种子/鱼苗可以当天重复买（2026-12-23），所以不给它们打「已买」标记，否则面板会锁死按钮。
    const repeatable = it.kind === "seed" || it.kind === "fry";
    return { ...it, tier, learned, bought: !repeatable && s.shopBought[it.id] === day };
  });
}

export function buy(w, args, now, events) {
  return buyFromList(w, shop(w, now), args, now, events);
}

// 买入的公共部分：给一张货单 + itemId，剩下全是同一套规矩。
// 小卖部 / 铁匠铺（用户 m05892）共用 —— 阶位闸、quest 配方闸、
// 限购、按 kind 发放，一行都不用各写一份。
function buyFromList(w, list, args, now, events) {
  const s = ensure(w);
  const day = dayOf(now);
  const item = list.find((it) => it.id === args.itemId);
  if (!item) throw Error("货架上没有这件");
  // 2026-12-23 鱼鱼反馈：种子/鱼苗是消耗品，一天只准买一次根本不够（12 块地 / 4 个池子）。
  // 只有「学会就永久生效」的东西（技能书/配方/装备/素材）才限一天一件。
  const repeatable = item.kind === "seed" || item.kind === "fry";
  if (!repeatable && s.shopBought[item.id] === day) throw Error("今天这件已经买过了");
  // 用户 m18422「不能售卖…高于当前炼金或者战斗阶级的」第二道闸。
  // 货单那边已经过滤过，这里再拦一次：技能书看战斗阶、配方和成品看炼金阶。
  // 必须在扣钱之前 —— 不然被拦了还白掉金币。
  if (item.kind === "skill" || item.kind === "recipe" || item.kind === "gear") {
    const lv = levelsOf(w);
    const isSkill = item.kind === "skill";
    const needTier = isSkill ? skillTier(item.skillId) : recipeTier(item.recipeId);
    const myTier = isSkill
      ? tierOfLevel(lv.battle.level)
      : tierOfLevel(lv.alchemy.level);
    if (needTier > myTier) {
      const which = isSkill ? "战斗" : "炼金";
      throw Error(
        `这件要${TIER_LABEL[needTier]}（${which}等级 ${tierMinLevel(needTier)} 级），现在还买不了`,
      );
    }
  }
  // 用户 m00188 任务包 4：任务专属配方即便出现在货单上也不许买（双保险，扣钱之前）。
  if (item.kind === "recipe" && RECIPE_SOURCE[item.recipeId]?.source === "quest")
    throw Error("这张是委托给的，柜台买不到");
  // 2026-11-24 用户 m00360：成就专属（南方海角鲸鱼八件）同理 —— 货单理论上不会摆，
  // 但这里再拦一道，免得以后加货源时把它们顺手带进来。
  if (item.kind === "recipe" && RECIPE_SOURCE[item.recipeId]?.source === "achievement")
    throw Error("这张是成就给的，柜台买不到");
  // 2026-11-23 用户 m09224 新天赋「口才」：「买入售价减少10%」⇒ 实际付的钱单独算，
  // item.price 仍是挂牌价（货单/日志都照它显示），只在这里打折。
  const pay = Math.max(1, Math.round(item.price * (1 - (Number(effects(w).buyRate) || 0))));
  if (s.gold < pay) throw Error(`金币不够，要 ${pay} 枚`);
  s.gold -= pay;
  s.shopBought[item.id] = day;

  if (item.kind === "skill") {
    if (s.skills.includes(item.skillId)) throw Error("这个技能已经学会了");
    s.skills.push(item.skillId);
  } else if (item.kind === "recipe") {
    if (s.known.includes(item.recipeId)) throw Error("这张配方已经学会了");
    s.known.push(item.recipeId);
    s.learnedAt[item.recipeId] = now;
  } else if (item.kind === "material") {
    // 用户 m16144：单素材封顶 99 份 —— 已经满了就别让人白花钱。
    const room = STACK_MAX - (s.materials[item.materialId] || 0);
    if (room < (item.count || 1))
      throw Error(`这个素材箱里已经存了 ${STACK_MAX} 份，装不下了`);
    s.materials[item.materialId] = (s.materials[item.materialId] || 0) + item.count;
    if (!s.found[item.materialId]) s.found[item.materialId] = now;
    // 2026-12-28 v2：小卖部买的素材也计入「累计到手」。
    if (!s.gained || typeof s.gained !== "object") s.gained = {};
    s.gained[item.materialId] = (Number(s.gained[item.materialId]) || 0) + (Number(item.count) || 1);
  } else if (item.kind === "seed") {
    // 种子单独一份存货（不进炼金素材箱，否则会被配方当素材抓走）
    const g = ensureGarden(w);
    g.seeds[item.seedId] = (g.seeds[item.seedId] || 0) + (item.count || 1);
  } else if (item.kind === "fry") {
    // 鱼苗同理，单独放池子的存货里
    const p = ensurePond(w);
    p.fries[item.fryId] = (p.fries[item.fryId] || 0) + (item.count || 1);
  } else if (item.kind === "gear") {
    // 买成品：直接按「优良」品质造一件放成品库。
    // 2026-11-09 品质分档后顺手对齐：原来 score=82 落在「精品」档、label 却写死「优良」，
    // 分档倍率一上来这件货会白拿精品档的 ×1.4。改成 70（优良档）+ label 从 quality 取，别再对不上。
    const r = recipe(item.recipeId);
    const score = 70;
    const quality = qualityOf(score);
    s.goods.push({
      uid: randomUUID(),
      recipeId: item.recipeId,
      label: r[1],
      baseLabel: r[1],
      category: r[2],
      score,
      quality: quality.key,
      qualityLabel: quality.label,
      value: priceOf(r[4], score),
      price: null,
      craftedAt: now,
      fromShop: true,
    });
    s.crafts += 0;
  } else {
    throw Error("这件买不了");
  }

  events.push({
    id: randomUUID(),
    type: "shop_bought",
    at: now,
    data: { itemId: item.id, kind: item.kind, price: pay, listPrice: item.price, label: item.label },
  });
  return { itemId: item.id, label: item.label, price: pay, kind: item.kind };
}

// ── 配方小铺：货单与买入 ────────────────────────────────
// 只卖配方，不卖技能书/素材/成品 —— 那些在公会小卖部。
// 每天每种限买一次，和公会共用同一个 shopBought 记录（一个人不至于两边都算「今天第一次」）。
export function recipeShop(w, now) {
  const s = ensure(w);
  const day = dayOf(now);
  const lv = levelsOf(w);
  return recipeShopFor(day, {
    known: s.known,
    city: w.base || "salin",
    alchemyTier: tierOfLevel(lv.alchemy.level),
    rule: shopRule(w.base || "salin", "recipe"),
    // 用户 m03217：「配方架不需要金币，因为这边已经不能购买，另外需要购买的配方
    // 在这边也不需要显示价格」⇒ 店里只摆真能买的（source === "shop" 的装饰配方），
    // 技能树里能学的、任务给的都不出现在货架上，免得玩家看到买不了的货。
    source: RECIPE_SOURCE,
  }).map((it) => ({ ...it, bought: s.shopBought[it.id] === day }));
}

export function buyRecipe(w, args, now, events) {
  const s = ensure(w);
  const day = dayOf(now);
  const item = recipeShop(w, now).find((it) => it.id === args.itemId);
  if (!item) throw Error("店里今天没有这张配方");
  // 2026-12-23 用户：「恶搞的配方可以名字是，神秘的配方，然后随机开出配方，
  //   已经获取的就转成金币」⇒ 这张不是真配方，而是一张「没鉴定的卷」：
  //   掏钱 → 从恶搞池里随机封一张进 `w.errands.scrolls`，拆开才知道是什么（见 errands.errandOpenScroll）。
  if (item.effect?.mystery) {
    const payM = Math.max(1, Math.round(item.price * (1 - (Number(effects(w).buyRate) || 0))));
    if (s.gold < payM) throw Error("金币不够，要 " + payM + " 枚");
    const pool = RECIPES.filter((r) => r[5]?.randomShop === true);
    if (!pool.length) throw Error("今天没有封好的配方");
    const r = pool[Math.floor(Math.random() * pool.length)];
    s.gold -= payM;
    w.errands = w.errands && typeof w.errands === "object" ? w.errands : {};
    if (!Array.isArray(w.errands.scrolls)) w.errands.scrolls = [];
    const sealed = { uid: randomUUID(), recipeId: r[0], at: now, label: "神秘的配方" };
    w.errands.scrolls.push(sealed);
    events.push({
      id: randomUUID(),
      type: "mystery_bought",
      at: now,
      data: { itemId: item.id, price: payM, uid: sealed.uid },
    });
    return { itemId: item.id, label: item.label, price: payM, kind: "scroll", uid: sealed.uid };
  }
  if (s.shopBought[item.id] === day) throw Error("今天这张已经买过了");
  if (s.known.includes(item.recipeId)) throw Error("这张配方已经学会了");
  // 2026-11-24 用户 m00360：成就专属配方不进配方小铺，这条是兜底（扣钱之前）。
  if (RECIPE_SOURCE[item.recipeId]?.source === "achievement")
    throw Error("这张是成就给的，店里买不到");
  // 阶位闸和买成品一样：必须在扣钱之前
  const needTier = recipeTier(item.recipeId);
  const myTier = tierOfLevel(levelsOf(w).alchemy.level);
  if (needTier > myTier) {
    throw Error(
      "这张要" + TIER_LABEL[needTier] + "（炼金等级 " + tierMinLevel(needTier) + " 级），现在还买不了",
    );
  }
  const pay = Math.max(1, Math.round(item.price * (1 - (Number(effects(w).buyRate) || 0))));
  if (s.gold < pay) throw Error("金币不够，要 " + pay + " 枚");
  s.gold -= pay;
  s.shopBought[item.id] = day;
  s.known.push(item.recipeId);
  s.learnedAt[item.recipeId] = now;
  events.push({
    id: randomUUID(),
    type: "recipe_bought",
    at: now,
    data: { itemId: item.id, recipeId: item.recipeId, price: pay, listPrice: item.price, label: item.label },
  });
  return { itemId: item.id, label: item.label, price: pay, kind: "recipe" };
}

// ── 铁匠铺（用户 m05892）────────────────────────────────
// 「熔炉工房进去怎么变成炼金工房了，这个是铁匠铺，你可以买金属类的配方
//   或者是金属素材，铁质工具，金属武器等（非魔法武器）」
// ⇒ 货单来自 alchemy.mjs 的 smithFor（金属料 / 金属配方 / 铁工具 / 非魔法武器），
//   买入复用 buyFromList —— 阶位闸、限购、按 kind 发放全一样。
// 限购和公会共用 shopBought：id 前缀是 smith:，不会和 shop:/recipe: 撞。
export function smith(w, now) {
  const s = ensure(w);
  const day = dayOf(now);
  const lv = levelsOf(w);
  return smithFor(day, {
    known: s.known,
    city: w.base || "salin",
    alchemyTier: tierOfLevel(lv.alchemy.level),
    rule: shopRule(w.base || "salin", "smith"),
    source: RECIPE_SOURCE,
  }).map((it) => ({ ...it, bought: s.shopBought[it.id] === day }));
}

export function smithBuy(w, args, now, events) {
  return buyFromList(w, smith(w, now), args, now, events);
}

// ── 集市（用户 m20910）──────────────────────────────────
// 「集市也可以买卖东西…只有店铺的菜单，东西随机（素材居多），不要和工会重复」
// 货单来自 alchemy.stallFor（和小卖部互斥）；猜价 / 砍价也在这边。
// 每天每一摊限买一次（stallBought 记日期），换城会刷新成另一批。
export function stall(w, now) {
  const s = ensure(w);
  const day = dayOf(now);
  if (!s.stallBought || typeof s.stallBought !== "object") s.stallBought = {};
  const lv = levelsOf(w);
  const list = stallFor(day, {
    known: s.known,
    skills: s.skills,
    city: w.base || "salin",
    alchemyTier: tierOfLevel(lv.alchemy.level),
    battleTier: tierOfLevel(lv.battle.level),
    rule: shopRule(w.base || "salin", "market"),
    // 用户 m00188 任务包 4：任务专属装饰不摆到集上。
    source: RECIPE_SOURCE,
  });
  return list.map((it) => ({ ...it, bought: s.stallBought[it.id] === day }));
}

export function stallBuy(w, args, now, events) {
  const s = ensure(w);
  const day = dayOf(now);
  if (!s.stallBought || typeof s.stallBought !== "object") s.stallBought = {};
  const item = stall(w, now).find((it) => it.id === args.itemId);
  if (!item) throw Error("这个摊子上没有这件");
  if (s.stallBought[item.id] === day) throw Error("这件今天已经从集上买过了");
  const pay = Math.max(1, Math.round(item.price * (1 - (Number(effects(w).buyRate) || 0))));
  if (s.gold < pay) throw Error(`金币不够，要 ${pay} 枚`);
  s.gold -= pay;
  s.stallBought[item.id] = day;

  if (item.kind === "material") {
    const room = STACK_MAX - (s.materials[item.materialId] || 0);
    if (room < (item.count || 1))
      throw Error(`这个素材箱里已经存了 ${STACK_MAX} 份，装不下了`);
  s.materials[item.materialId] = (s.materials[item.materialId] || 0) + item.count;
  if (!s.found[item.materialId]) s.found[item.materialId] = now;
  // 2026-12-28 v2：集市买的素材也计入「累计到手」。
  if (!s.gained || typeof s.gained !== "object") s.gained = {};
  s.gained[item.materialId] = (Number(s.gained[item.materialId]) || 0) + (Number(item.count) || 1);
  } else if (item.kind === "craft") {
    // 现成的药水/杂货：直接造一件「优良」品质成品，进储物箱。
    const r = recipe(item.recipeId);
    const score = 70;
    const quality = qualityOf(score);
    s.goods.push({
      uid: randomUUID(),
      recipeId: item.recipeId,
      label: r[1],
      baseLabel: r[1],
      category: r[2],
      score,
      quality: quality.key,
      qualityLabel: quality.label,
      value: priceOf(r[4], score),
      price: null,
      craftedAt: now,
      fromStall: true,
    });
  } else {
    throw Error("这件买不了");
  }

  events.push({
    id: randomUUID(),
    type: "stall_bought",
    at: now,
    data: { itemId: item.id, kind: item.kind, price: pay, listPrice: item.price, label: item.label },
  });
  return { itemId: item.id, label: item.label, price: pay, kind: item.kind };
}

// 集市卖东西：和小卖部柜台同一个价（按当天行情），只是回执文案不同。
// 用户 m20910「集市也可以买卖东西」—— 卖的那一侧不该再开一套算法。
export function stallSell(w, args, now, events, actor) {
  const row = sellDirect(w, args, now, events, actor);
  return { ...row, via: "stall" };
}

// ── 给前端的快照 ─────────────────────────────────────
const MAT_BY_ID = new Map(MATERIALS.map((m) => [m[0], m]));

// ── 学园学分兑换（2026-12-26 用户 m02307）─────────────────────────────
// 规则：
//   · 只有玛拉利亚一带（国别 manalia）的每日委托多给学分：第 1 单 3 分、第 2 单 2 分、第 3 单 1 分；
//     其他国度的城没有这一个额外档（普通委托照旧只给金币）。
//   · 学分到学园城的校长办公室兑换，列 8 件「学园制式」3.5 阶装备（Lv40–59 可直接穿戴），
//     每件标价 6~14 分，首兑后价钱不变、可重复兑（学分是消耗品：每次兑都扣分）。
//   · 兑换的成品直接进库里（优良品质），不是发图纸 —— 校长室是发装备的地方，不是发配方。
export const CREDIT_CITIES = ["pinewind", "manaliaacad", "stonestep", "bluebay", "saltlake", "greenstone"];
export const CREDIT_DAILY_BY_INDEX = [3, 2, 1];
export function schoolCreditFor(city, index) {
  if (!CREDIT_CITIES.includes(String(city || ""))) return 0;
  const i = Number(index);
  return CREDIT_DAILY_BY_INDEX[i] || 0;
}
// 学分商店的货单：id=配方 id、price=学分、tier=显示阶位 3。
// 2026-12-28 v2（用户 m08156 C「装备什么的可以限定一次，药品配方可以每天或者每周限量」）：
//   · 8 件学园制式装备 → 每件**终身限兑 1 次**（limit:"once"，不管过多少天）；
//   · 另加 3 张学园药水配方 → **每周限兑 1 张**（limit:"week"，按 ISO 周刷新）；
//   · 药水配方兑的是「学会这张配方」（直接进 known），不是成品。
export const CREDIT_SHOP = [
  { id: "gear_credit_pendant", price: 14, limit: "once" },
  { id: "gear_credit_robe", price: 12, limit: "once" },
  { id: "gear_credit_blade", price: 12, limit: "once" },
  { id: "gear_credit_shield", price: 11, limit: "once" },
  { id: "gear_credit_hat", price: 10, limit: "once" },
  { id: "gear_credit_boots", price: 10, limit: "once" },
  { id: "gear_credit_gloves", price: 10, limit: "once" },
  { id: "gear_credit_belt", price: 8, limit: "once" },
  { id: "potion_acad_focus", price: 5, kind: "recipe", limit: "week" },
  { id: "potion_acad_night", price: 6, kind: "recipe", limit: "week" },
  { id: "potion_acad_tea", price: 4, kind: "recipe", limit: "week" },
];
// 限购的公共记账（学分 / 工票两家共用）：
//   periodMap = { id: { key, n } }：key 是「今天」或「本周」的键，跨期自然作废重来。
//   limit = "once"（终身）/ "week"（每周）/ "day"（每天）/ 空（不限）。
const LIMIT_TEXT = { once: "限兑 1 次", week: "每周限兑 1 次", day: "每天限兑 1 次" };
function limitKeyFor(limit, now) {
  return limit === "week" ? weekKeyOf(now) : limit === "day" ? dayOf(now) : "";
}
function howManyLeft(boughtMap, periodMap, item, now) {
  if (!item.limit) return { limit: 0, used: 0, left: Infinity, periodKey: "" };
  const key = limitKeyFor(item.limit, now);
  let used;
  if (item.limit === "once") used = Number(boughtMap?.[item.id]) || 0;
  else {
    const row = periodMap?.[item.id];
    used = row && row.key === key ? Number(row.n) || 0 : 0;
  }
  const limit = 1;
  return { limit, used, left: Math.max(0, limit - used), periodKey: key };
}
function noteUse(boughtMap, periodMap, item, now) {
  if (!item.limit) return;
  if (item.limit === "once") {
    boughtMap[item.id] = (Number(boughtMap[item.id]) || 0) + 1;
    return;
  }
  const key = limitKeyFor(item.limit, now);
  const row = periodMap[item.id];
  periodMap[item.id] = { key, n: row && row.key === key ? (Number(row.n) || 0) + 1 : 1 };
}
export function creditShop(w, now = Date.now()) {
  const s = ensure(w);
  return CREDIT_SHOP.map((it) => {
    const r = recipe(it.id) || ["", it.id];
    const e = r[5] || {};
    const kind = it.kind === "recipe" ? "recipe" : "gear";
    const lim = howManyLeft(s.creditBought, s.creditPeriod, it, now);
    const known = s.known.includes(it.id);
    const soldOut = lim.left <= 0 || (kind === "recipe" && known);
    return {
      id: it.id,
      label: r[1],
      price: it.price,
      kind,
      icon: `/assets/good-${it.id}.webp`,
      desc: recipeDesc(it.id),
      stats: kind === "gear" ? scaleEffectForQuality(e, 70) : null,
      effectText: describeEffect(e, 70),
      owned: s.goods.filter((g) => g.recipeId === it.id).length,
      bought: Number(s.creditBought?.[it.id]) || 0,
      limit: it.limit || "",
      limitText: LIMIT_TEXT[it.limit] || "",
      used: lim.used,
      known,
      soldOut,
      canBuy: !soldOut && s.credits >= it.price,
      affordable: s.credits >= it.price,
    };
  });
}
export function redeemCredit(w, args, now, events) {
  const s = ensure(w);
  if ((w.base || "salin") !== "manaliaacad") throw Error("学分只能在玛拉利亚学园城的校长办公室兑换");
  const id = String(args?.id || "");
  const item = CREDIT_SHOP.find((x) => x.id === id);
  if (!item) throw Error("校长室的兑换单上没有这一件");
  // 2026-12-28 v2：限购先于扣分检查（已兑完 / 本周已兑就直接拒，别扣分）。
  const lim = howManyLeft(s.creditBought, s.creditPeriod, item, now);
  if (lim.left <= 0) {
    const when = item.limit === "once" ? "每件限兑一次，这件已经兑过了" : item.limit === "week" ? "这张配方每周限兑一张，本周已经兑过了" : "已经兑过了";
    throw Error(when);
  }
  if (item.kind === "recipe" && s.known.includes(id)) throw Error("这张配方已经学会了，不用再兑");
  if (s.credits < item.price) throw Error(`学分不够：要 ${item.price} 分，现在 ${s.credits} 分`);
  const r = recipe(id);
  if (!r) throw Error("没有这件装备的配方");
  s.credits -= item.price;
  s.creditBought = s.creditBought || {};
  if (!s.creditPeriod || typeof s.creditPeriod !== "object") s.creditPeriod = {};
  noteUse(s.creditBought, s.creditPeriod, item, now);
  if (item.kind === "recipe") {
    // 药品配方：学会即进 known（不是发成品）。
    s.known.push(id);
    s.learnedAt[id] = now;
    events.push({ id: randomUUID(), type: "credit_redeem", at: now, data: { id, price: item.price, kind: "recipe" } });
    return { ok: true, id, label: r[1], kind: "recipe", price: item.price, credits: s.credits };
  }
  const score = 70; // 兑换品统一「优良」品质，跟小卖部/委托搭赠同档
  const q = qualityOf(score);
  const g = makeGood(w, id, { label: r[1], score, quality: q.key, qualityLabel: q.label, value: priceOf(r[4], score), tint: null }, now, { fromCredit: true });
  events.push({ id: randomUUID(), type: "credit_redeem", at: now, data: { id, price: item.price, uid: g.uid } });
  return { ok: true, id, label: r[1], uid: g.uid, price: item.price, credits: s.credits };
}

// ── 船坞工票兑换（2026-12-28 浮空群岛主线「云海造船」，用户拍板 1A/2A/3A/4A/5A/6A/7B/8A）────
// 规则（与学园学分同一套形状）：
//   · 浮空群岛 7 城的每日委托每单多给船坞工票：第一单 3 张、第二单 2 张、第三单 1 张；
//     其他国度的城没有（普通委托照旧只给金币）。
//   · 云海造船（quests.mjs 的 airship 线）每一段另给 2~8 张，整条线共 37 张。
//   · 工票到云港「空港船坞」兑换：**7B 只卖材料/补给，不新做装备**。
//     四样料正好是浮空 7 城采不到、而八件飞艇部件要用的：火晶、鳞纹硬皮、巨牙、天蚕丝。
//   · 每包不限兑次数（跟学分兑换一样，price 固定、bought 只记已兑次数）。
export const DOCK_CITIES = ["goldwheat", "skyport", "anvil", "lampwick", "cloudtop", "gullport", "duneport"];
export const DOCK_DAILY_BY_INDEX = [3, 2, 1];
export function dockTicketFor(city, index) {
  if (!DOCK_CITIES.includes(String(city || ""))) return 0;
  const i = Number(index);
  return DOCK_DAILY_BY_INDEX[i] || 0;
}
// 船坞兑换单：id=货品 id、price=船坞工票、give=给什么料（数量）。
export const DOCK_SHOP = [
  {
    id: "dock_pack_fire",
    label: "船坞料包 · 火晶",
    icon: "mat-fire3",
    price: 4,
    give: { fire3: 2 },
    desc: "两枚火晶。动力炉的炉心就靠它烧起来，浮空群岛里却采不到。",
  },
  {
    id: "dock_pack_hide",
    label: "船坞料包 · 鳞纹硬皮",
    icon: "mat-hide3",
    price: 5,
    give: { hide3: 4 },
    desc: "四张鳞纹硬皮。气囊的外皮要用，浮空群岛没有这种兽。",
  },
  {
    id: "dock_pack_tusk",
    label: "船坞料包 · 巨牙",
    icon: "mat-tusk3",
    price: 4,
    give: { tusk3: 2 },
    desc: "两枚巨牙。锚索的粗索靠它绞出来，只有地下的老兽才长。",
  },
  {
    id: "dock_pack_silk",
    label: "船坞料包 · 天蚕丝",
    icon: "mat-silk3",
    price: 4,
    give: { silk3: 3 },
    desc: "三束天蚕丝。气囊和云帆的里料都要用，雷针蜂身上才缠得多。",
  },
  // 2026-12-28 v2（用户 m08156 C）：3 张云海药水配方，每张**每天限兑 1 次**（当天刷新）。
  // 料包仍然不限次数（它们是浮空群岛唯一补给线，限了会卡死主线）。
  { id: "dock_recipe_soda", label: "云海药水配方 · 云海汽水", icon: "good-potion_sky_soda", price: 2, kind: "recipe", recipeId: "potion_sky_soda", limit: "day", desc: "学一张云海汽水的配方：回精力 30、饱食 6。每天限兑一张。" },
  { id: "dock_recipe_warm", label: "云海药水配方 · 云顶暖身汤", icon: "good-potion_sky_warm", price: 2, kind: "recipe", recipeId: "potion_sky_warm", limit: "day", desc: "学一张云顶暖身汤的配方：回精力 19、饱食 22。每天限兑一张。" },
  { id: "dock_recipe_clear", label: "云海药水配方 · 高空定神剂", icon: "good-potion_sky_clear", price: 3, kind: "recipe", recipeId: "potion_sky_clear", limit: "day", desc: "学一张高空定神剂的配方：回精力 26、心情 13。每天限兑一张。" },
];
export function dockShop(w, now = Date.now()) {
  const s = ensure(w);
  return DOCK_SHOP.map((it) => {
    const isRecipe = it.kind === "recipe";
    const lim = howManyLeft(s.dockBought, s.dockPeriod, it, now);
    const known = isRecipe ? s.known.includes(it.recipeId) : false;
    const soldOut = lim.left <= 0 || known;
    const r = isRecipe ? recipe(it.recipeId) : null;
    return {
      id: it.id,
      label: it.label,
      price: it.price,
      kind: isRecipe ? "recipe" : "material",
      recipeId: it.recipeId || "",
      icon: `/assets/${it.icon}.webp`,
      desc: it.desc,
      give: it.give || null,
      contents: Object.entries(it.give || {}).map(([mid, count]) => ({
        id: mid,
        label: material(mid)?.[1] || mid,
        count,
        icon: `/assets/mat-${mid}.webp`,
      })),
      effectText: r ? describeEffect(r[5], 70) : "",
      limit: it.limit || "",
      limitText: LIMIT_TEXT[it.limit] || "",
      used: lim.used,
      known,
      soldOut,
      bought: Number(s.dockBought?.[it.id]) || 0,
      canBuy: !soldOut && (Number(s.dockTickets) || 0) >= it.price,
      affordable: (Number(s.dockTickets) || 0) >= it.price,
    };
  });
}
export function redeemDock(w, args, now, events) {
  const s = ensure(w);
  if ((w.base || "salin") !== "skyport") throw Error("船坞工票只能在卡拉米尔云港的空港船坞兑换");
  const id = String(args?.id || "");
  const item = DOCK_SHOP.find((x) => x.id === id);
  if (!item) throw Error("空港船坞的兑换单上没有这一项");
  // 2026-12-28 v2：药水配方的每日限兑（先于扣票）。
  const lim = howManyLeft(s.dockBought, s.dockPeriod, item, now);
  if (lim.left <= 0) throw Error(item.limit === "day" ? "这张配方每天限兑一张，今天已经兑过了" : "这件已经兑过了");
  if (item.kind === "recipe" && s.known.includes(item.recipeId)) throw Error("这张配方已经学会了，不用再兑");
  if ((Number(s.dockTickets) || 0) < item.price)
    throw Error(`船坞工票不够：要 ${item.price} 张，现在 ${Number(s.dockTickets) || 0} 张`);
  if (item.kind === "recipe") {
    s.dockTickets = (Number(s.dockTickets) || 0) - item.price;
    s.dockBought = s.dockBought || {};
    if (!s.dockPeriod || typeof s.dockPeriod !== "object") s.dockPeriod = {};
    noteUse(s.dockBought, s.dockPeriod, item, now);
    s.known.push(item.recipeId);
    s.learnedAt[item.recipeId] = now;
    events.push({ id: randomUUID(), type: "dock_redeem", at: now, data: { id, price: item.price, kind: "recipe", recipeId: item.recipeId } });
    return { ok: true, id, label: item.label, kind: "recipe", recipeId: item.recipeId, price: item.price, dockTickets: s.dockTickets };
  }
  // 先把每一格素材的容量都查一遍，装不下就整单拒掉，别扣了票才失败。
  for (const [mid, count] of Object.entries(item.give)) {
    const room = STACK_MAX - (Number(s.materials[mid]) || 0);
    if (room < count) throw Error(`素材箱里的${material(mid)?.[1] || mid}最多存 ${STACK_MAX} 份，装不下了`);
  }
  s.dockTickets = (Number(s.dockTickets) || 0) - item.price;
  s.dockBought = s.dockBought || {};
  if (!s.dockPeriod || typeof s.dockPeriod !== "object") s.dockPeriod = {};
  noteUse(s.dockBought, s.dockPeriod, item, now);
  for (const [mid, count] of Object.entries(item.give)) {
    s.materials[mid] = (Number(s.materials[mid]) || 0) + count;
    if (!s.found) s.found = {};
    if (!s.found[mid]) s.found[mid] = now;
    // 2026-12-28 v2：料包到手的也算「累计到手」（任务链备料门槛认 gained）。
    if (!s.gained || typeof s.gained !== "object") s.gained = {};
    s.gained[mid] = (Number(s.gained[mid]) || 0) + count;
  }
  events.push({
    id: randomUUID(),
    type: "dock_redeem",
    at: now,
    data: { id, price: item.price, give: item.give },
  });
  return { ok: true, id, label: item.label, price: item.price, dockTickets: s.dockTickets };
}

export function publicWorkshop(w, now) {
  const s = ensure(w);
  const eff = effects(w);
  const handKind = weaponKindOf(eff.hand);
  // 2026-11-19：配方槽位的「去哪儿弄」要按当前据点那一带采集点排序，先归一化一次。
  const city = w.base || "salin";
  const equipped = new Set(Object.values(s.equipment).filter(Boolean));
  const day = dayOf(now);
  const weekKey = weekKeyOf(now);
  const commissions = commissionList(w, now);
  const c = commissions.find((x) => !x.claimed) || commissions[0] || null;
  const tR = c ? recipe(c.recipeId) : null;
  const weekly = weeklyCommissionFor(
    weekKey,
    s.known,
    myTier(w),
    w.base || "salin",
    s.skills,
    tierOfLevel(levelsOf(w).battle.level),
  );
  const market = marketFor(day);
  const perRecipe = new Map();
  for (const g of s.goods)
    perRecipe.set(g.recipeId, (perRecipe.get(g.recipeId) || 0) + 1);
  // 2026-11-27：技能树那一份**只算一次**（一次 treeSnapshot 就把 250 条技能的
  // 已学/可学/卡在哪都算好了）。千万别在下面 skills 的 map 里逐条调 canLearnSkill ——
  // 每条都会重读一遍布局文件，250 条直接把快照拖到秒级，适配器的请求会超时重置
  // （tests/mood.test.mjs 就是这么报出 ECONNRESET 的）。
  const treeSnap = treeSnapshot(w);
  const treeSkillById = new Map(
    (Array.isArray(treeSnap?.skills) ? treeSnap.skills : []).map((x) => [x.id, x]),
  );

  return {
    gold: s.gold,
    // 今天轮到哪份零活（用户 m14499 第 2 条 A）：面板要能显示「去哪、给多少」。
    jobToday: jobFor(day, "", w.base || "salin"),
    capacity: { used: storageUsed(w), max: storageMax(w) },
    materials: MATERIALS.map(([id, label, tier, value, tags]) => ({
      id,
      label,
      tier,
      value,
      tags,
      count: s.materials[id] || 0,
      icon: `/assets/mat-${id}.webp`,
      desc: materialDesc(id),
      // 箱子里的素材点开也要能看「怎么弄到的」（用户 m00668）。
      acquire: acquirePlan(id, city).lines,
    })).filter((m) => m.count > 0),
    goods: s.goods.map((g) => {
      const r = recipe(g.recipeId);
      return {
        uid: g.uid,
        recipeId: g.recipeId,
        label: g.label,
        category: g.category,
        // 用户 m02553 第 1 条：界面分类（工具从装备里拆出来），`category` 留给行情用。
        cat: catOf(g.recipeId, g.category),
        // 用户 m01163：卡片边框按阶位 C/B/A/M/S/EX 上色，成品也要带阶位。
        // 不明产物（炸锅）没有阶位，给 0 让前端跳过描边。
        tier: g.quality === "fail" ? 0 : recipeTier(g.recipeId),
        score: g.score,
        quality: g.quality,
        qualityLabel: g.qualityLabel,
        value: g.value,
        price: g.price,
        icon: g.quality === "fail" ? FAIL_ICON : `/assets/good-${g.recipeId}.webp`,
        equipped: equipped.has(g.uid),
        // 2026-12-03：任务/成就专属件标出来，前端在卡片和详情里提示「不能出售」。
        noSell: g.quality === "fail" ? "" : noSellReason(g.recipeId),
        equippedSlot:
          Object.keys(s.equipment).find((k) => s.equipment[k] === g.uid) || null,
        desc:
          g.quality === "fail"
            ? "炸锅之后刮下来的东西，颜色说不清。能卖，但没人知道它有什么用。"
            : recipeDesc(g.recipeId),
        effectText:
          g.quality === "fail"
            ? "没什么用"
            : describeEffect(r?.[5], g.score),
        // 2026-11-17 用户 m03116 第 5 条：「更换装备的时候，要显示当前装备属性
        // 和更换装备的属性，要可以对比」⇒ 把这件装备自己的那份量化加成给出来，
        // 前端拿它和「当前穿着的那件」同一个口径相减（百分比 / 绝对值各一组）。
        stats: g.quality === "fail" ? null : scaleEffectForQuality(r?.[5] || {}, g.score),
      };
    }),
    shelf: s.goods
      .filter((g) => g.price != null)
      .map((g) => {
        const paid = marketPrice(g.price, g.category, market);
        return {
          uid: g.uid,
          label: g.label,
          price: g.price,
          paid,
          rate: g.price ? Math.round((paid / g.price - 1) * 100) : 0,
          // 用户 m01163：货架上的成品也按阶位上色（不明产物给 0 = 不上色）。
          tier: g.quality === "fail" ? 0 : recipeTier(g.recipeId),
          quality: g.quality,
          qualityLabel: g.qualityLabel,
          category: g.category,
          icon:
            g.quality === "fail"
              ? FAIL_ICON
              : `/assets/good-${g.recipeId}.webp`,
          desc:
            g.quality === "fail"
              ? "炸锅之后刮下来的东西，颜色说不清。"
              : recipeDesc(g.recipeId),
        };
      }),
    // 图鉴：全部素材列出，没捡到过的显示成灰格子 —— 让她知道还差什么。
    // 用户 m05744 第 4 条：「素材要显示采集地点，累计获取数量」。
    //   count  = 现在箱子里还有多少（会被炼金扣掉）
    //   gained = 累计到手过多少（只增不减，做成就用）
    //   sources= 去哪儿采（sources.mjs 按掉落实算，不是手抄的）
    codex: MATERIALS.map(([id, label, tier, value, tags]) => {
      // 2026-11-19（鱼鱼抱怨「去哪儿采」一行几十个地名）：图鉴也一起给「前三处 + 等 N 处」。
      // 用户 m03628 那条截图里她念不完地名，就是因为这里全量 join 了 26~61 项。
      const all = sourcesOf(id, city);
      const plan = sourcePlan(all, 3);
      // 同理分本带/外地：苔石镇这一带没有的点，说了也走不过去。
      const reach = matReach(id, city);
      return {
        id,
        label,
        tier,
        value,
        tags,
        icon: `/assets/mat-${id}.webp`,
        found: !!s.found[id],
        count: s.materials[id] || 0,
        gained: (s.gained && s.gained[id]) || 0,
        sources: all,
        sourcesTop: plan.top,
        sourcesMore: plan.more,
        where: plan.top.length
          ? `${plan.top.join("、")}${plan.more ? ` 等 ${plan.top.length + plan.more} 处` : ""}`
          : "",
        nearSources: reach.near,
        farCount: reach.far.length,
        reachable: reach.near.length > 0,
        // 用户 m00668「记得素材说明加上获取方式」：采集只有一条路，
        // 打怪/后院/鱼池/商店都得算进去（sources.mjs 的五路汇总）。
        acquire: acquirePlan(id, city).lines,
        firstAt: s.found[id] || 0,
        desc: materialDesc(id),
      };
    }),
    codexFound: MATERIALS.filter(([id]) => s.found[id]).length,
    codexTotal: MATERIALS.length,
    // 成品图鉴（用户 m05744 第 4 条「素材和成品图鉴……成品要显示炼成数量」）：
    // 一条配方就是一件成品，没见过（没炼成过）的也列出来，灰着。
    // 2026-11-19 用户 m02553 第 3 条之后，四叶草 77 个赋色版退出了配方表（配方架只留 11 张
    // 素坯），但**图鉴里一件都不能少** —— 它们照样炼得出来，crafted 也是按赋色版 id 记的。
    goodCodex: [...RECIPES, ...CLOVER_VARIANT_ROWS].map(([id, label, category, slots, base, effect]) => {
      const made = (s.crafted && s.crafted[id]) || 0;
      const rt = recipeTier(id);
      const cat = catOf(id, category);
      return {
        id,
        label,
        category,
        cat,
        categoryLabel: GOOD_CATEGORY_LABEL[cat] || cat,
        tier: rt,
        tierLabel: TIER_LABEL[rt],
        icon: `/assets/good-${id}.webp`,
        found: made > 0,
        made,
        inStock: perRecipe.get(id) || 0,
        known: s.known.includes(id),
        desc: recipeDesc(id),
        effectText: describeEffect(effect),
        // 2026-11-22 用户 m05249：「DLC那个是非技能学的配方只是列出来，不需要在技能栏
        // 显示，你把比如小玩具这种配方全部放DLC 魔女武装和四叶草系列也是」。
        // ⇒ 小玩具（curio）、魔女武装（witch4/5/6）、四叶草（clover）这三批不从技能树学，
        // 但成品图鉴里一件都不能少，前端靠这个标记给它们打「DIY」角标。
        // 2026-11-23 用户 m09080：口径扩成「凡是技能树里看不见的都算」——
        // 光按品类挑，那些被 hidden 掉的普通配方（木杖/铜短剑/龙皮系列…）就谁也看不见了。
        dlc: isDiyRecipe(id, category),
      };
    }),
    goodCodexTotal: RECIPES.length + CLOVER_VARIANT_ROWS.length,
    goodCodexFound: [...RECIPES, ...CLOVER_VARIANT_ROWS].filter(([id]) => ((s.crafted && s.crafted[id]) || 0) > 0).length,
    shelfLimit: SHELF_LIMIT,
    equipment: { ...s.equipment },
    // 主副手握法（用户 m07430）：前端要靠它把「双手/单手/盾」标出来、
    // 并且在选装备时提前说明「这件是双手的，副手会空出来」。
    grips: (() => {
      const byUid = goodsById(w);
      const g = (uid) => (uid ? weaponGripOf(byUid.get(uid)?.recipeId) : null);
      return { hand: g(s.equipment.hand), offhand: g(s.equipment.offhand) };
    })(),
    dualWield: (applyTalents(s.talents || {}).dualWield || 0) > 0,
    slots: SLOT_DEFS.map((d) => ({ id: d.id, kind: d.kind, label: d.label })),
    effects: {
      rare: Math.round(eff.rare * 100),
      duration: Math.round((eff.duration - 1) * 100),
      energy: Math.round((1 - eff.energy) * 100),
      // 2026-11-09 m12050：扩容改成「每趟多带一件的概率」，用百分比给前端
      extra: Math.round(eff.extra * 100),
      bonus: eff.bonus,
      // 战斗四属性 + 速度（面板上直接显示，不让人猜）。
      // 2026-11-18：这里给的是**总值**（白板 + 装备 + 等级 + 天赋），跟 combat.fight()
      // 真正用的那一份同一套口径 —— 面板上的数字不在别处再另外解释一遍。
      atk: BASE_STATS.atk + eff.atk,
      mag: BASE_STATS.mag + eff.mag,
      def: BASE_STATS.def + eff.def,
      mdef: BASE_STATS.mdef + eff.mdef,
      spd: BASE_STATS.spd + eff.spd,
      hp: HP_BASE + (eff.hp || 0),
      // 魔力 / 体力上限：等级那一份也要算进总值（每 3 级各 +3，见上面的 effects()），
      // 以前只给了 gear 那一份，前端读 eff.mp 拿到 undefined 就写成 0 ——
      // 于是「装备页写着魔力 0、状态条却写着 46」自相矛盾（2026-11-18 截图发现）。
      mp: MP_BASE + (eff.mp || 0),
      sp: SP_BASE + (eff.sp || 0),
      // 2026-12-07：每回合资源回复的**总**值（常驻 6% / 9% + 装备/天赋/技能带的那一截）。
      // 以前只往下给了 gear 那一份，而常驻的 9% / 6% 是 effects() 里直接加的、不在 gear 里，
      // 于是面板上「每回合回魔 / 每回合回体力」两行永远不出现（用户看不到自己会回蓝会回体）。
      // 前端拿这里的总百分比，装备那一截放括号里。
      mpRegen: eff.mpRegen || 0,
      spRegen: eff.spRegen || 0,
      night: eff.night,
      // 等级带来的那部分（用户 m03383）：面板要能把「等级加成」和「装备加成」分开说清。
      growth: eff.growth || null,
      // 2026-11-17 用户 m03116 第 4 条：「把所有属性全部显示，前面是总属性，
      // 装备加成的后面用括号 HP 30 (+10)」⇒ 再给一份「纯装备+技能」的数，
      // 前端拿它减总值得出括号里的那一截（等级、天赋不算在括号里）。
      gear: {
        rare: Math.round((eff.gear?.rare || 0) * 100),
        duration: Math.round(((eff.gear?.duration ?? 1) - 1) * 100),
        energy: Math.round((1 - (eff.gear?.energy ?? 1)) * 100),
        extra: Math.round((eff.gear?.extra || 0) * 100),
        bonus: eff.gear?.bonus || 0,
        atk: eff.gear?.atk || 0,
        mag: eff.gear?.mag || 0,
        def: eff.gear?.def || 0,
        mdef: eff.gear?.mdef || 0,
        spd: eff.gear?.spd || 0,
        hp: eff.gear?.hp || 0,
        mp: eff.gear?.mp || 0,
        sp: eff.gear?.sp || 0,
        // 用户 m00188 任务包 3（加成口径）：effectsOf 里还有一批字段一直没输出给面板，
        // 于是「装备明明写了 +12% 减伤 / 破防 20% / 属性强化」，面板上一个字都看不到。
        // 这里按原值和平铺口径给全，前端才能列成一张完整的加成表。
        // night 是布尔（提灯），单独给；attrBoost 是「属性汉字 → +X」的字典，原样带出去。
        night: !!eff.gear?.night,
        mpRegen: eff.gear?.mpRegen || 0,
        // 2026-11-24：攻击技自带的呼吸回复会同时给 mpRegen 和 spRegen，
        // 但这里只输出过 mpRegen，导致面板上「每回合回体力」永远不会出现。
        spRegen: eff.gear?.spRegen || 0,
        mpCostRate: eff.gear?.mpCostRate ?? 1,
        spCostRate: eff.gear?.spCostRate ?? 1,
        guard: eff.gear?.guard || 0,
        weaken: eff.gear?.weaken || 0,
        first: eff.gear?.first || 0,
        pierce: eff.gear?.pierce || 0,
        flee: eff.gear?.flee || 0,
        heal: eff.gear?.heal || 0,
        mood: eff.gear?.mood || 0,
        attrBoost: { ...(eff.gear?.attrBoost || {}) },
      },
    },
    // 技能栏：2026-11-13 用户 m00440「技能直接在技能那个仓库显示，直接显示已学会未学会」
    // ⇒ 改成列全部 36 个技能，每个带 owned 标记（已学会 / 未学会），
    //   前端就能一屏看全、不用再去配方架翻。source 区分「永久学会」和「靠装备临时有」。
    skills: Object.keys(SKILLS).map((id) => {
      const sk = skill(id);
      const fromGear = s.goods.some(
        (g) =>
          Object.values(s.equipment).includes(g.uid) &&
          (recipe(g.recipeId)?.[5]?.skill === id),
      );
      const learned = s.skills.includes(id);
      // 2026-11-24 用户 m00571：甩尾这类「套装技能」不是点出来的、也不挂在某一件
      // 装备的 skill 字段上（它是八件齐了才有），所以 fromGear 查不到它。
      // 这里单独算一次，标成 source:"set" —— 前端技能栏按 owned||gear||set 过滤，
      // 不这么写她会「穿齐了八件，技能栏里却找不到甩尾」，看着像坏了。
      const setSkill = isSetSkill(id) && whaleSetComplete(w);
      // 2026-11-16 用户 m13207「技能要和装备绑定」：卡片上要能看出
      // 「这条现在放不放得出来、卡在哪件装备上」，否则她学了火球却没拿杖，
      // 战斗里一放就哑，玩家只会以为技能坏了。
      const requires = sk?.requires || (sk?.element === "magic" ? "staff" : sk?.element === "physical" ? "melee" : null);
      // 2026-11-27 鱼鱼反馈 fb:mwsyppv1：「火球标着靠装备，可它应该是学的」。
      // 查下来那条「靠装备」是她当时装备着法杖时的 fromGear，本身没错；
      // 但卡片只写「需要法杖」，没告诉她**这东西也能花点学**，于是读起来像
      // 「只能靠装备」。这里把技能树那条路一并吐出来。
      const treeNode = treeSkillById.get(id) || null;
      const treeLearn = treeNode
        ? { ok: treeNode.canLearn === true, why: treeNode.why || "" }
        : null;
      return {
        id,
        label: sk?.label || id,
        kind: sk?.kind || "life",
        cat: sk?.cat || "life",
        catLabel: SKILL_CATS[sk?.cat] || "生活",
        // 用户 m02001「不要全部分类 / 按照之前设置的 战斗/元素/生命/星空/炼金 分类」：
        // 「全部技能」和装备页技能栏也按这五类分组，跟技能树同一套口径。
        group: treeGroupOf(id),
        groupLabel: GROUP_LABEL[treeGroupOf(id)] || "战斗",
        // 卡片副标题要一眼看出「这个技能干什么」，不能只写 kind
        // （铁壁是战斗系、kind 是 life，写成「生活」会自相矛盾）。
        effectText: describeSkill(id),
        // 2026-11-25 用户 m15202：消耗单独一行，从「效果」里剔出去。
        costText: describeCost(id),
        desc: sk?.desc || "",
        // 图标按属性出（el-<key>.webp），不再用「她放技能的动作」立绘
        icon: skillIcon(id),
        tier: skillTier(id),
        tierLabel: TIER_LABEL[skillTier(id)],
        owned: learned || setSkill,
        source: learned ? "learned" : setSkill ? "set" : fromGear ? "gear" : "",
        // 装备要求：""=不占手 / staff=要法杖 / melee=要兵器 / hybrid=要魔导器
        requires: requires || "",
        requiresLabel: WEAPON_LABEL[requires] || "",
        usable: skillAllowed(sk, handKind),
        // 技能树这条路（有节点 = 能花点学；why 说清卡在哪一点）
        treeNode: treeNode
          ? {
              cost: treeNode.cost || 0,
              pool: treeNode.pool || "battle",
              reqText: treeNode.reqText || "",
              canLearn: !!treeLearn?.ok,
              why: treeLearn?.ok ? "" : treeLearn?.why || "",
            }
          : null,
      };
    }),
    // 技能树 / 炼金技法树 / 天赋（2026-11-17）：三页 UI 的数据源。
    // 用户 m05916「你等级/技能/天赋全部都做完了？」—— 数据层早就好了，
    // 缺的是前端能把它们画出来，所以这里把快照一并吐给前端。
    tree: treeSnap,
    talents: talentPanel(w),
    // 2026-11-23 用户 m11081：生效中的临时增益（药水/卷轴挂的那层）与封着的卷轴法术。
    // 前端「战斗属性」下面念一行「现在挂着：力量药剂（还能撑 3 场）」；
    // scrollSpell 让玩家知道「我撕了一张火雨，进战斗会先放它」。
    buffs: eff.buffs || [],
    scrollSpell: w.scrollSpell || null,
    recipes: RECIPES.map(([id, label, category, slots, base, effect]) => {
      // 逐槽位算「还差几件」，并且带上「这玩意儿去哪儿采」——
      // 用户 m11917：箱子里没料的时候要告诉人上哪儿弄（别再只是一句「没有合适的素材」）。
      const left = { ...s.materials };
      const slotInfo = slots.map(([want, n]) => {
        let got = 0;
        for (const [mid, cnt] of Object.entries(left)) {
          if (got >= n) break;
          const m = MAT_BY_ID.get(mid);
          if (!m) continue;
          if (mid !== want && !m[4].includes(want)) continue;
          const use = Math.min(cnt, n - got);
          got += use;
          left[mid] = cnt - use;
        }
        // 2026-11-19：sources 全量清单常常 26~61 个地名，界面/播报直接 join 就是
        // 一整段读不完的地名。这里额外吐三个字段：
        //   sourcesTop = 排过序的前三处（本城这一带的采集点最前，再按阶位由低到高）
        //   sourcesMore= 还差多少处（0 表示这就是全部）
        //   where     = 一句能直接照做的话，播报/提示直接用它
        // sources 本身保留全量（图鉴、自检还要）。
        // 用户 m03628 那条截图里她就是念不完地名（水/草各有 61 处）。
        //
        // 再补一层（用户 m03628 里鱼鱼卡在苔石镇买不到谷）：这个据点这一带
        // **根本采不到**某个标签时，说多少地名都是白说（出门会被 world.depart()
        // 按「这一带不归这里管」拦回来）。所以还分本带/外地：
        //   nearSources = 本城这一带就能弄到的
        //   farCount    = 要换据点才够得着的（只给个数，不铺开）
        //   reachable   = nearSources 有没有东西。
        const all = MAT_BY_ID.has(want)
          ? sourcesOf(want, city)
          : placesForTag(want, city);
        const plan = sourcePlan(all, 3);
        const reach = MAT_BY_ID.has(want) ? matReach(want, city) : tagReach(want, city);
        // 2026-12-12 鱼鱼反馈（废弃城墙没有矿）：标签槽（缺「矿」「草」这类）原来
        // 照 placesForTag 的顺序点前三个地名，跟产量完全无关 —— 于是「缺矿(去附近丘陵)」
        // 那种 10% 的点会被当成主产地推荐，她跑一趟常常颗粒无收。
        // 这里改成按真实产出占比排序，并把比例写出来（"石阶遗迹(约三成)"），
        // 让她知道该往哪儿使劲，而不是「去这些地方碰运气」。
        const isTag = !MAT_BY_ID.has(want);
        // 只推「这一带走得到的」+ 写出真实产出比例；这一带要是只有「零星」（<8%），
        // 直说这一带基本别指望，并指到外地主产点 —— 不然等于让她白跑一趟。
        const localTag = isTag ? tagTopPlaces(want, city, 3) : [];
        const anyTag = isTag ? tagTopPlacesAnywhere(want, 3) : [];
        const best = localTag.length ? localTag[0].share : 0;
        // 「零星」（<5%）的地点不值得跑一趟，只留着当兜底说明，不往推荐里塞；
        // 但要是整张表就只有零星的点，那也别空着 —— 照实说「零星」。
        const cand = best >= 0.08 ? localTag : anyTag;
        const worth = cand.filter((x) => x.share >= 0.05);
        const topTag = worth.length ? worth : cand;
        const pct = (x) => (x >= 0.25 ? "约三成" : x >= 0.15 ? "约两成" : x >= 0.08 ? "约一成" : "零星");
        const tagHead =
          best >= 0.08
            ? "这一带主要出在"
            : best > 0
              ? `这一带最多也就零星（${localTag[0].label}），真要用得去别的城`
              : "这一带没有，得去别的城";
        return {
          want,
          // 2026-11-24：槽位写成具体素材 id 时（魔女武器要「永冻之心」「龙心石」），
          // 界面上直接念 id 就是 `ice4` / `dragon4` —— 玩家看不懂。
          // 有中文名就给中文名，标签（草/水/矿）本来就能直接读，原样返回。
          wantLabel: MAT_BY_ID.get(want)?.[1] || want,
          need: n,
          have: got,
          sources: all,
          sourcesTop: isTag ? topTag.map((x) => x.label) : plan.top,
          sourcesMore: isTag ? Math.max(0, all.length - topTag.length) : plan.more,
          // 标签槽：写成「主要出在 A(约三成)、B(约两成)」；素材槽维持原来的地名串。
          where: isTag
            ? topTag.length
              ? `${tagHead} ${topTag.map((x) => `${x.label}(${pct(x.share)})`).join("、")}`
              : ""
            : plan.top.length
              ? `${plan.top.join("、")}${plan.more ? ` 等 ${plan.top.length + plan.more} 处` : ""}`
              : "",
          nearSources: reach.near,
          farCount: reach.far.length,
          reachable: reach.near.length > 0,
        };
      });
      const myT = tierOfLevel(levelsOf(w).alchemy.level);
      const rt = recipeTier(id);
      const prec = recipePrecursor(id);
      // 2026-12-23 用户 m03367：主料（数量最多的标签槽）必须至少有一件 ≥ 配方阶的料。
      // 这里把「主料是哪一格、需要几阶、箱里够阶的够不够」算好，前端投料层和桥接「现在能炼」都靠它。
      const mainPick = mainTagSlot(id);
      const mainTierOk = !mainPick
        ? true
        : rt <= 1 ||
          Object.entries(s.materials).some(
            ([mid, cnt]) =>
              Number(cnt) > 0 &&
              (MAT_BY_ID.get(mid)?.[4] || []).includes(mainPick.want) &&
              (MAT_BY_ID.get(mid)?.[2] || 1) >= rt,
          );
      return {
        id,
        label,
        category,
        // 2026-12-23 用户 m03367：主料阶位门槛 —— 前端投料层 / 桥接「现在能炼」都靠这两项
        // 提前算「箱里有没有够阶的料」，不要等点了开火才吃「材料阶不够」的错。
        mainWant: mainPick?.want || "",
        mainNeedTier: rt,
        mainPick: mainPick || null,
        mainTierOk,
        // 用户 m02553 第 1 条「装备和工具类型分开」：`category` 保留原值（行情/结算要它），
        // `cat` 是界面分类 —— 采集工具从「装备」里拆出去单列一档「工具」。
        cat: catOf(id, category),
        slots,
        slotInfo,
        base,
        effect,
        known: s.known.includes(id),
        // 2026-12-27 用户拍板（配方学费）：只有商店卖的（shop 配方小铺 / smith 铁匠铺）才要花金币，
        // 科技树（炼金点）/ 任务委托 / 成就 / 天赋 / 学分兑换都不花钱 —— cost 对它们报 0，
        // 界面 / QQ 摘要按「学费 X」读就不会再报一个根本不用付的数。
        cost: (() => {
          const src = RECIPE_SOURCE[id]?.source || "";
          return src === "shop" || src === "smith" ? base * RECIPE_LEARN_FACTOR : 0;
        })(),
        icon: `/assets/good-${id}.webp`,
        // 用户 m05744 第 4 条「配方（明细要显示获取方式）」：
        // 让配方卡直接说清「这张怎么来的」，不要让人翻技能树猜。
        source: RECIPE_SOURCE[id]?.source || "",
        sourceLabel: RECIPE_SOURCE_LABEL[RECIPE_SOURCE[id]?.source] || "还不清楚怎么来的",
        // 握法（用户 m07430）：前端在选装备时提前告诉人「这件是双手的」。
        grip: weaponGripOf(id) || "",
        owned: perRecipe.get(id) || 0,
        desc: recipeDesc(id),
        effectText: describeEffect(effect),
        // 2026-12-09 鱼鱼反馈 fb:mxfb9s1w-c5550a（用户 m110459 转述）：包铁木盔的
        //   「现在能炼·投料」写着 picked:["wood1","wood1","scrap1"]，她照原样传却被
        //   brew() 用「请选择对应的成品部件」拒掉 —— 因为这锅还要先投一块青铜锭。
        //   根因：craftable 只看了素材槽，没看 components（锭/墨水/素坯）。
        //   这里把「部件有没有现成的不在穿戴中的」也算进去，投料清单才对得上。
        craftable:
          // 2026-12-23 用户 m03367：主料阶位门槛也要算进 craftable ——
          // 不够阶的料凑齐了槽位也不算「能炼」，不然「现在能炼」会把她骗去开火。
          mainTierOk &&
          slotInfo.every((x) => x.have >= x.need) &&
          [
            ...recipeComponents(id),
            ...(SCROLL_INK[id] ? [{ recipeId: SCROLL_INK[id], count: 1, role: "ink" }] : []),
          ].every(
            (c) =>
              s.goods.filter(
                (g) =>
                  g.price == null &&
                  !Object.values(s.equipment || {}).includes(g.uid) &&
                  (c.color ? recipe(g.recipeId)?.[5]?.color : g.recipeId === c.recipeId),
              ).length >= (Number(c.count) || 1),
          ),
        // 等级（用户 m02685/m03197）：这一张属于几阶、现在等级够不够
        tier: rt,
        tierLabel: TIER_LABEL[rt],
        lockedTier: rt > myT,
        // 用户 m08379：卡片上要写「需要 Lv.20」，别让前端自己拼等级。
        tierMinLevel: tierMinLevel(rt),
        // 分步合成（任务包 10）：这条要不要先投一件成品（素坯）？
        // 带上箱子里现有的素坯清单，前端直接让人点选，不用自己按 recipeId 过滤。
        precursor: prec || null,
        precursorStock: prec
          ? s.goods
              .filter((g) => g.recipeId === prec.recipeId && g.price == null)
              .map((g) => ({
                uid: g.uid,
                // 2026-11-19：前端素坯卡片的图直接拼 /assets/good-${recipeId}.webp，
                // 这里不带上就会拼成 good-undefined.webp（404、图裂）。
                recipeId: g.recipeId,
                label: g.label,
                score: g.score,
                quality: g.quality,
                qualityLabel: g.qualityLabel,
                equipped: Object.values(s.equipment || {}).includes(g.uid),
              }))
          : [],
        components: [...recipeComponents(id), ...(SCROLL_INK[id] ? [{ recipeId: SCROLL_INK[id], count: 1, role: "ink" }] : [])].map((c) => ({
          ...c,
          label: c.recipeId ? recipe(c.recipeId)?.[1] || c.recipeId : "元素宝石（决定颜色）",
          stock: s.goods.filter((g) => g.price == null && !Object.values(s.equipment).includes(g.uid) && (c.color ? recipe(g.recipeId)?.[5]?.color : g.recipeId === c.recipeId)).map((g) => ({ uid: g.uid, recipeId: g.recipeId, label: g.label, score: g.score, qualityLabel: g.qualityLabel })),
        })),
      };
    }),
    crafts: s.crafts,
    // 今日行情：谁抢手、谁滞销。前端只按 rows 上色，不用自己算。
    market: {
      day,
      hot: market.hot,
      cold: market.cold,
      rows: market.rows.map((r) => ({
        category: r.category,
        rate: Math.round(r.rate * 100),
      })),
    },
    // 失败品收藏：炸过一次就算一件，最多留 40 条。
    // 图标用固定的那张「不明产物」，不再套用原配方图 —— 炸了就该长得不像。
    fails: s.fails.slice(-12).reverse().map((f) => ({
      uid: f.uid,
      recipeId: f.recipeId,
      label: f.label,
      baseLabel: f.baseLabel,
      score: f.score,
      at: f.at,
      icon: FAIL_ICON,
      owned: s.goods.some((g) => g.uid === f.uid),
      desc: `本来是要做「${f.baseLabel}」的，火候没看住，就成了这么一块东西。分数 ${f.score}。`,
    })),
    failTotal: s.fails.length,
    sales: s.sales.slice(-12).reverse(),
    // 每日委托现在是一天三单（2026-11-08 用户 m06987「每日委托要多条」）。
    // commissions 是完整列表；commission 保留第一单未交的（老代码兼容）。
    commissions: commissions.map((x) => ({
      id: x.id,
      index: x.index,
      recipeId: x.recipeId,
      label: recipe(x.recipeId)[1],
      // 用户 m02685：委托不能超过当前等级。派单时已经按阶过滤过了，
      // 这里把阶位一起给出去，面板和鱼鱼都能直接说「这是二阶单」。
      tier: recipeTier(x.recipeId),
      tierLabel: TIER_LABEL[recipeTier(x.recipeId)],
      reward: x.reward,
      // 2026-12-26：学校委托额外学分（玛拉利亚一带才有，别的城是 0）。
      credits: Number(x.credits) || 0,
      // 2026-12-28：船坞工票（浮空群岛各城才有，别的城是 0）。
      dockTickets: Number(x.dockTickets) || 0,
      claimed: x.claimed,
      have: x.have,
      // 2026-11-09 m12050：每单额外送一份限量素材（采集地拿不到的）
      bonusMaterial: x.bonusMaterial || "",
      bonusLabel: x.bonusLabel || "",
      bonusIcon: x.bonusMaterial ? `/assets/mat-${x.bonusMaterial}.webp` : "",
      // 用户 m04863：「委托就不要配方了，换成给成品或者素材」
      // ⇒ 第一单搭赠从「图纸」改成「成品」（优良品质，按城按日摇）。
      bonusGood: x.bonusGood || "",
      bonusGoodLabel: x.bonusGoodLabel || "",
      bonusGoodIcon: x.bonusGood ? `/assets/good-${x.bonusGood}.webp` : "",
    })),
    commission: c
      ? {
          id: c.id,
          index: c.index,
          recipeId: c.recipeId,
          label: tR[1],
          reward: c.reward,
          claimed: c.claimed,
          have: c.have,
        }
      : null,
    weekly: weekly
      ? {
          week: weekKey,
          recipeId: weekly.recipeId,
          label: recipe(weekly.recipeId)[1],
          // 用户 m02685：周委托同样不许超过当前等级，派单时按阶过滤，这里带上阶位。
          tier: recipeTier(weekly.recipeId),
          tierLabel: TIER_LABEL[recipeTier(weekly.recipeId)],
          reward: weekly.reward,
          need: weekly.need || WEEKLY_NEED_COUNT,
          minScore: weekly.minScore ?? WEEKLY_NEED_SCORE,
          // 2026-11-13 用户 m00440：周委托附带奖励一个还没学会的技能（周长才给技能）。
          // 2026-12-02 鱼鱼 fb:mwsyoyg9：周委托自 2026-11-28 起不再发技能（claimWeekly 有硬闸），
          // 面板这边还在写「附技能「X」」，她照着等奖励等到的是空 —— 统一清掉。
          skillId: "",
          claimed: s.weekClaimed === weekKey,
          // 周委托要几件够格的，所以 have 得按「够格件数」算，不是有没有。
          // 2026-11-09：必须和 claimWeekly() 用同一套口径 —— 穿在身上的不算可交。
          // 原来这里没排除装备、claimWeekly 排除了，迟早出现「面板 3/3、点交货说只有 2 件」。
          have: qualifiedWeekly(
            s,
            weekly.recipeId,
            weekly.minScore ?? WEEKLY_NEED_SCORE,
          ).length,
          // 另外报一下「够格但正穿着」的件数，别让她以为差一件
          haveEquipped: qualifiedWeekly(
            s,
            weekly.recipeId,
            weekly.minScore ?? WEEKLY_NEED_SCORE,
            true,
          ).length,
        }
      : null,
    // 具名任务链（任务包 9）：三条线 + 每阶段奖励预览 + 当前阶段够不够交。
    // 前端的那一栏直接读它，不要自己再算一遍「够不够」—— 口径必须跟 questTurnIn 一致。
    questLines: questPanel(w),
    // 2026-12-26：校长室线（四叶草 + 学园线）单独给校长办公室面板用，跟公会那页分开。
    principalChains: questPanel(w).filter((l) => l.principal),
    // 2026-12-28：船坞线（云海造船）单独给空港船坞面板用。
    shipyardChains: questPanel(w).filter((l) => l.shipyard),
    achievements: achievementPanel(w),
    // 成就总览（2026-11-24 重做）：面板顶部「已领 12/34 · 可领 3」+ 分组进度条。
    achievementSummary: achievementSummary(w),
    // 历史委托：交过的每一单都记着，最新的在前（2026-11-08 用户要求）
    claimHistory: s.claimHistory
      .slice()
      .sort((a, b) => (b.at || 0) - (a.at || 0))
      .slice(0, 30)
      .map((h) => ({
        at: h.at,
        weekly: !!h.weekly,
        day: h.day,
        recipeId: h.recipeId,
        label: h.label,
        reward: h.reward,
        qualityLabel: h.qualityLabel || "",
        score: h.score,
        icon:
          h.quality === "fail"
            ? FAIL_ICON
            : `/assets/good-${h.recipeId}.webp`,
      })),
    // 注意：必须走 shop(w, now) 而不是 shopFor(...)。shop() 才会把后院的
    // 种子（seedShopFor）和鱼苗（fryShopFor）拼进货架；直接调 shopFor 会让
    // 前端的货架少掉这两类 —— 而 buy() 用的是 shop()，于是「买得到但看不见」。
    shop: shop(w, now),
    // 配方小铺（用户 m12773）：湖畔工坊那类「看着像工房其实是小店」的地点
    recipeShop: recipeShop(w, now),
    // 铁匠铺（用户 m05892）：熔炉工房那类「借别人炉子」的 craft 点，
    // 进去卖金属料/金属配方/铁工具/非魔法金属武器。
    smith: smith(w, now),
    // 集市（用户 m20910）：货单和小卖部完全独立，前端只用「店铺菜单」那一段。
    // 城名前端从 world.city.name 拿，这里不重复算。
    stall: stall(w, now),
    stallCity: w.base || "salin",
    // 任务（2026-11-24 用户 #e0b58f88）：跟「委托 / 系列任务」不是一回事，
    // 单独一栏给「当前任务 / 已完成任务」。判定和文案都在 tasks.mjs。
    tasks: taskPanel(w, w.base || "salin"),
    // 日常（2026-12-21 用户 m02333 1B/6A）：挂在委托页里的第二块，和每日三单并列。
    errands: errandPanel(w, now),
  };
}
