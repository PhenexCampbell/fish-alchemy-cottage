// 素材来源索引：「这个东西去哪儿弄」。
// 只看 PLACES 的 loot 表与 alchemy.mjs 的限量名单，不另抄一份数据 ——
// 以后加地点/加素材，这里自动跟着变（用户 m11917：没素材要提示获取方式）。
import { PLACES } from "./places.mjs";
import { AREA_MAPS, regionPlace, isLiveSpot } from "./region.mjs";
import { MATERIALS, LIMITED_MATERIALS, material, lootTableOf } from "./alchemy.mjs";
// 用户 m00668「记得素材说明加上获取方式」：光有「去哪儿采」不够 ——
// 打怪掉的、后院种的、鱼池养的都得写出来，不然一堆料只写「小卖部有」。
// 依赖方向是单向的（combat/garden/fishpond 都不 import 本文件），不会成环。
import { ENEMY_DROPS, ENEMY_BY_ID } from "./combat.mjs";
import { SEEDS } from "./garden.mjs";
import { FRIES } from "./fishpond.mjs";
// 2026-12-09 用户 m110459 第 4 条「还有什么说明漏加了」：
// 素材详情卡有 11 种料一行「获取方式」都写不出来 —— 采集/打怪/后院/鱼池/商店
// 五条渠道全没覆盖到。其中黑曜石、秘银其实有正经出处，就在城里的随机事件表里
// （city.mjs 的 EVENT_LOOT_BY_CITY，表头写着「只从城里这些事件里漏出来」）。
// 依赖方向单向：city.mjs 只 import alchemy/levels，不 import 本文件，不成环。
import { eventSourcesFor } from "./city.mjs";
// 2026-12-29 用户 m10742 第 3 条：「兑换获取也行，这也是一种兑换方式，以后再开采集掉落」：
// 云港空港船坞的料包是 巨牙/天蚕丝 这类浮空采不到的料的现成来源 —— 写进素材获取方式里。
import { DOCK_SHOP } from "./dock-shop.mjs";

// 素材 id → 能采到它的地点名数组
const byMat = new Map();
// 标签 → 能采到「带这个标签的素材」的地点名数组
const byTag = new Map();

for (const place of PLACES) {
  // 2026-12-09 用户 m110459「已经删除的采集点没删干净」：
  // PLACES 里还留着 18 个底图上已撤掉的点（沉塔遗迹、熔火洞穴…），
  // 以前这里整表扫，于是图鉴的「去哪儿采」把死地名一念念一串 ——
  // 实测 142 种素材里 117 种的产地混着死点，有的整条清单全是死点。
  // 只收还在地图上（AREA_MAPS）的点，判据与 world.depart() 同一套。
  if (!isLiveSpot(place.id)) continue;
  const label = place.label;
  const seenTag = new Set();
  // 2026-11-11 掉改成「阶位 × 环境」自动池（用户 m04227 / 18A）之后，
  // 地点不再手写 loot 表 —— 这里跟着改成从 lootTableOf() 取，别再读 place.loot。
  for (const [id] of lootTableOf(place)) {
    if (!byMat.has(id)) byMat.set(id, []);
    const arr = byMat.get(id);
    if (!arr.includes(label)) arr.push(label);
    const m = material(id);
    for (const tag of m ? m[4] : []) {
      if (seenTag.has(tag)) continue;
      seenTag.add(tag);
      if (!byTag.has(tag)) byTag.set(tag, []);
      const t = byTag.get(tag);
      if (!t.includes(label)) t.push(label);
    }
  }
}

// 限量素材：采不到，只有三条路。
const LIMITED_HOW = "小卖部偶尔上架、委托奖励、城里随机事件";

// 2026-11-19（用户 m03628 截图里鱼鱼的抱怨）：「有，每个缺料都带一行『去哪弄』」
// —— 问题是这一行常常是 26~61 个地名，铺满整段，读不出「最近去哪儿」。
// 原来 byMat / byTag 是按 PLACES 的书写顺序铺的，跟远近、跟阶位毫无关系，
// 于是「去哪儿弄：低语森林、回声泉眼、哥布林洞穴、地下城、对岸小岛、星落滩…」
// 排在前面的反而是走不到的高阶点。
//
// 现在给每份清单排个实用序：
//   ① 当前据点那一带的采集点最前（AREA_MAPS[city].spots，她出门就能走到）
//   ② 再按 place.local
//   ③ 再按阶位由低到高
//   ④ 最后按名字
// 这样「第一个」就是当下真能去的地方。
const placeByLabel = new Map(PLACES.map((p) => [p.label, p]));

// 2027-01-02 性能修复：原来 rankPlaces 每次比较都调 String.localeCompare(b, "zh")，
// 一次快照里配方槽位要排几千次（每次 30~60 个中文地名），单次 publicWorld 因此多花 300ms+，
// 把整个 Node 事件循环堵死（所有图片请求排队 2~4 秒）。
// 这里把所有地名的拼音序一次性排好存成整数序号，比较时只做整数减法（快几百倍）。
const zhCollator = new Intl.Collator("zh");
const zhOrder = new Map(
  [...placeByLabel.keys()]
    .concat("小卖部偶尔上架、委托奖励、城里随机事件")
    .sort((a, b) => zhCollator.compare(a, b))
    .map((name, i) => [name, i]),
);
const zhIdx = (s) => zhOrder.get(s) ?? 9999;

const localLabelsCache = new Map();
/** 某座城这一带能去的采集点标签集合（用来给清单加权）。 */
function localLabelsOf(cityId) {
  if (localLabelsCache.has(cityId)) return localLabelsCache.get(cityId);
  const area = cityId ? AREA_MAPS[cityId] : null;
  const out = new Set();
  if (area) {
    const byId = new Map(PLACES.map((p) => [p.id, p]));
    for (const s of area.spots || []) {
      const place = byId.get(s.id);
      if (place) out.add(place.label);
    }
  }
  localLabelsCache.set(cityId, out);
  return out;
}

// rankPlaces 缓存：用 WeakMap 按静态数组引用 + 城市 id 缓存（不拼接字符串、不重复 slice）。
const rankCache = new WeakMap();
function computeRank(list, cityId) {
  const near = localLabelsOf(cityId);
  return [...list].sort((a, b) => {
    const pa = placeByLabel.get(a);
    const pb = placeByLabel.get(b);
    const na = near.has(a) ? 0 : 1;
    const nb = near.has(b) ? 0 : 1;
    if (na !== nb) return na - nb;
    const la = pa && pa.local ? 0 : 1;
    const lb = pb && pb.local ? 0 : 1;
    if (la !== lb) return la - lb;
    const ta = pa && pa.tier ? pa.tier : 9;
    const tb = pb && pb.tier ? pb.tier : 9;
    if (ta !== tb) return ta - tb;
    return zhIdx(a) - zhIdx(b);
  });
}
function rankPlaces(list, cityId) {
  let byCity = rankCache.get(list);
  if (!byCity) { byCity = new Map(); rankCache.set(list, byCity); }
  const cid = cityId || "";
  if (byCity.has(cid)) return byCity.get(cid);
  const sorted = computeRank(list, cid);
  byCity.set(cid, sorted);
  return sorted;
}

export const MATERIAL_SOURCES = Object.fromEntries(
  [...byMat].map(([k, v]) => [k, rankPlaces(v)]),
);
export const TAG_SOURCES = Object.fromEntries(
  [...byTag].map(([k, v]) => [k, rankPlaces(v)]),
);

/**
 * 素材 id → 能采到它的地点名（已排序）。
 * city 传当前据点时，那一带的点会排到最前。
 */
export function sourcesOf(materialId, city = "") {
  if (LIMITED_MATERIALS.includes(materialId)) return [LIMITED_HOW];
  const list = MATERIAL_SOURCES[materialId] || [];
  return city ? rankPlaces(list, city) : list;
}

// 「缺某种标签」时该去哪儿找 —— 炼金锅投料用。
export function placesForTag(tag, city = "") {
  if (tag === "布") return [LIMITED_HOW];
  const list = TAG_SOURCES[tag] || [];
  return city ? rankPlaces(list, city) : list;
}

// 给界面用的一行说明：只要最近的三处，剩下的折算成「等 N 处」。
// 全量清单仍然留在 sourcesOf / placesForTag 里（图鉴、自检还要用），
// 这里只是决定「先说哪几个」。
export function sourcePlan(list, limit = 3) {
  const arr = Array.isArray(list) ? list : [];
  if (!arr.length) return { top: [], more: 0 };
  const n = Math.max(1, Math.min(6, Number(limit) || 3));
  return { top: arr.slice(0, n), more: Math.max(0, arr.length - n) };
}

// ── 「这一带能不能弄到」────────────────────────────────────────────
// 2026-11-19 补：光给地名还不够 —— 鱼鱼说「谷写的是附近森林、后山、翠谷麦田」
// 而她那会儿在苔石镇，这几个点全在萨林/翠谷村那一带，出门就被 depart() 拦回
// 「这一带不归这里管，得先到 X 落脚」。所以还得分「本城这一带的」和「要换据点的」。
//
// 判据与 world.depart() 完全一致：regionPlace(placeId).city === 当前据点。
// 不知道城（老调用）时全部当「本城」处理，保持旧行为。
const cityOfLabel = new Map();
for (const p of PLACES) {
  const c = regionPlace(p.id)?.city || "";
  cityOfLabel.set(p.label, c);
}

const reachCache = new Map();
/** 某个标签在一座城里能不能采到 → { near:[地名], far:[地名] }。 */
export function tagReach(tag, city = "") {
  const key = "t:" + tag + ":" + city;
  if (reachCache.has(key)) return reachCache.get(key);
  const all = placesForTag(tag, city);
  if (!city) { const r = { near: all, far: [] }; reachCache.set(key, r); return r; }
  const near = [];
  const far = [];
  for (const label of all) {
    const owner = cityOfLabel.get(label) || "";
    if (!owner || owner === city) near.push(label);
    else far.push(label);
  }
  const out = { near, far };
  reachCache.set(key, out);
  return out;
}

/** 素材 id 同理（图鉴/素材详情用）。 */
export function matReach(materialId, city = "") {
  const key = "m:" + materialId + ":" + city;
  if (reachCache.has(key)) return reachCache.get(key);
  const all = sourcesOf(materialId, city);
  if (!city) { const r = { near: all, far: [] }; reachCache.set(key, r); return r; }
  const near = [];
  const far = [];
  for (const label of all) {
    const owner = cityOfLabel.get(label) || "";
    if (!owner || owner === city) near.push(label);
    else far.push(label);
  }
  const out = { near, far };
  reachCache.set(key, out);
  return out;
}

export const ALL_TAGS = [...byTag.keys()];

// ── 这个点主要出什么（按 lootTableOf 的真实权重算占比）──────────────────
// 2026-12-12 鱼鱼反馈（废弃城墙没有矿）：她的「缺矿(去丘陵)」原文只给一个地名，
// 而丘陵的矿只占 10% 左右 —— 挖三四件大概率一件矿都没有，等于白跑。
// 根因：placesForTag() 的排序是「本城优先 → local → 阶位 → 名字」，跟产量毫无关系，
// 于是排前面的常常是矿占比只有一成的点（后山雪林 11%、旧矿道口(东) 9.8%），
// 真正主产矿的赤岩崖 28%、石阶遗迹 27%、旧矿道口(西) 21% 反而排在后面。
// 这里算出「每个点的每个标签占多少」，给「缺某种标签」的提示按产量排。
const tagShareByLabel = new Map();
for (const place of PLACES) {
  if (!isLiveSpot(place.id)) continue;
  const table = lootTableOf(place);
  let total = 0;
  const hit = new Map();
  for (const [id, w] of table) {
    total += w;
    const m = material(id);
    if (!m || !Array.isArray(m[4])) continue;
    for (const tag of m[4]) hit.set(tag, (hit.get(tag) || 0) + w);
  }
  if (!total) continue;
  const box = {};
  for (const [tag, w] of hit) box[tag] = w / total;
  tagShareByLabel.set(place.label, box);
}

/** 某地点对某标签的产出占比（0~1）。查不到就 0。 */
export function tagShareOf(tag, label) {
  const box = tagShareByLabel.get(label);
  return box && box[tag] ? box[tag] : 0;
}

// 上面那张表按「地点名」索引，可**同名地点跨城会串味**：萨林的「附近丘陵」
// 采得到矿，月镜镇的「附近丘陵」一点矿都没有，按名字汇总就会把两处混成一个，
// 于是人在月镜镇也被指去「附近丘陵」挖矿（等于白跑）。所以再按**点 id** 存一份。
const tagShareByPlace = [];
for (const place of PLACES) {
  if (!isLiveSpot(place.id)) continue;
  const table = lootTableOf(place);
  let total = 0;
  const hit = new Map();
  for (const [id, w] of table) {
    total += w;
    const m = material(id);
    if (!m || !Array.isArray(m[4])) continue;
    for (const tag of m[4]) hit.set(tag, (hit.get(tag) || 0) + w);
  }
  if (!total) continue;
  tagShareByPlace.push({
    pid: place.id,
    label: place.label,
    city: regionPlace(place.id)?.city || "",
    hit: new Map([...hit].map(([tag, w]) => [tag, w / total])),
  });
}

/** 按点统计的「某标签主产地」—— city 非空时只留这一带的点；同名地点取产量高的那一处。 */
const tagRowsCache = new Map();
function tagRowsByPlace(tag, city = "") {
  const key = `${city || ""}::${tag}`;
  if (tagRowsCache.has(key)) return tagRowsCache.get(key);
  const rows = [];
  for (const p of tagShareByPlace) {
    const share = p.hit.get(tag) || 0;
    if (share <= 0) continue;
    if (city && p.city && p.city !== city) continue;
    rows.push({ label: p.label, share, city: p.city, pid: p.pid });
  }
  const byLabel = new Map();
  for (const r of rows) {
    const old = byLabel.get(r.label);
    if (!old || r.share > old.share) byLabel.set(r.label, r);
  }
  const out = [...byLabel.values()].sort((a, b) =>
    b.share !== a.share ? b.share - a.share : zhIdx(a.label) - zhIdx(b.label),
  );
  tagRowsCache.set(key, out);
  return out;
}

/** 某标签在（本城这一带的）点里产量最高的那几处 → [{label, share, city, local}]。
 *  这一带一处都没有时返回空数组（调用方据此说「得去别的城」）。 */
export function tagTopPlaces(tag, city = "", limit = 3) {
  const rows = tagRowsByPlace(tag, city);
  return rows.slice(0, Math.max(1, Math.min(6, Number(limit) || 3))).map((r) => ({ ...r, local: true }));
}

/** 全图产量最高的那几处（不分城），「这一带没有时」用来指路。 */
export function tagTopPlacesAnywhere(tag, limit = 3) {
  const rows = tagRowsByPlace(tag, "");
  return rows
    .slice(0, Math.max(1, Math.min(6, Number(limit) || 3)))
    .map((r) => ({ ...r, local: false }));
}

// ── 获取方式（用户 m00668：「记得素材说明加上获取方式」）─────────────
// 原来卡片只有一行「去哪儿采」，于是打怪掉的、后院种的、鱼池养的素材
// 全被写成「这一带采不到，小卖部和委托里才有」—— 那是错的。
// 这里把五条路一起算出来：采集 / 打怪 / 后院 / 鱼池 / 商店。
// 只算这一版真能走到的：底图外的点（沉塔遗迹、世界树根…）和只在那些点出没的怪
// 一律不算 —— 写上去玩家也去不了，等于骗人。
const MAP_PLACE_IDS = new Set();
for (const area of Object.values(AREA_MAPS)) {
  for (const s of area.spots || []) MAP_PLACE_IDS.add(s.id);
}
const labelById = new Map(PLACES.map((p) => [p.id, p.label]));

// 素材 id → 底图内能采到它的地点名（只收走得到的点）
const collectByMat = new Map();
for (const place of PLACES) {
  if (!MAP_PLACE_IDS.has(place.id)) continue;
  for (const [id] of lootTableOf(place)) {
    if (!collectByMat.has(id)) collectByMat.set(id, []);
    const arr = collectByMat.get(id);
    if (!arr.includes(place.label)) arr.push(place.label);
  }
}

// 素材 id → 会掉它的怪（只要这版还能碰上这只怪）
const dropByMat = new Map();
for (const [eid, mats] of Object.entries(ENEMY_DROPS)) {
  const e = ENEMY_BY_ID.get(eid);
  if (!e) continue;
  const homeIds = (e[9] || []).filter((pid) => MAP_PLACE_IDS.has(pid));
  if (!homeIds.length) continue;
  const homes = homeIds.map((pid) => labelById.get(pid)).filter(Boolean);
  for (const m of mats) {
    if (!dropByMat.has(m)) dropByMat.set(m, []);
    dropByMat.get(m).push({ id: eid, name: e[1], homes });
  }
}

const seedByCrop = new Map(SEEDS.map((s) => [s[2], { name: s[1], hours: s[3] }]));
const fryByCrop = new Map(FRIES.map((f) => [f[2], { name: f[1], hours: f[3] }]));
// 2026-12-29：船坞料包（DOCK_SHOP 的 give）→ 素材 id 映射。只收 kind 是料包（有 give）的。
const dockByMat = new Map();
for (const it of DOCK_SHOP) {
  if (!it.give) continue;
  for (const [mid, n] of Object.entries(it.give)) {
    if (!dockByMat.has(mid)) dockByMat.set(mid, []);
    dockByMat.get(mid).push({ id: it.id, label: it.label, price: it.price, count: n });
  }
}

/**
 * 素材 id → 获取方式。
 * 返回 { lines: ["采集：…", "打怪：…", …], channels: {...} }
 * lines 里每一行是一条独立渠道，界面按行显示（一条一项）。
 */
export function acquirePlan(materialId, city = "") {
  const lines = [];
  const channels = {};
  const collect = collectByMat.get(materialId) || [];
  if (collect.length) {
    const all = rankPlaces(collect, city);
    const near = [];
    const far = [];
    for (const label of all) {
      const owner = cityOfLabel.get(label) || "";
      if (!city || !owner || owner === city) near.push(label);
      else far.push(label);
    }
    if (near.length) {
      // 窄栏一行大约 32 个汉字（236px / 12px 字号），所以本带最多点 2 个地名，
      // 其余折成「等 N 处」；外地那句压成「；另 N 处在别的城」。
      const names = near.slice(0, near.length > 2 ? 2 : near.length).join("、");
      let text = `采集：${names}${near.length > 2 ? ` 等 ${near.length} 处` : ""}`;
      if (far.length) text += `；另 ${far.length} 处在别的城`;
      lines.push(text);
    } else if (far.length) {
      lines.push(`采集：这一带采不到${far.length === 1 ? "，只有 1 处还在别的城" : `，${far.length} 处都在别的城`}`);
    }
    channels.collect = { near, far };
  }
  const drops = dropByMat.get(materialId) || [];
  if (drops.length) {
    // 一条一项、值尽量一行放下（用户对卡片文案的固定要求）。
    // 只列怪名，不列出没地 —— 出没地在怪物图鉴和区域图上都有，
    // 这里一行塞两个怪名 + 一个「等 N 种」就够，剩下的交给图鉴。
    const names = drops.slice(0, 2).map((d) => d.name).join("、");
    const tail = drops.length > 2 ? ` 等 ${drops.length} 种` : "";
    lines.push(`打怪：${names}${tail}`);
    channels.drop = drops;
  }
  const seed = seedByCrop.get(materialId);
  if (seed) {
    lines.push(`后院：种${seed.name}（${seed.hours} 小时）`);
    channels.seed = seed;
  }
  const fry = fryByCrop.get(materialId);
  if (fry) {
    lines.push(`鱼池：养${fry.name}（${fry.hours} 小时）`);
    channels.fry = fry;
  }
  if (LIMITED_MATERIALS.includes(materialId)) {
    lines.push(`商店：${LIMITED_HOW}`);
    channels.shop = true;
  }
  // 2026-12-29：船坞料包兑换（云港空港船坞；不限次数）—— 有了这条，巨牙等料不再只写「打怪」。
  {
    const dk = dockByMat.get(materialId) || [];
    if (dk.length) {
      const parts = dk.map((d) => `${d.label.replace("船坞料包 · ", "")}×${d.count}（${d.price} 工票）`);
      lines.push(`兑换：云港空港船坞 · ${parts.join(" / ")}`);
      channels.dock = dk;
    }
  }
  // 2026-12-09 用户 m110459 第 4 条「还有什么说明漏加了」：上面五条渠道
  // 一条都写不出来的时候，详情卡就整块没有「获取方式」—— 实测 144 种料里
  // 有 11 种（黑曜石、秘银、以太晶、虚空花、龙脊骨、深渊鳞、血珀、
  // 永恒之核、虚空之核、世界树石、永寂冰髓）属于这种。
  // 它们其实都有出处，只是不在这五条里：
  //   ① 城里的随机事件（EVENT_LOOT_BY_CITY）—— 黑曜石、秘银就靠这条；
  //   ② 小卖部 / 集市 —— 11 种全都能买到（400 天 × 全城实测都出过）。
  // 所以补两条渠道，但**只在前面全空时才补**：有采集地的料再加一句
  // 「集市也有卖」纯属噪音，用户 m04241 要的是短。
  if (!lines.length) {
    const events = eventSourcesFor(materialId);
    if (events.length) {
      const seenCity = new Set();
      const names = [];
      for (const e of events) {
        if (seenCity.has(e.city)) continue;
        seenCity.add(e.city);
        names.push(`${e.cityLabel}·${e.placeLabel}`);
      }
      const head = names.slice(0, 2).join("、");
      lines.push(`偶遇：${head}${names.length > 2 ? ` 等 ${names.length} 处` : ""}（城里随机事件）`);
      channels.event = events;
    }
  }
  if (!lines.length) {
    // 小卖部的素材池（alchemy.mjs 的 shopFor 第 3 段）是 [...MATERIALS] 全表按
    // shopRank 轮转，**不按阶位过闸** —— 实测 alchemyTier=1/3/6 结果完全一致，
    // 所以这里不拿玩家的阶位也能断言「偶尔上架」。
    // （集市那条路是按 tier<=炼金阶 过滤的，阶位低就真看不到，所以不写进去。）
    lines.push("商店：小卖部偶尔上架");
    channels.vendor = true;
  }
  // 2026-12-01 用户 m04241「不存在的不要显示出来，之前就乱了」：
  // 五条路都走不通时以前会 push 一句「出处：深层区域还没开放，眼下拿不到」，
  // 等于在详情卡上凭空多一行「拿不到」—— 这条渠道本来就不存在，直接不产出。
  // 界面那边（workshop.ts 的 matDetail）拿到的 lines 为空时整块不渲染。
  return { lines, channels };
}

/** 给界面用的一整串（渠道之间用 ` · ` 连，详情卡会拆成多行）。 */
export function acquireText(materialId, city = "") {
  return acquirePlan(materialId, city).lines.join(" · ");
}

// 自检用
export function orphanMaterials() {
  return MATERIALS.map((m) => m[0]).filter(
    (id) => !byMat.has(id) && !LIMITED_MATERIALS.includes(id) && !dockByMat.has(id),
  );
}
