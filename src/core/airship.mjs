// 飞空艇（2026-12-30 用户拍板 1A~5A）：照「城区」那一套静态底图 + 百分比热区 + 小房间面板。
// 放弃五层可走地图与像素编辑器；热区可在「城区编辑器（rect-editor）」的「飞空艇」分组里手调。
import { NATIONS, cityHasAirship, cityOf } from "./region.mjs";
import { SHIP_PARTS, recipe } from "./alchemy.mjs";

export const AIRSHIP_PLACE_ID = "airship";

// 飞空艇上专属小见闻（避免地面「井台狗打架/石板缝」穿帮），带轻量心情/精力/饱食收益。
export const AIRSHIP_TALES = [
  { text: "一群白羽信天翁顺着气流跟在船尾飞，有一只在栏杆上停了足足十分钟，歪头看她半天才扇翅飞走。", gain: { mood: 4 } },
  { text: "云层裂开一道缝，露出底下银蓝色的海面，远远有一艘小小的商船正升帆起航。她扒着舷窗看了好久。", gain: { mood: 3 } },
  { text: "风把一片晒在绳上的干花瓣吹进了茶杯里，居然意外添了一股清香，她把这一壶茶慢慢喝完了。", gain: { mood: 3, hunger: 4 } },
  { text: "船身轻轻一晃，缆绳摩擦木桩发出吱呀的声音。她顺手帮忙把一根松了的绑绳重新打了个结，心里很有成就感。", gain: { mood: 3, energy: 2 } },
  { text: "一团发光的浮空水母从船侧慢慢飘过去，半透明的小伞一张一合，在木甲板上投下淡蓝色的光斑。", gain: { mood: 5 } },
  { text: "她在角落的木箱缝里发现一小袋不知什么时候落下的炒栗子，还是香喷喷的，正好垫垫肚子。", gain: { hunger: 7, mood: 2 } },
  { text: "导航灯在晨光里映出一小圈彩虹，她盯着那圈光斑直到它散开，连炼金配方的思路都清晰了几分。", gain: { mood: 4 } },
  { text: "高空的风裹着细碎的云沫扑在脸上，凉丝丝的。她把外套裹紧，迎着风哼了一小段不成调的小曲。", gain: { mood: 3 } },
];
export function rollAirshipTale(seed = Math.random()) {
  return AIRSHIP_TALES[Math.floor(seed * AIRSHIP_TALES.length) % AIRSHIP_TALES.length];
}

// 16 个舱室/景观位：kind="room" 有功能面板；kind="sight" 只有介绍+「去逛逛」（复用城区每日随机事件逻辑）
// x/y/w/h 为百分比（对应侧视剖面总图），用户后续在城区编辑器里手调。
export const AIRSHIP_SPOTS = [
  // 初始热区：大气囊版侧视剖面总图（airship-cutaway.webp 1600×900，气囊约占上半部 35% 高）标定。
  // 用户可在「城区编辑器 → 飞空艇」分组里随时拖动调整（保存后立即生效）。
  { id: "lookout", label: "瞭望台", kind: "room", enter: "lookout", x: 89.5, y: 44.0, w: 7, h: 10, desc: "船尾桅杆高处挑出去的小平台，系着一面瞭望旗，架着一架黄铜单筒望远镜。从这里望出去，远处的浮空岛和航线都看得清清楚楚。", spotDesc: "用望远镜远眺航线与云海" },
  { id: "deck_front", label: "前甲板", kind: "room", enter: "deck_front", x: 11.0, y: 49.5, w: 12, h: 10, desc: "船头的迎风甲板，缆绳在脚边盘成一圈。船靠港时，从这里下船踏进城里的石板路。", spotDesc: "吹吹高空的风 · 靠港时下船" },
  { id: "mast", label: "气囊与索具", kind: "sight", x: 45.0, y: 33.0, w: 18, h: 10, desc: "巨大的亚麻织物气囊鼓满了轻气，粗麻吊索成束垂下把船身稳稳吊在半空。风一吹，整艘船就像一片叶子似的轻轻摇晃。" },
  { id: "deck_back", label: "后甲板", kind: "room", enter: "deck_back", x: 81.5, y: 49.5, w: 10, h: 12, desc: "船尾的露天平台，摆着藤椅和圆桌，船尾气流平稳，船员喜欢在这儿歇脚、晾几块干药草。", spotDesc: "吹吹风 · 船尾散步" },
  { id: "balcony", label: "花园小阳台", kind: "sight", x: 71.5, y: 61.5, w: 9.5, h: 6.5, desc: "从船尾伸出去的木花箱，白紫相间的小花挤在盆里。阳光晒在花叶上，安静得只剩风声。" },
  // ── 上层舱室（从左到右：驾驶台 / 温室 / 餐厅 / 房间 / 门厅走廊）──
  { id: "helm", label: "驾驶台", kind: "room", enter: "helm", x: 23.5, y: 52.0, w: 8, h: 10.5, desc: "黄铜船舵、罗盘刻度盘与海图都在这里。摊开海图，选好有码头的城市就能起航。", spotDesc: "选目的地 · 开船起航" },
  { id: "greenhouse", label: "温室", kind: "room", enter: "greenhouse", x: 33.0, y: 49.0, w: 14, h: 13.5, desc: "玻璃拱棚花房里摆满绿植和花盆。里面辟了一块草药园和一方活水养鱼池（与后院共用同一块田池，作物照常生长）。", spotDesc: "种草药 · 养鱼收鱼" },
  { id: "dining", label: "餐厅", kind: "room", enter: "dining", x: 47.5, y: 50.0, w: 10.5, h: 12.5, desc: "铺着桌布的长餐桌和餐椅摆得整齐。航行途中在这里吃顿热饭、喝杯茶最舒服。", spotDesc: "吃饭 · 喝茶回心情" },
  { id: "cabin", label: "房间", kind: "room", enter: "cabin", x: 58.5, y: 50.5, w: 11, h: 11.5, desc: "铺着蓝被和软枕的床，旁边是床头柜。在这里睡上一觉，精力的亏空都能补回来。", spotDesc: "睡觉 · 装备衣柜" },
  { id: "library", label: "书房", kind: "room", enter: "library", x: 17.0, y: 54.0, w: 6, h: 8.5, desc: "窗边摆着摊开的手抄手稿、卷轴和航海日志。窗外的天光正好落在翻开的纸页上。", spotDesc: "查图鉴 · 技能与天赋" },
  { id: "corridor", label: "观云廊桥", kind: "sight", x: 70.0, y: 50.5, w: 9.5, h: 11.5, desc: "通往船尾平台的拱形门厅走廊，侧面开着舷窗。云层从窗外缓缓掠过，像一条望不到头的白色河流。" },
  // ── 下层舱室（动力舱 / 货舱 / 炼金工房 / 厨房）──
  { id: "engine", label: "动力舱", kind: "room", enter: "engine", x: 24.0, y: 65.0, w: 12.5, h: 15, desc: "黄铜大锅炉在这里日夜低鸣，火舌舔着炉壁。八件部件的安装状态都能在这儿检查。", spotDesc: "检查八件套部件 · 点火巡检" },
  { id: "cargo", label: "货舱", kind: "room", enter: "cargo", x: 37.0, y: 65.0, w: 13, h: 15, desc: "成垛的木箱和几只大木桶码得整整齐齐，直通主储物箱。空间足够大，装得下远行要带的家当。", spotDesc: "大储物箱 · 整理家当" },
  { id: "alchemy", label: "炼金工房", kind: "room", enter: "alchemy", x: 50.5, y: 65.5, w: 10.5, h: 15, desc: "台面上摆满烧瓶、瓶罐和炼金器具。船在天上飞，也能在这儿安安稳稳开锅。", spotDesc: "船上炼金大锅 · 配方架" },
  { id: "kitchen", label: "厨房", kind: "room", enter: "kitchen", x: 61.5, y: 65.0, w: 13.5, h: 15, desc: "砖砌灶台一直温着，墙上挂着锅勺。冰柜里的存货随时能拿出来热一热。", spotDesc: "冰箱存货 · 热饭备餐" },
  { id: "crew", label: "船员休息舱", kind: "sight", x: 76.0, y: 66.0, w: 6, h: 13, desc: "船尾下层的船员小隔间，留着歇脚的小角落，空气里混着皮革、机油和一点热茶味。", },
];

export function airshipSpotOf(id) {
  return AIRSHIP_SPOTS.find((s) => s.id === id) || null;
}

// 热区动态覆盖（拍板 5A）：城区编辑器 rect-editor 左栏「飞空艇」分组保存到
// state/rect-drafts.json 的 cities["__airship__"]；这里按文件 mtime 缓存实时读取，
// 用户在编辑器点「保存到服务器」后游戏下一轮快照立即生效，无需重启 3203。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const RECT_DRAFTS_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../state/rect-drafts.json");
let _rectCache = { mtime: -1, map: null };
export function liveAirshipPlaces() {
  let mtime = 0;
  try { mtime = fs.statSync(RECT_DRAFTS_FILE).mtimeMs; } catch { /* 文件不存在 */ }
  if (mtime !== _rectCache.mtime) {
    let map = null;
    if (mtime) {
      try {
        const j = JSON.parse(fs.readFileSync(RECT_DRAFTS_FILE, "utf8"));
        const list = j?.cities?.__airship__;
        if (Array.isArray(list) && list.length) {
          map = new Map();
          for (const r of list) if (r && r.id) map.set(r.id, r);
        }
      } catch { /* 草稿损坏时回退默认 */ }
    }
    _rectCache = { mtime, map };
  }
  if (!_rectCache.map) return AIRSHIP_SPOTS.map((s) => ({ ...s }));
  return AIRSHIP_SPOTS.map((s) => {
    const r = _rectCache.map.get(s.id);
    if (!r) return { ...s };
    return { ...s, label: String(r.label || s.label), x: Number(r.x ?? s.x), y: Number(r.y ?? s.y), w: Number(r.w ?? s.w), h: Number(r.h ?? s.h) };
  });
}

// 人从逻辑上是否在「自己的飞空艇上」：
// 1) 航行途中且 trip.airship 且是自己的船（ownShip）
// 2) 停泊时手动点了「上自己的飞空艇」（w.airshipAboard === true，且当前在码头城市或未出发）
export function onOwnAirship(w) {
  const trip = w.travel?.current;
  if (trip) return !!(trip.airship && trip.ownShip);
  return !!(w.airshipAboard && hasOwnAirshipFn(w));
}

let hasOwnAirshipFn = () => false;
export function bindOwnAirship(fn) { hasOwnAirshipFn = fn; }

export function dockCities() {
  const out = [];
  for (const n of NATIONS || []) {
    for (const c of n.cities || []) {
      const id = c.id || c;
      const info = cityOf(id);
      if (cityHasAirship(id)) {
        out.push({
          id,
          label: info?.label || info?.name || c.name || id,
          nation: n.label || "",
        });
      }
    }
  }
  return out;
}

export function airshipSnapshot(w, now) {
  const own = hasOwnAirshipFn(w);
  const trip = w.travel?.current || null;
  const flying = !!(trip && trip.airship && trip.ownShip);
  const aboard = onOwnAirship(w);
  const base = w.base || "salin";
  const done = (w.workshop?.crafted) || {};
  const parts = SHIP_PARTS.map((id) => {
    const r = recipe(id);
    return { id, label: r?.[1] || id, done: Number(done[id]) > 0 ? Number(done[id]) : 0, ok: Number(done[id]) > 0 };
  });
  const dayKey = new Date(now + 28800000).toISOString().slice(0, 10);
  return {
    owned: own,
    aboard,
    flying,
    base,
    baseLabel: cityOf(base)?.label || cityOf(base)?.name || base,
    dockHere: cityHasAirship(base),
    canBoard: own && !trip && cityHasAirship(base),
    trip: flying ? { target: trip.pickBase || trip.place?.label, label: trip.place?.label, departedAt: trip.departedAt, returnAt: trip.returnAt, leftMs: Math.max(0, trip.returnAt - now) } : null,
    parts,
    partsOk: parts.filter((p) => p.ok).length,
    lastAirshipAct: (w.airshipAct?.day === dayKey) ? w.airshipAct : null,
    strollNotes: Object.fromEntries(
      Object.entries(w.airshipStroll || {})
        .filter(([k, v]) => k.startsWith(dayKey + ":") && v?.spot)
        .map(([, v]) => [v.spot, v]),
    ),
    places: liveAirshipPlaces(),
  };
}
