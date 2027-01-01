// @ts-check
/**
 * 方案③ 子任务 A：T3「便携冒险药剂」+「功能卷轴」配方密度补齐。
 * 只生成独立数据文件 src/core/recipes-t3ps-data.mjs；不改 alchemy.mjs / gencontent-data.mjs。
 *
 * 用法（game/ 目录下）：
 *   node scripts/gen-recipes-t3ps.mjs          # 只自检、不改文件
 *   node scripts/gen-recipes-t3ps.mjs --write  # 自检通过后写出 src/core/recipes-t3ps-data.mjs
 *
 * 阶位口径与 scripts/gen-content-models.mjs 的 baseTierOfValue / calcTier / FLOOR_TAG 一致：
 *   base 155~259 → T3；槽位标签的最低可得阶取「非限量素材」的最小 tier。
 * 主料（数量最大的那个标签槽）必须存在「非限量 且 tier>=3 且 1~3 阶存活采集点可产」的素材，
 * 否则 pickTierProblem 永远拦死。
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const WRITE = process.argv.includes("--write");

const AL = await import("../src/core/alchemy.mjs");
const W = await import("../src/core/world.mjs");
const RG = await import("../src/core/region.mjs");
const { BUFF_FIELDS } = await import("../src/core/buffs.mjs");

function assert(cond, msg) {
  if (!cond) throw new Error("[gen-recipes-t3ps] 断言失败: " + msg);
}

// ── 阶位口径（照抄 gen-content-models.mjs）────────────────────────────
const LIM_SET = new Set(AL.LIMITED_MATERIALS);
const NONLIM_MATS = AL.MATERIALS.filter((m) => !LIM_SET.has(m[0]));
function tagNonLimFloor(tag) {
  const list = NONLIM_MATS.filter((m) => (m[4] || []).includes(tag));
  return list.length ? Math.min(...list.map((m) => m[2])) : 99;
}
const FLOOR_TAG = {};
for (const tag of new Set(NONLIM_MATS.flatMap((m) => m[4] || []))) FLOOR_TAG[tag] = tagNonLimFloor(tag);

function baseTierOfValue(value) {
  if (value >= 610) return 6;
  if (value >= 430) return 5;
  if (value >= 260) return 4;
  if (value >= 155) return 3;
  if (value >= 86) return 2;
  return 1;
}
function calcTier(slots, value) {
  let tier = baseTierOfValue(value);
  for (const [k] of slots) {
    const byId = AL.MATERIALS.find((m) => m[0] === k);
    tier = Math.max(tier, byId ? byId[2] : (FLOOR_TAG[k] || 1));
  }
  return tier;
}

// 主料槽（与 alchemy.mjs 的 mainTagSlot 同口径：非固定 id 槽里数量最大的那个，严格大于才替换）
function mainTagOf(slots) {
  let main = null;
  for (const [k, n] of slots) {
    if (AL.MATERIALS.some((m) => m[0] === k)) continue;
    if (!main || n > main[1]) main = [k, n];
  }
  return main;
}

// ── 1~3 阶存活采集点可产出的素材（按 lootTableOf 的真实权重）────────────
const LIVE_SPOTS = W.PLACES.filter((p) => p.kind !== "city" && p.tier <= 3 && RG.isLiveSpot(p.id));
const OBTAINABLE = new Map(); // materialId -> 最低能采到它的地点阶
for (const place of LIVE_SPOTS) {
  for (const [id, wgt] of AL.lootTableOf(place)) {
    if (!(wgt > 0)) continue;
    OBTAINABLE.set(id, Math.min(OBTAINABLE.get(id) ?? 99, place.tier));
  }
}

// ── 配方数据 ─────────────────────────────────────────────────────────
// eff 里写「喝下去/撕开后的最终数值」（hp/mp/sp 是运行时口径）；生成时对 potion 的
// hp/mp/sp 自动 ×10，抵消 alchemy.mjs 里 scaledCombat 的 ÷10（跟现有配方源码同口径）。
const POTIONS = [
  // ── 纯恢复 / 复合恢复（6）──
  { id: "potion_t3adv_mist_glow", name: "雾行者的醒神露", slots: [["草", 2], ["水", 1], ["谷", 1]], base: 195, src: "tree", eff: { energy: 35, mood: 16, hunger: 10 } },
  { id: "potion_t3adv_hearth_ale", name: "炉边暖麦酒", slots: [["木", 2], ["火", 1], ["甜", 1]], base: 185, src: "tree", eff: { hunger: 42, energy: 18, mood: 10 } },
  { id: "potion_t3adv_ash_broth", name: "炉灰暖胃汤", slots: [["火", 2], ["水", 1], ["肉", 1]], base: 190, src: "shop", eff: { energy: 28, hunger: 30, hp: 18 } },
  { id: "potion_t3adv_moondew", name: "月露清神饮", slots: [["星", 2], ["花", 1], ["魔", 1]], base: 195, src: "tree", eff: { mp: 42, sp: 26 } },
  { id: "potion_t3adv_lantern", name: "夜路上的提灯药", slots: [["光", 2], ["水", 1], ["菌", 1]], base: 205, src: "shop", eff: { hp: 40, mp: 32, energy: 15 } },
  { id: "potion_t3adv_morning_dew", name: "林间晨露饮", slots: [["草", 2], ["花", 1], ["水", 1]], base: 180, src: "shop", eff: { energy: 30, mood: 20, hp: 15 } },

  // ── 战斗增益（12）──
  { id: "potion_t3adv_armor_eater", name: "蚀甲护心剂", slots: [["骨", 2], ["酸", 1], ["星", 1]], base: 190, src: "tree", eff: { buff: { pierce: 0.15, guard: 0.12 }, battles: 3 } },
  { id: "potion_t3adv_first_blood", name: "先声夺人药", slots: [["火", 2], ["兽", 1], ["矿", 1]], base: 195, src: "tree", eff: { buff: { first: 0.08, atkPct: 0.25 }, battles: 3 } },
  { id: "potion_t3adv_pierce_magic", name: "透法药", slots: [["魔", 2], ["水", 1], ["草", 1]], base: 205, src: "tree", eff: { buff: { magPct: 0.25, pierce: 0.12 }, battles: 3 } },
  { id: "potion_t3adv_stone_skin", name: "石肤稳心剂", slots: [["石", 2], ["水", 1], ["光", 1]], base: 190, src: "tree", eff: { buff: { guard: 0.14, mdefPct: 0.25 }, battles: 3 } },
  { id: "potion_t3adv_sparkle", name: "溢彩星屑药", slots: [["星", 2], ["魔", 1], ["光", 1]], base: 200, src: "randomShop", eff: { buff: { rndMagic: 0.06, magPct: 0.22 }, battles: 3 } },
  { id: "potion_t3adv_lightfoot", name: "轻身疾走药", slots: [["木", 2], ["羽", 1], ["草", 1]], base: 185, src: "shop", eff: { buff: { flee: 0.08, atkPct: 0.22 }, battles: 3 } },
  { id: "potion_t3adv_breach_step", name: "破势先机药", slots: [["矿", 2], ["火", 1], ["羽", 1]], base: 195, src: "randomShop", eff: { buff: { pierce: 0.12, first: 0.07 }, battles: 3 } },
  { id: "potion_t3adv_iron_bravery", name: "铁骨蛮勇药", slots: [["兽", 2], ["骨", 1], ["皮", 1]], base: 190, src: "shop", eff: { buff: { atkPct: 0.22, defPct: 0.22 }, battles: 3 } },
  { id: "potion_t3adv_frost_guard", name: "寒铁护身药", slots: [["冰", 2], ["石", 1], ["矿", 1]], base: 195, src: "randomShop", eff: { buff: { guard: 0.12, pierce: 0.14 }, battles: 3 } },
  { id: "potion_t3adv_flower_daze", name: "花影乱心药", slots: [["花", 2], ["草", 1], ["星", 1]], base: 190, src: "shop", eff: { buff: { rndMagic: 0.05, pierce: 0.12 }, battles: 3 } },
  { id: "potion_t3adv_dawn_wit", name: "晨光启智药", slots: [["光", 2], ["魔", 1], ["草", 1]], base: 195, src: "shop", eff: { buff: { first: 0.07, magPct: 0.22 }, battles: 3 } },
  { id: "potion_t3adv_evade_feather", name: "避锋轻羽药", slots: [["羽", 2], ["木", 1], ["草", 1]], base: 185, src: "randomShop", eff: { buff: { flee: 0.10, guard: 0.12 }, battles: 3 } },

  // ── 采集向增益（7）──
  { id: "potion_t3adv_harvest_grass", name: "丰收草汁", slots: [["草", 2], ["果", 1], ["水", 1]], base: 185, src: "tree", eff: { buff: { extra: 0.14, rare: 0.10 }, trips: 2 } },
  { id: "potion_t3adv_treasure_star", name: "寻宝星露", slots: [["星", 2], ["花", 1], ["光", 1]], base: 190, src: "tree", eff: { buff: { rare: 0.16, extra: 0.08 }, trips: 2 } },
  { id: "potion_t3adv_stealth_beast", name: "潜行兽药", slots: [["兽", 2], ["草", 1], ["水", 1]], base: 180, src: "shop", eff: { buff: { extra: 0.12, flee: 0.06 }, trips: 2 } },
  { id: "potion_t3adv_fog_trace", name: "雾林寻踪露", slots: [["菌", 2], ["草", 1], ["花", 1]], base: 185, src: "tree", eff: { buff: { rare: 0.15, flee: 0.06 }, trips: 2 } },
  { id: "potion_t3adv_prospect", name: "探矿香醇", slots: [["矿", 2], ["石", 1], ["火", 1]], base: 190, src: "shop", eff: { buff: { extra: 0.12, rare: 0.12 }, trips: 2 } },
  { id: "potion_t3adv_peddler", name: "行商人的百宝饮", slots: [["矿", 2], ["水", 1], ["星", 1]], base: 195, src: "randomShop", eff: { buff: { extra: 0.12, rare: 0.08, flee: 0.05 }, trips: 2 } },
  { id: "potion_t3adv_fish_tide", name: "渔汛清露", slots: [["水", 2], ["鱼", 1], ["海", 1]], base: 185, src: "randomShop", eff: { buff: { rare: 0.14, extra: 0.10 }, trips: 2 } },
];

const SCROLLS = [
  // ── gather（5）──
  { id: "scroll_t3adv_sprout_wind", name: "采芽风向卷", slots: [["草", 2], ["水", 1], ["木", 1]], base: 185, src: "tree", eff: { type: "gather", buff: { extra: 0.30, rare: 0.18 }, trips: 2 } },
  { id: "scroll_t3adv_full_sack", name: "丰足谷袋卷", slots: [["矿", 2], ["草", 1], ["谷", 1]], base: 190, src: "randomShop", eff: { type: "gather", buff: { extra: 0.32, rare: 0.12 }, trips: 2 } },
  { id: "scroll_t3adv_clear_spring", name: "清泉解乏卷", slots: [["水", 2], ["菌", 1], ["光", 1]], base: 185, src: "shop", eff: { type: "gather", buff: { extra: 0.28, rare: 0.14 }, trips: 2 } },
  { id: "scroll_t3adv_wild_guide", name: "荒野指南卷", slots: [["兽", 2], ["星", 1], ["花", 1]], base: 200, src: "tree", eff: { type: "gather", buff: { extra: 0.28, rare: 0.20 }, trips: 2 } },
  { id: "scroll_t3adv_vein_echo", name: "矿脉回声卷", slots: [["矿", 2], ["石", 1], ["火", 1]], base: 195, src: "randomShop", eff: { type: "gather", buff: { extra: 0.30, rare: 0.16 }, trips: 2 } },
  // ── luck（3）──
  { id: "scroll_t3adv_found_luck", name: "拾遗好运卷", slots: [["星", 2], ["光", 1], ["草", 1]], base: 200, src: "tree", eff: { type: "luck", buff: { rare: 0.34, extra: 0.16 }, trips: 2 } },
  { id: "scroll_t3adv_small_joy", name: "林间小确幸卷", slots: [["草", 2], ["花", 1], ["菌", 1]], base: 195, src: "tree", eff: { type: "luck", buff: { rare: 0.32, extra: 0.10, flee: 0.05 }, trips: 2 } },
  { id: "scroll_t3adv_full_bundle", name: "行囊圆满卷", slots: [["木", 2], ["兽", 1], ["水", 1]], base: 200, src: "shop", eff: { type: "luck", buff: { rare: 0.30, extra: 0.20 }, trips: 2 } },
  // ── home（2）──
  { id: "scroll_t3adv_home_workshop", name: "工房归途卷", slots: [["木", 2], ["光", 1], ["机", 1]], base: 170, src: "tree", eff: { type: "home" } },
  { id: "scroll_t3adv_sleep_home", name: "安睡归家卷", slots: [["草", 2], ["魔", 1], ["星", 1]], base: 170, src: "shop", eff: { type: "home" } },
  // ── magic（3）──
  { id: "scroll_t3adv_mist_heal", name: "晨雾疗伤卷", slots: [["水", 2], ["草", 1], ["花", 1]], base: 185, src: "tree", eff: { type: "magic", spell: { use: "heal", element: "magic", heal: 0.45 } } },
  { id: "scroll_t3adv_barrier", name: "结界护身卷", slots: [["石", 2], ["矿", 1], ["木", 1]], base: 180, src: "shop", eff: { type: "magic", spell: { use: "barrier", element: "magic", guard: 0.35 } } },
  { id: "scroll_t3adv_tangle", name: "缠藤阻滞卷", slots: [["草", 2], ["木", 1], ["魔", 1]], base: 185, src: "randomShop", eff: { type: "magic", spell: { use: "burst", element: "magic", damageMin: 26, damageMax: 40, magScale: 0.85, weaken: 0.12 } } },
  // ── arcane（2）──
  { id: "scroll_t3adv_iron_talisman", name: "铁壁符咒卷", slots: [["兽", 2], ["矿", 1], ["火", 1]], base: 190, src: "shop", eff: { type: "arcane", buff: { guard: 0.18, defPct: 0.22, mdefPct: 0.22 }, battles: 3 } },
  { id: "scroll_t3adv_focus_light", name: "灵光专注卷", slots: [["光", 2], ["星", 1], ["魔", 1]], base: 195, src: "randomShop", eff: { type: "arcane", buff: { magPct: 0.26, pierce: 0.10 }, battles: 3 } },
];

const DESCS = {
  potion_t3adv_mist_glow: "雾还没散，瓶里的薄荷先醒了。喝一口，像有人替你把窗户推开一条缝。",
  potion_t3adv_hearth_ale: "麦子炒香了才下锅，酒色是炉膛那种暖黄。一杯下去，脚趾头都愿意动弹了。",
  potion_t3adv_ash_broth: "灶膛熄了火，余温还在。这碗汤也是——不烈，可从嗓子一路暖到脚底。",
  potion_t3adv_moondew: "夜里接的露水封进瓶子，晃一晃有小月亮。脑子发木的时候抿一口，雾就散了。",
  potion_t3adv_lantern: "灯芯草泡出来的琥珀色。没人在你旁边的时候，它替你把路照出半条来。",
  potion_t3adv_morning_dew: "叶子上的露珠攒了一早，瓶口还沾着草屑。喝完像从林子里被人轻轻推了一把。",
  potion_t3adv_armor_eater: "酸味冲得人皱眉，咽下去胸口却像垫了层旧棉。老骑士说，能扛住的人才配还手。",
  potion_t3adv_first_blood: "瓶塞一拔，辛辣味先跳出来。人还没起身，气势已经先站在门口了。",
  potion_t3adv_pierce_magic: "淡蓝近透明，光照进去会拐弯。喝过后看魔法，好像专挑别人的缝隙钻。",
  potion_t3adv_stone_skin: "沉着细石粉，摇匀了喝。那点涩味让人想起河滩上的老石头，打上去不疼。",
  potion_t3adv_sparkle: "瓶里浮着一层碎星似的亮片。喝下去指尖微微发麻，法术偶尔会自己多跳一下。",
  potion_t3adv_lightfoot: "薄荷和羽草熬的，喝完脚底发轻。追不上的东西，就让它先跑一会儿吧。",
  potion_t3adv_breach_step: "有点苦，苦得很清醒。她把瓶盖一弹：快的人先出手，快的人先占到理。",
  potion_t3adv_iron_bravery: "辣，实在辣。肌肉像被谁拍了下肩膀，立刻记起自己力气该往哪使。",
  potion_t3adv_frost_guard: "冷得像含了口井水，皮肉却紧起来。北边来的老配方，专治被围在中间的怕。",
  potion_t3adv_flower_daze: "花蕊泡的淡紫药水，气味甜得发腻。喝下去看什么都有重影，连自己都有点晃。",
  potion_t3adv_dawn_wit: "第一缕日头照进来时封的瓶，浅金色。脑子转得比闹钟早一步，咒语跟着顺溜。",
  potion_t3adv_evade_feather: "羽毛在瓶底打着旋。喝了走路没声，连撞见怪物都推说只是路过。",
  potion_t3adv_harvest_grass: "草汁兑了一点蜜，绿得发亮。她说别嫌土，这一口下去，筐子自己会变沉。",
  potion_t3adv_treasure_star: "星星掉进露水里，就成了这个颜色。她没说是怎么接住的，只说喝完眼睛尖。",
  potion_t3adv_stealth_beast: "野兽嗅过都不会多看一眼的味道，说不上香。装进瓶里卖给要出门的人。",
  potion_t3adv_fog_trace: "取自雾最浓的那片林子。喝完脚不踩空、眼不花，好东西反而自己往眼前凑。",
  potion_t3adv_prospect: "矿石磨的那点碎末，泡进酒里成了土黄。山里头什么在闪，鼻子会先告诉你。",
  potion_t3adv_peddler: "行商压在箱底下的小瓶，酸甜带涩。他说能保你路上少走空路，多捡两样。",
  potion_t3adv_fish_tide: "带着海风的咸，也有一点甜。回程的篓子总比去时重，她把这叫渔汛。",
  scroll_t3adv_sprout_wind: "纸面画满刚冒头的芽。撕开时像有阵小风替你翻地，草叶自个儿往兜里钻。",
  scroll_t3adv_full_sack: "写的是四个字：粒粒归仓。纸角还画了个鼓鼓的麻袋，看着就让人手痒。",
  scroll_t3adv_clear_spring: "墨迹是淡蓝的，像刚化了的水。撕开那会儿，累了一天的腿会先松一口气。",
  scroll_t3adv_wild_guide: "上面密密麻麻标着草木和兽径，字小得要凑近看。据说照着走就不会扑空。",
  scroll_t3adv_vein_echo: "敲一下纸会响，像山肚子里的回音。拿在手里，石头底下的东西就藏不住了。",
  scroll_t3adv_found_luck: "四叶草压在纸里做了书签。撕开的人总会觉得，今天路上该有点不一样的东西。",
  scroll_t3adv_small_joy: "写着半页：遇见的都不白遇。另一半留白，说是等你在林子里自己填。",
  scroll_t3adv_full_bundle: "纸上画了个合不上的箱盖，东西往外冒。她画的时候自己先笑出了声。",
  scroll_t3adv_home_workshop: "只写了一个地址，歪歪扭扭：家的方向。撕开风就变了，脚下的路接着往工房拐。",
  scroll_t3adv_sleep_home: "字迹淡得像梦话，边角还沾着枕头味。撕开就困，困完正好躺在自家床上。",
  scroll_t3adv_mist_heal: "封着一团清早的雾气，揭开会化成暖的。伤口像被谁轻轻按了一下，慢慢就合上了。",
  scroll_t3adv_barrier: "纸上描了三层六边形，像门口那年贴的旧符。撕开后，身前会多出半尺看不见的墙。",
  scroll_t3adv_tangle: "画的藤蔓从纸里往外爬。撕开时先缠住对手的脚踝，嘴里还不忘了放句狠话。",
  scroll_t3adv_iron_talisman: "墨里掺了铁屑，纸摸起来有点扎手。撕开那阵，身上的骨头都齐齐硬了一分。",
  scroll_t3adv_focus_light: "字写着写着就飘起来，像被谁从背后催了一掌。脑子一清，手上的魔法也跟着准。",
};

// ── 卷轴墨水（每张 T3 卷轴都配；优先便宜好做的魔法墨水，只有 arcane 两张用魔晶墨水）──
const INK = {};
for (const s of SCROLLS) INK[s.id] = s.eff.type === "arcane" ? "potion_ink_crystal" : "potion_ink_magic";

// ── 组装行（source 标记）──────────────────────────────────────────────
function cloneEff(eff) {
  const e = { ...eff };
  if (eff.buff) e.buff = { ...eff.buff };
  if (eff.spell) e.spell = { ...eff.spell };
  return e;
}
function buildRow(r) {
  const eff = cloneEff(r.eff);
  if (r.cat === "potion") {
    for (const k of ["hp", "mp", "sp"]) if (eff[k]) eff[k] = Math.round(eff[k] * 10);
  }
  if (r.src === "shop") eff.shopOnly = true;
  if (r.src === "randomShop") {
    eff.shopOnly = true;
    eff.randomShop = true;
  }
  return [r.id, r.name, r.cat, r.slots.map(([k, n]) => [k, n]), r.base, eff];
}
function runtimeEffect(row) {
  const eff = cloneEff(row[5]);
  if (row[2] === "potion") {
    for (const k of ["hp", "mp", "sp"]) if (eff[k]) eff[k] = Math.max(1, Math.round(eff[k])) / 10;
  }
  return eff;
}

const ALL = [
  ...POTIONS.map((r) => ({ ...r, cat: "potion" })),
  ...SCROLLS.map((r) => ({ ...r, cat: "scroll" })),
];
assert(ALL.length === 40, "总数应为 40，实际 " + ALL.length);
assert(POTIONS.length === 25, "药剂应为 25，实际 " + POTIONS.length);
assert(SCROLLS.length === 15, "卷轴应为 15，实际 " + SCROLLS.length);

const EXISTING_IDS = new Set(AL.RECIPES.map((r) => r[0]));
const EXISTING_NAMES = new Set(AL.RECIPES.map((r) => r[1]));

// ── 自检 ──────────────────────────────────────────────────────────────
const idSeen = new Set();
const nameSeen = new Set();
for (const r of ALL) {
  assert(!idSeen.has(r.id), "id 重复 " + r.id);
  assert(!EXISTING_IDS.has(r.id), "id 与现有 RECIPES 冲突 " + r.id);
  idSeen.add(r.id);
  assert(!nameSeen.has(r.name), "名称重复 " + r.name);
  assert(!EXISTING_NAMES.has(r.name), "名称与现有 RECIPES 冲突 " + r.name);
  nameSeen.add(r.name);
  assert(r.id.startsWith(r.cat === "potion" ? "potion_t3adv_" : "scroll_t3adv_"), "前缀不对 " + r.id);
  assert(["tree", "shop", "randomShop"].includes(r.src), "非法 sourceTag " + r.src);
  assert(typeof r.base === "number" && r.base >= 155 && r.base <= 259, "baseValue 不在 T3 区间 " + r.id + " " + r.base);
}

for (const r of ALL) {
  const row = buildRow(r);
  const [id, name, cat, slots, base, eff] = row;

  // 1) 阶位恰好 T3
  const tier = calcTier(slots, base);
  assert(tier === 3, `${id} 算出来 tier=${tier}，不是 3`);

  // 2) 槽位只用非限量标签料，且每槽都有非限量素材
  for (const [k, n] of slots) {
    assert(Number.isFinite(n) && n > 0, `${id} 槽位数量非法`);
    assert(!AL.MATERIALS.some((m) => m[0] === k), `${id} 槽位用了固定素材 id（${k}），应按标签写`);
    const pool = NONLIM_MATS.filter((m) => (m[4] || []).includes(k));
    assert(pool.length > 0, `${id} 槽位标签「${k}」没有非限量素材`);
    assert(FLOOR_TAG[k] <= 2, `${id} 槽位标签「${k}」非限量最低阶=${FLOOR_TAG[k]}，高于 T2`);
    const t12 = pool.filter((m) => m[2] <= 2);
    assert(t12.length > 0, `${id} 槽位标签「${k}」没有 T1/T2 素材`);
  }

  // 3) 主料标签必须有「非限量 且 tier>=3 且 1~3 阶存活采集点可产」的素材
  const main = mainTagOf(slots);
  assert(main, `${id} 没有标签主料槽`);
  const mainMatPool = NONLIM_MATS.filter((m) => (m[4] || []).includes(main[0]));
  const t3ok = mainMatPool.filter((m) => m[2] >= 3 && OBTAINABLE.has(m[0]));
  assert(
    t3ok.length > 0,
    `${id} 主料「${main[0]}×${main[1]}」在非限量素材里找不到「tier>=3 且 1~3 阶存活点可产」的料`,
  );

  // 4) 效果结构
  assert(AL.describeEffect(runtimeEffect(row)), `${id} describeEffect 为空`);
  assert(AL.describeEffect(runtimeEffect(row)) !== "摆着好看，别的没什么用", `${id} 效果无内容`);
  if (cat === "potion") {
    assert(
      eff.hunger || eff.energy || eff.mood || eff.hp || eff.mp || eff.sp || eff.buff,
      `${id} 药剂效果全空`,
    );
  } else {
    assert(["gather", "luck", "home", "magic", "arcane"].includes(eff.type), `${id} 非法卷轴 type`);
    const modes = [eff.type === "home", !!eff.buff, !!eff.spell].filter(Boolean).length;
    assert(modes === 1, `${id} 卷轴必须 home/buff/spell 三选一，实际 ${modes}`);
    const ink = INK[id];
    assert(ink, `${id} 没有配墨水`);
    const inkRow = AL.recipe(ink);
    assert(inkRow && inkRow[5]?.type === "ink", `${id} 的墨水 ${ink} 不是真实墨水配方`);
  }
  if (eff.buff) {
    for (const k of Object.keys(eff.buff)) assert(BUFF_FIELDS.includes(k), `${id} 非白名单 buff 键 ${k}`);
    assert(Object.keys(eff.buff).length > 0, `${id} buff 为空对象`);
    if (eff.type === "gather" || eff.type === "luck") assert(Number(eff.trips) > 0, `${id} 采集卷轴缺 trips`);
    else assert(Number(eff.battles) > 0 || Number(eff.trips) > 0, `${id} buff 缺 battles / trips`);
  }

  // 5) 说明文案长度 25~60 字
  const desc = DESCS[id];
  assert(desc, `${id} 缺 DESC`);
  const len = [...desc].length;
  assert(len >= 25 && len <= 60, `${id} 说明长度 ${len} 不在 25~60`);
}

// 6) 来源互斥：每个 id 只属于 tree / shop / randomShop 中一种；tree 列表与 SOURCE 一致
const SOURCE = {};
for (const r of ALL) SOURCE[r.id] = r.src;
const bySrc = { tree: 0, shop: 0, randomShop: 0 };
for (const [id, s] of Object.entries(SOURCE)) {
  assert(["tree", "shop", "randomShop"].includes(s), `非法来源 ${id} ${s}`);
  bySrc[s]++;
}
assert(bySrc.tree + bySrc.shop + bySrc.randomShop === 40, "来源计数不等于 40");
assert(Object.keys(SOURCE).length === 40, "SOURCE 数量不是 40");

const TREE = ALL.filter((r) => SOURCE[r.id] === "tree").map((r) => {
  const row = buildRow(r);
  return {
    recipeId: r.id,
    label: r.name,
    tier: 3,
    cat: r.cat,
    cost: 1,
    effectText: AL.describeEffect(runtimeEffect(row)),
  };
});
assert(TREE.length === bySrc.tree, "TREE 列表与 SOURCE 不一致");
for (const t of TREE) assert(t.effectText && t.effectText.length > 0, `${t.recipeId} tree effectText 为空`);

// 7) 墨水电量：所有被引用的墨水 id 都真实存在
for (const id of Object.keys(INK)) {
  assert(AL.recipe(INK[id]), `${id} 的墨水 ${INK[id]} 不存在`);
  assert(AL.recipe(INK[id])[5]?.type === "ink", `${id} 的墨水 ${INK[id]} 不是 type:ink`);
}

// ── 打印报告 ──────────────────────────────────────────────────────────
console.log("=== gen-recipes-t3ps 自检 ===");
console.log(`配方总数: ${ALL.length}（药剂 ${POTIONS.length} / 卷轴 ${SCROLLS.length}）`);
console.log(`来源分布: tree=${bySrc.tree} shop=${bySrc.shop} randomShop=${bySrc.randomShop}`);
console.log(`阶位检查: 40 条全部 tier === 3（baseValue 155~259 + 槽位标签非限量地板 <= 2）`);
console.log(`1~3 阶存活采集点（isLiveSpot）: ${LIVE_SPOTS.length} 个，可产素材 ${OBTAINABLE.size} 种`);
console.log("主料标签 → 可用的 tier>=3 非限量素材（1~3 阶存活点可产）:");
const mains = new Map();
for (const r of ALL) {
  const m = mainTagOf(r.slots);
  if (!mains.has(m[0])) {
    mains.set(
      m[0],
      NONLIM_MATS.filter((x) => (x[4] || []).includes(m[0]) && x[2] >= 3 && OBTAINABLE.has(x[0])).map((x) => `${x[0]}(tier${x[2]},P${OBTAINABLE.get(x[0])})`),
    );
  }
}
for (const [tag, list] of [...mains.entries()].sort()) console.log(`  ${tag}: ${list.join(", ")}`);
console.log("墨水映射:", JSON.stringify(INK));
console.log("\n--- 配方一览 ---");
for (const r of ALL) {
  const row = buildRow(r);
  console.log(
    `${r.id} | ${r.name} | ${r.cat} | ${r.src} | ${JSON.stringify(r.slots)} | base=${r.base} | ${JSON.stringify(runtimeEffect(row))} | ${AL.describeEffect(runtimeEffect(row))}`,
  );
}
console.log("\n自检全部通过 ✅");

// ── 写出 ──────────────────────────────────────────────────────────────
if (WRITE) {
  const rows = ALL.map(buildRow);
  const header = [
    "// 由 scripts/gen-recipes-t3ps.mjs --write 自动生成（2027-01-01 方案③ 子任务 A：T3 便携冒险药剂 + 功能卷轴）。",
    "// 固定 id 静态表，勿手改；改数值请改生成器再重跑。",
    "// 说明：potion 的 hp/mp/sp 已按源码口径 ×10（抵消 alchemy.mjs 里 scaledCombat 的 ÷10）；",
    "//      因此这些行必须并入 RECIPES 后、在 alchemy.mjs 的 scaling loop 之前就位（与 GENCONTENT 的并入点同一位置）。",
    "// source 标记：shop 源带 effect.shopOnly=true；randomShop 源带 shopOnly+randomShop=true；tree 源不带标记。",
    "// 来源分布：tree=16 / shop=14 / randomShop=10（tree 占 40%，shop+randomShop 占 60%）。",
  ].join("\n");
  const out = [
    header,
    "",
    "export const RECIPES_T3PS = " + JSON.stringify(rows, null, 2) + ";",
    "",
    "export const RECIPE_T3PS_SOURCE = " + JSON.stringify(SOURCE, null, 2) + ";",
    "",
    "export const RECIPE_T3PS_TREE = " + JSON.stringify(TREE, null, 2) + ";",
    "",
    "export const RECIPE_T3PS_DESC = " + JSON.stringify(DESCS, null, 2) + ";",
    "",
    "export const RECIPE_T3PS_SHOP_IDS = " + JSON.stringify(ALL.filter((r) => SOURCE[r.id] === "shop").map((r) => r.id), null, 2) + ";",
    "",
    "export const RECIPE_T3PS_RANDOM_SHOP_IDS = " + JSON.stringify(ALL.filter((r) => SOURCE[r.id] === "randomShop").map((r) => r.id), null, 2) + ";",
    "",
    "export const RECIPE_T3PS_INK = " + JSON.stringify(INK, null, 2) + ";",
    "",
    "// 与任务描述的 scrollInks 同名导出，方便直接 Object.assign 到 SCROLL_INK。",
    "export const scrollInks = RECIPE_T3PS_INK;",
    "",
  ].join("\n");
  fs.writeFileSync(path.join(ROOT, "src/core/recipes-t3ps-data.mjs"), out, "utf8");
  console.log("已写出 src/core/recipes-t3ps-data.mjs（", rows.length, "条配方 ）");
}
