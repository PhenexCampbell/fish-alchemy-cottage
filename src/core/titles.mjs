// 称号系统（洛奇 Mabinogi 式头衔）——纯数据 + 纯函数模块。
//
// ⚠️ 零循环依赖：只 import `achievements.mjs` 的 `syncCounters`（老存档回填计数器用；
//    achievements.mjs 不 import 本文件，不成环），其余一律直接读存档字段 ——
//    **绝不 import world.mjs / workshop.mjs**。
//
// ─────────────────────────────────────────────────────────────────────────────
// 【核实过的 workshop.effects() 合法 key（2027-01-01 读 src/core/workshop.mjs:277-422、
//   src/core/alchemy.mjs:3043-3200、src/core/world.mjs、src/core/combat.mjs 核对）】
//   —— 标题的 effect 是**直接叠到 effects(w) 返回的 out 上**的（主代理在 effects() 末尾合并
//      titleBonus(w)）。所以这里写的数值就是「加到 out[k] 上」的增量，符号口径如下：
//   atk / mag / def / mdef / spd / hp / mp / sp —— 战斗/面板数值（装备那份已乘过品质倍率）。
//   rare   —— 稀有素材概率加法（+0.04 = +4%）。world.mjs settle: rollLoot({rare}).
//   extra  —— 「多带一件」概率加法。world.mjs settle: if (eff.extra>0 && rand<eff.extra) 多带一件
//             （⚠️ 负数在现有代码里不生效，纯负面标题别用 extra 当主惩罚）。
//   bonus  —— 炼金品质分加成。workshop.mjs:668 读 effW.bonus 拿 craftSkillBonus，但那里是
//             `Math.min(10, Math.max(0, effW.bonus))` —— **负值会被夹成 0**！要让 bonus 负值
//             真生效，主代理需把这里改成允许负数（如 `Math.min(10, Number(effW.bonus) || 0)`）。
//   duration —— 出行时长**倍率**（out.duration 起始 1；写 +0.35 → 1.35 倍时长，更慢；-0.08 → 快 8%）。
//             world.mjs:1222 routeMul = eff.duration.
//   energy   —— 出行精力消耗**倍率**（out.energy 起始 1；tripEnergy = 5 * eff.energy）。
//             ⚠️ 符号跟装备的 nominal e.energy 相反：effectsOf 里是 `out.energy -= se.energy`
//             （装备写 e.energy>0 = 省精力），而本文件的 effect 是叠在 out 上的倍率增量 ——
//             **+0.15 = 精力消耗 +15%（更累），-0.10 = 精力消耗 -10%（更省）**。
//   buyRate  —— 买入折扣：price * (1 - buyRate)。正数 = 便宜（+0.03 → 买价 -3%），
//             负数 = 变贵（-0.1 → 买价 +10%）。⚠️ 现有 effects():407 是 `Math.max(0, ...)`，
//             会把负值夹成 0 → 合并 titleBonus 时要在那一行之后加（不要过 Math.max(0)）。
//   sellBonus —— 卖价加成：price * (1 + sellBonus)。正数 = 卖得贵，负数 = 卖亏。
//   guard    —— 受到的伤害减少比例（combat 里 clamp 0~0.7）。只写正值。
//   first    —— 第一回合额外伤害比例（clamp 0~1）。例：0.05 = 首回合 +5% 伤害。
//   pierce   —— 无视防御比例（clamp 0~0.6）。
//   weaken   —— 敌人攻击削弱比例（clamp 0~0.6）。
//   flee     —— 遭遇率降低比例（clamp 0~0.5）。正数 = 更少遇敌。
//   materialSave / mealMood / restMood / mood / mpRegen / spRegen —— 均已在 effects() 外层生效
//             （restMood/mealMood 在 world.mjs 旅社歇脚/吃饭处读；mood 在战斗胜利时加心情；
//              mpRegen/spRegen clamp 0~0.2）。
//   ✖ crit —— **不是** effects() 汇总出来的字段（grep 证实只有技能 use.crit），所以本表
//             **一枚都没用 crit**；「奇装异服 / 丝血反杀」改用 first（首回合伤害）。
//
// 【需要主代理额外接线的新 key（不在 effects() 里，先在注释里约定语义）】
//   fishRate / mineRate / herbRate —— 活计成功率修正（加法）。
//       负值：本趟该活计有 min(0.9, |rate|) 的概率「失手 / 空军」→ 产出清空（可只留 0~1 件垃圾）
//             + 发一条 job_whiff 事件（前端/播报一定要能看到「空军了！」）。
//       正值：该活计本趟额外产出概率 +rate（多 1 件；参考 rollLoot 的 rare 思路）。
//       落点：world.mjs settle() 的采集结算（约 670~790 行，rollLoot / rollJobBonus 前后），
//       按 trip.place.action 取：fishing→fishRate，mining→mineRate，herb→herbRate。
//       读的是 effects(w)，所以主代理在 effects() 末尾合并 titleBonus 即可传到这里。
//   brewFailAdd —— 炼金炸锅率**绝对增量**（+0.05 = 炸锅概率 +5%）。
//       落点：workshop.mjs craft() 的 slipMul（约 678 行，brew(..., {slipMul})）。基础炸锅概率
//       是 BREW_SLIP_CHANCE(0.08) * slipMul，所以想加 0.05 绝对概率可令
//       slipMul *= (1 + effW.brewFailAdd / 0.08)（或在 alchemy.brew 的 slip 判定处直接 + add）。
// ─────────────────────────────────────────────────────────────────────────────
//
// 【状态结构 w.titles】
//   { unlocked: {id: ts}, worn: "", wornAt: 0,
//     streaks: {...}, stats: {...}, lifeFlags: {...} }
//   ensureTitles(w) 幂等补全。老存档没有 w.titles → 第一次调用任何钩子时自动建。
//
// 【主代理挂钩点（每个钩子自己 try/catch，绝不抛错炸主流程，返回值是新解锁的 id 数组）】
//   fireTitleEvent(w, type, payload, now, events)
//     brew         ← workshop.mjs craft()：{ score, quality, isFail }
//     potionDrunk  ← workshop.mjs drinkPotion() 末尾：{ negative, recipeId }
//     battle       ← world.mjs 每场 fight() 结算后：{ won, rounds, hpRatioLeft, noDamage, enemyTier,
//                    enemyFamily, enemyId, isBoss, weaponless, gold? }
//     tripStart    ← world.mjs 出门（depart）：{ placeId, action, weatherKind }
//     tripEnd      ← world.mjs 这趟真的回家（settle/arrive 结尾）：{ placeId, action, lootIds, lootCount,
//                    fishCount, enemyFights, allLost, weatherKind, camped? }
//     cityVisit    ← world.mjs city_visit：{ placeId, hit, positive }
//     trade        ← 买卖处（shopBought / shelf_sell / stall_sell）：{ kind:"buy"|"sell", gold, cheap,
//                    highPrice, lowPrice? }
//     openBox      ← 拆神秘配方/开卷轴：{ gotNew }
//     garden       ← gardenHarvest(All)：{ harvestCount }
//     sleepOrRest  ← 睡觉/歇脚/旅社：{ dayKey }（不传就用 now 的北京日）
//     crossCity    ← travel_city / 传送阵 / 飞艇码头：{ kind? }（可选）
//   其它（结算 / 每 10 分钟 tick / 面板打开）里调 syncTitles(w, now, events) 即可检查解锁
//   （包括「摸鱼」系列：syncTitles 会按 travel.history 最后出门时间刷新 lazyDays）。
//   佩戴后属性：在 workshop.effects() 的 return out 之前 `Object.assign` 式合并 titleBonus(w)。
//   事件：events.push({ id, type:"title_unlocked", at, data:{ id, name, prefix, effect, quote } })。
//   前端/播报可按 data.id 或 data.name 展示。
//
// 【进度速查：本模块统计的 stats / streaks 字段（都可由钩子维护）】
//   streaks: perfectBrew, failBrew, brewNoFail, winNoHit, winStreak, loseStreak, loseTier2,
//            tripWhiff(钓鱼连续空军趟), miningShort(连续采矿<3), herbShort(连续采药<5),
//            peaceTrips(连续无战斗趟), openBoxNew(连续新配方), openBoxRepeat(连续重复),
//            positiveTaleStreak(连续正面奇遇)
//   stats:   brewLate, brewDays{last,streak}, earlyDays{last,streak}, nightDays{last,streak},
//            morningTripDays{last,streak}, lowEnergyDays{last,streak}, potionDrunk, negativePotion,
//            bestDayDistinct, lostTotal, clutchWins(≤5%), desperateWins(≤10%), oneShotKills,
//            comebacks, lostWalks(遇敌≥5场趟数), thunderTrips, rainTrips, rainLost,
//            jokeGearTrips, campTrips, crossCity, bestDaySpots, airForceTrips, sellGoldTotal,
//            buyGoldTotal, buyCount, cheapBuys, highSells, lowSells, bestSale, openBoxCount,
//            sleepyDays, restTotal, napCount, restDayCount, lazyDays(由 syncTitles 刷新),
//            lazyBreaks, gardenBigHarvests, fatFishingTrips
//   lifeFlags: lostToBee, lostToSlime, lostToMouse, lostToFish, lostToBug, lostToBoss, rookieWin,
//            nearWinGiant, underdogWin, barehandWin, oneShotGoblin, luckyGold
//
import { randomUUID } from "node:crypto";
// 仅读计数回填：achievements.mjs 不 import 本文件，不会成环（也不 import world/workshop）。
import { syncCounters } from "./achievements.mjs";

export const TITLE_COOLDOWN_MS = 10 * 60 * 1000;
const BJ = 28800000;
const DAY_MS = 86400000;

/** 八大分类（顺序就是面板展示顺序）。 */
export const TITLE_CATS = ["凡人魔物", "炼金欧黑", "战斗猎手", "财富工坊", "旅行奇遇", "黑历史与自嘲", "摸鱼宅家", "生活碎片"];

/** 主代理接线用的 key 清单（live = effects() 原生就认，extra = 需要新接线）。 */
export const TITLE_EFFECT_KEYS = {
  live: [
    "atk", "mag", "def", "mdef", "spd", "hp", "mp", "sp", "bonus", "rare", "extra",
    "duration", "energy", "buyRate", "sellBonus", "guard", "first", "pierce", "weaken",
    "flee", "materialSave", "mealMood", "restMood", "mood", "mpRegen", "spRegen",
  ],
  extra: ["fishRate", "mineRate", "herbRate", "brewFailAdd"],
};

const bjHour = (now) => new Date(now + BJ).getUTCHours();
const bjDay = (now) => new Date(now + BJ).toISOString().slice(0, 10);
const prevDay = (day) => new Date(Date.parse(day + "T00:00:00Z") - DAY_MS).toISOString().slice(0, 10);

const sumObj = (o) => Object.values(o || {}).reduce((a, n) => a + (Number(n) || 0), 0);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const cGet = (w, key) => num(w?.achievements?.counters?.[key]);
const ST = (w) => w?.titles?.streaks || {};
const SU = (w) => w?.titles?.stats || {};
const LF = (w) => w?.titles?.lifeFlags || {};

// 旧字段兜底（老存档哪怕 achievements.counters 还没被 syncCounters 回填，也能把进度推出来）
const cBrew = (w) => Math.max(cGet(w, "brew"), sumObj(w?.workshop?.crafted));
const cBrewFail = (w) => Math.max(cGet(w, "brewFail"), Array.isArray(w?.workshop?.fails) ? w.workshop.fails.length : 0);
const cGather = (w) => Math.max(cGet(w, "gather"), sumObj(w?.workshop?.gained));
const cSell = (w) => Math.max(cGet(w, "sell"), Array.isArray(w?.workshop?.sales) ? w.workshop.sales.length : 0);
const cPhoto = (w) => Math.max(cGet(w, "photo"), Array.isArray(w?.photos) ? w.photos.length : 0);
const cCityVisit = (w) => Math.max(cGet(w, "cityVisit"), sumObj(w?.city?.visits));
const cCityTale = (w) => Math.max(cGet(w, "cityTale"), Object.keys(w?.city?.tales || {}).length);
const cGarden = (w) => Math.max(cGet(w, "gardenHarvest"), num(w?.garden?.total));
const cPond = (w) => Math.max(cGet(w, "pondHarvest"), num(w?.pond?.total));
const cLearn = (w) => Math.max(cGet(w, "learnRecipe"), Array.isArray(w?.workshop?.known) ? w.workshop.known.length : 0);
const cTaskDone = (w) => Math.max(cGet(w, "taskDone"), Object.keys(w?.tasks?.done || {}).length);
const cWorkDone = (w) => Math.max(cGet(w, "workDone"), (w?.travel?.history || []).filter((t) => t?.isJob).length);
const cHunt = (w) => Math.max(cGet(w, "hunt"), sumObj(w?.enemiesBeaten));
const cCities = (w) => {
  const a = Object.keys(w?.visitedCities || {}).filter((k) => w.visitedCities[k]).length;
  const b = Object.keys(w?.achievements?.footprints?.cities || {}).filter((k) => w.achievements.footprints.cities[k]).length;
  return Math.max(a, b);
};
const cCampTrips = (w) => {
  const h = (w?.travel?.history || []).filter((t) => (Number(t?.round) || 1) >= 2 || t?.camped === true).length;
  return Math.max(num(SU(w).campTrips), h);
};
const maxStack = (w) => {
  let m = 0;
  for (const n of Object.values(w?.workshop?.materials || {})) m = Math.max(m, num(n));
  return m;
};

const blankStreaks = () => ({
  perfectBrew: 0, failBrew: 0, brewNoFail: 0, winNoHit: 0, winStreak: 0, loseStreak: 0,
  loseTier2: 0, tripWhiff: 0, miningShort: 0, herbShort: 0, emptyTrip: 0, peaceTrips: 0,
  openBoxNew: 0, openBoxRepeat: 0, positiveTaleStreak: 0,
});
const blankStats = () => ({
  brewLate: 0, potionDrunk: 0, negativePotion: 0, potionDayKey: "", potionDaySet: {},
  bestDayDistinct: 0, lostTotal: 0, clutchWins: 0, desperateWins: 0, oneShotKills: 0,
  comebacks: 0, lostWalks: 0, thunderTrips: 0, rainTrips: 0, rainLost: 0, jokeGearTrips: 0,
  campTrips: 0, crossCity: 0, bestDaySpots: 0, spotDayKey: "", spotDaySet: {}, airForceTrips: 0,
  sellGoldTotal: 0, buyGoldTotal: 0, buyCount: 0, cheapBuys: 0, highSells: 0, lowSells: 0,
  bestSale: 0, openBoxCount: 0, sleepyDays: 0, restTotal: 0, napCount: 0, restDay: "",
  restDayCount: 0, lazyDays: 0, lazyBreaks: 0, gardenBigHarvests: 0, fatFishingTrips: 0,
  brewDays: { last: "", streak: 0 }, earlyDays: { last: "", streak: 0 },
  nightDays: { last: "", streak: 0 }, morningTripDays: { last: "", streak: 0 },
  lowEnergyDays: { last: "", streak: 0 },
});
const blankFlags = () => ({
  lostToBee: false, lostToSlime: false, lostToMouse: false, lostToFish: false, lostToBug: false,
  lostToBoss: false, rookieWin: false, nearWinGiant: false, underdogWin: false, barehandWin: false,
  oneShotGoblin: false, luckyGold: false,
});

/** 幂等补全 w.titles（不改已有值）。返回 w.titles。 */
export function ensureTitles(w) {
  if (!w || typeof w !== "object") return null;
  if (!w.titles || typeof w.titles !== "object") w.titles = {};
  const t = w.titles;
  if (!t.unlocked || typeof t.unlocked !== "object") t.unlocked = {};
  if (typeof t.worn !== "string") t.worn = "";
  if (!Number.isFinite(Number(t.wornAt))) t.wornAt = 0;
  if (!t.streaks || typeof t.streaks !== "object") t.streaks = blankStreaks();
  if (!t.stats || typeof t.stats !== "object") t.stats = blankStats();
  if (!t.lifeFlags || typeof t.lifeFlags !== "object") t.lifeFlags = blankFlags();
  const ds = blankStreaks();
  for (const k of Object.keys(ds)) if (t.streaks[k] === undefined) t.streaks[k] = ds[k];
  const du = blankStats();
  for (const k of Object.keys(du)) {
    if (du[k] && typeof du[k] === "object") {
      if (!t.stats[k] || typeof t.stats[k] !== "object" || Array.isArray(t.stats[k])) t.stats[k] = { ...du[k] };
      for (const kk of Object.keys(du[k])) if (t.stats[k][kk] === undefined) t.stats[k][kk] = du[k][kk];
    } else if (t.stats[k] === undefined) {
      t.stats[k] = du[k];
    }
  }
  const df = blankFlags();
  for (const k of Object.keys(df)) if (t.lifeFlags[k] === undefined) t.lifeFlags[k] = df[k];
  return t;
}

// 连续天计数：same day → 不变；昨天 → +1；否则从 1 重开。
function markDay(bucket, day) {
  if (!bucket || typeof bucket !== "object" || !day) return;
  if (bucket.last === day) return;
  bucket.streak = bucket.last && prevDay(day) === bucket.last ? (Number(bucket.streak) || 0) + 1 : 1;
  bucket.last = day;
}

// 摸鱼系列：按 travel.history 最后一次出门（或当前出门中）距 now 的整天数刷新 stats.lazyDays。
function refreshIdle(w, now) {
  const su = w.titles.stats;
  const tr = w.travel || {};
  if (tr.current) { su.lazyDays = 0; return; }
  let last = 0;
  const trips = [...(tr.history || []), ...(tr.pending || [])];
  for (const t of trips) {
    const at = num(t?.departedAt) || num(t?.returnedAt);
    if (at > last) last = at;
  }
  if (!last) { su.lazyDays = 0; return; }
  su.lazyDays = Math.max(0, Math.floor((now - last) / DAY_MS));
}

// ─────────────────────────────────────────────────────────────────────────────
// 称号表（99 枚 · 8 类）
//   { id, title(短名), prefix(前缀), desc(达成条件), hint(暧昧提示), cat, group, hidden,
//     target, effect, progressOf(w), quote(鱼鱼第一人称吐槽) }
// ─────────────────────────────────────────────────────────────────────────────
export const TITLE_DEFS = [
  // ══════════════════ 一、凡人魔物（12）——洛奇「凡人与魔物」系列 ══════════════════
  {
    id: "lost_bee", title: "输给野蜂的", prefix: "输给野蜂的", cat: "凡人魔物", group: "洛奇·凡人与魔物", hidden: false,
    desc: "第一次被一阶的野蜂群蛰得落荒而逃。", hint: "弱小的一阶怪里，总有一位是你的克星。",
    target: 1, effect: { def: 2, mag: -3 },
    progressOf: (w) => (LF(w).lostToBee ? 1 : 0),
    quote: "……我被野蜂追着蛰了三条街。行吧，「输给野蜂的鱼鱼」，我把这个头衔当勋章领了。",
  },
  {
    id: "lost_slime", title: "败给苔藓团的", prefix: "败给苔藓团的", cat: "凡人魔物", group: "洛奇·凡人与魔物", hidden: false,
    desc: "被一阶的苔藓团（slime）打退了。", hint: "一滩绿色的东西，也能让人记住教训。",
    target: 1, effect: { def: 2, spd: -3 },
    progressOf: (w) => (LF(w).lostToSlime ? 1 : 0),
    quote: "苔藓团……我居然输给了一滩绿色的东西。今天这名字我认了。",
  },
  {
    id: "lost_mouse", title: "被土鼠掀翻的", prefix: "被土鼠掀翻的", cat: "凡人魔物", group: "洛奇·凡人与魔物", hidden: false,
    desc: "被一阶的田埂土鼠（mouse）打退了。", hint: "田埂上最小的那一位，你打过它吗？",
    target: 1, effect: { def: 2, spd: -2 },
    progressOf: (w) => (LF(w).lostToMouse ? 1 : 0),
    quote: "田鼠都比我能打，传出去我还怎么在工房混啊！",
  },
  {
    id: "lost_fish", title: "被鱼甩上岸的", prefix: "被鱼甩上岸的", cat: "凡人魔物", group: "洛奇·凡人与魔物", hidden: false,
    desc: "被一阶的鱼类怪打退了。", hint: "钓鱼的人，偶尔也会被鱼钓。",
    target: 1, effect: { def: 2, atk: -2 },
    progressOf: (w) => (LF(w).lostToFish ? 1 : 0),
    quote: "鱼把我甩上了岸？？这河里到底谁才是钓鱼佬啊！",
  },
  {
    id: "lost_bug", title: "被虫子追着跑的", prefix: "被虫子追着跑的", cat: "凡人魔物", group: "洛奇·凡人与魔物", hidden: false,
    desc: "被一阶的昆虫类怪（野蜂除外）打退了。", hint: "个头小不代表好惹。",
    target: 1, effect: { spd: 3, def: -2 },
    progressOf: (w) => (LF(w).lostToBug ? 1 : 0),
    quote: "被虫追着跑的样子一定很狼狈……你们不许笑！",
  },
  {
    id: "lost_boss", title: "被头目一巴掌拍飞的", prefix: "被头目一巴掌拍飞的", cat: "凡人魔物", group: "洛奇·凡人与魔物", hidden: false,
    desc: "被头目打退了。", hint: "大头目的一巴掌，能记很久。",
    target: 1, effect: { def: 3, spd: -2 },
    progressOf: (w) => (LF(w).lostToBoss ? 1 : 0),
    quote: "被头目一巴掌拍飞……下次我会站得更稳的。",
  },
  {
    id: "rookie", title: "初生牛犊", prefix: "初生牛犊", cat: "凡人魔物", group: "洛奇·凡人与魔物", hidden: false,
    desc: "战斗等级不高于 Lv.10 时，打倒一只 2 阶以上的怪。", hint: "初生牛犊不怕虎——那二阶的怪呢？",
    target: 1, effect: { atk: 6, def: 4, hp: 20 },
    progressOf: (w) => (LF(w).rookieWin ? 1 : 0),
    quote: "哈！谁说二阶山羊不能打的！你看我现在叫「初生牛犊·鱼鱼」！",
  },
  {
    id: "near_win", title: "差点被打倒的", prefix: "差点被打倒的", cat: "凡人魔物", group: "洛奇·凡人与魔物", hidden: false,
    desc: "战斗等级不高于 Lv.10，残血不到 5% 时打倒了 2 阶以上的怪。", hint: "差一点点，也是赢了。",
    target: 1, effect: { atk: 3, def: 3, spd: 2 },
    progressOf: (w) => (LF(w).nearWinGiant ? 1 : 0),
    quote: "就差一点点了……差点被打倒也是打倒嘛！",
  },
  {
    id: "one_shot_goblin", title: "一招解决哥布林的", prefix: "一招解决哥布林的", cat: "凡人魔物", group: "洛奇·凡人与魔物", hidden: false,
    desc: "在 1 回合内秒杀一只地精族怪。", hint: "传说中，有人一招就解决了哥布林。",
    target: 1, effect: { atk: 12, mag: -4 },
    progressOf: (w) => (LF(w).oneShotGoblin ? 1 : 0),
    quote: "一回合！看见没！我这个「一招解决哥布林的鱼鱼」可不是白叫的。",
  },
  {
    id: "barehand_beast", title: "赤手空拳撂倒怪的", prefix: "赤手空拳撂倒怪的", cat: "凡人魔物", group: "洛奇·凡人与魔物", hidden: false,
    desc: "主手没拿武器时，打赢一只 2 阶以上的怪。", hint: "兵器丢在一边，也能赢吗？",
    target: 1, effect: { atk: 8, def: -3 },
    progressOf: (w) => (LF(w).barehandWin ? 1 : 0),
    quote: "有武器不用是勇，没武器也赢是猛。这个头衔我戴得理直气壮。",
  },
  {
    id: "underdog", title: "以小博大的", prefix: "以小博大的", cat: "凡人魔物", group: "洛奇·凡人与魔物", hidden: true,
    desc: "自己的阶位比对手低，却打赢了一只高阶头目。", hint: "阶位差不是绝对的……偶尔会有人不信邪。",
    target: 1, effect: { atk: 4, mdef: 4, hp: 15 },
    progressOf: (w) => (LF(w).underdogWin ? 1 : 0),
    quote: "以小博大的事……我自己说出来都觉得帅。",
  },
  {
    id: "beaten_ten", title: "摸爬滚打的", prefix: "摸爬滚打的", cat: "凡人魔物", group: "洛奇·凡人与魔物", hidden: false,
    desc: "累计被打退 10 次。", hint: "摔个十次八次，就皮实了。",
    target: 10, effect: { def: 2, hp: 10 },
    progressOf: (w) => (SU(w).lostTotal || 0),
    quote: "打了十次败仗，皮都厚了。这个头衔是实打实摔出来的。",
  },

  // ══════════════════ 二、炼金欧黑（12） ══════════════════
  {
    id: "lucky_guy", title: "幸运的家伙", prefix: "幸运的", cat: "炼金欧黑", group: "欧皇", hidden: false,
    desc: "连续 5 锅炼出完美品质（或单场战斗爆出 ≥1000 金）。", hint: "手感来了，就想要什么来什么。",
    target: 5, effect: { rare: 0.04, bonus: 4 },
    progressOf: (w) => Math.max(Number(ST(w).perfectBrew) || 0, LF(w).luckyGold ? 5 : 0),
    quote: "手气好起来的时候，连锅底都在笑。",
  },
  {
    id: "steady_dog", title: "稳如老狗", prefix: "稳如老狗", cat: "炼金欧黑", group: "手感", hidden: false,
    desc: "连续 20 锅不炸锅。", hint: "不炸锅的秘诀，是手别抖。",
    target: 20, effect: { bonus: 6, spd: 2 },
    progressOf: (w) => (ST(w).brewNoFail || 0),
    quote: "二十锅没炸，我现在看火候都像看自己手心。",
  },
  {
    id: "poison_taster", title: "试毒师", prefix: "浑身是毒的", cat: "炼金欧黑", group: "药", hidden: false,
    desc: "累计喝下 10 次带负面效果的东西。", hint: "苦的、酸的、冒黑烟的，都尝过了？",
    target: 10, effect: { def: 4, mdef: 6 },
    progressOf: (w) => (SU(w).negativePotion || 0),
    quote: "喝完发苦的、发酸的、冒黑烟的……我的胃已经百毒不侵了。",
  },
  {
    id: "potion_small", title: "小药瓶", prefix: "药香扑鼻的", cat: "炼金欧黑", group: "药", hidden: false,
    desc: "累计喝下 30 瓶药水。", hint: "药水嘛，喝多了就有味道了。",
    target: 30, effect: { hp: 10, mp: 10 },
    progressOf: (w) => (SU(w).potionDrunk || 0),
    quote: "喝药喝出仪式感了。",
  },
  {
    id: "potion_jar", title: "药罐子", prefix: "浑身药香的", cat: "炼金欧黑", group: "药", hidden: false,
    desc: "累计喝下 100 瓶药水。", hint: "一百瓶药下去，身上会是什么味道？",
    target: 100, effect: { hp: 25, mp: 25 },
    progressOf: (w) => (SU(w).potionDrunk || 0),
    quote: "一柜子的药瓶，看着还挺有安全感的。",
  },
  {
    id: "potion_furnace", title: "人形药炉", prefix: "行走的药炉", cat: "炼金欧黑", group: "药", hidden: false,
    desc: "累计喝下 300 瓶药水。", hint: "喝到某个程度，人也就成了药。",
    target: 300, effect: { hp: 50, mp: 50 },
    progressOf: (w) => (SU(w).potionDrunk || 0),
    quote: "再喝下去，我是不是都要冒药气了……",
  },
  {
    id: "brew_100", title: "开锅百次的", prefix: "开锅百次的", cat: "炼金欧黑", group: "手感", hidden: false,
    desc: "累计炼成 100 锅。", hint: "锅开了一百次，火候也就熟了。",
    target: 100, effect: { bonus: 3 },
    progressOf: (w) => cBrew(w),
    quote: "第一百锅！锅都是我的老朋友了。",
  },
  {
    id: "perfect_10", title: "完美主义的", prefix: "完美主义的", cat: "炼金欧黑", group: "欧皇", hidden: false,
    desc: "累计炼出 10 锅完美品质。", hint: "差一点都不行，对吧？",
    target: 10, effect: { bonus: 4, rare: 0.02 },
    progressOf: (w) => cGet(w, "brewPerfect"),
    quote: "完美……好吧，我承认我有点强迫症。",
  },
  {
    id: "late_owl", title: "熊猫眼", prefix: "顶着熊猫眼的", cat: "炼金欧黑", group: "熬夜", hidden: false,
    desc: "北京时间凌晨 1:00~4:59 之间累计炼成 20 锅。", hint: "夜深了，锅还热着。",
    target: 20, effect: { bonus: 2, energy: 0.05 },
    progressOf: (w) => (SU(w).brewLate || 0),
    quote: "凌晨三点的锅，火候最听话——就是眼睛有点睁不开。",
  },
  {
    id: "early_bird", title: "早起鸟", prefix: "闻鸡起锅的", cat: "炼金欧黑", group: "作息", hidden: false,
    desc: "连续 5 天在早上 6:00~8:59 炼第一锅。", hint: "早起的人，锅先热。",
    target: 5, effect: { bonus: 3 },
    progressOf: (w) => (SU(w).earlyDays?.streak || 0),
    quote: "早起的鱼鱼有锅开。",
  },
  {
    id: "brew_days", title: "炉火不熄的", prefix: "炉火不熄的", cat: "炼金欧黑", group: "作息", hidden: false,
    desc: "连续 7 天都有开锅。", hint: "炉火一天都没熄过？",
    target: 7, effect: { bonus: 4, energy: 0.03 },
    progressOf: (w) => (SU(w).brewDays?.streak || 0),
    quote: "炉火一天没灭过，我也是。",
  },
  {
    id: "fail_collector", title: "炸锅收藏家", prefix: "炸锅收藏家", cat: "炼金欧黑", group: "黑手", hidden: false,
    desc: "累计炸锅 66 次。", hint: "一柜子的不明产物，也是收藏。",
    target: 66, effect: { bonus: -2, def: 3 },
    progressOf: (w) => cBrewFail(w),
    quote: "一柜子不明产物，越看越像我的艺术收藏。",
  },

  // ══════════════════ 三、战斗猎手（18） ══════════════════
  {
    id: "goblin_apprentice", title: "哥布林学徒", prefix: "追着哥布林打的", cat: "战斗猎手", group: "哥布林线", hidden: false,
    desc: "击败 100 只地精。", hint: "哥布林见了我，最好绕道走。", target: 100, effect: { atk: 2, spd: 1 },
    progressOf: (w) => cGet(w, "killGoblin"),
    quote: "哥布林见了我都要绕道走了。",
  },
  {
    id: "goblin_slayer", title: "哥布林杀手", prefix: "哥布林杀手", cat: "战斗猎手", group: "哥布林线", hidden: false,
    desc: "击败 1000 只地精。", hint: "一千只哥布林之后，会剩下什么？", target: 1000, effect: { atk: 8, spd: 2 },
    progressOf: (w) => cGet(w, "killGoblin"),
    quote: "一千只哥布林，这个头衔我挨个砍出来的。",
  },
  {
    id: "goblin_nightmare", title: "哥布林的梦魇", prefix: "哥布林的梦魇", cat: "战斗猎手", group: "哥布林线", hidden: false,
    desc: "击败 5000 只地精。", hint: "现在轮到哥布林做噩梦了。", target: 5000, effect: { atk: 12, spd: 3 },
    progressOf: (w) => cGet(w, "killGoblin"),
    quote: "现在轮到哥布林做噩梦了。",
  },
  {
    id: "slime_ender", title: "软泥终结者", prefix: "软泥终结者", cat: "战斗猎手", group: "族谱", hidden: false,
    desc: "击败 300 只元素生物。", hint: "软泥什么的，一锅端。", target: 300, effect: { mag: 6, mdef: 2 },
    progressOf: (w) => cGet(w, "killElement"),
    quote: "软泥什么的，一锅端了。",
  },
  {
    id: "butterfly_collector", title: "蝴蝶收藏家", prefix: "追蝴蝶的", cat: "战斗猎手", group: "族谱", hidden: false,
    desc: "击败 300 只昆虫。", hint: "追着追着就成了收藏家。", target: 300, effect: { spd: 4, atk: 2 },
    progressOf: (w) => cGet(w, "killBug"),
    quote: "追蝴蝶追成了收藏家，好像也没哪里不对。",
  },
  {
    id: "dragon_slayer", title: "屠龙者", prefix: "屠龙者", cat: "战斗猎手", group: "族谱", hidden: false,
    desc: "击败 100 只龙族。", hint: "龙眠雪山里的那些大块头……", target: 100, effect: { atk: 10, hp: 20 },
    progressOf: (w) => cGet(w, "killDragon"),
    quote: "屠龙的鱼鱼，听起来就很威风。",
  },
  {
    id: "armor_breaker", title: "拆甲专家", prefix: "拆甲专家", cat: "战斗猎手", group: "族谱", hidden: false,
    desc: "击败 300 只构造体（含巨人）。", hint: "再硬的壳，也有缝。", target: 300, effect: { atk: 6, pierce: 0.03 },
    progressOf: (w) => cGet(w, "killConstruct"),
    quote: "再硬的壳，也有拆得开的地方。",
  },
  {
    id: "plant_grinder", title: "除草机", prefix: "除草机", cat: "战斗猎手", group: "族谱", hidden: false,
    desc: "击败 300 只植物类怪。", hint: "我不是在除草，只是除得比较熟。", target: 300, effect: { atk: 5, spd: 2 },
    progressOf: (w) => cGet(w, "killPlant"),
    quote: "我不是在除草，我只是除草除得比较熟。",
  },
  {
    id: "undead_bane", title: "亡者头疼的", prefix: "亡者头疼的", cat: "战斗猎手", group: "族谱", hidden: false,
    desc: "击败 500 只死灵（幽灵、恶魔）。", hint: "它们也怕被记住名字。", target: 500, effect: { mag: 6, mdef: 4 },
    progressOf: (w) => cGet(w, "killUndead"),
    quote: "死灵们看见我都会绕路。",
  },
  {
    id: "beast_tamer", title: "野兽驯服者", prefix: "野兽驯服者", cat: "战斗猎手", group: "族谱", hidden: false,
    desc: "击败 1000 只野兽。", hint: "野兽们现在认得你了。", target: 1000, effect: { atk: 8, def: 3 },
    progressOf: (w) => cGet(w, "killBeast"),
    quote: "野兽们……现在认得我的名字了。",
  },
  {
    id: "no_hit_10", title: "无影脚", prefix: "无影脚的", cat: "战斗猎手", group: "连战", hidden: false,
    desc: "连续 10 场战斗获胜，且一点伤都没受。", hint: "一下都没挨着，十场。", target: 10, effect: { spd: 3, guard: 0.02 },
    progressOf: (w) => (ST(w).winNoHit || 0),
    quote: "十场，一下都没挨着。我的脚好像真的变快了。",
  },
  {
    id: "hp_last_stand", title: "命硬", prefix: "命硬的", cat: "战斗猎手", group: "绝境", hidden: false,
    desc: "单场血量低于 10% 还能反杀，累计 3 次。", hint: "血条快空了还站着——这叫命硬。", target: 3, effect: { def: 3, hp: 15 },
    progressOf: (w) => (SU(w).desperateWins || 0),
    quote: "血条都快空了，最后站着的人还是我。",
  },
  {
    id: "streak_10", title: "十连胜的", prefix: "十连胜的", cat: "战斗猎手", group: "连战", hidden: false,
    desc: "连续赢下 10 场战斗。", hint: "状态正好的时候，十场不算什么。", target: 10, effect: { atk: 4, spd: 2 },
    progressOf: (w) => (ST(w).winStreak || 0),
    quote: "十连胜，状态正好。",
  },
  {
    id: "boss_10", title: "猎头者", prefix: "专猎头目的", cat: "战斗猎手", group: "头目", hidden: false,
    desc: "击败 10 只头目。", hint: "头目的脑袋，一个不落。", target: 10, effect: { atk: 5, hp: 10 },
    progressOf: (w) => cGet(w, "huntBoss"),
    quote: "头目的脑袋，我一个不落。",
  },
  {
    id: "boss_100", title: "头目噩梦", prefix: "头目噩梦", cat: "战斗猎手", group: "头目", hidden: false,
    desc: "击败 100 只头目。", hint: "百场头目战之后……", target: 100, effect: { atk: 10, hp: 25 },
    progressOf: (w) => cGet(w, "huntBoss"),
    quote: "百场头目战，我还在这儿。",
  },
  {
    id: "bounce_back", title: "越挫越勇", prefix: "越挫越勇的", cat: "战斗猎手", group: "绝境", hidden: false,
    desc: "连败 3 场之后又赢回来一场。", hint: "输了就输了，爬起来接着打。", target: 1, effect: { atk: 3, def: 3 },
    progressOf: (w) => (SU(w).comebacks || 0),
    quote: "输了就输了，爬起来接着打就是了。",
  },
  {
    id: "one_shot_king", title: "一招鲜", prefix: "一招鲜的", cat: "战斗猎手", group: "连战", hidden: false,
    desc: "一回合解决战斗，累计 10 次。", hint: "一招解决，多一招都是浪费。", target: 10, effect: { atk: 4, first: 0.04 },
    progressOf: (w) => (SU(w).oneShotKills || 0),
    quote: "一招解决，多一招都是浪费。",
  },
  {
    id: "peace_lover", title: "和平主义者", prefix: "和平主义的", cat: "战斗猎手", group: "连战", hidden: false,
    desc: "连续 5 趟出门，一场架都没打。", hint: "今天也不想打架。", target: 5, effect: { flee: 0.03, def: 2 },
    progressOf: (w) => (ST(w).peaceTrips || 0),
    quote: "今天也不想打架，我只想安安静静采我的药。",
  },

  // ══════════════════ 四、财富工坊（11） ══════════════════
  {
    id: "first_gold", title: "第一桶金", prefix: "口袋里叮当响的", cat: "财富工坊", group: "卖货", hidden: false,
    desc: "累计卖出获得 5000 金（或单笔卖出 ≥5000 金）。", hint: "第一桶金，总是最响的。", target: 5000,
    effect: { sellBonus: 0.02 },
    progressOf: (w) => Math.max(SU(w).sellGoldTotal || 0, (SU(w).bestSale || 0) >= 5000 ? 5000 : 0),
    quote: "第一桶金，沉甸甸的，叮当响。",
  },
  {
    id: "small_rich", title: "小富翁", prefix: "小富翁", cat: "财富工坊", group: "卖货", hidden: false,
    desc: "累计卖货收入达到 50000 金。", hint: "离大富翁还远，但先这么叫着。", target: 50000,
    effect: { sellBonus: 0.03, buyRate: 0.01 },
    progressOf: (w) => (SU(w).sellGoldTotal || 0),
    quote: "小富翁……虽然离大富翁还远，但先这么叫着吧。",
  },
  {
    id: "spendthrift", title: "花钱如流水", prefix: "花钱如流水的", cat: "财富工坊", group: "花钱", hidden: false,
    desc: "累计在商店花掉 100000 金。", hint: "钱嘛，花了再赚。", target: 100000,
    effect: { buyRate: 0.03 },
    progressOf: (w) => (SU(w).buyGoldTotal || 0),
    quote: "钱嘛……花了再赚。赚了再花。",
  },
  {
    id: "bargain_hunter", title: "捡漏王", prefix: "捡漏王", cat: "财富工坊", group: "捡漏", hidden: false,
    desc: "在集市/商店买到比估价便宜 ≥20% 的货，累计 10 次。", hint: "便宜货，是要靠眼力的。", target: 10,
    effect: { buyRate: 0.03 },
    progressOf: (w) => (SU(w).cheapBuys || 0),
    quote: "捡到便宜的那一刻，比炼出完美品质还开心。",
  },
  {
    id: "shrewd_merchant", title: "奸商本商", prefix: "奸商本商", cat: "财富工坊", group: "卖货", hidden: false,
    desc: "标价高于基础价 150% 还卖得出去，累计 20 件。", hint: "这生意做得，我都佩服我自己。", target: 20,
    effect: { sellBonus: 0.03 },
    progressOf: (w) => (SU(w).highSells || 0),
    quote: "这生意做得，我都要佩服我自己了。",
  },
  {
    id: "sales_1000", title: "货架清道夫", prefix: "货架清道夫的", cat: "财富工坊", group: "卖货", hidden: false,
    desc: "累计卖出成品 1000 件。", hint: "货架都被你卖空了。", target: 1000,
    effect: { sellBonus: 0.02 },
    progressOf: (w) => cSell(w),
    quote: "货架都被我卖空了，这买卖做得不错吧。",
  },
  {
    id: "recipe_collector", title: "配方收藏家", prefix: "配方收藏家", cat: "财富工坊", group: "工坊", hidden: false,
    desc: "学会 100 张配方。", hint: "一百张配方，书页鼓鼓的。", target: 100, effect: { bonus: 3 },
    progressOf: (w) => cLearn(w),
    quote: "一百张配方，塞得我的配方书鼓鼓的。",
  },
  {
    id: "potion_line", title: "制药流水线", prefix: "制药流水线的", cat: "财富工坊", group: "工坊", hidden: false,
    desc: "累计炼成 200 瓶药水。", hint: "药水一锅接一锅。", target: 200, effect: { hp: 10 },
    progressOf: (w) => cGet(w, "craftPotion"),
    quote: "药水一锅接一锅，流水线开起来了。",
  },
  {
    id: "tool_master", title: "工具大师", prefix: "工具大师", cat: "财富工坊", group: "工坊", hidden: false,
    desc: "累计制成 50 件工具。", hint: "工具好了，活才干得利索。", target: 50, effect: { extra: 0.02 },
    progressOf: (w) => cGet(w, "craftTool"),
    quote: "镐子、镰刀、鱼竿……工具好了，活才干得利索。",
  },
  {
    id: "alchemy_gear", title: "炼金装备匠", prefix: "炼金装备匠", cat: "财富工坊", group: "工坊", hidden: false,
    desc: "累计制成 30 件炼金装备。", hint: "炼金武装，自己亲手打。", target: 30, effect: { mag: 4, mdef: 2 },
    progressOf: (w) => cGet(w, "craftAlchemyGear"),
    quote: "炼金武装，我自己亲手打的。",
  },
  {
    id: "hamster", title: "仓鼠症", prefix: "仓鼠转世的", cat: "财富工坊", group: "囤货", hidden: false,
    desc: "储物箱里同一种素材攒满 99 份。", hint: "满箱子的料，看着就踏实。", target: 99, effect: { extra: 0.02 },
    progressOf: (w) => maxStack(w),
    quote: "满箱子的料，看着就踏实——谁还嫌料多啊。",
  },

  // ══════════════════ 五、旅行奇遇（10） ══════════════════
  {
    id: "cities_15", title: "足迹遍布", prefix: "足迹遍布的", cat: "旅行奇遇", group: "足迹", hidden: false,
    desc: "到访 15 座城。", hint: "走过这么多城，鞋底都磨薄了。", target: 15, effect: { duration: -0.05 },
    progressOf: (w) => cCities(w),
    quote: "走过这么多城，鞋底都磨薄了。",
  },
  {
    id: "cities_25", title: "四海为家", prefix: "四海为家的", cat: "旅行奇遇", group: "足迹", hidden: false,
    desc: "到访 25 座城。", hint: "四海为家，但还是最喜欢回工房。", target: 25, effect: { duration: -0.08, spd: 2 },
    progressOf: (w) => cCities(w),
    quote: "四海为家……不过我还是最喜欢回工房。",
  },
  {
    id: "photo_100", title: "拍照狂魔", prefix: "拍照狂魔", cat: "旅行奇遇", group: "记录", hidden: false,
    desc: "累计拍下 100 张照片。", hint: "一百张照片里，都有今天的风。", target: 100, effect: { rare: 0.02 },
    progressOf: (w) => cPhoto(w),
    quote: "一百张照片，每一张里都有今天的风。",
  },
  {
    id: "lucky_city", title: "撞大运的", prefix: "撞大运的", cat: "旅行奇遇", group: "奇遇", hidden: false,
    desc: "在城里逛设施累计碰上 30 次奇遇（或连续 3 次正面事件）。", hint: "出门逛逛都能撞上好事。", target: 30,
    effect: { rare: 0.04 },
    progressOf: (w) => Math.max(cCityTale(w), (ST(w).positiveTaleStreak || 0) * 10),
    quote: "出门逛逛都能撞上好事，我也算是个有福气的人吧。",
  },
  {
    id: "city_walker", title: "逛街达人", prefix: "逛街达人的", cat: "旅行奇遇", group: "奇遇", hidden: false,
    desc: "累计逛城里地点 200 次。", hint: "城里的每条巷子都认得了。", target: 200, effect: { spd: 2 },
    progressOf: (w) => cCityVisit(w),
    quote: "城里的每一条巷子，我都认得了。",
  },
  {
    id: "camp_king", title: "扎营大王", prefix: "扎营大王", cat: "旅行奇遇", group: "户外", hidden: false,
    desc: "累计带着帐篷在外面扎营过夜 20 次。", hint: "帐篷一支，月亮就陪你睡。", target: 20,
    effect: { hp: 10, energy: -0.03 },
    progressOf: (w) => cCampTrips(w),
    quote: "帐篷一支，月亮就陪我睡。",
  },
  {
    id: "sky_walker", title: "空中飞人", prefix: "空中飞人的", cat: "旅行奇遇", group: "足迹", hidden: false,
    desc: "累计用传送阵、飞空艇、马车跨城 15 次。", hint: "脚不沾地的那种。", target: 15,
    effect: { duration: -0.08 },
    progressOf: (w) => (SU(w).crossCity || 0),
    quote: "空中飞人，脚不沾地的那种。",
  },
  {
    id: "spot_explorer", title: "秘境旅人", prefix: "秘境旅人的", cat: "旅行奇遇", group: "足迹", hidden: false,
    desc: "同一天里访问 5 个不同的采集点。", hint: "一天跑五个地方，腿都要断了。", target: 5,
    effect: { rare: 0.03, extra: 0.02 },
    progressOf: (w) => (SU(w).bestDaySpots || 0),
    quote: "一天跑五个地方，腿都要断了，但值得。",
  },
  {
    id: "thunder_5", title: "风雨无阻的", prefix: "风雨无阻的", cat: "旅行奇遇", group: "天气", hidden: false,
    desc: "雷雨天气也硬要出门采集满 5 趟。", hint: "下雨怎么了，我就是要去。", target: 5,
    effect: { def: 4, spd: 3 },
    progressOf: (w) => (SU(w).thunderTrips || 0),
    quote: "下雨怎么了，我打着伞——不对，我连伞都没有。我就是要去。",
  },
  {
    id: "joke_dressed", title: "奇装异服", prefix: "奇装异服的", cat: "旅行奇遇", group: "搞怪", hidden: false,
    desc: "穿着 4 件以上恶搞装备出门。", hint: "穿成这样出门……也不是故意的。", target: 1,
    effect: { first: 0.05, spd: 2 },
    progressOf: (w) => (SU(w).jokeGearTrips || 0),
    quote: "穿成这样出门……我也不是故意的，就是衣服挺好玩的。",
  },

  // ══════════════════ 六、黑历史与自嘲（12）——全部 0 正收益纯负面 ══════════════════
  {
    id: "air_force", title: "空军", prefix: "天天空军的", cat: "黑历史与自嘲", group: "空军系列", hidden: false,
    desc: "钓鱼连续两趟一条鱼都没带回来。", hint: "钓不到鱼的人，总有一顶适合自己的帽子。", target: 2,
    effect: { fishRate: -0.5 },
    progressOf: (w) => (ST(w).tripWhiff || 0),
    quote: "……钓鱼佬永不空军！（刚又钓上来一把水草）这枚「空军」头衔我是不会承认的……先放包里。",
  },
  {
    id: "koi_insulator", title: "锦鲤绝缘体", prefix: "锦鲤绝缘体", cat: "黑历史与自嘲", group: "空军系列", hidden: false,
    desc: "戴着「空军」还坚持钓满 20 趟。", hint: "明知是空军还要去，敬你是条汉子。", target: 20,
    effect: { fishRate: -0.75, extra: -0.04 },
    progressOf: (w) => (SU(w).airForceTrips || 0),
    quote: "明知道我钓鱼会空军，我还去，我是不是有点倔？",
  },
  {
    id: "mine_hand", title: "矿山绝缘手", prefix: "矿山绝缘手", cat: "黑历史与自嘲", group: "绝缘系列", hidden: false,
    desc: "采矿连续 3 趟带回不到 3 块。", hint: "镐子一敲，石头全碎了。", target: 3,
    effect: { mineRate: -0.4 },
    progressOf: (w) => (ST(w).miningShort || 0),
    quote: "镐子一敲，石头全碎了。碎的是矿石，不是我的错。",
  },
  {
    id: "herb_hating", title: "草都嫌你", prefix: "草都嫌你的", cat: "黑历史与自嘲", group: "绝缘系列", hidden: false,
    desc: "采药连续 2 趟带回不到 5 件。", hint: "连草都嫌弃的人，你见过吗？", target: 2,
    effect: { herbRate: -0.4 },
    progressOf: (w) => (ST(w).herbShort || 0),
    quote: "连草都嫌弃我……好吧，我认。",
  },
  {
    id: "slip_hand", title: "手滑了", prefix: "手抖个不停的", cat: "黑历史与自嘲", group: "黑手", hidden: false,
    desc: "连续炸锅 10 次。", hint: "连炸十锅这种事……", target: 10,
    effect: { brewFailAdd: 0.05, bonus: -5 },
    progressOf: (w) => (ST(w).failBrew || 0),
    quote: "连炸十锅这种事……我现在顶着「手抖个不停的鱼鱼」这名字，你们满意了吧。",
  },
  {
    id: "demolition", title: "拆家狂魔", prefix: "拆家狂魔", cat: "黑历史与自嘲", group: "黑手", hidden: false,
    desc: "累计炸锅 100 次。", hint: "一百次炸锅，锅都要立碑了。", target: 100,
    effect: { brewFailAdd: 0.1, energy: 0.1 },
    progressOf: (w) => cBrewFail(w),
    quote: "一百次炸锅，我是不是该给锅立个碑了。",
  },
  {
    id: "no_direction", title: "路痴", prefix: "路痴的", cat: "黑历史与自嘲", group: "迷路", hidden: false,
    desc: "同一趟出门遇上 5 场以上敌人的「打架迷路」累计 10 趟。", hint: "打架打到迷路，也是本事。", target: 10,
    effect: { duration: 0.35 },
    progressOf: (w) => (SU(w).lostWalks || 0),
    quote: "打架打到迷路，这条路我到底来过没有啊？",
  },
  {
    id: "sleepyhead", title: "睡不醒", prefix: "睡不醒的", cat: "黑历史与自嘲", group: "作息", hidden: false,
    desc: "连续 3 天都在精力低于 30 的时候去休息。", hint: "不是不想起，是床不让走。", target: 3,
    effect: { energy: 0.15 },
    progressOf: (w) => Math.max(SU(w).lowEnergyDays?.streak || 0, SU(w).sleepyDays || 0),
    quote: "不是我不想起……是床它不让我走。",
  },
  {
    id: "sucker", title: "冤大头", prefix: "冤大头的", cat: "黑历史与自嘲", group: "破财", hidden: false,
    desc: "累计在商店买货花掉 15000 金。", hint: "买贵了，也不用说出来。", target: 15000,
    effect: { buyRate: -0.1 },
    progressOf: (w) => (SU(w).buyGoldTotal || 0),
    quote: "……我知道我买贵了，不用你们提醒。",
  },
  {
    id: "shy_seller", title: "社恐现场", prefix: "社恐现场的", cat: "黑历史与自嘲", group: "破财", hidden: false,
    desc: "卖东西卖亏价 5 次。", hint: "卖亏了……下次会硬气一点的。", target: 5,
    effect: { sellBonus: -0.08 },
    progressOf: (w) => (SU(w).lowSells || 0),
    quote: "卖亏了就卖亏了嘛，我下次会硬气一点的……大概。",
  },
  {
    id: "weakling", title: "战五渣", prefix: "战五渣", cat: "黑历史与自嘲", group: "挨打", hidden: false,
    desc: "连续 5 次被 2 阶以上的怪打退。", hint: "打不过，真的打不过。", target: 5,
    effect: { atk: -8, mag: -8 },
    progressOf: (w) => (ST(w).loseTier2 || 0),
    quote: "打不过，真的打不过……但这个头衔为什么还要给我啊！",
  },
  {
    id: "wet_chicken", title: "落汤鸡", prefix: "落汤鸡", cat: "黑历史与自嘲", group: "倒霉", hidden: false,
    desc: "坏天气出门被打退回来，累计 3 次。", hint: "淋成落汤鸡还被打了回来。", target: 3,
    effect: { duration: 0.08 },
    progressOf: (w) => (SU(w).rainLost || 0),
    quote: "淋成落汤鸡还被打了回来，今天真倒霉。",
  },

  // ══════════════════ 七、摸鱼宅家（8） ══════════════════
  {
    id: "slacker", title: "摸鱼", prefix: "在家摸鱼的", cat: "摸鱼宅家", group: "摸鱼三连", hidden: false,
    desc: "连续 3 个自然日没出门采集。", hint: "三天没出门，院子里草都数清了。", target: 3,
    effect: { duration: 0.15, bonus: 3 },
    progressOf: (w) => (SU(w).lazyDays || 0),
    quote: "三天没出门怎么了！我把院子里的草都数清楚了。新头衔「摸鱼」，我先戴为敬。",
  },
  {
    id: "slacker_pro", title: "资深摸鱼大师", prefix: "资深摸鱼大师", cat: "摸鱼宅家", group: "摸鱼三连", hidden: false,
    desc: "连续 7 个自然日没出门采集。", hint: "已经和椅子长在一起了。", target: 7,
    effect: { energy: -0.1, duration: 0.2, restMood: 2 },
    progressOf: (w) => (SU(w).lazyDays || 0),
    quote: "七天了。我觉得我已经和椅子长在一起了。",
  },
  {
    id: "shut_in", title: "足不出户", prefix: "足不出户的", cat: "摸鱼宅家", group: "摸鱼三连", hidden: true,
    desc: "连续 14 个自然日没出门采集。", hint: "家里到底有什么魔力，让人连门槛都不想迈？", target: 14,
    effect: { energy: -0.1, duration: 0.25 },
    progressOf: (w) => (SU(w).lazyDays || 0),
    quote: "足不出户……可我在家也没闲着啊，你看我的锅！",
  },
  {
    id: "sleep_in", title: "回笼觉冠军", prefix: "回笼觉冠军", cat: "摸鱼宅家", group: "睡眠", hidden: false,
    desc: "同一天里睡觉/歇脚 3 次以上。", hint: "回笼觉是世界上最伟大的发明。", target: 3,
    effect: { restMood: 3 },
    progressOf: (w) => (SU(w).restDayCount || 0),
    quote: "回笼觉是世界上最伟大的发明，没有之一。",
  },
  {
    id: "rest_30", title: "躺平大师", prefix: "躺平大师", cat: "摸鱼宅家", group: "睡眠", hidden: false,
    desc: "累计睡觉、歇脚 30 次。", hint: "躺着也能躺出个名堂。", target: 30,
    effect: { hp: 5, spd: -1 },
    progressOf: (w) => (SU(w).restTotal || 0),
    quote: "躺着也能躺出个名堂来，这就叫本事。",
  },
  {
    id: "night_owl", title: "夜猫子", prefix: "夜猫子", cat: "摸鱼宅家", group: "作息", hidden: true,
    desc: "连续 5 天在凌晨 0~4 点还在炼金或出门。", hint: "月亮不睡我不睡……连续几天之后会发生什么？", target: 5,
    effect: { bonus: 2, energy: 0.03 },
    progressOf: (w) => (SU(w).nightDays?.streak || 0),
    quote: "月亮不睡我不睡，我要熬成最精神的那条鱼。",
  },
  {
    id: "lazy_break", title: "咸鱼翻身", prefix: "咸鱼翻身的", cat: "摸鱼宅家", group: "摸鱼三连", hidden: true,
    desc: "在家躺满 3 天之后又出门了。", hint: "躺够了，总会翻个身的。", target: 1,
    effect: { spd: 2, bonus: 1 },
    progressOf: (w) => (SU(w).lazyBreaks || 0),
    quote: "躺够了……翻个身，出趟门。",
  },
  {
    id: "nap_master", title: "午睡达人", prefix: "午睡达人的", cat: "摸鱼宅家", group: "睡眠", hidden: false,
    desc: "中午 12:00~14:59 之间睡觉/歇脚累计 10 次。", hint: "午后小憩一下，下午才有力气。", target: 10,
    effect: { restMood: 2 },
    progressOf: (w) => (SU(w).napCount || 0),
    quote: "午后小憩一下，下午才有力气。这很合理吧？",
  },

  // ══════════════════ 八、生活碎片（16） ══════════════════
  {
    id: "gourmet", title: "吃嘛嘛香", prefix: "吃嘛嘛香的", cat: "生活碎片", group: "吃吃喝喝", hidden: false,
    desc: "一天里喝了/吃了 5 种不同配方的药或食物。", hint: "这叫品尝，不叫贪嘴。", target: 5,
    effect: { hp: 8, energy: -0.02 },
    progressOf: (w) => (SU(w).bestDayDistinct || 0),
    quote: "一天喝五种不一样的东西，这叫品尝，不叫贪嘴。",
  },
  {
    id: "old_farmer", title: "老农", prefix: "老农", cat: "生活碎片", group: "后院", hidden: false,
    desc: "后院累计收成 200 份。", hint: "后院那片地，被你伺候得不错。", target: 200,
    effect: { herbRate: 0.1, hp: 8 },
    progressOf: (w) => cGarden(w),
    quote: "两百份收成，后院这片地被我伺候得不错吧。",
  },
  {
    id: "veggie_master", title: "菜把式", prefix: "菜把式", cat: "生活碎片", group: "后院", hidden: false,
    desc: "一次收成收了 10 块地以上。", hint: "一次收十块地，这双手就是锄头。", target: 1,
    effect: { herbRate: 0.08 },
    progressOf: (w) => (SU(w).gardenBigHarvests || 0),
    quote: "一次收十块地，我这双手就是锄头。",
  },
  {
    id: "pond_owner", title: "鱼塘主", prefix: "鱼塘主", cat: "生活碎片", group: "后院", hidden: false,
    desc: "鱼池累计捞出 100 份鱼获。", hint: "鱼塘里的鱼，都是你一勺一勺喂大的。", target: 100,
    effect: { fishRate: 0.08 },
    progressOf: (w) => cPond(w),
    quote: "鱼塘里的鱼，可都是我一勺一勺喂大的。",
  },
  {
    id: "fish_moyu", title: "摸鱼钓手", prefix: "摸鱼钓手的", cat: "生活碎片", group: "后院", hidden: false,
    desc: "钓鱼一趟，渔获里超过一半是「鱼」标签的素材。", hint: "在河边摸鱼，摸到的还真的是鱼。", target: 1,
    effect: { fishRate: 0.15 },
    progressOf: (w) => (SU(w).fatFishingTrips || 0),
    quote: "在河边摸鱼，摸到的还真的是鱼。",
  },
  {
    id: "lucky_box", title: "欧皇附体", prefix: "欧皇附体的", cat: "生活碎片", group: "盲盒", hidden: false,
    desc: "连续 2 次拆盲盒都开出没学过的新配方。", hint: "连开两个新配方，今天手气在你这边！", target: 2,
    effect: { rare: 0.03 },
    progressOf: (w) => (ST(w).openBoxNew || 0),
    quote: "连开两个新配方，今天手气在我这边！",
  },
  {
    id: "repeat_hell", title: "重复地狱", prefix: "重复地狱", cat: "生活碎片", group: "盲盒", hidden: false,
    desc: "连续 3 次拆盲盒都拆到已经学过的配方。", hint: "又是学过的……又是学过的！", target: 3,
    effect: { bonus: -3 },
    progressOf: (w) => (ST(w).openBoxRepeat || 0),
    quote: "又是学过的……又是学过的！盲盒是不是在针对我？",
  },
  {
    id: "rain_walker", title: "听雨出门的", prefix: "听雨出门的", cat: "生活碎片", group: "天气", hidden: false,
    desc: "雨雪雷雨天气照样出门 5 趟。", hint: "雨声挺好听的，出去走走又何妨。", target: 5,
    effect: { spd: 2 },
    progressOf: (w) => (SU(w).rainTrips || 0),
    quote: "雨声挺好听的，出去走走又何妨。",
  },
  {
    id: "fresh_brew", title: "刚出炉的", prefix: "刚出炉的", cat: "生活碎片", group: "工坊", hidden: false,
    desc: "人生第一次开锅炼成。", hint: "第一锅，热乎乎的，还冒着香气。", target: 1,
    effect: { bonus: 1 },
    progressOf: (w) => cBrew(w),
    quote: "第一锅，热乎乎的，还冒着香气。",
  },
  {
    id: "parcel_boy", title: "跑腿王", prefix: "跑腿王", cat: "生活碎片", group: "日常", hidden: false,
    desc: "累计送达包裹 50 单。", hint: "五十趟包裹，闭着眼都知道哪条路近。", target: 50,
    effect: { spd: 2 },
    progressOf: (w) => cGet(w, "errandParcel"),
    quote: "五十趟包裹，我闭着眼都知道哪条路近。",
  },
  {
    id: "task_master", title: "任务狂魔", prefix: "任务狂魔", cat: "生活碎片", group: "日常", hidden: false,
    desc: "累计交付任务 50 条。", hint: "任务清单越来越长，不过你喜欢划掉它们。", target: 50,
    effect: { bonus: 2 },
    progressOf: (w) => cTaskDone(w),
    quote: "任务清单越来越长了，不过我喜欢把它们一条条划掉。",
  },
  {
    id: "worker", title: "打工人", prefix: "打工人的", cat: "生活碎片", group: "日常", hidden: false,
    desc: "累计完成零工 10 次。", hint: "打工魂，打工都是人上人。", target: 10,
    effect: { energy: -0.03 },
    progressOf: (w) => cWorkDone(w),
    quote: "打工人，打工魂，打工都是人上人。",
  },
  {
    id: "shopaholic", title: "购物狂", prefix: "购物狂", cat: "生活碎片", group: "买买买", hidden: false,
    desc: "累计购入 500 件东西。", hint: "五百件……是不是买得有点多了？", target: 500,
    effect: { buyRate: 0.01 },
    progressOf: (w) => (SU(w).buyCount || 0),
    quote: "五百件……我是不是买得有点多了？",
  },
  {
    id: "souvenir_hoarder", title: "纪念品收藏家", prefix: "纪念品收藏家", cat: "生活碎片", group: "收藏", hidden: false,
    desc: "累计收集 50 件纪念品。", hint: "五十件纪念品，架子都快摆不下了。", target: 50,
    effect: { rare: 0.02 },
    progressOf: (w) => cGet(w, "souvenir"),
    quote: "五十件纪念品，我的架子都快摆不下了。",
  },
  {
    id: "box_addict", title: "拆盒狂", prefix: "拆盒狂", cat: "生活碎片", group: "盲盒", hidden: false,
    desc: "累计拆盲盒/开卷轴 10 次。", hint: "拆盒一时爽，一直拆一直爽。", target: 10,
    effect: { rare: 0.02 },
    progressOf: (w) => (SU(w).openBoxCount || 0),
    quote: "拆盒一时爽，一直拆一直爽。",
  },
  {
    id: "morning_market", title: "赶早市的", prefix: "赶早市的", cat: "生活碎片", group: "作息", hidden: false,
    desc: "连续 3 天在早上 6:00~8:59 出门采集。", hint: "赶早市的鱼鱼，货最新鲜。", target: 3,
    effect: { spd: 2 },
    progressOf: (w) => (SU(w).morningTripDays?.streak || 0),
    quote: "赶早市的鱼鱼，货最新鲜。",
  },
];

const BY_ID = new Map(TITLE_DEFS.map((d) => [d.id, d]));
export const TITLE_TOTAL = TITLE_DEFS.length;

/** 取称号定义（不存在返回 null）。 */
export function titleDef(id) {
  return BY_ID.get(id) || null;
}

/** 洛奇式名字拼接：prefix 以「的」结尾直接拼，否则用「·」连接；空/未知返回原名。 */
export function displayNameWithTitle(baseName, id) {
  const d = BY_ID.get(id);
  if (!d) return baseName;
  const p = d.prefix || "";
  if (!p) return baseName;
  return p.endsWith("的") ? `${p}${baseName}` : `${p}·${baseName}`;
}

/** 标题属性文案（正负收益原样写出，用「 · 」分隔）。 */
export function describeTitleEffect(effect) {
  const e = effect && typeof effect === "object" ? effect : {};
  const parts = [];
  const n = (v) => Number(v);
  const has = (k) => Number.isFinite(n(e[k])) && n(e[k]) !== 0;
  const pct = (v) => `${Math.round(Math.abs(n(v)) * 100)}%`;
  const signed = (v) => (n(v) < 0 ? `-${Math.abs(n(v))}` : `+${Math.abs(n(v))}`);
  const signedPct = (v) => `${n(v) < 0 ? "-" : "+"}${pct(v)}`;
  const order = [
    ["atk", () => `物攻 ${signed(e.atk)}`], ["mag", () => `魔攻 ${signed(e.mag)}`],
    ["def", () => `物防 ${signed(e.def)}`], ["mdef", () => `魔防 ${signed(e.mdef)}`],
    ["spd", () => `速度 ${signed(e.spd)}`], ["hp", () => `血量 ${signed(e.hp)}`],
    ["mp", () => `魔力 ${signed(e.mp)}`], ["sp", () => `体力 ${signed(e.sp)}`],
    ["bonus", () => `炼金品质 ${signed(e.bonus)}`],
    ["brewFailAdd", () => `炼金炸锅率 ${signedPct(e.brewFailAdd)}`],
    ["rare", () => `稀有素材 ${signedPct(e.rare)}`], ["extra", () => `额外素材 ${signedPct(e.extra)}`],
    ["duration", () => `出门时长 ${signedPct(e.duration)}`],
    ["energy", () => `精力消耗 ${n(e.energy) > 0 ? "+" : "-"}${pct(e.energy)}`],
    ["buyRate", () => `买价 ${n(e.buyRate) > 0 ? "-" : "+"}${pct(e.buyRate)}`],
    ["sellBonus", () => `卖价 ${signedPct(e.sellBonus)}`],
    ["guard", () => `减伤 ${signedPct(e.guard)}`], ["first", () => `首回合伤害 ${signedPct(e.first)}`],
    ["pierce", () => `无视防御 ${signedPct(e.pierce)}`], ["weaken", () => `削弱敌人 ${signedPct(e.weaken)}`],
    ["flee", () => `遇敌率 ${n(e.flee) > 0 ? "-" : "+"}${pct(e.flee)}`],
    ["materialSave", () => `炼金省料 ${signedPct(e.materialSave)}`],
    ["mealMood", () => `旅社吃饭心情 ${signed(e.mealMood)}`], ["restMood", () => `旅社歇脚心情 ${signed(e.restMood)}`],
    ["mood", () => `战斗胜利心情 ${signed(e.mood)}`],
    ["mpRegen", () => `每回合回魔 ${signedPct(e.mpRegen)}`], ["spRegen", () => `每回合回体 ${signedPct(e.spRegen)}`],
    ["fishRate", () => `钓鱼成功率 ${signedPct(e.fishRate)}`],
    ["mineRate", () => `采矿成功率 ${signedPct(e.mineRate)}`],
    ["herbRate", () => `采药成功率 ${signedPct(e.herbRate)}`],
  ];
  const known = new Set(order.map(([k]) => k));
  for (const [k, make] of order) if (has(k)) parts.push(make());
  for (const k of Object.keys(e)) {
    if (known.has(k)) continue;
    if (!Number.isFinite(n(e[k])) || n(e[k]) === 0) continue;
    parts.push(`${k} ${signed(e[k])}`);
  }
  return parts.join(" · ");
}

// 值是「越大越坏」的 key（正值 = 负收益）。
const BAD_WHEN_POSITIVE = new Set(["duration", "energy", "brewFailAdd", "weaken"]);

/** 整条 effect 的收益倾向："positive" | "negative" | "mixed" | "none"（纯恶搞池必须为 "negative"）。 */
export function titleEffectTone(effect) {
  let good = 0;
  let bad = 0;
  for (const [k, v] of Object.entries(effect || {})) {
    const n = Number(v);
    if (!Number.isFinite(n) || n === 0) continue;
    const isGood = BAD_WHEN_POSITIVE.has(k) ? n < 0 : n > 0;
    if (isGood) good++;
    else bad++;
  }
  if (good && bad) return "mixed";
  if (good) return "positive";
  if (bad) return "negative";
  return "none";
}

function uuid() {
  try {
    return randomUUID();
  } catch {
    return `t_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  }
}

function pushUnlockEvent(events, d, now) {
  if (!Array.isArray(events)) return;
  events.push({
    id: uuid(),
    type: "title_unlocked",
    at: now,
    data: { id: d.id, name: d.title, prefix: d.prefix, effect: { ...d.effect }, quote: d.quote },
  });
}

/**
 * 统一称号事件入口（全部内部 try/catch，绝不抛错炸主流程）。返回本次新解锁的 id 数组。
 * 详细 type / payload 见文件头注释。
 */
export function fireTitleEvent(w, type, payload = {}, now = Date.now(), events = null) {
  try {
    if (!w || typeof w !== "object") return [];
    const t = ensureTitles(w);
    const st = t.streaks;
    const su = t.stats;
    const lf = t.lifeFlags;
    const p = payload && typeof payload === "object" ? payload : {};
    switch (type) {
      case "brew": {
        const isFail = p.isFail === true || p.quality === "fail";
        const quality = p.quality || (Number.isFinite(Number(p.score)) ? (Number(p.score) >= 95 ? "perfect" : "normal") : "");
        if (isFail) {
          st.failBrew = (st.failBrew || 0) + 1;
          st.brewNoFail = 0;
          st.perfectBrew = 0;
        } else {
          st.failBrew = 0;
          st.brewNoFail = (st.brewNoFail || 0) + 1;
          st.perfectBrew = quality === "perfect" ? (st.perfectBrew || 0) + 1 : 0;
        }
        const hour = bjHour(now);
        const day = bjDay(now);
        markDay(su.brewDays, day);
        if (hour >= 6 && hour < 9) markDay(su.earlyDays, day);
        if (hour >= 1 && hour < 5) {
          su.brewLate = (su.brewLate || 0) + 1;
          markDay(su.nightDays, day);
        }
        break;
      }
      case "potionDrunk": {
        su.potionDrunk = (su.potionDrunk || 0) + 1;
        if (p.negative === true) su.negativePotion = (su.negativePotion || 0) + 1;
        const day = bjDay(now);
        if (su.potionDayKey !== day) {
          su.potionDayKey = day;
          su.potionDaySet = {};
        }
        if (!su.potionDaySet || typeof su.potionDaySet !== "object") su.potionDaySet = {};
        if (p.recipeId) su.potionDaySet[String(p.recipeId)] = 1;
        su.bestDayDistinct = Math.max(Number(su.bestDayDistinct) || 0, Object.keys(su.potionDaySet).length);
        break;
      }
      case "battle": {
        const won = p.won === true;
        const enemyTier = Math.max(1, Math.floor(Number(p.enemyTier) || 1));
        const family = String(p.enemyFamily || "");
        const eid = String(p.enemyId || "");
        const rounds = Number(p.rounds) || 0;
        const hpRatio = Number(p.hpRatioLeft);
        const lv = Math.max(1, Number(w?.levels?.battle?.level) || 1);
        const playerTier = Math.floor(lv / 20) + 1;
        if (won) {
          const prevLose = st.loseStreak || 0;
          st.winStreak = (st.winStreak || 0) + 1;
          st.loseStreak = 0;
          st.loseTier2 = 0;
          if (prevLose >= 3) su.comebacks = (su.comebacks || 0) + 1;
          st.winNoHit = p.noDamage === true ? (st.winNoHit || 0) + 1 : 0;
          if (rounds === 1) {
            su.oneShotKills = (su.oneShotKills || 0) + 1;
            if (family === "地精") lf.oneShotGoblin = true;
          }
          if (p.weaponless === true && enemyTier >= 2) lf.barehandWin = true;
          if (Number.isFinite(hpRatio)) {
            if (hpRatio <= 0.05) su.clutchWins = (su.clutchWins || 0) + 1;
            if (hpRatio <= 0.1) su.desperateWins = (su.desperateWins || 0) + 1;
          }
          if (lv <= 10 && enemyTier >= 2) {
            lf.rookieWin = true;
            if (Number.isFinite(hpRatio) && hpRatio <= 0.05) lf.nearWinGiant = true;
          }
          if (p.isBoss === true && playerTier < enemyTier) lf.underdogWin = true;
          if (Number(p.gold) >= 1000) lf.luckyGold = true;
        } else {
          st.winStreak = 0;
          st.loseStreak = (st.loseStreak || 0) + 1;
          st.winNoHit = 0;
          su.lostTotal = (su.lostTotal || 0) + 1;
          if (enemyTier >= 2) st.loseTier2 = (st.loseTier2 || 0) + 1;
          if (enemyTier === 1) {
            if (eid === "bee") lf.lostToBee = true;
            else if (family === "昆虫") lf.lostToBug = true;
          }
          if (eid === "slime") lf.lostToSlime = true;
          if (eid === "mouse") lf.lostToMouse = true;
          if (family === "鱼") lf.lostToFish = true;
          if (p.isBoss === true) lf.lostToBoss = true;
        }
        break;
      }
      case "tripStart": {
        const hour = bjHour(now);
        const day = bjDay(now);
        const wk = String(p.weatherKind || w?.weather?.kind || "");
        if (wk === "thunder") su.thunderTrips = (su.thunderTrips || 0) + 1;
        if (wk === "rain" || wk === "snow" || wk === "thunder") su.rainTrips = (su.rainTrips || 0) + 1;
        if (hour >= 6 && hour < 9) markDay(su.morningTripDays, day);
        if (hour >= 0 && hour < 5) markDay(su.nightDays, day);
        let joke = 0;
        const s = w?.workshop;
        if (s && s.equipment && Array.isArray(s.goods)) {
          const byUid = new Map(s.goods.map((g) => [g.uid, g]));
          for (const uid of Object.values(s.equipment)) {
            const g = uid && byUid.get(uid);
            if (g && /joke/.test(String(g.recipeId || ""))) joke++;
          }
        }
        if (joke >= 4) su.jokeGearTrips = (su.jokeGearTrips || 0) + 1;
        if (p.placeId) {
          if (su.spotDayKey !== day || !su.spotDaySet || typeof su.spotDaySet !== "object") {
            su.spotDayKey = day;
            su.spotDaySet = {};
          }
          su.spotDaySet[String(p.placeId)] = 1;
          su.bestDaySpots = Math.max(Number(su.bestDaySpots) || 0, Object.keys(su.spotDaySet).length);
        }
        // 咸鱼翻身：出门前「摸鱼」已满 3 天（lazyDays 由上一次 syncTitles / refreshIdle 刷新）
        if ((su.lazyDays || 0) >= 3) su.lazyBreaks = (su.lazyBreaks || 0) + 1;
        break;
      }
      case "tripEnd": {
        const action = String(p.action || "");
        const lootCount = Math.max(0, Number(p.lootCount) || 0);
        const fishCount = Number(p.fishCount);
        const enemyFights = Math.max(0, Number(p.enemyFights) || 0);
        const allLost = p.allLost === true;
        const wk = String(p.weatherKind || w?.weather?.kind || "");
        if (action === "fishing") {
          const noFish = Number.isFinite(fishCount) ? fishCount <= 0 : lootCount === 0;
          st.tripWhiff = noFish ? (st.tripWhiff || 0) + 1 : 0;
          if (Number.isFinite(fishCount) && lootCount > 0 && fishCount * 2 > lootCount)
            su.fatFishingTrips = (su.fatFishingTrips || 0) + 1;
          if (w?.titles?.worn === "air_force") su.airForceTrips = (su.airForceTrips || 0) + 1;
        }
        if (action === "mining") st.miningShort = lootCount < 3 ? (st.miningShort || 0) + 1 : 0;
        if (action === "herb") st.herbShort = lootCount < 5 ? (st.herbShort || 0) + 1 : 0;
        st.emptyTrip = lootCount === 0 ? (st.emptyTrip || 0) + 1 : 0;
        if (allLost && (wk === "rain" || wk === "snow" || wk === "thunder")) su.rainLost = (su.rainLost || 0) + 1;
        st.peaceTrips = enemyFights === 0 ? (st.peaceTrips || 0) + 1 : 0;
        if (enemyFights >= 5) su.lostWalks = (su.lostWalks || 0) + 1;
        if (p.camped === true) su.campTrips = (su.campTrips || 0) + 1;
        break;
      }
      case "cityVisit": {
        if (p.hit === true) {
          if (p.positive === true) st.positiveTaleStreak = (st.positiveTaleStreak || 0) + 1;
          else if (p.positive === false) st.positiveTaleStreak = 0;
        }
        break;
      }
      case "trade": {
        const gold = Math.max(0, Number(p.gold) || 0);
        if (p.kind === "buy") {
          su.buyGoldTotal = (su.buyGoldTotal || 0) + gold;
          su.buyCount = (su.buyCount || 0) + 1;
          if (p.cheap === true) su.cheapBuys = (su.cheapBuys || 0) + 1;
        } else if (p.kind === "sell") {
          su.sellGoldTotal = (su.sellGoldTotal || 0) + gold;
          su.bestSale = Math.max(Number(su.bestSale) || 0, gold);
          if (p.highPrice === true) su.highSells = (su.highSells || 0) + 1;
          if (p.lowPrice === true) su.lowSells = (su.lowSells || 0) + 1;
        }
        break;
      }
      case "openBox": {
        su.openBoxCount = (su.openBoxCount || 0) + 1;
        if (p.gotNew === true) {
          st.openBoxNew = (st.openBoxNew || 0) + 1;
          st.openBoxRepeat = 0;
        } else {
          st.openBoxRepeat = (st.openBoxRepeat || 0) + 1;
          st.openBoxNew = 0;
        }
        break;
      }
      case "garden": {
        if ((Number(p.harvestCount) || 0) >= 10) su.gardenBigHarvests = (su.gardenBigHarvests || 0) + 1;
        break;
      }
      case "sleepOrRest": {
        const day = p.dayKey || bjDay(now);
        su.restTotal = (su.restTotal || 0) + 1;
        if (su.restDay !== day) {
          su.restDay = day;
          su.restDayCount = 1;
        } else su.restDayCount = (su.restDayCount || 0) + 1;
        const hour = bjHour(now);
        if (hour >= 12 && hour < 15) su.napCount = (su.napCount || 0) + 1;
        if ((Number(w.energy) || 0) < 30) {
          markDay(su.lowEnergyDays, day);
          su.sleepyDays = Math.max(Number(su.sleepyDays) || 0, su.lowEnergyDays.streak || 0);
        }
        break;
      }
      case "crossCity": {
        su.crossCity = (su.crossCity || 0) + 1;
        break;
      }
      default:
        break;
    }
    return syncTitles(w, now, events);
  } catch {
    return [];
  }
}

/** 检查所有未解锁称号：progressOf >= target 就解锁（永不收回）。返回本次新解锁的 id 数组。 */
export function syncTitles(w, now = Date.now(), events = null) {
  try {
    if (!w || typeof w !== "object") return [];
    ensureTitles(w);
    try {
      syncCounters(w);
    } catch {
      /* 老存档字段残缺时跳过回填，照常按现有字段算进度 */
    }
    refreshIdle(w, now);
    const newly = [];
    for (const d of TITLE_DEFS) {
      if (w.titles.unlocked[d.id]) continue;
      let p = 0;
      try {
        p = Number(d.progressOf(w)) || 0;
      } catch {
        p = 0;
      }
      if (p >= d.target) {
        w.titles.unlocked[d.id] = now;
        newly.push(d.id);
        pushUnlockEvent(events, d, now);
      }
    }
    return newly;
  } catch {
    return [];
  }
}

/**
 * 佩戴 / 卸下称号（id 为空字符串 = 卸下）。未解锁、没这个头衔、冷却中都抛中文错误。
 * 10 分钟冷却；opts.ignoreCooldown 可跳过（管理员/测试）。
 */
export function wearTitle(w, id, now = Date.now(), opts = {}) {
  const t = ensureTitles(w);
  const target = id == null ? "" : String(id);
  if (t.worn === target) return t.worn;
  const since = now - (Number(t.wornAt) || 0);
  if (!opts?.ignoreCooldown && Number(t.wornAt) > 0 && since < TITLE_COOLDOWN_MS) {
    const remain = TITLE_COOLDOWN_MS - since;
    const sec = Math.ceil(remain / 1000);
    throw Error(`刚换过头衔，歇口气再换（还差 ${Math.floor(sec / 60)} 分 ${sec % 60} 秒）`);
  }
  if (target) {
    const d = BY_ID.get(target);
    if (!d) throw Error("没有这个头衔");
    if (!t.unlocked[target]) throw Error("还没有解锁这个头衔，戴不上");
  }
  t.worn = target;
  t.wornAt = now;
  return t.worn;
}

/** 当前佩戴称号的 effect（直接叠到 workshop.effects() 的 out 上）。未戴返回 {}。 */
export function titleBonus(w) {
  try {
    if (!w || typeof w !== "object") return {};
    const t = ensureTitles(w);
    const d = BY_ID.get(t.worn);
    if (!d) return {};
    const out = {};
    for (const [k, v] of Object.entries(d.effect || {})) if (Number.isFinite(Number(v))) out[k] = Number(v);
    return out;
  } catch {
    return {};
  }
}

/** 称号面板数据（隐藏且未解锁的称号不泄露 title/prefix/desc/previewName/quote）。 */
export function titlePanel(w, now = Date.now()) {
  if (!w || typeof w !== "object") {
    return { worn: null, wornPrefix: "", displayPrefix: "", cooldownLeftMs: 0, unlockedCount: 0, totalCount: TITLE_TOTAL, list: [] };
  }
  const t = ensureTitles(w);
  if (!t) return { worn: null, wornPrefix: "", displayPrefix: "", cooldownLeftMs: 0, unlockedCount: 0, totalCount: TITLE_TOTAL, list: [] };
  const wornId = t.worn && BY_ID.get(t.worn) ? t.worn : null;
  const wornDef = wornId ? BY_ID.get(wornId) : null;
  const cooldownLeftMs = t.wornAt ? Math.max(0, TITLE_COOLDOWN_MS - (now - (Number(t.wornAt) || 0))) : 0;
  const unlockedCount = TITLE_DEFS.filter((d) => t.unlocked[d.id]).length;
  const list = TITLE_DEFS.map((d) => {
    const unlocked = !!t.unlocked[d.id];
    const worn = wornId === d.id;
    let progress = 0;
    try {
      progress = Math.max(0, Math.min(d.target, Math.floor(Number(d.progressOf(w)) || 0)));
    } catch {
      progress = 0;
    }
    const hide = d.hidden && !unlocked;
    const prefixShown = hide ? "？？？" : d.prefix;
    return {
      id: d.id,
      icon: `/assets/title-${d.id}.webp`,
      title: hide ? "？？？" : d.title,
      prefix: prefixShown,
      previewName: hide ? "？？？" : displayNameWithTitle("鱼鱼", d.id),
      desc: hide ? "？？？" : d.desc,
      hint: d.hint,
      cat: d.cat,
      group: d.group,
      effectText: describeTitleEffect(d.effect),
      effect: { ...d.effect },
      hidden: d.hidden,
      unlocked,
      worn,
      progress,
      target: d.target,
      canWear: unlocked && !worn && cooldownLeftMs === 0,
      quote: unlocked ? d.quote : "",
    };
  });
  return {
    worn: wornId,
    wornPrefix: wornDef ? wornDef.prefix : "",
    displayPrefix: wornDef ? (wornDef.prefix.endsWith("的") ? wornDef.prefix : `${wornDef.prefix}·`) : "",
    cooldownLeftMs,
    unlockedCount,
    totalCount: TITLE_DEFS.length,
    list,
  };
}
