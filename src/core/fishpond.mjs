// 后院鱼池（用户 m00703 第 11 条）：「除草药园再加一个鱼池（可以养鱼），格子先 2 个」。
//
// 设计取舍（跟 garden.mjs 平行，别互相纠缠）：
//   · 只有两个格子 —— 鱼比草药慢，格子上限小一点，种下去就知道要等。
//   · 鱼苗单独一份存货，不进炼金素材箱（同种子的道理，不然会被配方当素材抓走）。
//   · 收成只返回「收了什么」，入库交给 world 的 addMaterials，避免模块成环。
import { randomUUID } from "node:crypto";
import { MATERIALS } from "./alchemy.mjs";

const MAT = new Map(MATERIALS.map((m) => [m[0], m]));

export const POND_COUNT = 4;

// [鱼苗id, 鱼苗名, 长成的水产, 成熟小时数, 小卖部售价]
export const FRIES = [
  ["fry_shell", "小贝苗", "shell1", 2.5, 10],
  ["fry_creek", "溪鱼苗", "fish1", 3, 14],
  ["fry_crab", "礁石蟹苗", "crab2", 4.5, 26],
  ["fry_silver", "银鳞鱼苗", "fish2", 5, 28],
  ["fry_pearl", "珍珠贝苗", "shell2", 6, 34],
  ["fry_eel", "鳗鱼苗", "eel1", 6, 32],
  ["fry_spiral", "螺旋壳苗", "shell3", 7, 32],
  ["fry_coral", "珊瑚枝苗", "coral2", 8, 36],
  ["fry_lantern", "灯笼鱼苗", "fish3", 10, 62],
];

export const FRY_BY_ID = new Map(FRIES.map((f) => [f[0], f]));
export const fryOf = (id) => FRY_BY_ID.get(id) || null;
export const fryLabel = (id) => fryOf(id)?.[1] || id;
export const fryCatch = (id) => fryOf(id)?.[2] || null;
const fryHours = (id) => fryOf(id)?.[3] ?? 4;
export const fryPrice = (id) => fryOf(id)?.[4] ?? 20;
export const fryIcon = (id) => {
  const fish = fryCatch(id);
  return `/assets/mat-${fish}.webp`;
};
export const catchIcon = (id) => `/assets/mat-${id}.webp`;

export function pondInitial(now = Date.now()) {
  return {
    slots: Array.from({ length: POND_COUNT }, () => null),
    // 开局给两包最常见的，别让第一次打开是空池子什么都干不了
    fries: { fry_shell: 2, fry_creek: 1 },
    harvests: [],
    total: 0,
    seededAt: now,
  };
}

export function ensurePond(w) {
  if (!w.pond || typeof w.pond !== "object") w.pond = pondInitial(Date.now());
  const p = w.pond;
  if (!Array.isArray(p.slots)) p.slots = [];
  while (p.slots.length < POND_COUNT) p.slots.push(null);
  if (p.slots.length > POND_COUNT) p.slots.length = POND_COUNT;
  if (!p.fries || typeof p.fries !== "object") p.fries = {};
  if (!Array.isArray(p.harvests)) p.harvests = [];
  if (typeof p.total !== "number") p.total = 0;
  for (const id of Object.keys(p.fries))
    if (!FRY_BY_ID.has(id) || !(p.fries[id] > 0)) delete p.fries[id];
  return p;
}

export const pondReady = (slot, now) => !!slot && now >= (slot.ripeAt || 0);

// 一池能捞几个：普通鱼 1 条，稀有两三条；装备的 extra 也管用。
export function pondYield(fryId, extraChance = 0) {
  const fish = MAT.get(fryCatch(fryId));
  const tier = fish?.[2] ?? 1;
  let n = tier >= 3 ? 2 : 1;
  const bonus = Math.min(0.9, (tier >= 2 ? 0.22 : 0) + extraChance);
  if (Math.random() < bonus) n += 1;
  return n;
}

export function stock(w, args, now, events) {
  const p = ensurePond(w);
  const fryId = String(args.fryId || "");
  if (!fryOf(fryId)) throw Error("没有这种鱼苗");
  if (!(p.fries[fryId] > 0)) throw Error("这种鱼苗用完了");
  let index = Number.isInteger(args.slot) ? args.slot : -1;
  if (index < 0 || index >= POND_COUNT || p.slots[index])
    index = p.slots.findIndex((s) => !s);
  if (index < 0) throw Error("鱼池满了，先捞一捞");
  const hours = fryHours(fryId);
  p.fries[fryId]--;
  if (p.fries[fryId] <= 0) delete p.fries[fryId];
  p.slots[index] = {
    fryId,
    stockedAt: now,
    ripeAt: now + Math.round(hours * 3600000),
  };
  events.push({
    id: randomUUID(),
    type: "pond_stocked",
    at: now,
    data: { slot: index, fryId, fryLabel: fryLabel(fryId), hours, fish: fryCatch(fryId) },
  });
  return { slot: index, fryId, label: fryLabel(fryId), ripeAt: p.slots[index].ripeAt, hours };
}

// 一键全放：拿现有的鱼苗，把空池按顺序放满，苗不够或池子不够就停。
// 2026-12-23 鱼鱼反馈「鱼池得一一池一池放苗，手点十几次太累」。
export function stockAll(w, now, events) {
  const p = ensurePond(w);
  const out = [];
  for (const fryId of Object.keys(p.fries)) {
    while ((p.fries[fryId] || 0) > 0) {
      const index = p.slots.findIndex((s) => !s);
      if (index < 0) return out; // 池子满了
      out.push(stock(w, { fryId, slot: index }, now, events));
    }
  }
  return out;
}

export function harvest(w, args, now, events, extraChance = 0) {
  const p = ensurePond(w);
  const index = Number.isInteger(args.slot) ? args.slot : -1;
  if (index < 0 || index >= POND_COUNT) throw Error("没有这个鱼池格子");
  const slot = p.slots[index];
  if (!slot) throw Error("这个格子还空着");
  if (now < slot.ripeAt) {
    const mins = Math.ceil((slot.ripeAt - now) / 60000);
    const h = Math.floor(mins / 60);
    throw Error(`还没长大，${h > 0 ? `${h} 小时 ${mins % 60} 分钟` : `${mins} 分钟`}后再来`);
  }
  const fish = fryCatch(slot.fryId);
  const count = pondYield(slot.fryId, extraChance);
  const added = [];
  for (let i = 0; i < count; i++) added.push(fish);
  const label = MAT.get(fish)?.[1] || fish;
  p.harvests.unshift({ at: now, slot: index, fryId: slot.fryId, fish, label, count });
  if (p.harvests.length > 30) p.harvests = p.harvests.slice(0, 30);
  p.total += count;
  p.slots[index] = null;
  events.push({
    id: randomUUID(),
    type: "pond_harvested",
    at: now,
    data: { slot: index, fish, count, label },
  });
  return { slot: index, fish, label, count, items: added };
}

export function harvestAll(w, now, events, extraChance = 0) {
  const p = ensurePond(w);
  const out = [];
  for (let i = 0; i < POND_COUNT; i++) {
    if (pondReady(p.slots[i], now)) out.push(harvest(w, { slot: i }, now, events, extraChance));
  }
  return out;
}

export function publicPond(w, now) {
  const p = ensurePond(w);
  const slots = p.slots.map((s, index) => {
    if (!s) return { index, empty: true };
    const fish = MAT.get(fryCatch(s.fryId));
    const total = Math.max(1, s.ripeAt - s.stockedAt);
    const done = Math.min(1, Math.max(0, (now - s.stockedAt) / total));
    return {
      index,
      empty: false,
      fryId: s.fryId,
      fryLabel: fryLabel(s.fryId),
      fish: fryCatch(s.fryId),
      fishLabel: fish?.[1] || fryCatch(s.fryId),
      icon: catchIcon(fryCatch(s.fryId)),
      stockedAt: s.stockedAt,
      ripeAt: s.ripeAt,
      ready: now >= s.ripeAt,
      leftMs: Math.max(0, s.ripeAt - now),
      progress: done,
    };
  });
  const fries = Object.entries(p.fries)
    .filter(([, n]) => n > 0)
    .map(([id, count]) => {
      const f = fryOf(id);
      const fish = MAT.get(fryCatch(id));
      return {
        id,
        label: fryLabel(id),
        count,
        fish: fryCatch(id),
        fishLabel: fish?.[1] || fryCatch(id),
        hours: f[3],
        icon: fryIcon(id),
      };
    })
    .sort((a, b) => a.hours - b.hours);
  return {
    slots,
    fries,
    fryKinds: FRIES.map(([id, label, fish, hours, price]) => ({
      id,
      label,
      fish,
      fishLabel: MAT.get(fish)?.[1] || fish,
      hours,
      price,
      icon: fryIcon(id),
    })),
    harvests: p.harvests.slice(0, 8),
    total: p.total,
    readyCount: slots.filter((s) => !s.empty && s.ready).length,
    emptyCount: slots.filter((s) => s.empty).length,
    count: POND_COUNT,
  };
}

// 小卖部卖鱼苗：每天固定一种，跟种子错开（种子两个 + 鱼苗一个）
export function fryShopFor(day, pick = 1) {
  const h = (s) => {
    let x = 2166136261;
    const str = `${day}:fry:${s}`;
    for (let i = 0; i < str.length; i++) {
      x ^= str.charCodeAt(i);
      x = Math.imul(x, 16777619);
    }
    return (x >>> 0).toString(36);
  };
  return [...FRIES]
    .sort((a, b) => h(a[0]).localeCompare(h(b[0])))
    .slice(0, pick)
    .map(([id, label, fish, hours, price]) => ({
      id: "fry:" + id,
      kind: "fry",
      fryId: id,
      label,
      price,
      hours,
      desc: `放进鱼池 ${hours} 小时能捞，长成是${MAT.get(fish)?.[1] || fish}。`,
      icon: fryIcon(id),
    }));
}
