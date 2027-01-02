import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
export const SALIN_OVERVIEW_DEFAULT = [
  { id: "royal", label: "王城学院区", x: 5, y: 2, w: 43, h: 32 },
  { id: "central", label: "中央广场工房区", x: 44, y: 26, w: 24, h: 31 },
  { id: "market", label: "商业街区", x: 27, y: 51, w: 40, h: 36 },
  { id: "harbor", label: "海港码头区", x: 66, y: 42, w: 27, h: 51 },
  { id: "island", label: "对岸小灯塔区", x: 80, y: 7, w: 19, h: 25 },
];
export function salinOverviewRects() {
  const draft = new Map((readDrafts()["__salin_overview__"] || []).map((p) => [p.id, p]));
  return SALIN_OVERVIEW_DEFAULT.map((r) => {
    const d = draft.get(r.id);
    return d ? { id: r.id, label: r.label, x: d.x, y: d.y, w: d.w, h: d.h } : { ...r };
  });
}
import { SALIN_DISTRICTS, SALIN_NPCS, SALIN_EVENTS, SALIN_RESIDENT_EVENTS, SALIN_EVENT_CHAINS } from "./salin-districts-data.mjs";
import { dayKey } from "./clock.mjs";

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const LEGACY_IDS = new Set(["alchemy", "guild", "library", "school", "port", "fountain", "craft", "market", "eatery", "harbor", "island", "castle"]);
let draftCache = { at: 0, mtime: 0, cities: {} };
const PLACE_POSITIONS = {
  royal_gate_steps: [10, 68, 21, 21], tower_overlook: [55, 9, 23, 19],
  square_bench: [37, 53, 18, 17], market_arcade: [57, 60, 19, 22], baker_corner: [75, 53, 17, 23],
  net_shed: [10, 32, 21, 24], pier_end: [59, 62, 20, 22], tide_flats: [7, 64, 23, 24], lamp_window: [63, 28, 18, 24],
};

function readDrafts() {
  const file = path.join(ROOT, "state", "rect-drafts.json");
  try {
    // 2027-01-02 性能修复：先查内存 TTL 再 statSync，别每次先 stat 一遍磁盘
    if (Date.now() - draftCache.at < 1500 && draftCache.cities) return draftCache.cities;
    const mtime = fs.statSync(file).mtimeMs;
    if (Date.now() - draftCache.at < 1500 && draftCache.mtime === mtime) return draftCache.cities;
    const json = JSON.parse(fs.readFileSync(file, "utf8"));
    draftCache = { at: Date.now(), mtime, cities: json.cities || {} };
  } catch { /* keep the last valid draft */ }
  return draftCache.cities;
}

function positionOverride(id, zoneId) {
  const groups = readDrafts();
  const draft = new Map((groups[`__salin_${zoneId}__`] || []).map((p) => [p.id, p]));
  const pos = draft.get(id);
  return pos ? Object.fromEntries(["x", "y", "w", "h"].filter((k) => Number.isFinite(pos[k])).map((k) => [k, pos[k]])) : {};
}



export function salinPlacesOf(cityId, staticPlaces) {
  if (cityId !== "salin") return staticPlaces;
  return staticPlaces.map((p) => ({ ...p, ...positionOverride(p.id, SALIN_DISTRICTS.find((z) => z.places.some((x) => x.id === p.id))?.id || "", p) }));
}

export function salinDistrictsSnapshot(cityId, w, now = Date.now()) {
  if (cityId !== "salin") return null;
  const original = new Map((w.city?.places || []).map((p) => [p.id, p]));
  const groups = readDrafts();
  const zones = SALIN_DISTRICTS.map((z) => {
    const draftList = Array.isArray(groups[`__salin_${z.id}__`]) ? groups[`__salin_${z.id}__`] : [];
    const knownIds = new Set(z.places.map((p) => p.id));
    // 基础点 + 草稿里新增的热区（比如编辑器里手画的 spot4 街角），drafts 坐标优先生效
    const basePlaces = z.places.map((p) => {
      const pos = PLACE_POSITIONS[p.id] || [];
      const box = p.x !== undefined
        ? { x: p.x, y: p.y, w: p.w, h: p.h }
        : { x: pos[0] ?? original.get(p.id)?.x, y: pos[1] ?? original.get(p.id)?.y, w: pos[2] ?? original.get(p.id)?.w, h: pos[3] ?? original.get(p.id)?.h };
      return { ...original.get(p.id), ...p, ...box, ...positionOverride(p.id, z.id, p), enter: p.enter !== undefined ? p.enter : original.get(p.id)?.enter ?? null };
    });
    const extraPlaces = draftList.filter((d) => d && d.id && !knownIds.has(d.id)).map((d) => ({
      id: d.id, label: d.label || (d.id === "spot4" && z.id === "market" ? "市场货摊街角" : d.id), kind: "point", desc: d.id === "spot4" && z.id === "market" ? "集市外沿多出来的一角小摊，老板把新到的杂货一箱箱码在路边，路人爱蹲在这儿挑小玩意。" : "萨林街区一角。",
      x: Number(d.x) || 0, y: Number(d.y) || 0, w: Number(d.w) || 18, h: Number(d.h) || 18,
      enter: null, placeId: d.id,
    }));
    return {
    id: z.id, name: z.name, desc: z.desc,
    image: `/assets/city-salin-${z.id}-inside-small.webp`,
    places: [...basePlaces, ...extraPlaces],
    npcs: SALIN_NPCS.map((n) => ({ n, spot: npcTodaySpot(n, w, now) })).filter((x) => x.spot && x.spot.zoneId === z.id).map(({ n, spot }) => ({ id: n.id, name: n.name, alias: n.alias || "", role: n.role, zoneId: spot.zoneId, homeZoneId: n.zoneId, placeId: spot.placeId, focus: !!n.focus, desc: n.desc, portrait: npcPortrait(n.id) })),
    };
  });
  const chainList = SALIN_EVENT_CHAINS.map((c) => {
    const done = Math.min(c.steps.length, Number(w.salinEvents?.chains?.[c.id] || 0));
    const step = c.steps[done];
    const targetNpc = step ? SALIN_NPCS.find((n) => n.id === step.npcId) : null;
    const spot = targetNpc ? npcTodaySpot(targetNpc, w, now) : null;
    const zoneOfNpc = spot ? SALIN_DISTRICTS.find((z) => z.id === spot.zoneId) : null;
    const placeLabel = step ? (SALIN_DISTRICTS.flatMap((z) => z.places).find((p) => p.id === (spot?.placeId || targetNpc?.placeId || step.placeId))?.label || "") : "";
    return {
      id: c.id, name: c.name, desc: c.desc, total: c.steps.length, done,
      next: step ? { npcId: targetNpc?.id || step.npcId, npcName: targetNpc?.name || "居民", npcAlias: targetNpc?.alias || "", zoneId: zoneOfNpc?.id || "", zoneName: zoneOfNpc?.name || "", placeId: spot?.placeId || targetNpc?.placeId || step.placeId, placeLabel, whereText: `${zoneOfNpc?.name || "萨林"} · ${placeLabel}`, text: step.text } : null,
    };
  });
  return { zones, overview: salinOverviewRects().map((r) => ({ id: r.id, label: r.label, x: r.x, y: r.y, w: r.w, h: r.h })), events: salinAvailableEvents(w, now), claimed: { ...(w.salinEvents?.claimed || {}) }, chains: w.salinEvents?.chains || {}, chainList, tales: w.salinEvents?.tales || {}, npcTalks: w.salinEvents?.npcs || {} };
}

function hourOf(now) { return new Date(now + 28800000).getUTCHours(); }
function conditionOK(condition, w, now) {
  if (!condition) return true;
  if (condition.weather && w.weather?.kind !== condition.weather) return false;
  if (condition.hour) {
    const h = hourOf(now), [a, b] = condition.hour;
    if (!(a <= b ? h >= a && h <= b : h >= a || h <= b)) return false;
  }
  if (condition.title && w.titles?.worn !== condition.title) return false;
  return true;
}
// 2027-01-02 用户 m02900：NPC 每天随机出没。
// · 6 位重点居民（玛尔塔、埃德温、莉安、巴罗、罗莎、伊莲娜）常驻各自设施；
// · 其余 14 位街坊按「当天日期 + 居民 id」哈希：约 62% 当天出门（58% 在自家设施，42% 去别的街角串门），38% 歇业不在；
// · 值夜队长雷恩固定傍晚~深夜值班；若某位居民是未完成连锁故事的下一步目标，强制在岗不卡任务。
function npcOnDutyToday(npc, w, now) {
  const day = dayKey(now);
  if (npc.id === "npc_guard_captain") {
    const h = hourOf(now);
    return h >= 17 || h <= 23;
  }
  if (npc.focus || npc.id === "npc_guild_clerk" || npc.id === "npc_librarian") return true;
  for (const chain of SALIN_EVENT_CHAINS) {
    const cur = Number(w.salinEvents?.chains?.[chain.id] || 0);
    if (cur < chain.steps.length && chain.steps[cur]?.npcId === npc.id) return true;
  }
  return hash(`${day}:${npc.id}:on`) % 100 < 62;
}
export function npcAvailable(npc, w, now) { return npcOnDutyToday(npc, w, now); }
export function npcTodaySpot(npc, w, now = Date.now()) {
  if (!npcOnDutyToday(npc, w, now)) return null;
  if (npc.focus || npc.id === "npc_guild_clerk" || npc.id === "npc_librarian") return { zoneId: npc.zoneId, placeId: npc.placeId };
  const day = dayKey(now);
  if (hash(`${day}:${npc.id}:out`) % 100 < 58) return { zoneId: npc.zoneId, placeId: npc.placeId };
  const candidates = SALIN_DISTRICTS.flatMap((z) => z.places.map((p) => ({ zoneId: z.id, placeId: p.id })));
  return candidates[hash(`${day}:${npc.id}:spot`) % candidates.length];
}
export function npcPortrait(id) { return `/assets/npc-${String(id).replace(/^npc_/, "")}.webp`; }
export function salinNpcOf(id) { return SALIN_NPCS.find((n) => n.id === id) || null; }
export function salinNpcLine(npc, w, now) {
  const choices = (npc.dialogues || []).filter((d) => conditionOK(typeof d === "string" ? null : d.condition, w, now));
  const idx = choices.length ? Number(hash(`${dayKey(now)}:${npc.id}:${w.city?.visits?.[npc.placeId] || 0}`)) % choices.length : 0;
  const line = choices[idx];
  return typeof line === "string" ? line : line?.text || npc.desc;
}

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return Math.abs(h >>> 0); }
function eventState(w) {
  if (!w.salinEvents) w.salinEvents = { claimed: {}, npcTalks: {}, chains: {} };
  if (!w.salinEvents.claimed) w.salinEvents.claimed = {};
  if (!w.salinEvents.npcTalks) w.salinEvents.npcTalks = {};
  if (!w.salinEvents.chains) w.salinEvents.chains = {};
  if (!w.salinEvents.tales) w.salinEvents.tales = {};
  if (!w.salinEvents.npcs) w.salinEvents.npcs = {};
  return w.salinEvents;
}
export function salinAvailableEvents(w, now = Date.now()) {
  const day = dayKey(now), s = eventState(w);
  const placeNames = Object.fromEntries(SALIN_DISTRICTS.flatMap((z) => z.places.map((p) => [p.id, p.label])));
  return SALIN_EVENTS.filter((e) => e.zoneId === (w.salinLastZone || e.zoneId) || true).filter((e) => conditionOK(e.condition, w, now) && !s.claimed[`${day}:${e.id}`]).slice(0, 6).map((e) => ({ id: e.id, zoneId: e.zoneId, placeId: e.placeId, placeLabel: placeNames[e.placeId] || e.placeId, title: "街区见闻", text: "", kind: e.kind, done: false }));
}
export function salinEventOf(id) { return SALIN_EVENTS.find((e) => e.id === id) || SALIN_RESIDENT_EVENTS.find((e) => e.id === id) || null; }
export function claimSalinEvent(w, id, now = Date.now()) {
  let ev = salinEventOf(id);
  if (!ev && typeof id === "string" && id.startsWith("zone:")) {
    const zone = id.slice(5);
    const pool = SALIN_EVENTS.filter((e) => e.zoneId === zone && conditionOK(e.condition, w, now));
    ev = pool[Number(hash(`${dayKey(now)}:${zone}:${w.salinEvents?.lastEventAt || 0}`)) % Math.max(1, pool.length)] || null;
  }
  if (!ev) throw Error("这一带暂时没有新的小事，可以找居民聊聊或去别处看看");
  if (!conditionOK(ev.condition, w, now)) throw Error("这会儿还碰不上这件事，换个时间或天气再来看看");
  const s = eventState(w), key = `${dayKey(now)}:${ev.id}`;
  if (s.claimed[key]) throw Error("这件事今天已经遇到过了");
  s.claimed[key] = now;
  s.lastEventAt = now;
  s.tales[key] = { id: ev.id, text: ev.text, effect: ev.effect || {}, at: now };
  return ev;
}
export function talkToSalinNpc(w, id, now = Date.now()) {
  const npc = salinNpcOf(id);
  if (!npc || !npcAvailable(npc, w, now)) throw Error("这位居民现在不在这里");
  const s = eventState(w), key = `${dayKey(now)}:${id}`;
  s.npcTalks[key] = (s.npcTalks[key] || 0) + 1;
  const text = salinNpcLine(npc, w, now);
  s.npcs[key] = { npcId: npc.id, name: npc.name, alias: npc.alias || "", text, at: now };
  let chainStep = null, chainDone = false;
  for (const chain of SALIN_EVENT_CHAINS) {
    const cur = Number(s.chains[chain.id] || 0);
    const step = chain.steps[cur];
    if (step && step.npcId === npc.id && conditionOK(step.condition, w, now)) {
      s.chains[chain.id] = cur + 1;
      chainStep = step.text;
      if (cur + 1 >= chain.steps.length) { chainDone = true; s.chains[chain.id + ":done"] = now; }
      break;
    }
  }
  // 若正在做某条连锁且当前 NPC 是该链当前步骤的目标（比如刚在别处误聊过，仍希望推进），保持 step 逻辑不变。
  // 另：chainList 的 next 提示若当前步骤目标 NPC 在别的设施，提示里带上设施名方便玩家找过去。
  return { npc: { ...npc, portrait: npcPortrait(npc.id) }, text: chainStep ? `${chainStep}` : text, chainDone, talkCount: s.npcTalks[key], residentEvent: s.npcTalks[key] === 3 || chainDone ? SALIN_RESIDENT_EVENTS.find((e) => e.npcId === id) || null : null, event: s.npcTalks[key] === 3 || chainDone ? SALIN_RESIDENT_EVENTS.find((e) => e.npcId === id) || null : null };
}
export function salinEditorZones(staticPlaces) {
  const base = new Map(staticPlaces.map((p) => [p.id, p]));
  const groups = readDrafts();
  return SALIN_DISTRICTS.map((z) => {
    const draftList = groups[`__salin_${z.id}__`] || [];
    const items = z.places.map((p) => {
      const old = base.get(p.id) || {};
      const pos = PLACE_POSITIONS[p.id] || [old.x || 20, old.y || 20, old.w || 17, old.h || 20];
      return { id: p.id, label: p.label, x: p.x ?? pos[0], y: p.y ?? pos[1], w: p.w ?? pos[2], h: p.h ?? pos[3], ...positionOverride(p.id, z.id, p) };
    });
    for (const d of draftList) {
      if (d?.id && !items.some((x) => x.id === d.id)) items.push({ id: d.id, label: d.label || d.id, x: Number(d.x) || 0, y: Number(d.y) || 0, w: Number(d.w) || 16, h: Number(d.h) || 16 });
    }
    return { id: `__salin_${z.id}__`, name: z.name, kingdom: "萨林 · 各街区", places: items };
  });
}
