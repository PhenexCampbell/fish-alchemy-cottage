/* 编辑器基线 —— 「此刻源码里这些点长什么样」。
 *
 * 为什么需要它（2026-11-17，用户 m00340「顺便地图编辑器也改成这样」）：
 *   编辑器只存草稿，草稿是**某一个时刻**的快照。等我要把它写回源码时，
 *   源码可能已经往前走过了（11-14 存的草稿 vs 11-16 改过的 places.mjs，
 *   实测 22 处字段对不上）。只比「草稿 vs 现在源码」，根本分不清
 *   哪一处是用户改的、哪一处是源码后来改的 —— 直接写回就会把源码的改动盖回去。
 *
 * 所以编辑器的保存必须带上基线：保存那一刻用这里的函数现算一份，一起存进
 * state/map-drafts.json 的 baseline 字段。校验器拿三方比：
 *   草稿 ≠ 基线        → 用户改的（认）
 *   基线 ≠ 现在源码    → 保存之后源码又动过（不认，报冲突）
 *   两边都变了         → 冲突（报出来，让人定）
 *
 * 形状和草稿里的 spot 完全一致，这样 apply-map.mjs 能逐字段直接对齐。
 * 唯一的真相仍然是 places.mjs / region.mjs / combat.mjs —— 这里只做读取和拼装，
 * 不许在这里写死任何默认值以外的东西（用户 m06030 的教训：编辑器自带副本 = 迟早对不上）。
 */
import { PLACES } from "./places.mjs";
import { AREA_MAPS, REGION_PLACES } from "./region.mjs";
import { DANGER, SAFE } from "./combat.mjs";

/* 一个采集点在编辑器里能看到的全部字段。
 * 顺序无所谓（下游都按 key 取），但字段名必须和 map-editor.js 的 spot 对齐。
 *
 * label 的口径（2026-11-17 补）：同一个点在两处各有一个名字 ——
 *   region.mjs 的 REGION_PLACES[].label     → 区域图上的点位标签（编辑器显示的就是这个）
 *   places.mjs 的 PLACES[].label            → 工房委托、来源面板、事件日志、w.location 用它
 * 实测 72 个点里 71 个两处一模一样，只有 greenhollow 一个是「翠谷 / 翠谷麦田」。
 * 也就是说它们本来就是同一份数据的两个拷贝，不是故意区分长短名。
 *
 * ⇒ `label` 必须用 region 那份：编辑器显示的是它，拿 places 那份做基线会得出
 *   「草稿≠基线」的假差异。真正的回写目标（places）单独放 placeLabel，
 *   校验器写 label 时把两处一起写，免得「地图上改了、工房还是老名字」。 */
export function spotSnapshot(place, regionPlace, areaSpot) {
  const p = place || {};
  const rp = regionPlace || {};
  return {
    id: areaSpot.id,
    x: areaSpot.x,
    y: areaSpot.y,
    label: rp.label || p.label || areaSpot.id,
    placeLabel: p.label || rp.label || areaSpot.id,
    tier: p.tier || rp.tier || 1,
    /* 等级（用户 m03259：1-6 阶改成填 Lv.1-100，其余四项按等级算）。
     * 老点没有这个字段 → 给 null，编辑器那边按阶位中点推一个显示值，不改就不回写。 */
    level: p.level != null ? p.level : null,
    env: p.env || [],
    own: p.own || [],
    // 2026-12-31 自定义属性池：勾选条件本身写进 places.mjs（方案 ①，未保存的老点全为空不影响原怪池）
    wantElements: p.wantElements || [],
    wantKinds: p.wantKinds || [],
    wantExts: p.wantExts || [],
    wantFamilies: p.wantFamilies || [],
    customPool: !!p.customPool,
    danger: DANGER[areaSpot.id] != null ? DANGER[areaSpot.id] : (rp.tier >= 3 ? 60 : 20),
    safe: !!SAFE[areaSpot.id],
    battles: p.battles != null ? p.battles : null,
    boss: !!p.boss,
    minutes: [p.min || 20, p.max || 35],
    kind: p.kind || "field",
    terrain: p.terrain || "forest",
    actionLabel: p.actionLabel || "采集",
    desc: p.desc || rp.desc || "",
  };
}

/* 返回 { 城市id: [spot, ...] }，和 state/map-drafts.json 的 cities 同构。 */
export function mapBaseline(placesOverride) {
  const placeOf = new Map((placesOverride || PLACES).map((p) => [p.id, p]));
  const rpOf = new Map(REGION_PLACES.map((p) => [p.id, p]));
  const out = {};
  for (const [cid, area] of Object.entries(AREA_MAPS)) {
    out[cid] = (area.spots || []).map((s) =>
      spotSnapshot(placeOf.get(s.id), rpOf.get(s.id), s),
    );
  }
  return out;
}

/* 没画进任何城区图的采集点（现在只有沉塔遗迹 sunkentower）—— 编辑器不给它编坐标 */
export function unmappedPlaces() {
  const mapped = new Set();
  for (const area of Object.values(AREA_MAPS)) {
    for (const s of area.spots || []) mapped.add(s.id);
  }
  return PLACES.filter((p) => !mapped.has(p.id)).map((p) => p.id);
}
