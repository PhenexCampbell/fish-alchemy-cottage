// 日常委托（2026-12-21 用户 m02333/m02393/m02535 拍板）。
//
// 和「每日委托（公会三单）」不是一回事：那个是交成品、一天三单、必须和货；这个是
// 天天都能做、单数不设上限的资源类小活，给经验、给金币、给种子/鱼苗/没鉴定的小物配方。
//
// 用户定下的五条口径（逐条对应，改之前先读一遍）：
//   1. 面板放在「委托」页里、名字叫**日常**（1B/6A，不新建页签）。
//   2. 五种：上交采集素材（炼金经验）、讨伐（战斗经验，**要显示怪物刷新地**）、
//      送包裹、种地、养鱼。②讨伐是「打某个采集点里的任意怪」（1A）。
//   3. 经验用**纯静态阶位表**（2A），不按材料价值换算 —— 高阶升级慢是预期，将来要改
//      只换一张表。
//   4. 成就**不新建分类**，挂「旅行」（3B）。
//   5. 每日单数**不设上限**，改用「同城同类型今天第 N 单，交付数量 ×(1+0.35×(N-1))、
//      经验金币不变」的软上限 —— 前几单划算，越刷越亏，不用写死上限。
//
// 防刷四条（每条都在下面代码里有落点）：
//   ① 讨伐/种地/养鱼接单时**快照计数**，只认接单之后的增量（不让你拿昨天的收成来交）；
//   ② 素材单直接扣箱子里的现货（买素材来交会亏钱，见金币表）；
//   ③ 送包裹的奖励链里没有「经验→材料→经验」的闭环，卷子只出小物配方；
//   ④ 日常**不进 autopilot**（4A）：自动打工只认公会那三单，这里一律不碰。
import { randomUUID } from "node:crypto";
import { TIER_LABEL, addExp, levelsOf, tierOfLevel } from "./levels.mjs";
import { MATERIALS, RECIPES, material, priceOf, recipe } from "./alchemy.mjs";
import { bump, achievementState } from "./achievements.mjs";
import { counterOf } from "./tasks.mjs";
import { AREA_MAPS, cityOf } from "./region.mjs";
import { PLACES } from "./places.mjs";
import { ensure as ensureWorkshop } from "./workshop-store.mjs";
import { ensureGarden, seedForDay, seedLabel } from "./garden.mjs";
import { ensurePond, FRIES, fryLabel } from "./fishpond.mjs";
import { fireTitleEvent } from "./titles.mjs";
import { cityInfo } from "./city.mjs";

const STACK_MAX = 99;
const GROWTH = 0.35;
// 交日常时顺手掉一张「神秘的配方」的概率（%）。只从 randomShop 那批恶搞配方里抽。
const MYSTERY_DROP_PCT = 22;

// ── 阶位表（下标 = 阶位-1，2A 纯静态）──────────────────────────
// 素材单：数量 / 炼金经验 / 金币。一阶 90 经验 ≈ 3 锅当量（用户 m02393 的保底口径）。
const MAT_NEED = [6, 7, 8, 10, 12, 14];
const MAT_EXP = [90, 120, 240, 420, 720, 1200];
const MAT_GOLD = [40, 75, 140, 240, 400, 680];
// 讨伐单：只数 / 战斗经验 / 金币。经验正好等于 BATTLE_EXP[t].narrow（一阶 48）。
const HUNT_NEED = [6, 7, 8, 10, 12, 14];
const HUNT_EXP = [48, 96, 192, 370, 660, 1140];
const HUNT_GOLD = [60, 110, 200, 340, 560, 900];
// 种地 / 养鱼：数量按「收了几株 / 捞了几条」算，经验走炼金线。
const GARDEN_NEED = [5, 6, 7, 8, 9, 10];
const GARDEN_EXP = [60, 90, 180, 320, 560, 900];
const GARDEN_GOLD = [30, 55, 100, 170, 280, 460];
const POND_NEED = [3, 4, 5, 6, 7, 8];
const POND_EXP = [60, 90, 180, 320, 560, 900];
const POND_GOLD = [30, 55, 100, 170, 280, 460];

const TYPE_LABEL = {
  material: "上交素材",
  hunt: "讨伐",
  package: "送包裹",
  garden: "种地",
  pond: "养鱼",
};
export const ERRAND_TYPES = ["material", "hunt", "package", "garden", "pond"];

const dayOf = (now) => new Date(now + 28800000).toISOString().slice(0, 10);
const at = (arr, tier) => arr[Math.max(0, Math.min(arr.length - 1, (tier || 1) - 1))];
const myAlchemyTier = (w) => tierOfLevel(levelsOf(w).alchemy.level);
const myBattleTier = (w) => tierOfLevel(levelsOf(w).battle.level);

function hash(str) {
  let x = 2166136261;
  for (let i = 0; i < str.length; i++) {
    x ^= str.charCodeAt(i);
    x = Math.imul(x, 16777619);
  }
  return x >>> 0;
}
function pickByDay(list, seed) {
  if (!list.length) return null;
  return list[hash(seed) % list.length];
}

// ── 存档 ──────────────────────────────────────────────────────
export function ensureErrands(w) {
  if (!w.errands || typeof w.errands !== "object") w.errands = {};
  const e = w.errands;
  if (!e.seq || typeof e.seq !== "object") e.seq = {};
  for (const t of ERRAND_TYPES) e.seq[t] = Math.max(0, Math.floor(Number(e.seq[t]) || 0));
  if (!e.open || typeof e.open !== "object") e.open = {};
  for (const t of ["material", "hunt", "garden", "pond"]) e.open[t] = e.open[t] || null;
  if (!Array.isArray(e.scrolls)) e.scrolls = [];
  if (!Array.isArray(e.history)) e.history = [];
  return e;
}
// 跨天切换：清掉「今天第几单」与接单快照（没交的接单自然作废）。
function ensure(w, now) {
  const e = ensureErrands(w);
  const day = dayOf(now);
  if (e.day !== day) {
    e.day = day;
    e.seq = {};
    for (const t of ERRAND_TYPES) e.seq[t] = 0;
    e.open = { material: null, hunt: null, garden: null, pond: null };
  }
  return e;
}

// ── 今天的单子长什么样 ────────────────────────────────────────
// 素材单：按「本城 + 日期 + 阶位」定一种素材，同一天同一阶永远是同一种。
function matWanted(w, now, seq) {
  const tier = myAlchemyTier(w);
  const city = w.base || "salin";
  const pool = MATERIALS.filter((m) => Number(m[2]) === tier);
  const base = pickByDay(pool, `${dayOf(now)}:errand-mat:${city}:${seq}`);
  return base ? base[0] : null;
}
// 讨伐单：本城采集点里、阶位够得着的，按日期挑一个（面板要把刷新地显示出来）。
function huntSpot(w, now, seq) {
  const city = w.base || "salin";
  const tier = myBattleTier(w);
  // AREA_MAPS 的 spots 只有 id/x/y，名字和阶位要去 PLACES 里查（label 不是 name）。
  const spots = (AREA_MAPS[city]?.spots || [])
    .map((p) => PLACES.find((x) => x.id === p.id))
    .filter((p) => p && Number(p.tier || 1) <= tier);
  return pickByDay(spots, `${dayOf(now)}:errand-hunt:${city}:${seq}`) || null;
}

function needOf(kind, w, seq) {
  const t = kind === "hunt" ? myBattleTier(w) : myAlchemyTier(w);
  const base = kind === "material" ? at(MAT_NEED, t) : kind === "hunt" ? at(HUNT_NEED, t) : kind === "garden" ? at(GARDEN_NEED, t) : at(POND_NEED, t);
  return Math.max(1, Math.round(base * (1 + GROWTH * seq)));
}
function rewardOf(kind, w) {
  const t = kind === "hunt" ? myBattleTier(w) : myAlchemyTier(w);
  const exp = kind === "material" ? at(MAT_EXP, t) : kind === "hunt" ? at(HUNT_EXP, t) : kind === "garden" ? at(GARDEN_EXP, t) : at(POND_EXP, t);
  const gold = kind === "material" ? at(MAT_GOLD, t) : kind === "hunt" ? at(HUNT_GOLD, t) : kind === "garden" ? at(GARDEN_GOLD, t) : at(POND_GOLD, t);
  return { exp, gold, track: kind === "hunt" ? "battle" : "alchemy" };
}

function deltaOf(w, key, snap) {
  // 讨伐的 kill:<采集点> 计数在 w.tasks.counters（tasks.mjs），别的在成就计数里，两张表不能混。
  const cur = key.startsWith("kill:")
    ? counterOf(w, key)
    : Number(achievementState(w).counters?.[key]) || 0;
  return Math.max(0, (Number(cur) || 0) - (Number(snap) || 0));
}

// ── 面板 ──────────────────────────────────────────────────────
export function errandPanel(w, now) {
  const e = ensure(w, now);
  const s = ensureWorkshop(w);
  const out = [];

  // 素材
  {
    const seq = e.seq.material || 0;
    const open = e.open.material;
    const wantId = open?.materialId || matWanted(w, now, seq);
    const m = wantId ? material(wantId) : null;
    const need = open?.need || needOf("material", w, seq);
    const have = m ? (s.materials?.[wantId] || 0) : 0;
    const r = rewardOf("material", w);
    out.push({
      type: "material",
      label: TYPE_LABEL.material,
      tier: myAlchemyTier(w),
      tierLabel: TIER_LABEL[myAlchemyTier(w)],
      accepted: !!open,
      target: wantId || "",
      targetLabel: m ? m[1] : "",
      icon: wantId ? `/assets/mat-${wantId}.webp` : "",
      need,
      have: Math.min(have, need),
      ready: !!open && have >= need,
      seq: seq + 1,
      exp: r.exp,
      gold: r.gold,
      track: r.track,
      desc: m ? `交 ${need} 份「${m[1]}」（箱里 ${have}）` : "今天没有合适的素材单",
    });
  }

  // 讨伐
  {
    const seq = e.seq.hunt || 0;
    const open = e.open.hunt;
    const spot = open?.spotId ? { id: open.spotId, label: open.spotLabel } : huntSpot(w, now, seq);
    const need = open?.need || needOf("hunt", w, seq);
    const got = open ? deltaOf(w, `kill:${open.spotId}`, open.snap) : 0;
    const r = rewardOf("hunt", w);
    out.push({
      type: "hunt",
      label: TYPE_LABEL.hunt,
      tier: myBattleTier(w),
      tierLabel: TIER_LABEL[myBattleTier(w)],
      accepted: !!open,
      spot: spot?.id || "",
      spotLabel: spot?.label || "",
      need,
      have: Math.min(got, need),
      ready: !!open && got >= need,
      seq: seq + 1,
      exp: r.exp,
      gold: r.gold,
      track: r.track,
      desc: spot ? `去「${spot.label}」击败 ${need} 只怪（已打 ${got}）` : "这一带没有够得着的采集点",
    });
  }

  // 送包裹
  {
    const city = w.base || "salin";
    const hereNation = cityOf(city)?.nation || "";
    // 2026-12-27 用户 m03483：飞空艇只在区域主城 + 浮空群岛各城；浮空群岛只能搭飞空艇。
    // 送包裹走的是「走路/坐车」那套（单程 40 分钟上下、不含船票），所以只能送同一个
    // 大区域里的陆地城；浮空群岛的城和别的大区域送不了，别摆出来让人点了被拒。
    const dests = Object.keys(w.visitedCities || {})
      .filter((id) => id && id !== city && cityInfo(id))
      .filter((id) => {
        const n = cityOf(id)?.nation || "";
        return n === hereNation && n !== "skyisle";
      })
      .map((id) => ({ id, label: cityInfo(id)?.name || id }));
    const seq = e.seq.package || 0;
    const r = rewardOf("package", w);
    out.push({
      type: "package",
      label: TYPE_LABEL.package,
      seq: seq + 1,
      accepted: false,
      dests,
      busy: !!w.travel?.current,
      desc:
        dests.length === 0
          ? "还没去过别的城 —— 先去一趟，回来就能接了"
          : `把包裹送到别的城（${dests.map((d) => d.label).join(" / ")}），单程 40 分钟上下、来回一小时半左右，` +
            "到了自动返程（途中家里和后院动不了）；" +
            "回礼是随机的：一半是素材、三成是没鉴定的小物配方、两成是金币",
      exp: 40 * myAlchemyTier(w),
      // 金币只是两成的那一档，不能写成「金币 +200」当成保底（用户最恨把随机写成确定）。
      gold: 0,
      track: "alchemy",
    });
  }

  // 种地
  {
    const seq = e.seq.garden || 0;
    const open = e.open.garden;
    const need = open?.need || needOf("garden", w, seq);
    const got = open ? deltaOf(w, "gardenHarvest", open.snap) : 0;
    const r = rewardOf("garden", w);
    const seed = seedForDay(dayOf(now));
    out.push({
      type: "garden",
      label: TYPE_LABEL.garden,
      tier: myAlchemyTier(w),
      tierLabel: TIER_LABEL[myAlchemyTier(w)],
      accepted: !!open,
      need,
      have: Math.min(got, need),
      ready: !!open && got >= need,
      seq: seq + 1,
      exp: r.exp,
      gold: r.gold,
      track: r.track,
      rewardSeed: seed,
      rewardSeedLabel: seedLabel(seed),
      desc: `收成 ${need} 株（已收 ${got}），交单另送一包「${seedLabel(seed)}」`,
    });
  }

  // 养鱼
  {
    const seq = e.seq.pond || 0;
    const open = e.open.pond;
    const need = open?.need || needOf("pond", w, seq);
    const got = open ? deltaOf(w, "pondHarvest", open.snap) : 0;
    const r = rewardOf("pond", w);
    const fry = FRIES[hash(`${dayOf(now)}:errand-fry`) % FRIES.length];
    out.push({
      type: "pond",
      label: TYPE_LABEL.pond,
      tier: myAlchemyTier(w),
      tierLabel: TIER_LABEL[myAlchemyTier(w)],
      accepted: !!open,
      need,
      have: Math.min(got, need),
      ready: !!open && got >= need,
      seq: seq + 1,
      exp: r.exp,
      gold: r.gold,
      track: r.track,
      rewardFry: fry[0],
      rewardFryLabel: fryLabel(fry[0]),
      desc: `捞出 ${need} 条（已捞 ${got}），交单另送 1 只「${fryLabel(fry[0])}」`,
    });
  }

  return {
    day: e.day,
    total: e.history.length,
    scrolls: e.scrolls.map((x) => ({ uid: x.uid, at: x.at, label: x.label || "未鉴定的小物配方" })),
    parcel: w.travel?.current?.isParcel
      ? {
          dest: w.travel.current.parcelDest,
          label: w.travel.current.parcelDestLabel,
          returnAt: w.travel.current.returnAt,
        }
      : null,
    types: out,
    history: e.history.slice(-8).reverse(),
  };
}

// ── 接单 / 交付 ───────────────────────────────────────────────
export function errandAccept(w, args, now, events) {
  const e = ensure(w, now);
  const type = String(args?.type || "");
  if (!["material", "hunt", "garden", "pond"].includes(type))
    throw Error("这条日常不用接，直接交就行");
  if (e.open[type]) throw Error("这条已经接过单了，先去交");
  if (w.travel?.current) throw Error("她还在外面呢");
  const seq = e.seq[type] || 0;
  const need = needOf(type, w, seq);
  let snap = null;
  if (type === "material") {
    const id = matWanted(w, now, seq);
    if (!id) throw Error("今天没有合适的素材单");
    e.open.material = { materialId: id, need };
  } else if (type === "hunt") {
    const spot = huntSpot(w, now, seq);
    if (!spot) throw Error("这一带还没有够得着的采集点");
    snap = counterOf(w, `kill:${spot.id}`);
    e.open.hunt = { spotId: spot.id, spotLabel: spot.label, need, snap };
  } else if (type === "garden") {
    snap = Number(achievementState(w).counters?.gardenHarvest) || 0;
    e.open.garden = { need, snap };
  } else {
    snap = Number(achievementState(w).counters?.pondHarvest) || 0;
    e.open.pond = { need, snap };
  }
  events.push({ id: randomUUID(), type: "errand_accept", at: now, data: { type, need } });
  return { type, need };
}

export function errandDeliver(w, args, now, events) {
  const e = ensure(w, now);
  const s = ensureWorkshop(w);
  const type = String(args?.type || "");
  const open = e.open[type];
  if (!open) throw Error("还没接这条单");
  if (w.travel?.current) throw Error("她还在外面呢，回来再交");
  const r = rewardOf(type, w);

  if (type === "material") {
    const have = s.materials?.[open.materialId] || 0;
    if (have < open.need)
      throw Error(`箱里只有 ${have} 份，还差 ${open.need - have} 份`);
    s.materials[open.materialId] = have - open.need;
    if (s.materials[open.materialId] <= 0) delete s.materials[open.materialId];
  } else if (type === "hunt") {
    const got = deltaOf(w, `kill:${open.spotId}`, open.snap);
    if (got < open.need) throw Error(`在「${open.spotLabel}」只打了 ${got} 只，还要 ${open.need - got} 只`);
  } else if (type === "garden") {
    const got = deltaOf(w, "gardenHarvest", open.snap);
    if (got < open.need) throw Error(`这几天只收了 ${got} 株，还要 ${open.need - got} 株`);
  } else if (type === "pond") {
    const got = deltaOf(w, "pondHarvest", open.snap);
    if (got < open.need) throw Error(`这几天只捞了 ${got} 条，还要 ${open.need - got} 条`);
  } else {
    throw Error("这条日常不是点一下就交的");
  }

  const got = addExp(levelsOf(w)[r.track], r.exp);
  s.gold += r.gold;
  const bonus = [];

  // 种地 / 养鱼额外送种子 / 鱼苗（用户 m02535：「可以给种子或者鱼苗」）。
  if (type === "garden") {
    const seed = seedForDay(dayOf(now));
    const gd = ensureGarden(w);
    gd.seeds[seed] = (gd.seeds[seed] || 0) + 1;
    bonus.push({ kind: "seed", id: seed, label: seedLabel(seed) });
    bump(w, "errandGarden", 1);
  } else if (type === "pond") {
    const fry = FRIES[hash(`${dayOf(now)}:errand-fry`) % FRIES.length][0];
    const p = ensurePond(w);
    p.fries[fry] = (p.fries[fry] || 0) + 1;
    bonus.push({ kind: "fry", id: fry, label: fryLabel(fry) });
    bump(w, "errandPond", 1);
  } else if (type === "material") {
    bump(w, "errandMaterial", 1);
  } else {
    bump(w, "errandHunt", 1);
  }

  // 偶尔顺手掉一张「神秘的配方」（用户 2026-12-23 拍板：商店随机卖 + 日常偶尔也给）。
  // 用「日期:类型:第几单」做确定性判定 —— 同一天同一单读档重来结果不变，不能靠反复重交刷池子。
  {
    const roll = hash(`${dayOf(now)}:${type}:${e.seq[type] || 0}:mystery`) % 100;
    if (roll < MYSTERY_DROP_PCT) {
      const pool = RECIPES.filter((x) => x[5]?.randomShop === true);
      if (pool.length) {
        const pick = pool[hash(`${dayOf(now)}:${type}:${e.seq[type] || 0}:mystery-pick`) % pool.length];
        const item = { uid: randomUUID(), recipeId: pick[0], at: now, label: "神秘的配方" };
        e.scrolls.push(item);
        bonus.push({ kind: "scroll", uid: item.uid, label: "神秘的配方" });
      }
    }
  }

  e.open[type] = null;
  e.seq[type] = (e.seq[type] || 0) + 1;
  e.history.push({ at: now, type, label: TYPE_LABEL[type], exp: r.exp, gold: r.gold, levelUp: got.levels, turn: got.level });
  if (e.history.length > 60) e.history = e.history.slice(-60);
  events.push({
    id: randomUUID(),
    type: "errand_done",
    at: now,
    data: { type, label: TYPE_LABEL[type], exp: r.exp, gold: r.gold, track: r.track },
  });
  return { type, exp: r.exp, gold: r.gold, track: r.track, levelUp: got.levels, turn: got.level, bonus };
}

// ── 送包裹（走 travel 通道，回来时由 world.arrive 里的 isParcel 分支结算）──
export function errandParcel(w, args, now, events) {
  const e = ensure(w, now);
  if (w.travel?.current) throw Error("她还在外面呢");
  const city = w.base || "salin";
  const dest = String(args?.city || "");
  if (!dest) throw Error("要送去哪座城？");
  if (dest === city) throw Error("就是这座城，换个地方送吧");
  if (!w.visitedCities?.[dest]) throw Error("还没去过那座城，先自己去一趟");
  const hereNation = cityOf(city)?.nation || "";
  const destNation = cityOf(dest)?.nation || "";
  if (hereNation === "skyisle" || destNation === "skyisle")
    throw Error("浮空群岛是浮空岛，送包裹只能走陆路——得先搭飞空艇回陆地");
  if (hereNation && destNation && hereNation !== destNation)
    throw Error("送包裹只在同一个大区域里送——跨大区域得自己搭飞空艇");
  const info = cityInfo(dest);
  // 2026-12-23 鱼鱼反馈：原来单程 60~90 分、来回两个多小时，跟说明里「一小时上下」对不上。
  // 改成单程 38~52 分（来回 76~104 分），说明文案也照实写。
  const oneWay = 38 + Math.round(Math.random() * 14);
  const back = now + oneWay * 2 * 60000;
  const label = `去${info?.name || dest}送包裹`;
  w.travel.current = {
    id: randomUUID(),
    place: { id: "parcel:" + dest, label, kind: "city", action: "parcel", actionLabel: "送包裹" },
    intent: { action: "parcel", destination: dest, reason: "替公会送一件包裹", wish: "交到对方手里就回来，不搬据点" },
    departedAt: now,
    returnAt: back,
    note: `${label}，单程约 ${oneWay} 分钟，来回约 ${oneWay * 2} 分钟`,
    phase: "away",
    isParcel: true,
    parcelDest: dest,
    parcelDestLabel: info?.name || dest,
    parcelTier: myAlchemyTier(w),
  };
  events.push({ id: randomUUID(), type: "departed", at: now, data: { tripId: w.travel.current.id, intent: w.travel.current.intent } });
  return { label, back, dest };
}

// 回来时结算（world.arrive 调）。
export function settleParcel(w, now, events) {
  const trip = w.travel?.current;
  if (!trip?.isParcel) return null;
  const e = ensure(w, now);
  const s = ensureWorkshop(w);
  const tier = trip.parcelTier || 1;
  const roll = Math.random();
  let reward = null;

  if (roll < 0.5) {
    // 物品：本阶及以下的素材 1~2 份
    const pool = MATERIALS.filter((m) => Number(m[2]) <= tier);
    const m = pool[Math.floor(Math.random() * pool.length)];
    if (m) {
      const n = 1 + Math.floor(Math.random() * 2);
      const room = Math.max(0, STACK_MAX - (s.materials[m[0]] || 0));
      const gain = Math.min(n, room);
    if (gain > 0) {
      s.materials[m[0]] = (s.materials[m[0]] || 0) + gain;
      if (!s.found[m[0]]) s.found[m[0]] = now;
      // 2026-12-28 v2：日常奖励的素材也记入「累计到手」（任务链备料门槛认 gained）。
      if (!s.gained || typeof s.gained !== "object") s.gained = {};
      s.gained[m[0]] = (Number(s.gained[m[0]]) || 0) + gain;
    }
      reward = { kind: "material", id: m[0], label: m[1], count: gain };
    }
  } else if (roll < 0.8) {
    // 没鉴定的小物配方（不告诉你是什么，到手拆开才知道）
    const known = new Set(s.known || []);
    const list = RECIPES.filter((r) => r[2] === "curio" && !known.has(r[0]));
    const chosen = list.length ? list[Math.floor(Math.random() * list.length)][0] : null;
    if (chosen) {
      const item = { uid: randomUUID(), recipeId: chosen, at: now };
      e.scrolls.push(item);
      reward = { kind: "scroll", uid: item.uid, label: "未鉴定的小物配方" };
    } else {
      s.gold += 80 * tier;
      reward = { kind: "gold", gold: 80 * tier };
    }
  } else {
    const gold = 120 + 80 * tier + Math.floor(Math.random() * 60);
    s.gold += gold;
    reward = { kind: "gold", gold };
  }

  const exp = 40 * tier;
  const got = addExp(levelsOf(w).alchemy, exp);
  e.seq.package = (e.seq.package || 0) + 1;
  e.history.push({ at: now, type: "package", label: TYPE_LABEL.package, exp, gold: reward?.gold || 0, reward: reward?.kind || "" });
  if (e.history.length > 60) e.history = e.history.slice(-60);
  bump(w, "errandParcel", 1);

  const label = trip.parcelDestLabel;
  w.travel.current = null;
  w.travel.lastReturnedAt = now;
  w.travel.history = Array.isArray(w.travel.history) ? w.travel.history : [];
  w.travel.history.push({ ...trip, returnedAt: now, earned: reward?.gold || 0 });
  if (w.travel.history.length > 80) w.travel.history = w.travel.history.slice(-80);
  events.push({
    id: randomUUID(),
    type: "parcel_done",
    at: now,
    data: { tripId: trip.id, label, dest: trip.parcelDest, exp, reward },
  });
  return { label, exp, reward, levelUp: got.levels };
}

// ── 拆卷 ──────────────────────────────────────────────────────
export function errandOpenScroll(w, args, now, events) {
  const e = ensure(w, now);
  const s = ensureWorkshop(w);
  const uid = String(args?.uid || "");
  const idx = uid ? e.scrolls.findIndex((x) => x.uid === uid) : e.scrolls.length - 1;
  if (idx < 0) throw Error("没有这张卷");
  const [item] = e.scrolls.splice(idx, 1);
  const r = recipe(item.recipeId);
  if (!r) throw Error("这张卷是空的");
  if ((s.known || []).includes(item.recipeId)) {
    const gold = Math.max(1, priceOf(r[4], 30));
    s.gold += gold;
    try { fireTitleEvent(w, "openBox", { gotNew: false }, now, events); } catch {}
    events.push({ id: randomUUID(), type: "scroll_melted", at: now, data: { recipeId: item.recipeId, gold } });
    return { kind: "gold", gold, label: r[1] };
  }
  s.known.push(item.recipeId);
  try { fireTitleEvent(w, "openBox", { gotNew: true }, now, events); } catch {}
  s.learnedAt[item.recipeId] = now;
  bump(w, "learnRecipe", 1);
  events.push({ id: randomUUID(), type: "scroll_opened", at: now, data: { recipeId: item.recipeId } });
  return { kind: "recipe", recipeId: item.recipeId, label: r[1] };
}
