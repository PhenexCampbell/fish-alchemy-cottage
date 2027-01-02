// 对照「各编辑器草稿文件」与「游戏运行时实际读取的数据源」，输出差异清单（只读，不修改任何文件）。
// 用法：node scripts/check-map-sync.mjs
import fs from "node:fs";
import path from "node:path";
import { CITY_IDS, cityPlacesOf } from "../src/core/city.mjs";
import { NATIONS, AREA_MAPS } from "../src/core/region.mjs";

const ROOT = path.resolve(new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const readJson = (rel) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8")); } catch { return null; } };
const near = (a, b) => Math.abs(Number(a) - Number(b)) <= 0.05;
const salinDistricts = (await import("../src/core/salin-districts.mjs"));

const rect = readJson("state/rect-drafts.json") || { cities: {} };
const mapd = readJson("state/map-drafts.json") || { cities: {} };
const regd = readJson("state/region-drafts.json") || { places: [], cities: {} };

const report = { generatedAt: new Date().toISOString(), cityRect: [], areaSpots: [], nationCities: [], salinOverview: {}, salinDistricts: [] };

// 1. 城内对点器 rect-editor → state/rect-drafts.json
for (const cid of CITY_IDS) {
  const live = cityPlacesOf(cid), dr = rect.cities?.[cid];
  if (!dr) { report.cityRect.push({ city: cid, status: "no-draft" }); continue; }
  const lm = new Map(live.map((p) => [p.id, p])), dm = new Map(dr.map((p) => [p.id, p]));
  const moved = [], missingInDraft = [], extraInDraft = [];
  for (const [id, p] of lm) {
    const d = dm.get(id);
    if (!d) { missingInDraft.push(id); continue; }
    if (!(near(p.x, d.x) && near(p.y, d.y) && near(p.w, d.w) && near(p.h, d.h))) moved.push({ id, live: [p.x, p.y, p.w, p.h], draft: [d.x, d.y, d.w, d.h] });
  }
  for (const [id] of dm) if (!lm.has(id)) extraInDraft.push(id);
  report.cityRect.push({ city: cid, status: moved.length || missingInDraft.length || extraInDraft.length ? "diff" : "same", moved, missingInDraft, extraInDraft });
}

// 2. 采集点编辑器 map-editor → state/map-drafts.json（对比 AREA_MAPS 城外采集点坐标）
for (const [cid, am] of Object.entries(AREA_MAPS)) {
  const dm = new Map((mapd.cities?.[cid] || []).map((p) => [p.id || p.placeId, p]));
  const moved = [], missingInDraft = [];
  for (const s of am.spots || []) {
    const d = dm.get(s.id);
    if (!d) { missingInDraft.push(s.id); continue; }
    if (!(near(s.x, d.x) && near(s.y, d.y))) moved.push({ id: s.id, live: [s.x, s.y], draft: [d.x, d.y] });
  }
  report.areaSpots.push({ city: cid, status: moved.length || missingInDraft.length ? "diff" : "same", movedCount: moved.length, missingInDraft });
}

// 3. 区域编辑器 region-editor → state/region-drafts.json（草稿 places 里的 x/y 写自 nc.nx/ny，对静态 tristain 8 城比对）
const dp = new Map((regd.places || []).map((p) => [p.id, p]));
for (const n of NATIONS) {
  if (n.map !== "/assets/nation-tristain.webp") continue;
  for (const c of n.cities || []) {
    const d = dp.get(c.id);
    const nx = c.nx ?? c.x, ny = c.ny ?? c.y;
    report.nationCities.push({ nation: n.id, id: c.id, liveNxNy: [nx, ny], draftXY: d ? [d.x, d.y] : null, status: d && near(nx, d.x) && near(ny, d.y) ? "same" : "diff" });
  }
}

// 4. 萨林总览与五个分区
report.salinOverview = { draftCount: rect.cities?.__salin_overview__?.length || 0, liveRects: salinDistricts.salinOverviewRects() };
for (const z of salinDistricts.salinEditorZones(cityPlacesOf("salin"))) {
  const dr = rect.cities?.[z.id] || [];
  const dm = new Map(dr.map((p) => [p.id, p]));
  const moved = z.places.filter((p) => { const d = dm.get(p.id); return d && !(near(p.x, d.x) && near(p.y, d.y)); }).map((p) => p.id);
  report.salinDistricts.push({ id: z.id, name: z.name, liveCount: z.places.length, draftCount: dr.length, movedFromSource: moved });
}

console.log(JSON.stringify(report, null, 2));
