import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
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
  const zones = SALIN_DISTRICTS.map((z) => ({
    id: z.id, name: z.name, desc: z.desc,
    image: `/assets/city-salin-${z.id}-inside-small.webp`,
    places: z.places.map((p) => {
      const pos = PLACE_POSITIONS[p.id] || [];
      const box = p.x !== undefined
        ? { x: p.x, y: p.y, w: p.w, h: p.h }
        : { x: pos[0] ?? original.get(p.id)?.x, y: pos[1] ?? original.get(p.id)?.y, w: pos[2] ?? original.get(p.id)?.w, h: pos[3] ?? original.get(p.id)?.h };
      return { ...original.get(p.id), ...p, ...box, ...positionOverride(p.id, z.id, p), enter: p.enter !== undefined ? p.enter : original.get(p.id)?.enter ?? null };
    }),
    npcs: SALIN_NPCS.filter((n) => n.zoneId === z.id && npcAvailable(n, w, now)).map((n) => ({ id: n.id, name: n.name, role: n.role, placeId: n.placeId, focus: !!n.focus, desc: n.desc })),
  }));
  return { zones, events: salinAvailableEvents(w, now), claimed: { ...(w.salinEvents?.claimed || {}) }, chains: w.salinEvents?.chains || {}, chainList: SALIN_EVENT_CHAINS.map((c) => ({ id: c.id, name: c.name, desc: c.desc, total: c.steps.length, done: Math.min(c.steps.length, Number(w.salinEvents?.chains?.[c.id] || 0)), next: c.steps[Number(w.salinEvents?.chains?.[c.id] || 0)] ? { npcName: SALIN_NPCS.find((n) => n.id === c.steps[Number(w.salinEvents?.chains?.[c.id] || 0)].npcId)?.name || "居民", text: c.steps[Number(w.salinEvents?.chains?.[c.id] || 0)].text } : null })), tales: w.salinEvents?.tales || {}, npcTalks: w.salinEvents?.npcs || {} };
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
export function npcAvailable(npc, w, now) { return conditionOK(npc.condition, w, now); }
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
  s.npcs[key] = { name: npc.name, text, at: now };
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
  return { npc, text: chainStep ? `${chainStep}` : text, chainDone, event: s.npcTalks[key] === 3 || chainDone ? SALIN_RESIDENT_EVENTS.find((e) => e.npcId === id) || null : null };
}
export function salinEditorZones(staticPlaces) {
  const base = new Map(staticPlaces.map((p) => [p.id, p]));
  return SALIN_DISTRICTS.map((z) => ({ id: `__salin_${z.id}__`, name: `萨林 · ${z.name}`, kingdom: "萨林分区", places: z.places.map((p) => {
    const old = base.get(p.id) || {};
    const pos = PLACE_POSITIONS[p.id] || [old.x || 20, old.y || 20, old.w || 17, old.h || 20];
    return { id: p.id, label: p.label, x: p.x ?? pos[0], y: p.y ?? pos[1], w: p.w ?? pos[2], h: p.h ?? pos[3] };
  }) }));
}
