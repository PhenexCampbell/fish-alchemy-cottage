import roomLayout from "../../public/assets/room-layout-v5.json" with { type: "json" };
import { randomUUID } from "node:crypto";
import { freezeScene } from "./scene.mjs";
import { departureNote } from "./note.mjs";
import { displayCaption } from "./caption.mjs";
import { MENU, PACK, PACK_MAX, GEAR, dailySupply, innMenuFor } from "./catalog.mjs";
export { MENU, PACK } from "./catalog.mjs";
import { PLACES, terrainLabel } from "./places.mjs";
export { PLACES };
import { rollLoot, rollJobBonus, material, isLimitedMaterial, lootTableOf, lootRows, recipe, hasTeleportSkill, bagHasCamp, hasCustomPool, isAnimalMaterial } from "./alchemy.mjs";
import { taxonomyOf } from "./taxonomy.mjs";
import { cityPlaceOf, cityPlacesOf, cityInfo, CITY_IDS, cityEventsFor, eventItemsFor, CITY } from "./city.mjs";
import { salinDistrictsSnapshot, talkToSalinNpc, claimSalinEvent, salinPlacesOf } from "./salin-districts.mjs";
// 城里「看热闹」的小故事（用户 m02132）：领事件时掷一段带具体好处的见闻。
import { rollTale } from "./tales.mjs";
import { NATIONS, NATION_MAP, AIRSHIP, REGION, REGION_PLACES, AREA_MAPS, regionPlace, isLiveSpot, cityHasAirship, cityOf } from "./region.mjs";
import { wearTitle, fireTitleEvent, syncTitles, titlePanel } from "./titles.mjs";
// 采集点有没有画插画（用户 m04420 第 3 条）：没画的那 17 个高阶点先别在区域图上露出来。
import { hasPlaceArt } from "./art.mjs";
import {
  gardenInitial,
  ensureGarden,
  plant as gardenPlant,
  plantAll as gardenPlantAll,
  harvest as gardenHarvest,
  harvestAll as gardenHarvestAll,
  publicGarden,
  seedForDay,
  seedLabel as gardenSeedLabel,
} from "./garden.mjs";
import {
  pondInitial,
  stock as pondStock,
  stockAll as pondStockAll,
  harvest as pondHarvest,
  harvestAll as pondHarvestAll,
  publicPond,
} from "./fishpond.mjs";

// 常备三件（露营套装 / 干粮 / 便携锅）现在有两种记账方式（2026-11-22 用户 m05580 拍板）：
//   ① 老存档：catalog.mjs 的 GEAR 字符串 id（"tent" / "ration" / "portable_pot"），
//      由每日小物免费发放，放在 backpack 里；
//   ② 新配方：alchemy.mjs 里 gear_camp_* 三件，效果带 `camp: "tent"|"ration"|"pot"`，
//      炼出来之后按 uid 记，跟采集工具一样占工具栏的格子。
// 出门判定原来写的是 `w.backpack.includes("tent")`，只认第 ① 种 —— 炼出来的帐篷
// 会被判成「没带帐篷」。判定统一走 alchemy.mjs 的 bagHasCamp()（放那边是因为
// workshop.mjs 也要用，而 workshop 不能反过来 import world）。
// FNV-1a：城里的随机事件要「同一天结果固定」，不能用 Math.random。
function hashDigits(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}
import { dayKey } from "./clock.mjs";
import {
  rollEncounter,
  fight,
  DEFEAT,
  VICTORY,
  encounterPlan,
  ENEMY_TIER,
  enemiesAt,
  enemyDrops,
  enemyBook,
  maxHpOf,
  maxVitalsOf,
  enemyTypeOf,
} from "./combat.mjs";
import { pickVital } from "./vitals.mjs";
import {
  BATTLE_EXP,
  TIER_GATHER_EXTRA,
  TIER_LABEL,
  TRAVEL_EXP,
  addExp,
  battleGrade,
  ensureLevels,
  expRate,
  levelsOf,
  publicTrack,
  tierMinLevel,
  tierOfLevel,
  trackInitial,
} from "./levels.mjs";
import {
  workshopInitial,
  addMaterials,
  craft,
  shelf,
  unshelf,
  sell,
  equip,
  learn,
  claim,
  effects,
  publicWorkshop,
  learnSkill,
  unlockAlchemyNode,
  claimWeekly,
  sellDirect,
  buy,
  stallBuy,
  stallSell,
  drinkPotion,
  useScroll,
  work as doWork,
  finishJob,
  ensure as ensureWorkshop,
  buyRecipe,
  smithBuy,
  upgradeTalent,
  respecTalents,
  respecSkills,
  // 具名任务链（任务包 9）：接取 / 交付两件事。
  questAccept,
  questTurnIn,
  // 2026-11-29 用户 m03102：八件套齐了 = 有自己的飞空艇，跨城航程减半。
  hasOwnAirship,
  creditShop,
  redeemCredit,
  dockShop,
  redeemDock,
} from "./workshop.mjs";
import { airshipSpotOf, airshipSnapshot, onOwnAirship, bindOwnAirship, AIRSHIP_PLACE_ID, rollAirshipTale } from "./airship.mjs";
bindOwnAirship(hasOwnAirship);
// 2026-11-23 用户 m11081：临时增益按「趟」结算（出门一趟结束扣一次）。
import { consumeTrip, consumeBattle } from "./buffs.mjs";
import { claimAchievement, claimAllAchievements, bump, visitAchievement, familyCounterOf } from "./achievements.mjs";
// 日常委托（2026-12-21 用户 m02333）：接单 / 交付 / 送包裹 / 拆卷。
import { errandAccept, errandDeliver, errandParcel, settleParcel, errandOpenScroll } from "./errands.mjs";
// 任务系统（2026-11-24 用户排队消息 #e0b58f88）：任务 ≠ 委托。
// 数据与判定全在 tasks.mjs（零依赖纯函数），这里只负责「在哪触发 / 打怪计数 /
// 清点 / 到点交付」四类副作用。交付必须先人到了那个地方（canClaimAt 认 w.tasks.here）。
import {
  taskItemLabel,
  taskById,
  noteHere,
  hereNow,
  triggerTasksAt,
  bumpTaskCounter,
  markSpotCleared,
  canClaimAt,
  claimCheck,
  grantTask,
  rollTaskDrop,
} from "./tasks.mjs";
// 采集地全部换成了奇想外景（附近森林/低语森林/回声泉眼/后山/哥布林洞穴/石阶遗迹/地下城/对岸小岛/星落滩）。
// 唯一的真相在 core/places.mjs，这里只 re-export，别再抄一份。
const clamp = (n) => Math.max(0, Math.min(100, n));
// 回城回满（用户 m13207「回城一次HP/MP自动回满」；2026-11-16 用户 m14267 把血条拆出来后
// 回满的是 HP / MP / SP 三条）。
// 精力（energy）和饱食（hunger）**不在这里动** —— 精力代表「要不要休息」、饱食得靠吃饭，
// 顺手垫满就等于把两套循环废掉了（上一版我垫过一次，被自己撤回）。
// 三处到家（换据点 / 采集归家 / 传送阵）都要调用，否则会出现「走回去回满、
// 传送回去不回满」这种说不清的区别。
const HOME_ENERGY = 100;
function refillAtHome(w, events, at) {
  const caps = maxVitalsOf(effects(w));
  const before = {
    hp: pickVital(w.hp, caps.hp),
    mp: pickVital(w.mp, caps.mp),
    sp: pickVital(w.sp, caps.sp),
  };
  w.hp = caps.hp;
  w.mp = caps.mp;
  w.sp = caps.sp;
  // 精力也顺手拉满 —— 到家了就是歇过来了，但它是「累不累」不是血条。
  const beforeEnergy = w.energy;
  w.energy = HOME_ENERGY;
  const healed = w.hp - before.hp;
  if (healed > 0 || w.mp > before.mp || w.sp > before.sp || w.energy > beforeEnergy) {
    // 前端战报/日志会显示这条，她要能看出来「到家就好了」。
    event(
      events,
      "home_refill",
      { hp: w.hp, mp: w.mp, sp: w.sp, energy: w.energy, healed },
      at,
    );
  }
  return healed;
}
// 旅社与赶路（用户 m03131）：「旅社可以炼金（需要带炼金套装），可以吃饭，住宿」。
// 2026-11-11 用户 m05482 拍板 21「取消住宿费吧，计算麻烦」—— 过夜不要钱了，
// 只剩「今天只能住一次」这个限制（否则她能反复刷精力）。
export const INN_STAY_COST = 0;
export const INN_MEAL_COST = 18;
export const INN_MEAL_GAIN = 35;
// 换据点的路上时间：近郊半小时，跨城按 40 分钟算，够她到地方先歇口气。
export const CITY_ROUTE_MS = 40 * 60000;
// 2026-11-11 拍板 22：路还是照走，但可以花钱坐马车 —— 车马费换「时间减半」。
export const COACH_COST = 25;
// 2026-11-13 用户 m03339：「你都传送了为啥还要钱？？你应该这边显示全部，没有去过的就必须
// 走过去或者马车，如果有去过就可以传送但是 2h 冷却」。⇒ 传送阵 = 免费瞬间到达，
// 但只对「住过一晚的城」开放，且两次之间隔 2 小时；没去过的城只能走路 / 雇马车。
export const TELEPORT_COOLDOWN_MS = 2 * 3600000;
// 2026-11-22 用户 m02702：学会「传送 / 虚空信标 / 星辰坐标」任意一条之后，
// 冷却从 2 小时压到 20 分钟（备注原话「没有旅行时间」）。见 alchemy.mjs 的 hasTeleportSkill。
export const TELEPORT_SKILL_COOLDOWN_MS = 20 * 60000;
// 区域图上的采集点阶位闸（用户 m05519）：到这个阶位及以上的点不画在「XX 周边」那张图上。
// 现在设 6 = 只挡六阶（Lv100+ 的虚空织机 / 世界树根 / 龙脊峰那批），五阶先留着。
export const AREA_HIDE_TIER = 6;
// 自动补货（2026-11-07 用户要求「能加个自动放冰箱食物吗」）：
// 冰箱剩不到 low 份时自己补几份，最多补 max 份、补到 top 份；两次之间至少隔 cooldownMs。
// 只补当天供应的菜，不碰存量——所以「饱食<35 自动吃」那条循环还在，只是不再会被饿死。
const AUTO_RESTOCK = { low: 4, top: 6, max: 6, cooldownMs: 3 * 3600000 };
// 采集分三种活法（2026-11-08 用户要求「改成采矿/采集草药/钓鱼操作」）：
// 出门的理由、想做的事、回来的说法都按地点类型换词，别一律写成「捡材料」。
export const GATHER_PLAN = {
  herb: {
    label: "采药",
    reason: "采点草药",
    wish: "找找有没有能用的草和叶子",
    back: "这一把草够熬两锅了",
  },
  mining: {
    label: "采矿",
    reason: "敲几块矿石",
    wish: "找找石头缝里有没有能敲的东西",
    back: "石头比看着沉，包里塞满了",
  },
  fishing: {
    label: "钓鱼",
    reason: "钓会儿鱼",
    wish: "找个水面安静的角落坐一会儿",
    back: "坐了半天，总算有点收获",
  },
};
export const gatherLabel = (action) =>
  (GATHER_PLAN[action] || GATHER_PLAN.herb).label;
const autoRestockOn = (w) => w?.autoRestock?.enabled === true;
const stockTotal = (w) =>
  Object.values(w.stock).reduce((a, b) => a + b, 0);
export function initial(now = Date.now()) {
  return {
    schema: 1,
    revision: 0,
    createdAt: now,
    updatedAt: now,
    settledAt: now,
    hunger: 80,
    energy: 70,
    // 2026-11-16 用户 m14267：HP / MP / SP 从「精力」里拆出来，各是一条独立的条。
    // null = 还没被写过，读的地方一律当「满」处理（见 core/vitals.mjs 的 pickVital）；
    // 这样新档、老档、以及战斗中回写都能走同一条路径。
    hp: null,
    mp: null,
    sp: null,
    mood: { value: 60, label: "平常" },
    location: "home",
    activity: { name: "idle", startedAt: now, until: now },
    furnishings: { curtainClosed: false, lightOn: true },
    stock: Object.fromEntries(MENU.map(([id]) => [id, 0])),
    capacity: 12,
    // 2026-11-17 用户 m03116 第 2 条：把背包并进工具栏、10 格混放（拍板 B）。
    // 原来这里是 ["camera","map"]，那两件已按「A 全删」移除了。
    backpack: [],
    souvenirs: [],
    travel: {
      current: null,
      pending: [],
      history: [],
      lastReturnedAt: 0,
      nextDecisionAt: now,
      // 用户 m03339：上一次走传送阵的时间（冷却 2 小时用），0 = 从没传过。
      lastTeleportAt: 0,
    },
    photos: [],
    feeding: [],
    weather: { available: false, stale: true },
    recentScenes: [],
    // 默认关着：用户要的是「UI 上加个开关」，不是默认替他把冰箱塞满。
    autoRestock: { enabled: false, lastAt: 0 },
    // 城里逛（用户 m10638）：记下今天去过哪些地方、哪些事件已经领过。
    // claimed 是「城市:日期 → 已领过的事件地点」，跨天自然失效，不用清理。
    city: { visits: {}, claimed: {} },
    // 据点与旅社（用户 m03131）：「新城市加上新的功能旅社，可以直接在另一个城市过夜和休息，
    // 每个城市的委托是独立的…先要去城市才能去城市附近的采集点（就是换一个据点）」
    base: CITY.id, // 当前据点城市
    visitedCities: {}, // 去过的城（到过一次就记下）
    // 2026-12-26：唯一激活的「家据点」——萨林=工房，玛拉利亚学园宿舍=带后院的家；
    // 别处只算旅社，不算家（能睡觉，但不翻后院）。换家走 set_home。
    home: "salin",
    journeySince: now, // 这一趟从什么时候开始（旅社炼金只认这之后的素材）
    matAt: {}, // 素材 id → 最近一次拿到的时间（判断「旅途中的材料」）
    inn: { day: null, city: null, restedAt: 0 },
    // 后花园（用户 m13588）：6 块地，自己种草药，到时间成熟。
    garden: gardenInitial(now),
    // 后院鱼池（用户 m00703 第 11 条）：2 个格子，养鱼。
    pond: pondInitial(now),
    workshop: workshopInitial(now),
    // 等级（用户 m02685 提出、m03197 拍板）：炼金/战斗两条线分开记。
    // 放世界层而不是 workshop 层 —— 战斗等级跟工房没关系，不该被工房 ensure 管。
    levels: { alchemy: trackInitial(), battle: trackInitial() },
    // 怪物图鉴（用户 m04313）：「在战斗经验条这边加一个怪物的图鉴，类似炼金图鉴」。
    // 记「见过谁」就够了，跟素材图鉴的 found 同一个意思；只记 id → 首次见到的时间。
    enemiesSeen: {},
    // 用户 m05744 第 4 条：怪物图鉴要「遇见过的地方」与「击败次数」（以后做成就用）。
    enemiesMet: {},
    enemiesBeaten: {},
    // 成就（2026-11-24 重做）：version 2 + counters 单调计数器。
    // v1 那三个裸字段（gathered/brewSucceeded/brewFailed）不再写入，只在
    // achievementState() 里为老存档并进 counters，别在这里再加回去。
    achievements: { version: 2, counters: {}, claimed: {} },
  };
}
export function event(events, type, data, at) {
  events.push({ id: randomUUID(), type, at, data });
}
function consume(w, item, events, at, automatic = false) {
  const entry = MENU.find((x) => x[0] === item);
  if (!entry || !w.stock[item]) throw Error("没有可用的食物");
  w.stock[item]--;
  w.hunger = clamp(w.hunger + entry[2]);
  w.lastMealAt = at;
  event(events, "meal", { item, label: entry[1], automatic }, at);
}
function arrive(w, events, at) {
  const trip = w.travel.current;
  if (!trip) return;
  // 打工（用户 m14499 第 2 条 A）：不是去采集，而是去城里干活。
  // 走同一条 travel 通道，所以「在外面」的状态与回家时机都复用，
  // 只是回来时给钱、扣精力，不摇素材、不掷遭遇。
  if (trip.isJob) {
    // 打工回来不走采集那条收尾（没有素材、没有遭遇战、也不拍旅游照），
    // 由 finishJob 一次性结钱并写进 history。
    // 注意：以前这里又把同一个 trip 对象 push 进 pending，而 finishJob 已经把
    // 它浅拷贝进 history 了 —— 于是一条行程同时躺在 history 和 pending 里，
    // pending 那份还没有 photo，永远不会被 trip_archive 收走（2026-11-10 修）。
    trip.phase = "returned";
    trip.returnedAt = at;
    const res = finishJob(w, at, events);
    trip.earned = res?.pay || 0;
    return;
  }
  // 日常送包裹（2026-12-21 用户 m02333）：走同一条 travel 通道，但只送件 ——
  // 不搬据点、不摇素材、不掷遭遇。回来结算奖励后由 settleParcel 清掉 current。
  if (trip.isParcel) {
    trip.phase = "returned";
    trip.returnedAt = at;
    const res = settleParcel(w, at, events);
    trip.earned = res?.reward?.gold || 0;
    return;
  }
  // 换据点（用户 m03131）：「先要去城市才能去城市附近的采集点（就是换一个据点）」。
  // 路上到了就把 base 搬过去；第一次到访要记进 visitedCities（前端据此解锁该城页签）。
  if (trip.isTravel) {
    trip.phase = "returned";
    trip.returnedAt = at;
    const target = trip.pickBase || CITY.id;
    w.base = target;
    if (!w.visitedCities || typeof w.visitedCities !== "object") w.visitedCities = {};
    w.visitedCities[target] = true;
    w.location = "home";
    refillAtHome(w, events, at);
    w.activity = { name: "rest", startedAt: at, until: at + 20 * 60000, automatic: true };
    w.travel.current = null;
    w.travel.lastReturnedAt = at;
    w.travel.nextDecisionAt = at + 20 * 60000;
    w.travel.history = Array.isArray(w.travel.history) ? w.travel.history : [];
    w.travel.history.push({ ...trip, returnedAt: at });
    if (w.travel.history.length > 80) w.travel.history = w.travel.history.slice(-80);
    const info = cityInfo(target) || CITY;
    // 2026-11-24 用户 m00360：搬据点到了就算「抵达过这座城」。
    // 初始的萨林不算 —— 那是出生地，不是走出来的。
    visitAchievement(w, "cities", target);
    event(events, "city_arrived", { city: target, label: info.name }, at);
    return;
  }
  // 采集：回来时按地点的掉落表摇素材。装备的「稀有率」在这里结算。
  // 出门途中先过一道遭遇战：打退了多捡一件，被打退了收获减半、扣精力、掉心情（轻代价，不丢装备）。
  // 帐篷续轮（用户 m02471）：每一轮都要重新摇一次，所以判据是「这一轮采过没有」，
  // 而不是「这趟采过没有」—— 后者会让续轮白跑。
  if (!trip.roundGathered) {
    const eff = effects(w);
    const lv = ensureLevels(w);
    // 2026-11-16 用户 m14267：三条资源跟着 stats 进战斗，打完剩多少再写回来。
    // 精力也照旧带着 —— 它现在是「累不累」，不再兼职血条。
    const caps = maxVitalsOf(eff);
    // 用户 m03116 第 1 条「一轮战斗（到打完BOSS）每种炼金装备只能用一次」：
    // 原来那个 Set 建在 fight() 里，而连战是每只怪各调一次 fight()，
    // 于是第二只怪又能放一遍同一件（2026-11-19 修）。
    // 现在挂在 stats 上跟着这一趟连战走；同时用 trip.usedAlchemy（数组，可存盘）
    // 把「帐篷续轮」也接上 —— 续轮虽然新开一个 stats，仍是同一趟出门。
    const usedAlchemy = new Set(Array.isArray(trip.usedAlchemy) ? trip.usedAlchemy : []);
    // 2026-11-23 用户 m11081：撕开的卷轴封的那一手战术跟着这一趟走。
    // 从 trip 上读（续轮新开 stats 也还是同一趟，不能放第二次）。
    const scrollSpell = trip.scrollSpell || w.scrollSpell || null;
    const stats = {
      ...eff,
      energy: w.energy,
      // 2026-12-06 修 hp 双算：`eff.hp` 是「装备/等级/技能给的 hp 加成」（血量上限 = 100 + 它），
      // 当前血量以前也塞进同一个 `hp` 字段，结果进战斗后上限变成 100 + 当前血量 ——
      // 满血 136 出门，战斗里上限 236、血条只显示 58%，「狂战士」还按已损失 42% 白送加成。
      // 现在加成留在 `hp`，当前值走 hpNow / mpNow / spNow（combat.mjs 认这三个键）。
      hpNow: pickVital(w.hp, caps.hp),
      mpNow: pickVital(w.mp, caps.mp),
      spNow: pickVital(w.sp, caps.sp),
      __usedAlchemy: usedAlchemy,
      scrollSpell,
      __scrollUsed: !!trip.scrollUsed,
    };
    let lootBonus = 0;
    let keepRatio = 1;
    // 旅行天赋「眼力」：每趟固定多采一件（用户 m03848 —— 那条天赋只有 1 点，
    // 所以是「确定多一件」而不是概率）。以前这条只在文案里，没接线。
    const talentGather = Math.max(0, Number(eff.talent?.gatherBonus) || 0);
    // 连战（用户 m03197 第 4 条）：按地图危险度决定最多几场，越往后概率越低。
    // 安全区永远 1 场；地下城/霜脊山/沉塔最多 3 场。打赢几场就多捡几件，被打退就立刻收场。
    const plan = encounterPlan(trip.place);
    const battles = [];
    // 打赢时怪自己掉的东西（用户 m05364：冰霜哥布林掉冰晶，不是低地哥布林那样掉木头）
    const battleDrops = [];
    let battleExp = 0;
    // 用户 m14309「战斗经验是不是有问题，升级这么快」：保底一场本来是「每趟一次」，
    // 但下面的 round 是**本轮循环下标**（续轮又从 0 开始），于是帐篷每续一轮都保底一场。
    // 改成按「整趟」算：只有这一趟还没打过架时才保底。
    // 2026-11-16 用户 m02585「越高级的采集点…轮数就越多」：场次改由地点自己的 battles 字段决定
    // （地图编辑器可配），不再统一封顶 2，但整趟仍有上限，帐篷续轮不会刷爆。
    const foughtBefore = Number(trip.battleCount) || 0;
    const budget = Math.max(0, plan.max - foughtBefore);
    const total = Math.min(plan.max, budget);
    // 2026-11-16 用户 m02796「把带boss的模拟加上」带出的 bug：
    // 头目挂在最后一场，但普通场是按概率递减的（1/0.85/0.70/0.55/0.45）——
    // 中间某一轮没撞上就直接 break 收场，**根本走不到最后一场**。
    // 实测 t6 配 5 场、实际只走 2.6 场，头目只有 18~22% 能碰到。
    // 修法：普通场没撞上只记「这轮空了」并继续往后走，头目场永远必到（除非已被打退/已打过）。
    const bossRound = plan.boss && !trip.bossFought && total > 0 ? total - 1 : -1;
    let missed = false;
    for (let round = 0; round < total; round++) {
      const isBoss = round === bossRound;
      // 前面普通场空了就不再摇普通场，但头目那一轮照走 —— 走到底一定撞上。
      if (missed && !isBoss) continue;
      const factor = plan.chances[round] ?? 0;
      const force = foughtBefore === 0 && round === 0;
      const enc = rollEncounter(trip.place, stats, Math.random, isBoss ? 1 : factor, force || isBoss, isBoss);
      if (!enc) { missed = true; continue; }
      if (isBoss) trip.bossFought = true;
      const startHp = maxHpOf(stats);
      const hpBefore = stats.hpNow ?? startHp;
      const result = fight(enc, stats);
      trip._totalFights = (trip._totalFights || 0) + 1;
      if (result.outcome === "won") trip._wonCount = (trip._wonCount || 0) + 1;
      else trip._lostCount = (trip._lostCount || 0) + 1;
      trip.lastFight = {
        won: result.outcome === "won",
        rounds: result.rounds || 1,
        hpRatioLeft: (result.hpLeft || 0) / Math.max(1, startHp),
        noDamage: (result.hpLeft || 0) >= Math.min(startHp, hpBefore) - 0.5,
        enemyTier: ENEMY_TIER[enc.enemy] || trip.place?.tier || 1,
        enemyFamily: enemyTypeOf(enc.enemy),
        enemyId: enc.enemy,
        isBoss,
        weaponless: !w.workshop?.equipment?.hand,
        gold: result.gold || 0,
      };
      // 怪物图鉴（用户 m04313）：撞上就算见过，不论输赢。
      if (!w.enemiesSeen || typeof w.enemiesSeen !== "object") w.enemiesSeen = {};
      if (!w.enemiesSeen[enc.enemy]) w.enemiesSeen[enc.enemy] = at;
      // 用户 m05744 第 4 条「怪物图鉴要显示遇到过的地方，还有击败次数（以后做成就用）」
      // ⇒ 除了「见过」还要记「在哪见的」和「打赢几次」。
      {
        if (!w.enemiesMet || typeof w.enemiesMet !== "object") w.enemiesMet = {};
        const where = trip.place?.label || trip.place?.id || "";
        const arr = Array.isArray(w.enemiesMet[enc.enemy]) ? w.enemiesMet[enc.enemy] : [];
        if (where && !arr.includes(where)) {
          arr.push(where);
          w.enemiesMet[enc.enemy] = arr;
        }
        if (result.outcome === "won") {
          if (!w.enemiesBeaten || typeof w.enemiesBeaten !== "object") w.enemiesBeaten = {};
          w.enemiesBeaten[enc.enemy] = (Number(w.enemiesBeaten[enc.enemy]) || 0) + 1;
          // 成就计数（2026-11-24 重做）：`enemiesBeaten` 只记「哪只怪赢过几次」，
          // 成就需要的是「总共赢了多少场 / 几场是头目」，用单调计数器单独记。
          bump(w, "hunt", 1);
          if (isBoss) bump(w, "huntBoss", 1);
          // 战斗分族线（2026-11-26 用户 m01240 第 1 条）：10 个族各一条 10 级阶梯。
          // 族名走 combat.mjs，映射走 achievements.mjs 的 familyCounterOf ——
          // 那边把 14 族归并成 10 键（死灵=幽灵+恶魔、元素=元素生物+妖精、
          // 龙族=飞龙+巨龙、巨人并入构造体），改口径只动那一张表。
          bump(w, familyCounterOf(enemyTypeOf(enc.enemy)), 1);
          // 任务系统（2026-11-24）：随机任务要「在这片地方打倒 N 只 / 打倒头目」。
          // 记在 w.tasks.counters 上（只增不减，不像 enemiesBeaten 会被合并）。
          if (trip.place?.id) {
            bumpTaskCounter(w, `kill:${trip.place.id}`, 1);
            if (isBoss) {
              bumpTaskCounter(w, `boss:${trip.place.id}`, 1);
              trip.bossWon = true;
            }
          }
          // 任务道具掉落（用户 m01580 / 会话15 排队消息：「丢失的XXXX，去野外打怪随机掉
          // （几率不能太低），然后回城交任务」）。只掉给「已经接下、还没交」的那一条，
          // 且只掉它要的那件、够数就停 —— 别让玩家背一堆用不上的东西。
          if (trip.place?.id) {
            const drops = rollTaskDrop(w, trip.place.id, isBoss);
            for (const d of drops) {
              // 记在 trip 上：回家那一眼要能看到「这趟捡到一个半截银链」。
              trip.taskDrops = [...(trip.taskDrops || []), { item: d.item, count: d.count, task: d.task.id }];
              event(events, "task_item_dropped", {
                task: d.task.id, item: d.item, count: d.count,
                spot: trip.place.id, label: trip.place.label || "",
              }, at);
            }
          }
        }
      }
      stats.energy = result.outcome === "won" ? Math.max(0, stats.energy - VICTORY.energy) : Math.max(0, stats.energy - DEFEAT.energy);
      // HP / MP / SP 按这一场打完剩下多少接着用（连战时第二场不可能是满血）。
      // 输了就按 0 血记 —— 回城会回满（见 refillAtHome），不必在野外留个残血坑。
      // 2026-12-06：当前值统一走 hpNow / mpNow / spNow，stats.hp 保持「加成」语义不被覆盖。
      stats.hpNow = result.hpLeft;
      // 用户 m07145「bug 1 修」：治疗技的 heal 以前被加到了「体力」上（见下面 energy 那行），
      // 血量一点没回 —— 治愈类技能等于白带。heal 的意义就是「打完这一场还能接着打」，
      // 所以必须落在 hp 上，且不能超过上限（连战里会一场一场往上叠）。
      if (result.outcome === "won" && result.heal > 0) {
        stats.hpNow = Math.min(caps.hp, stats.hpNow + result.heal);
        result.hpLeft = stats.hpNow;
      }
      stats.mpNow = result.mpLeft !== undefined ? result.mpLeft : stats.mpNow;
      stats.spNow = result.spLeft !== undefined ? result.spLeft : stats.spNow;
      // 场间扎营喘息（用户 m03419「旅行天赋加一个加快恢复，野外扎营恢复速度提升」）：
      // 连战时两场之间就地歇脚，回一点血/蓝/体力；打输了不喘（直接收场）。
      // 基础 28% / 50% / 50%，「野营」天赋每级再 +8%（满级 +24%）—— 不点也有，点了更耐连战。
      // 2026-11-17 用户 m05916「战斗测试再调下」：拿 _sweep_camp.mjs 扫了
      // hp 0.20/0.24/0.28/0.32 × mp 0.34/0.42/0.50 共 12 组，取这组 ——
      // 六阶连战不再掉血崩（t6 连战 100%/剩 80%、带 BOSS 90%/剩 46%），
      // 五阶带 BOSS 100%/剩 64%。再高的 hp 并不会让 t6 更好，只会把低阶连战撑得过稳。
      if (result.outcome === "won" && round < total - 1) {
        const campBonus = Number(eff.talent?.campRegen) || 0;
        // 临战休整（2026-11-17）：下一场就是头目时多歇一会儿（40% 血，普通场间是 28%）。
        // 理由：头目血厚，3 场普通场下来已经只剩一半血，不再多回一点的话「3 战 + BOSS」
        // 这一档只能靠把头目削弱成软柿子才过得去（实测 BOSS_SCALE.hp 会被解到 0.6 倍，
        // 语义上头目比小怪还脆）。加上这一档之后头目能维持 1.0 以上的厚度。
        const isPreBoss = bossRound === round + 1;
        const hpRate = isPreBoss ? 0.40 : 0.28;
        const hpBack = Math.round(caps.hp * (hpRate + campBonus));
        const mpBack = Math.round(caps.mp * (0.50 + campBonus));
        // 2026-12-07 用户 m01931「改」：体力也回到 50%，跟魔力对齐。
        // 原因：战技要体力（奥义一次 17~31）、魔法要魔力（一发 24~56），两条路都是「放技能」，
        // 凭什么回蓝 50%、回体力只有 27%？实测三场普通战后体力只剩 27%，
        // 进头目只够放 5 发就退化成平砍 —— 这才是物理在 T4/T5 栽跟头的原因，不是伤害不够
        // （同样的装备单挑头目 100% 赢）。
        // 改完实测副本通关率（每格 300 趟）：T4 物理 38~51% → 95~100%，T5 物理 25~51% → 76~100%；
        // 法系不受影响（一直是 100%）。
        const spBack = Math.round(caps.sp * (0.50 + campBonus));
        stats.hpNow = Math.min(caps.hp, stats.hpNow + hpBack);
        stats.mpNow = Math.min(caps.mp, stats.mpNow + mpBack);
        stats.spNow = Math.min(caps.sp, stats.spNow + spBack);
        result.hpLeft = stats.hpNow;
        result.mpLeft = stats.mpNow;
        result.spLeft = stats.spNow;
      }
      w.hp = result.hpLeft;
      w.mp = stats.mpNow;
      w.sp = stats.spNow;
      // 2026-11-23 用户 m11081：每打完一场，按「场」算的增益扣一次
      //（力量/守护/魔力/破甲药那种）。扣到 0 的从 w.buffs 里摘掉并写一条事件，
      // 摘要那边好念一句「XX 的劲儿过去了」。
      {
        const gone = consumeBattle(w);
        for (const b of gone) event(events, "buff_expired", { label: b.label }, at);
      }
      battles.push({
        enemy: enc.enemy,
        label: enc.label,
        outcome: result.outcome,
        rounds: result.rounds,
        hpLeft: result.hpLeft,
        // 头目战（用户 m02585）：前端靠这个加标签，战斗日志也认它。
        isBoss: !!enc.isBoss,
        log: result.log.slice(0, 6),
        at,
      });
      // 战斗经验（用户「大成功就多加点，失败就减半或者很少」）：
      // 阶位差决定系数，战果决定基础值。
      const eTier = ENEMY_TIER[enc.enemy] || 1;
      const grade = battleGrade(result.outcome, result.hpLeft, startHp);
      const pTier = tierOfLevel(lv.battle.level);
      const baseExp = BATTLE_EXP[eTier]?.[grade] ?? 10;
      // 2026-11-23 用户 m09224 新天赋「狩猎」：「战斗胜利后经验提升10%」。
      // 只在赢的那一场加，打输不加 —— 文案写的就是「战斗胜利后」。
      const huntMul = 1 + (result.outcome === "won" ? Number(eff.huntExp) || 0 : 0);
      battleExp += Math.round(baseExp * expRate(pTier, eTier) * huntMul);
      if (result.outcome === "won") {
        lootBonus += VICTORY.extraLoot;
        // 怪身上的东西（用户 m05364）：每只怪最多掉 1 件，从它自己的掉落表里摇。
        // 这样「冰霜哥布林」掉冰晶毛皮、「沼泽巨蛙」掉水草骨，同族变种才有区别。
        const enemyLoot = (enc.drops || []).filter((id) => material(id));
        if (enemyLoot.length) {
          battleDrops.push(enemyLoot[Math.floor(Math.random() * enemyLoot.length)]);
          event(events, "battle_loot", { tripId: trip.id, enemy: enc.enemy, label: enc.label }, at);
        }
        // 2026-11-22 用户 m02702：狩猎精通「提升击败怪物掉落物采集几率」——
        // 学了就有概率再多剥一件下来。封顶 60%（再多就等于每只怪都翻倍）。
        const dropP = Math.min(0.6, Number(eff.dropExtra) || 0);
        if (dropP > 0 && enemyLoot.length && Math.random() < dropP) {
          battleDrops.push(enemyLoot[Math.floor(Math.random() * enemyLoot.length)]);
          event(events, "hunt_drop", { tripId: trip.id, enemy: enc.enemy, label: enc.label }, at);
        }
        w.mood.value = clamp(w.mood.value + VICTORY.mood + (eff.mood || 0));
        w.energy = Math.max(0, w.energy - VICTORY.energy);
      } else {
        keepRatio = DEFEAT.lootKeep;
        w.energy = Math.max(0, w.energy - DEFEAT.energy);
        w.mood.value = clamp(w.mood.value - DEFEAT.mood);
        event(
          events,
          "battle_lost",
          { tripId: trip.id, enemy: enc.enemy, label: enc.label, rounds: result.rounds },
          at,
        );
        try { fireTitleEvent(w, "battle", trip.lastFight || {}, at, events); } catch {}
        break; // 被打退就收场，不会再接着遇第二场
      }
      event(
        events,
        "battle_won",
        { tripId: trip.id, enemy: enc.enemy, label: enc.label, rounds: result.rounds },
        at,
      );
      try { fireTitleEvent(w, "battle", trip.lastFight || {}, at, events); } catch {}
    }
    // 用过的炼金装备要跟着「这一趟」留下来：帐篷续轮会重新建 stats，
    // 但它还是同一次出门，不能靠续轮把装备再刷一遍。
    // trip.usedAlchemy 只存 uid 字符串数组（可进存档快照），stats 上的临时 Set 用完就摘掉。
    if (usedAlchemy.size) trip.usedAlchemy = [...usedAlchemy];
    // 2026-11-23 用户 m11081：封着的卷轴法术整趟一次，用掉就跟着这一趟记下来，
    // 续轮（帐篷）不会让它再放一遍。
    if (stats.__scrollUsed) {
      trip.scrollUsed = true;
      if (w.scrollSpell) delete w.scrollSpell;
    }
    // 旅途中撕的卷轴存在 trip.scrollSpell，还没用掉时同步回 w.scrollSpell（避免下次出门丢或跨趟残留）
    if (!trip.scrollUsed && trip.scrollSpell) w.scrollSpell = { ...trip.scrollSpell };
    else if (trip.scrollUsed && w.scrollSpell) delete w.scrollSpell;
    delete stats.__usedAlchemy;
    delete stats.__scrollUsed;
    delete stats.scrollSpell;
    if (battles.length) {
      // 任务系统（2026-11-24 用户 #e0b58f88）：「攻略（采集点1/2/3/4）这种，必须全部战胜敌人」。
      // 判据 = 这一趟打过的每一场都赢 且 （这点有头目的话）头目也打赢了。
      // 帐篷续轮会把场次累到 trip.battles 上，所以按整趟算，不只看本轮。
      {
        const seen = (Array.isArray(trip.battles) ? trip.battles : []).concat(battles);
        const allWon = seen.length > 0 && seen.every((b) => b.outcome === "won");
        const needBoss = !!plan.boss;
        const bossOk = !needBoss || !!trip.bossWon;
        if (allWon && bossOk && trip.place?.id) {
          const first = markSpotCleared(w, trip.place.id, at);
          if (first) event(events, "spot_cleared", { spot: trip.place.id, label: trip.place.label }, at);
        }
      }
      // 老前端只认 trip.battle（单个），这里保留第一场给它；全部场次放 trip.battles。
      const prev = Array.isArray(trip.battles) ? trip.battles : [];
      trip.battle = prev[0] || battles[0];
      trip.battles = prev.concat(battles);
      // 整趟累计场次（续轮时用来算还剩多少场额度，见上面 TRIP_BATTLE_MAX）
      trip.battleCount = foughtBefore + battles.length;
    }
    if (battleExp > 0) {
      const grown = addExp(lv.battle, battleExp);
      trip.battleExp = battleExp;
      if (grown.levels) {
        event(
          events,
          "level_up",
          { track: "battle", level: grown.level, tiers: grown.levels },
          at,
        );
      }
    }
    // 出行历练（用户 m05495 拍板 17B = 8 / 20 / 40）：只要出了门就按「目的地阶位」给经验，
    // 跟有没有打架无关。理由是她 70 趟只打 7 场 —— 只靠遭遇战，安全区一天就 3~10 点。
    // 一趟只给一次（帐篷续轮不重复计）。
    if (!trip.travelExpGiven) {
      const destTier = trip.place.tier || 1;
      const gain = TRAVEL_EXP[destTier] || TRAVEL_EXP[1];
      const grownT = addExp(lv.battle, gain);
      trip.travelExpGiven = true;
      trip.travelExp = gain;
      if (grownT.levels) {
        event(
          events,
          "level_up",
          { track: "battle", level: grownT.level, tiers: grownT.levels },
          at,
        );
      }
    }
    const gatherTier = tierOfLevel(lv.alchemy.level);
    // 2026-11-19 用户 m02553 第 4 条「不同的工具加成要分开，比如搞头就是和矿石相关的
    // 素材提升获取率或者多获取一件，现在工具加成都是一样的」：
    // 工具带 `job` 的那一份加成只在对应活计上生效（镐 → 采矿、镰 → 采药、鱼竿 → 钓鱼），
    // 没带 `job` 的通用件已经在 eff.rare / eff.extra 里了，两边相加才是这一趟的实际值。
    const jobB = eff.job?.[trip.place.action] || {};
    const jobRare = Number(jobB.rare) || 0;
    const jobExtra = Number(jobB.extra) || 0;
    let dropped = rollLoot(trip.place, {
      rare: (eff.rare || 0) + jobRare,
      extra: lootBonus + jobExtra,
      tier: gatherTier,
      // 2026-12-26 恶搞饰品：指定素材获取率（鲈鱼垂钓者 → 鲈鱼 +40%）。
      matBoost: eff.job?.[trip.place.action]?.matBoost || eff.matBoost || {},
    });
    if (battleDrops.length) dropped = [...dropped, ...battleDrops];
    // 自定义属性池（2026-12-31）：勾了「角/皮/羽/丝…」等动物类型时，动物产出严格来自本点实际配置的怪种。
    // 不用真打过也有概率按怪种剥到（用户 m01148「没有战斗也随机掉，按配置的怪物类型掉落」）。
    if (hasCustomPool(trip.place)) {
      const spotFoes = enemiesAt(trip.place.id, trip.place);
      const wantK = trip.place.wantKinds || [];
      const wantX = trip.place.wantExts || [];
      const wantE = trip.place.wantElements || [];
      const anySel = wantE.length || wantK.length || wantX.length;
      const fromBeasts = new Set();
      for (const f of spotFoes) {
        for (const did of enemyDrops(f.id) || []) {
          if (!material(did) || isLimitedMaterial(did)) continue;
          if (!isAnimalMaterial(did, material(did))) continue;
          const tax = taxonomyOf(did);
          const ok = !anySel ||
            (tax.elements || []).some((e) => wantE.includes(e)) ||
            (wantK.length && wantK.includes(tax.kind)) ||
            (tax.exts || []).some((x) => wantX.includes(x));
          if (ok) fromBeasts.add(did);
        }
      }
      for (const did of fromBeasts) {
        if (Math.random() < 0.5) dropped.push(did);
      }
    }
    // 采集装备的「多带一件」：2026-11-09 用户 m12050 指出原来的储物箱 +20 格
    // 根本没边（箱子上限 999），改成按概率真的多带一件回来。
    if (eff.extra + jobExtra > 0 && Math.random() < eff.extra + jobExtra) {
      const pool = lootTableOf(trip.place).map((x) => x[0]);
      const rest = pool.filter((id) => !dropped.includes(id));
      if (rest.length) dropped.push(rest[Math.floor(Math.random() * rest.length)]);
      else if (pool.length)
        dropped.push(pool[Math.floor(Math.random() * pool.length)]);
      event(events, "extra_loot", { tripId: trip.id, label: trip.place.label }, at);
    }
    // 钓鱼/采药/采矿这类活计本身还有额外产出（用户 2026-11-08：「可以获取对应的额外素材 1-2」）
    dropped = [
      ...dropped,
      ...rollJobBonus(trip.place, {
        luck: (eff.rare || 0) + jobRare,
        matBoost: eff.job?.[trip.place.action]?.matBoost || eff.matBoost || {},
      }),
    ];
    // 2026-11-23 用户 m09224 新天赋「空军」：「钓鱼5%概率钓到奇怪的东西」，备注
    // 「素材，图纸，装备，垃圾，还有任务触发，比如xxx的戒指，交还获取报酬」
    // ⇒ 只在钓鱼地点摇；摇中了就从本图鉴范围之外捞一件东西上来（偏向同阶或高一阶的素材），
    //   先把「奇怪」这件事做出来，任务触发留待以后接委托系统。
    {
      const weirdP = Math.max(0, Math.min(0.5, Number(eff.weirdFish) || 0));
      if (weirdP > 0 && trip.place.action === "fishing" && Math.random() < weirdP) {
        const rows = lootRows(trip.place) || [];
        const pool = rows.length ? rows : lootTableOf(trip.place);
        if (pool.length) {
          const pick = pool[Math.floor(Math.random() * pool.length)][0];
          dropped.push(pick);
          event(events, "talent_weird_fish", { tripId: trip.id, id: pick }, at);
        }
      }
    }
    // 等级高就「采得更多」（用户 m02705「等级上去了采集的初始品质也提高」拍板 3A）：
    // 不动背包结构，改成按概率多带一件 —— 一阶 0%、二阶 30%、三阶 55%。
    const gatherExtra = TIER_GATHER_EXTRA[tierOfLevel(lv.alchemy.level)] || 0;
    if (gatherExtra > 0 && Math.random() < gatherExtra) {
      const pool = lootTableOf(trip.place).map((x) => x[0]);
      if (pool.length) {
        dropped.push(pool[Math.floor(Math.random() * pool.length)]);
        event(events, "gather_level_extra", { tripId: trip.id }, at);
      }
    }
    if (talentGather > 0) {
      const pool = lootTableOf(trip.place).map((x) => x[0]);
      for (let i = 0; i < talentGather && pool.length; i++) {
        dropped.push(pool[Math.floor(Math.random() * pool.length)]);
      }
      if (pool.length) event(events, "talent_extra_loot", { tripId: trip.id, n: talentGather }, at);
    }
    // 2026-11-23 用户 m09224 新天赋「眼神」：「采集时10%概率多获取一件」，备注
    // 「每个素材都有概率触发」⇒ 不是整趟摇一次，而是逐件摇、摇中的那件再补一份。
    {
      const eyeP = Math.max(0, Number(eff.eyeGather) || 0);
      if (eyeP > 0 && dropped.length) {
        const before = dropped.slice();
        let extra = 0;
        for (const id of before) {
          if (Math.random() < eyeP) {
            dropped.push(id);
            extra++;
          }
        }
        if (extra > 0) event(events, "talent_eye_extra", { tripId: trip.id, n: extra }, at);
      }
    }
    if (keepRatio < 1) {
      const keep = Math.max(1, Math.ceil(dropped.length * keepRatio));
      dropped = dropped.slice(0, keep);
    }
    // 2027-01-01 称号系统：「空军」「矿山绝缘手」等纯恶搞称号 —— 降低对应活计成功率，
    // 触发空军时清空当趟收获并写 `job_whiff` 事件让玩家肉眼看见自己空军了！
    {
      const actKey = trip.place.action;
      const rate = actKey === "fishing" ? Number(eff.fishRate) || 0
        : actKey === "mining" ? Number(eff.mineRate) || 0
        : Number(eff.herbRate) || 0;
      trip._roundFights = battles.length;
      if (rate < 0 && Math.random() < Math.min(0.9, Math.abs(rate))) {
        dropped = [];
        trip._roundWhiff = true;
        event(events, "job_whiff", { tripId: trip.id, action: actKey, label: actKey === "fishing" ? "钓了半天全是水草，一条鱼都没有" : actKey === "mining" ? "这一趟尽砸到碎石头了" : "手笨，采的全散了" }, at);
      } else {
        trip._roundWhiff = false;
        if (rate > 0 && Math.random() < Math.min(0.5, rate) && dropped.length) dropped.push(dropped[0]);
      }
    }
    // 帐篷续轮（用户 m02471）：每一轮各摇一次，收获累加在同一趟里，
    // 界面「这一趟带回了什么」才看得全。
    trip.roundGathered = true;
    const added = addMaterials(w, dropped, events, at, trip.id);
    // 成就计数（2026-11-24 重做）：`gathered` 是老字段，只为兼容旧存档保留；
    // 成就读的是 counters.gather（只增不减，不会被素材合并/超 99 吞掉）。
    bump(w, "gather", added.length);
    trip.gathered = [...(trip.gathered || []), ...added];
    trip.totalLoot = [...(trip.totalLoot || []), ...added];
  }
  // 帐篷续轮（用户 m02471）：这一轮采完先别回家 —— 带了帐篷就在原地支起来，
  // 等 campMs() 之后直接开下一轮。能续几轮由 maxRounds() 卡住。
  const blocked = canCamp(w, trip);
  if (!blocked) {
    const ms = campMs(w);
    trip.round = (trip.round || 1) + 1;
    trip.phase = "camp";
    trip.camping = { startedAt: at, until: at + ms, ms };
    trip.returnAt = at + ms;
    trip.roundGathered = false;
    w.travel.current = trip;
    w.location = trip.place.label;
    event(
      events,
      "camped",
      { tripId: trip.id, round: trip.round, ms, until: at + ms },
      at,
    );
    return;
  }
  // 真的回家了：这趟的最后一次到站才拍照、留纪念品，
  // 不然续轮时每轮都会多出一张同一地点的照片。
  trip.phase = "returned";
  trip.returnedAt = at;
  trip.camping = null;
  if (!trip.photoScene) {
    trip.photoScene = freezeScene(
      trip,
      w.weather,
      w.recentScenes,
      Math.min(at, trip.returnAt),
    );
    w.recentScenes = [...w.recentScenes, trip.photoScene].slice(-5);
  }
  if (trip.souvenir) {
    const s = { ...trip.souvenir, tripId: trip.id, at };
    if (!w.souvenirs.some((x) => x.tripId === trip.id)) {
      w.souvenirs.push(s);
      bump(w, "souvenir", 1);
    }
  }
  w.travel.pending.push(trip);
  w.travel.current = null;
  try {
    const lootIds = Array.isArray(trip.totalLoot) ? trip.totalLoot : [];
    const matTag = (id) => material(id)?.[4] || [];
    fireTitleEvent(w, "tripEnd", {
      placeId: trip.place?.id,
      action: trip.place?.action,
      lootIds,
      lootCount: lootIds.length,
      fishCount: lootIds.filter((id) => matTag(id).includes("鱼")).length,
      enemyFights: trip._totalFights || 0,
      allLost: (trip._lostCount || 0) > 0 && (trip._wonCount || 0) === 0,
      weatherKind: w.weather?.kind,
      camped: false,
    }, at, events);
  } catch {}
  // 2026-11-23 用户 m11081：一趟结束 —— 按「趟」算的增益扣一次，封着没用掉的卷轴也清掉
  //（撕开时已经从成品库里扣了，留在这儿只会带到下一趟去，变成白送的一手）。
  const expired = consumeTrip(w);
  for (const b of expired) event(events, "buff_expired", { label: b.label }, at);
  if (w.scrollSpell) delete w.scrollSpell;
  w.travel.lastReturnedAt = at;
  w.travel.nextDecisionAt = at + 20 * 60000;
  w.location = trip.airship && trip.ownShip ? (w.airshipAboard = true, AIRSHIP_PLACE_ID) : "home";
  refillAtHome(w, events, at);
  w.activity = { name: "rest", startedAt: at, until: at + 20 * 60000 };
  event(events, "returned", { tripId: trip.id, place: trip.place.label }, at);
}
// 自动补货：冰箱低于 low 份时，按当天供应的菜补到 top 份（一次最多 max 份）。
// 不吃 feeding 记录 —— 那是「谁放进去的」，系统补的不该算成访客人情。
function autoRestock(w, now, events) {
  const state = w.autoRestock && typeof w.autoRestock === "object" ? w.autoRestock : {};
  if (!state.enabled) return;
  const total = stockTotal(w);
  if (total >= AUTO_RESTOCK.low) return;
  if (now - (Number(state.lastAt) || 0) < AUTO_RESTOCK.cooldownMs) return;
  const supply = dailySupply(now);
  const want = Math.min(AUTO_RESTOCK.max, Math.max(0, AUTO_RESTOCK.top - total));
  if (!want) return;
  // 先保命（gain===30 的主食），主食齐了才轮到汤饮。
  const order = [...supply.food].sort((a, b) => {
    const ga = MENU.find((x) => x[0] === a)?.[2] ?? 0;
    const gb = MENU.find((x) => x[0] === b)?.[2] ?? 0;
    return gb - ga || (w.stock[a] || 0) - (w.stock[b] || 0);
  });
  const added = [];
  for (const id of order) {
    if (added.length >= want) break;
    if ((w.stock[id] || 0) >= 2) continue; // 同一样别堆太多，冰箱要多样化
    w.stock[id] = (w.stock[id] || 0) + 1;
    added.push(id);
  }
  if (!added.length) return;
  w.autoRestock = {
    ...state,
    enabled: true,
    lastAt: now,
    lastItems: added,
  };
  event(events, "restocked", { items: added, automatic: true }, now);
}

export function settle(w, now, events) {
  // 怪物图鉴（用户 m04313）：老存档里没有 enemiesSeen，第一趟 settle 时从出勤历史里补一遍，
  // 不然她打了两个月的架，图鉴却整本都是「？」。
  if (!w.enemiesSeen || typeof w.enemiesSeen !== "object") w.enemiesSeen = {};
  // 据点（用户 m03131）：老存档没有 base 字段。读的地方都写了 `w.base || CITY.id`，
  // 但把存档本身补齐更干净，省得以后有人直接读 w.base 拿到 undefined。
  if (!w.base) w.base = CITY.id;
  if (!w.visitedCities || typeof w.visitedCities !== "object") w.visitedCities = {};
  // 工具栏（2026-11-18 用户 m02531 图2）：老存档的 backpack 里可能还留着已经删掉的
  // 小物（camera / map / blanket …，用户 m02471 那批只留了帐篷、干粮、便携锅）
  // 或者早就不在 goods 里的采集工具 uid。不清掉的话工具栏那 12 格会一直显示
  // 「认不出来的东西」，而且拿它去 backpack_set 会被判非法、整格都动不了。
  if (Array.isArray(w.backpack)) {
    const toolUids = new Set(
      (w.workshop?.goods || [])
        .filter((g) => recipe(g.recipeId)?.[5]?.slot === "tool")
        .map((g) => g.uid),
    );
    w.backpack = w.backpack.filter((id) => PACK.includes(id) || toolUids.has(id));
  }
  // HP / MP / SP（2026-11-16 用户 m14267）：老存档没有这三条，补成「满」。
  // 用 null 当「没写过」，不写死数值 —— 上限要靠装备算，settle 里算出来再填。
  if (w.hp === undefined) w.hp = null;
  if (w.mp === undefined) w.mp = null;
  if (w.sp === undefined) w.sp = null;
  if (!Object.keys(w.enemiesSeen).length && Array.isArray(w.travel?.history)) {
    for (const t of w.travel.history) {
      const list = Array.isArray(t.battles) ? t.battles : t.battle ? [t.battle] : [];
      for (const b of list) {
        if (b?.enemy && !w.enemiesSeen[b.enemy])
          w.enemiesSeen[b.enemy] = t.returnedAt || t.departedAt || 0;
      }
    }
  }
  // 用户 m05744 第 4 条：老存档补「遇见过的地方」与「击败次数」两本账 ——
  // 同样从出勤历史里回填一遍（只有见到了才算，赢了才计数）。
  if (!w.enemiesMet || typeof w.enemiesMet !== "object") w.enemiesMet = {};
  if (!w.enemiesBeaten || typeof w.enemiesBeaten !== "object") w.enemiesBeaten = {};
  if (!Object.keys(w.enemiesMet).length && Array.isArray(w.travel?.history)) {
    for (const t of w.travel.history) {
      const where = t.place?.label || t.destination || "";
      const list = Array.isArray(t.battles) ? t.battles : t.battle ? [t.battle] : [];
      for (const b of list) {
        if (!b?.enemy) continue;
        const arr = Array.isArray(w.enemiesMet[b.enemy]) ? w.enemiesMet[b.enemy] : [];
        if (where && !arr.includes(where)) {
          arr.push(where);
          w.enemiesMet[b.enemy] = arr;
        }
        if (b.outcome === "won")
          w.enemiesBeaten[b.enemy] = (Number(w.enemiesBeaten[b.enemy]) || 0) + 1;
      }
    }
  }
  const begin = Math.max(w.settledAt, now - 8 * 3600000);
  // 出门的精力消耗受「旅人靴」这类装备影响，只算一次，别每分钟重算。
  // 2026-11-23 用户 m09224 新天赋「夜行」：「夜行多耗的精力 −34%」，per 0.34。
  // 这里的 h 是每段时段的钟点，夜里（19:00~次日 5:00）那几段按比例减耗。
  const effNight = effects(w);
  const nightFree = Math.max(0, Math.min(0.6, Number(effNight.nightFree) || 0));
  const tripEnergy = 5 * effNight.energy;
  let cursor = begin;
  while (cursor < now) {
    let next = Math.min(now, cursor + 60000);
    const trip = w.travel.current;
    if (trip && trip.returnAt > cursor) next = Math.min(next, trip.returnAt);
    if (trip && trip.returnAt <= cursor) {
      arrive(w, events, trip.returnAt);
      continue;
    }
    const hours = (next - cursor) / 3600000,
      h = new Date(cursor + 28800000).getUTCHours();
    // 扎营（用户 m02471）：两轮之间在帐篷里歇着 —— 这时候不是「在外面跑」，
    // 精力按休息回（睡着的时段回得更快），饱食掉得也慢一点。
    const camping = !!trip && trip.phase === "camp";
    const manual = w.activity?.until > cursor;
    const sleep =
      !trip && (manual ? w.activity.name === "sleep" : h >= 23 || h < 7);
    const rest = !trip && (sleep || (w.activity?.name === "rest" && manual));
    w.hunger = clamp(w.hunger - (camping ? 1.5 : 3) * hours);
    // 「夜行」：夜里在外面跑，多耗的那份精力打折（只在 trip 分支生效，
    // 扎营/睡觉本来就是回的，不该被这条放大）。
    const nightNowHour = h >= 19 || h < 5;
    const tripDrain = trip && nightNowHour && nightFree > 0 ? -tripEnergy * (1 - nightFree) : -tripEnergy;
    w.energy = clamp(
      w.energy +
        (rest
          ? sleep
            ? 12
            : 6
          : camping
            ? h >= 23 || h < 7
              ? 12
              : 6
            : trip
              ? tripDrain
              : -2) * hours,
    );
    if (
      trip &&
      trip.food &&
      trip.food.id !== "none" &&
      !trip.food?.consumedAt &&
      next >= trip.departedAt + (trip.returnAt - trip.departedAt) * 0.5
    ) {
      trip.food.consumedAt = next;
      w.hunger = clamp(w.hunger + 30);
      event(
        events,
        "travel_meal",
        { tripId: trip.id, item: trip.food.id },
        next,
      );
    }
    if (
      !trip &&
      !sleep &&
      !(w.activity.manual && w.activity.until > cursor) &&
      w.hunger < 35
    ) {
      const food =
        MENU.find(([id, , gain]) => gain === 30 && w.stock[id] > 0) ||
        MENU.find(([id, , gain]) => gain >= 10 && w.stock[id] > 0);
      if (food) {
        consume(w, food[0], events, next, true);
        w.activity = {
          name: "eat",
          mealKind: food[2] === 30 ? "meal" : "drink",
          foodItem: food[0],
          startedAt: next,
          until: next + 18000,
          automatic: true,
        };
      }
    }
    // 自动补货：只在冰箱见底时补一点，补的是当天供应的菜。
    // 放在自动进食之后 —— 先让她吃现有的，吃不上了才轮到这里补。
    if (!trip && autoRestockOn(w)) {
      autoRestock(w, next, events);
    }
    if (trip && next >= trip.returnAt) arrive(w, events, trip.returnAt);
    cursor = next;
  }
  w.settledAt = Math.max(now, w.settledAt);
  // A trip that ended during a long offline gap is still returned immediately.
  if (w.travel.current?.returnAt <= now)
    arrive(w, events, w.travel.current.returnAt);
  if (w.travel.current) {
    w.location = w.travel.current.airship && w.travel.current.ownShip ? AIRSHIP_PLACE_ID : w.travel.current.place.label;
  } else if (w.airshipAboard && onOwnAirship(w)) {
    w.location = AIRSHIP_PLACE_ID;
  } else if (w.activity.until <= now) {
    const h = new Date(now + 28800000).getUTCHours();
    const sleep = h >= 23 || h < 7 || w.energy < 20;
    const stretch =
      !sleep && w.energy >= 45 && Math.floor(now / 300000) % 4 === 1;
    const wet =
      w.weather.available &&
      ["rain", "snow", "thunder"].includes(w.weather.kind);
    // 2026-11-16 用户 m14267：自动活动里不再「看书 / 哼歌」（这两个功能被摘掉了）。
    // 手里没活的时候她就是走到窗边站一会儿，或者干脆发呆。
    w.activity = {
      name: sleep
        ? "sleep"
        : w.energy < 45 || (stretch && wet)
          ? "rest"
          : stretch
            ? "walk"
            : "idle",
      startedAt: now,
      until: now + (sleep ? 30 : stretch && !wet ? 0.5 : 5) * 60000,
    };
  }
  // 2027-01-01 称号：每次 settle 兜底同步一次派生型/摸鱼天数称号（幂等，只给新解锁的推事件）
  try { syncTitles(w, now, events); } catch {}
}
// ── 出门采集 ─────────────────────────────────────────────
// 原来只有内部适配器能决定出游（travel_decision）。网页端也要能送她出去，
// 所以把这段逻辑抽出来：strict=false 保持原来的「条件不满足就安静返回」，
// strict=true 会抛中文原因，好让界面上能说清为什么出不去。
const nightHour = (now) => new Date(now + 28800000).getUTCHours();

// ── 帐篷续轮（用户 m02471）───────────────────────────
// 原话：「帐篷功能实装，到采集点后不用回来再去，只要带了帐篷就可以原地等待10min
// （每轮多少时间你给个算法）直接开始第二轮，原地等待时间可以吃干粮补充饱食度，
// 可以休息回复体力，也可以炼金，最多连续5次(或者按照炼金/战斗等级加成 基础2+炼金阶+战斗阶)」
//
// 等待时长的算法（10 分钟基准 ± 两处修正）：
//   基准 10 分钟 = 支帐篷、烧水、把这一轮的东西归拢好；
//   背包里有毯子（blanket）−2 分钟：铺上就能睡，收得快；
//   精力低于 40 再 +4 分钟：她那会儿是真的累，得缓一缓；
//   结果夹在 [6, 20] 分钟之间，免得极端值让一轮出行变成大半天。
export const CAMP_BASE_MS = 10 * 60000;
export const CAMP_MIN_MS = 6 * 60000;
export const CAMP_MAX_MS = 20 * 60000;
/** 一轮出行最多能在外面连着待几趟：基础 2 + 炼金阶 + 战斗阶，上限 5。 */
export function maxRounds(w) {
  const lv = ensureLevels(w);
  const raw =
    2 + tierOfLevel(lv.alchemy.level) + tierOfLevel(lv.battle.level);
  return Math.max(2, Math.min(5, raw));
}
/** 这一轮扎营要等多久。 */
export function campMs(w) {
  // 2026-11-17 用户 m03116 第 2 条：小毯子等九件小物整批删了，
  // 所以这里不再有「带了毯子少等 2 分钟」那一条。
  void w;
  let ms = CAMP_BASE_MS;
  if (w.energy < 40) ms += 4 * 60000;
  return Math.max(CAMP_MIN_MS, Math.min(CAMP_MAX_MS, ms));
}
/** 还能不能再续一轮：带帐篷、轮次没用完、人还站得住。 */
export function canCamp(w, trip = w.travel.current) {
  if (!trip || trip.isJob) return null;
  // 2026-11-22：帐篷现在也可能是炼出来的 gear_camp_tent（按 uid 记），见 bagHasCamp。
  const bagView = { backpack: trip.backpack || w.backpack || [], workshop: w.workshop };
  if (!bagHasCamp(bagView, "tent")) return "没带帐篷，只能收包回家";
  const round = trip.round || 1;
  const limit = trip.rounds || maxRounds(w);
  if (round >= limit) return "这一趟已经续到上限了，回家吧";
  if (w.energy < 15) return "她累得连帐篷都支不动了";
  if (w.hunger < 20) return "肚子空了，得先吃点东西";
  return null;
}
/** 此刻是不是正在扎营（两轮之间那段等待）。 */
export function campingNow(w, trip = w.travel.current) {
  if (!trip || trip.phase !== "camp" || !trip.camping) return null;
  return trip.camping;
}

function depart(w, d, now, events, strict = false) {
  // 2026-11-19 用户 m00448 第 3 条：「出门采集被拒只回一句『[地点/理由没写够，或刚回来太近]』，
  // 三个原因搅在一起，我得试两次才知道错在哪，提示分开写就好」。
  // 根因就在这个 fail：strict=false 时它**直接 return null**，连调用方都拿不到拒因，
  // 于是适配层只能靠「看人还在不在家」猜，最后糊成一句话。
  // 现在把真拒因写进 w.travel.lastRefusal，publicWorld 的 travel 段再吐出来，
  // 提示就能逐条分开说（顺带治了「网页端送出门能看到原因、鱼鱼那侧看不到」）。
  const fail = (msg) => {
    if (strict) throw Error(msg);
    w.travel.lastRefusal = {
      at: now,
      message: msg,
      destination: (d && d.destination) || null,
    };
    return null;
  };
  if (!d || d.action === "stay") return null;
  if (w.travel.current) return fail("她还在外面呢");
  // 「回来等 20 分钟才能再出门」按用户 m02471 取消了 —— 收完包就能走。
  if (w.activity.manual && w.activity.until > now)
    return fail("她正在忙手里的事");
  const place = PLACES.find((x) => x.id === d.destination);
  // 用户 m00448 第 3 条：这七条原来合并成一句「这次出行的说法不太对」，
  // 她只能靠反复试来定位。现在逐条给（每条都能照着改）。
  if (!place || !d.destination)
    return fail(
      d.destination
        ? `没有「${d.destination}」这个地方（能去的点看状态里的「地图上能去哪」）`
        : "没说去哪个地方",
    );
  // 2026-12-09（用户 m110459「已经删除的采集点没删干净」）：这些点是编辑器里从区域
  // 底图上删掉的高阶点（月沉神殿、镜渊、虚空织机…）。以前它们只在阶位上被顺手挡住，
  // 等本事练上去就会真让她走过去 —— 那是一条不存在于地图上的路。这里直接挡死。
  if (!isLiveSpot(place.id))
    return fail(`「${place.label}」这会儿去不了（那一带的路还没通）`);
  if (typeof d.reason !== "string" || d.reason.trim().length < 4)
    return fail("理由太短了（reason 至少 4 个字，说说为什么想去）");
  if (d.reason.length > 100) return fail("理由太长了（reason 最多 100 字）");
  if (typeof d.wish !== "string" || d.wish.length < 2)
    return fail("打算做什么没写（wish 至少 2 个字，比如「采点草药」）");
  if (d.wish.length > 80) return fail("打算做什么写太长了（wish 最多 80 字）");
  // 据点（用户 m03131）：「先要去城市才能去城市附近的采集点（就是换一个据点）」。
  // 所以出门只认当前据点这一带的点 —— 想去霜脊山，得先人到了霜脊关。
  if (!w.sandbox?.allMaps) {
    const base = w.base || CITY.id;
    const home = regionPlace(place.id)?.city || null;
    if (home && home !== base) {
      const nm = cityInfo(home)?.name || "那座城";
      const here = cityInfo(base)?.name || "这里";
      return fail(`这一带不归${here}管，得先到${nm}落脚`);
    }
  }
  // 区域准入（用户 m05495 拍板 9C）：能去的地点阶位 ≤ max(炼金阶, 战斗阶) + 1。
  // 一阶时只能去一阶和二阶图 —— 地下城 / 霜脊山 / 沉塔遗迹要等本事够了才开放。
  // 用两条线的较高阶，理由是「炼金强说明她见过的东西多，战斗强说明她打得动」。
  {
    const lv = ensureLevels(w);
    const myTier = Math.max(
      tierOfLevel(lv.alchemy.level),
      tierOfLevel(lv.battle.level),
    );
    const needTier = place.tier || 1;
    if (!w.sandbox?.allMaps && needTier > myTier + 1) {
      // 门槛是「阶位 ≥ needTier-1 才放行」（上面那句判据），所以差的那一阶是
      // needTier-1 —— 以前这里报的是 tierMinLevel(needTier)，凭空多要 20 级
      // （三阶图 Lv20 就能进，却写着「Lv40」）。2026-12-13 修。
      const gateTier = Math.max(1, needTier - 1);
      const needLevel = tierMinLevel(gateTier);
      return fail(
        `这一带现在进不去，她本事还不够（得练到${TIER_LABEL[gateTier] || gateTier + " 阶"} · Lv${needLevel}）`,
      );
    }
  }
  if (w.energy < 25) return fail("她太累了，先让她歇会儿");
  if (w.hunger < 30) return fail("她饿了，先喂点东西");
  if (/被.{0,8}(丢|安排|扔)|系统.{0,8}(分配|安排)/.test(d.reason + d.wish))
    return fail("换个说法吧");
  // 夜市只在 19:00~23:00 开放；白天不能去夜市，晚上也不去白天的地方。
  // 戴着提灯（矿工灯 / 星辉提灯）的话，夜里也能去普通地方 —— 2026-11-09 用户 m12050
  // 指出提灯的「夜里也看得清路」原来是空效果，这里补上。
  const nightNow = !w.sandbox?.allMaps && nightHour(now) >= 19 && nightHour(now) < 23;
  const lamp = effects(w).night;
  if (!w.sandbox?.allMaps && place.nightOk && !nightNow) return fail("星落滩要等天黑");
  if (!w.sandbox?.allMaps && !place.nightOk && nightNow && !lamp)
    return fail("太晚了，明天再去吧（戴着提灯倒是能走）");
  if (w.weather.available && w.weather.kind === "thunder" && place.min >= 45)
    return fail("打雷了，今天先别走远");
  const packed =
    place.min >= 45
      ? MENU.find(([id, , gain]) => gain === 30 && w.stock[id] > 0)
      : null;
  if (place.min >= 45 && !packed) return fail("走这么远得给她带份饭");
  // 长路线（最久能走到 90 分钟以上）当天回不来歇脚，得带露营套装与干粮。
  const longTrip = place.max >= 90;
  // 2027-01-01 sim-life：travel_decision 走这段时模型不会先手动背包，若背包里恰好缺帐篷/干粮
  // 会被连续拒 47 次。家里柜子里有帐篷/干粮且背包有空位时自动塞进去。
  if (longTrip && (!bagHasCamp(w, "tent") || !bagHasCamp(w, "ration"))) {
    const autoBag = Array.isArray(w.backpack) ? w.backpack.slice() : [];
    if (!bagHasCamp(w, "tent") && autoBag.length < 12 && !autoBag.includes("tent")) autoBag.push("tent");
    if (!bagHasCamp(w, "ration") && autoBag.length < 12 && !autoBag.includes("ration")) autoBag.push("ration");
    const saved = w.backpack;
    w.backpack = autoBag;
    const okTent = bagHasCamp(w, "tent"), okRation = bagHasCamp(w, "ration");
    if (okTent && okRation) {
      // 校验通过则保留新背包（下面 depart 会拷贝 w.backpack）
    } else {
      w.backpack = saved;
    }
  }
  if (longTrip && !bagHasCamp(w, "tent"))
    return fail("这条路得带上露营套装");
  if (longTrip && !bagHasCamp(w, "ration"))
    return fail("这条路得揣一份干粮");
  if (packed) w.stock[packed[0]]--;
  const id = randomUUID(),
    backpack = [...w.backpack];
  // 2026-11-17 用户 m03116 第 2 条：雨伞已删（九件小物「A 全删」），
  // 原来「下雨自动往包里塞一把伞」那条也一并去掉 —— 雨天不再改背包。
  const eff = effects(w);
  // 2026-11-23 用户 m09224「熟路」备注「必须去过一次」：行程 −20% 只在走过的地方生效。
  // 判据用 `w.travel.history` 里有没有这个地点的记录（去过一次就算熟）；
  // 没去过就把天赋那 20% 抵掉（`duration` 本身是负数，加回绝对值）。
  const wentBefore = Array.isArray(w.travel.history)
    ? w.travel.history.some((x) => x.place?.id === place.id)
    : false;
  const routeMul = wentBefore
    ? eff.duration
    : Math.min(1.15, eff.duration + Math.abs(Number(eff.talent?.duration) || 0));
  const duration = Math.round(
    (place.min + Math.floor(Math.random() * (place.max - place.min + 1))) * 60000 * routeMul,
  );
  const trip = {
    id,
    phase: "away",
    place,
    intent: {
      reason: d.reason,
      wish: d.wish,
      action: "go",
      destination: place.id,
      prepared: backpack,
    },
    backpack,
    food: packed ? { id: packed[0], label: packed[1] } : { id: "none", label: "没有带饭" },
    departedAt: now,
    returnAt: now + duration,
    // 帐篷续轮（用户 m02471）：round 是第几趟，rounds 是这一趟最多能连几轮。
    round: 1,
    rounds: maxRounds(w),
    camping: null,
    totalLoot: [],
    note: "",
    photo: { status: "pending", attempts: 0 },
    share: {},
    souvenir: null,
    // 2026-11-23 用户 m11081：出门前撕开的卷轴封的那一手战术跟着这一趟走
    //（撕开时写的是 w.scrollSpell，出门时快照到 trip 上，收队后清掉）。
    scrollSpell: w.scrollSpell ? { ...w.scrollSpell } : null,
    scrollUsed: false,
  };
  // 纪念品改成按地点自带的 souvenir 表挑，不再写死一串厦门地名的 if-else。
  const pool = place.souvenir || [];
  if (pool.length && Math.random() < 0.65) {
    const [sid, label] = pool[Math.floor(Math.random() * pool.length)];
    trip.souvenir = { id: sid, label };
  }
  trip.note = departureNote(trip, w.travel.recentNotes || []);
  w.travel.recentNotes = [...(w.travel.recentNotes || []), trip.note].slice(-20);
  w.travel.current = trip;
  // 成就计数（2026-11-24 重做）：出门一趟记一次。
  // 不能用 travel.history.length —— 那个只留最近 80 条，成就进度会「倒退」。
  bump(w, "trip", 1);
  // 2026-11-24 用户 m00360：「每采集点去一遍」。出门这一刻就算去过 ——
  // 成就要考察的是「她去过南方海角这几处地方」，不是「每趟都平安回来」。
  // 赶路那趟的 place.id 是 "route:<城>"，不是采集点，这里排掉，免得把它也记成足迹。
  if (place.id && !String(place.id).startsWith("route:")) {
    visitAchievement(w, "spots", place.id);
    // 任务系统（2026-11-24 用户排队消息 #e0b58f88）：到了采集点就算「人在这儿」，
    // 顺手看看有没有随机任务在这片地方触发（走失的孩子 / 丢的东西 / 打怪掉落）。
    const where = { kind: "spot", spot: place.id };
    noteHere(w, where, now);
    triggerTasksAt(w, where, now);
  }
  // 真出了门就把上次的拒因清掉，别让过期的话一直挂在那儿。
  delete w.travel.lastRefusal;
  w.location = place.label;
  event(events, "departed", { tripId: id, intent: trip.intent }, now);
  try { fireTitleEvent(w, "tripStart", { placeId: place.id, action: place.action, weatherKind: w.weather?.kind }, now, events); } catch {}
  return trip;
}

export function apply(w, command, actor, now, events) {
  if (w.sandbox?.allMaps && command.type === "gather_go") {
    const pid = String(command.args?.destination || "");
    const targetPlace = PLACES.find((p) => p.id === pid);
    const ownerCity = targetPlace ? regionPlace(pid)?.city : null;
    if (targetPlace && isLiveSpot(pid) && ownerCity && ownerCity !== (w.base || CITY.id)) {
      w.base = ownerCity; w.location = "home"; w.travel.current = null; w.visitedCities[ownerCity] = true;
    }
  }
  if (w.sandbox?.allMaps && command.type === "travel_city") {
    const target = String(command.args?.cityId || command.args?.city || "");
    if (CITY_IDS.includes(target)) {
      w.base = target; w.location = "home"; w.travel.current = null;
      w.visitedCities[target] = true;
      event(events, "city_arrived", { city: target, label: cityInfo(target)?.name || target, sandbox: true }, now);
      return;
    }
  }
  const { type, args = {} } = command;
  if (type === "pet_interact") {
    if (
      w.travel.current ||
      ["sleep", "eat", "tea"].includes(w.activity.name) ||
      now < (w.petTapReadyAt || 0)
    )
      return;
    const roll = Math.random();
    const kind =
      roll < 0.35
        ? "headpat"
        : roll < 0.55 &&
            w.energy >= 35 &&
            (w.mood.value ?? 60) >= 60 &&
            !["有点低落", "有点烦"].includes(w.mood.label)
          ? "spin"
          : null;
    w.petTapReadyAt = now + (kind ? 12000 : 3000);
    if (kind) {
      w.petReaction = {
        id: randomUUID(),
        kind,
        startedAt: now,
        until: now + (kind === "headpat" ? 2200 : 1400),
      };
      event(events, "pet_reacted", { kind }, now);
    }
  } else if (type === "restock") {
    if (!MENU.some((x) => x[0] === args.item)) throw Error("没有这种食物");
    if (args.menuDay !== undefined) {
      const today = dailySupply(now);
      if (args.menuDay !== today.day)
        throw Error("今日菜单已更新，请刷新后再选");
      if (!today.food.includes(args.item)) throw Error("今天没有供应这道菜");
    }
    if (Object.values(w.stock).reduce((a, b) => a + b, 0) >= 12)
      throw Error("冰箱已经放满啦");
    w.stock[args.item] = (w.stock[args.item] || 0) + 1;
    w.feeding.push({
      id: command.requestId,
      at: now,
      item: args.item,
      actor: {
        type: actor.verifiedQQ ? "verified" : "guest",
        ...(actor.verifiedQQ
          ? { qq: actor.verifiedQQ }
          : { visitor: actor.id }),
      },
    });
    event(
      events,
      "restocked",
      { item: args.item, actor: actor.verifiedQQ ? "verified" : "guest" },
      now,
    );
  } else if (type === "auto_restock") {
    // 开关本身不算「放食物」，谁都能点；真正补东西只在 settle 里按时钟走。
    if (typeof args.enabled !== "boolean") throw Error("开关状态无效");
    const prev =
      w.autoRestock && typeof w.autoRestock === "object" ? w.autoRestock : {};
    w.autoRestock = {
      ...prev,
      enabled: args.enabled,
      // 打开时重置冷却，否则刚打开会因为很久以前的时间戳立刻补一次
      lastAt: args.enabled ? 0 : Number(prev.lastAt) || 0,
    };
    event(events, "auto_restock", { enabled: args.enabled }, now);
  } else if (type === "backpack_set") {
    // 2026-11-17 用户 m03116 第 2 条：「Top工具类型和装备按钮相互切换，工具栏10格，
    // 把背包合并进去，只留炼金套装/露营套装/旅行干粮（加上配方）采集工具全部放这边」
    // ⇒ 这十格现在混放两类东西：
    //   ① 三件常备（露营套装 / 干粮 / 便携锅，id 直接是 catalog 里的字符串）
    //   ② 采集工具的成品（effect.slot === "tool" 的那 15 件 gear，按 uid 记）
    // 老存档里 backpack 只有第 ① 类，所以老值不会被这一条判非法。
    const toolUids = new Set(
      (w.workshop?.goods || [])
        .filter((g) => recipe(g.recipeId)?.[5]?.slot === "tool")
        .map((g) => g.uid),
    );
    const ok = (id) => PACK.includes(id) || toolUids.has(id);
    // 2026-12-23 鱼鱼反馈 fb:mxzux3en：原来四种原因（不是数组/超件数/重复/uid 失效）
    // 共用一句「工具栏最多 12 件」，查问题时会被带到沟里。这里分开报。
    if (!Array.isArray(args.items)) throw Error("工具栏列表的格式不对，刷新一下再试");
    if (new Set(args.items).size !== args.items.length)
      throw Error("工具栏里放了重复的东西，每件只能占一格");
    // 先看件数（件数超了说「超了」，别把多余的当成「已失效」）
    if (args.items.length > PACK_MAX)
      throw Error("工具栏最多放 " + PACK_MAX + " 件，现在选了 " + args.items.length + " 件");
    const gone = args.items.filter((x) => !ok(x));
    if (gone.length)
      throw Error(
        "这几件已经不在你的成品里了（可能已经装到别处，或者已经用掉）：" + gone.join("、"),
      );
    if (args.menuDay !== undefined) {
      const today = dailySupply(now);
      if (args.menuDay !== today.day)
        throw Error("今天的小物已更新，请刷新后再选");
      if (
        args.items.some(
          (id) =>
            PACK.includes(id) &&
            !today.gear.includes(id) &&
            !w.backpack.includes(id),
        )
      )
        throw Error("这件小物今天没有供应");
    }
    if (w.travel.current) throw Error("出门后不能修改随身背包");
    w.backpack = [...args.items];
    event(events, "backpack_changed", {}, now);
    try { fireTitleEvent(w, "sleepOrRest", { dayKey: dayKey(now) }, now, events); } catch {}
  } else if (type === "furniture") {
    // 2026-11-16 用户 m14267：去掉「关灯」，只留窗帘。
    // 老存档里 furnishings.lightOn 还留着，但不让动 —— 房间按「一直亮着」渲染。
    if (!["curtainClosed"].includes(args.key) || typeof args.value !== "boolean")
      throw Error("家具设置无效");
    w.furnishings[args.key] = args.value;
    event(events, "furniture_changed", args, now);
  } else if (type === "title_wear") {
    const r = wearTitle(w, args.id == null ? "" : String(args.id), now, { ignoreCooldown: !!args.ignoreCooldown });
    event(events, "title_worn", { id: w.titles?.worn || "", prefix: "" }, now);
    return r;
  } else if (type === "activity") {
    const aboard = onOwnAirship(w);
    if (w.travel.current && !aboard) throw Error("她还在外面");
    // 2026-11-16 用户 m14267：去掉「看书」和「哼歌」两个动作条按钮 ——
    // 留着入口但没有按钮，等于让她永远点不到，不如一起摘掉。
    const allowedNames = aboard
      ? ["walk", "sleep", "wake", "rest", "eat", "tea", "idle"]
      : ["walk", "sleep", "wake", "rest", "eat", "tea", "idle", "train"];
    if (!allowedNames.includes(args.name)) throw Error("动作无效");
    let mealKind, foodItem;
    if (["eat", "tea"].includes(args.name)) {
      const wanted = args.item ? MENU.find(([id]) => id === args.item && w.stock[id] > 0) : null;
      const food = wanted || (
        (args.name === "eat" &&
          MENU.find(([id, , gain]) => gain === 30 && w.stock[id] > 0)) ||
        MENU.find(
          ([id, , gain]) =>
            w.stock[id] > 0 && (args.name === "eat" ? gain >= 10 : gain < 10),
        )
      );
      if (!food) throw Error("冰箱里没有合适的食物");
      mealKind = food[2] === 30 ? "meal" : "drink";
      foodItem = food[0];
      consume(w, food[0], events, now);
    }
    w.activity = {
      name: args.name === "wake" ? "idle" : args.name,
      ...(mealKind ? { mealKind, foodItem } : {}),
      startedAt: now,
      until:
        args.name === "sleep" &&
        (new Date(now + 28800000).getUTCHours() >= 19 ||
          new Date(now + 28800000).getUTCHours() < 7)
          ? Date.parse(
              new Date(now + 28800000).toISOString().slice(0, 10) +
                "T07:00:00+08:00",
            ) + (new Date(now + 28800000).getUTCHours() >= 19 ? 86400000 : 0)
          : now +
            (args.name === "sleep"
              ? 30 * 60000
              : args.name === "train"
                ? 10 * 60000
                : 30000),
      manual: true,
    };
    delete w.petReaction;
    event(events, "activity_started", { name: args.name }, now);
  } else if (type === "travel_decision") {
    if (!actor.system) throw Error("仅内部意愿适配器可决定出游");
    w.travel.nextDecisionAt = now + 30 * 60000;
    // 适配器这条路保持「条件不满足就安静返回」，别让时钟逻辑抛错。
    depart(w, args.intent, now, events, false);
  } else if (type === "gather_go") {
    // 网页端手动送她出门：条件不满足时抛中文原因，界面能直接显示。
    if (w.travel.current) throw Error("她还在外面呢");
    const place = PLACES.find((x) => x.id === args.destination);
    if (!place) throw Error("没有这个地方");
    const wish = typeof args.wish === "string" ? args.wish.trim() : "";
    const plan = GATHER_PLAN[place.action] || GATHER_PLAN.herb;
    depart(
      w,
      {
        action: "go",
        destination: place.id,
        reason: "想去" + place.label + plan.reason,
        wish: wish.slice(0, 80) || plan.wish,
      },
      now,
      events,
      true,
    );
  } else if (type === "camp") {
    // 扎营（用户 m02471）：两轮之间在帐篷里能做的事 —— 歇着回体力、吃干粮补饱食、
    // 或者干脆早点收帐篷直接开下一轮。
    const trip = w.travel.current;
    if (!trip || trip.phase !== "camp" || !trip.camping)
      throw Error("她现在没在扎营");
    const act = String(args.action || "");
    if (act === "rest") {
      // 多歇一会儿：回 10 点精力，代价是把这一轮扎营时间再拉长一点。
      const add = 8 * 60000;
      trip.camping.until += add;
      trip.returnAt = trip.camping.until;
      w.energy = clamp(w.energy + 10);
      event(events, "camp_rest", { tripId: trip.id, ms: add }, now);
    } else if (act === "meal") {
      // 吃干粮：背包里得有干粮（老存档的字符串 id，或者炼出来的 gear_camp_ration），
      // 每次扎营最多补一次。
      if (!bagHasCamp({ backpack: trip.backpack || [], workshop: w.workshop }, "ration"))
        throw Error("包里没有干粮");
      if (trip.camping.meals >= 1) throw Error("这一顿吃过了，下一轮再说");
      trip.camping.meals = (trip.camping.meals || 0) + 1;
      w.hunger = clamp(w.hunger + 30);
      event(events, "camp_meal", { tripId: trip.id }, now);
    } else if (act === "now") {
      // 提前收帐篷：把等待砍到 0，立刻开下一轮。
      trip.camping.until = now;
      trip.returnAt = now;
      event(events, "camp_break", { tripId: trip.id }, now);
      arrive(w, events, now);
    } else {
      throw Error("扎营里没有这个动作");
    }
  } else if (type === "city_visit") {
    // 城里逛逛（用户 m10638）：点一个地点 → 记一次到访 → 当天的随机事件只领一次。
    // 用户 m19856：能进的建筑（军营/旅社/公会…）原来直接 `throw`「这里要直接进去，不是逛」，
    // 于是事件正好落在这类建筑上时永远触发不了。现在放行 —— 进去之前前端会先走一遍
    // city_visit，把事件结掉，再切房间。
    // 据点化（用户 m03131）：逛的是当前据点那座城，不是萨林。
    const base = w.base || CITY.id;
    const place = cityPlaceOf(base, args.place);
    const salinExtra = base === "salin" ? salinDistrictsSnapshot("salin", w, now)?.zones?.flatMap((z) => z.places || []).find((x) => x.id === String(args.place || "")) : null;
    if (!place && !salinExtra) throw Error(`${cityInfo(base)?.name || "这座城"}里没有这个地方`);
    if (!place && salinExtra) {
      const pid = salinExtra.id;
      w.city = w.city && typeof w.city === "object" ? w.city : { visits: {}, claimed: {} };
      w.city.visits[pid] = (w.city.visits[pid] || 0) + 1;
      visitAchievement(w, "places", `${base}:${pid}`);
      const { text } = { text: salinExtra.desc };
      event(events, "city_visit", { place: pid, label: salinExtra.label, hit: true, text }, now);
      return;
    }
    const day = dayKey(now);
    if (!w.city || typeof w.city !== "object") w.city = { visits: {}, claimed: {} };
    if (!w.city.claimed || typeof w.city.claimed !== "object") w.city.claimed = {};
    const s = ensureWorkshop(w);
    w.city.visits[place.id] = (w.city.visits[place.id] || 0) + 1;
    bump(w, "cityVisit", 1);
    // 2026-11-24 用户 m00360：「每城/每处/每采集点去一遍」。
    // 足迹按「去没去过」算，不按次数 —— 逛十次同一个酒馆不该顶掉另外九个地方。
    // 键里必须带城：八城各有自己的「旅社 / 公会」，不带上城的 id 会全撞成一条。
    visitAchievement(w, "places", `${base}:${place.id}`);
    visitAchievement(w, "cities", base);
    // 任务系统（2026-11-24 用户 #e0b58f88）：「任务不能直接点完成，需要去某个地点」。
    // 逛到这里就把「人在哪」记下（交付只认这个），再看有没有任务在这儿触发。
    {
      const where = { kind: "place", city: base, place: place.id };
      noteHere(w, where, now);
      triggerTasksAt(w, where, now);
      try { fireTitleEvent(w, "cityVisit", { placeId: place.id, hit: false }, now, events); } catch {}
    }

    // 事件按城算：每座城每天 2~3 桩事，各在各自的地点（用户 m19856）。
    // claimed 的 key 带上城 + 地点，同一天不同地点各能领一次。
    const claimKey = `${base}:${day}:${place.id}`;
    const todays = cityEventsFor(day, base);
    const ev = todays.find((x) => x.placeId === place.id) || null;
    // 随机事件「可以获取高一级的物品」（用户 m02685）：把奖励里的一件换成
    // 比当前炼金阶位高一阶的料。等级越高，城里能捡到的东西也越好。
    if (ev && ev.kind === "item") {
      ev.items = eventItemsFor(day, tierOfLevel(ensureLevels(w).alchemy.level), base, place.id);
    }
    // 事件是「今天在这一带发生」的，只有去对了地方才遇得上。
    const hit = !!ev && !w.city.claimed[claimKey];
    let gained = [];
    if (hit && ev.kind === "item") {
      gained = ev.items.map((x) => addMaterials(w, [[x.id, x.count]], events, now)[0] || "").filter(Boolean);
      w.city.claimed[claimKey] = place.id;
      // 用户 m13588「种子可以…随机事件…获得」：城里的热闹有概率顺手捞到一包种子。
      // 只在「物品类事件」里给，且同一处一天只触发一次（claimKey 已经用完）。
      if (((hashDigits("seed:" + day) % 100) < 45)) {
        const seedId = seedForDay(day);
        const gd = ensureGarden(w);
        gd.seeds[seedId] = (gd.seeds[seedId] || 0) + 1;
        event(events, "garden_seed_gained", { seed: seedId, label: gardenSeedLabel(seedId), from: "city" }, now);
      }
    } else if (hit) {
      // 看热闹（用户 m02132 原话）：「不要就看过了就行了，要有点内容，比如看到两只狗打架，
      // 心情+2，或者捡到5块钱心情+1，或者获取素材等等，直接随机生成一些小故事什么的，
      // 比如吃了小吃饱食度+5类似这样的随机事件才有意思」。
      // ⇒ 领的时候真的掷一段小故事，故事里带具体好处；那一段也存进存档，
      //   详情页在「已看过」状态下照样显示（原来那儿是一块空白）。
      const tale = rollTale(place.kind);
      const gain = tale.gain || {};
      // 素材走 addMaterials，跟采集/后院同一条入库线（同一样最多 99 份、图鉴累计也记上）。
      if (gain.items && gain.items.length) {
        gained = addMaterials(w, gain.items, events, now);
      }
      if (gain.gold) s.gold = Math.max(0, (Number(s.gold) || 0) + gain.gold);
      if (gain.hunger) w.hunger = clamp(w.hunger + gain.hunger);
      if (gain.energy) w.energy = clamp(w.energy + gain.energy);
      if (gain.mood) {
        w.mood = {
          value: clamp((w.mood?.value ?? 60) + gain.mood),
          label: gain.mood >= 3 ? "松快" : (w.mood?.label || "平常"),
        };
      }
      const taleRec = {
        id: tale.id,
        text: tale.text,
        effectText: tale.effectText,
        gained,
        at: now,
      };
      if (!w.city.tales || typeof w.city.tales !== "object") w.city.tales = {};
      w.city.tales[claimKey] = taleRec;
      bump(w, "cityTale", 1);
      if (!w.souvenirs.some((s) => s.cityDay === claimKey)) {
        w.souvenirs.push({
          id: randomUUID(),
          cityDay: claimKey,
          label: ev.title,
          where: place.label,
          note: tale.text,
          at: now,
        });
        bump(w, "souvenir", 1);
      }
      w.city.claimed[claimKey] = place.id;
      event(events, "city_tale", { place: place.id, tale: tale.id, gain, gained }, now);
    }
    event(events, "city_visit", { place: place.id, label: place.label, hit, gained }, now);
  } else if (type === "city_npc_talk") {
    if ((w.base || CITY.id) !== "salin") throw Error("这些居民住在萨林");
    const got = talkToSalinNpc(w, String(args.npcId || ""), now);
    event(events, "city_npc_talk", { npcId: got.npc.id, name: got.npc.name, role: got.npc.role, portrait: got.npc.portrait, text: got.text, talkCount: got.talkCount, residentEvent: got.residentEvent ? { id: got.residentEvent.id, text: got.residentEvent.text } : null }, now);
    if (got.chainDone) {
      w.mood = { value: clamp((w.mood?.value ?? 60) + 4), label: "松快" };
      addMaterials(w, [["shell1", 2]], events, now);
      event(events, "salin_chain_done", { mood: 4, materials: ["shell1"] }, now);
    }
    if (got.event) {
      const tale = claimSalinEvent(w, got.event.id, now);
      const gain = tale.effect || {};
      if (gain.mood) w.mood = { value: clamp((w.mood?.value ?? 60) + gain.mood), label: gain.mood >= 3 ? "松快" : (w.mood?.label || "平常") };
      if (gain.hunger) w.hunger = clamp(w.hunger + gain.hunger);
      if (gain.material?.length) addMaterials(w, gain.material.map((x) => [x.id, x.count]), events, now);
      event(events, "salin_resident_event", { id: tale.id, text: tale.text, effect: gain }, now);
    }
  } else if (type === "salin_event") {
    if ((w.base || CITY.id) !== "salin") throw Error("这件小事发生在萨林");
    const tale = claimSalinEvent(w, String(args.eventId || ""), now), gain = tale.effect || {};
    if (gain.mood) w.mood = { value: clamp((w.mood?.value ?? 60) + gain.mood), label: gain.mood >= 3 ? "松快" : (w.mood?.label || "平常") };
    if (gain.hunger) w.hunger = clamp(w.hunger + gain.hunger);
    if (gain.energy) w.energy = clamp(w.energy + gain.energy);
    if (gain.material?.length) addMaterials(w, gain.material.map((x) => [x.id, x.count]), events, now);
    event(events, "salin_event", { id: tale.id, text: tale.text, effect: gain }, now);
    bump(w, "cityTale", 1);
    try { fireTitleEvent(w, "cityVisit", { placeId: tale.placeId, hit: true }, now, events); } catch {}
  } else if (type === "airship_act") {
    // 飞空艇船上动作（2026-12-30 拍板 1A~5A）
    const act = String(args.act || "");
    if (act === "board") {
      if (!hasOwnAirship(w)) throw Error("还没造出自己的飞空艇（八件套炼成后才能上船）");
      if (w.travel.current) throw Error("她还在外面呢，先回来再上船");
      const base = w.base || CITY.id;
      if (!cityHasAirship(base)) throw Error("这座城没有飞空艇码头，停不了自己的飞空艇");
      w.airshipAboard = true;
      w.location = AIRSHIP_PLACE_ID;
      event(events, "airship_board", { city: base }, now);
    } else if (act === "leave") {
      if (w.travel.current) throw Error("飞在天上呢，得下船靠港之后才能下去");
      w.airshipAboard = false;
      w.location = "home";
      event(events, "airship_leave", { city: w.base || CITY.id }, now);
    } else if (act === "sleep") {
      if (!onOwnAirship(w)) throw Error("得先登上自己的飞空艇才能进卧室睡觉");
      if (w.energy >= 98) throw Error("她精神得很，不用睡");
      // 船上卧室睡一觉：回精力 42，饱食 -8，心情 +6；短时间（30 分钟游戏活动）
      w.energy = clamp(w.energy + 42);
      w.hunger = clamp(w.hunger - 8);
      w.mood = { value: clamp((w.mood?.value ?? 60) + 6), label: "松快" };
      w.activity = { name: "sleep", startedAt: now, until: now + 30 * 60000, manual: true };
      event(events, "airship_sleep", {}, now);
    } else if (act === "stroll") {
      // 纯介绍景观位「去逛逛」：每个景观位每天一次小故事（掷 tale，带心情/饱食/金币/小素材）
      const spot = airshipSpotOf(args.spotId);
      if (!spot || spot.kind !== "sight") throw Error("这里没有可逛的景观位");
      if (!onOwnAirship(w)) throw Error("得先登上自己的飞空艇");
      if (!w.airshipStroll || typeof w.airshipStroll !== "object") w.airshipStroll = {};
      const key = `${dayKey(now)}:${spot.id}`;
      const prev = w.airshipStroll[key];
      if (prev) return { ok: true, already: true, text: prev.text, effectText: prev.effectText };
      const tale = rollAirshipTale();
      const gain = tale.gain || {};
      const s = ensureWorkshop(w);
      const gained = gain.items?.length ? addMaterials(w, gain.items, events, now) : [];
      if (gain.gold) s.gold = Math.max(0, (Number(s.gold) || 0) + gain.gold);
      if (gain.hunger) w.hunger = clamp(w.hunger + gain.hunger);
      if (gain.energy) w.energy = clamp(w.energy + gain.energy);
      if (gain.mood) w.mood = { value: clamp((w.mood?.value ?? 60) + gain.mood), label: gain.mood >= 3 ? "松快" : (w.mood?.label || "平常") };
      const effectParts = [];
      if (gain.mood) effectParts.push(`心情 ${gain.mood > 0 ? "+" : ""}${gain.mood}`);
      if (gain.hunger) effectParts.push(`饱食 ${gain.hunger > 0 ? "+" : ""}${gain.hunger}`);
      if (gain.energy) effectParts.push(`精力 ${gain.energy > 0 ? "+" : ""}${gain.energy}`);
      if (gain.gold) effectParts.push(`金币 +${gain.gold}`);
      if (gained.length) effectParts.push(`素材 +${gained.length} 份`);
      const effectText = effectParts.join(" · ");
      w.airshipStroll[key] = { text: tale.text, effectText, gained, at: now, spot: spot.id };
      event(events, "airship_stroll", { spot: spot.id, text: tale.text, gain }, now);
      return { ok: true, text: tale.text, effectText, gained };
    } else if (act === "inspect_engine" || act === "deck_rest" || act === "lookout") {
      if (!onOwnAirship(w)) throw Error("得先登上自己的飞空艇");
      if (!w.airshipAct || typeof w.airshipAct !== "object") w.airshipAct = {};
      const day = dayKey(now);
      if (w.airshipAct.day === day && w.airshipAct.kind === act) throw Error("今天已经在船上做过这件事了，明天再来吧");
      w.airshipAct = { day, kind: act };
      if (act === "inspect_engine") {
        w.energy = clamp(w.energy + 5);
        event(events, "airship_engine_check", { mood: 2 }, now);
      } else if (act === "deck_rest") {
        w.mood = { value: clamp((w.mood?.value ?? 60) + 5), label: "松快" };
        event(events, "airship_deck_rest", { mood: 5 }, now);
      } else {
        w.mood = { value: clamp((w.mood?.value ?? 60) + 4), label: "松快" };
        event(events, "airship_lookout", { mood: 4 }, now);
      }
      return { ok: true, mood: w.mood.value, energy: w.energy };
    } else {
      throw Error("未知的飞空艇操作");
    }
  } else if (type === "inn") {
    // 旅社（用户 m03131）：「新城市加上新的功能旅社，可以直接在另一个城市过夜和休息…
    // 可以吃饭，住宿每天 100 块」。在旅社里过夜会把「今天」记账，跨天自然失效。
    const base = w.base || CITY.id;
    const info = cityInfo(base) || CITY;
    if (w.travel.current) throw Error("她还在外面呢，先回来再进旅社");
    const s = ensureWorkshop(w);
    const day = dayKey(now);
    if (!w.inn || typeof w.inn !== "object") w.inn = { day: null, city: null, restedAt: 0 };
    const act = String(args.action || "sleep");
    // 2026-11-23 用户 m09224 新天赋「休息」：「在旅社休息效果提升50%」⇒ 过夜与歇脚
    // 回的精力量都按 (1 + innRest) 放大。心情那点也一起放大，幅度小、不影响平衡。
    const innRest = Math.max(0, Number(effects(w).innRest) || 0);
    if (act === "sleep") {
      // 过夜：2026-11-11 拍板 21 起不要钱了（原来 100 金计算太麻烦）。
      // 仍然「一天只能住一次」，否则她能在旅社反复刷精力。
      if (w.inn.day === day && w.inn.city === base)
        throw Error("今天已经在这儿住过了");
      const cost = INN_STAY_COST;
      w.inn = { day, city: base, restedAt: now };
      w.energy = clamp(w.energy + Math.round(50 * (1 + innRest)));
      w.hunger = clamp(w.hunger - 12);
      w.mood = { value: clamp((w.mood?.value ?? 60) + Math.round(10 * (1 + innRest))), label: "松快" };
      w.activity = { name: "sleep", startedAt: now, until: now + 8 * 3600000, automatic: true };
      // 空间锚点（用户 m04168 / 拍板 6）：在旅社住过一晚，吊坠就记住这座城。
      // 以前 visitedCities 只在「跨城赶路到达」时写，玩家走短途到新城就永远记不上。
      if (!w.visitedCities || typeof w.visitedCities !== "object") w.visitedCities = {};
      w.visitedCities[base] = true;
      event(events, "inn_stay", { city: base, label: info.name, cost }, now);
    } else if (act === "rest") {
      // 只歇一会儿：不花钱，回一点力气，占半小时。
      if (w.energy >= 98) throw Error("她精神得很，不用歇");
      w.energy = clamp(w.energy + Math.round(18 * (1 + innRest)));
      // 2026-11-19 任务包 8：文艺类（音乐/作曲/文学/占卜）接在这里 ——
      // 歇着的时候能弹两句、写两笔、摆个牌阵，心情回得比干歇多一点。
      const restMoodBonus = Math.round(Number(effects(w).restMood) || 0);
      w.mood = { value: clamp((w.mood?.value ?? 60) + 3 + restMoodBonus), label: w.mood?.label || "平常" };
      w.activity = { name: "rest", startedAt: now, until: now + 30 * 60000, automatic: true };
      event(events, "inn_rest", { city: base }, now);
    } else if (act === "meal") {
      // 旅社的饭（用户 m04420 第 4 条）：「旅社加一个吃的，可以吃饭了，可以选别的食物……
      // 金额在 10-50 金之间吧，每个城市特产不一样」。
      // 用户 m01886：「吃饭界面点击了直接就结束，没有任何提示，改成可以点击中(多选)，
      // 右下角加一个买单按钮才正式结账」⇒ 现在前端会传 args.foods（勾中的菜 id 数组），
      // 一次把这几张单一起结；args.food 留着兼容只传一道的老调用。
      const menu = innMenuFor(base);
      const wanted = Array.isArray(args.foods)
        ? args.foods.map((x) => String(x))
        : args.food
          ? [String(args.food)]
          : [];
      const dishes = [];
      for (const id of wanted) {
        const hit = menu.find((x) => x.id === id);
        if (!hit) throw Error("这家店里没有这道菜，换一个吧");
        dishes.push(hit);
      }
      // 什么都不传（老前端 / 直接点命令）还是落到最便宜那道，别让老路径报错。
      if (!dishes.length) {
        const fallback = menu.reduce((a, b) => (a.price <= b.price ? a : b), menu[0]);
        if (!fallback) throw Error("这家店今天没菜了");
        dishes.push(fallback);
      }
      const cost = dishes.reduce((sum, d) => sum + d.price, 0);
      if (s.gold < cost) throw Error(`这几道加起来要 ${cost} 枚金币，她手头不够`);
      s.gold -= cost;
      const hunger = dishes.reduce((sum, d) => sum + d.hunger, 0);
      // 2026-11-19 任务包 8：料理/烘焙/酿造/咖啡/红茶/红酒这六条职业精通
      // 接在这里 —— 菜本身给的心情之外，再按精通加一档（effects().mealMood，封顶 +15）。
      const mealMoodBonus = Math.round(Number(effects(w).mealMood) || 0);
      const moodGain = dishes.reduce((sum, d) => sum + d.mood, 0) + mealMoodBonus;
      w.hunger = clamp(w.hunger + hunger);
      w.mood = {
        value: clamp((w.mood?.value ?? 60) + moodGain),
        label: moodGain >= 8 ? "满足" : "松快",
      };
      w.activity = { name: "eat", startedAt: now, until: now + 30000, automatic: true };
      event(
        events,
        "inn_meal",
        {
          city: base,
          cost,
          food: dishes.map((d) => d.id),
          label: dishes.map((d) => d.label).join("、"),
          count: dishes.length,
          hunger,
        },
        now,
      );
      // 买单回执：前端拿它弹一句「吃了什么、花了多少」，不再静默结束。
      return {
        ok: true,
        meal: {
          city: base,
          labels: dishes.map((d) => d.label),
          cost,
          hunger,
          gold: Number(s.gold) || 0,
        },
      };
    } else if (act === "pot") {
      // 借锅炼金：真正开锅走 alchemy_brew（前端传 atInn:true 让素材限定生效），
      // 这里只负责说清楚「旅社有锅可借」——没带便携套装也能在旅社里炼。
      return { ok: true, inn: { city: base, pot: true } };
    } else {
      throw Error("旅社里没有这个动作");
    }
  } else if (type === "travel_city") {
    // 换据点（用户 m03131）：「先要去城市才能去城市附近的采集点（就是换一个据点）」。
    // 走 travel 那条通道：路上要花时间，到了才算把据点搬过去。
    // 2026-11-13 用户 m03339：去过（住过一晚）的城可以直接走传送阵 —— 不要钱、不花路上时间，
    // 两次之间隔 2 小时；没去过的城只能走过去或雇马车。
    if (w.travel.current) throw Error("她还在外面呢");
    const target = String(args.city || "");
    // 用户 m01205：马纳利亚与浮空群岛做成与托里斯汀平级的一等国家，都城先能去
    // （虽然那两座城还没有城区/周边底图，等他自己在编辑器里填空）。
    // 所以这里不再只认 CITY_IDS（那 8 座有城区图的城），还认三国有定义的城市。
    const knownCity = CITY_IDS.includes(target) ? cityInfo(target) : cityOf(target);
    if (!knownCity) throw Error("没有这座城");
    if (target === (w.base || CITY.id)) throw Error("她已经在城里了");
    // 2026-12-26 用户 m02307：「大区域需要使用飞空艇进行转移，并且传送阵不能转移大区域」
    // ⇒ 跨大区域（托里斯汀 ↔ 玛拉利亚 ↔ 浮空群岛）只有飞空艇：传送阵与走路/马车都拦下。
    const fromNation = cityOf(w.base || CITY.id)?.nation || "tristain";
    const toNation = cityOf(target)?.nation || "tristain";
    const NATION_NAME = { tristain: "托里斯汀", manalia: "玛拉利亚", skyisle: "浮空群岛" };
    // 2026-12-27 用户 m03483：「飞空艇要改，只有几个区域的主城才能用飞空艇，
    // 但是浮空群岛每个城市必须用飞空艇，马车不行因为是浮空岛」。
    // ⇒ 浮空群岛每一座城都只有飞空艇这一条路：走路、马车、传送阵全拦下。
    if ((fromNation === "skyisle" || toNation === "skyisle") && !args.airship) {
      if (args.teleport)
        throw Error("浮空群岛的城只能搭飞空艇进出，传送阵通不了浮在云上的岛");
      if (args.coach)
        throw Error("浮空群岛是浮空岛，马车到不了 —— 只能搭飞空艇");
      throw Error("浮空群岛各城只能搭飞空艇进出 —— 浮在云上，没有路可以走过去");
    }
    if (fromNation !== toNation && !args.airship) {
      if (args.teleport)
        throw Error(`传送阵只能在同一大区域里用；去${NATION_NAME[toNation] || toNation}得去主城码头搭飞空艇`);
      throw Error("跨大区域只能去主城码头搭飞空艇；走路和马车到不了别的国度");
    }
    // CITIES 里叫 name，NATIONS 里叫 label —— 统一取一个显示名
    const info = knownCity || CITY;
    const infoName = info.name || info.label || target;
    const hasArea = CITY_IDS.includes(target);
    if (!hasArea && !args.airship && !args.teleport) {
      // 没画城区底图的城只能飞过去（用户 m01205：切换只有飞空艇能跨大区）
      throw Error("这座城还没通其他路，只能搭飞空艇");
    }
    const s2 = ensureWorkshop(w);
    if (!w.visitedCities || typeof w.visitedCities !== "object") w.visitedCities = {};
    const wantTeleport = !!args.teleport;
    const visited = !!w.visitedCities[target];
    // 飞空艇（用户 m01205）：「切换只有在飞空艇进行切换，限制必须在有飞空艇的城市才能
    // 使用，如果在别的城市就不能使用，另外飞空艇也要有飞行时间」。
    // 2026-11-29 用户 m03102：八件套集齐 ⇒ 自己的飞空艇，航程 90 → 45 分钟。
    // 判定放在 hasOwnAirship（workshop.mjs），用炼制账本，卖成品也不会丢掉航程。
    if (args.airship) {
      if (!AIRSHIP.enabled) throw Error(AIRSHIP.note);
      // 2026-12-27 用户 m03483：飞空艇码头只在各区域的主城（和浮空群岛每个城）——
      // 别的地方要飞，先回自己这一区的主城；飞也只飞到主城。
      const fromCity = cityOf(w.base || CITY.id);
      const fromLabel = fromCity?.label || infoName;
      const homeNation = NATIONS.find((n) => n.id === fromNation);
      if (!cityHasAirship(w.base || CITY.id))
        throw Error(`${fromLabel}没有飞空艇码头 —— 只有主城才有。得先回${homeNation?.capital || "主城"}才能搭飞空艇`);
      if (!cityHasAirship(target))
        throw Error(`飞空艇只到各区域的主城和浮空群岛各城，${infoName}没有飞空艇码头`);
      if (w.travel.current) throw Error("她还在外面呢");
      const ownShip = hasOwnAirship(w);
      if (ownShip) w.airshipAboard = true;
      const flyMs = ownShip ? Math.round(AIRSHIP.ms / 2) : AIRSHIP.ms;
      w.travel.current = {
        id: randomUUID(),
        place: {
          id: "route:" + target,
          label: "飞往" + infoName,
          kind: "city",
          action: "travel",
          actionLabel: ownShip ? "开自己的飞空艇" : "搭飞空艇",
        },
        intent: { action: "travel", destination: target, reason: "飞往" + infoName, wish: "到了先找旅社" },
        departedAt: now,
        returnAt: now + flyMs,
        phase: "away",
        isTravel: true,
        airship: true,
        ownShip,
        pickBase: target,
        note: ownShip
          ? `自己的飞空艇起飞了，去${infoName}只要大约 ${Math.round(flyMs / 60000)} 分钟`
          : `搭上飞空艇去${infoName}，天上要走大约 ${Math.round(flyMs / 60000)} 分钟`,
        photo: { status: "skip", attempts: 0 },
        share: {},
      };
      w.location = "在路上";
      event(events, "city_departed", { target, label: infoName, airship: true, own: ownShip }, now);
      return { ok: true, airship: true, self: ownShip, target, label: infoName, ms: flyMs };
    }
    // 2026-11-22 用户 m02702：技能树里「传送 / 虚空信标 / 星辰坐标」三条备注写着
    // 「没有旅行时间，也可以在城镇间转移」—— 以前只有 guard/spd/flee，功能一行没实现。
    // 学会任意一条就放开两道闸：没去过的城也能直接传、冷却从 2 小时压到 20 分钟。
    const canTeleport = hasTeleportSkill(s2.skills || []);
    const teleCooldown = canTeleport ? TELEPORT_SKILL_COOLDOWN_MS : TELEPORT_COOLDOWN_MS;
    if (wantTeleport && !visited && !canTeleport)
      throw Error("这座城还没去过，得自己走过去或者雇马车（学会「传送」之后可以直接传）");
    if (wantTeleport) {
      const last = Number(w.travel.lastTeleportAt) || 0;
      if (last && now - last < teleCooldown) {
        const left = Math.ceil((teleCooldown - (now - last)) / 60000);
        throw Error(`传送阵还要冷却 ${left} 分钟`);
      }
      w.travel.lastTeleportAt = now;
      w.base = target;
      w.visitedCities[target] = true;
      w.location = "home";
      refillAtHome(w, events, now);
      w.activity = { name: "rest", startedAt: now, until: now + 20 * 60000, automatic: true };
      w.travel.lastReturnedAt = now;
      w.travel.nextDecisionAt = now + 20 * 60000;
      event(events, "city_teleported", { target, label: infoName }, now);
      return { ok: true, teleport: true, target, label: infoName };
    }
    // 2026-11-11 拍板 22：可以花钱坐马车，时间减半。钱不够就照常走。
    const wantCoach = !!args.coach;
    let ms = CITY_ROUTE_MS;
    let coach = false;
    if (wantCoach) {
      if (s2.gold < COACH_COST) throw Error(`马车要 ${COACH_COST} 枚金币，她手头不够`);
      s2.gold -= COACH_COST;
      ms = Math.round(ms / 2);
      coach = true;
    }
    w.travel.current = {
      id: randomUUID(),
      place: { id: "route:" + target, label: "去" + infoName + "的路上", kind: "city", action: "travel", actionLabel: "赶路" },
      intent: { action: "travel", destination: target, reason: "去" + infoName, wish: "到了先找旅社" },
      departedAt: now,
      returnAt: now + ms,
      phase: "away",
      isTravel: true,
      coach,
      coachCost: coach ? COACH_COST : 0,
      pickBase: target,
      note: coach
        ? `雇了辆马车去${infoName}，路上大约 ${Math.round(ms / 60000)} 分钟`
        : `动身去${infoName}，路上大约 ${Math.round(ms / 60000)} 分钟`,
      photo: { status: "skip", attempts: 0 },
      share: {},
    };
    w.location = "在路上";
    event(events, "city_departed", { target, label: infoName }, now);
  } else if (type === "credit_redeem") {
    // 学园学分兑换（2026-12-26 用户 m02307）：到校长办公室把学分换成 3.5 阶装备。
    redeemCredit(w, args, now, events);
  } else if (type === "dock_redeem") {
    // 船坞工票兑换（2026-12-28 浮空群岛主线「云海造船」）：到空港船坞用工票换料包。
    redeemDock(w, args, now, events);
  } else if (type === "set_home") {
    // 2026-12-26 用户 m02307：「玛拉利亚宿舍需要加上草药园和鱼塘和萨林的炼金工房一样，
    // 同时只能激活一处家据点(非旅社)」⇒ 全球只有一处「家」：要么萨林工房、要么学园宿舍。
    // 换家要人在这座城里、且已到过；别城的旅社不算家。
    if (w.travel.current) throw Error("她还在外面呢，先回来再换家");
    const target = String(args.city || "");
    // 2027-01-02 用户 m03179：「理论上只有主城的2个设施（玛拉利亚的宿舍/云港的船坞，其他是旅社不能设置）」
    // 萨林默认工房家 + 马纳利亚学园宿舍 + 云港船坞住所；其它城的普通旅社一律不能设为家。
    if (!["salin", "manaliaacad", "skyport"].includes(target)) throw Error("普通旅社不能设为家：只有萨林工房、马纳利亚学园宿舍和云港魔导工房可以安家");
    if (target === "skyport" && !(w.workshop?.quests?.magehome?.done || []).includes("magehome-6")) throw Error("云港的魔导工房还不能直接安家：先完成「魔导工房的产权」任务并在魔导工房付清 10 万金币买下它");
    if (!w.visitedCities || typeof w.visitedCities !== "object") w.visitedCities = {};
    if (target !== (w.base || CITY.id) && !w.visitedCities[target]) throw Error("还没去过那边，先去一趟再安家");
    w.home = target;
    event(events, "home_set", { city: target }, now);
    return { ok: true, home: target };
  } else if (type === "photo_capture") {
    if (!actor.system) throw Error("内部操作");
    const t = w.travel.current;
    if (t && !t.photoScene) {
      t.photoScene = freezeScene(t, w.weather, w.recentScenes, now);
      w.recentScenes = [...w.recentScenes, t.photoScene].slice(-5);
      event(
        events,
        "photo_captured",
        { tripId: t.id, scene: t.photoScene },
        now,
      );
    }
  } else if (type === "weather") {
    if (!actor.system) throw Error("内部操作");
    w.weather = args.weather;
  } else if (type === "mood") {
    if (!actor.system) throw Error("内部操作");
    const m = args.mood;
    if (
      !m ||
      !["平常", "轻松", "有些困", "有点低落", "有点烦"].includes(m.label) ||
      !Number.isFinite(m.value) ||
      m.value < 0 ||
      m.value > 100 ||
      !["neutral", "smile", "sleepy", "sad", "angry"].includes(m.expression) ||
      !/^[a-f0-9]{64}$/.test(m.sourceHash)
    )
      throw Error("心情格式无效");
    w.mood = {
      label: m.label,
      value: m.value,
      expression: m.expression,
      sourceHash: m.sourceHash,
    };
    event(events, "mood_changed", { label: m.label, value: m.value }, now);
  } else if (type === "photo_ready") {
    if (!actor.system) throw Error("内部操作");
    const t = w.travel.pending.find((x) => x.id === args.tripId);
    if (!t) return;
    t.photo = { status: "ready", id: t.id };
    if (!w.photos.some((x) => x.photoId === t.id)) {
      w.photos.push({
        photoId: t.id,
        assetVersion: args.assetVersion || "original",
        place: t.place.label,
        capturedAt: t.photoScene.capturedAt,
        caption: args.caption,
        scene: t.photoScene,
      });
      bump(w, "photo", 1);
    }
    event(events, "photo_ready", { tripId: t.id }, now);
  } else if (type === "photo_processed") {
    if (!actor.system) throw Error("内部操作");
    if (!/^[a-f0-9]{16}$/.test(args.assetVersion || ""))
      throw Error("图片版本无效");
    const photo = w.photos.find((x) => x.photoId === args.photoId);
    if (photo && photo.assetVersion !== args.assetVersion) {
      photo.assetVersion = args.assetVersion;
      event(events, "photo_processed", { photoId: args.photoId }, now);
    }
  } else if (type === "trip_archive") {
    if (!actor.system) throw Error("内部操作");
    const i = w.travel.pending.findIndex((x) => x.id === args.tripId);
    if (i >= 0) {
      const [t] = w.travel.pending.splice(i, 1);
      if (!w.travel.history.some((x) => x.id === t.id))
        w.travel.history.push(t);
    }
  } else if (type === "achievement_claim") {
    claimAchievement(w, String(args.id || ""), now, events);
  } else if (type === "achievement_claim_all") {
    // 2026-12-19 用户 m16637「都做」/ 鱼鱼 fb:mxiumsn7：一次把能领的全领掉。
    // 汇总不写进存档：桥接那边按前后快照比「已领条数」，不需要 core 额外存字段。
    claimAllAchievements(w, now, events);
  } else if (type === "alchemy_brew") {
    craft(w, args, now, events);
  } else if (type === "shelf_set") {
    if (args.action === "remove") unshelf(w, args, now, events);
    else shelf(w, args, now, events);
  } else if (type === "shelf_sell") {
    sell(w, args, now, events, actor);
  } else if (type === "equip") {
    equip(w, args, now, events);
  } else if (type === "learn_recipe") {
    learn(w, args, now, events);
  } else if (type === "learn_skill") {
    learnSkill(w, args, now, events);
  } else if (type === "unlock_alchemy_node") {
    // 炼金技法树（用户 m03974）：配方一部分靠炼金等级的技能点解锁，买不到。
    unlockAlchemyNode(w, args, now, events);
  } else if (type === "upgrade_talent") {
    // 天赋（四系各 5 个 × 3 级，每 5 级 1 点）。
    upgradeTalent(w, args, now, events);
  } else if (type === "respec_talents") {
    respecTalents(w, args, now, events);
  } else if (type === "respec_skills") {
    // 2026-11-29 鱼鱼 fb:mx14ddlz：洗完点自动回池，战斗点 = 学了几条派生的。
    respecSkills(w, args, now, events);
  } else if (type === "claim_commission") {
    claim(w, now, events, args);
  } else if (type === "claim_weekly") {
    claimWeekly(w, now, events);
  } else if (type === "errand_accept") {
    // 日常委托（2026-12-21）：接单（素材/讨伐/种地/养鱼要先接，才认「接单之后的增量」）。
    errandAccept(w, args, now, events);
  } else if (type === "errand_deliver") {
    errandDeliver(w, args, now, events);
  } else if (type === "errand_parcel") {
    // 送包裹：不搬据点，只借 travel 通道走一趟，回来由 arrive 里的 isParcel 结算。
    errandParcel(w, args, now, events);
  } else if (type === "errand_open") {
    // 拆没鉴定的小物配方卷：学会了就进配方书，已经有的按普通品质折成金币。
    errandOpenScroll(w, args, now, events);
  } else if (type === "quest_accept") {
    // 具名任务链（任务包 9）：接一条线只是把 accepted 打开，不发奖不动东西。
    questAccept(w, args, now);
  } else if (type === "quest_turnin") {
    // 交当前阶段：按阶段规格从储物箱挑几件扣掉、发钱、记 done。
    questTurnIn(w, args, now, events);
  } else if (type === "task_claim") {
    // 任务（2026-11-24 用户 #e0b58f88）：只能在自己走到交付点的时候交，
    // 不是站在家里点一下完成。这里的 hereNow 就是「人现在在哪」。
    const task = taskById(args?.id);
    if (!task) throw new Error("没有这条任务");
    const check = claimCheck(w, task, hereNow(w, now));
    if (!check.ok) throw new Error(check.why || "现在还交不了");
    const got = grantTask(w, task, now);
    if (!got) throw new Error("这条任务已经交过了");
    // 交付任务成就（用户 m02676 第 6 条）：只有真正交付才加，接任务不算。
    bump(w, "taskDone", 1);
    event(events, "task_done", { task: task.id, title: task.title, gold: got.gold || 0 }, now);
    // 一城的随机任务全做完 ⇒ 成就那边直接读 w.tasks.done 算，这里只放个事件。
    if (got.cityRandomDone) {
      event(events, "task_city_cleared", { city: got.cityRandomDone }, now);
    }
  } else if (type === "sell_direct") {
    sellDirect(w, args, now, events, actor);
  } else if (type === "buy_item") {
    buy(w, args, now, events);
  } else if (type === "buy_recipe") {
    // 配方小铺（用户 m12773）：湖畔工坊那类地点只卖配方，走独立命令，
    // 免得和公会小卖部的 buy_item 混在一起（那边还能买技能书/素材/成品）。
    buyRecipe(w, args, now, events);
  } else if (type === "smith_buy") {
    // 铁匠铺（用户 m05892）：熔炉工房那类「借别人炉子」的点，卖金属料 /
    // 金属配方 / 铁质工具 / 非魔法金属武器。和小卖部同一套买入规矩，
    // 只是一张自己的货单（所以单独一条命令，货单不会串）。
    smithBuy(w, args, now, events);
  } else if (type === "stall_buy") {
    // 集市（用户 m20910）：和工会小卖部两套货单，买的东西只进素材箱/成品库。
    stallBuy(w, args, now, events);
  } else if (type === "stall_sell") {
    // 集市卖东西：和小卖部柜台同一个结算，只是回执写「集上收的」。
    stallSell(w, args, now, events, actor);
  } else if (type === "garden_plant") {
    // 后花园（用户 m13588）：种一包种子 / 收一块地 / 一次全收。
    requireHomeYard(w);
    gardenPlant(w, args, now, events);
  } else if (type === "garden_plant_all") {
    // 2026-12-23 鱼鱼反馈：一键全种（按现有种子自动填空地）。
    requireHomeYard(w);
    gardenPlantAll(w, now, events);
  } else if (type === "garden_harvest") {
    requireHomeYard(w);
    const extra = Math.max(0, (effects(w).extra || 0));
    const got = gardenHarvest(w, args, now, events, extra);
    // 收成真的进箱子（图鉴、储物上限、事件都跟采集回来同一条路）
    if (got?.items?.length) addMaterials(w, got.items, events, now, "garden");
    if (got?.items?.length) bump(w, "gardenHarvest", got.items.length);
  } else if (type === "garden_harvest_all") {
    requireHomeYard(w);
    const extra = Math.max(0, (effects(w).extra || 0));
    const list = gardenHarvestAll(w, now, events, extra);
    const ids = list.flatMap((x) => x.items || []);
    if (ids.length) addMaterials(w, ids, events, now, "garden");
    if (ids.length) bump(w, "gardenHarvest", ids.length);
    try { fireTitleEvent(w, "garden", { harvestCount: list.length }, now, events); } catch {}
  } else if (type === "pond_stock") {
    // 后院鱼池（用户 m00703 第 11 条）：放鱼苗 / 捞一池 / 一次全捞。
    requireHomeYard(w);
    pondStock(w, args, now, events);
  } else if (type === "pond_stock_all") {
    // 2026-12-23 鱼鱼反馈：一键全放苗。
    requireHomeYard(w);
    pondStockAll(w, now, events);
  } else if (type === "pond_harvest") {
    requireHomeYard(w);
    const extra = Math.max(0, (effects(w).extra || 0));
    const got = pondHarvest(w, args, now, events, extra);
    if (got?.items?.length) addMaterials(w, got.items, events, now, "pond");
    if (got?.items?.length) bump(w, "pondHarvest", got.items.length);
  } else if (type === "pond_harvest_all") {
    requireHomeYard(w);
    const extra = Math.max(0, (effects(w).extra || 0));
    const list = pondHarvestAll(w, now, events, extra);
    const ids = list.flatMap((x) => x.items || []);
    if (ids.length) addMaterials(w, ids, events, now, "pond");
    if (ids.length) bump(w, "pondHarvest", ids.length);
  } else if (type === "drink_potion") {
    // 用户 m14499 第 4 条 A：药水能喝（不必只当商品卖掉）
    drinkPotion(w, args, now, events);
  } else if (type === "use_scroll") {
    // 2026-11-23 用户 m11081「什么各种药剂卷，炼金物品什么的」：
    // 卷轴原来撕不开 —— `type` 只是 describeEffect 里一行字（见 alchemy.mjs 那条注释）。
    // 这里补上三种落地方式：
    //   · home       —— 立刻收队回家（scroll_home / return / return_all / world 那几条）
    //   · buff       —— 挂若干趟采集增益（满载/鸿运卷轴）
    //   · spell      —— 封着一手战术，记进 w.scrollSpell，进战斗当一手放（治愈/火雨/冰封/雷罚/脱身）
    useScroll(w, args, now, events);
  } else if (type === "work") {
    // 用户 m14499 第 2 条 A：没钱了自己去城里打工，一次 40~90 金币、占 2 小时
    doWork(w, args, now, events);
  } else throw Error("未知操作");
}
// 2026-12-26：后院（草药园/鱼池）只属于「激活的家」——萨林工房 或 学园宿舍。
// 在别的地方（别的城的旅社）不能远程种地、捞鱼。
export function effectiveHome(w) {
  const h = w?.home || "salin";
  if (h === "skyport" && !(w?.workshop?.quests?.magehome?.done || []).includes("magehome-6")) return "salin";
  return ["salin", "manaliaacad", "skyport"].includes(h) ? h : "salin";
}
function requireHomeYard(w) {
  // 飞空艇温室（2026-12-30 拍板 3A）：在自己的飞空艇上时可以直接用同一套后院田池，不要求基地=激活的家。
  if (onOwnAirship(w)) return;
  const home = effectiveHome(w);
  const base = w.base || CITY.id;
  const label = home === "salin" ? "萨林炼金工房" : home === "skyport" ? "云港船坞住所" : "马纳利亚学园宿舍";
  if (base !== home) throw Error(`后院在${label}那边，得先回那儿`);
}
export function publicWorld(w, now) {
  const today = new Date(now + 28800000).toISOString().slice(0, 10);
  const feeds = w.feeding.filter(
    (x) => new Date(x.at + 28800000).toISOString().slice(0, 10) === today,
  );
  const trip = w.travel.current;
  const supply = dailySupply(now);
  return {
    revision: w.revision,
    serverTime: now,
    room: {
      phase: trip ? "away" : "home",
      daysTogether: Math.max(
        1,
        Math.floor((now - (w.createdAt || now)) / 86400000) + 1,
      ),
      items: [],
      virtual: true,
    },
    hunger: Math.round(w.hunger),
    energy: Math.round(w.energy),
    // 2026-11-16 用户 m14267：三条资源往下发（前端要摆在经验值下面）。
    // 上限现算 —— 换装备/升级之后一刷新就是新上限，不用等下一次 settle。
    vitals: (() => {
      const caps = maxVitalsOf(effects(w));
      return {
        hp: Math.round(pickVital(w.hp, caps.hp)),
        hpMax: caps.hp,
        mp: Math.round(pickVital(w.mp, caps.mp)),
        mpMax: caps.mp,
        sp: Math.round(pickVital(w.sp, caps.sp)),
        spMax: caps.sp,
      };
    })(),
    mood: {
      label: w.mood.label,
      energy: Math.round(w.energy),
      expression: w.mood.expression || "neutral",
      value: clamp(
        w.mood.value +
          (w.weather.available
            ? w.weather.kind === "clear"
              ? 2
              : ["rain", "snow", "thunder"].includes(w.weather.kind)
                ? -1
                : 0
            : 0),
      ),
    },
    room: roomLayout,
    location: w.location,
    activity: { fromX: 0.25, toX: 0.75, ...w.activity },
    petReaction:
      !trip &&
      !["sleep", "eat", "tea"].includes(w.activity.name) &&
      w.petReaction?.until > now
        ? {
            id: w.petReaction.id,
            kind: w.petReaction.kind,
            startedAt: w.petReaction.startedAt,
            until: w.petReaction.until,
          }
        : null,
    petTapReadyAt: w.petTapReadyAt || 0,
    furnishings: w.furnishings,
    airship: airshipSnapshot(w, now),
    weather: w.weather,
    backpack: w.backpack,
    packing: {
      day: supply.day,
      items: GEAR.map(([id, label, tier]) => ({
        id,
        label,
        // 2026-11-19 用户 m03631 图3「帐篷那 3 个也要做成配方，一阶的就行了，
        // 不然没有边框」⇒ 这三件在 catalog 里补了阶位（1 = C 绿），
        // 界面拿它描边，和炼出来的采集工具一个样子。
        tier: tier || 0,
        // 用户 m04920「图标重画，改成现在的风格」：v3 是照着新地图/旅社那套
        // 水彩绘本风重画的一版，相机改成魔法相机、手电改成魔法提灯。
        icon: `/assets/gear-${id}-v3.webp`,
        availableToday: supply.gear.includes(id),
        packed: w.backpack.includes(id),
      })),
    },
    souvenirs: w.souvenirs,
    // 当前据点那座城（用户 m03131）：既是萨林，也可能是霜脊关/月镜镇/翠谷村/赤崖港。
    city: (() => {
      const base = w.base || CITY.id;
      const info = cityInfo(base) || CITY;
      const places = salinPlacesOf(base, cityPlacesOf(base));
      const day = dayKey(now);
      const todays = cityEventsFor(day, base);
      const claimedMap = w.city?.claimed || {};
      const tales = w.city?.tales || {};
      // 用户 m19856：一天 2~3 桩，每桩各自记 done（按地点分桶）。
      // 用户 m02132：看热闹领过之后要留一段小故事 + 那次的收获，
      // 所以 done 的事件也带上 tale（没有就为 null，前端回退到旧文案）。
      const events = todays.map((ev) => {
        const key = `${base}:${day}:${ev.placeId}`;
        const tale = tales[key] || null;
        return {
          placeId: ev.placeId,
          placeLabel: ev.placeLabel,
          title: ev.title,
          text: ev.text,
          kind: ev.kind,
          done: !!claimedMap[key],
          tale: tale ? { text: tale.text, effectText: tale.effectText || "" } : null,
        };
      });
      return {
        // 前端要按城 id 拼城内图（city-<id>-inside-small.webp），别只给名字。
        id: info.id,
        name: info.name,
        kingdom: info.kingdom,
        desc: info.desc,
        day,
        visited: { ...(w.city?.visits || {}) },
        // 兼容字段：旧的前端读 claimed（单桩时代是「今天领过没有」），现在没有这个词义了，
        // 统一给 null，别再拿「base:day」这个已经不存在的 key 去查。
        claimed: null,
        events,
        // 兼容字段：旧的单个 event 用第一桩（前端已改成读 events，保留给老代码）。
        event: events[0] || null,
        districts: salinDistrictsSnapshot(base, { ...w, city: { ...(w.city || {}), places } }, now),
        places: places.map((p) => ({
          id: p.id,
          label: p.label,
          kind: p.kind,
          // 热区矩形：左上角百分比 + 宽高百分比（用户 m00476 第 12 条：
          // 城区改成点建筑本体，不再是飘在图上的一颗小圆点）
          x: p.x,
          y: p.y,
          w: p.w,
          h: p.h,
          desc: p.desc,
          enter: p.enter || null,
          img: p.img || null,
          visited: (w.city?.visits?.[p.id] || 0) > 0,
        })),
      };
    })(),
    // 五座城的城内图数据（用户 m08323 2026-11-11：「除了主城之外的几个村镇的城区地图
    // 都还是萨林的地图，没有换成对应的城镇内部地图」）。
    // 根因：上面那块 city 只给「据点那座城」，前端点别的城的城点在图上，
    // 拿到的还是 world.city ⇒ 画的永远是萨林。这里把五座城的街区热区全给出来，
    // 全是静态数据（city.mjs 里量的），前端按 id 取就对了。
    cities: Object.fromEntries(
      CITY_IDS.map((cid) => {
        const info = cityInfo(cid) || CITY;
        return [
          cid,
          {
            id: info.id,
            name: info.name,
            kingdom: info.kingdom,
            desc: info.desc,
            mine: cid === (w.base || CITY.id),
            sandbox: !!w.sandbox?.allMaps,
            districts: cid === "salin" ? salinDistrictsSnapshot("salin", w, now) : null,
            places: (cid === "salin" && salinDistrictsSnapshot("salin", w, now) ? salinDistrictsSnapshot("salin", w, now).zones.flatMap((z) => z.places) : cityPlacesOf(cid)).map((p) => ({
              id: p.id,
              label: p.label,
              kind: p.kind,
              x: p.x,
              y: p.y,
              w: p.w,
              h: p.h,
              desc: p.desc,
              enter: p.enter || null,
              img: p.img || null,
            })),
          },
        ];
      }),
    ),
    // 旅社（用户 m03131）：「旅社可以炼金（需要带炼金套装），可以吃饭，住宿每天 100 块」。
    // 这里只把「能做什么、花多少钱、为什么不能」摆给前端，动作走 inn 命令。
    inn: (() => {
      const base = w.base || CITY.id;
      const info = cityInfo(base) || CITY;
      const day = dayKey(now);
      const s = w.workshop || {};
      const stayedToday = w.inn?.day === day && w.inn?.city === base;
      return {
        city: base,
        name: info.name,
        // 旅社借锅不用自己带 —— 但「只能练成当前旅途中的材料」那条限定照旧生效
        potReady: true,
        hasPortablePot: bagHasCamp(w, "pot"),
        stayCost: INN_STAY_COST,
        // 老的固定价（INN_MEAL_COST/GAIN）留着只为兼容：现在真正下发的是下面 menu。
        mealCost: INN_MEAL_COST,
        mealGain: INN_MEAL_GAIN,
        // 用户 m04420 第 4 条「旅社加一个吃的，可以选别的食物，每个城市特产不一样」：
        // 当城今天能点到的菜（通用几道 + 本城特产），带价格与饱食/心情。
        // 前端拿它画选菜浮层，点哪道就把 id 作为 args.food 传给 inn 命令。
        menu: innMenuFor(base).map((x) => ({
          id: x.id,
          label: x.label,
          price: x.price,
          hunger: x.hunger,
          mood: x.mood,
          desc: x.desc,
          local: !!x.city,
          // 手头这点钱够不够点这道 —— 前端直接按它置灰，不用自己再算一遍。
          affordable: (Number(s.gold) || 0) >= x.price,
          icon: `/assets/food-${x.id}-v3.webp`,
        })),
        gold: Number(s.gold) || 0,
        stayedToday,
        // 2026-11-11 拍板 21：住宿不要钱了，所以「能不能住」只看住过没、人在不在外面。
        canStay: !stayedToday && !w.travel.current,
        // 能不能吃：菜单里至少得有一道点得起（最便宜那道 <= 手上的钱）。
        canMeal:
          innMenuFor(base).some((x) => (Number(s.gold) || 0) >= x.price) &&
          !w.travel.current,
        canRest: (w.energy || 0) < 98 && !w.travel.current,
        restedAt: w.inn?.restedAt || 0,
        // 拍板 22：马车 —— 花车马费把赶路时间减半。
        coachCost: COACH_COST,
        coachMs: Math.round(CITY_ROUTE_MS / 2),
        canCoach: (Number(s.gold) || 0) >= COACH_COST && !w.travel.current,
        // 用户 m03339：传送阵免费，但只对住过的城开、冷却 2 小时。
        // ready 只看冷却，不看「人在不在外面」——人在外面这件事单独给 away，
        // 否则冷却好了却显示「冷却中」，玩家会以为坏了。
        // 2026-11-22 用户 m02702：学会「传送/虚空信标/星辰坐标」之后，
        // 冷缩到 20 分钟，且没去过的城也能直接传 —— 这里把两条都如实吐给前端。
        teleport: (() => {
          const skillOn = hasTeleportSkill(w.workshop?.skills || []);
          const cd = skillOn ? TELEPORT_SKILL_COOLDOWN_MS : TELEPORT_COOLDOWN_MS;
          const last = Number(w.travel?.lastTeleportAt) || 0;
          const leftMs = last ? Math.max(0, cd - (now - last)) : 0;
          const away = !!w.travel.current;
          return {
            cooldownMs: cd,
            lastAt: last,
            readyAt: last ? last + cd : 0,
            ready: leftMs <= 0 && !away,
            cooling: leftMs > 0,
            away,
            leftMs,
            // 学会了就能去没去过的城（前端据此把未知城也点亮）
            anyCity: skillOn,
            fromSkill: skillOn,
            leftLabel:
              leftMs > 0
                ? Math.ceil(leftMs / 60000) + " 分钟"
                : away
                  ? ""
                  : "",
          };
        })(),
        // 飞空艇（用户 m01205）：先只把「哪里有码头、开通没有」告诉前端，
        // 真正开通（enabled=true）之后再给按钮。现在 enabled=false，前端只念一句 note。
        airship: {
          enabled: !!AIRSHIP.enabled,
          label: AIRSHIP.label,
          // 2026-11-29 用户 m03102：八件套齐了就开自己的船，界面直接显示减半后的航程。
          own: hasOwnAirship(w),
          ms: hasOwnAirship(w) ? Math.round(AIRSHIP.ms / 2) : AIRSHIP.ms,
          note: hasOwnAirship(w)
            ? "码头停着你自己的飞空艇，航程只要 45 分钟（八件套齐了才有的待遇）。"
            : AIRSHIP.note,
          // 本站有没有码头（2026-12-27 起只有主城和浮空群岛各城有）
          here: cityHasAirship(base),
          // 哪些城有码头 —— 只列三国有定义的城（含还没画城区图的马纳利亚/云港）
          ports: NATIONS.flatMap((n) =>
            n.cities
              .filter((c) => c.airship)
              .map((c) => ({ id: c.id, label: c.label, nation: n.id, nationLabel: n.label })),
          ),
        },
        // 传送阵只列「真能过去」的城镇（用户 m05842「这几个先取消，需要我会自己加」：
        // 焰心城/紫沙镇/沉塔城/灯港 四座还没做城区，先不摆出来）。
        cities: (() => {
          const fromNation = cityOf(base)?.nation || "tristain";
          return NATIONS.flatMap((n) =>
            n.cities
              .filter((c) => CITY_IDS.includes(c.id))
              .map((c) => ({
                id: c.id,
                label: c.label,
                desc: c.desc || "",
                nation: n.id,
                nationLabel: n.label,
                // 2026-12-26：跨大区域只能搭飞空艇 —— 前端据此把别国城标成「只能飞」
                sameNation: n.id === fromNation,
                // 2026-12-27 用户 m03483：浮空群岛各城只能搭飞空艇（没有走路/马车/传送阵）；
                // hasAirship = 这座城有没有飞空艇码头（决定能不能直飞）。
                skyisle: n.id === "skyisle",
                hasAirship: cityHasAirship(c.id),
                mine: c.id === base,
              visited: !!w.visitedCities[c.id],
              playable: true,
                walkMs: CITY_ROUTE_MS,
                coachMs: Math.round(CITY_ROUTE_MS / 2),
              })),
          );
        })(),
      };
    })(),
    // 区域大地图（用户 m10638 第 8 条）：以萨林为中心，外面是采集点与远处地标。
    // 坐标是百分比，对应 world-map.webp；locked 的地点这次只摆出来给以后留位置。
    region: {
      name: REGION.name,
      desc: REGION.desc,
      // 2026-12-26：唯一激活的家（工房 / 学园宿舍），前端据此决定能不能去后院。
      home: effectiveHome(w),
      homeDefs: [
        { id: "salin", label: "萨林的炼金工房", city: "salin" },
        { id: "manaliaacad", label: "玛拉利亚学园宿舍", city: "manaliaacad" },
      ],
      // 国家地图改名「南方海角」、世界地图整层删掉（用户 m754 原话：
      // 「国家地图先改成《南方海角》，世界地图不要了」）。
      cape: REGION.cape || "南方海角",
      // 三层（用户 m03197 第 7 条）：世界 → 国家 → 城市 → 探索点。
      // 前端默认只显示「当前城市周边」，另外两个按钮切到国家/世界。
      nations: NATIONS.map((n) => ({
        id: n.id,
        label: n.label,
        desc: n.desc,
        capital: n.capital,
        x: n.x,
        y: n.y,
        // 国家地图（用户 m09088）：只有托里斯汀画了全境底图，其余国家还没有，
        // 前端拿不到 map 就退回「国名 + 都城」那版排列。
        map: NATION_MAP[n.id] || null,
        cities: n.cities.map((c) => {
          // 这一带还活着的点（已从底图上删掉的采集点不算，否则城卡片上的
          // 「N 个采集点」会把已经不存在的点也数进去）。
          const here = REGION_PLACES.filter(
            (p) => p.city === c.id && (p.kind !== "wild" || isLiveSpot(p.id)),
          );
          return {
            id: c.id,
            label: c.label,
            nation: n.id,
            x: c.x,
            y: c.y,
            // nx/ny = 在国家全境底图上的百分比坐标；没画的城退回世界坐标
            nx: c.nx ?? c.x,
            ny: c.ny ?? c.y,
            desc: c.desc,
            // mine = 当前据点（用户 m03131 换了据点之后，标记要跟着走）
            mine: c.id === (w.base || CITY.id),
            // 去过没有：只有到过一次的城，才允许把它当据点、才让去它的城外围
            visited: !!(w.visitedCities || {})[c.id],
            spots: here.length,
            open: here.filter((p) => p.kind === "wild").length,
            // 每座城自己那张「城外这一带」的底图（用户 m1346）
            area: AREA_MAPS[c.id]
              ? {
                  image: AREA_MAPS[c.id].image,
                  small: AREA_MAPS[c.id].small,
                  city: AREA_MAPS[c.id].city,
                  // 用户 m04420 第 3 条：「采集点不显示没配置的 Lv6 点，都没配置但是显示了」。
                  // 2026-11-16 那批五/六阶点只配了坐标和掉落，`place-<id>.webp` 一张没画，
                  // 摆在地图上点进去是破图（见 art.mjs 的说明）。这里直接不放出来 ——
                  // 等哪天补齐插画，重启后 hasPlaceArt() 认出文件就自动回到图上。
                  //
                  // 2026-11-20 用户 m05519（截图红框圈着「苔石镇周边」顶上那颗 `Lv6 虚空织机`）：
                  // 「6级的图还在这没删掉」—— 那 17 张立绘后来补齐了，hasPlaceArt 全变 true，
                  // 于是六阶点又自己回到区域图上。所以除了「有没有图」，这里再加一道阶位闸：
                  // **六阶（Lv100+）的点不画在区域图上**，玩家这一带根本去不了。
                  // 五阶（Lv80~）暂时留着 —— 要不要一并挡掉等用户拍板。
                  spots: AREA_MAPS[c.id].spots
                    .map((s) => {
                      const p = REGION_PLACES.find((x) => x.id === s.id);
                      if (!p) return null;
                      if ((Number(p.tier) || 1) >= AREA_HIDE_TIER) return null;
                      if (!hasPlaceArt(p.id)) return null;
                      return {
                        id: p.id,
                        label: p.label,
                        kind: p.kind,
                        tier: p.tier || 1,
                        // 2026-12-01 用户 m02397 第①条：「界面不再显示几阶，显示实际等级 Lv.xx」。
                        // REGION_PLACES 只有 tier（来自 PLACE_TIER），等级和 boss 在 places.mjs 那张表上，
                        // 所以按 id 再回查一次；tier 仍留着做上色/准入判断。
                        level: Number((PLACES.find((x) => x.id === p.id) || {}).level) || 0,
                        // 带 boss 的点要在图上多一个图标（用户 m02397 第③条）。
                        boss: !!(PLACES.find((x) => x.id === p.id) || {}).boss,
                        x: s.x,
                        y: s.y,
                        labelTop: !!p.labelTop,
                      };
                    })
                    .filter(Boolean),
                  // 藏了几个（图上不画，但面板上照样有这地方，别让人以为掉了）。
                  hidden: AREA_MAPS[c.id].spots.filter((s) => {
                    const p = REGION_PLACES.find((x) => x.id === s.id);
                    if (!p) return true;
                    return (Number(p.tier) || 1) >= AREA_HIDE_TIER || !hasPlaceArt(p.id);
                  }).length,
                }
              : null,
          };
        }),
      })),
      // 当前据点（用户 m03131：换据点就是换了 current 和整张城内地块）
      current: w.base || CITY.id,
      base: w.base || CITY.id,
      // 去过的城（前端据此判断「能不能换到这儿」）
      visitedCities: Object.keys(w.visitedCities || {}),
      // 城市点（kind=city）和「以后才开放」的点（kind=locked）本来就不在区域底图上，
      // 它们要留在全境图里；只有 wild 采集点才按 isLiveSpot 过滤。
      places: REGION_PLACES.filter((p) => p.kind !== "wild" || isLiveSpot(p.id)).map((p) => ({
        id: p.id,
        label: p.label,
        kind: p.kind,
        x: p.x,
        y: p.y,
        desc: p.desc,
        enter: p.enter || null,
        img: p.img || null,
        // 标签默认画在点下方；相邻点太近的那几个画上方，免得两行字叠在一起
        labelTop: !!p.labelTop,
        nation: p.nation || null,
        city: p.city || null,
        tier: p.tier || 1,
        // 2026-12-01 用户 m02397：全境图上的点也带真实等级与头目标记（REGION_PLACES 本身没有这两项）。
        level: Number((PLACES.find((x) => x.id === p.id) || {}).level) || 0,
        boss: !!(PLACES.find((x) => x.id === p.id) || {}).boss,
        near: p.near !== false,
      })),
    },
    // 等级（用户 m02685/m03197）：炼金与战斗两条线，面板右上角显示。
    levels: (() => {
      const lv = ensureLevels(w);
      return {
        alchemy: publicTrack(lv.alchemy),
        battle: publicTrack(lv.battle),
      };
    })(),
    // 怪物图鉴（用户 m04313）：跟素材图鉴一样，全部列出来、没见过的灰着。
    // 摆在世界层而不是 workshop 层 —— 战斗跟工房没关系。
    enemies: (() => {
      // 用户 m05744 第 4 条：把「遇见过的地方」和「击败次数」一起给前端。
      const book = enemyBook(w.enemiesSeen || {}, w.enemiesMet || {}, w.enemiesBeaten || {});
      return {
        seen: book.filter((e) => e.seen).length,
        total: book.length,
        // 打赢过的种类数 + 总击杀数（以后做成就直接读这两个）
        beatenKinds: book.filter((e) => e.beaten > 0).length,
        beatenTotal: book.reduce((n, e) => n + (e.beaten || 0), 0),
        list: book,
      };
    })(),
    photos: w.photos.map(
      ({ photoId, place, capturedAt, caption, assetVersion, scene }) => ({
        photoId,
        assetVersion: assetVersion || "original",
        place,
        capturedAt,
        caption: displayCaption(caption, place, scene, photoId),
      }),
    ),
    travel: {
      photos: w.photos.map(
        ({ photoId, place, capturedAt, caption, assetVersion, scene }) => ({
          photoId,
          assetVersion: assetVersion || "original",
          place,
          capturedAt,
          caption: displayCaption(caption, place, scene, photoId),
        }),
      ),
      phase: trip ? (trip.phase === "camp" ? "camp" : "away") : "home",
      destination: trip?.place.label,
      note: trip?.note,
      returnAt: trip?.returnAt,
      // 帐篷续轮（用户 m02471）：第几轮 / 最多几轮 / 扎营到什么时候。
      round: trip?.round || 1,
      rounds: trip?.rounds || null,
      camp: trip?.phase === "camp" ? trip.camping : null,
      campBlocker: trip ? canCamp(w, trip) : null,
      // 用户 m00448 第 3 条：上一次「想出门但被拒」的真实原因（见 depart 的 fail）。
      // 适配层/网页端都直接念这句，不要再自己猜「是不是刚回来太近」。
      lastRefusal: w.travel.lastRefusal
        ? {
            at: w.travel.lastRefusal.at,
            message: w.travel.lastRefusal.message,
            destination: w.travel.lastRefusal.destination,
          }
        : null,
    },
    kitchen: {
      menuDay: supply.day,
      capacity: 12,
      total: Object.values(w.stock).reduce((a, b) => a + b, 0),
      autoRestock: {
        enabled: w.autoRestock?.enabled === true,
        lastAt: Number(w.autoRestock?.lastAt) || 0,
        lastItems: Array.isArray(w.autoRestock?.lastItems)
          ? w.autoRestock.lastItems
          : [],
      },
      items: MENU.map(([id, label, gain]) => ({
        id,
        label,
        gain,
        kind: gain === 30 ? "food" : "drink",
        count: w.stock[id] || 0,
        icon: `/assets/food-${id}-v2.webp`,
        availableToday: supply.food.includes(id),
      })),
    },
    feeding: {
      portions: feeds.length,
      visitors: new Set(feeds.map((x) => x.actor.qq || x.actor.visitor)).size,
    },
    // 炼金工房：储物箱 / 大锅 / 商品架 / 装备 / 配方书 / 商会委托
    workshop: {
      ...publicWorkshop(w, now),
      // 2026-12-26：学园学分（学校委托额外给、校长室兑换 3.5 阶装备）。
      credits: Number(ensureWorkshop(w).credits) || 0,
      // 2026-12-28 v2：累计获得（终身总账，供任务链「累计获得学分/工票」门槛显示）。
      creditsEarned: Number(ensureWorkshop(w).creditsEarned) || 0,
      creditShop: creditShop(w, now),
      creditCity: (w.base || "salin") === "manaliaacad",
      // 2026-12-28：船坞工票（浮空各城每日委托 + 云海造船各段给，空港船坞兑换料包）。
      dockTickets: Number(ensureWorkshop(w).dockTickets) || 0,
      dockTicketsEarned: Number(ensureWorkshop(w).dockTicketsEarned) || 0,
      dockShop: dockShop(w, now),
      dockCity: (w.base || "salin") === "skyport",
    },
    // 后花园（用户 m13588）：6 块地现在长到哪、有哪些种子、最近收成
    garden: publicGarden(w, now),
    // 后院鱼池（用户 m00703 第 11 条）：2 个格子、鱼苗、最近捞上来的
    pond: publicPond(w, now),
    // 出行面板要显示「这次带回来什么」。回来后 current 会变成 null、
    // trip 挪进 pending，所以要退回去找最近那趟 —— 否则刚回家那一眼 loot 是空的。
    gather: (() => {
      const back =
        trip ||
        w.travel.pending[w.travel.pending.length - 1] ||
        null;
      // 2026-11-20 用户 m04568：「这边有采集点说明，那么对应的如果携带对应的工具
      // 就可以额外获取素材，比如钓鱼，采矿等等」。
      // 加成本身 2026-11-19（m02553 第 4 条）就已经按活计分开算了（eff.job），
      // 但只活在结算里、面板上一个字都没有 —— 她根本不知道带镐去矿点有用。
      // 这里把「这一趟带对工具能多拿多少」原样吐出来，前端在采集点详情里写一行。
      const effNow = effects(w);
      const jobOf = (action) => {
        const b = effNow.job?.[action] || {};
        const rare = Number(b.rare) || 0;
        const extra = Number(b.extra) || 0;
        return {
          rare,
          extra,
          // 通用件（矿工灯/罗盘/提灯）那份是不分活计的，跟着一起说，
          // 否则面板上只写「镐 +20%」会让人以为别的工具没用。
          rareAll: Number(effNow.rare) || 0,
          extraAll: Number(effNow.extra) || 0,
        };
      };
      return {
        phase: trip ? (trip.phase === "camp" ? "camp" : "away") : "home",
        // 帐篷续轮（用户 m02471）：界面要说清「第几轮 / 还能续几轮 / 正在扎营到几点」。
        round: trip?.round || (back?.round || 1),
        rounds: trip?.rounds || back?.rounds || null,
        camp: trip?.phase === "camp" ? trip.camping : null,
        campBlocker: trip ? canCamp(w, trip) : null,
        totalLoot: trip?.totalLoot || back?.totalLoot || [],
        // 这一趟从怪身上掉的任务道具（「丢失的XXXX」那类）。
        // 跟素材分开列：它不进储物箱、不能卖，只是要拿回城去交。
        taskDrops: (trip?.taskDrops || back?.taskDrops || []).map((d) => ({
          id: d.item,
          count: d.count,
          label: taskItemLabel(d.item),
          task: d.task,
        })),
        destination: trip?.place.label || back?.place.label,
        // 这一趟是采药、采矿还是钓鱼——界面文案要跟着换，别一律写「找材料」。
        action: trip?.place.action || back?.place.action || null,
        actionLabel: trip?.place.actionLabel || back?.place.actionLabel || "采集",
        loot: trip?.gathered || back?.gathered || [],
        // 这一趟打过架没有：回来播报、相册文案、面板都要说一句。
        battle: trip?.battle || back?.battle || null,
        bag: trip?.backpack || w.backpack,
        estimateAt: trip?.returnAt,
        returnedAt: !trip && back?.returnedAt,
        // 网页端「让她出门」的候选地：名字、耗时、简介、会掉什么。
        // 2026-11-08 用户要求点开一个地方先看预览（地图/简介/可采集素材/可获取物），
        // 所以这里把掉落表按名字列出来——只给名字和大致稀有度，不给权重。
        //
        // 2026-12-09 鱼鱼反馈 fb:mxfcpn4v-16edee（用户 m110459「已经删除的采集点没删干净」）：
        // 以前这里是 PLACES 全表，18 个已经从 AREA 底图上删掉的高阶点（月沉神殿、镜渊、
        // 虚空织机……）照样混在候选里，桥接就把它们念进「地图上能去哪」了。
        // 能不能去一律以 AREA_MAPS 有没有摆这个点为准（见 region.mjs 的 isLiveSpot）。
        places: PLACES.filter((p) => isLiveSpot(p.id)).map((p) => ({
          id: p.id,
          label: p.label,
          kind: p.kind,
          terrain: p.terrain || "forest",
          terrainLabel: terrainLabel(p.terrain),
          action: p.action || "herb",
          actionLabel: p.actionLabel || "采集",
          min: p.min,
          max: p.max,
          nightOnly: !!p.nightOk,
          local: !!p.local,
          // 2026-11-19 用户 m00448 第 3 条（「她不知道能去哪」的连带问题）：
          // `local` 是 places.mjs 里写死的「出后门就到」，全表只标了 meadow 一个 ——
          // 拿它筛「能不能出门」会只剩 1 个点。真正能不能去只看两件事：
          // ①这一带是不是当前据点（depart 的据点门），②阶位够不够（depart 的准入门）。
          // 所以这里把这两个判据原样吐出来，前端和适配层都别再自己猜。
          // 注意：老的 9 个点（meadow/forest/spring…）不在 REGION_PLACES 里，
          // regionPlace 返回 null —— depart() 对它们不做据点校验，这里也照办（算 here）。
          here: !!w.sandbox?.allMaps ||
            !regionPlace(p.id)?.city ||
            regionPlace(p.id)?.city === (w.base || CITY.id),
          tierOk: !!w.sandbox?.allMaps || (p.tier || 1) <= (() => {
            const lv = ensureLevels(w);
            return Math.max(
              tierOfLevel(lv.alchemy.level),
              tierOfLevel(lv.battle.level),
            ) + 1;
          })(),
          tier: p.tier || 1,
          // 2026-12-01 用户 m02397：地点详情页也改说「Lv.xx」而不是「N 阶」，
          // 带 boss 的点还要挂一个标记。
          level: Number(p.level) || 0,
          boss: !!p.boss,
          desc: p.desc || "",
          // 用户 m04420 第 3 条：没画插画的高阶点（17 个）别拿破图糊弄 ——
          // 前端拿 hasArt 决定是画图还是画一个「插画还没画」的占位牌。
          image: `/assets/place-${p.id}.webp`,
          hasArt: hasPlaceArt(p.id),
          // 自定义属性池的点：本阶筛空时 materials 不拿别的料冒充（真实 lootTableOf 已不塞无关料）
          materials: lootTableOf(p).map(([id]) => {
            const m = material(id);
            return m ? { id, label: m[1], tier: m[2] } : { id, label: id, tier: 1 };
          }),
          // 2026-11-11 用户 m04227 / 拍板 20C：面板改成按阶归并显示
          // 「一阶随机（12 种）· 草/木/果 80%」+「看看有哪些」，不再铺 30 张卡片。
          lootRows: lootRows(p, tierOfLevel(levelsOf(w).alchemy.level)),
          lootTier: p.tier || 1,
          env: p.env || [],
          // 会碰上什么（用户 m04332）：面板上按「怪物类型」一行铺开。
          enemies: enemiesAt(p.id, p),
          // 这地方一趟最多可能遇上几场（连战概率递减，写出来让她有数）。
          battles: encounterPlan(p).max,
          // 2026-11-20 用户 m04568：带对工具能多拿 —— 面板要能说清「去矿点带镐有用」。
          job: p.action || "herb",
          jobBonus: jobOf(p.action || "herb"),
          souvenirs: (p.souvenir || []).map(([, label]) => label),
        })),
        nightNow: nightHour(now) >= 19 && nightHour(now) < 23,
      };
    })(),
    // 称号（洛奇式头衔）：面板数据直接来自 titles.mjs 的 titlePanel（隐藏且未解锁的
    // 不泄露 title/prefix/desc/previewName/quote）。baseName 是角色本名，前端拿它
    // 和 displayPrefix / wornPrefix 拼主界面名字展示。
    titles: (() => {
      const p = titlePanel(w, now);
      return { ...p, baseName: "鱼鱼" };
    })(),
  };
}
