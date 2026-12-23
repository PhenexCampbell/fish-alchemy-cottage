// 后花园（用户 m13588）：「自己可以种草药，每天收获（每种植物不同的成熟时间），
// 种子可以在市场买、委托、随机事件或者合成」。
//
// 设计取舍：
//   · 成熟时间用**真实小时**，不是游戏内天数 —— 她一天只出几趟门，按天数算
//     会变成「种下去第二天才有事干」，太慢；按小时，一次出门回来就能收两株。
//   · 每块地收完就空着，得自己再种。这样「收」和「种」是两个独立动作，
//     自动干活也知道该先收还是先种。
//   · 种子单独一份存货（不进炼金素材箱）—— 不然「种子」会被配方当素材抓走，
//     而且图鉴/素材统计也会被它们污染。
import { randomUUID } from "node:crypto";
import { MATERIALS } from "./alchemy.mjs";

const MAT = new Map(MATERIALS.map((m) => [m[0], m]));
const cropOf = (id) => MAT.get(id) || null;

export const PLOT_COUNT = 12;

// [种子id, 种子名, 长成的作物, 成熟小时数, 小卖部售价]
// 成熟时间按作物稀有度拉开：路边草一两个小时，金线草要小半天。
export const SEEDS = [
  ["seed_moss", "青苔种子", "herb1", 2, 12],
  ["seed_leaf", "三叶草种子", "leaf1", 2.5, 14],
  ["seed_berry", "树莓种子", "berry1", 3, 18],
  ["seed_grain", "麦穗种子", "grain1", 3, 16],
  ["seed_flower", "野花种子", "flower1", 3.5, 20],
  ["seed_cap", "圆蘑孢子", "cap1", 4, 22],
  ["seed_moss2", "绒苔种子", "moss2", 4, 30],
  ["seed_herb", "药草种子", "herb2", 5, 34],
  ["seed_berry2", "蓝莓种子", "berry2", 6, 44],
  ["seed_bell", "白铃兰种子", "flower2", 6, 52],
  ["seed_apple", "野苹果种子", "apple1", 8, 26],
  ["seed_glow", "发光菌孢子", "glow2", 10, 70],
  ["seed_moon", "月光苔种子", "moon2", 10, 84],
  ["seed_herb3", "月见草种子", "herb3", 12, 120],
  ["seed_night", "夜葵种子", "flower4", 14, 128],
  ["seed_gold", "金线草种子", "herb4", 16, 160],
];

export const SEED_BY_ID = new Map(SEEDS.map((s) => [s[0], s]));
export const seedOf = (id) => SEED_BY_ID.get(id) || null;
export const seedLabel = (id) => seedOf(id)?.[1] || id;
export const seedCrop = (id) => seedOf(id)?.[2] || null;
const seedHours = (id) => seedOf(id)?.[3] ?? 4;
export const seedPrice = (id) => seedOf(id)?.[4] ?? 20;
export const seedIcon = (id) => {
  const crop = seedCrop(id);
  // 种子没有单独的图，借用它长出来的那个素材的图标 —— 一眼能看出这是什么种子。
  return `/assets/mat-${crop}.webp`;
};
export const cropIcon = (id) => `/assets/mat-${id}.webp`;

export function gardenInitial(now = Date.now()) {
  return {
    plots: Array.from({ length: PLOT_COUNT }, () => null),
    // 开局给三包最普通的，别让第一次打开是一块空地什么都干不了
    seeds: { seed_moss: 2, seed_leaf: 2, seed_berry: 1 },
    harvests: [], // 最近收成记录（给面板看「昨天收了什么」）
    total: 0,
    seededAt: now,
  };
}

export function ensureGarden(w) {
  if (!w.garden || typeof w.garden !== "object")
    w.garden = gardenInitial(Date.now());
  const g = w.garden;
  if (!Array.isArray(g.plots)) g.plots = [];
  while (g.plots.length < PLOT_COUNT) g.plots.push(null);
  if (g.plots.length > PLOT_COUNT) g.plots.length = PLOT_COUNT;
  if (!g.seeds || typeof g.seeds !== "object") g.seeds = {};
  if (!Array.isArray(g.harvests)) g.harvests = [];
  if (typeof g.total !== "number") g.total = 0;
  // 老档里可能留着不认识的种子（改过表），顺手清掉，免得种下去算不出成熟时间
  for (const id of Object.keys(g.seeds))
    if (!SEED_BY_ID.has(id) || !(g.seeds[id] > 0)) delete g.seeds[id];
  return g;
}

const kindOfSeed = (id) => seedOf(id)?.[0] || null;
const readyAt = (p) => (p?.ripeAt || 0);
export const isReady = (plot, now) => !!plot && now >= readyAt(plot);

// 一株能收几个：路边的草 1 个，稀有的两三个；装备/技能的多带一件也管用。
export function harvestYield(seedId, now, extraChance = 0) {
  const crop = cropOf(seedCrop(seedId));
  const tier = crop?.[2] ?? 1;
  let n = tier >= 3 ? 2 : 1;
  // 稀有种子再给一次机会多收一个（按品质/装备的 extra 叠上来，上限 0.75）
  const bonus = Math.min(0.9, (tier >= 2 ? 0.25 : 0) + extraChance);
  if (Math.random() < bonus) n += 1;
  return n;
}

// 种一包。plot 不给就找第一块空地。
export function plant(w, args, now, events) {
  const g = ensureGarden(w);
  const seedId = String(args.seedId || "");
  if (!seedOf(seedId)) throw Error("没有这种种子");
  if (!(g.seeds[seedId] > 0)) throw Error("这种种子用完了");
  let index = Number.isInteger(args.plot) ? args.plot : -1;
  if (index < 0 || index >= PLOT_COUNT || g.plots[index])
    index = g.plots.findIndex((p) => !p);
  if (index < 0) throw Error("地都种满了，先收一收");
  const hours = seedHours(seedId);
  g.seeds[seedId]--;
  if (g.seeds[seedId] <= 0) delete g.seeds[seedId];
  g.plots[index] = {
    seedId,
    plantedAt: now,
    ripeAt: now + Math.round(hours * 3600000),
  };
  events.push({
    id: randomUUID(),
    type: "garden_planted",
    at: now,
    data: { plot: index, seedId, seedLabel: seedLabel(seedId), hours, crop: seedCrop(seedId) },
  });
  return {
    plot: index,
    seedId,
    label: seedLabel(seedId),
    ripeAt: g.plots[index].ripeAt,
    hours,
  };
}

// 一键全种：拿现有的种子，把空地按顺序填满，种子不够或地不够就停。
// 2026-12-23 鱼鱼反馈「12 块地只能一块一块种，手点十几次太累」。
export function plantAll(w, now, events) {
  const g = ensureGarden(w);
  const out = [];
  for (const seedId of Object.keys(g.seeds)) {
    while ((g.seeds[seedId] || 0) > 0) {
      const index = g.plots.findIndex((p) => !p);
      if (index < 0) return out; // 地满了
      out.push(plant(w, { seedId, plot: index }, now, events));
    }
  }
  return out;
}

// 收一块地。没熟就报还差多久，别让人干等。
export function harvest(w, args, now, events, extraChance = 0) {
  const g = ensureGarden(w);
  const index = Number.isInteger(args.plot) ? args.plot : -1;
  if (index < 0 || index >= PLOT_COUNT) throw Error("没有这块地");
  const plot = g.plots[index];
  if (!plot) throw Error("这块地空着");
  if (now < plot.ripeAt) {
    const mins = Math.ceil((plot.ripeAt - now) / 60000);
    const h = Math.floor(mins / 60);
    throw Error(
      `还没熟，${h > 0 ? `${h} 小时 ${mins % 60} 分钟` : `${mins} 分钟`}后再来`,
    );
  }
  const crop = seedCrop(plot.seedId);
  const count = harvestYield(plot.seedId, now, extraChance);
  // 收成只算出「收了几件」，真正入库交给 world 侧的 addMaterials ——
  // garden 不能反过来 import workshop（会跟 workshop→garden 成环）。
  const added = [];
  for (let i = 0; i < count; i++) added.push(crop);
  g.harvests.unshift({
    at: now,
    plot: index,
    seedId: plot.seedId,
    crop,
    label: MAT.get(crop)?.[1] || crop,
    count,
  });
  if (g.harvests.length > 30) g.harvests = g.harvests.slice(0, 30);
  g.total += count;
  g.plots[index] = null;
  events.push({
    id: randomUUID(),
    type: "garden_harvested",
    at: now,
    data: { plot: index, seedId: plot.seedId, crop, count, label: MAT.get(crop)?.[1] || crop },
  });
  return { plot: index, crop, label: MAT.get(crop)?.[1] || crop, count, items: added };
}

// 一次收完所有熟的（面板上那个「全收」按钮）
export function harvestAll(w, now, events, extraChance = 0) {
  const g = ensureGarden(w);
  const out = [];
  for (let i = 0; i < PLOT_COUNT; i++) {
    if (isReady(g.plots[i], now)) out.push(harvest(w, { plot: i }, now, events, extraChance));
  }
  return out;
}

export function publicGarden(w, now) {
  const g = ensureGarden(w);
  const plots = g.plots.map((p, index) => {
    if (!p) return { index, empty: true };
    const crop = cropOf(seedCrop(p.seedId));
    const total = Math.max(1, p.ripeAt - p.plantedAt);
    const done = Math.min(1, Math.max(0, (now - p.plantedAt) / total));
    return {
      index,
      empty: false,
      seedId: p.seedId,
      seedLabel: seedLabel(p.seedId),
      crop: seedCrop(p.seedId),
      cropLabel: crop?.[1] || seedCrop(p.seedId),
      icon: cropIcon(seedCrop(p.seedId)),
      plantedAt: p.plantedAt,
      ripeAt: p.ripeAt,
      ready: now >= p.ripeAt,
      leftMs: Math.max(0, p.ripeAt - now),
      progress: done,
    };
  });
  const seeds = Object.entries(g.seeds)
    .filter(([, n]) => n > 0)
    .map(([id, count]) => {
      const s = seedOf(id);
      const crop = cropOf(seedCrop(id));
      return {
        id,
        label: seedLabel(id),
        count,
        crop: seedCrop(id),
        cropLabel: crop?.[1] || seedCrop(id),
        hours: s[3],
        icon: seedIcon(id),
      };
    })
    // 熟得快的排前面，日常用的种子一眼能找到
    .sort((a, b) => a.hours - b.hours);
  return {
    plots,
    seeds,
    seedKinds: SEEDS.map(([id, label, crop, hours, price]) => ({
      id,
      label,
      crop,
      cropLabel: cropOf(crop)?.[1] || crop,
      hours,
      price,
      icon: seedIcon(id),
    })),
    harvests: g.harvests.slice(0, 8),
    total: g.total,
    readyCount: plots.filter((p) => !p.empty && p.ready).length,
    emptyCount: plots.filter((p) => p.empty).length,
  };
}

// 给商店/委托/事件用：按价格挑一批种子（稳定、同一天不重复）
export function seedShopFor(day, pick = 2) {
  const h = (s) => {
    let x = 2166136261;
    const str = `${day}:seed:${s}`;
    for (let i = 0; i < str.length; i++) {
      x ^= str.charCodeAt(i);
      x = Math.imul(x, 16777619);
    }
    return (x >>> 0).toString(36);
  };
  return [...SEEDS]
    .sort((a, b) => h(a[0]).localeCompare(h(b[0])))
    .slice(0, pick)
    .map(([id, label, crop, hours, price]) => ({
      id: "seed:" + id,
      kind: "seed",
      seedId: id,
      label,
      price,
      hours,
      desc: `种下去 ${hours} 小时能收，长出来是${cropOf(crop)?.[1] || crop}。`,
      icon: seedIcon(id),
    }));
}

export const gardenSeedPool = () => SEEDS.map((s) => s[0]);

// 委托/随机事件发种子（用户 m13588「种子可以在市场买，委托，随机事件…获得」）。
// 按日期稳定挑一种，同一天不会刷新变；离成熟快的优先，让玩家立刻有事干。
export function seedForDay(day) {
  let x = 2166136261;
  const str = `garden-seed:${day}`;
  for (let i = 0; i < str.length; i++) {
    x ^= str.charCodeAt(i);
    x = Math.imul(x, 16777619);
  }
  const pool = SEEDS.slice().sort((a, b) => a[3] - b[3]);
  return pool[(x >>> 0) % pool.length][0];
}
