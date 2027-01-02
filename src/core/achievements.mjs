import { randomUUID } from "node:crypto";
import { LIMITED_MATERIALS, material, priceOf, qualityOf, recipe } from "./alchemy.mjs";
import { AREA_MAPS, NATIONS, REGION } from "./region.mjs";
import { PLACES } from "./places.mjs";
import { CITY_IDS, cityInfo, cityPlacesOf } from "./city.mjs";
// 2026-11-26 战斗 10 族线要按怪物族回填计数，需要 ENEMY_TYPE。
// combat.mjs 只依赖 alchemy/places/vitals/levels，不回头 import 本文件，不会成环。
import { ENEMY_TYPE } from "./combat.mjs";

// ── 成就系统（2026-11-24 重做）─────────────────────────────
//
// 设计口径（三条硬约束，改之前先读）：
//
// 1. **数据源必须是单调计数器，不能是会被裁剪的数组。**
//    `sales` 只留最近 60 条、`fails` 留 40 条、`travel.history` 留 80 条、
//    `claimHistory` 从来不清 —— 拿前三个当成就进度，攒到上限就永远停在那个数，
//    成就会「越玩越倒退」。所以这里统一读 `w.achievements.counters`
//    这个只增不减的对象，由各处写入点在**真实动作发生时**累加。
//
// 2. **进度必须能从老存档推出来。** 老存档没有 counters，
//    `syncCounters(w)` 会先用现存的总账（crafts / sales / claimHistory /
//    enemiesBeaten / garden.total / pond.total …）回填一遍「至少到此为止」，
//    再开始累加；否则老玩家打开成就页全是 0。
//    回填只填「推得出来的下限」，宁可少给不能多给。
//
// 3. **奖励不许把存档卡死。** 素材满 99、配方已学、金币溢出都不该让成就
//    永远领不了 —— 领奖是给玩家的正反馈，不是又一个会失败的交易。
//    素材装不下时折金币（同 `claimAchievement` 原来的配方重复折金币逻辑）。
//
// 分组只用玩家看得懂的四类：战斗 / 采集 / 炼金 / 制作，外加 旅行 / 委托。
// 每条都要能在当前存档里被推进，不做「需要不存在系统」的成就。

// 2026-11-24 用户 m04487：「最好是界面有个总览，然后点击图标进入 采集，炼金，战斗，旅行 4个分类」
// ⇒ 当时收成四类。
// 2026-11-26 用户 m03669（写进进度快照）改成六类，m01240 又逐条拍了板：
//   「分类 = 战斗/炼金/采集/旅行/区域/收藏」——战斗还要按怪物族拆 10 条线。
// 顺序按用户口述排：战斗最前面（他自己先说的是战斗），区域/收藏放最后（这两类最晚成型）。
export const ACHIEVEMENT_GROUPS = ["战斗", "炼金", "采集", "旅行", "区域", "收藏"];
/** 六类在总览里的图标与一句话说明（前端直接用，不让它去猜 id）。 */
export const ACHIEVEMENT_CATEGORIES = [
  { cat: "战斗", icon: "good-gear_sword", desc: "按怪物族分十条线：地精、野兽、构造体、死灵、元素、飞鸟、龙族、鱼类、昆虫、植物" },
  { cat: "炼金", icon: "good-potion_heal", desc: "炼成、完美、炸锅、部件、四叶草、魔女武装、卖出" },
  { cat: "采集", icon: "mat-herb1", desc: "带回素材、稀有素材、收草药、捞鱼、出门远征" },
  { cat: "旅行", icon: "good-curio_bell", desc: "逛城里、奇遇、纪念品、照片、委托、走过的城" },
  { cat: "区域", icon: "world-map-small", desc: "八城足迹、街坊的事、全区域通关、鲸鱼八件套" },
  { cat: "收藏", icon: "good-curio_box", desc: "药水、装备、炼金装备、摆件、卷轴、工具各收满多少种" },
];

// counters 的键 → 中文说明。写入点要跟这里对齐（见下方 syncCounters）。
//
// 2026-11-26 用户 m01240 第 1 条把战斗拆成 10 条族线：
// 「地精、野兽、构造体、死灵(包含骷髅)、元素、飞鸟、龙族、鱼类、昆虫、植物」
// ⇒ 除了总数 hunt / 头目 huntBoss，再加 10 个按族的独立计数器。
// ⚠️ 族名跟 `combat.mjs` 的 `ENEMY_TYPE` **不是一一对应**（那是 14 族）：
//    死灵 = 幽灵 + 恶魔（骷髅在幽灵里）；
//    元素 = 元素生物 + 妖精（精灵/海妖这类「元素侧精怪」）；
//    龙族 = 飞龙 + 巨龙；
//    巨人（雪人/泰坦/世界泰坦 3 只）没有独立线，并入构造体 —— 都是大型、非精怪、
//    血厚的体型派，并进去不至于让 3 只怪没有归属。见 `ENEMY_FAMILY`。
export const COUNTER_KEYS = {
  hunt: "击败怪物",
  huntBoss: "击败头目",
  killGoblin: "击败地精",
  killBeast: "击败野兽",
  killConstruct: "击败构造体",
  killUndead: "击败死灵",
  killElement: "击败元素",
  killBird: "击败飞鸟",
  killDragon: "击败龙族",
  killFish: "击败鱼类",
  killBug: "击败昆虫",
  killPlant: "击败植物",
  gather: "带回素材",
  gatherRare: "采到稀有素材",
  matFlower: "采到花草",
  matOre: "采到矿石",
  matSea: "采到海产",
  matWood: "采到木材",
  matCrystal: "采到晶石",
  trip: "出门远征",
  brew: "炼成次数",
  brewFail: "炸锅次数",
  brewPerfect: "完美炼成",
  craftPart: "制成部件",
  craftClover: "炼成四叶草",
  craftWitch: "炼成魔女武装",
  sell: "卖出成品",
  learnRecipe: "学会配方",
  quest: "完成委托",
  weekQuest: "完成周委托",
  cityVisit: "逛城里地点",
  cityTale: "碰上城里奇遇",
  gardenHarvest: "收成草药",
  pondHarvest: "捞出鱼获",
  souvenir: "收集纪念品",
  photo: "留下照片",
  // 2026-11-26 用户 m02676 第 3 条：炼金按装备/工具/药水/食物/炼金装备分线。
  craftPotion: "炼成药水",
  craftFood: "做出食物",
  craftGear: "打造装备",
  craftTool: "制成工具",
  craftAlchemyGear: "制成炼金装备",
  // 第 6 条：补售卖与任务完成次数两条线。
  taskDone: "交付任务",
  workDone: "完成零工",
  // 2026-12-21 用户 m02393 第 3 条（3B）：日常的五条线不新建分类，挂「旅行」。
  errandMaterial: "完成素材日常",
  errandHunt: "完成讨伐日常",
  errandParcel: "送达包裹",
  errandGarden: "完成种地日常",
  errandPond: "完成养鱼日常",
};

// 素材 tag → 采集侧的分类计数器（用户 m01240 第 1 条只管战斗，「采集按素材数量+种植+养殖」
// 是他 m03669 的口径）。tags 在 MATERIALS 的第 5 列，一个素材可挂多个 tag，重复计一次。
const TAG_COUNTER = {
  花草: ["gather", "matFlower"],
  矿石: ["gather", "matOre"],
  海产: ["gather", "matSea"],
  木材: ["gather", "matWood"],
  晶石: ["gather", "matCrystal"],
};
const TAG_OF_COUNTER = {
  花草: ["草", "花", "叶"],
  矿石: ["石", "矿", "土", "盐"],
  海产: ["海", "鱼", "珍珠", "水"],
  木材: ["木", "布", "兽"],
  晶石: ["晶", "星辉", "魔", "灵", "星"],
};

// ── 怪物族 → 战斗成就计数器（2026-11-26 用户 m01240 第 1 条）──
//
// `combat.mjs` 的 `ENEMY_TYPE` 是 14 族，用户点名的只有 10 条线，所以这里做一层
// 归并（映射键是 ENEMY_TYPE 的值，不是怪物 id）：
//   · 死灵 = 幽灵 + 恶魔   —— 用户括号里写了「包含骷髅」，骷髅在幽灵那族里
//   · 元素 = 元素生物 + 妖精 —— 妖精是元素侧精怪，不单开线（用户没点名）
//   · 龙族 = 飞龙 + 巨龙   —— 一个 4 只一个 3 只，单独开线各自档位太稀
//   · 构造体 += 巨人       —— 巨人 3 只（雪人/泰坦/世界泰坦），不并入就无处可去
// ⇒ 归并后 10 条线正好覆盖全部 100 只，没有一只漏、也没有一只算两遍。
export const ENEMY_FAMILY = {
  地精: "killGoblin",
  野兽: "killBeast",
  构造体: "killConstruct",
  巨人: "killConstruct",
  幽灵: "killUndead",
  恶魔: "killUndead",
  元素生物: "killElement",
  妖精: "killElement",
  飞鸟: "killBird",
  飞龙: "killDragon",
  巨龙: "killDragon",
  鱼: "killFish",
  昆虫: "killBug",
  植物: "killPlant",
};
/** 按 `ENEMY_TYPE` 的族名取成就计数器键（未知族当野兽，跟 combat.mjs 的兜底一致）。 */
export const familyCounterOf = (type) => ENEMY_FAMILY[type] || "killBeast";

// 老存档回填：从各本现成账推「至少做到了多少」。
// ⚠️ 只在 counters 里缺这个键时填，不覆盖已累加的值。
//
// ⚡ 2026-11-26 性能修复（用户 m01638「现在小屋打开巨慢」）：
// 这个函数原来**每次被调都全量重扫**，而 `progressOf` 又对每条成就调一次
// （493 条 × 好几轮嵌套递归），`publicWorld` 一次请求里被调了上千遍 ⇒
// 实测单次 `publicWorkshop` 32 秒、`publicWorld` 27 秒，小屋直接打不开。
// 做法：先算一个**极廉价的指纹**（只数长度/几个总数，不碰 material()），
// 指纹没变就直接 return。回填本身是幂等的，跳过是安全的。
// 指纹按「世界对象」分别记：同一份存档被反复渲染时跳过重扫，
// 换了存档（测试里常见）就重算，不会串味。
const __syncFingerprint = new WeakMap();
export function syncCounters(w) {
  const s = achievementState(w);
  const c = s.counters;
  const ws = w.workshop || {};
  // 同一种物品的数量也会增加（crafted.gained 的键数没变），所以只看键数会漏掉回填。
  // 求和只遍历现有键，远便宜于后面的逐素材分类与标签查询；缓存仍然保留。
  const valueSum = (obj) => Object.values(obj || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);
  const fingerprint = [
    Number(ws.crafts) || 0,
    (ws.fails || []).length,
    (ws.sales || []).length,
    (ws.claimHistory || []).length,
    (ws.known || []).length,
    (w.souvenirs || []).length,
    (w.photos || []).length,
    Number(w.garden?.total) || 0,
    Number(w.pond?.total) || 0,
    Object.keys(w.city?.visits || {}).length,
    valueSum(w.city?.visits),
    Object.keys(w.city?.tales || {}).length,
    Object.keys(w.enemiesBeaten || {}).length,
    valueSum(w.enemiesBeaten),
    Object.keys(ws.gained || {}).length,
    valueSum(ws.gained),
    Object.keys(ws.crafted || {}).length,
    valueSum(ws.crafted),
    (w.travel?.history || []).length,
    (w.travel?.history || []).filter((t) => t?.isJob).length,
    Object.keys(w.tasks?.done || {}).length,
    (w.travel?.pending || []).length,
    w.travel?.current ? 1 : 0,
  ].join("|");
  if (__syncFingerprint.get(w) === fingerprint) return;
  __syncFingerprint.set(w, fingerprint);
  const put = (k, v) => {
    const n = Math.max(0, Math.floor(Number(v) || 0));
    if (!(Number(c[k]) >= n)) c[k] = n;
  };
  put("hunt", Object.values(w.enemiesBeaten || {}).reduce((a, b) => a + Number(b || 0), 0));
  put("brew", Math.max(0, (Number(ws.crafts) || 0) - (Array.isArray(ws.fails) ? ws.fails.length : 0)));
  put("brewFail", Array.isArray(ws.fails) ? ws.fails.length : 0);
  put("sell", Array.isArray(ws.sales) ? ws.sales.length : 0);
  put("quest", Array.isArray(ws.claimHistory) ? ws.claimHistory.filter((h) => !h.weekly).length : 0);
  put("weekQuest", Array.isArray(ws.claimHistory) ? ws.claimHistory.filter((h) => h.weekly).length : 0);
  put("gather", Object.values(ws.gained || {}).reduce((a, b) => a + Number(b || 0), 0));
  put("craftPart", Object.entries(ws.crafted || {}).filter(([id]) => id.startsWith("part_")).reduce((a, [, n]) => a + Number(n || 0), 0));
  // 只按「赋色成品本身」回填：s.crafted 会同时记 rid(赋色id) 和 outRid(素坯id)，
  // 如果把素坯键也加进来，一件成品会被回填成 2 件。
  put("craftClover", Object.entries(ws.crafted || {}).filter(([id]) => /^clover_.+_(agate|amber|jade|aqua|fluor|obsidian|diamond)$/.test(id)).reduce((a, [, n]) => a + Number(n || 0), 0));
  put("craftWitch", Object.entries(ws.crafted || {}).filter(([id]) => /^witch[456]_/.test(id)).reduce((a, [, n]) => a + Number(n || 0), 0));
  put("cityVisit", Object.values(w.city?.visits || {}).reduce((a, b) => a + Number(b || 0), 0));
  put("cityTale", Object.keys(w.city?.tales || {}).length);
  put("gardenHarvest", w.garden?.total || 0);
  put("pondHarvest", w.pond?.total || 0);
  put("souvenir", Array.isArray(w.souvenirs) ? w.souvenirs.length : 0);
  put("photo", Array.isArray(w.photos) ? w.photos.length : 0);

  // ── 2026-11-26 新增线的老存档回填 ──
  // ⚠️ 全部走 `put()`（只升不降、幂等），因为 syncCounters 可能被多次调用；
  //    下面这些求和都是先算总数再 put，绝不能写 `c[key] += n`（那样每调用一次就翻倍）。
  // 战斗 10 族：`enemiesBeaten` 是 `{怪物id: 打赢次数}`，能精确回填，不靠猜。
  {
    const byFamily = {};
    for (const [id, n] of Object.entries(w.enemiesBeaten || {})) {
      const key = familyCounterOf(ENEMY_TYPE[id]);
      byFamily[key] = (Number(byFamily[key]) || 0) + Number(n || 0);
    }
    for (const [key, n] of Object.entries(byFamily)) put(key, n);
  }
  // 采集分类：`gained` 是 `{素材id: 份数}`，按素材的 tag 归类（一个素材可命中多类）。
  // 稀有素材按 `LIMITED_MATERIALS` 清单算（用户 m01240 第 5 条选 A）。
  {
    const gained = ws.gained || {};
    const limited = new Set(LIMITED_MATERIALS);
    const sums = { gatherRare: 0, matFlower: 0, matOre: 0, matSea: 0, matWood: 0, matCrystal: 0 };
    for (const [id, n] of Object.entries(gained)) {
      const cnt = Number(n || 0);
      if (!cnt) continue;
      if (limited.has(id)) sums.gatherRare += cnt;
      const tags = new Set(material(id)?.[4] || []);
      for (const [concept, list] of Object.entries(TAG_OF_COUNTER)) {
        if (!list.some((t) => tags.has(t))) continue;
        sums[TAG_COUNTER[concept][1]] += cnt;
      }
    }
    for (const [key, n] of Object.entries(sums)) put(key, n);
  }
  // 学会配方：`known` 是已学配方 id 数组。
  put("learnRecipe", Array.isArray(ws.known) ? ws.known.length : 0);
  // 炼金五分类：`ws.crafted` 记的是 `{配方id: 炼成次数}`，直接按分类回填。
  {
    const sums = { craftPotion: 0, craftFood: 0, craftGear: 0, craftTool: 0, craftAlchemyGear: 0 };
    for (const [id, n] of Object.entries(ws.crafted || {})) {
      const cat = recipeCategoryOf(id);
      const key = { potion: "craftPotion", food: "craftFood", gear: "craftGear", tool: "craftTool", alchemyGear: "craftAlchemyGear" }[cat];
      if (key) sums[key] += Number(n) || 0;
    }
    for (const [key, n] of Object.entries(sums)) put(key, n);
  }
  // 任务完成：w.tasks.done 是 `{任务id: 交付时间}`，只增不减。
  put("taskDone", Object.keys(w.tasks?.done || {}).length);
  // 零工：travel.history 只保留最近 80 条，先按里面 isJob 的条数作下限，
  // 更早的无法从存档精确推出（与 huntBoss 同一口径，宁可少给不能多给）。
  put("workDone", (w.travel?.history || []).filter((t) => t?.isJob).length);
  // trip / huntBoss 推不出来（history 会被裁到 80 条），只能从现在开始累计。
}

// 累加一个计数器（各处写入点调这个）。
export function bump(w, key, n = 1) {
  if (!COUNTER_KEYS[key]) throw Error(`没有这个计数项：${key}`);
  __syncedBatch.delete(w);
  const s = achievementState(w);
  s.counters[key] = (Number(s.counters[key]) || 0) + (Number(n) || 0);
  return s.counters[key];
}

// ── 阶梯表（2026-11-26 用户 m01240 拍板，10 级制）──────────────
//
// 用户 m03669 的原话规格：「数量类每条 10 级」，战斗阶 1/10/20/50/100/200/500/
// 1000/2000/5000，炼金阶 1/5/10/25/50/75/100/250/500/750，旅行**不要限定当前
// 数量**（城市 5/10/15…/50 这样排），收藏按种类 5/10/15…/50。
//
// ⚠️ 用户 m03121（2026-11-27）：「很多累积的我们需要预留升级空间，比如现在很多成就
//    只有 10 级，以后可以扩到 15、20 级」+ m03128「不要只考虑当前的进度和物品」。
// ⇒ **每条线的档数不写死**：`maxLevel` 取 `line.tiers.length`，不是全局 10。
//    以后要扩某条线，只往它的 `tiers` 数组后面**追加**值即可（门槛必须递增），
//    成就 id（`<key>_lv<N>`）会自动续上、老档位不受影响、已领记录照旧。
//    `LADDER_LEVELS` 只是「当前标准档数」，用于新线默认档数与文档口径，**不是硬终点**。
const TIERS_10 = [10, 100, 500, 1000, 2000, 5000, 10000, 20000, 40000, 80000];
const scaled = (k) => TIERS_10.map((n) => Math.max(1, Math.round(n * k)));
// 2027-01-01 用户拍板（方案⑦ m05881「按照规律继续向上加，11 12 13」）：
// 全部阶梯线在保留原 Lv.1～10 不变的前提下，统一外推到 Lv.15（id 仍为 <key>_lv11..15，老进度自动继承）。
export const extendLadder = (arr) => {
  const out = arr.slice();
  // 后三档的等比增幅系数外推
  const n = out.length;
  let ratio = n >= 4 && out[n - 4] > 0 ? Math.pow(out[n - 1] / out[n - 4], 1 / 3) : 1.5;
  ratio = Math.max(1.15, Math.min(1.8, ratio));
  for (let i = 0; i < 5; i++) {
    const prev = out[out.length - 1];
    let next = Math.ceil(prev * ratio);
    // 取整到好看整十/整百，并保证严格递增
    const unit = next >= 10000 ? 1000 : next >= 1000 ? 50 : next >= 100 ? 10 : 1;
    next = Math.max(prev + unit, Math.round(next / unit) * unit);
    out.push(next);
  }
  return out;
};
export const LADDER_LEVELS = 15;
// 每档金币按 10 级重排（档数变多，末档不再给 12000 那种跳变）。
// 2026-12-24 鱼鱼 fb:mxiumsn7：「我 567 条里达成的有 110 个，已领 16 个才换到
// 不到千把金，击杀阶梯一整串 Lv.1~10 全领完估计也就够买半根法杖」⇒ 前几档
// 40/100/200 太像打发人。改成 120 起、逐档平滑上升（十档合计 15530，比原来
// 11640 厚三成，头一档直接翻三倍），大后期的 4000 封顶不动，免得金币通胀。
const GOLD_BY_LEVEL = [120, 260, 450, 700, 1000, 1400, 1900, 2500, 3200, 4000, 4800, 5600, 6500, 7600, 9000];
// ⚠️ 每档 **1 点**（不是 2）—— 用户 m03669 的账是按「每条线 10 级 = 10 分」算的：
// 52 条数量线 × 10 = 520，加区域 214 得 734，正好全清到总成就 Lv.40。
// 沿用旧的 2 点/档会把总分翻倍，50 级阶梯 Lv.50=1130 就会被轻易点满，
// 违背他「不能让全点做完就点满」的要求。
const POINTS_PER_LEVEL = 1;

// 战斗：单族阶（换皮怪都算累计）+ 总击杀 = 单族 × 10
const TIERS_BATTLE = [1, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
const TIERS_BATTLE_TOTAL = TIERS_BATTLE.map((n) => n * 10);
const TIERS_BOSS = [1, 3, 5, 10, 20, 50, 100, 150, 200, 300];
// 炼金：用户 m03669 给的 1/5/10/25/50/75/100/250/500/750
const TIERS_ALCHEMY = [1, 5, 10, 25, 50, 75, 100, 250, 500, 750];
// 收藏：按「种类」数，5/10/15…/50。
// ⚠️ 2026-11-27 用户 m03112 明确：「当前没有不能完成的成就是对的，不要乱改，
//    目前游戏容量只有 1/10 左右很多内容都没有」——所以后几档现在点不亮**是设计**，
//    门槛按最终内容量铺，不要为了「眼下能点满」把档位往下压。
const TIERS_COLLECT = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50];

// 每条线：key=计数器 / group=四分类之一 / name=显示名 / unit=量词 / tiers=七档门槛
// extra：某几档额外给的东西（配方或素材），键是 1 起的档位。
// 2026-11-26 用户 m02968：「这种全部改成进度条，可以的话每个成就加一个图标」
// ⇒ 每条线带一个 `icon`（public/assets 里现成的 webp 名，不带扩展名），
//    前端在行首画 22px 小图标；没有 icon 的行只是不画图，不影响别的。
// `footprint` / `collect` 两类线不读 counters，走 footprints / 图鉴集合，见 progressOf。
const LADDERS = [
  // ── 战斗：用户 m01240 第 1 条点名的 10 个族 ──
  { key: "killGoblin", group: "战斗", name: "击败地精", unit: "只", icon: "foe-goblin", tiers: TIERS_BATTLE, extra: { 1: { materialId: "core3", count: 1 } } },
  { key: "killBeast", group: "战斗", name: "击败野兽", unit: "只", icon: "foe-wolf", tiers: TIERS_BATTLE },
  { key: "killConstruct", group: "战斗", name: "击败构造体", unit: "只", icon: "foe-golem", tiers: TIERS_BATTLE },
  { key: "killUndead", group: "战斗", name: "击败死灵", unit: "只", icon: "foe-wisp", tiers: TIERS_BATTLE },
  { key: "killElement", group: "战斗", name: "击败元素", unit: "只", icon: "foe-slime", tiers: TIERS_BATTLE },
  { key: "killBird", group: "战斗", name: "击败飞鸟", unit: "只", icon: "foe-gull", tiers: TIERS_BATTLE },
  { key: "killDragon", group: "战斗", name: "击败龙族", unit: "只", icon: "foe-wyvern", tiers: TIERS_BATTLE, extra: { 1: { materialId: "dragon4", count: 1 } } },
  { key: "killFish", group: "战斗", name: "击败鱼类", unit: "只", icon: "foe-fish", tiers: TIERS_BATTLE },
  { key: "killBug", group: "战斗", name: "击败昆虫", unit: "只", icon: "foe-bee", tiers: TIERS_BATTLE },
  { key: "killPlant", group: "战斗", name: "击败植物", unit: "只", icon: "foe-vine", tiers: TIERS_BATTLE },
  { key: "hunt", group: "战斗", name: "累计击败怪物", unit: "只", icon: "foe-shadow", tiers: TIERS_BATTLE_TOTAL },
  { key: "huntBoss", group: "战斗", name: "击败头目", unit: "只", icon: "foe-dragonlord", tiers: TIERS_BOSS, extra: { 1: { materialId: "core3", count: 1 } } },

  // ── 炼金：用户 m03669 定的 1/5/10/25/50/75/100/250/500/750 ──
  { key: "brew", group: "炼金", name: "炼成次数", unit: "次", icon: "good-potion_heal", tiers: TIERS_ALCHEMY, extra: { 1: { materialId: "water1", count: 2 } } },
  { key: "brewPerfect", group: "炼金", name: "完美炼成", unit: "次", icon: "good-sage_stone", tiers: TIERS_ALCHEMY },
  { key: "brewFail", group: "炼金", name: "炸锅次数", unit: "次", icon: "good-fail", tiers: TIERS_ALCHEMY },
  // 2026-11-24 孤儿审计：这里原来发 part_blade3（秘银刃部·A），但魔女武装只有
  // 4/5/6 阶、四叶草赋色走「素坯 + 把手 + 宝石」三件，全库没有任何配方把 blade3
  // 当零件用 —— 玩家领到的是一张永远炼不出用处的图纸。换成七色宝石里的玛瑙
  // （四叶草赋色必需、14+ 条配方的零件），领了立刻能用。
  { key: "craftPart", group: "炼金", name: "制成共享部件", unit: "件", icon: "good-part_handle", tiers: TIERS_ALCHEMY, extra: { 1: { materialId: "magic3", count: 3 } } },
  { key: "craftClover", group: "炼金", name: "炼成四叶草武装", unit: "件", icon: "good-clover_sword", tiers: TIERS_ALCHEMY },
  { key: "craftWitch", group: "炼金", name: "炼成魔女武装", unit: "件", icon: "good-witch5_staff", tiers: TIERS_ALCHEMY },
  // 用户 m02676 第 3 条：炼金再按五类各开一条 10 档线。
  { key: "craftPotion", group: "炼金", name: "炼成药水", unit: "次", icon: "good-potion_heal", tiers: TIERS_ALCHEMY },
  { key: "craftFood", group: "炼金", name: "做出食物", unit: "次", icon: "good-potion_stew", tiers: TIERS_ALCHEMY },
  { key: "craftGear", group: "炼金", name: "打造装备", unit: "件", icon: "good-gear_sword", tiers: TIERS_ALCHEMY },
  { key: "craftTool", group: "炼金", name: "制成工具", unit: "件", icon: "good-gear_basket", tiers: TIERS_ALCHEMY },
  { key: "craftAlchemyGear", group: "炼金", name: "制成炼金装备", unit: "件", icon: "good-gear_camp_pot", tiers: TIERS_ALCHEMY },
  { key: "gather", group: "采集", name: "带回素材", unit: "份", icon: "mat-herb1", tiers: TIERS_10, extra: { 2: { materialId: "herb2", count: 5 } } },
  { key: "sell", group: "炼金", name: "卖出成品", unit: "件", icon: "good-curio_box", tiers: [10, 50, 100, 250, 500, 1000, 2000, 3000, 4000, 5000] },
  { key: "learnRecipe", group: "炼金", name: "学会配方", unit: "张", icon: "good-scroll_magic", tiers: [5, 10, 20, 35, 50, 75, 100, 150, 200, 300] },
  { key: "taskDone", group: "旅行", name: "完成任务", unit: "条", icon: "guild-v1-small", tiers: [1, 5, 10, 20, 35, 50, 75, 100, 150, 200], taskDone: true },
  { key: "workDone", group: "旅行", name: "完成零工", unit: "次", icon: "ui-badge-v1", tiers: [1, 3, 6, 10, 20, 35, 50, 75, 100, 150], workDone: true },
  // ── 日常委托（2026-12-21 用户 m02393 第 3 条 B：不新建分类，挂「旅行」）──
  // 五条线各自读 errands.mjs 里交付时 bump 的计数器。门槛压低一档：日常一天能做十几次，
  // 跟「完成任务」「完成零工」同一量级，不该按战斗怪数量铺。
  { key: "errandMaterial", group: "旅行", name: "完成素材日常", unit: "单", icon: "mat-herb1", tiers: [1, 5, 10, 20, 35, 50, 75, 100, 150, 200] },
  { key: "errandHunt", group: "旅行", name: "完成讨伐日常", unit: "单", icon: "foe-goblin", tiers: [1, 5, 10, 20, 35, 50, 75, 100, 150, 200] },
  { key: "errandParcel", group: "旅行", name: "送达包裹", unit: "趟", icon: "good-gear_travelboots", tiers: [1, 3, 6, 10, 20, 35, 50, 75, 100, 150] },
  { key: "errandGarden", group: "旅行", name: "完成种地日常", unit: "单", icon: "mat-flower2", tiers: [1, 5, 10, 20, 35, 50, 75, 100, 150, 200] },
  { key: "errandPond", group: "旅行", name: "完成养鱼日常", unit: "单", icon: "mat-fish2", tiers: [1, 5, 10, 20, 35, 50, 75, 100, 150, 200] },
  { key: "gatherRare", group: "采集", name: "采到稀有素材", unit: "份", icon: "mat-moonstone3", tiers: [1, 3, 6, 10, 15, 25, 40, 60, 90, 130] },
  { key: "matFlower", group: "采集", name: "采到花草", unit: "份", icon: "mat-flower2", tiers: TIERS_10 },
  { key: "matOre", group: "采集", name: "采到矿石", unit: "份", icon: "mat-ore2", tiers: TIERS_10 },
  { key: "matSea", group: "采集", name: "采到海产", unit: "份", icon: "mat-fish2", tiers: TIERS_10 },
  { key: "matWood", group: "采集", name: "采到木材", unit: "份", icon: "mat-wood1", tiers: TIERS_10 },
  { key: "matCrystal", group: "采集", name: "采到晶石", unit: "份", icon: "mat-crystal1", tiers: [1, 3, 6, 10, 20, 40, 70, 110, 160, 220] },
  { key: "gardenHarvest", group: "采集", name: "收成草药", unit: "次", icon: "mat-flower2", tiers: TIERS_10 },
  { key: "pondHarvest", group: "采集", name: "捞出鱼获", unit: "条", icon: "mat-fish2", tiers: scaled(0.5) },
  { key: "trip", group: "采集", name: "出门远征", unit: "趟", icon: "good-gear_travelboots", tiers: [5, 10, 20, 40, 70, 110, 160, 220, 300, 400] },

  // ── 旅行：用户 m03669「不要限定当前数量」，所以前几档都很低 ──
  { key: "cityVisit", group: "旅行", name: "逛城里地点", unit: "次", icon: "city-salin-small", tiers: [5, 10, 15, 20, 30, 50, 80, 120, 180, 250] },
  { key: "cityTale", group: "旅行", name: "碰上城里奇遇", unit: "次", icon: "good-scroll_lucky", tiers: [1, 5, 10, 25, 50, 75, 100, 150, 200, 300] },
  { key: "souvenir", group: "旅行", name: "收集纪念品", unit: "件", icon: "good-curio_seashell", tiers: [5, 10, 20, 30, 50, 75, 100, 150, 200, 300] },
  { key: "photo", group: "旅行", name: "留下照片", unit: "张", icon: "good-curio_lens", tiers: [5, 10, 20, 40, 70, 110, 160, 220, 300, 400] },
  { key: "quest", group: "旅行", name: "完成委托", unit: "单", icon: "guild-v1-small", tiers: [5, 10, 20, 35, 50, 75, 100, 150, 200, 300] },
  { key: "weekQuest", group: "旅行", name: "完成周委托", unit: "次", icon: "guild-v2-small", tiers: [1, 2, 4, 6, 8, 10, 15, 20, 30, 50] },
  // 足迹三类：门槛按**最终**地图规模铺（用户 m03112：现在只有一成内容，
  // 后几档点不亮是设计，不要为了眼下能点满把档位压下来）。
  { key: "cityArrive", group: "旅行", name: "抵达新城市", unit: "座", icon: "city-mosstone-small", tiers: [5, 10, 15, 20, 25, 30, 35, 40, 45, 50], footprint: "cities" },
  { key: "placeVisit", group: "旅行", name: "逛过城里设施", unit: "处", icon: "ui-badge-v1", tiers: [5, 10, 20, 25, 30, 40, 50, 60, 70, 80], footprint: "places" },
  { key: "spotVisit", group: "旅行", name: "探索采集点", unit: "处", icon: "place-forest", tiers: [5, 10, 15, 20, 25, 30, 35, 40, 45, 50], footprint: "spots" },

  // ── 收藏：按「种类」，制造过 / 买到过 / 任务给过都算（用户 m01240 第 4 条）──
  { key: "colPotion", group: "收藏", name: "收录药水", unit: "种", icon: "good-potion_heal", tiers: TIERS_COLLECT, collect: "potion" },
  { key: "colGear", group: "收藏", name: "收录装备", unit: "种", icon: "good-gear_sword", tiers: TIERS_COLLECT, collect: "gear" },
  { key: "colCurio", group: "收藏", name: "收录摆件", unit: "种", icon: "good-curio_box", tiers: TIERS_COLLECT, collect: "curio" },
  { key: "colScroll", group: "收藏", name: "收录卷轴", unit: "种", icon: "good-scroll_magic_high", tiers: TIERS_COLLECT, collect: "scroll" },
  { key: "colTool", group: "收藏", name: "收录工具", unit: "种", icon: "good-gear_basket", tiers: TIERS_COLLECT, collect: "tool" },
  { key: "colMaterial", group: "收藏", name: "收录素材", unit: "种", icon: "mat-herb1", tiers: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100], collect: "material" },
];

// 每条成就：id=`<key>_lv<档位>` / group / label / need / key（读哪个计数器）/ reward。
// label 只写「名称 Lv.N」，门槛由 need 单独给前端显示 —— 玩家要的是「Lv1/2/3 分别是什么」，
// 把数写进 label 会让界面变成「带回素材 Lv.1（10 份）10/10」这种重复。
// `maxLevel` 取**这条线自己的档数**（用户 m03121：以后单条线可以从 10 级扩到 15/20），
// 不再写死全局 LADDER_LEVELS，否则某条线扩到 15 档时前端进度条分母还是 10。
// 金币档位同样按索引兜底（`GOLD_BY_LEVEL[i] ?? GOLD_BY_LEVEL.at(-1)`），扩档不会变 undefined。
// 统一把 10 档阶梯扩到 15 档（不重复扩已 >10 档的特殊线）；炼金类 Lv.12/15 额外发炼金点（方案⑨）。
export const LADDERS_EXPANDED = LADDERS.map((line) => ({
  ...line,
  tiers: line.tiers.length === 10 ? extendLadder(line.tiers) : line.tiers,
  extra: {
    ...(line.extra || {}),
    ...(line.group === "炼金" && line.tiers.length === 10
      ? { 12: { alchemyPoints: 1 }, 15: { alchemyPoints: 2 } }
      : line.group === "战斗" && line.tiers.length === 10
        ? { 15: { battlePoints: 1 } }
        : {}),
  },
}));

export const ACHIEVEMENTS = LADDERS_EXPANDED.flatMap((line) =>
  line.tiers.map((need, i) => {
    const lv = i + 1;
    return {
      id: `${line.key}_lv${lv}`,
      group: line.group,
      label: `${line.name} Lv.${lv}`,
      name: line.name,
      unit: line.unit,
      icon: line.icon || "",
      need,
      key: line.key,
      level: lv,
      maxLevel: line.tiers.length,
      // `footprint` / `collect` 两类读数方式必须透传到成就对象上，
      // 否则 progressOf 只看 key、收藏和足迹线永远是 0。
      ...(line.footprint ? { footprint: line.footprint } : {}),
      ...(line.collect ? { collect: line.collect } : {}),
      ...(line.craft ? { craft: line.craft } : {}),
      ...(line.taskDone ? { taskDone: true } : {}),
      ...(line.workDone ? { workDone: true } : {}),
      reward: { gold: GOLD_BY_LEVEL[i] ?? GOLD_BY_LEVEL[GOLD_BY_LEVEL.length - 1], ...(line.extra?.[lv] || {}) },
    };
  }),
);

// 老存档足迹回填只该跑一次（2026-11-26 性能修复）：下面那段要扫
// cityPlacesOf / AREA_MAPS 的全部采集点 × 每条出行记录，而 achievementState
// 在一次页面渲染里会被调上千次 ⇒ 单次 publicWorkshop 32 秒。
// 用 WeakMap 记「这个存档已经回填过」，之后再调只做字段兜底（几行判断）。
const __migrated = new WeakSet();

export function achievementState(w) {
  if (!w.achievements || typeof w.achievements !== "object") w.achievements = {};
  const s = w.achievements;
  if (s.version !== 3) {
    // v2 的 counters / claimed 原样保留；v3 只新增唯一足迹。
    s.version = 3;
  }
  if (!s.counters || typeof s.counters !== "object") s.counters = {};
  if (!s.claimed || typeof s.claimed !== "object") s.claimed = {};
  if (!s.footprints || typeof s.footprints !== "object") s.footprints = {};
  for (const key of ["cities", "places", "spots"]) {
    if (!s.footprints[key] || typeof s.footprints[key] !== "object") s.footprints[key] = {};
  }
  if (__migrated.has(s)) return s;
  __migrated.add(s);
  // 老存档只从明确的到访/出行账回填，绝不用城市访问次数猜采集点。
  // 初始萨林不算「已经去过」：要玩家真正走一次、留下足迹。
  for (const id of Object.keys(w.visitedCities || {})) if (w.visitedCities[id]) s.footprints.cities[id] = true;
  for (const [place, count] of Object.entries(w.city?.visits || {})) {
    // v2 之前没有城市维度，萨林是旧版唯一的城，能确定的只有萨林。
    if (Number(count) > 0 && CITY_IDS.includes("salin") && cityPlacesOf("salin").some((p) => p.id === place))
      s.footprints.places[`salin:${place}`] = true;
  }
  for (const trip of [...(w.travel?.history || []), ...(w.travel?.pending || []), ...(w.travel?.current ? [w.travel.current] : [])]) {
    const id = trip.place?.id || trip.intent?.destination;
    if (id && !trip.isTravel && !trip.isJob && AREA_MAPS[trip.pickBase || w.base || "salin"]?.spots.some((p) => p.id === id))
      s.footprints.spots[id] = true;
  }
  // v1 的三个老计数字段：只在新 counters 还没有时并进去，之后以 counters 为准。
  if (Number(s.brewSucceeded) > 0 && !Number(s.counters.brew)) s.counters.brew = Number(s.brewSucceeded);
  if (Number(s.brewFailed) > 0 && !Number(s.counters.brewFail)) s.counters.brewFail = Number(s.brewFailed);
  if (Number(s.gathered) > 0 && !Number(s.counters.gather)) s.counters.gather = Number(s.gathered);
  return s;
}

/** 唯一足迹：返回 true 只表示这次确实新增，重复到访不增加任何成就进度。 */
export function visitAchievement(w, kind, id) {
  if (!["cities", "places", "spots"].includes(kind) || !id) throw Error("没有这个足迹类型");
  const s = achievementState(w);
  if (s.footprints[kind][id]) return false;
  s.footprints[kind][id] = true;
  return true;
}

// ── 南方海角：数据来自城市/地图真相，不在成就表里另抄坐标和地点名单 ──
const capeCities = NATIONS.find((n) => n.id === "tristain")?.cities || [];
// 八城 ↔ 鲸鱼八件（2026-11-24 用户 m00360：「每城成就完成送鲸鱼系列装备配方
// （DIY中有），最终合成一套」）。护符和鳞盾是 DIY 里本来就有的鲸鱼件，
// 只补 whaleSet 标记；另外六件是新做的，只能从这八条成就里拿到图纸。
// 顺序按城市开放顺序排，方便玩家按剧情线一件件凑。
export const WHALE_RECIPES = [
  ["salin", "gear_charm"], ["frostgate", "gear_shield"],
  ["mirror", "gear_whale_armor"], ["hollow", "gear_whale_helm"],
  ["redcliff", "gear_whale_gloves"], ["mosstone", "gear_whale_boots"],
  ["amberhold2", "gear_whale_waist"], ["deercreek", "gear_whale_flute"],
];
/** 八件套要「不算武器」—— 攒齐这 8 个槽位才触发甩尾。 */
export const WHALE_EQUIP_SLOTS = ["charm", "offhand", "head", "gloves", "foot", "waist", "trinket1", "trinket2"];
export const ACHIEVEMENT_POINTS = {
  global: POINTS_PER_LEVEL, city: 3, places: 5, spots: 5, region: 20, milestone: 0,
};
// ── 累计成就点分阶段奖励（2026-11-24 用户 m04487）──────────────
//
// 用户原话：「另外总成就的点数奖励需要考虑，可以是额外的技能/炼金点数/还可以是天赋点数」
// ⇒ 光给金币太干，「点数」才是真正卡住玩家成长的东西（技能点 = 等级，天赋点 = 每 5 级
//    1 点封顶 20），所以每道线除了金币，还额外给三种点里的一种或几种。
//
// 上限是算出来的，不是拍的（每次加线都要重跑 `scripts\_probe_ach_cap.mjs` 对一遍）：
//   · 数量线 **53 条 → 521 条条目 / 560 点**
//     （战斗 12 线 120 点 / 炼金 14 线 170 点，其中特产收藏是单条 40 点 /
//       采集 10 线 100 点 / 旅行 11 线 110 点 / 收藏 6 线 60 点）
//   · 南方海角八城 8×4 档 = 184（抵达 3 + 设施 5 + 采集点 5 + 全足迹 10）
//   · 地区：全区域通关 20、鲸鱼套 40、街坊的事 8×10 = 80 → 合计 324
//   · 实测合计 **884**（global 560 + region 324；条目 563 条）
// ⇒ 只开放约一成地图就封顶违背用户 m02676 的要求，
//    所以当前 884 分落在总成就 Lv.14（Lv.14=800 / Lv.15=900），剩 36 级留给未开放的区域。
// 2026-12-21 新增日常五条线（各 10 档 × 1 点 = +50）⇒ 884 → 934。
// 2026-12-30 审计重算：后面又加了几条线（四叶草/魔女/达菲鱼套/空投/……），
// 实测 allAchievements 合计 1392（global 610 + 地区/海角 782），条目 670。
// 这里用实测值更新；另脚本 scripts/_probe_ach_cap.mjs 可再核。
export const ACHIEVEMENT_POINT_CAP = 1677;
// ── 累计成就 50 级（2026-11-26 用户 m00426）────────────────
//
// 用户原话：「累计奖励直接放上面，如果完成的多，LV1 领完 再刷LV2领取一个一个领，
// 不要全部列出来，之前说要50级呢」。
//
// 阶梯（用户 m03669 定过「50 级」，2026-11-26 m02676 再按「地图连 1/10 都没开放」校准）：
// 前 10 级每级 40；11~20 每级 100；21~30 每级 200；31~40 每级 350；41~50 每级 600
// ⇒ Lv10=400 / Lv20=1400 / Lv30=3400 / Lv40=6900 / Lv50=12900。
// 现有开放内容合计 884 点，所以做满只到 Lv.14 —— 剩下 36 级留给没开放的区域，
// 不会出现「开完现有地图就封顶」（用户 m03112「当前没有不能完成的成就是对的」）。
//
// 奖励节奏每 10 级一轮（用户原话：「1·11·21·31 给钱，2·12·22·32 给材料，
// 5·15·25·35 给武器（5 级给剑、15 级给法杖）」）：
//   1·11·21·31·41 金币          2·12·22·32·42 材料（T1→T5）
//   3·13·23·33·43 药水成品（×5/×10/×5/×5/×3，见 MILESTONE_POTION_ITEM）
//   4·14·24·34·44 技能点（战斗/炼金交替，共 5）
//   5·15·25·35·45 打造材料（金属锭 T1→T5）6·16·26·36·46 金币
//   7·17·27·37·47 高阶材料       8·18·28·38·48 天赋点（共 5）
//   9·19·29·39·49 小物（商店摆件）10·20·30·40·50 大礼（金币 + 技能点）
//
// ⚠️ 2026-11-26 用户 m01869 / m02001 / m02005 三次否掉「发技能树里的东西」：
// 图纸形态不行（跳过炼金点），成品形态同样不行（「你要直接给奖励那么技能点不是白点了吗」）。
// ⇒ 第 5 格从「武器」整格换成「金属锭」（smith 源，金币可买），
//    第 9 格从「小物/卷轴」换成只发 `source === "shop"` 的摆件。
// ⚠️ 2026-11-27 用户 m03140 / m03145 放宽了「不能重复」：「金钱、药水可以一次给 x5 下次给 x10」、
//    「不一定每次都是不同的奖励」⇒ 第 3 格回到「药水」，但发的是**成品消耗品**不是配方，
//    与上面的红线不冲突（喝完就没了，不占用炼金点那条进度）。
//
// 点数发放校验（不能「全做完就点满」，否则后面的区域没奖励空间）：
//   战斗点 等级 100 + 成就 ~10 = 110 / 需 156 ≈ 70%
//   炼金点 等级 100 + 成就 ~5  = 105 / 需 213 ≈ 49%
//   天赋点 等级 20  + 成就 5   = 25  / 需 32  ≈ 78%
// 2026-12-24 同一轮调厚：里程碑是「攒点领一次」的大额，也一起抬一档（约 +40%）。
const MILESTONE_GOLD_A = [400, 2000, 4500, 8000, 15000]; // 1·11·21·31·41
const MILESTONE_GOLD_B = [600, 2500, 5500, 9500, 18000]; // 6·16·26·36·46
const MILESTONE_GOLD_C = [1000, 3500, 7500, 12000, 26000]; // 10·20·30·40·50
const MILESTONE_MAT_A = [
  ["wood1", 10],
  ["ore2", 10],
  ["ore3", 8],
  ["ice4", 2],
  ["aether5", 2],
];
const MILESTONE_MAT_B = [
  ["pow2", 8],
  ["magic3", 6],
  ["dragon4", 2],
  ["moontear5", 2],
  ["voidbloom5", 2],
];
// 2026-11-26 用户 m01869 截图圈住「成就 Lv.3（30 点）30/30 · 图纸「回复药水」」：
// 「技能点的图纸你怎么能放到奖励」；随后 m02001「是在技能树上加点的不能给」、
// m02005「是配方！，因为治疗药水是技能点加点学习的，你要直接给奖励那么技能点不是白点了吗」。
//
// ⇒ **铁律：凡是配方挂在炼金技能树（progress.mjs 的 ALCHEMY_TREE）里的东西，
//    成就一律不许发 —— 图纸和成品都不行。**
//    图纸 = 直接跳过炼金点；成品 = 同样让「花炼金点学它」这件事失去意义。
//    判据落点：`ALCHEMY_TREE` 的每个节点带 `recipeId`，那批 id 就是禁区。
//
// 按这条把三格全部换掉（原表三格都踩线：药水 5 件全在树、手主武器 5 件全在树、
// 小物里的 scroll_magic_high 也在树）：
//   · 药水格 → **成品消耗品**（2026-11-27 用户 m03140 允许「药水可以一次给 x5 下次给 x10」；
//     禁的只是「发配方/图纸」，成品喝完就没了，不占用炼金点，见下面 MILESTONE_POTION_ITEM）；
//   · 武器格 → **成就自家的「里程」武器**（ach_*，achievementOnly 源，商店/树/任务链谁都不出，
//     见 alchemy.mjs 的 ACH_WEAPON_ROWS）：原来这一格发金属锭，但锭是可买材料，越到后期越像
//     「给了一笔钱」；2026-11-28 用户「2.做」拍板换成五件专属武器，一阶一件，
//     正好对上 5·15·25·35·45 这五个节点，谁也不撞四路隔离；
//   · 小物格 → 换成 `source === "shop"` 的摆件（38 件商店特产，树里一件都没有）。
// 由 claimAchievement 走 `itemRecipeId` 生成真成品进背包。
// 第 2 格「材料」的取材口径：用户 m02040 第 5 条选 A —— **按 sources.mjs 的限量素材清单判定稀有**。
// 注意别和第 7 格的 MILESTONE_MAT_B 撞成同一样东西（那格是幽暗粉/星辉结晶/龙心石/月泪石/虚空花）。
const MILESTONE_WEAPON = ["ach_sword1", "ach_staff2", "ach_bow3", "ach_axe4", "ach_spear5"];
const MILESTONE_TREASURE = ["curio_bell", "curio_lens", "curio_orb2", "curio_teapot", "curio_glassflower"];
// 2026-11-27 用户 m03140 / m03145：「还有奖励你可以重复的 比如金钱，药水可以一次给 x5
// 下次给 x10」「不一定每次都是不同的奖励」。
// ⇒ 之前我按「每格必须是全新物品、且不能撞车」来排表，是最保守的解法但不好玩。
//    现在改成：**同类奖励可以在不同轮重复出现，靠数量拉开档次**。
//    第 3 格因此回到「药水」，但不是发配方（那是 m02005 的红线），而是发**成品消耗品** ——
//    喝完就没了，不会让人省下炼金点，也不占用「学会配方」这条进度。
//    数量按轮递增：5 → 10 → 5(高阶) → 5(高阶) → 3(顶级)，价位跟着走而不是一律 ×5。
const MILESTONE_POTION_ITEM = [
  { id: "potion_heal", count: 5 },     // 第 1 轮：回复药水 ×5
  { id: "potion_heal", count: 10 },    // 第 2 轮：同一瓶，但给 ×10（就是用户举的例子）
  { id: "potion_mana2", count: 5 },    // 第 3 轮：秘法药剂 ×5
  { id: "potion_element", count: 5 },  // 第 4 轮：元素药剂 ×5
  { id: "potion_ether", count: 3 },    // 第 5 轮：以太精华 ×3（顶级，单价高所以少给）
];

/** 50 级门槛：累加式，别手写（手写一次就会和 UI 上的数字对不上）。
 *
 * 2026-11-26 用户 m02676：「目前的内容（指地图区域）1/10都没到，需要预留足够的空间」
 * ⇒ 每级门槛按「只开放约一成地图」定到 40/100/200/350/600。
 *   89 点只到 Lv.2；全部开放内容 918 点做到 Lv.11，
 *   剩下 39 级留给还没开放的区域（比原来 Lv.27 封顶更不容易早早封顶）。
 */
// 2027-01-01 用户拍板扩到 300 级（m05897「总成就积分200 300级都可以」）：
// Lv.1～50 原门槛与奖励 100% 保留不动（老玩家已领记录零影响）；51～300 按分段累加。
const MILESTONE_STEPS = [
  [10, 40], [20, 100], [30, 200], [40, 350], [50, 600],
  [100, 900], [150, 1300], [200, 1800], [250, 2500], [300, 3500],
];
const MILESTONE_NEEDS = (() => {
  const out = [];
  let acc = 0;
  for (let lv = 1; lv <= 300; lv += 1) {
    const step = MILESTONE_STEPS.find(([until]) => lv <= until)[1];
    acc += step;
    out.push(acc);
  }
  return out;
})();

// 第 51 级起的高阶素材池与纪念摆件池（全部是 source="shop" 非树摆件 + 现有高阶限量料，绝不发树内配方！）
const MILESTONE_HIGH_MATS_A = [
  ["core3", 3], ["dragon2", 4], ["magic3", 4], ["bloodink3", 3], ["star3", 4], ["ice4", 3], ["silkspider2", 12], ["gear4", 3],
];
const MILESTONE_HIGH_MATS_B = [
  ["moontear5", 2], ["aether5", 2], ["dragon4", 3], ["voidbloom5", 2], ["frostcore5", 2], ["thunderore5", 2], ["stariron5", 3], ["phoenixfeather5", 2],
];
const MILESTONE_EXTRA_WEAPONS = ["ach_sword1", "ach_staff2", "ach_bow3", "ach_axe4", "ach_spear5"];

function milestoneReward(lv) {
  // Lv.1～50 原样保留
  if (lv <= 50) {
    const r = Math.floor((lv - 1) / 10);
    const p = lv % 10 === 0 ? 10 : lv % 10;
    if (p === 1) return { gold: MILESTONE_GOLD_A[r] };
    if (p === 2) return { materialId: MILESTONE_MAT_A[r][0], count: MILESTONE_MAT_A[r][1] };
    if (p === 3) return { itemRecipeId: MILESTONE_POTION_ITEM[r].id, count: MILESTONE_POTION_ITEM[r].count };
    if (p === 4) return r % 2 === 0 ? { battlePoints: 1 } : { alchemyPoints: 1 };
    if (p === 5) return { itemRecipeId: MILESTONE_WEAPON[r] };
    if (p === 6) return { gold: MILESTONE_GOLD_B[r] };
    if (p === 7) return { materialId: MILESTONE_MAT_B[r][0], count: MILESTONE_MAT_B[r][1] };
    if (p === 8) return { talentPoints: 1 };
    if (p === 9) return { itemRecipeId: MILESTONE_TREASURE[r] };
    const big = { gold: MILESTONE_GOLD_C[r] };
    if (lv === 50) return { ...big, battlePoints: 1, alchemyPoints: 1 };
    return r % 2 === 0 ? { ...big, battlePoints: 1 } : { ...big, alchemyPoints: 1 };
  }
  // ── Lv.51～300：奖励池循环升档，不发树内配方/成品 ──
  const r = Math.floor((lv - 51) / 10); // 0..24 轮
  const p = lv % 10 === 0 ? 10 : lv % 10;
  const goldMul = Math.pow(1.28, r);
  const scaleG = (base) => Math.round((base * goldMul) / 50) * 50;
  if (p === 1) return { gold: scaleG(9000) };
  if (p === 2) {
    const [mid, cnt] = MILESTONE_HIGH_MATS_A[r % MILESTONE_HIGH_MATS_A.length];
    return { materialId: mid, count: cnt + Math.floor(r / 8) };
  }
  if (p === 3) {
    // 药水改发非树地方风味饮/小铺药水成品（里程碑节点自带价格与价值，从商店源配方里挑一批非树 curio/potion 池）
    const pool = ["potion_acad_focus", "potion_sky_soda", "potion_acad_night", "potion_sky_clear", "potion_acad_tea", "potion_sky_warm"];
    const id = pool[r % pool.length];
    return { itemRecipeId: id, count: 4 + (r % 4) * 2 };
  }
  // 方案⑨：第 4 格固定「炼金点 +1、战斗点 +1」双给，给足炼金点让玩家点更多分支！
  if (p === 4) return { alchemyPoints: 1, battlePoints: 1 };
  if (p === 5) {
    // 纪念摆件：轮换 38 件 shop 源非树 curio（循环但不同编号，玩家收藏用）
    const pool = MILESTONE_CURIO_POOL;
    const pick = pool[(r * 3 + (p === 5 ? 0 : 1)) % pool.length];
    return { itemRecipeId: pick, count: 1 };
  }
  if (p === 6) return { gold: scaleG(12000) };
  if (p === 7) {
    const [mid, cnt] = MILESTONE_HIGH_MATS_B[r % MILESTONE_HIGH_MATS_B.length];
    return { materialId: mid, count: cnt };
  }
  if (p === 8) {
    // 天赋点克制发放：每 5 轮（约 50 级）发 1 次天赋点，其余给炼金点
    return r % 5 === 0 ? { talentPoints: 1 } : { alchemyPoints: 1 };
  }
  if (p === 9) {
    const pool = MILESTONE_CURIO_POOL;
    const pick = pool[(r * 3 + 1) % pool.length];
    return { itemRecipeId: pick, count: 1 };
  }
  // 第 10 格大礼（逢 100/150/200/250/300 额外纪念武器成品）
  const big = { gold: scaleG(20000), battlePoints: 1, alchemyPoints: lv % 50 === 0 ? 3 : 2 };
  if (lv % 50 === 0) return { ...big, itemRecipeId: MILESTONE_EXTRA_WEAPONS[(Math.floor(lv / 50) - 1) % MILESTONE_EXTRA_WEAPONS.length], count: 1 };
  return big;
}

// 商店源（source=shop）摆件池 —— 全部不在炼金技能树上（静态列表写死 42 件，防 import 环）
const MILESTONE_CURIO_POOL = [
  "curio_lens", "curio_bell", "curio_candle", "curio_ink", "curio_toy", "curio_orb", "curio_mobile", "curio_box",
  "curio_orb2", "curio_drum", "curio_bonepipe", "curio_mobile2", "curio_egg", "curio_wing", "curio_eggcup", "curio_coral",
  "curio_gembox", "curio_inkstone", "curio_woolbag", "curio_glass", "curio_seashell", "curio_driftwood", "curio_featherpen",
  "curio_pressedflower", "curio_teacup", "curio_winchime", "curio_lantern_mini", "curio_gomoku", "curio_birdnest", "curio_sandglass",
  "curio_starmap_mini", "curio_coralknife", "curio_soiljar", "curio_ribbon", "curio_teapot", "curio_puppet",
  "curio_clockwork_fish", "curio_glassflower",
];

export const ACHIEVEMENT_MILESTONES = MILESTONE_NEEDS.map((need, i) => {
  const lv = i + 1;
  return {
    id: `milestone_${lv}`,
    level: lv,
    label: `成就 Lv.${lv}`,
    need,
    reward: milestoneReward(lv),
  };
});
/** 50 级阶梯封顶分（前端画总进度条用，跟 MILESTONE_NEEDS 最后一项同值）。 */
export const ACHIEVEMENT_MILESTONE_TOP = MILESTONE_NEEDS[MILESTONE_NEEDS.length - 1];

// ── 分类完成点数 ───────────────────────────────────────────
// 用户 m02547 的口径：在「炼金」这一类里每完成 5 条成就，就给 1 点炼金点；
// 战斗同理给战斗点。采集 / 旅行不给点（这两类条数多，给点会把点池灌爆）。
// 上限 = floor(该类总数 / 每几条)，所以炼金 50 条 → 最多 10 点，战斗 14 条 → 最多 2 点。
export const CATEGORY_POINT_RULES = {
  炼金: { kind: "alchemy", every: 5, per: 1 },
  战斗: { kind: "battle", every: 5, per: 1 },
};

/** 某个分类「按完成条数」已经发出去多少点、上限多少、下一档还差几条。 */
function categoryPointOf(meta, done) {
  const rule = CATEGORY_POINT_RULES[meta.cat];
  const total = Number(meta.total) || 0;
  if (!rule) return null;
  const max = Math.floor(total / rule.every) * rule.per;
  const got = Math.min(max, Math.floor(done / rule.every) * rule.per);
  const nextAt = Math.floor(done / rule.every) * rule.every + rule.every;
  return {
    kind: rule.kind,
    label: rule.kind === "alchemy" ? "炼金点" : "战斗点",
    every: rule.every,
    per: rule.per,
    max,
    got,
    nextAt: nextAt <= total ? nextAt : null,
  };
}

/** 分类完成点已经发给玩家的额外点数。派生值，不另存。 */
export function achievementCategoryBonusPoints(w, cats) {
  const out = { battle: 0, alchemy: 0, talent: 0 };
  for (const cat of cats || achievementCategories(w)) {
    if (!cat.point) continue;
    out[cat.point.kind] += cat.point.got;
  }
  return out;
}

/** 额外点数合计：里程碑（天赋点/战斗点/炼金点）+ 成就自身奖励的战斗/炼金点 + 分类完成点。派生值，不另存。 */
export function achievementBonusPoints(w, cats) {
  const s = achievementState(w);
  const out = { battle: 0, alchemy: 0, talent: 0 };
  for (const m of ACHIEVEMENT_MILESTONES) {
    if (!s.claimed[m.id]) continue;
    const r = m.reward || {};
    out.talent += Number(r.talentPoints) || 0;
    out.battle += Number(r.battlePoints) || 0;
    out.alchemy += Number(r.alchemyPoints) || 0;
  }
  // 2026-12-30 审计：区域/城任务/套装等**普通成就**的奖励里也写着 battlePoints /
  // alchemyPoints（`claimAchievement` 只在回执里写 granted，从不落库），
  // 以前这里只扫里程碑 ⇒ 那些点永远拿不到。现在按已领清单一起派生。
  // （天赋点仍走 workshop.talentBonus 单独记账，这里只补战斗/炼金点。）
  for (const a of allAchievements()) {
    if (!s.claimed[a.id]) continue;
    const r = a.reward || {};
    out.battle += Number(r.battlePoints) || 0;
    out.alchemy += Number(r.alchemyPoints) || 0;
  }
  // 老存档（2026-11-26 之前是 7 档 points_40/100/180/280/380/450/500）：
  // 那几档里发过的战斗点/炼金点不能因为改规则被倒扣。
  // ⚠️ 这里必须**单独遍历 LEGACY_MILESTONE_POINTS**，不能像以前那样在
  // ACHIEVEMENT_MILESTONES 循环里查 legacy —— 50 级里已经没有这些 id 了，
  // 老存档已领的点会凭空消失。
  for (const [id, legacy] of Object.entries(LEGACY_MILESTONE_POINTS)) {
    if (!s.claimed[id]) continue;
    out.battle += Number(legacy.battlePoints) || 0;
    out.alchemy += Number(legacy.alchemyPoints) || 0;
  }
  const cat = achievementCategoryBonusPoints(w, cats);
  out.battle += cat.battle;
  out.alchemy += cat.alchemy;
  return out;
}

// 2026-11-25 之前 ACHIEVEMENT_MILESTONES 里写死的战斗点/炼金点。留档只为
// 「已经领过那几档的老存档不倒扣」——新领的不会再走这里（reward 里已经没有这两个字段）。
const LEGACY_MILESTONE_POINTS = {
  points_40: { battlePoints: 1 },
  points_100: { alchemyPoints: 1 },
  points_280: { battlePoints: 1, alchemyPoints: 1 },
  points_450: { battlePoints: 1, alchemyPoints: 1 },
};
// ⚠️ 2026-11-26 用户 m02005 定的铁律：配方挂在炼金技能树（ALCHEMY_TREE）里的一律不许当奖励。
// 鲸鱼八件里 `gear_charm`（鲸鱼护符）和 `gear_shield`（鲸鱼鳞盾）这两件**同时在技能树里**
// （它们是 DIY 原有件，只是补了 whaleSet 标记，见 alchemy.mjs 的 whaleSet 补标记那段），
// 所以这两座城的「城市全足迹」不再发图纸，改成金币 + 稀有素材；另外六件是
// `achievementOnly` 的专属件（RECIPE_SOURCE 里 source === \"achievement\"），照旧发图纸。
// ⚠️ 这里不能 import progress.mjs（progress 已 import 本模块，会成环），所以这份名单是手写的；
//    改技能树里那两件时要同步这里。
const WHALE_TREE_BLOCKED = new Set(["gear_charm", "gear_shield"]);
export const CAPE_ACHIEVEMENTS = capeCities.flatMap((city) => {
  const places = cityPlacesOf(city.id);
  const spots = AREA_MAPS[city.id]?.spots || [];
  const whale = WHALE_RECIPES.find(([id]) => id === city.id)?.[1];
  // 树里的那两件改发「金币 + 稀有素材」，不给图纸也不给成品。
  const completeReward = whale && !WHALE_TREE_BLOCKED.has(whale)
    ? { recipeId: whale, gold: 100 }
    : { gold: 400, materialId: "magic3", count: 3 };
  return [
    { id: `cape_${city.id}_arrive`, scope: "region", group: REGION.cape, city: city.id, label: `抵达${city.label}`, need: 1, kind: "city", target: city.id, icon: `city-${city.id}-small`, reward: { gold: 30 }, points: ACHIEVEMENT_POINTS.city },
    { id: `cape_${city.id}_places`, scope: "region", group: REGION.cape, city: city.id, label: `${city.label} · 走遍 ${places.length} 处设施`, need: places.length, kind: "places", target: city.id, targets: places.map((p) => p.id), detail: places.map((p) => ({ id: p.id, label: p.label })), icon: "city-library", reward: { gold: 80 }, points: ACHIEVEMENT_POINTS.places },
    { id: `cape_${city.id}_spots`, scope: "region", group: REGION.cape, city: city.id, label: `${city.label} · 走访 ${spots.length} 个采集点`, need: spots.length, kind: "spots", target: city.id, targets: spots.map((p) => p.id), detail: spots.map((p) => ({ id: p.id, label: PLACES.find((x) => x.id === p.id)?.label || p.id })), icon: "place-forest", reward: { gold: 120 }, points: ACHIEVEMENT_POINTS.spots },
    { id: `cape_${city.id}_complete`, scope: "region", group: REGION.cape, city: city.id, label: `${city.label} · 城市全足迹`, need: 3, kind: "cityComplete", target: city.id, icon: "world-map-small", reward: completeReward, points: 10 },
  ];
});
// ── 特产收藏 & 街坊的事（2026-11-24 用户 m01580）───────────────────
//
// 用户原话：「获取全部的特产配方并且做出成品，可以获得一个收藏品或者一个新配方
// （需要实用的装备或者给炼金技能点）」。
// ⇒ 38 件商店特产小物（curio，RECIPE_SOURCE 里 source === "shop" 的那一批）
//    每样都亲手做出来，成就给「拾遗宝匣」图纸 + 炼金点 —— 装备走实用向（trinket 防御），
//    点数走成长向，两边都占上，符合用户「实用的装备或者给炼金技能点」二选一的原话。
//
// ⚠️ 这份名单必须与 RECIPE_SOURCE 里 source === "shop" 的 curio 完全一致，
//    _probe_by_lead_achcap.mjs 会现算并比对；加/删商店特产时两边一起改。
export const SHOP_TREASURE_RECIPES = [
  // 一阶 18 件
  "curio_bell", "curio_candle", "curio_ink", "curio_toy", "curio_mobile", "curio_box",
  "curio_drum", "curio_mobile2", "curio_egg", "curio_wing", "curio_coral", "curio_seashell",
  "curio_driftwood", "curio_featherpen", "curio_pressedflower", "curio_teacup", "curio_winchime", "curio_gomoku",
  // 二阶 15 件
  "curio_lens", "curio_orb", "curio_bonepipe", "curio_eggcup", "curio_gembox", "curio_inkstone",
  "curio_woolbag", "curio_glass", "curio_lantern_mini", "curio_birdnest", "curio_sandglass",
  "curio_starmap_mini", "curio_coralknife", "curio_soiljar", "curio_ribbon",
  // 三阶 5 件
  "curio_orb2", "curio_teapot", "curio_puppet", "curio_clockwork_fish", "curio_glassflower",
];

// 每城 10 条随机任务做完给一条成就（用户 18:36 原话「某个城镇固定有那10个随机任务做完就没了
// （额外加一个成就）」）。目标名单由 tasks.mjs 的随机任务 id 规则定死：rand_<city>_01..10。
const TASK_CITY_IDS = ["salin", "frostgate", "mirror", "hollow", "redcliff", "mosstone", "amberhold2", "deercreek"];
// 2026-11-26 用户 m00186「这种成就你应该放到南方海角吧」：
// 原来挂在「旅行」分类里、scope=global、且带 name/level ⇒ 被 achievementCategories
// 当成一条单档阶梯线，旅行详情页里就冒出八行「萨林 · 街坊的事 / 0/1」，
// 看着像跟旅行线并列的东西。其实它是**按城**的足迹成就，跟抵达/设施/采集点/
// 城市全足迹那四条是一伙的，所以挂到南方海角、带上 city，落到对应城的小标题下面。
// name/level/unit 一并去掉 —— 这三个字段是「阶梯线」专用标记，留着就还会被归成线。
export const CITY_TASK_ACHIEVEMENTS = TASK_CITY_IDS.map((id) => ({
  id: `task_${id}_all`,
  scope: "region",
  group: REGION.cape,
  city: id,
  icon: `city-${id}-small`,
  // 地区详情页每座城已经有小标题（城名），这行里就不用再重复一遍城名。
  label: `街坊的事 · 了结本地 10 件零碎事`,
  need: 10,
  kind: "taskCity",
  target: id,
  targets: Array.from({ length: 10 }, (_, i) => `rand_${id}_${String(i + 1).padStart(2, "0")}`),
  reward: { gold: 400, alchemyPoints: 1 },
  points: 10,
}));

const SKYSHIP_RECIPES = ["ship_core4", "ship_balloon4", "ship_keel4", "ship_sail4", "ship_prop4", "ship_helm4", "ship_anchor4", "ship_lamp4"];
/** 新区域（玛拉利亚 / 浮空群岛）的每城四条足迹成就：抵达 / 设施 / 采集点 / 全足迹。 */
function newRegionFootprint(nationId) {
  const nation = NATIONS.find((n) => n.id === nationId);
  if (!nation) return [];
  // 组名沿用已有成就的写法（学园那几条写的是「玛拉利亚」而不是国名「马纳利亚」）
  const groupLabel = nationId === "manalia" ? "玛拉利亚" : nation.label;
  return nation.cities.flatMap((city) => {
    const places = cityPlacesOf(city.id);
    const spots = AREA_MAPS[city.id]?.spots || [];
    // 学园城 / 云港 早就有专门的「抵达」成就（acad_arrive / sky_arrive，带图纸奖励），
    // 别再生成一条重复的「抵达」。
    // （不能在这里读 REGION_ACHIEVEMENTS —— 它正由下面这个数组字面量初始化，会 TDZ 报错）
    const alreadyHasArrive = city.id === "manaliaacad" || city.id === "skyport";
    return [
      ...(alreadyHasArrive ? [] : [{ id: `${nationId}_${city.id}_arrive`, scope: "region", group: groupLabel, city: city.id, label: `抵达${city.label}`, need: 1, kind: "city", target: city.id, icon: `city-${city.id}-small`, reward: { gold: 50 }, points: ACHIEVEMENT_POINTS.city }]),
      { id: `${nationId}_${city.id}_places`, scope: "region", group: groupLabel, city: city.id, label: `${city.label} · 走遍 ${places.length} 处设施`, need: places.length, kind: "places", target: city.id, targets: places.map((p) => p.id), detail: places.map((p) => ({ id: p.id, label: p.label })), icon: "city-library", reward: { gold: 100 }, points: ACHIEVEMENT_POINTS.places },
      { id: `${nationId}_${city.id}_spots`, scope: "region", group: groupLabel, city: city.id, label: `${city.label} · 走访 ${spots.length} 个采集点`, need: spots.length, kind: "spots", target: city.id, targets: spots.map((p) => p.id), detail: spots.map((p) => ({ id: p.id, label: PLACES.find((x) => x.id === p.id)?.label || p.id })), icon: "place-forest", reward: { gold: 150 }, points: ACHIEVEMENT_POINTS.spots },
      { id: `${nationId}_${city.id}_complete`, scope: "region", group: groupLabel, city: city.id, label: `${city.label} · 城市全足迹`, need: 3, kind: "cityComplete", target: city.id, icon: "world-map-small", reward: { gold: 300, alchemyPoints: 1 }, points: 10 },
    ];
  });
}
export const REGION_ACHIEVEMENTS = [
  { id: "cape_complete", scope: "region", group: REGION.cape, label: `${REGION.cape} · 八城全足迹`, icon: "world-map-small", need: capeCities.length * 4, kind: "regionComplete", target: "cape", reward: { gold: 3000 }, points: ACHIEVEMENT_POINTS.region },
  { id: "whale_set", scope: "region", group: REGION.cape, label: "鲸鱼之歌 · 亲手制成八件套", icon: "good-gear_whale_armor", need: WHALE_RECIPES.length, kind: "craftedSet", targets: WHALE_RECIPES.map(([, id]) => id), reward: { gold: 5000 }, points: 40 },
  // 2026-12-03（用户 m05725 / m03419）玛拉利亚 & 浮空群岛的套装成就。
  // 图纸由「抵达」发（一次 5~6 张，走新增的 reward.recipeIds），套装成就只发钱与炼金点，
  // 和鲸鱼套同一形态（craftedSet）。学园城 / 云港还没开放，所以现在显示 0/1，等建城后自然解锁。
  {
    id: "acad_arrive", scope: "region", group: "玛拉利亚",
    label: "学园入学 · 抵达马纳利亚学园城", icon: "world-map-small",
    city: "manaliaacad", need: 1, kind: "city", target: "manaliaacad",
    reward: { gold: 200, recipeIds: ["gear_acad_cap", "gear_acad_coat", "gear_acad_skirt", "gear_acad_shoes", "gear_acad_badge"] },
    points: 10,
  },
  {
    id: "acad_uniform", scope: "region", group: "玛拉利亚",
    label: "学园校服 · 亲手制成五件套", icon: "good-gear_sword",
    need: 5, kind: "craftedSet",
    targets: ["gear_acad_cap", "gear_acad_coat", "gear_acad_skirt", "gear_acad_shoes", "gear_acad_badge"],
    reward: { gold: 3000, alchemyPoints: 2 }, points: 30,
  },
  {
    id: "sky_arrive", scope: "region", group: "浮空群岛",
    label: "云港抵达 · 落上第一块浮岛", icon: "world-map-small",
    city: "skyport", need: 1, kind: "city", target: "skyport",
    reward: { gold: 200, recipeIds: ["gear_sky_visor", "gear_sky_cloak", "gear_sky_gloves", "gear_sky_boots", "gear_sky_belt", "gear_sky_whistle"] },
    points: 10,
  },
  {
    id: "sky_set", scope: "region", group: "浮空群岛",
    label: "天空系列 · 亲手制成六件套", icon: "good-gear_travelboots",
    need: 6, kind: "craftedSet",
    targets: ["gear_sky_visor", "gear_sky_cloak", "gear_sky_gloves", "gear_sky_boots", "gear_sky_belt", "gear_sky_whistle"],
    reward: { gold: 4000, alchemyPoints: 2 }, points: 35,
  },
  // ── 2026-12-26：玛拉利亚 6 城 + 浮空群岛 7 城的足迹成就（与南方海角同形：抵达/设施/采集点/全足迹）──
  ...newRegionFootprint("manalia"),
  ...newRegionFootprint("skyisle"),
  // 两个新区域的全区域成就
  { id: "manalia_complete", scope: "region", group: "玛拉利亚", label: "玛拉利亚 · 全境足迹", icon: "world-map-small", need: 4 * (NATIONS.find((n) => n.id === "manalia")?.cities.length || 0), kind: "regionComplete", target: "manalia", reward: { gold: 2000 }, points: ACHIEVEMENT_POINTS.region },
  { id: "skyisle_complete", scope: "region", group: "浮空群岛", label: "浮空群岛 · 全境足迹", icon: "world-map-small", need: 4 * (NATIONS.find((n) => n.id === "skyisle")?.cities.length || 0), kind: "regionComplete", target: "skyisle", reward: { gold: 2000 }, points: ACHIEVEMENT_POINTS.region },
  { id: "airship_complete", scope: "region", group: "浮空群岛", label: "飞空艇匠人 · 亲手制成八件飞空艇部件", icon: "good-ship_core4", need: SKYSHIP_RECIPES.length, kind: "craftedSet", targets: SKYSHIP_RECIPES, reward: { gold: 4000, alchemyPoints: 1 }, points: 40 },
  // 38 件商店特产全做成 → 拾遗宝匣（用户 m01580）
  { id: "treasure_set", scope: "global", group: "炼金", name: "特产收藏", level: 1, unit: "件", icon: "good-gear_treasure_box", label: "特产收藏 · 把 38 件小物各做一件", need: SHOP_TREASURE_RECIPES.length, kind: "craftedSet", targets: SHOP_TREASURE_RECIPES, reward: { gold: 6000, recipeId: "gear_treasure_box", alchemyPoints: 2 }, points: 40 },
  ...CITY_TASK_ACHIEVEMENTS,
];

export function footprintProgress(w, a) {
  const s = achievementState(w);
  const has = (kind, id) => !!s.footprints[kind]?.[id];
  if (a.kind === "city") return has("cities", a.target) ? 1 : 0;
  if (a.kind === "places") return a.targets.filter((id) => has("places", `${a.target}:${id}`)).length;
  if (a.kind === "spots") return a.targets.filter((id) => has("spots", id)).length;
  return 0;
}

// ── 收藏（2026-11-26 用户 m01240 第 4 条）──────────────────
//
// 用户原话：「制造过，或者直接买到，任务给都算」
// ⇒ 收录判定 = 炼过 ∪ 学过（配方即代表会做）∪ 商店买过 ∪ 集市买过 ∪ 任务/委托给过，
//    再看当前是否还持有。**卖掉不扣分** —— 这是「图鉴」不是「库存」。
// 分类按 `recipe(id)[2]` 走 potion/gear/scroll/curio；gear 里 slot=tool 的算工具，
// slot=alchemy 的算炼金装备（用户 m01240 第 6 条：装备与炼金装备分开计）。
// ⚡ 2026-11-26 性能：`progressOf` 对每条收藏成就都调一次本函数（6 条 × 多个面板），
// 每次都要遍历 6 个来源再对每个 id 调 `recipe()` / `material()`，实测占 2.4 s 里的一大半。
// 用同样的廉价指纹短路：来源账目没变化就直接复用上次算好的集合。
const __collectCache = new WeakMap();
// 炼金五类（用户 m02676 第 3 条「装备，工具，药水，食物，炼金装备按照这样分类」）：
// 食物这一档虽然 recipe category 也是 potion，但 effect 里带 hunger 的一律算食物，
// 不要再让「能吃的」混进药水那条线。
export function recipeCategoryOf(id) {
  const r = recipe(id);
  if (!r) return "";
  const cat = r[2];
  const effect = r[5] || {};
  if (cat === "potion") return effect.hunger != null ? "food" : "potion";
  if (cat === "gear") {
    if (effect.slot === "tool") return "tool";
    if (effect.slot === "alchemy") return "alchemyGear";
    return "gear";
  }
  return "";
}

export function collectSetOf(w) {
  const ws = w.workshop || {};
  const fingerprint = [
    Object.keys(ws.crafted || {}).length,
    (ws.known || []).length,
    Object.keys(ws.shopBought || {}).length,
    Object.keys(ws.stallBought || {}).length,
    (ws.claimHistory || []).length,
    (ws.goods || []).length,
    Object.keys(ws.gained || {}).length,
  ].join("|");
  const memo = __collectCache.get(w);
  if (memo && memo.fingerprint === fingerprint) return memo.value;
  const value = computeCollectSet(w, ws);
  __collectCache.set(w, { fingerprint, value });
  return value;
}

function computeCollectSet(w, ws) {
  const out = { potion: new Set(), gear: new Set(), curio: new Set(), scroll: new Set(), tool: new Set(), material: new Set() };
  const addRecipe = (id) => {
    const r = recipe(id);
    if (!r) return;
    const cat = r[2];
    if (cat === "gear") {
      const slot = r[5]?.slot;
      if (slot === "tool") out.tool.add(id);
      else if (slot === "alchemy") out.gear.add(id); // 炼金装备并入「收录装备」，见第 6 条
      else out.gear.add(id);
    } else if (cat === "potion") out.potion.add(id);
    else if (cat === "curio") out.curio.add(id);
    else if (cat === "scroll") out.scroll.add(id);
  };
  // 1) 炼过（含炼成次数为 0 的键，说明做过）
  for (const [id, n] of Object.entries(ws.crafted || {})) if (Number(n) > 0) addRecipe(id);
  // 2) 学过配方 = 会做
  for (const id of ws.known || []) addRecipe(id);
  // 3) 商店买过（`gear:` / `recipe:` / `book:` 前缀）
  for (const key of Object.keys(ws.shopBought || {})) {
    const [kind, id] = String(key).split(":");
    if (kind === "gear" || kind === "recipe" || kind === "book") addRecipe(id);
  }
  // 4) 集市买过（`stall:craft:<id>` 是成品，可计收藏）
  for (const key of Object.keys(ws.stallBought || {})) {
    const parts = String(key).split(":");
    if (parts[0] === "stall" && parts[1] === "craft") addRecipe(parts[2]);
  }
  // 5) 任务/委托给过（claimHistory 里的成品）
  for (const h of ws.claimHistory || []) if (h?.recipeId) addRecipe(h.recipeId);
  // 6) 当前持有
  for (const g of Array.isArray(ws.goods) ? ws.goods : []) if (g?.recipeId) addRecipe(g.recipeId);
  // 素材按「采到过」（gained 的键）
  for (const id of Object.keys(ws.gained || {})) if (material(id)) out.material.add(id);
  return out;
}

// 2027-01-02 性能修复：achievementPanel / achievementSummary / achievementPoints 在一轮里
// 会对每个成就（含组合成就的递归 progressOf）调几千上万次 progressOf；
// 原来 progressOf 第一行就调 syncCounters(w)，每次都重建 23 项指纹字符串并跑 Object.values
// 求和，导致单次 publicWorld 光成就计数就花 50~80ms。
// 现在同一轮「非 bump 写入」期间用 __inBatch 跳过重复 syncCounters；真正写入属性值（bump）前会清标记。
const __syncedBatch = new WeakSet();
const ensureCountersSynced = (w) => {
  if (__syncedBatch.has(w)) return;
  syncCounters(w);
  __syncedBatch.add(w);
};
const clearCountersBatch = (w) => { __syncedBatch.delete(w); };

export const progressOf = (w, a) => {
  ensureCountersSynced(w);
  const s = achievementState(w);
  if (a.kind === "cityComplete") {
    // 2026-12-26：按「这条成就自己所在组的城市四条」取，别再写死 cape_ 前缀 ——
    // 玛拉利亚 / 浮空群岛也走同一套四件套（抵达/设施/采集点/全足迹）。
    const ownList = a.id.startsWith("cape_") ? CAPE_ACHIEVEMENTS : REGION_ACHIEVEMENTS;
    return ["arrive", "places", "spots"].filter((suffix) => {
      const own = ownList.find((x) => x.city === a.target && x.kind === ({ arrive: "city", places: "places", spots: "spots" }[suffix]));
      return own && progressOf(w, own) >= own.need;
    }).length;
  }
  if (a.kind === "regionComplete") {
    if (a.target === "cape") return CAPE_ACHIEVEMENTS.filter((x) => doneOf(w, x)).length;
    const list = REGION_ACHIEVEMENTS.filter((x) => x.group === a.group && x.city);
    return list.filter((x) => doneOf(w, x)).length;
  }
  if (a.kind === "craftedSet") return a.targets.filter((id) => (Number(w.workshop?.crafted?.[id]) || 0) > 0).length;
  if (a.kind === "taskCity") return a.targets.filter((id) => !!(w.tasks?.done?.[id])).length;
  if (a.kind) return Math.min(a.need, footprintProgress(w, a));
  // 采集/旅行里靠足迹的线：直接数 `footprints[kind]` 的键数
  if (a.footprint) return Math.min(a.need, Object.keys(s.footprints[a.footprint] || {}).length);
  // 收藏线：数图鉴集合大小
  if (a.collect) return Math.min(a.need, (collectSetOf(w)[a.collect] || new Set()).size);
  // 任务完成：按真正交付过的条数算（w.tasks.done 只增不减，比 claimHistory 被截断更稳）。
  if (a.taskDone) return Math.min(a.need, Object.keys(w.tasks?.done || {}).length);
  if (a.craft) {
    let n = 0;
    for (const [id, count] of Object.entries(w.workshop?.crafted || {})) {
      if (count > 0 && recipeCategoryOf(id) === a.craft) n += Number(count) || 0;
    }
    return Math.min(a.need, n);
  }
  return Math.max(0, Math.min(a.need, Math.floor(Number(s.counters[a.key]) || 0)));
};
export const doneOf = (w, a) => progressOf(w, a) >= a.need;
export const allAchievements = () => [...ACHIEVEMENTS.map((a) => ({ ...a, scope: "global", points: ACHIEVEMENT_POINTS.global })), ...CAPE_ACHIEVEMENTS, ...REGION_ACHIEVEMENTS];
/** 成就点按达成发，不要求先领奖；里程碑也不挤占城市图纸。 */
export const achievementPoints = (w) => allAchievements().filter((a) => doneOf(w, a)).reduce((n, a) => n + (a.points || 0), 0);

// 奖励的中文说法（前端直接显示，不要让它去猜 id → 名字）。
// 素材名/配方名都从 alchemy.mjs 取真值，取不到就退回 id，绝不显示 undefined。
export function rewardText(r = {}) {
  const out = [];
  if (r.gold) out.push(`${r.gold} 金币`);
  if (r.materialId) {
    const m = material(r.materialId);
    out.push(`${m ? m[1] : r.materialId} ×${r.count || 1}`);
  }
  if (r.recipeId) {
    const rc = recipe(r.recipeId);
    out.push(`图纸「${rc ? rc[1] : r.recipeId}」`);
  }
  if (Array.isArray(r.recipeIds) && r.recipeIds.length) {
    out.push(`图纸 ${r.recipeIds.length} 张`);
  }
  // 里程碑的实物奖励：直接给成品，文案不能写「图纸」（用户 m01869 明确否掉图纸）。
  // 用户 m03140「药水可以一次给 x5 下次给 x10」⇒ 数量必须显式写出来，×1 也不能省。
  if (r.itemRecipeId) {
    const rc = recipe(r.itemRecipeId);
    out.push(`「${rc ? rc[1] : r.itemRecipeId}」×${Math.max(1, Number(r.count) || 1)}`);
  }
  // 2026-11-24 用户 m04487「可以是额外的技能/炼金点数/还可以是天赋点数」
  if (r.battlePoints) out.push(`战斗点 +${r.battlePoints}`);
  if (r.alchemyPoints) out.push(`炼金点 +${r.alchemyPoints}`);
  if (r.talentPoints) out.push(`天赋点 +${r.talentPoints}`);
  return out.join(" · ") || "无奖励";
}

export function achievementPanel(w) {
  syncCounters(w);
  const s = achievementState(w);
  return allAchievements().map((a) => {
    const progress = progressOf(w, a);
    const missing = a.targets?.filter((id) => a.kind === "places" ? !s.footprints.places[`${a.target}:${id}`] : a.kind === "spots" ? !s.footprints.spots[id] : a.kind === "craftedSet" ? !(Number(w.workshop?.crafted?.[id]) > 0) : a.kind === "taskCity" ? !w.tasks?.done?.[id] : false) || [];
    return {
      id: a.id,
      group: a.group,
      scope: a.scope || "global",
      city: a.city || null,
      label: a.label,
      // kind 要透出来：前端 / 汇总要按类别区分「足迹档」和「生活档（街坊的事）」，
      // 少了它就只能靠 id 前缀猜（2026-11-26 地区卡五档/32 对不上就是栽在这）。
      kind: a.kind || null,
      name: a.name || null,
      unit: a.unit || null,
      icon: a.icon || "",
      level: a.level || null,
      maxLevel: a.maxLevel || null,
      need: a.need,
      progress,
      reward: a.reward,
      rewardText: rewardText(a.reward),
      points: a.points || 0,
      missing,
      detail: a.detail?.map((d) => ({ ...d, done: !missing.includes(d.id) })) || [],
      claimed: !!s.claimed[a.id],
      claimable: !s.claimed[a.id] && progress >= a.need,
      at: s.claimed[a.id] || null,
    };
  });
}

/**
 * 四分类总览（2026-11-24 用户 m04487「界面有个总览，然后点击图标进入采集/炼金/战斗/旅行
 * 4 个分类，每个分类上面显示获取成就数量和总数量」）。
 *
 * 每条阶梯线额外给 `next`：下一档的门槛与奖励预览 —— 用户点名要「需要知道奖励预览，
 * Lv1/2/3 累计点数奖励是什么」，所以连三条档位的 preview 一起给出来。
 */
export function achievementCategories(w) {
  const list = achievementPanel(w);
  const globalList = list.filter((a) => (a.scope || "global") === "global");
  return ACHIEVEMENT_CATEGORIES.map((meta) => {
    // 「区域」这一类的条目是 scope:"region"（南方海角八城 + 街坊 + 全区域 + 鲸鱼套），
    // 2026-11-26 六分类之后它就是一张独立的分类卡，不能再只算 global 那批（否则 0/0）。
    const own = meta.cat === "区域" ? list.filter((a) => a.scope === "region") : globalList.filter((a) => a.group === meta.cat);
    const done = own.filter((a) => a.progress >= a.need);
    const claimed = own.filter((a) => a.claimed);
    // 按阶梯线归组：Lv.1~Lv.7 摆在一起，界面才能画成一条线。
    const lines = [];
    for (const a of own) {
      if (!a.name) continue;
      let line = lines.find((x) => x.name === a.name);
      if (!line) lines.push((line = { name: a.name, unit: a.unit, cat: meta.cat, icon: a.icon || "", levels: [] }));
      line.levels.push({
        id: a.id,
        level: a.level,
        need: a.need,
        progress: a.progress,
        rewardText: a.rewardText,
        // 2026-11-24 用户 m04487「需要知道奖励预览，Lv1/2/3 累计点数奖励是什么」
        // ⇒ 格子上直接标金币数，不用悬停也不用点开。
        gold: Number(a.reward?.gold) || 0,
        extra: (a.reward?.itemRecipeId ? "实物" : a.reward?.recipeId ? "图纸" : "") + (a.reward?.materialId ? "素材" : ""),
        points: a.points,
        claimed: a.claimed,
        claimable: a.claimable,
      });
    }
    for (const line of lines) {
      line.levels.sort((x, y) => x.level - y.level);
      const cleared = line.levels.filter((x) => x.progress >= x.need).length;
      line.cleared = cleared;
      line.maxLevel = line.levels.length;
      line.finished = cleared >= line.levels.length;
      // 2026-11-26 用户 m02676 第 1 条：每条子分支也要有自己的等级，不能只有总等级。
      // 达成点数取「已过门槛的档数」，已达级数就是 cleared；奖励领取另看 claimed，不混。
      line.level = cleared;
      line.pointTotal = line.levels.reduce((n, lv) => n + (lv.points || 0), 0);
      line.pointCleared = line.levels.filter((x) => x.progress >= x.need).reduce((n, lv) => n + (lv.points || 0), 0);
      const next = line.levels.find((x) => x.progress < x.need) || null;
      line.next = next ? { level: next.level, need: next.need, progress: next.progress, rewardText: next.rewardText, points: next.points } : null;
    }
    return {
      cat: meta.cat,
      icon: meta.icon,
      desc: meta.desc,
      total: own.length,
      done: done.length,
      claimed: claimed.length,
      claimable: own.filter((a) => a.claimable).length,
      points: own.filter((a) => a.progress >= a.need).reduce((n, a) => n + (a.points || 0), 0),
      // 分类等级 = 这个分类下各条线达成的总档位，不设固定总数。
      // 以后加线/加档，分子和分母都会跟着走，不写死 50/500。
      level: lines.reduce((n, line) => n + line.cleared, 0),
      maxLevel: lines.reduce((n, line) => n + line.maxLevel, 0),
      pointTotal: lines.reduce((n, line) => n + line.pointTotal, 0),
      // 2026-11-25 用户 m02547：这一类「完成 N 条成就」就能拿到技能点/炼金点，
      // 前端拿这个字段在分类卡上画「已完成 X 条 · 下一档 Y 条给 1 点」。
      point: categoryPointOf({ cat: meta.cat, total: own.length }, done.length),
      lines,
    };
  });
}

// 区域入口（用户 m02676 第 2 条）：先选区域，再进该区域的成就页。
// 只有已经开放的区域能点进去；玛拉利亚等未开放的明确标「未开放」，不可进入。
// 用户 m03240：「目前只有一个区域，目前只有玛拉利亚和浮空群岛，其他都不要，不要再显示了」
// ⇒ 只留三项：南方海角（已开放）/ 玛拉利亚 / 浮空群岛（都还没开放，标灰不能点）。
// 其他尚未规划的国家或学院一律不出现 —— 以后真做了再加回来。
// ⚠️ 南方海角的 id 必须是 "cape"（不是 nation 的 "tristain"）：前端 achRegion 默认值就是 "cape"，
// 点这颗按钮后要能继续进同一页；写成 tristain 会让判断失配、整页空白（m03240 图3 就是这个 bug）。
const REGION_ENTRIES = [
  { id: "cape", name: REGION.cape, open: true },
  { id: "manalia", name: "玛拉利亚", open: true },
  { id: "skyisle", name: "浮空群岛", open: true },
];
export function achievementRegions() {
  return REGION_ENTRIES.map((r) => {
    const n = NATIONS.find((x) => x.id === r.id);
    return { ...r, cities: n ? n.cities.length : 0 };
  });
}

// 成就总览：四分类 + 地区 + 累计点里程碑，老前端仍能读原来的平铺数组。
export function achievementSummary(w) {
  const list = achievementPanel(w);
  const points = achievementPoints(w);
  // 分类卡要算「完成 N 条给一点」，同一个数组给 bonus 复用，别让它重算两遍
  // （achievementCategories 会跑一遍 achievementPanel + 全部条目）。
  const categories = achievementCategories(w);
  const bonus = achievementBonusPoints(w, categories);
  return {
    total: list.length,
    claimed: list.filter((x) => x.claimed).length,
    claimable: list.filter((x) => x.claimable).length,
    points,
    cap: ACHIEVEMENT_POINT_CAP,
    bonus,
    categories,
    regionList: achievementRegions(),
    // 50 级里程碑（2026-11-26 m00426）。前端只渲染「当前这一级」，
    // 所以这里额外吐三个数：已达等级 / 顶格分 / 已领级数。
    milestoneLevel: ACHIEVEMENT_MILESTONES.filter((m) => points >= m.need).length,
    milestoneTop: ACHIEVEMENT_MILESTONE_TOP,
    milestoneClaimed: ACHIEVEMENT_MILESTONES.filter((m) => achievementState(w).claimed[m.id]).length,
    milestoneTotal: ACHIEVEMENT_MILESTONES.length,
    nextMilestone: ACHIEVEMENT_MILESTONES.find((m) => points < m.need) || null,
    // 只给**一条**：有攒着没领的就给最早那一条（领完刷新自动出下一条），
    // 没有可领的就给下一级的进度预告。用户 m00426 原话「不要全部列出来」。
    milestoneQueue: (() => {
      const s2 = achievementState(w);
      const due = ACHIEVEMENT_MILESTONES.find((m) => points >= m.need && !s2.claimed[m.id]);
      const next = ACHIEVEMENT_MILESTONES.find((m) => points < m.need) || null;
      const pick = due || next;
      if (!pick) return [];
      return [
        {
          ...pick,
          // 上一级的门槛：前端画「本级内进度条」要用（本级区间 = prevNeed → need）。
          prevNeed: (ACHIEVEMENT_MILESTONES[pick.level - 2] || {}).need || 0,
          rewardText: rewardText(pick.reward),
          claimed: !!s2.claimed[pick.id],
          claimable: !s2.claimed[pick.id] && points >= pick.need,
        },
      ];
    })(),
    milestones: ACHIEVEMENT_MILESTONES.map((m) => ({ ...m, rewardText: rewardText(m.reward), claimed: !!achievementState(w).claimed[m.id], claimable: !achievementState(w).claimed[m.id] && points >= m.need })),
    groups: ACHIEVEMENT_GROUPS.map((name) => {
      const own = list.filter((x) => x.group === name && (x.scope || "global") === "global");
      return {
        name,
        total: own.length,
        claimed: own.filter((x) => x.claimed).length,
        claimable: own.filter((x) => x.claimable).length,
      };
    }),
    // 2026-12-26：三个地区都进 regions（以前只给 cape，前端点玛拉利亚/浮空群岛会空白）。
    regions: REGION_ENTRIES.map((e) => e.name).map((name) => {
      const own = list.filter((x) => x.group === name);
      const entry = REGION_ENTRIES.find((r) => r.name === name);
      // 足迹档 / 生活档分开数（2026-11-26 m00186 之后追加的「街坊的事」属于生活档）：
      // cape_complete（八城全足迹）的 need 只按足迹 4 档 × 8 城算，所以地区卡的
      // 「八城各 N 档」必须只数足迹，否则 5 档 / 32 两个数字互相打脸。
      const isFootprint = (x) => x.kind !== "taskCity";
      return {
        id: entry?.id || "cape",
        name,
        open: entry?.open === true,
        total: own.length,
        claimed: own.filter((x) => x.claimed).length,
        claimable: own.filter((x) => x.claimable).length,
        cities: CITY_IDS.map((id) => {
          const mine = own.filter((x) => x.city === id);
          return {
            id,
            label: cityInfo(id)?.name || id,
            total: mine.length,
            footprint: mine.filter(isFootprint).length,
            claimed: mine.filter((x) => x.claimed).length,
          };
        }),
      };
    }),
  };
}

export function claimAchievement(w, id, now, events) {
  syncCounters(w);
  const s = achievementState(w);
  const points = achievementPoints(w);
  const milestone = ACHIEVEMENT_MILESTONES.find((x) => x.id === id);
  const a = allAchievements().find((x) => x.id === id);
  if (!a && !milestone) throw Error("没有这个成就");
  if (s.claimed[id]) throw Error("这个成就奖励已经领过了");
  const progress = milestone ? points : progressOf(w, a);
  if (progress < (milestone || a).need) throw Error(`还差 ${(milestone || a).need - progress} 才能领取`);

  const r = (milestone || a).reward || {};
  const granted = {};
  let gold = Number(r.gold) || 0;

  // 配方奖励：没学过就给配方，学过就折金币（沿用 v1 的 60 金）。
  // 老存档缺 known / learnedAt 时补一下 —— 这里不能 import workshop.ensure()：
  // workshop.mjs 已经 import 了本模块，反过来引会转成循环依赖。
  if (r.recipeId) {
    if (!recipe(r.recipeId)) throw Error("成就奖励配方不存在");
    const ws = w.workshop;
    if (!Array.isArray(ws.known)) ws.known = [];
    if (!ws.learnedAt || typeof ws.learnedAt !== "object") ws.learnedAt = {};
    if (!ws.known.includes(r.recipeId)) {
      ws.known.push(r.recipeId);
      ws.learnedAt[r.recipeId] = now;
      granted.recipeId = r.recipeId;
      granted.recipeLabel = recipe(r.recipeId)?.[1] || r.recipeId;
    } else {
      gold += 60;
      granted.duplicateRecipeGold = 60;
    }
  }

  // 2026-12-03（用户 m05725）：一次发多张图纸 —— 校服套 5 件 / 天空系列 6 件。
  // 沿用单个 recipeId 的口径：没学过就进 known，学过就折 60 金。
  if (Array.isArray(r.recipeIds) && r.recipeIds.length) {
    const ws = w.workshop;
    if (!Array.isArray(ws.known)) ws.known = [];
    if (!ws.learnedAt || typeof ws.learnedAt !== "object") ws.learnedAt = {};
    const got = [];
    for (const rid of r.recipeIds) {
      if (!recipe(rid)) throw Error("成就奖励配方不存在");
      if (!ws.known.includes(rid)) {
        ws.known.push(rid);
        ws.learnedAt[rid] = now;
        got.push(rid);
      } else {
        gold += 60;
      }
    }
    if (got.length) {
      granted.recipeIds = got;
      granted.recipeLabels = got.map((rid) => recipe(rid)?.[1] || rid);
    }
  }

  // 素材奖励：装不下就折金币（不让「背包满了」把成就卡死）。
  if (r.materialId) {
    if (!material(r.materialId)) throw Error("成就奖励素材不存在");
    if (!w.workshop.materials || typeof w.workshop.materials !== "object") w.workshop.materials = {};
    const has = Number(w.workshop.materials[r.materialId]) || 0;
    const room = Math.max(0, 99 - has);
    const give = Math.min(room, Number(r.count) || 0);
    if (give > 0) {
      w.workshop.materials[r.materialId] = has + give;
      // 2026-12-28 v2：成就奖励的素材也记入「累计到手」（任务链备料门槛认 gained）。
      if (!w.workshop.gained || typeof w.workshop.gained !== "object") w.workshop.gained = {};
      w.workshop.gained[r.materialId] = (Number(w.workshop.gained[r.materialId]) || 0) + give;
      granted.materialId = r.materialId;
      granted.count = give;
    }
    const short = (Number(r.count) || 0) - give;
    if (short > 0) {
      gold += short * 12;
      granted.materialOverflowGold = short * 12;
    }
  }

  // 实物奖励（2026-11-26 用户 m01869「技能点的图纸你怎么能放到奖励」）：
  // 里程碑发的是**真成品**，直接进背包，不是图纸、也不是「让你去学」。
  // 2026-11-27 用户 m03140 追加：「药水可以一次给 x5 下次给 x10」⇒ 支持 `count`，一次给多件。
  // 这里不能 import workshop.makeGood（workshop 已 import 本模块，会成环），
  // 所以按 makeGood 的字段结构就地生成「成就特供」成品：
  // 品质固定「精品」(score 82)，比随手炼的稳一点，又不到完美。
  if (r.itemRecipeId) {
    const rc = recipe(r.itemRecipeId);
    if (!rc) throw Error("成就奖励物品不存在");
    if (!w.workshop || typeof w.workshop !== "object") w.workshop = {};
    const ws = w.workshop;
    if (!Array.isArray(ws.goods)) ws.goods = [];
    const score = 82;
    const q = qualityOf(score);
    const n = Math.max(1, Math.min(99, Number(r.count) || 1));
    for (let i = 0; i < n; i += 1) {
      ws.goods.push({
        uid: randomUUID(),
        recipeId: r.itemRecipeId,
        label: rc[1],
        baseLabel: rc[1],
        category: rc[2],
        score,
        quality: q.key,
        qualityLabel: q.label,
        value: priceOf(rc[4], score),
        tint: null,
        price: null,
        craftedAt: now,
        fromAchievement: true, // 详情页可以据此标「成就特供」
      });
    }
    granted.itemRecipeId = r.itemRecipeId;
    granted.itemLabel = rc[1];
    granted.itemCount = n;
  }

  if (gold > 0) {
    w.workshop.gold = (Number(w.workshop.gold) || 0) + gold;
    granted.gold = gold;
  }
  // 2026-11-24 用户 m04487「总成就的点数奖励…可以是额外的技能/炼金点数/还可以是天赋点数」
  // ⇒ 天赋点写进 workshop.talentBonus（talents.mjs 早就在算 bonusPoints，字段一直留着恒 0）；
  //    战斗点/炼金点不另存，由 achievementBonusPoints(w) 从已领里程碑派生（见 progress.mjs）。
  //    这样洗点、读档都不会把「已经拿到的点」丢掉，也不会重复发。
  if (Number(r.talentPoints) > 0) {
    const ws = w.workshop;
    ws.talentBonus = (Number(ws.talentBonus) || 0) + Number(r.talentPoints);
    granted.talentPoints = Number(r.talentPoints);
  }
  if (Number(r.battlePoints) > 0) granted.battlePoints = Number(r.battlePoints);
  if (Number(r.alchemyPoints) > 0) granted.alchemyPoints = Number(r.alchemyPoints);
  s.claimed[id] = now;
  events.push({
    id: randomUUID(),
    type: "achievement_claimed",
    at: now,
    data: { id, group: a?.group || "累计成就点", label: (a || milestone).label, reward: granted },
  });
  return { id, claimed: true, reward: granted };
}

/**
 * 一次性把「现在能领」的成就全部领掉。
 *
 * 2026-12-19 用户 m16637「都做」＋鱼鱼 fb:mxiumsn7 原话「手都酸了」：
 * 桥接那边以前只能一个 id 领一次、每次还回一份全量 state，连领四个要点四遍。
 *
 * 里程碑（累计成就点那档）一起算：领里程碑会发点数，点数又可能点亮下一档，
 * 所以循环领取到「没有可领的」为止 —— 上限 50 轮只是防死循环的保险。
 * 返回值刻意做成汇总（金币/天赋点/图纸/成品），桥接只回这一份就够。
 */
export function claimAllAchievements(w, now, events) {
  const claimed = [];
  const failed = [];
  for (let pass = 0; pass < 50; pass += 1) {
    syncCounters(w);
    const s = achievementState(w);
    const points = achievementPoints(w);
    const ids = [];
    for (const a of allAchievements()) {
      if (s.claimed[a.id]) continue;
      if (progressOf(w, a) >= a.need) ids.push(a.id);
    }
    for (const m of ACHIEVEMENT_MILESTONES) {
      if (s.claimed[m.id]) continue;
      if (points >= m.need) ids.push(m.id);
    }
    if (!ids.length) break;
    for (const id of ids) {
      try {
        claimed.push(claimAchievement(w, id, now, events));
      } catch (err) {
        failed.push({ id, error: String((err && err.message) || err) });
      }
    }
  }
  let gold = 0;
  let talentPoints = 0;
  const recipes = [];
  const items = [];
  for (const c of claimed) {
    const r = c.reward || {};
    gold += Number(r.gold) || 0;
    talentPoints += Number(r.talentPoints) || 0;
    if (r.recipeLabel) recipes.push(r.recipeLabel);
    if (Array.isArray(r.recipeLabels)) recipes.push(...r.recipeLabels);
    if (r.itemLabel) items.push(`${r.itemLabel}×${r.itemCount || 1}`);
    if (r.materialId) items.push(`${material(r.materialId)?.[1] || r.materialId}×${r.count || 1}`);
  }
  return {
    count: claimed.length,
    ids: claimed.map((c) => c.id),
    gold,
    talentPoints,
    recipes,
    items,
    failed,
    points: achievementPoints(w),
  };
}
