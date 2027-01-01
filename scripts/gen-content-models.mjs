// 内容批量生成模型 A / B / C / E（模型 D 按用户要求不做）。
//
// 用法（在 game/ 目录下）：
//   node scripts/gen-content-models.mjs           # dry-run：打印统计与自检，不写文件
//   node scripts/gen-content-models.mjs --write   # 写出 src/core/gencontent-data.mjs
//
// 核心设计（全部固定 id，启动时静态展开进 RECIPES / MATERIALS / ENEMIES / ALL_TASKS）：
//   · 模型 A：盲盒池卷轴（randomShop+shopOnly → 《神秘的配方》260 金盲盒 + 日常 22% 掉卷），外加
//     少量「地方特色卷轴」挂在本地小铺货架（localShop 标记，不进神秘池、不扩散到外地）。
//   · 模型 B：21 个可玩城，每城 2 件地方小物（curio）+ 1 份地方风味饮/食（potion）。
//     地方小物走 localShop 上本城柜台/货架（RECIPE_SOURCE=shop 但带 localShop 不进旧配方小铺池），
//     地方饮品/食物走 randomShop 盲盒 + 本地货架，避免污染 SHOP_TREASURE_RECIPES 38 件名单与「特产收藏」成就。
//     另给 21 城每城配 1 条「当地特产委托任务」（kind:"guide"？不，用 kind:"prank" 或单独 citylocal 页签？
//     决定：新增 kind:"local" 页签「本地」？改前端加一类成本高且动 guild.ts。
//     用现成 kind:"prank"（标签「恶搞」）会误导正经地方任务。
//     最干净：新 kind 叫 "local"（label "地方"），在 TASK_KINDS 加 local，在 guild.ts 循环数组加「地方」一行即可（仅 2 行改动）。
//   · 模型 C：恶搞工具 14 件（进盲盒池 randomShop，DIY 图鉴可见）+ 恶搞饰品 12 件（questOnly，
//     由新加的恶搞任务发图纸，任务挂在城镇公会触发）。
//   · 模型 E：优先启用仓库里已画好但从未启用的 23 只怪立绘（foe-fireslime 等），再补 13 只地域变体（图标用 sharp 调色复用现成底图），
//     共 36 只新怪，写进 ENEMIES / ENEMY_TYPE / ENEMY_TIER / ENEMY_DROPS，挂到对应采集点的显式出没表（e[9]），
//     每只在环境里至少命中 2 个 env 标签，确保 poolFor 第一梯队选中；数值按所在点 tier 对标 TIER_MEDIAN 写。
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const WRITE = process.argv.includes("--write");

const AL = await import("../src/core/alchemy.mjs");
const CB = await import("../src/core/combat.mjs");
const PL = await import("../src/core/places.mjs");
const RG = await import("../src/core/region.mjs");
const CT = await import("../src/core/city.mjs");
const T = await import("../src/core/tasks.mjs");

// 幂等重跑支持：AL/CB/T 已并入上一次的 gencontent-data.mjs，排除自身上次产物后再判「与原生内容冲突」
const PREV = (await import("../src/core/gencontent-data.mjs")).default || {};
const PREV_RIDS = new Set((PREV.recipes || []).map((r) => r[0]));
const PREV_FIDS = new Set((PREV.foes || []).map((r) => r[0]));
const PREV_TIDS = new Set((PREV.tasks || []).map((t) => t.id));
const EXISTING_RECIPES = new Set(AL.RECIPES.map((r) => r[0]).filter((id) => !PREV_RIDS.has(id)));
const EXISTING_NAMES = new Set(AL.RECIPES.filter((r) => !PREV_RIDS.has(r[0])).map((r) => r[1]));
const EXISTING_FOES = new Set(CB.ENEMIES.map((e) => e[0]).filter((id) => !PREV_FIDS.has(id)));
const TASK_IDS = new Set(T.ALL_TASKS.map((t) => t.id).filter((id) => !PREV_TIDS.has(id)));
const LIM_SET = new Set(AL.LIMITED_MATERIALS);

const NONLIM_MATS = AL.MATERIALS.filter((m) => !LIM_SET.has(m[0]));
function tagNonLimFloor(tag) {
  const list = NONLIM_MATS.filter((m) => (m[4] || []).includes(tag));
  return list.length ? Math.min(...list.map((m) => m[2])) : 99;
}
const FLOOR_TAG = {};
for (const tag of new Set(NONLIM_MATS.flatMap((m) => m[4] || []))) FLOOR_TAG[tag] = tagNonLimFloor(tag);

function assert(cond, msg) {
  if (!cond) throw new Error("[gen-content] 断言失败: " + msg);
}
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
function checkSlots(slots, tier) {
  for (const [k, n] of slots) {
    assert(Number.isFinite(n) && n > 0, `槽位数量非正 ${k}`);
    const okId = AL.MATERIALS.some((m) => m[0] === k);
    const okTag = NONLIM_MATS.some((m) => (m[4] || []).includes(k));
    assert(okId || okTag, `死槽位（无素材或无采集素材）：${k}`);
  }
  // 主料（数量最大的非固定 id 槽）必须在非限量素材里找得到 >= tier 阶的料，否则 pickTierProblem 永远拦死
  let main = null;
  for (const [k, n] of slots) {
    if (AL.MATERIALS.some((m) => m[0] === k)) continue;
    if (!main || n > main[1]) main = [k, n];
  }
  if (main && tier > 1) {
    const hasTierMat = NONLIM_MATS.some((m) => (m[0] === main[0] || (m[4] || []).includes(main[0])) && m[2] >= tier);
    assert(hasTierMat, `主料「${main[0]}」在非限量采集素材里达不到 ${tier} 阶（pickTierProblem 会拦死）`);
  }
}

const BUFF_KEYS = new Set(["atkPct","magPct","defPct","mdefPct","pierce","guard","extra","rare","rndMagic","first","flee","energy"]);
const GEAR_SLOT_VALID = new Set(["trinket", "tool"]); // C 模型只用这两个

const materials = [];
const matMeta = {};
const recipes = [];
const recipeMeta = {};
const tasks = [];
const foes = [];
const foeMeta = {};
const scrollInks = {};
const cityShelfExtra = {}; // cityId -> [recipeId...]，并入 CITY_RECIPE_SHELF 让本城柜台与货架能卖 localShop

const usedNames = new Set(EXISTING_NAMES);
function takeName(name) {
  if (usedNames.has(name)) return false;
  usedNames.add(name);
  return true;
}
function addRecipe(row, meta) {
  const [id, name, cat, slots, value, eff] = row;
  assert(!EXISTING_RECIPES.has(id), `配方 id 与现有冲突 ${id}`);
  assert(!recipes.some((r) => r[0] === id), `模型内部 id 重复 ${id}`);
  assert(takeName(name), `配方名与现有重复 ${name}`);
  if (cat === "scroll") {
    assert(eff.type, `${id} 卷轴缺 type`);
    const modes = [eff.type === "home", !!eff.buff, !!eff.spell].filter(Boolean).length;
    assert(modes === 1, `${id} 卷轴必须 home/buff/spell 三选一，实际 ${modes}`);
    if (eff.buff) for (const k of Object.keys(eff.buff)) assert(BUFF_KEYS.has(k), `${id} 非白名单 buff 键 ${k}`);
  }
  if (cat === "gear") assert(GEAR_SLOT_VALID.has(eff.slot), `${id} 非预期 gear slot ${eff.slot}`);
  if (cat === "potion") {
    assert(eff.hunger || eff.energy || eff.mood || eff.hp || eff.mp || eff.sp || eff.buff, `${id} potion 效果全空（喝下去会报没用）`);
    if (eff.buff) for (const k of Object.keys(eff.buff)) assert(BUFF_KEYS.has(k), `${id} 非白名单 buff 键 ${k}`);
  }
  assert(AL.describeEffect(eff) && AL.describeEffect(eff) !== "摆着好看，别的没什么用" || cat === "curio", `${id} describeEffect 为空`);
  const t = calcTier(slots, value);
  checkSlots(slots, t);
  recipes.push(row);
  recipeMeta[id] = { tier: t, ...meta };
  if (cat === "scroll") scrollInks[id] = value >= 155 ? "potion_ink_crystal" : "potion_ink_magic";
}

// ═══════════════════════════════════════════════════════════════════
// 模型 A：风味 × 恶搞卷轴
//   A1: 30 条进盲盒池（randomShop+shopOnly，扩《神秘的配方》与日常掉卷）
//   A2: 12 条地域元素风味卷轴走 localShop（挂对应城的小卖部/配方架，也带 randomShop? 不带，只卖当地）
// ═══════════════════════════════════════════════════════════════════
const MYSTERY_SCROLLS = [
  { key: "sneeze", name: "打喷嚏卷轴", slots: [["草",2],["谷",1]], value: 42, type: "gather", buff: { extra: 0.3, flee: -0.2 }, trips: 2, iconBase: "good-scroll_prank_dust", tint: "#d9a86c",
    desc: "纸角撒了一撮辣椒粉。一撕开先打一个响亮的喷嚏，回过神来已经顺手多薅了两把草，就是动静太大，把附近的野怪全招来了。" },
  { key: "butterfingers", name: "手滑卷轴", slots: [["木",2],["皮",1]], value: 48, type: "gather", buff: { extra: -0.2, rare: 0.35 }, trips: 2, iconBase: "good-scroll_lucky", tint: "#c8b89a",
    desc: "看完这张纸的人指尖会像抹了油。背篓里装不下太多，可偏偏掉在地上的那一颗果子特别甜。" },
  { key: "magpie", name: "喜鹊收账卷轴", slots: [["花",1],["光",1]], value: 88, type: "luck", buff: { rare: 0.35, flee: -0.25 }, trips: 2, iconBase: "good-scroll_prank_moth", tint: "#e6c35c",
    desc: "招来一群亮闪闪眼的小鸟替你翻草丛。亮晶晶的好东西多了，鸟叫得也太响，草丛里别的住户全探头出来了。" },
  { key: "windbag", name: "顺风倒卷轴", slots: [["羽",1],["风",1]], value: 105, type: "luck", buff: { flee: 0.35, rare: -0.2 }, trips: 2, iconBase: "good-scroll_escape", tint: "#8ecae6",
    desc: "起风的时候它只肯吹你后背。一路走得特别清净，连片像样的叶子都没来得及捡。" },
  { key: "nightowl", name: "夜猫子卷轴", slots: [["星",1],["草",2]], value: 175, type: "luck", buff: { rare: 0.4, extra: -0.15 }, trips: 3, iconBase: "good-scroll_lucky2", tint: "#6b7fd7",
    desc: "月光下看什么都发亮。越是不起眼的小角落，越能翻出点稀奇货——就是白天犯困，手伸得少。" },
  { key: "ironscale", name: "铁鳞护身卷轴", slots: [["矿",2],["骨",1]], value: 186, type: "arcane", buff: { guard: 0.2, defPct: 0.25, atkPct: -0.1 }, battles: 3, iconBase: "good-scroll_dragonhide", tint: "#9aa5b1",
    desc: "纸面画满硬邦邦的鳞片纹。接下来几场架挨揍没那么疼了，就是挥拳像套了铁壳，慢半拍。" },
  { key: "rage_paper", name: "上头卷轴", slots: [["火",2],["骨",1]], value: 168, type: "arcane", buff: { atkPct: 0.3, guard: -0.15 }, battles: 3, iconBase: "good-scroll_fire", tint: "#e06666",
    desc: "墨迹红得像刚烧开的汤。看完只想找人打一架，拳是重了，可也顾不上躲。" },
  { key: "mage_ink", name: "蓝墨微醺卷轴", slots: [["魔",1],["水",2]], value: 190, type: "arcane", buff: { magPct: 0.3, pierce: 0.12 }, battles: 3, iconBase: "good-scroll_arcane", tint: "#5b8def",
    desc: "蓝墨水在纸上自己转了个圈。法术甩出去更利索，笔尖划破的地方连皮都薄了三分。" },
  { key: "muddyboots", name: "灌铅靴卷轴", slots: [["土",2],["矿",1]], value: 115, type: "gather", buff: { extra: 0.25, flee: -0.3 }, trips: 3, iconBase: "good-scroll_prank_dust", tint: "#8d7b68",
    desc: "不知道为什么纸沉甸甸的。脚下像绑了石头，跑不掉也不想跑，干脆蹲下来把能挖的全挖了。" },
  { key: "gold_dust", name: "吸金粉卷轴", slots: [["光",1],["矿",2]], value: 205, type: "luck", buff: { rare: 0.45, extra: -0.2 }, trips: 2, iconBase: "good-scroll_lucky2", tint: "#f1c40f",
    desc: "对着光能看见金粉在纸上流动。招来的都是值钱货，份量却轻得很。" },
  { key: "clumsy_luck", name: "笨手好运卷轴", slots: [["果",2],["甜",1]], value: 72, type: "luck", buff: { rare: 0.28, extra: 0.18, flee: -0.2 }, trips: 2, iconBase: "good-scroll_prank_moth", tint: "#f4a261",
    desc: "边摔边捡说的就是它。磕磕碰碰地往前走，兜里反而叮叮当当地装满了。" },
  { key: "sugar_rush", name: "糖冲脑门卷轴", slots: [["甜",2],["果",1]], value: 52, type: "arcane", buff: { atkPct: 0.2, magPct: 0.2 }, battles: 2, iconBase: "good-potion_energy", tint: "#ff9ebb",
    desc: "甜得齁嗓子。撕开之后心跳快得像鼓点，见谁都想敲两下。" },
  { key: "shy_shield", name: "缩壳卷轴", slots: [["海",1],["石",2]], value: 130, type: "arcane", buff: { guard: 0.25, atkPct: -0.2, magPct: -0.2 }, battles: 3, iconBase: "good-scroll_prank_mirror", tint: "#8d99ae",
    desc: "画着一只把自己塞进壳里的螺。看完特别想把自己也缩进去——确实挺能挡打的，就是不想还手。" },
  { key: "paper_bubble", name: "纸泡泡卷轴", slots: [["水",2],["花",1]], value: 160, type: "magic", spell: { use: "burst", element: "magic", damageMin: 26, damageMax: 42, magScale: 0.85, weaken: 0.12 }, iconBase: "good-scroll_magic_high", tint: "#48cae4",
    desc: "封着一串越吹越大的彩色泡泡，轻轻一碰就炸。炸开时不疼则已，还糊敌人一脸亮晶晶的水。" },
  { key: "static_spark", name: "静电炸毛卷轴", slots: [["风",1],["矿",1]], value: 168, type: "magic", spell: { use: "cannon", element: "magic", damageMin: 30, damageMax: 48, magScale: 0.85, pierce: 0.15 }, iconBase: "good-scroll_thunder", tint: "#9b5de5",
    desc: "干燥的羊毛在纸上搓了三天。放出去就是一道噼啪作响的小雷，敌人发型当场不保。" },
  { key: "pillow_fort", name: "枕头堡垒卷轴", slots: [["皮",2],["草",2]], value: 96, type: "magic", spell: { use: "barrier", element: "magic", guard: 0.25 }, iconBase: "good-scroll_prank_mirror", tint: "#cdb4db",
    desc: "理论上只是一床羽毛被，但挡不住困意。罩在身上软绵绵的，能挡不少打过来的力道。" },
  { key: "peppermint", name: "薄荷醒神卷轴", slots: [["草",1],["水",2]], value: 130, type: "magic", spell: { use: "heal", element: "magic", heal: 0.3 }, iconBase: "good-scroll_heal", tint: "#80ed99",
    desc: "一股凉气直冲天灵盖。把快迷糊过去的神志和力气一起拽回来。" },
  { key: "toy_hammer", name: "玩具锤卷轴", slots: [["木",2],["矿",1]], value: 155, type: "magic", spell: { use: "burst", element: "magic", damageMin: 24, damageMax: 38, magScale: 0.85, pierce: 0.2 }, iconBase: "good-scroll_magic", tint: "#ffb4a2",
    desc: "哐当一声，听起来像玩具敲在铁皮上。其实敲下去的是实打实的闷响。" },
  { key: "hiccup_bolt", name: "连环嗝卷轴", slots: [["甜",1],["酸",1],["水",1]], value: 62, type: "magic", spell: { use: "burst", element: "magic", damageMin: 5, damageMax: 11, magScale: 0.75 }, iconBase: "good-scroll_prank_hiccup", tint: "#a7c957",
    desc: "憋了半天的嗝在纸上打了个结。撕开之后每隔一会儿蹦一下，连旁边的人也忍不住跟着打嗝。" },
  { key: "lazy_biscuit", name: "懒人饼卷轴", slots: [["谷",2],["甜",1]], value: 48, type: "home", iconBase: "good-scroll_home", tint: "#d4a373",
    desc: "画着一张热乎乎的圆饼。撕开之后只想回家躺平——回家这件事本身就这么发生了。" },
  { key: "homesick", name: "想家纸鹤卷轴", slots: [["草",1],["木",1],["水",1]], value: 56, type: "home", iconBase: "good-scroll_return", tint: "#b5838d",
    desc: "折到一半的纸鹤突然自己展开翅膀。它认得回工房的路，比你认得快。" },
  { key: "soggy_match", name: "受潮火柴卷轴", slots: [["木",1],["水",1],["火",1]], value: 64, type: "magic", spell: { use: "burst", element: "magic", damageMin: 4, damageMax: 12, magScale: 0.7, weaken: 0.05 }, iconBase: "good-scroll_fire", tint: "#adb5bd",
    desc: "哧——冒了一股白烟就灭了。烟倒是把对面呛得够呛。" },
  { key: "whisper_wind", name: "耳语风铃卷轴", slots: [["风",1],["星",1]], value: 140, type: "luck", buff: { rare: 0.22, flee: 0.2 }, trips: 2, iconBase: "good-scroll_lucky", tint: "#90e0ef",
    desc: "纸上画的小铃铛会响。风替它把动静传出去，危险绕开了你，稀有的小东西倒是被引来了。" },
  { key: "sticky_honey", name: "粘手蜜卷轴", slots: [["甜",2],["花",1]], value: 112, type: "gather", buff: { extra: 0.32, flee: -0.25 }, trips: 2, iconBase: "good-potion_honey", tint: "#e9b44c",
    desc: "纸上涂了厚厚一层蜂蜜，撕开时黏住三根手指头。捡东西倒是粘得牢，就是甩也甩不掉。" },
  { key: "foggy_glass", name: "雾气镜片卷轴", slots: [["水",1],["光",1],["石",1]], value: 124, type: "gather", buff: { rare: 0.22, extra: -0.1 }, trips: 3, iconBase: "good-curio_glass", tint: "#a3b18a",
    desc: "从雾里捞出来的一张纸。看远处全是白茫茫，唯独脚边一寸土被照得清清楚楚。" },
  { key: "stubborn_mule", name: "犟骡卷轴", slots: [["兽",2],["草",1]], value: 134, type: "arcane", buff: { defPct: 0.3, mdefPct: 0.3, atkPct: -0.12 }, battles: 3, iconBase: "good-potion_guard", tint: "#a98467",
    desc: "上面写着四个字：就不挪窝。接下来几场仗挨打像挠痒，挥出去的拳头也像推磨盘一样慢。" },
  { key: "sparkle_finger", name: "指尖星屑卷轴", slots: [["星",2],["光",1]], value: 178, type: "arcane", buff: { magPct: 0.28, atkPct: 0.15 }, battles: 3, iconBase: "good-potion_starfall", tint: "#7b6ef6",
    desc: "撕开时指尖簌簌往下掉亮晶晶的粉末。搓一搓手指头，搓出来的火星比平常大一圈。" },
  { key: "clover_breeze", name: "三叶风卷轴", slots: [["草",2],["风",1]], value: 86, type: "luck", buff: { rare: 0.25, extra: 0.15 }, trips: 2, iconBase: "good-scroll_gather2", tint: "#588157",
    desc: "吹过三叶草田的风被封进纸里。草叶倒向哪边，哪边就有好东西。" },
  { key: "bad_soup", name: "串味浓汤卷轴", slots: [["果",1],["酸",1],["盐" in FLOOR_TAG ? "盐" : "水",1]], value: 66, type: "gather", buff: { extra: 0.28, rare: -0.15 }, trips: 2, iconBase: "good-potion_sour", tint: "#bc4749",
    desc: "咸的甜的酸的炖成一锅端上了纸面。闻着怪，可闻着闻着就觉得什么都顺眼、什么都能捡。" },
  { key: "quick_foot", name: "轻脚猫步卷轴", slots: [["羽",1],["兽",1]], value: 118, type: "arcane", buff: { flee: 0.3, atkPct: 0.12 }, battles: 3, iconBase: "good-potion_luck2", tint: "#6c757d",
    desc: "踩着猫脚印写出来的。下脚没声，出手却比平时快了一分。" },
];
for (const t of MYSTERY_SCROLLS) {
  const id = `scroll_gen_${t.key}`;
  const eff = { type: t.type, shopOnly: true, randomShop: true };
  if (t.buff) { eff.buff = t.buff; if (t.trips) eff.trips = t.trips; if (t.battles) eff.battles = t.battles; }
  if (t.spell) eff.spell = t.spell;
  addRecipe([id, t.name, "scroll", t.slots.map(([k, n]) => [k, n]), t.value, eff, t.desc], { model: "A", kind: "mystery_scroll", iconBase: t.iconBase, tint: t.tint });
}

// ═══════════════════════════════════════════════════════════════════
// 模型 B：地区特产（21 城 × 3 配方 = 63 配方 + 21 条地方任务 + 21 条地方怪狩猎/采集任务 = 42 任务）
//   · 每城 2 件 curio 地方小物：localShop 挂本地货架（本城公会小卖部每天 1 个配方位可能刷出），不进神秘盲盒。
//     材料用本城采集点真实主产素材（取 id，保证玩家真能采到），value 按主产料阶定（T1 料为主定 40~60 → 一阶；T2 料定 95~130 → 二阶；T3 料定 165~210 → 三阶）。
//   · 每城 1 份地方风味食物/饮品（potion）：同样 localShop，挂本地货架；效果用 hunger/energy/mood + 小 buff（白名单内）。
//   · 每城 2 条地方任务（kind:"local"，公会触发）：
//       - 第 1 条「地方见闻」：累计获得本城标志素材 N 个（gained，不卡 99 储物上限）→ 奖励金币 + 1 件 curio 图纸（questOnly 变体？不：curio 是 localShop，给任务奖金币+素材即可，避免奖励已可买的图纸导致重复）。
//         调整：curio 不做 questOnly，任务奖励发「地方饮品图纸」的专属版？更好：让 curio 的图纸只走本城货架（localShop），任务奖励发地方饮品配方（placeSpecialPotion 做成 questOnly，不进货架，保证非买得到）！
//         定稿：每城 2 件 curio（localShop 本城货架卖）+ 1 份地方特色料理/饮品（questOnly，仅由本城地方任务发图纸）。
//         每城 2 条地方任务：任务 A（采集/交付见闻）奖金币 + 地方料理图纸；任务 B（本地探索/打怪）奖金币 + 本城特产素材若干。
// ═══════════════════════════════════════════════════════════════════
const CITY_SPECS = [
  { city: "salin", name: "萨林", anchor: "salt1", theme: "海港", curio: ["海盐小陶罐", "贝壳信插"], craft: "海港盐焗果", slots: [["salt1",1],["果",2]], value: 52, eff: { hunger: 22, mood: 6, kind: "drink" }, iconC: "good-curio_soiljar", iconT: "good-potion_apple", tint: "#4ea8de",
    lore: "盐罐边上总是沾着一点白。萨林人出远海前会抓一把放进兜里，说这样走到哪儿都忘不了家里的味道。" },
  { city: "frostgate", name: "霜脊关", anchor: "frostmoss2", theme: "关墙", curio: ["关墙雪绒囊", "风吼骨哨"], craft: "守关热麦糊", slots: [["frostmoss2",1],["谷",2],["甜",1]], value: 98, eff: { hunger: 30, energy: 16, kind: "drink" }, iconC: "good-curio_woolbag", iconT: "good-potion_stew", tint: "#90e0ef",
    descC: "要塞窗台上冻出来的厚毛料，拆开后里面夹着一层干草。关上的风再硬，手揣在里面也是暖的。" },
  { city: "mirror", name: "月镜镇", anchor: "moon2", theme: "镜湖", curio: ["月影小镜匣", "芦苇编风灯"], craft: "月湖银露茶", slots: [["moon2",1],["水",2]], value: 110, eff: { mp: 24, mood: 8, kind: "drink" }, iconC: "good-curio_box", iconT: "good-potion_moontea", tint: "#a29bfe",
    lore: "镇上的老人说，把月光苔压在镜匣底下，半夜醒来能看见湖面的影子在呼吸。" },
  { city: "hollow", name: "翠谷村", anchor: "grain1", theme: "麦田", curio: ["麦秆编小帽", "谷仓草蜻蜓"], craft: "翠谷蜜麦饼", slots: [["grain1",2],["甜",1]], value: 48, eff: { hunger: 26, energy: 8, kind: "drink" }, iconC: "good-curio_toy", iconT: "good-potion_pancake", tint: "#e9c46a",
    lore: "麦收后剩的碎麦秆编的小玩意儿。插在草帽上，跑起来的时候像只真的虫在翅膀底下抖。" },
  { city: "redcliff", name: "赤崖港", anchor: "ore2", theme: "赤岩矿港", curio: ["赤砂磨石坠", "矿灯小摆件"], craft: "赤崖盐烤鱼干", slots: [["fish1",1],["盐" in FLOOR_TAG ? "盐" : "海",1],["矿",1]], value: 60, eff: { hunger: 32, hp: 20, kind: "drink" }, iconC: "good-curio_gembox", iconT: "good-potion_grill", tint: "#e76f51",
    lore: "红土崖下敲下来的赤矿石，用麻绳穿了挂在门口。矿港的孩子拿它当护身符，说比铁哨子硬。" },
  { city: "mosstone", name: "苔石镇", anchor: "reed1", theme: "苔湖", curio: ["苔纹小石镇", "芦苇纸镇尺"], craft: "苔泉清润饮", slots: [["reed1",2],["water1",1]], value: 42, eff: { mp: 18, hunger: 12, kind: "drink" }, iconC: "good-curio_inkstone", iconT: "good-potion_herbbrew", tint: "#6a994e",
    lore: "湖边青石上长的一层软苔拓在石镇背面。压在信纸上，连纸角都带着一点湖水的凉。" },
  { city: "amberhold2", name: "铁石城", anchor: "ore2", theme: "山城炉火", curio: ["小齿轮风铃", "矿灯铜徽章"], craft: "炉边暖姜汤", slots: [["ore2",1],["火",1],["水",2]], value: 90, eff: { energy: 24, hunger: 14, hp: 25, kind: "drink" }, iconC: "good-curio_clockwork_fish", iconT: "good-potion_warm", tint: "#e07a5f",
    lore: "大锻炉底下扫出来的废齿轮串成一串，风一吹就叮当响。铁石城的工匠说这叫「铁雨声」。" },
  { city: "deercreek", name: "巨木城", anchor: "bark2", theme: "巨木林", curio: ["树皮拓画筒", "香柏小木哨"], craft: "巨木菌菇浓汤", slots: [["cap2",2],["bark2",1]], value: 88, eff: { hunger: 30, hp: 18, kind: "drink" }, iconC: "good-curio_featherpen", iconT: "good-potion_stew", tint: "#7f5539",
    lore: "从倒下的老树干上剥下的一圈薄皮，卷成小筒挂在窗口。凑近闻还有树脂和雨水的味道。" },
  { city: "pinewind", name: "玛卡镇", anchor: "herb2", theme: "魔法林缘", curio: ["绒苔精灵瓶", "发光菌夜灯"], craft: "玛卡林露煎茶", slots: [["herb2",2],["water2",1]], value: 116, eff: { mp: 30, mood: 10, kind: "drink" }, iconC: "good-curio_glass", iconT: "good-potion_clear", tint: "#57cc99",
    lore: "玛卡镇的孩子从小就学认苔藓：哪一种绒绒的不能碰，哪一种瓶子里养一周会开白色的小花。" },
  { city: "manaliaacad", name: "马纳利亚学园城", anchor: "pow2", theme: "学园", curio: ["宿舍墨水瓶座", "星轨书签夹"], craft: "夜读醒神糖饮", slots: [["pow2",1],["甜",1],["水",2]], value: 120, eff: { mp: 26, energy: 18, mood: 4, kind: "drink" }, iconC: "good-curio_inkstone", iconT: "good-potion_acad_focus", tint: "#7b2cbf",
    lore: "照着高年级学生的笔记插图做的小文具。摆在桌上像模像样，就是写起字来偶尔会沾一手亮粉。" },
  { city: "stonestep", name: "法拉镇", anchor: "flower2", theme: "药草镇", curio: ["铃兰压花框", "药根小香囊"], craft: "法拉花露蜜饮", slots: [["flower2",2],["dew2",1]], value: 128, eff: { hp: 35, mood: 10, kind: "drink" }, iconC: "good-curio_pressedflower", iconT: "good-potion_bloom", tint: "#ffafcc",
    lore: "用白铃兰压在薄木片中间做的小框。花香早散了，可每逢下雨天，木片又会泛起一点甜味。" },
  { city: "bluebay", name: "卡米希尔平原", anchor: "grain2", theme: "金穗平原", curio: ["金穗草环", "谷仓风标摆件"], craft: "金穗蜂蜜热饮", slots: [["grain2",2],["honey2",1],["water1",1]], value: 132, eff: { hunger: 36, energy: 20, kind: "drink" }, iconC: "good-curio_winchime", iconT: "good-potion_honey", tint: "#f4a261",
    lore: "金穗麦的芒比普通的麦长一倍，编成指环大小的草环挂在窗前，太阳一照满地都是碎金。" },
  { city: "saltlake", name: "卡伦西亚山谷", anchor: "crystal1", theme: "晶矿山谷", curio: ["晶簇镇纸座", "紫晶小挂坠"], craft: "晶谷清泉冷萃", slots: [["crystal1",1],["water2",2]], value: 176, eff: { mp: 40, sp: 30, kind: "drink" }, iconC: "good-curio_orb", iconT: "good-potion_aetherbrew", tint: "#9d4edd",
    lore: "山谷晶矿里掰下来的小块共生晶。对着光看，里面像冻着一汪很深的水。" },
  { city: "greenstone", name: "霜脊山谷", anchor: "ice2", theme: "雪谷", curio: ["冰棱小吊坠", "雪绒保暖袋"], craft: "雪谷热莓饮", slots: [["ice2",1],["berry2",2]], value: 142, eff: { energy: 28, hunger: 20, hp: 20, kind: "drink" }, iconC: "good-curio_moonstone", iconT: "good-potion_frostsoup", tint: "#48bfe3",
    lore: "冰棱磨圆了尖角用银线穿起来，握着冰手，贴一会儿反而觉得暖和——守山人管这叫「醒神石」。" },
  { city: "goldwheat", name: "艾尔米西亚湖", anchor: "dew2", theme: "湖光", curio: ["银露琉璃珠", "湖畔芦苇书签"], craft: "湖光月露茶", slots: [["dew2",2],["moon2",1]], value: 135, eff: { mp: 32, mood: 14, kind: "drink" }, iconC: "good-curio_glass", iconT: "good-potion_moontear_tea", tint: "#72efdd",
    lore: "清晨从湖草叶尖收的第一滴露凝进琉璃珠里。摇晃的时候，里面总像有一小片湖在晃。" },
  { city: "skyport", name: "卡拉米尔云港", anchor: "gear2", theme: "飞艇空港", curio: ["铜齿轮飞机模型", "云帆风向旗"], craft: "空港云汽特饮", slots: [["gear2",1],["star3",1],["水",2]], value: 185, eff: { energy: 30, mp: 20, kind: "drink" }, iconC: "good-curio_puppet", iconT: "good-potion_sky_soda", tint: "#4cc9f0",
    lore: "用报废飞艇上的小齿轮拼的一只带翅膀的飞艇。翅膀上弦真的会转，码头的孩子人手一只。" },
  { city: "anvil", name: "夜空遗迹", anchor: "star3", theme: "星夜遗迹", curio: ["星砂许愿瓶", "古柱拓片卷"], craft: "遗迹星辉露", slots: [["star3",2],["moon2",1]], value: 185, eff: { mp: 38, hp: 25, kind: "drink" }, iconC: "good-curio_starmap_mini", iconT: "good-potion_ether", tint: "#c77dff",
    lore: "瓶子底的星砂是从断石柱缝里一点点筛出来的。摇一摇，能在黑处亮一小会儿。" },
  { city: "lampwick", name: "夜星湾", anchor: "shell2", theme: "灯塔海湾", curio: ["珍珠贝小灯", "灯塔铜哨"], craft: "星湾海味浓汤", slots: [["shell2",1],["fish2",1],["水",2]], value: 128, eff: { hunger: 34, hp: 25, kind: "drink" }, iconC: "good-curio_lantern_mini", iconT: "good-potion_sea", tint: "#ffd166",
    lore: "把珍珠贝磨薄了罩在小灯罩上，灯光透过贝纹变成彩虹色，像海湾晚上的碎浪。" },
  { city: "cloudtop", name: "云顶湖", anchor: "ice2", theme: "云上寒湖", curio: ["云顶冰晶球", "雪岭石风铃"], craft: "云顶暖身甜汤", slots: [["ice2",1],["甜",2],["水",1]], value: 136, eff: { hunger: 24, energy: 28, mood: 8, kind: "drink" }, iconC: "good-curio_crystalball", iconT: "good-potion_warm", tint: "#a8dadc",
    lore: "冰晶封在透明薄壳里，手捧着不化。云顶湖的人说这是把山顶的雪景揣进了兜里。" },
  { city: "gullport", name: "卡拉米特浮岛", anchor: "wood2", theme: "重建浮岛", curio: ["栈桥木拼岛", "绳结挂饰"], craft: "匠人坚果麦包", slots: [["wood2",1],["谷",2],["果",1]], value: 118, eff: { hunger: 34, energy: 12, kind: "drink" }, iconC: "good-curio_driftwood", iconT: "good-potion_nutri", tint: "#bc6c25",
    lore: "用修栈桥剩下的边角木料拼的小浮岛模型。岛上的小房子只有指甲盖大，烟囱还歪着一点。" },
  { city: "duneport", name: "希米尔德浮岛", anchor: "flower3", theme: "浮岛花海", curio: ["压花书签册", "夜葵花环坠"], craft: "花海花露蜜露", slots: [["flower3",2],["dew2",1]], value: 134, eff: { mood: 16, mp: 24, kind: "drink" }, iconC: "good-curio_glassflower", iconT: "good-potion_sky_clear", tint: "#f72585",
    lore: "希米尔德的花开得太疯，当地人把落下来的花瓣夹进薄册子压干，一页能夹七种颜色。" },
];

for (const spec of CITY_SPECS) {
  const am = RG.AREA_MAPS[spec.city];
  const cityPlaceList = CT.CITIES[spec.city].places;
  const guildP = cityPlaceList.find((p) => p.id === "guild") || cityPlaceList.find((p) => p.enter === "guild");
  const guildId = guildP ? guildP.id : "guild";
  // 主产素材校验：必须存在于 MATERIALS 且不是限量料（保证能采/能买）
  assert(AL.material(spec.anchor) && !LIM_SET.has(spec.anchor), `${spec.city} anchor 不可用 ${spec.anchor}`);
  const anchorMat = AL.material(spec.anchor);
  // 两件本城 curio：槽位 = anchorMat.id + 通用标签，阶位控制在该城料能接住的范围（value 阈值 & 标签地板都不超过 anchorTier 或 +1）
  spec.curio.forEach((cName, idx) => {
    const cId = `curio_local_${spec.city}_${idx + 1}`;
    const secondTag = idx === 0 ? "草" : (spec.city === "skyport" || spec.city === "amberhold2" ? "矿" : "木");
    // 第 1 件固定 T1（基础价 < 86，槽位地板 ≤1 阶），保证炼金 1 级新玩家到任何城都买得到本城地方小物；
    // 第 2 件用本地主产素材做进阶款（T2 为主）。
    const T1_ANCHOR = {"salin":"shell1","frostgate":"snow1","mirror":"ink1","hollow":"grain1","redcliff":"stone1","mosstone":"reed1","amberhold2":"scrap1","deercreek":"cap1","pinewind":"reed1","manaliaacad":"ink1","stonestep":"ash1","bluebay":"flower1","saltlake":"salt1","greenstone":"ice1","goldwheat":"water1","skyport":"feather1","anvil":"scrap1","lampwick":"salt1","cloudtop":"snow1","gullport":"shell1","duneport":"berry1"};
    const firstMat = AL.material(T1_ANCHOR[spec.city]) || anchorMat;
    const lowFloorTag = idx === 0 ? (firstMat[4][0] || "草") : secondTag;
    const slots = idx === 0 ? [[firstMat[0], 1], [lowFloorTag, 1]] : [[secondTag, 2], [spec.anchor, 1]];
    const value = idx === 0 ? (anchorMat[2] >= 2 ? 72 : 52) : (anchorMat[2] >= 2 ? 102 : 92);
    // 文案：第 1 件用 lore，第 2 件单独给一句以 cName 和本地主产素材为主角的独立文案，避免两件共用同一句简介
    const lore2Map = {
      salin: "用潮汐盐浸过的麻绳和碎贝壳编的挂件，挂在窗边叮叮当当地响，是萨林水手带给家里人的小玩意儿。",
      frostgate: "兽角磨空做成的小哨子，吹起来声音又低又长，像边关墙头上刮过的风，守关人拿它联络山口两头的人。",
      mirror: "湖边芦苇晒干了编的灯架子，点一小节蜡烛放进去，水面上的倒影比灯还亮。月镜镇的人傍晚爱提一个去湖边。",
      hollow: "把麦穗搓成细细的辫，再绕成一只小蜻蜓。村里的孩子别在草帽上，跑过田埂时翅膀一翘一翘的。",
      redcliff: "破铜片敲成的小矿灯壳，里面放一颗石蜡。赤崖港的老矿工习惯在收工前把它摆在门口，给晚归的人照个亮。",
      mosstone: "湖边芦苇秆劈成细条压平做的镇尺，压书页不卷边。苔石镇写药方的人家案头都有一根。",
      amberhold2: "黄铜片压出来的小圆章，正面刻着一座小锻炉。铁石城工匠学堂的学徒出师时都爱揣一枚在兜里。",
      deercreek: "香柏木削成的细口哨，吹起来清清脆脆。巨木城的护林人用它跟林子里的人打招呼，一声长两声短。",
      pinewind: "把发光菌晾干封进小木罩里做的夜灯，晚上透出一点温柔的绿光，放在床头连梦都是林子的味道。",
      manaliaacad: "铜丝弯成星轨样子的小书签，夹进书里只露出一角小星星。学园图书馆的借阅桌上常备一小碟。",
      stonestep: "药根晒干后装进细麻布小袋，缝在枕边散着淡淡的苦香。法拉镇药圃的孩子人手一只。",
      bluebay: "柳条和铜丝做的小风标，箭头指着风来的方向。平原上的农夫看它就知道明天麦子晒得干不干。",
      saltlake: "紫水晶原石磨掉棱角留下的小小一块，用银线缠了挂在颈间。晶矿镇的人相信它能让心静下来。",
      greenstone: "雪绒塞进厚布缝成的小暖袋，随身带着不占地方。雪谷旅社的老板娘会在客人出门前塞一个到他们手里。",
      goldwheat: "湖边的硬芦苇剖开压平做成的书签，刻着几笔水波纹。翻书的时候像能听见艾尔米西亚湖的水声。",
      skyport: "旧船帆布裁成的小三角旗，用细绳拴在杆子上，风一吹就知道往哪边飘。空港的地勤班人手一面。",
      anvil: "在遗迹断柱的刻纹上铺纸拓下来的拓片，卷成细细一轴系上红绳。字迹大多认不全了，但纹路特别好看。",
      lampwick: "灯塔换下来的旧铜哨擦得锃亮，挂在脖子上很有分量。夜星湾的渔夫出海前习惯摸一摸它讨个平安。",
      cloudtop: "雪山脚下捡的花岗岩小石 drilled 出的孔，串成风铃挂在屋檐下——待我修一下措辞",
      gullport: "船缆拆下来的麻绳打的同心结，挂在包上寓意「平安靠岸」。重建浮岛的老水手最爱打这种结。",
      duneport: "把夜葵的花瓣和叶片压平做成的小坠子，封在透明树脂里像一朵不会谢的小花。",
    };
    let text = idx === 0 ? (spec.lore || spec.descC) : lore2Map[spec.city];
    if (spec.city === "cloudtop" && idx === 1) text = "湖边花岗岩磨出圆孔做成的小挂坠，用草绳穿起来挂在屋檐下，风一吹轻轻碰着，发出闷闷的石音。";
    if (spec.city === "redcliff" && idx === 0) text = "红土崖下的矿脉石在河水里冲圆了棱角，用麻绳穿起来挂在脖子上，石头上的铁锈红像极了赤崖傍晚的岩壁。";
    if (spec.city === "frostgate" && idx === 0) text = "软乎乎的羊毛混着雪绒塞满的小皮袋，外面缝了一层防风布。关墙下守夜的人把它揣在怀里，能暖和半宿。";
    if (spec.city === "redcliff" && idx === 1) text = "小铁皮裁成的矿灯外壳，里面搁一小截蜡烛，顶上钻了几个透气孔。赤崖港的矿工夜里沿着栈道走，远远就能看见它一晃一晃。";
    const row = [cId, cName, "curio", slots, value, { localShop: true }, text];
    addRecipe(row, { model: "B", kind: "local_curio", city: spec.city, iconBase: idx === 0 ? spec.iconC : "good-curio_winchime", tint: spec.tint });
    cityShelfExtra[spec.city] = cityShelfExtra[spec.city] || [];
    cityShelfExtra[spec.city].push(cId);
  });
  // 每城 1 份专属料理 potion：questOnly，由本城地方任务 1 发图纸
  const potId = `potion_local_${spec.city}`;
  const effP = { ...spec.eff, kind: "drink", questOnly: true };
  addRecipe([potId, spec.craft, "potion", spec.slots.map(([k, n]) => [k, n]), spec.value, effP, `${spec.name}本地风味的吃食，用的是这一带才有的${anchorMat[1]}。`], { model: "B", kind: "local_potion", city: spec.city, iconBase: spec.iconT, tint: spec.tint });

  // 地方任务 A（本城公会触发）：累计获得本地主产素材 N 个 → 奖金币 + 地方料理图纸
  // 注意 gained 键只认素材 id：当主产是 T2 料要求数量适中（25~40），T1 料（40~60）。
  const gainNeed = anchorMat[2] >= 3 ? 15 : anchorMat[2] === 2 ? 30 : 50;
  const taskAId = `local_${spec.city}_harvest`;
  assert(!TASK_IDS.has(taskAId) && !tasks.some((t) => t.id === taskAId), `任务 id 冲突 ${taskAId}`);
  TASK_IDS.add(taskAId);
  tasks.push({
    id: taskAId, kind: "local", city: spec.city,
    title: `${spec.name}的${anchorMat[1]}`,
    desc: `${spec.name}的公会贴着一张请托：最近镇上做${spec.craft}缺这一味本地料，谁手里攒够 ${gainNeed} 份「${anchorMat[1]}」（累计采到过就算，不用交），就去工会柜台领这张老厨子手抄的配方吧。`,
    trigger: { kind: "place", city: spec.city, place: guildId },
    turnIn: { kind: "place", city: spec.city, place: guildId },
    need: { type: "gained", material: spec.anchor, count: gainNeed },
    reward: { gold: Math.round(spec.value * 1.8), recipeId: potId },
    _localNote: `累计获得 ${anchorMat[1]} ×${gainNeed}（按到手总账算，卖掉了也算）`,
  });

  // 地方任务 B（本城公会触发）：本地趣味跑腿/讨伐，奖励本城标志素材若干（直接入库材料）+ 金币
  const spots = (am?.spots || []).map((s) => PL.PLACES.find((p) => p.id === s.id)).filter(Boolean);
  const spot = spots[(spec.city.length) % spots.length] || spots[0];
  const taskBId = `local_${spec.city}_rounds`;
  assert(!TASK_IDS.has(taskBId) && !tasks.some((t) => t.id === taskBId), `任务 id 冲突 ${taskBId}`);
  TASK_IDS.add(taskBId);
  const tripNeed = 4;
  tasks.push({
    id: taskBId, kind: "local", city: spec.city,
    title: `${spec.name}街坊跑腿`,
    desc: spot ? `镇上杂货铺的老板娘想请人顺路去${spot.label}附近瞧瞧，前后跑够 ${tripNeed} 趟回来报个平安，她就把攒下的${anchorMat[1]}送你一包。` : `镇上请你出门多走动走动，前后跑够 ${tripNeed} 趟回来报个平安，就把攒下的${anchorMat[1]}送你一包。`,
    trigger: { kind: "place", city: spec.city, place: guildId },
    turnIn: { kind: "place", city: spec.city, place: guildId },
    need: { type: "counter", key: "trip", count: tripNeed },
    reward: { gold: 120 + gainNeed * 2, materialId: spec.anchor, count: anchorMat[2] >= 3 ? 4 : 6 },
    _localNote: `累计出门远征 ${tripNeed} 趟（出门就计数，回来交付）`,
  });
}

// ═══════════════════════════════════════════════════════════════════
// 模型 C：恶搞工具 14 件（盲盒 randomShop）+ 恶搞饰品 12 件（questOnly，由 12 条恶搞任务发图纸）
// ═══════════════════════════════════════════════════════════════════
const JOKE_TOOLS_GEN = [
  ["gear_joke_magnifier_sieve", "放大镜筛子", [["矿",1],["光",1]], 92, { slot: "tool", job: "herb", rare: 0.32, extra: -0.2 }, "筛眼只有针尖大，再配上放大镜，只准好看的草叶进篓子——半篓都是碎末。", "good-gear_joke_scholar_compass" ],
  ["gear_joke_picky_hook", "挑食的鱼钩", [["铁" in FLOOR_TAG ? "铁" : "矿",1],["羽",1]], 78, { slot: "tool", job: "fishing", rare: 0.3, extra: -0.25 }, "嫌小鱼不够肥，嫌水草太普通。挂上饵以后它自己先挑三拣四。", "good-gear_fishing" ],
  ["gear_joke_hole_cloak", "漏风的矿工斗篷", [["皮",2],["兽",1]], 110, { slot: "tool", job: "mining", extra: 0.45, energy: -0.15 }, "披在身上像个破帐篷，风从洞里灌进来——可矿石顺着风就滚进背篓了。", "good-gear_lamp" ],
  ["gear_joke_greedy_gloves", "连指贪心手套", [["皮",3]], 88, { slot: "tool", extra: 0.3, duration: 0.18 }, "五根手指头缝成两只大熊掌，抓一把顶别人三把，就是系鞋带要花十分钟。", "good-gear_gloves" ],
  ["gear_joke_whistle_lamp", "口哨提灯", [["矿",1],["木",1]], 72, { slot: "tool", night: true, extra: 0.12, rare: -0.08 }, "火苗一跳它就吹一声口哨，黑路照得亮，手也跟着多探两下——就是稀奇货被吓跑了几成。", "good-gear_lamp" ],
  ["gear_joke_scarecrow_net", "稻草人抄网", [["草",2],["木",2]], 58, { slot: "tool", job: "herb", extra: 0.42, rare: -0.18 }, "网兜做成稻草人模样，虫子不敢来，连灵药也不敢在这附近长。", "good-gear_basket" ],
  ["gear_joke_echo_pick", "回音铁镐", [["矿",2],["石",1]], 120, { slot: "tool", job: "mining", extra: 0.35, duration: 0.2 }, "敲一下山壁会替你多敲一下。多出来的矿落地有声，你多听一遍回音也是好的。", "good-gear_pick" ],
  ["gear_joke_magnet_basket", "跑偏磁铁篓", [["矿",1],["机",1]], 146, { slot: "tool", extra: 0.22, rare: -0.22 }, "见铁就吸，连路边的破铁皮都吸在篓底。省得空手回来，就是背起来死沉。", "good-gear_basket2" ],
  ["gear_joke_singing_rod", "爱唱歌的鱼竿", [["木",2],["甜",1]], 92, { slot: "tool", job: "fishing", extra: 0.35, rare: -0.2 }, "鱼线一绷紧它就哼小曲，鱼群围过来看热闹，正经咬钩的大鱼都在外圈听。", "good-gear_fishing" ],
  ["gear_joke_sleepy_sickle", "打瞌睡镰刀", [["草",2],["木",1]], 84, { slot: "tool", job: "herb", rare: 0.22, duration: 0.15 }, "割两下就要停下来打个小盹。慢归慢，它闭着眼睛都能摸到最水灵的那棵草。", "good-gear_sickle" ],
  ["gear_joke_tiny_basket", "巴掌大的背篓", [["草",1],["皮",1]], 38, { slot: "tool", extra: -0.25, rare: 0.2 }, "小到只装得下宝贝。换句话说，除了宝贝别的也装不进来。", "good-gear_basket" ],
  ["gear_joke_boomerang_axe", "回力小柴刀", [["木",1],["矿",1]], 64, { slot: "tool", job: "herb", extra: 0.3, energy: -0.1 }, "扔出去自己会飞回来——顺便捎带两根别的树枝，有时候也会顺便吓你一跳。", "good-gear_woodaxe" ],
  ["gear_joke_dragon_scale_net", "借来的龙鳞网", [["龙",1],["皮",2]], 175, { slot: "tool", job: "fishing", rare: 0.35, duration: 0.15 }, "借的时候说好只用一个时辰，结果人家直接送你了。沉是沉了点，水里的东西不敢不给面子。", "good-gear_fishing" ],
  ["gear_joke_moss_compass", "长蘑菇的罗盘", [["木",2],["菌",1]], 86, { slot: "tool", duration: -0.15, rare: -0.12 }, "指针早就被蘑菇顶歪了，但它坚决不认路，非指哪条近路不可。", "good-gear_compass" ],
];
for (const [id, name, slots, value, eff, desc, iconBase] of JOKE_TOOLS_GEN) {
  addRecipe([id, name, "gear", slots, value, { ...eff, shopOnly: true, randomShop: true }, desc], { model: "C", kind: "joke_tool", iconBase, tint: "#d4a373" });
}

const FAMILY_K2 = {
  昆虫: "killBug", 飞鸟: "killBird", 植物: "killPlant", 妖精: "killElement", 元素生物: "killElement", 地精: "killGoblin",
};
const NEW_JOKE_TRINKETS = [
  { key: "bugwhisper", name: "虫语者胸针", fam: "昆虫", pct: 0.28, slots: [["草",2],["甜",1]], value: 82, city: "salin", need: { type: "counter", key: "killBug", count: 80 }, taskTitle: "跟蜜蜂讲道理", taskDesc: "萨林郊外养蜂的老爷爷非说有人偷了他的蜂，争执不下时要你证明自己不怕虫——先去打跑八十只虫子再来跟他说理。", desc: "一枚镶着干蝴蝶翅膀的胸针。蜜蜂蝴蝶见了你都想凑近说两句，于是被打得更顺手了。", iconBase: "good-gear_joke_goblinbadge" },
  { key: "birdchaser", name: "赶鸟铜锣", fam: "飞鸟", pct: 0.28, slots: [["矿",1],["羽",1]], value: 95, city: "hollow", need: { type: "counter", key: "killBird", count: 80 }, taskTitle: "麦田里的敲锣人", taskDesc: "翠谷村的麦穗刚熟就被鸟啄，村长在麦田边上挂了面破铜锣，谁要能敲跑八十只鸟，锣就送给谁当纪念。", desc: "巴掌大的小铜锣，挂在腰间走一步响一声。鸟听见这动静就炸窝，打鸟的人也听得到方向。", iconBase: "good-gear_joke_goggles" },
  { key: "rootpuller", name: "拔草小铁牌", fam: "植物", pct: 0.3, slots: [["矿",2],["草",1]], value: 108, city: "deercreek", need: { type: "counter", key: "killPlant", count: 60 }, taskTitle: "跟藤蔓拔河", taskDesc: "巨木城的栈桥被藤蔓缠了三回。护林人放话：谁能清掉六十株缠人的植物，这块刻着「专业拔草」的小铁牌就归他。", desc: "一块挂在腰后的小铁牌，上面写着「别缠我」。藤蔓看了更想缠，可你一扯就能把它连根拽断。", iconBase: "good-gear_joke_golembreaker" },
  { key: "fairy_salt", name: "妖精盐瓶", fam: "妖精", pct: 0.25, slots: [["盐" in FLOOR_TAG ? "盐" : "水",2],["花",1]], value: 112, city: "pinewind", need: { type: "counter", key: "killElement", count: 120 }, taskTitle: "盐罐里的月光", taskDesc: "玛卡镇有个老怪谈：妖精怕粗盐。镇上的老太太非让你去弄够一百二十份「野地里的精灵气」给她验验，才肯把这只盐瓶给你。", desc: "一个永远倒不完的玻璃小盐瓶。妖精们嫌它呛鼻子，看见就想绕着飞——你就专挑绕不开的时候下手。", iconBase: "good-curio_soiljar" },
  { key: "slime_soap", name: "软泥皂", fam: "元素生物", pct: 0.3, slots: [["水",2],["草",1]], value: 76, city: "mosstone", need: { type: "counter", key: "killElement", count: 90 }, taskTitle: "洗不干净的软泥", taskDesc: "苔石镇洗衣妇被河边的软泥团气疯了，请你帮忙「清理」九十只元素生物——她说只要凑够这个数，就把祖传的去污皂给你。", desc: "看起来只是块半透明肥皂，打起软泥来却特别顺手，一搓就掉渣。", iconBase: "good-gear_joke_fishking" },
  { key: "goblin_socks", name: "哥布林臭袜袋", fam: "地精", pct: 0.3, slots: [["皮",1],["兽",2]], value: 88, city: "mirror", need: { type: "counter", key: "killGoblin", count: 120 }, taskTitle: "缴获的战利品", taskDesc: "月镜镇的守卫最近烦透了哥布林，托你教训它们一顿（累计击败 120 只地精）。守卫队长一高兴，把战利品袋里这只绣着骷髅头的袋子给了你。", desc: "里面装过什么都没人想细问。反正哥布林闻见这个味道就上火，红着眼睛往上冲——正好省得追。", iconBase: "good-gear_joke_goblinbadge" },
  { key: "glass_heart", name: "玻璃心挂坠", fam: "野兽", pct: 0.22, slots: [["晶",1],["光",1]], value: 140, city: "redcliff", need: { type: "counter", key: "killBeast", count: 150 }, taskTitle: "别碰我的心", taskDesc: "赤崖港有个写诗的年轻人失恋了，非说野兽看他的眼神都透着嘲讽，托你去「教育」一百五十只野兽出气，把他珍藏的玻璃心送你。", desc: "一颗薄玻璃吹的心形坠子，碰一下就叮叮响。野兽对亮闪闪的东西总要多扑两下，这时候它们后背就露出来了。", iconBase: "good-gear_joke_glasscannon" },
  { key: "loud_whistle", name: "刺耳哨子", fam: "幽灵", pct: 0.3, slots: [["矿",1],["骨",1]], value: 130, city: "bluebay", need: { type: "counter", key: "killUndead", count: 100 }, taskTitle: "夜半鬼哭狼嚎", taskDesc: "卡米希尔平原的守夜人说夜里老听见怪叫，让你去驱赶一百只亡灵生物压压惊。事成之后把这只银哨子送你。", desc: "吹出来的声音高得听不见，只有幽灵和亡灵听得直哆嗦。它们一生气就不飘了，正好挨打。", iconBase: "good-gear_joke_badluck" },
  { key: "giant_thimble", name: "巨人顶针", fam: "巨人", pct: 0.35, slots: [["矿",2],["皮",1]], value: 180, city: "stonestep", need: { type: "counter", key: "killConstruct", count: 120 }, taskTitle: "铁皮巨人的传说", taskDesc: "法拉镇的老铁匠年轻时跟巨人打过赌，说要送你枚顶针——前提是你先去帮他收拾一百二十个构造体和硬骨头。", desc: "原本只是给铁匠戴的大号铁顶针，套在手指上当指虎用。专门往大块头的膝盖上招呼。", iconBase: "good-gear_joke_golembreaker" },
  { key: "scale_polish", name: "鳞片擦亮布", fam: "巨龙", pct: 0.3, slots: [["龙",1],["皮",2]], value: 260, city: "greenstone", need: { type: "counter", key: "killDragon", count: 40 }, taskTitle: "给龙抛光的人", taskDesc: "霜脊山谷有个专做龙具保养的匠人，声称龙最恨别人把它们的鳞片擦得太亮（显得像猎物）。你替他猎四十头龙族练练手，他就把这块龙油布送你。", desc: "浸过龙油的厚绒布，擦过的兵器打在龙鳞上特别涩——龙一疼就暴躁，暴躁了就露破绽。", iconBase: "good-gear_joke_dragonslayer" },
  { key: "dragonfly_pin", name: "捕蜻竹夹", fam: "飞龙", pct: 0.32, slots: [["木",2],["羽",1]], value: 190, city: "anvil", need: { type: "counter", key: "killDragon", count: 30 }, taskTitle: "把飞龙当大蜻蜓", taskDesc: "夜空遗迹的守夜人喝高了，非说天上的飞龙都是「会喷火的大蜻蜓」，跟你打赌抓三十头飞龙试试，赌注是这副祖传的捕虫竹夹。", desc: "一副加长版捕虫竹夹，夹翼膜特别稳。飞龙看着它总觉得哪里受到了侮辱。", iconBase: "good-gear_joke_cat_charm" },
  { key: "imp_marbles", name: "恶魔玻璃弹珠", fam: "恶魔", pct: 0.28, slots: [["晶",2],["魔",1]], value: 210, city: "cloudtop", need: { type: "counter", key: "killUndead", count: 140 }, taskTitle: "弹珠赌注", taskDesc: "云顶湖有个神秘兮兮的老头，说 demons 最爱玩玻璃弹珠——让你先去赢一百四十场亡灵与恶魔的「公道」，他才肯教你把弹珠磨利的法子。", desc: "三颗装在小皮袋里的猫眼石弹珠。据说往地上一撒，恶魔都会忍不住低头看——你就趁这时候动手。", iconBase: "good-curio_orb2" },
];
for (const t of NEW_JOKE_TRINKETS) {
  const id = `gear_joke_gen_${t.key}`;
  const eff = { slot: "trinket", vsFamily: { [t.fam]: t.pct }, questOnly: true };
  // 部分小饰品带个无伤大雅的性格属性，但保持以 vsFamily 为主，不写负太多
  addRecipe([id, t.name, "gear", t.slots, t.value, eff, t.desc], { model: "C", kind: "joke_trinket", iconBase: t.iconBase, tint: "#f4a261", fam: t.fam });
  const taskId = `prank_gen_${t.key}`;
  assert(!TASK_IDS.has(taskId) && !tasks.some((x) => x.id === taskId), `任务 id 冲突 ${taskId}`);
  TASK_IDS.add(taskId);
  const placeId = CT.CITIES[t.city].places.some((p) => p.id === "guild") ? "guild" : "guild";
  tasks.push({
    id: taskId, kind: "prank", city: t.city, title: t.taskTitle, desc: t.taskDesc,
    trigger: { kind: "place", city: t.city, place: placeId },
    turnIn: { kind: "place", city: t.city, place: placeId },
    need: t.need, reward: { gold: Math.round(t.value * 1.5), recipeId: id },
  });
}

// ═══════════════════════════════════════════════════════════════════
// 模型 E：怪物 36 只（23 只启用仓库已有 foe-<id>.webp 现成立绘 + 13 只地域变体新图标）
//   严格匹配采集点 terrainFamily + env 命中 >=2 + tier 窗口。
//   数值直接按「目标采集点 tier」给基准（hp 取同阶中位附近、atk/mag/def/mdef 同阶量级），再乘个体差异。
// ═══════════════════════════════════════════════════════════════════
const TIER_BASE_STATS = {
  1: { hp: 1250, atk: 150, mag: 70, def: 45, mdef: 35, spd: 70, worth: 2 },
  2: { hp: 5900, atk: 230, mag: 110, def: 110, mdef: 75, spd: 75, worth: 3 },
  3: { hp: 5900, atk: 410, mag: 190, def: 190, mdef: 150, spd: 85, worth: 4 },
  4: { hp: 21500, atk: 540, mag: 380, def: 270, mdef: 230, spd: 90, worth: 5 },
};
// id 直接用现成图标名（foe-<id>.webp 已经存在！）
const FOE_SPECS = [
  // —— 23 只启用现成立绘 ——
  { id: "fireslime", name: "炭火软泥", tier: 2, base: "slime", fam: "元素生物", spots: ["stonestepmine", "mysticmine"], tags: ["火","土"], dropTags: ["火","土"] },
  { id: "firevine", name: "燎焰藤蔓", tier: 2, base: "vine", fam: "植物", spots: ["stonesteprail"], tags: ["火","石"], dropTags: ["火","木"] },
  { id: "firefrog", name: "焰塘蛙", tier: 2, base: "frog", fam: "野兽", spots: ["stonestepmine"], tags: ["火","水"], dropTags: ["火","兽"] },
  { id: "firebee", name: "火星蜂", tier: 2, base: "bee", fam: "昆虫", spots: ["stonestepflowerplain", "pinewindgrove"], tags: ["火","花"], dropTags: ["花","甜"] },
  { id: "firegoblin", name: "燃火哥布林", tier: 2, base: "goblin", fam: "地精", spots: ["stonesteprail", "ambermine"], tags: ["火","矿"], dropTags: ["矿","机"] },
  { id: "frostfrog", name: "冻沼蛙", tier: 2, base: "frog", fam: "野兽", spots: ["saltlakepool", "greenstoneice"], tags: ["冰","水"], dropTags: ["冰","水"] },
  { id: "frostmouse", name: "雪窖田鼠", tier: 2, base: "mouse", fam: "野兽", spots: ["greenstonesnow", "amberlumber"], tags: ["冰","草"], dropTags: ["谷","冰"] },
  { id: "holybat", name: "圣铃蝠", tier: 2, base: "bat", fam: "飞鸟", spots: ["skyportdock", "acadhighland"], tags: ["光","羽"], dropTags: ["羽","光"] },
  { id: "holygoblin", name: "银辉哥布林", tier: 2, base: "goblin", fam: "地精", spots: ["skyportyard", "acadhighland"], tags: ["光","矿"], dropTags: ["光","矿"] },
  { id: "holyslime", name: "晨露软泥", tier: 2, base: "slime", fam: "元素生物", spots: ["pinewindgrove", "pinewindspring"], tags: ["光","草"], dropTags: ["草","水"] },
  { id: "holywisp", name: "白烛鬼火", tier: 2, base: "wisp", fam: "幽灵", spots: ["acadstone", "bluebayruins"], tags: ["光","灵"], dropTags: ["魔","光"] },
  { id: "shadowcrab", name: "暗甲蟹", tier: 2, base: "crab", fam: "野兽", spots: ["saltlakepool", "lampwickreef"], tags: ["魔","海"], dropTags: ["海","矿"] },
  { id: "shadowgoblin", name: "黑影哥布林", tier: 2, base: "goblin", fam: "地精", spots: ["pinewinddarkforest", "saltlakegrotto"], tags: ["魔","草"], dropTags: ["魔","矿"] },
  { id: "shadowmouse", name: "暗穴鼠", tier: 2, base: "mouse", fam: "野兽", spots: ["moundmirror", "bluebayruins"], tags: ["魔","草"], dropTags: ["兽","魔"] },
  { id: "shadowvine", name: "暗棘藤", tier: 2, base: "vine", fam: "植物", spots: ["pinewinddarkforest", "anvilnightforest"], tags: ["魔","木"], dropTags: ["木","魔"] },
  { id: "shadowwolf", name: "暗鬃狼", tier: 2, base: "wolf", fam: "野兽", spots: ["pinewinddarkforest"], tags: ["魔","兽"], dropTags: ["兽","皮"] },
  { id: "starmouse", name: "星屑田鼠", tier: 2, base: "mouse", fam: "野兽", spots: ["acadstone", "lampwicknightlake"], tags: ["星","草"], dropTags: ["星","谷"] },
  { id: "stormbee", name: "风针蜂", tier: 2, base: "bee", fam: "昆虫", spots: ["acadlawn", "goldwheatfield"], tags: ["风","羽"], dropTags: ["花","风"] },
  { id: "thundercrab", name: "雷纹蟹", tier: 2, base: "crab", fam: "野兽", spots: ["lampwicklight", "lampwickreef"], tags: ["海","风"], dropTags: ["海","盐"] },
  { id: "thunderfrog", name: "电鸣蛙", tier: 2, base: "frog", fam: "野兽", spots: ["goldwheatfall", "lampwicknightlake"], tags: ["风","水"], dropTags: ["水","风"] },
  { id: "thunderspider", name: "雷丝蛛", tier: 2, base: "minespider", fam: "昆虫", spots: ["skyportyard"], tags: ["风","机"], dropTags: ["机","矿"] },
  { id: "voidbat", name: "虚空蝠", tier: 3, base: "bat", fam: "恶魔", spots: ["cloudtopcave", "saltlakegrotto"], tags: ["魔","晶"], dropTags: ["魔","晶"] },
  { id: "voidmaw", name: "虚空吞噬兽", tier: 3, base: "jelly", fam: "元素生物", spots: ["anvilsteps", "duneportcrystal"], tags: ["魔","星"], dropTags: ["魔","星"] },
  // —— 13 只地域新变体（sharp 复用底图调色出新图标）——
  { id: "meadowsparrowling", name: "翠穗小雀", tier: 1, base: "hedgesparrow", fam: "飞鸟", spots: ["greenhollow", "barn"], tags: ["谷","草"], dropTags: ["谷","羽"], reuseIcon: "foe-hedgesparrow", iconTint: "#8bc34a" },
  { id: "lakefroghopper", name: "苔滩跳蛙", tier: 1, base: "frog", fam: "野兽", spots: ["mosstonelake", "deercreekbridge"], tags: ["水","草"], dropTags: ["水","兽"], reuseIcon: "foe-frog", iconTint: "#52b788" },
  { id: "timbermouse", name: "锯木花鼠", tier: 1, base: "mouse", fam: "野兽", spots: ["amberlumber"], tags: ["木","草"], dropTags: ["木","谷"], reuseIcon: "foe-mouse", iconTint: "#bc6c25" },
  { id: "mushroomgnat", name: "伞下小菇虫", tier: 1, base: "bee", fam: "昆虫", spots: ["deercreekmush", "lampwicknightforest"], tags: ["菌","草"], dropTags: ["菌","甜"], reuseIcon: "foe-bee", iconTint: "#bc4749" },
  { id: "stonebankcrab", name: "岸石小蟹", tier: 1, base: "crab", fam: "野兽", spots: ["deercreekcreek"], tags: ["水","石"], dropTags: ["石","海"], reuseIcon: "foe-crab", iconTint: "#8d99ae" },
  { id: "pinefawnmoth", name: "松针绒蛾", tier: 1, base: "bee", fam: "昆虫", spots: ["amberlumber", "deercreekmush"], tags: ["木","草"], dropTags: ["木","毛"], reuseIcon: "foe-grainmoth", iconTint: "#95d5b2" },
  { id: "ferrywaterskipper", name: "渡口水黾", tier: 1, base: "jelly", fam: "昆虫", spots: ["deercreekferry", "deercreekbridge"], tags: ["水","风"], dropTags: ["水","羽"], reuseIcon: "foe-jelly", iconTint: "#48cae4" },
  { id: "bluebaygrainfly", name: "麦粉飞虫", tier: 2, base: "bee", fam: "昆虫", spots: ["bluebaymill", "bluebayfield"], tags: ["风","谷"], dropTags: ["谷","花"], reuseIcon: "foe-grainmoth", iconTint: "#e9c46a" },
  { id: "cloudlampmoth", name: "云灯蛾", tier: 2, base: "bee", fam: "昆虫", spots: ["lampwickbay"], tags: ["光","海"], dropTags: ["光","花"], reuseIcon: "foe-grainmoth", iconTint: "#ffd166" },
  { id: "gullnesttalon", name: "鸥巢爪鸟", tier: 2, base: "gull", fam: "飞鸟", spots: ["gullportdock", "gullportruin"], tags: ["风","木"], dropTags: ["羽","木"], reuseIcon: "foe-gull", iconTint: "#a9def9" },
  { id: "anvilrustbeetle", name: "锈甲圣甲虫", tier: 3, base: "golem", fam: "构造体", spots: ["anvilbridge", "gullportfall"], tags: ["石","矿"], dropTags: ["矿","石"], reuseIcon: "foe-golem", iconTint: "#e76f51" },
  { id: "duneportpetalray", name: "花瓣鳐", tier: 2, base: "jelly", fam: "鱼", spots: ["duneportgarden", "duneportviolet"], tags: ["花","光"], dropTags: ["花","鳞"], reuseIcon: "foe-jelly", iconTint: "#ff70a6" },
  { id: "acadherbleafling", name: "药草小精怪", tier: 2, base: "icesprite", fam: "妖精", spots: ["stonestepgrove", "bluebaygarden"], tags: ["草","药"], dropTags: ["草","药"], reuseIcon: "foe-icesprite", iconTint: "#80ed99" },
];

// 掉落表 = 原型怪自身掉落（保留身体部位/基础产物，过滤限量料）+ 主题元素最常见的 1~2 种对应素材，
// 手工给一张「元素标签 → 推荐素材 id」映射（全部常见非限量），避免「青蛙掉山铜/狼掉龙鳞」的随机乱搭。
const ELEM_DROP_PICK = {
  火: ["ash1", "sulphur2", "fire3"],
  冰: ["ice1", "ice2", "frostmoss2"],
  风: ["feather2", "plume2", "grass2"],
  光: ["glow2", "dew2", "herb3"],
  魔: ["pow2", "ink1", "core3"],
  星: ["star3", "moon2"],
  水: ["water1", "water2"],
  海: ["shell1", "salt1"],
  晶: ["crystal1", "ice2"],
  谷: ["grain1", "nut1"],
  菌: ["cap1", "cap2"],
  花: ["flower1", "flower2"],
  石: ["stone1", "stone2"],
  木: ["wood1", "wood2"],
  草: ["grass1", "herb1"],
  皮: ["hide1", "hide2"],
  骨: ["bone2", "fang1"],
  兽: ["meat1", "meat2"],
  羽: ["feather1", "feather3"],
  机: ["scrap1", "gear2"],
  矿: ["scrap1", "ore2"],
  土: ["clay1", "sand1"],
};
function dropsForFoe(f) {
  const baseDrops = (CB.ENEMY_DROPS[f.base] || []).filter((id) => !LIM_SET.has(id) && AL.material(id));
  const out = [];
  // 先放 1 件原型标志掉落（若阶位不夸张），再放主题元素料，最后补原型第二件
  if (baseDrops[0]) out.push(baseDrops[0]);
  for (const tg of [f.tags[0], f.dropTags?.[1] || f.tags[1]].filter(Boolean)) {
    for (const mid of ELEM_DROP_PICK[tg] || []) {
      const m = AL.material(mid);
      if (!m || LIM_SET.has(mid)) continue;
      if (m[2] > f.tier + 1) continue;
      if (!out.includes(mid)) { out.push(mid); break; }
    }
  }
  if (out.length < 2 && baseDrops[1]) out.push(baseDrops[1]);
  return out.slice(0, 3);
}

for (const f of FOE_SPECS) {
  assert(!EXISTING_FOES.has(f.id) && !foes.some((x) => x[0] === f.id), `怪物 id 重复 ${f.id}`);
  const baseE = CB.ENEMIES.find((e) => e[0] === f.base);
  assert(baseE, `基准怪不存在 ${f.base}`);
  // 对每个候选点计算：地形允许 + 阶位窗口内 + 环境命中 ≥2（主题标签 + 最多 2 个与该点 env 共有的常见标签）。
  // 然后从候选点里挑「最合适、当地显式怪列表最少」的最多 3 个点作为出没地，且只保留统一的一套 tags。
  const liveSpotIds = new Set(Object.values(RG.AREA_MAPS).flatMap((a) => (a.spots || []).map((s) => s.id)));
  const listedCnt = {};
  for (const e of CB.ENEMIES) for (const s of e[9]) listedCnt[s] = (listedCnt[s] || 0) + 1;
  // 干净标签规则：怪的标签 = 主题标签本身（最多 3 个，不塞无关协标签），
  // 只挑「环境标签命中 ≥2」且地形允许、阶位在窗口内的点；显式写出的点优先，其次补足同主题的点（最多 3 个）。
  const chosenTags = f.tags.slice(0, 3);
  const candidates = [];
  const allSpotsToTry = [...new Set([...f.spots, ...PL.PLACES.filter((p) => liveSpotIds.has(p.id) && Math.abs((p.tier || 1) - f.tier) <= 1).map((p) => p.id)])];
  for (const sid of allSpotsToTry) {
    const p = PL.PLACES.find((x) => x.id === sid);
    if (!p) continue;
    if (!CB.terrainAllows(p.terrain, f.fam)) continue;
    const winOk = p.tier === 1 ? f.tier <= 2 : (f.tier >= p.tier - 1 && f.tier <= (p.tier <= 2 ? 2 : p.tier + 1));
    if (!winOk) continue;
    // poolFor 第②档：显式写进 e[9] 且标签命中 ≥1 就会优先入池（排在随机补足之前）；
    // 只要求命中 ≥1 主题标签，绝不为凑 2 个命中而给怪硬塞无关元素标签。
    const hits = chosenTags.filter((t) => (p.env || []).includes(t)).length;
    if (hits < 1) continue;
    const explicit = f.spots.includes(sid) ? 10 : 0;
    const score = explicit + Math.min(20, Math.max(0, 3 - (listedCnt[sid] || 0)) * 4) + hits * 5 - Math.abs(p.tier - f.tier) * 3;
    candidates.push({ sid, score, hits });
  }
  candidates.sort((a, b) => b.score - a.score);
  // 真实池模拟验证：把候选怪临时 push 进 CB.ENEMIES，用真 rollEncounter(force) 测各点是否真能进前 4 池。
  // 只把「真能抽到」的点写进 e[9]（图鉴出没地），避免图鉴写了但池子被 4 只满格挤掉、永远遇不到。
  const probeRow = [f.id, f.name, 6000, 230, 110, 80, 75, 75, 2, [], chosenTags];
  CB.ENEMIES.push(probeRow);
  CB.ENEMY_TIER[f.id] = f.tier;
  CB.ENEMY_TYPE[f.id] = f.fam;
  const candidatesSingle = [];
  CB.ENEMIES.push(probeRow);
  CB.ENEMY_TIER[f.id] = f.tier;
  CB.ENEMY_TYPE[f.id] = f.fam;
  try {
    for (const c of candidates) {
      probeRow[9] = [c.sid];
      const p = PL.PLACES.find((x) => x.id === c.sid);
      let hitsInPool = 0;
      for (let k = 0; k < 40; k++) {
        const enc = CB.rollEncounter(p, {}, Math.random, 1, true);
        if (enc && enc.enemy === f.id) hitsInPool++;
      }
      if (hitsInPool >= 3) candidatesSingle.push(c);
    }
  } finally {
    CB.ENEMIES.pop();
    delete CB.ENEMY_TIER[f.id];
    delete CB.ENEMY_TYPE[f.id];
  }
  // 贪心挑最多 3 个互不挤爆的点：每加一个点，检查该怪在已选+候选集合下仍能进池
  const verified = [];
  for (const c of candidatesSingle) {
    if (verified.length >= 3) break;
    const trial = [...verified, c.sid];
    // 只把本会话已产出的新怪 + 本体算进模拟池
    probeRow[9] = trial;
    CB.ENEMIES.push(probeRow);
    CB.ENEMY_TIER[f.id] = f.tier;
    CB.ENEMY_TYPE[f.id] = f.fam;
    // 连同前面已产出的新怪也保持它们各自当前 spots 不变即可
    let ok = true;
    try {
      for (const sid of trial) {
        const p = PL.PLACES.find((x) => x.id === sid);
        let n = 0;
        for (let k = 0; k < 40; k++) {
          const enc = CB.rollEncounter(p, {}, Math.random, 1, true);
          if (enc && enc.enemy === f.id) n++;
        }
        if (n < 2) { ok = false; break; }
      }
    } finally {
      CB.ENEMIES.pop();
      delete CB.ENEMY_TIER[f.id];
      delete CB.ENEMY_TYPE[f.id];
    }
    if (ok) verified.push(c.sid);
  }
  const validSpots = verified;
  assert(validSpots.length >= 1, `${f.id}(${f.name})（tags=${chosenTags}）没有任何真实池能抽到的采集点`);
  const allTags = chosenTags;
  // 数值：按基准怪的 def/mdef 偏性微调目标点 tier 的基准
  const tb = TIER_BASE_STATS[f.tier] || TIER_BASE_STATS[2];
  const defRatio = (baseE[5] || 100) / ((CB.ENEMY_TIER[baseE[0]] || 2) === 1 ? 45 : (CB.ENEMY_TIER[baseE[0]] || 2) === 3 ? 190 : 110);
  const hpRatio = (baseE[2] || 5000) / ((CB.ENEMY_TIER[baseE[0]] || 2) === 1 ? 1250 : (CB.ENEMY_TIER[baseE[0]] || 2) === 3 ? 5800 : 6050);
  const hp = Math.round((tb.hp * Math.max(0.8, Math.min(1.25, hpRatio))) / 10) * 10;
  const atk = Math.round(tb.atk * (f.magBias ? 0.85 : 1));
  const mag = Math.round(tb.mag * (f.magBias || 1));
  const def = Math.max(20, Math.round(tb.def * Math.max(0.6, Math.min(1.6, defRatio))));
  const mdef = tb.mdef;
  const spd = tb.spd;
  const worth = tb.worth;
  const drops = dropsForFoe(f);
  assert(drops.length && drops.every((d) => AL.material(d)), `${f.id} 掉落表无效 ${drops}`);
  const row = [f.id, f.name, hp, atk, mag, def, mdef, spd, worth, validSpots, allTags];
  foes.push(row);
  foeMeta[f.id] = { tier: f.tier, fam: f.fam, drops, iconFrom: f.reuseIcon || null, iconTint: f.iconTint || null, spots: validSpots };
}

// 汇总检查
const out = {
  materials,
  recipes,
  tasks,
  foes,
  foeTier: Object.fromEntries(Object.entries(foeMeta).map(([k, v]) => [k, v.tier])),
  foeType: Object.fromEntries(Object.entries(foeMeta).map(([k, v]) => [k, v.fam])),
  foeDrops: Object.fromEntries(Object.entries(foeMeta).map(([k, v]) => [k, v.drops])),
  scrollInks,
  cityShelfExtra,
};
const manifest = {
  generatedAt: new Date().toISOString(),
  recipeMeta, matMeta, foeMeta,
};

// 内检：任务奖励的 recipeId / materialId 必须存在
const allRecIds = new Set([...EXISTING_RECIPES, ...recipes.map((r) => r[0])]);
for (const t of tasks) {
  if (t.reward?.recipeId) assert(allRecIds.has(t.reward.recipeId), `任务 ${t.id} 奖励不存在配方 ${t.reward.recipeId}`);
  if (t.reward?.materialId) assert(AL.material(t.reward.materialId), `任务 ${t.id} 奖励不存在素材 ${t.reward.materialId}`);
  if (t.need?.type === "gained") assert(AL.material(t.need.material), `任务 ${t.id} need 素材不存在 ${t.need.material}`);
  // 触发/交付设施必须在该城真实存在
  const list = CT.CITIES[t.city].places;
  assert(list.some((p) => p.id === t.trigger.place), `任务 ${t.id} 触发设施 ${t.city}/${t.trigger.place} 不存在`);
  assert(list.some((p) => p.id === t.turnIn.place), `任务 ${t.id} 交付设施 ${t.city}/${t.turnIn.place} 不存在`);
}

// 统一规范化（在任何断言与写出之前）：合并重复槽位、potion 的 hp/mp/sp ×10 抵消 scaledCombat 的 ÷10、去掉内部 _localNote
for (const r of recipes) {
  const merged = [];
  for (const [w, n] of r[3]) {
    const ex = merged.find((m) => m[0] === w);
    if (ex) ex[1] += n; else merged.push([w, n]);
  }
  r[3] = merged;
  if (r[2] === "potion") {
    for (const k of ["hp", "mp", "sp"]) if (r[5][k]) r[5][k] = Math.round(r[5][k] * 10);
  }
}
for (const t of tasks) delete t._localNote;
for (const t of tasks) {
  if (t.need.type === "gained") {
    const mid = t.need.material;
    const mat = AL.material(mid);
    if (mat && t.desc && !t.desc.includes(mat[1])) t.desc += "（要的素材是「" + mat[1] + "」，累计采到就算数，不用交实物）";
  }
}

console.log(JSON.stringify({
  write: WRITE,
  newMaterials: materials.length,
  newRecipes: recipes.length,
  byModel: Object.values(recipeMeta).reduce((m, x) => { m[x.model] = (m[x.model] || 0) + 1; return m; }, {}),
  byKind: Object.values(recipeMeta).reduce((m, x) => { m[x.kind] = (m[x.kind] || 0) + 1; return m; }, {}),
  newTasks: tasks.length,
  taskKinds: tasks.reduce((m, x) => { m[x.kind] = (m[x.kind] || 0) + 1; return m; }, {}),
  newFoes: foes.length,
  localShelfCities: Object.keys(cityShelfExtra).length,
}, null, 2));

if (WRITE) {
  const banner = "// 由 scripts/gen-content-models.mjs --write 自动生成（2026-12-31 模型 A/B/C/E）。\n// 全部为固定 id 静态表；改内容请改生成器再重跑，不要手改本文件。\n";
  const js = banner + "export default " + JSON.stringify(out, null, 2) + ";\n";
  fs.writeFileSync(path.join(ROOT, "src/core/gencontent-data.mjs"), js, "utf8");
  fs.writeFileSync(path.join(ROOT, "scripts/.gencontent-manifest.json"), JSON.stringify(manifest, null, 2), "utf8");
  console.log("已写出 src/core/gencontent-data.mjs（", recipes.length, "配方 /", tasks.length, "任务 /", foes.length, "怪物 ）");
}

