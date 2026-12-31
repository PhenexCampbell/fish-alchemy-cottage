// 采集点「属性筛选 + 缺口分析」统一求值器（2026-12-31）
// 服务端接口 /api/map-preview、回归测试、以及人工补素材/怪缺口清单全部调用本模块，
// 编辑器前端不再自己抄一份 poolFor —— 保证「编辑器看到的 == 游戏真刷的」。

import * as A from "./alchemy.mjs";
import * as C from "./combat.mjs";
import { PLACES } from "./places.mjs";
import { TAXONOMY, TERRAIN_DEFAULTS, MATERIAL_ELEMENTS, MATERIAL_KINDS, MATERIAL_EXTS, MONSTER_FAMILIES, isAnimalKind } from "./spot-elements.mjs";

/** 把编辑器草稿 spot 转成游戏内 place 形态（带 want* 与 customPool）。 */
export function toRuntimePlace(draft) {
  return {
    id: draft.id || "_preview",
    label: draft.label || draft.id || "预览点",
    tier: Math.max(1, Math.min(6, Number(draft.tier) || 1)),
    terrain: draft.terrain || "forest",
    env: Array.isArray(draft.env) ? draft.env : [],
    own: Array.isArray(draft.own) ? draft.own : [],
    wantElements: Array.isArray(draft.wantElements) ? draft.wantElements : [],
    wantKinds: Array.isArray(draft.wantKinds) ? draft.wantKinds : [],
    wantExts: Array.isArray(draft.wantExts) ? draft.wantExts : [],
    wantFamilies: Array.isArray(draft.wantFamilies) ? draft.wantFamilies : [],
    customPool: draft.customPool !== undefined ? !!draft.customPool : undefined,
  };
}

/**
 * 评估一个点（草稿或运行时 PLACES 均可）：
 * 返回 { mode: "default"|"custom", foes, gather, animalDrops, gaps, wantElements, ... }
 *   - gather: [{ id, label, tier, weight, kind, elements }]（非动物采集料，游戏 lootTableOf 的真实来源）
 *   - animalDrops: [{ id, label, tier, kind, from: [怪名...] }]（本点怪会掉、且符合勾选的动物素材）
 *   - gaps: [{ dim, value, level, reason, suggestion }]（缺口清单：哪些勾选项无对应素材或怪）
 */
export function evaluateSpot(draftOrPlace, opts = {}) {
  const place = draftOrPlace && draftOrPlace.own !== undefined && draftOrPlace.wantElements !== undefined
    ? draftOrPlace
    : toRuntimePlace(draftOrPlace || {});
  const custom = A.hasCustomPool(place);
  const tier = Math.max(1, Math.min(6, Number(place.tier) || 1));
  const tierCap = tier <= 2 ? 2 : tier + 1;
  const tierMin = tier === 1 ? 1 : Math.max(1, tier - 1);

  const wantE = place.wantElements || [];
  const wantK = place.wantKinds || [];
  const wantX = place.wantExts || [];
  const wantF = place.wantFamilies || [];

  // 1) 怪物（直接走 combat.enemiesAt，和 game 100% 一致）
  const foeRaw = C.enemiesAt(place.id, place);
  const foes = foeRaw.map((f) => ({
    ...f,
    elements: C.enemyElementsOf(f.id),
    drops: (C.enemyDrops(f.id) || []).filter((id) => A.material(id) && !A.isLimitedMaterial(id)).map((id) => A.material(id)[1]),
  }));

  // 2) 采集料（非动物料，走真实 placePool/lootTableOf）
  const pool = A.placePool(place);
  const gatherAll = [];
  const ownRows = (pool[tier] || []).map((x) => {
    const m = A.material(x.id);
    const tax = TAXONOMY[x.id] || { elements: [], kind: "", exts: [] };
    return { id: x.id, label: m[1], tier: m[2], weight: x.w, kind: tax.kind, elements: tax.elements || [] };
  });
  const ownIds = new Set(ownRows.map((x) => x.id));
  const lows = {};
  for (const t of TIER_RANGE_LOW(tier)) {
    const rows = (pool[t] || []).map((x) => {
      const m = A.material(x.id);
      const tax = TAXONOMY[x.id] || { elements: [], kind: "", exts: [] };
      return { id: x.id, label: m[1], tier: m[2], weight: x.w, kind: tax.kind, elements: tax.elements || [] };
    });
    if (rows.length) lows[t] = rows;
    gatherAll.push(...rows);
  }
  gatherAll.push(...ownRows);

  // 3) 本点怪掉的动物素材（动物料不入采集池）
  const animalMap = new Map();
  for (const f of foeRaw) {
    for (const did of C.enemyDrops(f.id) || []) {
      if (!A.material(did) || A.isLimitedMaterial(did)) continue;
      const m = A.material(did);
      if (!A.isAnimalMaterial(did, m)) continue;
      const tax = TAXONOMY[did] || { elements: [], kind: "", exts: [] };
      const ok = !custom ||
        (!wantE.length && !wantK.length && !wantX.length) ||
        (wantE.length && (tax.elements || []).some((e) => wantE.includes(e))) ||
        (wantK.length && wantK.includes(tax.kind)) ||
        (wantX.length && (tax.exts || []).some((x) => wantX.includes(x)));
      if (!ok) continue;
      if (!animalMap.has(did)) animalMap.set(did, { id: did, label: m[1], tier: m[2], kind: tax.kind, elements: tax.elements || [], from: [] });
      const entry = animalMap.get(did);
      if (!entry.from.includes(f.label)) entry.from.push(f.label);
    }
  }
  const animalDrops = [...animalMap.values()].sort((a, b) => a.tier - b.tier);

  // 4) 缺口分析（只针对启用了自定义属性池的点）
  const gaps = [];
  if (custom) {
    const nonLim = A.MATERIALS.filter((m) => !A.LIMITED_MATERIALS.includes(m[0]));

    // 元素缺口：在点可接受的阶位范围 [max(1,tier-1), tierCap] 内，有没有带这个元素的「非限量素材」与「怪」
    const [minT, maxT] = tier === 1 ? [1, 2] : [Math.max(1, tier - 1), tierCap];
    for (const el of wantE) {
      const matsInRange = nonLim.filter((m) => m[2] >= minT && m[2] <= maxT && (TAXONOMY[m[0]]?.elements || []).includes(el));
      const matsAll = nonLim.filter((m) => (TAXONOMY[m[0]]?.elements || []).includes(el));
      const foesInRange = C.ENEMIES.filter((e) => {
        const et = C.ENEMY_TIER[e[0]] || 1;
        return et >= minT && et <= maxT && C.enemyElementsOf(e[0]).includes(el);
      });
      if (!matsInRange.length && !foesInRange.length) {
        gaps.push({
          dim: "elements", value: el, level: "error",
          reason: `元素「${el}」在 ${minT}~${maxT} 阶既没有非限量素材（全游戏共 ${matsAll.length} 种非限量），也没有对应怪物`,
          suggestion: `建议新增 T${minT}「${el}」系素材与对应元素怪`,
        });
      } else if (!matsInRange.length) {
        gaps.push({
          dim: "elements", value: el, level: "warn",
          reason: `元素「${el}」有 ${foesInRange.length} 只对应怪，但 ${minT}~${maxT} 阶没有非限量元素素材（采集不掉纯 ${el} 料，只能靠打怪掉非元素部位）`,
          suggestion: `如需纯采集也出 ${el} 料，可补 1~2 种 T${minT} ${el} 系植物/矿物`,
        });
      } else if (!foesInRange.length) {
        gaps.push({
          dim: "elements", value: el, level: "warn",
          reason: `元素「${el}」在 ${minT}~${maxT} 阶有 ${matsInRange.length} 种素材（${matsInRange.slice(0,3).map(m=>m[1]).join("、")}），但窗口内没有该元素怪`,
          suggestion: `如需刷 ${el} 怪，补一只 T${minT}~T${maxT} 带元素标签的 ${el} 系怪物`,
        });
      }
    }

    // 类型与扩展缺口（非动物类看采集池，动物类看怪掉池）
    for (const kind of wantK) {
      if (isAnimalKind(kind)) {
        const inSpotAnimal = animalDrops.filter((d) => d.kind === kind);
        if (!inSpotAnimal.length) {
          const anyMats = nonLim.filter((m) => TAXONOMY[m[0]]?.kind === kind);
          const anyBeastsDrop = C.ENEMIES.some((e) => (C.enemyDrops(e[0]) || []).some((id) => TAXONOMY[id]?.kind === kind));
          gaps.push({
            dim: "kinds", value: kind, level: "error",
            reason: `动物素材类型「${kind}」在本点怪物的掉落里一件也没有${anyMats.length === 0 ? `（且全游戏非限量「${kind}」素材共 ${anyMats.length} 种）` : ""}`,
            suggestion: anyBeastsDrop
              ? `本点怪不掉「${kind}」——请在本点勾上会掉「${kind}」的怪物类型/元素，或告诉我给本点怪补 ${kind} 掉落`
              : `游戏内缺少可掉的非限量「${kind}」素材——需新加素材并挂到对应动物怪身上`,
          });
        }
      } else {
        const inPool = gatherAll.filter((g) => g.kind === kind);
        const matsInRange = nonLim.filter((m) => m[2] >= minT && m[2] <= maxT && TAXONOMY[m[0]]?.kind === kind);
        if (!inPool.length) {
          gaps.push({
            dim: "kinds", value: kind, level: matsInRange.length ? "warn" : "error",
            reason: matsInRange.length
              ? `素材类型「${kind}」虽在该阶有 ${matsInRange.length} 种料（${matsInRange.slice(0,3).map(m=>m[1]).join("、")}），但未同时命中已勾选的其它限制且未进本点池`
              : `素材类型「${kind}」在 ${minT}~${maxT} 阶的非限量采集料为 0 种（全游戏共 ${nonLim.filter(m=>TAXONOMY[m[0]]?.kind===kind).length} 种非限量）`,
            suggestion: matsInRange.length ? `想单独要「${kind}」，可只勾「${kind}」（不带元素），走 OR 并集` : `建议新增 T${minT}~T${maxT} 的「${kind}」素材`,
          });
        }
      }
    }

    for (const ext of wantX) {
      const inPool = gatherAll.filter((g) => (TAXONOMY[g.id]?.exts || []).includes(ext));
      const inAnim = animalDrops.filter((d) => (TAXONOMY[d.id]?.exts || []).includes(ext));
      if (!inPool.length && !inAnim.length) {
        const matsInRange = nonLim.filter((m) => m[2] >= minT && m[2] <= maxT && (TAXONOMY[m[0]]?.exts || []).includes(ext));
        gaps.push({
          dim: "exts", value: ext, level: matsInRange.length ? "warn" : "error",
          reason: `扩展属性「${ext}」在当前勾选下没有匹配素材`,
          suggestion: `可放宽其它勾选（OR 并集），或补带「${ext}」扩展属性的低阶素材`,
        });
      }
    }

    for (const fam of wantF) {
      const foesInWindow = C.ENEMIES.filter((e) => {
        const et = C.ENEMY_TIER[e[0]] || 1;
        return et >= minT && et <= maxT && (C.ENEMY_TYPE[e[0]] || "野兽") === fam;
      });
      if (!foesInWindow.length) {
        gaps.push({
          dim: "families", value: fam, level: "error",
          reason: `怪物类型「${fam}」在 ${minT}~${maxT} 阶没有任何怪物（例如勾了「龙」族但阶位只有 1~2 阶没有低阶巨龙）`,
          suggestion: `请取消「${fam}」或调整点位等级（阶位），或者新增一只低阶「${fam}」怪`,
        });
      }
    }
  }

  return {
    mode: custom ? "custom" : "default",
    custom,
    foes,
    own: ownRows,
    lows,
    animalDrops,
    gaps,
    selection: { wantElements: wantE, wantKinds: wantK, wantExts: wantX, wantFamilies: wantF },
    emptyWarning: custom && !foes.length ? "当前勾选在本阶位窗口内没有可刷的怪——保存后此处出门将不遇敌（放空）。" : "",
  };
}

function TIER_RANGE_LOW(t) {
  const out = [];
  for (let x = t - 1; x >= 1; x--) out.push(x);
  return out;
}

export { TERRAIN_DEFAULTS, MATERIAL_ELEMENTS, MATERIAL_KINDS, MATERIAL_EXTS, MONSTER_FAMILIES };
