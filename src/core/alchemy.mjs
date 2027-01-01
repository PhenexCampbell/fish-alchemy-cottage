// 炼金工房的静态资料：素材、配方、品质、掉落。
// 全部数据都放这里，world.mjs 只管状态与规则，不要再抄一份名单。
import { createHash } from "node:crypto";
import { MAX_TIER } from "./levels.mjs";
import { AREA_MAPS } from "./region.mjs";
import { PLACES } from "./places.mjs";

// ── 素材 ───────────────────────────────────────────────
// [id, 名称, 阶级(1普通/2优良/3稀有), 基础价值, 标签[]]
// 标签是通用语法：配方里写「草」「矿」就任何草/矿都能顶，写具体 id 则只认那一种。
import { SKILL_BOOK } from "./skillbook.mjs";
// 2026-11-20 用户 m09721「描述部分，没有写具体消耗多少体力多少魔力」
// ⇒ 技能描述里要把这一手到底扣多少 SP / MP 写出来，口径必须和战斗里真正扣的
//   那一套（vitals.mjs 的 costVitals：战技·X 双扣、X·Y 只扣蓝、战技只扣体力）一致，
//   所以直接把那个函数借过来算，别在描述里另写一份判据。
import { costVitals } from "./vitals.mjs";
// 2026-12-12 用户 m12537 / m12923：配方阶位改成以编辑器里配的为准，所以这里要读技能树布局。
import { layoutTierOf } from "./skilltree-runtime.mjs";
// 2026-12-31 模型 A/B/C/E 批量生成内容（固定 id 静态表，必须在 REC / MAT 等 Map 建表前并入）
import GENCONTENT from "./gencontent-data.mjs";
import { CITY_STORY_RECIPES, CITY_STORY_DESC } from "./citystory-data.mjs";
import { RECIPES_T34GC, RECIPE_T34GC_FLAGS, RECIPE_T34GC_DESC, RECIPE_T34GC_SOURCE } from "./recipes-t34gc-data.mjs";
import { RECIPES_T3PS, RECIPE_T3PS_SOURCE, RECIPE_T3PS_DESC, RECIPE_T3PS_INK } from "./recipes-t3ps-data.mjs";
import { EXTRA_FILTER_MATERIALS, EXTRA_FILTER_MATERIAL_DESC } from "./spot-elements-data.mjs";
import { isAnimalMaterial, hasCustomPool, materialHitsSelection } from "./spot-elements.mjs";
export { hasCustomPool, isAnimalMaterial };
export { GENCONTENT };

export const MATERIALS = [
  ["wood1", "庭木枝", 1, 4, ["木"]],
  ["herb1", "青苔", 1, 3, ["草"]],
  ["leaf1", "三叶草", 1, 3, ["草"]],
  ["berry1", "树莓", 1, 5, ["果", "甜"]],
  ["stone1", "砂岩", 1, 3, ["石"]],
  ["ore2", "铁矿石", 2, 12, ["矿"]],
  ["ore3", "山铜", 3, 40, ["矿", "火"]],
  ["water1", "清泉水", 1, 2, ["水"]],
  ["fish1", "溪鱼", 1, 6, ["鱼", "水"]],
  ["shell1", "小贝壳", 1, 4, ["海"]],
  ["shell2", "珍珠贝", 2, 18, ["海", "水"]],
  ["fang1", "哥布林牙", 1, 7, ["兽"]],
  ["hide1", "粗皮革", 1, 6, ["兽"]],
  ["scrap1", "破铜片", 1, 5, ["矿", "机"]],
  ["gear2", "古代齿轮", 2, 22, ["机"]],
  ["core3", "魔石", 3, 55, ["魔", "矿"]],
  ["pow2", "幽暗粉", 2, 16, ["魔", "草"]],
  ["salt1", "潮汐盐", 1, 4, ["海", "甜", "盐"]],
  ["glass2", "海玻璃", 2, 14, ["海", "光"]],
  ["cap1", "圆蘑", 1, 4, ["菌"]],
  ["glow2", "发光菌", 2, 15, ["菌", "光"]],
  ["grain1", "麦穗", 1, 3, ["谷"]],
  ["flower1", "野花", 1, 4, ["花", "甜"]],
  ["honey2", "野蜂蜜", 2, 13, ["甜"]],
  ["fire3", "火晶", 3, 48, ["火", "矿"]],
  ["sulphur2", "硫磺", 2, 11, ["火", "硫"]],
  ["obs3", "黑曜石", 3, 42, ["石", "火"]],
  ["star3", "星砂", 3, 60, ["星", "光"]],
  ["moon2", "月光苔", 2, 20, ["星", "草"]],
  ["dew2", "银露", 2, 17, ["水", "光"]],
  // ── 2026-11-08 扩充（用户：「素材类型和图纸可以再多做一些」）──
  ["wood2", "香柏木", 2, 14, ["木"]],
  ["herb3", "月见草", 3, 34, ["草", "光"]],
  ["fish2", "银鳞鱼", 2, 15, ["鱼", "水", "鳞"]],
  ["crab2", "礁石蟹", 2, 13, ["海", "兽"]],
  ["clay1", "陶土", 1, 3, ["土"]],
  // ── 限量素材：采集地采不到，只能商店 / 委托 / 随机事件拿到 ──
  ["silk2", "银丝", 2, 24, ["布"]],
  ["resin2", "琥珀树脂", 2, 20, ["木", "甜", "树脂"]],
  ["ember2", "余烬砂", 2, 18, ["火"]],
  ["feather2", "风羽", 2, 16, ["风"]],
  ["pearl3", "月光珍珠", 3, 70, ["海", "光", "珍珠"]],
  ["magic3", "星辉结晶", 3, 66, ["星", "魔", "星辉"]],
  // ── 动物素材：皮 / 骨 / 肉（2026-11-08 用户 m10785「皮骨肉等动物素材」）──
  ["hide2", "柔软皮毛", 2, 22, ["兽", "皮"]],
  ["hide3", "鳞纹硬皮", 3, 52, ["兽", "皮"]],
  ["bone2", "兽骨", 2, 16, ["兽", "骨"]],
  ["bone3", "巨兽骨", 3, 44, ["兽", "骨"]],
  ["horn2", "兽角", 2, 21, ["兽", "骨"]],
  ["tusk3", "巨牙", 3, 40, ["兽", "骨"]],
  ["meat1", "兽肉", 1, 8, ["兽", "肉"]],
  ["meat2", "禽腿肉", 2, 15, ["兽", "肉"]],
  // ── 水果（用户：「各种比如苹果这些水果」）──
  ["apple1", "野苹果", 1, 6, ["果", "甜"]],
  ["grape1", "野葡萄", 1, 5, ["果", "甜"]],
  ["berry2", "蓝莓", 2, 11, ["果", "甜"]],
  ["peach2", "蜜桃", 2, 13, ["果", "甜"]],
  ["lemon1", "酸柠", 1, 4, ["果", "酸"]],
  // ── 更多草（用户：「草也有很多」）──
  ["grass1", "长叶草", 1, 2, ["草"]],
  ["herb2", "药草", 2, 9, ["草", "药"]],
  ["moss2", "绒苔", 2, 8, ["草", "水"]],
  ["reed1", "芦苇", 1, 3, ["草", "木"]],
  ["feather1", "鸟羽", 1, 5, ["兽", "羽"]],
  ["egg1", "鸟蛋", 1, 6, ["兽", "蛋"]],
  ["stone2", "河石", 2, 10, ["石"]],
  // ── 第四批：把素材铺到 100 种（用户 m10894「各种不同的素材 100 种左右」）──
  // 草
  ["grass2", "蒲草", 1, 4, ["草", "木"]],
  ["moss3", "浮萍", 1, 2, ["草", "水"]],
  ["herb4", "金线草", 3, 42, ["草", "光"]],
  ["herb5", "苦艾", 2, 12, ["草", "药"]],
  ["root2", "药根", 2, 11, ["草", "药"]],
  // 花
  ["flower2", "白铃兰", 2, 14, ["花", "光"]],
  ["flower3", "红罂粟", 2, 16, ["花", "甜"]],
  ["flower4", "夜葵", 3, 32, ["花", "星"]],
  // 果、谷、坚果
  ["apple2", "蜜苹果", 2, 12, ["果", "甜"]],
  ["orange1", "橙子", 1, 7, ["果", "甜", "酸"]],
  ["melon2", "香瓜", 2, 15, ["果", "甜"]],
  ["nut1", "栗子", 1, 6, ["果", "谷"]],
  // 菌
  ["cap2", "伞蘑", 1, 5, ["菌"]],
  ["cap3", "黑木耳", 1, 4, ["菌", "水"]],
  ["glow3", "荧丝菇", 3, 36, ["菌", "光"]],
  // 木
  ["wood3", "铁木", 3, 38, ["木", "矿"]],
  ["branch1", "枯枝", 1, 2, ["木"]],
  ["bark2", "树皮", 2, 10, ["木", "药"]],
  // 石、矿、砂
  ["stone3", "花岗岩", 2, 12, ["石"]],
  ["ore4", "秘银", 3, 58, ["矿", "光"]],
  ["gem2", "紫水晶", 3, 64, ["石", "光", "晶"]],
  ["sand1", "细砂", 1, 2, ["土", "石"]],
  ["crystal1", "晶簇", 3, 50, ["石", "光", "晶"]],
  // 水、海
  ["water2", "山泉水", 2, 9, ["水", "药"]],
  ["salt2", "海盐块", 2, 12, ["海", "甜", "盐"]],
  ["coral2", "珊瑚枝", 2, 18, ["海", "石"]],
  ["fish3", "灯笼鱼", 3, 40, ["鱼", "水", "光"]],
  ["eel1", "鳗鱼", 2, 16, ["鱼", "兽"]],
  ["fish_bass", "鲈鱼", 2, 18, ["鱼", "水"]],
  ["shell3", "螺旋壳", 2, 16, ["海"]],
  // 兽：皮、骨、肉、爪、尾、鳞、毛、奶、黏液
  ["claw2", "利爪", 2, 14, ["兽", "骨"]],
  ["tail1", "兽尾", 1, 9, ["兽", "皮"]],
  ["wool2", "羊毛", 2, 13, ["兽", "毛"]],
  ["milk1", "兽奶", 1, 7, ["兽", "水", "奶"]],
  ["scale2", "硬鳞", 2, 15, ["兽", "海", "鳞"]],
  ["slime2", "黏液", 1, 4, ["兽", "水"]],
  ["feather3", "彩羽", 3, 30, ["兽", "光", "羽"]],
  // 杂项
  ["ink1", "墨汁", 1, 8, ["水", "魔"]],
  ["ash1", "灰烬", 1, 3, ["火", "土"]],
  ["wax1", "蜂蜡", 2, 12, ["甜", "药"]],
  // ── 2026-11-09 用户 m12050：「多添加几种素材和合成公式，可以先不放到地图采集，
  //    作为委托随机事件等奖励，以后扩展地图后再开放采集」──
  // 这批全是「限量」（采集地表里一个都没有），来源：委托奖励 / 城里随机事件 / 小卖部。
  ["essence3", "灵素", 3, 90, ["魔", "灵"]],
  ["starstone3", "星陨石", 3, 85, ["星", "石"]],
  ["dragonsaliva3", "龙涎", 3, 95, ["兽", "魔"]],
  ["glass3", "琉璃砂", 2, 30, ["土", "火"]],
  ["bloodink3", "龙血墨", 3, 88, ["魔", "水"]],
  ["silk3", "天蚕丝", 3, 76, ["布", "光"]],
  ["royaljelly2", "蜂王浆", 2, 34, ["甜", "药"]],
  ["moonstone3", "月长石", 3, 72, ["光", "石"]],
  ["plume2", "白鹭羽", 2, 26, ["风", "光"]],
  ["deepcoral3", "深海珊瑚", 3, 80, ["海", "光"]],
  // ── 2026-11-12 用户 m20052：新增「冰」「龙」两个属性 + 四阶素材 ──
  // 冰系：霜脊山 / 卡斯雪山 / 龙眠雪山产；水系怪物不再挂冰系怪，靠标签自动分开。
  ["ice1", "霜晶", 1, 5, ["冰", "石"]],
  ["ice2", "冰棱", 2, 19, ["冰", "晶"]],
  ["ice3", "寒髓", 3, 54, ["冰", "魔"]],
  ["ice4", "永冻之心", 4, 150, ["冰", "晶", "光"]],
  // 龙系：只有龙眠雪山产（四阶图）。龙涎 / 龙血墨仍是限量料，不在这里。
  ["dragon1", "龙鳞屑", 1, 9, ["龙", "皮", "鳞"]],
  ["dragon2", "幼龙鳞", 2, 30, ["龙", "皮", "骨", "鳞"]],
  ["dragon3", "龙鳞", 3, 78, ["龙", "皮", "骨", "鳞"]],
  ["dragon4", "龙心石", 4, 170, ["龙", "晶", "星辉"]],
  // 龙眠雪山顺带的一批高阶灵气料（给它凑够四阶该有的掉落池）
  ["snow1", "雪绒", 1, 6, ["冰", "草"]],
  ["frostmoss2", "霜苔", 2, 21, ["冰", "草"]],
  // ── 2026-11-16 用户 m01157：「可以预先把 456阶的先预设」──
  // 五阶 12 条、六阶 12 条。原先 5/6 阶一条料都没有，玩家练上去也没东西可采。
  ["aether5", "以太晶", 5, 240, ["晶", "星辉", "魔"]],
  ["stariron5", "陨铁", 5, 230, ["矿", "星", "火"]],
  ["voidbloom5", "虚空花", 5, 210, ["草", "魔", "灵"]],
  ["phoenixfeather5", "不死鸟羽", 5, 260, ["羽", "火", "光"]],
  ["dragonbone5", "龙脊骨", 5, 250, ["骨", "龙", "兽"]],
  ["abyssscale5", "深渊鳞", 5, 245, ["鳞", "海", "兽"]],
  ["moontear5", "月泪石", 5, 235, ["石", "光", "珍珠"]],
  ["frostcore5", "霜心晶", 5, 255, ["冰", "晶", "魔"]],
  ["thunderore5", "雷纹矿", 5, 220, ["矿", "石", "风"]],
  ["spiritwood5", "灵纹木", 5, 200, ["木", "灵", "药"]],
  ["goldsand5", "神砂", 5, 215, ["土", "石", "光"]],
  ["bloodamber5", "血珀", 5, 270, ["树脂", "甜", "魔"]],
  ["eternal6", "永恒之核", 6, 620, ["晶", "星辉", "光"]],
  ["dragonheart6", "古龙心", 6, 700, ["龙", "魔", "晶"]],
  ["voidcore6", "虚空之核", 6, 560, ["魔", "晶", "灵"]],
  ["worldstone6", "世界树石", 6, 520, ["石", "光", "木"]],
  ["abyssgate6", "深渊之门的碎屑", 6, 480, ["矿", "魔", "骨"]],
  ["phoenixheart6", "凤凰心羽", 6, 540, ["羽", "火", "光"]],
  ["starfall6", "坠星核", 6, 580, ["星", "石", "火"]],
  ["frosteternal6", "永寂冰髓", 6, 500, ["冰", "晶", "灵"]],
  ["lifeseed6", "生命之种", 6, 450, ["谷", "草", "光"]],
  ["soulgem6", "神魂玉", 6, 470, ["晶", "灵", "光"]],
  ["worldbark6", "世界树的树皮", 6, 430, ["木", "光", "药"]],
  ["titanbone6", "泰坦骨", 6, 490, ["骨", "兽", "光"]],
  // ── 2026-12-23 用户 m03437（A 方案「补高阶料」）：给缺高阶的族补同族高阶料，
  //    并挂到对应阶位的采集点（见 EXTRA_OWN）。补这些是为了让「主料必须 ≥ 配方阶」成立。
  ["egg2", "巨鸟蛋", 2, 22, ["兽", "蛋"]],
  ["water4", "灵泉水", 4, 130, ["水", "药"]],
  ["silk4", "云缎", 4, 150, ["布", "光"]],
  ["silk5", "星纱", 5, 240, ["布", "光"]],
  ["silk6", "幻绸", 6, 520, ["布", "光"]],
  ["hide4", "兽王皮", 4, 145, ["兽", "皮"]],
  ["hide5", "深渊皮", 5, 235, ["兽", "皮"]],
  ["hide6", "泰坦皮", 6, 500, ["兽", "皮"]],
  ["gear3", "精钢齿轮", 3, 52, ["机", "矿"]],
  ["gear4", "秘银机芯", 4, 140, ["机", "矿", "火"]],
  ["sulphur3", "硫晶", 3, 50, ["火", "硫"]],
  ["acid2", "浓酸", 2, 20, ["酸", "水"]],
  ["acid3", "蚀骨酸", 3, 48, ["酸", "水"]],
  ["acid4", "熔金酸", 4, 145, ["酸", "水"]],
  ["acid5", "虚空酸", 5, 235, ["酸", "水"]],
  ["acid6", "灭菌酸", 6, 500, ["酸", "水"]],
  ["flower5", "幽兰", 4, 135, ["花", "光"]],
  // ── 2026-12-23 补缺（主料阶位门槛实施后扫出的 6 个断档）：
  //    营养膏 T2 主料「谷」只有 T1/T6；血墨法杖/星辉魔导球/魔导吊坠 T4 主料「木」只有 T1~T3/T5；
  //    龙骨系与星纹系 T4 主料只有 T5；磐石药剂 T4 主料「土」只有 T1/T2/T5；云银锭 T3 主料「风」只有 T2/T5。
  ["grain2", "金穗麦", 2, 24, ["谷", "光"]],
  ["wood4", "铁心木", 4, 140, ["木", "矿"]],
  ["bone4", "巨龙骨髓", 4, 145, ["骨", "龙", "兽"]],
  ["star4", "星核砂", 4, 140, ["星", "光"]],
  ["ash4", "炽灰", 4, 135, ["土", "火"]],
  ["feather4", "雷鸟羽", 3, 50, ["风", "羽"]],
];
for (const row of GENCONTENT.materials || []) {
  if (!MATERIALS.some((m) => m[0] === row[0])) MATERIALS.push(row);
}
for (const row of EXTRA_FILTER_MATERIALS) {
  if (!MATERIALS.some((m) => m[0] === row[0])) MATERIALS.push(row);
}
const MAT = new Map(MATERIALS.map((m) => [m[0], m]));
export const material = (id) => MAT.get(id) || MATERIALS.find((m) => m[4]?.includes(id)) || null;
export const materialSlotExists = (slot) => !!material(slot);

// 每个「族」（草/木/光…）里最低可以从采集拿到的阶级。
// 用来判断玩家是不是「舍得往上用好料」—— 见 brew() 里的 upgraded 奖励。
const TAG_FLOOR = new Map();
for (const [, , tier, , tags] of MATERIALS) {
  for (const t of tags || []) {
    const cur = TAG_FLOOR.get(t);
    if (cur === undefined || tier < cur) TAG_FLOOR.set(t, tier);
  }
}
export function minTierOfWant(want) {
  const own = MAT.get(want);
  if (own) return own[2];
  const floor = TAG_FLOOR.get(want);
  return floor === undefined ? 0 : floor;
}

// 重量级素材：任何采集地的 loot 表里都不该出现它们（用 probe-materials 守着）。
// 来源只有三处：小卖部、委托奖励、城里的随机事件。
export const LIMITED_MATERIALS = [
  "silk2",
  "resin2",
  "ember2",
  "feather2",
  "pearl3",
  "magic3",
  // 2026-11-09 m12050：这批只在委托/随机事件/小卖部出，采集地表里没有
  "essence3",
  "starstone3",
  "dragonsaliva3",
  "glass3",
  "bloodink3",
  "silk3",
  "royaljelly2",
  "moonstone3",
  "plume2",
  "deepcoral3",
];
export const isLimitedMaterial = (id) => LIMITED_MATERIALS.includes(id);

// ── 配方 ───────────────────────────────────────────────
// [id, 名称, 类别(potion/gear/scroll/curio), 材料槽[[标签或id, 数量]…], 基础价值, 效果]
// 效果只在 gear（装备）与 scroll（一次性）上生效，其余是商品/消耗品。
export const RECIPES = [
  ["potion_heal", "回复药水", "potion", [["草", 1], ["水", 1]], 28, { hp: 35, kind: "drink" }],
  ["potion_energy", "元气药水", "potion", [["果", 1], ["甜", 1]], 32, { energy: 30 }],
  ["potion_calm", "安神香", "potion", [["菌", 1], ["草", 1]], 26, { mood: 12 }],
  ["potion_warm", "暖身药", "potion", [["火", 1], ["水", 1]], 46, { energy: 18, hunger: 12 }],
  ["potion_clear", "明目露", "potion", [["光", 1], ["水", 1]], 40, { energy: 16 }],
  ["potion_night", "夜行药", "potion", [["星", 1], ["菌", 1]], 60, { energy: 26 }],
  ["scroll_gather", "采集卷轴", "scroll", [["草", 1], ["谷", 1]], 36, { type: "gather", buff: { extra: 0.25, rare: 0.15 }, trips: 2 }],
  ["scroll_lucky", "幸运卷轴", "scroll", [["星", 1], ["花", 1]], 70, { type: "luck", buff: { rare: 0.3, extra: 0.2 }, trips: 3 }],
  ["scroll_home", "归途卷轴", "scroll", [["机", 1], ["光", 1]], 52, { type: "home" }],
  ["gear_gloves", "采集手套", "gear", [["兽", 1], ["草", 1]], 62, { slot: "gloves", rare: 0.12 }],
  ["gear_boots", "旅人靴", "gear", [["兽", 1], ["矿", 1]], 70, { slot: "foot", duration: -0.12 }],
  // 护符是挂着的饰品，不是护甲 —— 饰品有两格，它跟鳞片指环各占一格。
  ["gear_charm", "鲸鱼护符", "gear", [["海", 1], ["光", 1]], 86, { slot: "trinket", rare: 0.08, energy: 0.06 }],
  // 2026-12-23 用户 m04162：矿工灯挪到一阶 → 投料从「机×1+光×1」改成「机×1+火×1」。
  // 「光」这个标签最低只有二阶（海玻璃/发光菌），会把整张配方顶到二阶；「火」一阶就有灰烬。
  ["gear_lamp", "矿工灯", "gear", [["机", 1], ["火", 1]], 75, { slot: "tool", night: true }],
  ["gear_basket", "藤编篓", "gear", [["木", 1], ["草", 1]], 55, { slot: "tool", extra: 0.12, job: "herb" }],
  ["curio_lens", "鉴赏镜", "curio", [["光", 1], ["矿", 1]], 48, {}],
  ["curio_bell", "鲸鱼风铃", "curio", [["木", 1], ["海", 1]], 40, {}],
  ["curio_candle", "香薰蜡烛", "curio", [["甜", 1], ["花", 1]], 44, {}],
  ["curio_ink", "墨水瓶", "curio", [["魔", 1], ["水", 1]], 66, {}],
  ["curio_toy", "鲸鱼布偶", "curio", [["兽", 1], ["甜", 1]], 50, {}],
  ["curio_orb", "星象仪", "curio", [["星", 1], ["机", 1]], 96, {}],
  // ── 武器与防具 ──
  // 战斗属性：atk 物攻 / mag 魔攻 / def 物防 / mdef 魔防 / spd 速度。
  // skill 表示「穿着它就临时能用这个技能」，卸下就没了；学会之后才永久可用。
  ["gear_staff", "木杖", "gear", [["木", 2], ["光", 1]], 68, { slot: "hand", atk: 30, mag: 60, spd: 10, skill: "sb010" }],
  ["gear_sword", "铜短剑", "gear", [["矿", 2], ["机", 1]], 92, { slot: "hand", atk: 120, spd: 20, skill: "sb008" }],
  ["gear_wand", "鲸鱼法杖", "gear", [["星", 1], ["魔", 1], ["木", 1]], 160, { slot: "hand", atk: 20, mag: 180, mdef: 30, skill: "sb010" }],
  ["gear_shield", "鲸鱼鳞盾", "gear", [["海", 2], ["矿", 1]], 130, { slot: "offhand", def: 130, mdef: 50, skill: "sb028" }],
  ["gear_armor", "皮甲", "gear", [["兽", 2], ["草", 1]], 96, { slot: "charm", def: 80, mdef: 30, hp: 150, skill: "sb005" }],
  ["gear_ring", "鳞片指环", "gear", [["海", 1], ["光", 1]], 74, { slot: "trinket", mdef: 70, spd: 10, skill: "sb009" }],
  // ── 技能卷轴：学会之后那个技能永久可用，不再依赖装备 ──
  // ── 2026-11-08 扩充（用户：「图纸可以再多做一些」）──
  // 普通线：只吃采集地能采到的东西，保证「自己也能做出来」。
  ["potion_dream", "入梦药", "potion", [["草", 1], ["菌", 1], ["水", 1]], 54, { mood: 16, energy: 8 }],
  ["potion_iron", "铁皮药", "potion", [["矿", 1], ["兽", 1]], 62, { energy: 20, hunger: 8 }],
  ["potion_sea", "海风饮", "potion", [["海", 1], ["果", 1]], 44, { hunger: 18, mood: 6 }],
  ["curio_mobile", "贝壳风铃", "curio", [["海", 2], ["木", 1]], 58, {}],
  ["curio_box", "香柏木匣", "curio", [["木", 2], ["甜", 1]], 76, {}],
  ["gear_apron", "炼金围裙", "gear", [["兽", 1], ["草", 1]], 88, { slot: "waist", def: 50, mdef: 50, bonus: 6 }],
  ["gear_gloves2", "银丝手套", "gear", [["布", 1], ["矿", 1]], 128, { slot: "gloves", rare: 0.2 }],
  ["gear_lantern", "星辉提灯", "gear", [["星", 1], ["魔", 1]], 150, { slot: "tool", night: true, rare: 0.1 }],
  // 限量线：必须用到商店/委托/随机事件才有的素材，采集地拿不到。
  ["potion_pearl", "珍珠露", "potion", [["海", 1], ["珍珠", 1]], 185, { energy: 30, mood: 14 }],
  ["curio_orb2", "星辉仪", "curio", [["星辉", 1], ["机", 1]], 180, {}],
  ["gear_ring2", "琥珀指环", "gear", [["树脂", 1], ["矿", 1], ["光", 1]], 140, { slot: "trinket", mag: 90, mdef: 40 }],
  ["scroll_return", "归乡卷轴", "scroll", [["风", 1], ["光", 1]], 110, { type: "home" }],
  // ── 2026-11-08 第二批（用户 m10787「各种装备，采集工具」，多做备用）──
  // 采集工具线：一个活计一件专用工具，加成各有侧重。
  ["gear_fishing", "鱼竿", "gear", [["木", 2], ["草", 1]], 64, { slot: "tool", rare: 0.06, extra: 0.15, job: "fishing" }],
  ["gear_sickle", "采药镰", "gear", [["矿", 1], ["木", 1]], 66, { slot: "tool", rare: 0.08, job: "herb" }],
  ["gear_pick", "鹤嘴锄", "gear", [["矿", 2], ["木", 1]], 78, { slot: "tool", extra: 0.2, job: "mining" }],
  ["gear_basket2", "兽皮背篓", "gear", [["皮", 1], ["草", 1]], 84, { slot: "tool", extra: 0.4, job: "herb" }],
  // 装备线：骨 / 皮做的东西，属性走「防御与耐久」方向。
  ["gear_dagger", "骨匕", "gear", [["骨", 1], ["矿", 1]], 58, { slot: "hand", atk: 70, spd: 30 }],
  ["gear_hideboots", "兽皮靴", "gear", [["皮", 1], ["木", 1]], 80, { slot: "foot", duration: -0.1, def: 30 }],
  ["gear_bonecharm", "骨饰", "gear", [["骨", 1], ["光", 1]], 72, { slot: "trinket", mdef: 60, energy: 0.04 }],
  // 2026-11-18 用户 m06394：「部分装备是头冠腰带但是没有对应的装备栏装备在护甲就很奇怪」
  // ⇒ 帽子/冠/面纱这一类改成 slot:"head"，围裙/长裙/腰带改成 slot:"waist"。
  ["gear_hat", "草帽", "gear", [["草", 2], ["皮", 1]], 60, { slot: "head", mdef: 40, spd: 10 }],
  // 消耗与商品：把水果、肉、酸也接进配方，别让新素材只能囤着。
  ["potion_apple", "苹果糖浆", "potion", [["果", 2], ["甜", 1]], 42, { mood: 14, hunger: 14 }],
  ["potion_sour", "酸柠水", "potion", [["酸", 1], ["水", 1]], 34, { energy: 12, mood: 8 }],
  ["curio_drum", "兽皮小鼓", "curio", [["皮", 1], ["木", 1]], 68, {}],
  ["curio_bonepipe", "骨笛", "curio", [["骨", 1], ["木", 1]], 62, {}],
  // ── 第三批：把羽毛/蛋/河石这些也接进去（用户 m10787「多做点备用」）──
  ["curio_mobile2", "羽毛风铃", "curio", [["兽", 1], ["草", 1]], 54, {}],
  ["curio_egg", "彩蛋摆件", "curio", [["蛋", 1], ["花", 1]], 58, {}],
  ["potion_meat", "肉羹", "potion", [["肉", 1], ["水", 1], ["谷", 1]], 56, { hunger: 35, energy: 10 }],
  ["gear_feather", "羽饰披肩", "gear", [["兽", 2], ["皮", 1]], 96, { slot: "charm", spd: 30, mdef: 20 }],
  ["gear_stoneboots", "河石护腕", "gear", [["石", 1], ["皮", 1]], 68, { slot: "gloves", def: 30 }],
  // ── 第五批：跟着 100 种素材补的配方（用户 m10915「成品和图纸你看着办」）──
  // 药：把花、菌、海货、肉奶都吃进去。
  ["potion_bloom", "花露水", "potion", [["花", 2], ["水", 1]], 52, { mood: 18 }],
  ["potion_nutri", "营养膏", "potion", [["谷", 1], ["奶", 1], ["果", 1]], 48, { hunger: 30, energy: 14 }],
  ["potion_deep", "深海饮", "potion", [["鱼", 1], ["海", 1], ["盐", 1]], 60, { energy: 22, hunger: 12 }],
  ["potion_ash", "净灰散", "potion", [["火", 1], ["土", 1], ["药", 1]], 58, { energy: 18 }],
  ["potion_wool", "暖绒汤", "potion", [["毛", 1], ["奶", 1], ["甜", 1]], 60, { mood: 16, hunger: 12 }],
  ["potion_ink", "墨心剂", "potion", [["水", 1], ["魔", 1], ["药", 1]], 72, { energy: 20, mood: 8 }],
  // 商品：风铃、摆件、灯具一路铺。
  ["curio_wing", "羽翼挂饰", "curio", [["兽", 1], ["花", 1], ["甜", 1]], 74, {}],
  ["curio_eggcup", "蛋壳小灯", "curio", [["蛋", 1], ["光", 1]], 66, {}],
  ["curio_coral", "珊瑚摆件", "curio", [["海", 2], ["石", 1]], 82, {}],
  ["curio_gembox", "水晶镇纸", "curio", [["石", 1], ["光", 1], ["魔", 1]], 110, {}],
  ["curio_inkstone", "墨玉砚", "curio", [["石", 2], ["水", 1]], 88, {}],
  ["curio_woolbag", "羊毛暖袋", "curio", [["毛", 2], ["草", 1]], 70, {}],
  // 装备：补主手/副手/护甲/饰品/工具各线。
  ["gear_ironsword", "铁木长剑", "gear", [["木", 1], ["矿", 2], ["火", 1]], 140, { slot: "hand", atk: 160, spd: 10, skill: "sb008" }],
  ["gear_gemwand", "紫晶短杖", "gear", [["石", 1], ["光", 1], ["木", 1]], 150, { slot: "hand", mag: 150, mdef: 40, skill: "sb010" }],
  ["gear_coralshield", "珊瑚圆盾", "gear", [["海", 2], ["石", 1], ["皮", 1]], 145, { slot: "offhand", def: 150, mdef: 60 }],
  ["gear_scalearmor", "硬鳞甲", "gear", [["兽", 2], ["海", 1], ["矿", 1]], 155, { slot: "charm", def: 160, mdef: 40, hp: 260, skill: "sb035" }],
  // 2026-12-23：毛料只到二阶，「主料 ≥ 配方阶」后三阶做不出 → 主料改成「兽」（兽族有 3 阶鳞纹硬皮）。
  ["gear_woolcoat", "羊毛披风", "gear", [["兽", 2], ["皮", 1]], 105, { slot: "charm", mdef: 60, duration: -0.06 }],
  ["gear_moonring", "月华戒", "gear", [["草", 1], ["光", 1], ["星", 1]], 135, { slot: "trinket", mag: 70, spd: 30 }],
  ["gear_compass", "旅者罗盘", "gear", [["机", 1], ["石", 1], ["光", 1]], 92, { slot: "tool", duration: -0.1 }],
  ["gear_gloves3", "皮革护手", "gear", [["皮", 2], ["矿", 1]], 96, { slot: "gloves", def: 40, rare: 0.1 }],
  ["gear_hat2", "花冠", "gear", [["花", 2], ["草", 1]], 62, { slot: "head", spd: 20, mdef: 20 }],
  ["gear_belt", "皮腰带", "gear", [["皮", 1], ["兽", 1]], 70, { slot: "waist", def: 30, energy: 0.03 }],
  // 技能卷轴：把剩下没学会的技能也做成卷轴。
  // ── 2026-11-09 第六批（用户 m12050「多添加几种素材和合成公式」）──
  // 这批吃的是「限量素材」：采集地拿不到，只能靠委托 / 随机事件 / 小卖部。
  // 槽位直接写素材 id（而不是标签），因为它们各自是独一份的，用标签反而会连到别的东西上。
  ["potion_essence", "灵素药", "potion", [["essence3", 1], ["水", 1], ["草", 1]], 235, { energy: 40, mood: 12 }],
  ["potion_starfall", "星落饮", "potion", [["starstone3", 1], ["星", 1], ["水", 1]], 268, { energy: 34, hunger: 20, mood: 16 }],
  ["potion_dragon", "龙涎散", "potion", [["dragonsaliva3", 1], ["药", 1], ["火", 1]], 268, { energy: 45 }],
  ["curio_glass", "琉璃花插", "curio", [["glass3", 1], ["花", 2]], 120, {}],
  ["curio_moonstone", "月石吊坠", "curio", [["moonstone3", 1], ["光", 1]], 215, {}],
  ["curio_deepcoral", "深海珊瑚灯", "curio", [["deepcoral3", 1], ["光", 1], ["机", 1]], 248, {}],
  ["gear_dragonscale", "龙鳞护甲", "gear", [["dragonsaliva3", 1], ["兽", 2], ["矿", 1]], 270, { slot: "charm", def: 180, mdef: 80, hp: 350 }],
  ["gear_bloodwand", "血墨法杖", "gear", [["bloodink3", 1], ["木", 2], ["星", 1]], 280, { slot: "hand", mag: 200, mdef: 50, skill: "sb010" }],
  ["gear_silkgloves", "天蚕手套", "gear", [["silk3", 1], ["布", 1], ["矿", 1]], 263, { slot: "gloves", rare: 0.3, extra: 0.2 }],
  ["gear_plumecape", "白鹭羽披", "gear", [["plume2", 2], ["皮", 1]], 175, { slot: "charm", spd: 40, duration: -0.08 }],
  ["gear_jellyring", "蜂王戒", "gear", [["royaljelly2", 1], ["矿", 1], ["光", 1]], 155, { slot: "trinket", mag: 80, energy: 0.05 }],
  ["gear_starpick", "星陨镐", "gear", [["starstone3", 1], ["矿", 2], ["木", 1]], 243, { slot: "tool", extra: 0.45, rare: 0.12, job: "mining" }],
  // ── 2026-11-09 第七批技能卷轴（用户 m12687：「再加点技能，可以参考网游洛奇的技能…
  //    战斗，弓箭，魔法，炼金术，生活技能等等，还有音乐技能」）──
  // 每类给 4~5 个，卷轴本身也是商品：做得出来、卖得掉、学得会。
  // ── 2026-11-17 移除尾巴（用户 m02472：「把尾巴技能和装备取消」）──
  // 原「第八批：尾巴」的九件尾击装备整批删除；尾击机制（tailChance/tailPower/
  // tailMagic/tailDouble）与「尾巴」装备格一并移除，第 9 到第 18 行是留档说明。
  // ── 龙系套装（用户 m20052）────────────────────────────────────────────
  // 材料主线：龙鳞屑 → 幼龙鳞 → 龙鳞 → 龙心石，配龙眠雪山/卡斯雪山的寒髓与永冻之心。
  // 基础价值全部 ≥200，所以这一套天然是四阶（炼金 Lv31+ 才学得会、摆得平）。
  ["gear_dragonfang", "龙牙剑", "gear", [["dragon3", 2], ["火", 1], ["矿", 1]], 410, { slot: "hand", atk: 220, spd: 20, pierce: 0.1, skill: "sb008" }],
  ["gear_dragonbone_shield", "龙骨巨盾", "gear", [["dragon3", 1], ["骨", 2], ["冰", 1]], 278, { slot: "offhand", def: 200, mdef: 100, guard: 0.1, skill: "sb066" }],
  ["gear_dragonscale_gloves", "龙鳞护手", "gear", [["dragon2", 2], ["皮", 1], ["矿", 1]], 214, { slot: "gloves", def: 80, mdef: 40, hp: 150, rare: 0.18 }],
  ["gear_dragonarmor", "龙鳞胸甲", "gear", [["dragon3", 2], ["dragon4", 1], ["矿", 1]], 572, { slot: "charm", def: 220, mdef: 120, hp: 550 }],
  ["gear_dragonboots", "龙皮长靴", "gear", [["dragon2", 1], ["皮", 2], ["冰", 1]], 208, { slot: "foot", def: 60, spd: 30, hp: 180, duration: -0.14 }],
  ["gear_dragonpick", "龙角镐", "gear", [["dragon3", 1], ["冰", 2], ["矿", 2]], 245, { slot: "tool", extra: 0.5, rare: 0.16, job: "mining" }],
  ["gear_dragonring", "龙心戒", "gear", [["dragon4", 1], ["晶", 1], ["星辉", 1]], 528, { slot: "trinket", mag: 110, mdef: 70, energy: 0.06 }],
  // ── 魔导器（2026-11-16 用户 m13207：「技能要和装备绑定…如果石混合属性的就需要
  //    特殊装备（类似魔女武装这种，需要复杂合成）」）──
  // 主手三件，atk 与 mag 同时 >0 ⇒ combat 的 weaponKindOf 会判成 hybrid（魔导器），
  // 法杖系与兵器系的技能在它手里都能用，这是「混合」的唯一入口。
  // 料全走三阶以上的限量素材 + 三槽，逼着玩家去龙眠雪山、深海、遗迹凑齐。
  ["gear_hybrid_orb", "星辉魔导球", "gear", [["magic3", 1], ["moonstone3", 1], ["木", 2]], 320,
    { slot: "hand", atk: 90, mag: 170, mdef: 350, skill: "sb090" }],
  ["gear_hybrid_staff", "龙心魔导杖", "gear", [["dragon4", 1], ["essence3", 1], ["ore4", 1]], 545,
    { slot: "hand", atk: 130, mag: 250, mdef: 400, pierce: 0.08, skill: "sb070" }],
  ["gear_hybrid_blade", "月影魔导刃", "gear", [["ice4", 1], ["dragon3", 2], ["starstone3", 1]], 618,
    { slot: "hand", atk: 220, mag: 190, spd: 20, crit: 0.1, skill: "sb084" }],
  ["gear_clover_ring", "四叶草指环", "gear", [["草",2],["光",1]], 96,
    {slot: "trinket", rare: 0.1, energy: 0.08, mag: 50},
    "四片叶子压进树脂里做的戒指，戴久了会微微发热。据说找到它的人很难再丢东西。"],
  ["gear_clover_charm", "四叶草护符", "gear", [["草",2],["花",1]], 104,
    {slot: "charm", mdef: 70, hp: 140, mood: 0.05},
    "晒干的一枝压在粗布上，缝得歪歪扭扭。挂在脖子上，走夜路时心里踏实些。"],
  ["gear_clover_boots", "四叶草软靴", "gear", [["草",2],["兽",1]], 112,
    {slot: "foot", spd: 30, duration: -0.1},
    "鞋底编进了晒软的草茎，踩在碎石上没什么声。走起来轻，就是不太耐穿。"],
  ["gear_clover_gloves", "四叶草手套", "gear", [["草",2],["木",1]], 122,
    {slot: "gloves", rare: 0.16, extra: 0.15},
    "指头尖染成了淡绿，摸什么都能多留一层。采东西的时候最管用。"],
  ["gear_clover_lamp", "四叶草灯", "gear", [["草",2],["甜",1]], 134,
    {slot: "tool", night: true, extra: 0.12, job: "herb"},
    "灯罩里塞了一把会自己发亮的草叶，不用点也不会灭。"],
  ["gear_ether_blade", "以太长剑", "gear", [["aether5",1],["stariron5",1]], 480,
    {slot: "hand", atk: 300, mag: 120, spd: 30, skill: "sb008"},
    "剑刃里封着一层流动的淡光，挥起来像划开一段水。握久了掌心会发烫。"],
  ["gear_star_bulwark", "陨铁巨盾", "gear", [["stariron5",2],["goldsand5",1]], 470,
    {slot: "offhand", def: 280, mdef: 160, hp: 300, skill: "sb134"},
    "盾面全是砸出来的凹坑，每一个坑都还在往下掉细小的火星。"],
  ["gear_phoenix_pick", "不死鸟镐", "gear", [["phoenixfeather5",1],["stariron5",1]], 455,
    {slot: "tool", extra: 0.45, rare: 0.14, job: "mining"},
    "镐头点着一小簇不灭的火。敲在石头上会溅出一片细碎的光点，那些光点常常带着东西回来。"],
  ["gear_spirit_quiver", "灵纹背篓", "gear", [["spiritwood5",2],["voidbloom5",1]], 465,
    {slot: "tool", extra: 0.5, night: true, job: "herb"},
    "背篓自己会微微收口，装进去的东西掉不出来。夜里篓底还透出一点冷光。"],
  ["gear_moontear_cloak", "月泪披肩", "gear", [["moontear5",1],["goldsand5",1]], 460,
    {slot: "charm", def: 260, mdef: 220, hp: 460, mag: 120},
    "披肩上的小石子会随着月相变亮变暗。满月那几夜，整件都在发光。"],
  ["potion_ether", "以太精华", "potion", [["aether5",1],["frostcore5",1]], 450,
    {energy: 80, mood: 15},
    "一小瓶会缓慢旋转的银蓝色液体，喝下去像有一阵凉风从头顶灌到脚底。"],
  ["scroll_return_all", "归途卷轴·全", "scroll", [["moontear5",1],["aether5",1]], 440,
    {type: "home"},
    "摊开能看见所有走过的路，每条路都还在发亮。用完之后那些光会一起暗下去。"],
  ["curio_star_chart", "星轨盘", "curio", [["moontear5",2],["spiritwood5",1]], 470,
    {},
    "圆盘上的刻度会自己转，转到某个位置就停下来。据说那是天的位置，不是人的。"],
  ["gear_eternal_edge", "永恒之刃", "gear", [["eternal6",1],["titanbone6",1]], 760,
    {slot: "hand", atk: 420, mag: 180, spd: 40, crit: 0.12, pierce: 0.1},
    "刃身没有一丝纹理，看进去是空的。握着它的人不太记得自己挥过几刀。"],
  ["gear_world_shield", "世界树之盾", "gear", [["worldstone6",1],["worldbark6",1]], 700,
    {slot: "offhand", def: 380, mdef: 300, hp: 800, guard: 0.12},
    "一整块沉甸甸的木头，边缘还在慢慢长。挡下东西之后会听见里面有很轻的呼吸声。"],
  ["gear_titan_tool", "泰坦采集镐", "gear", [["titanbone6",1],["worldstone6",1]], 690,
    {slot: "tool", extra: 0.7, rare: 0.22, job: "mining"},
    "骨做的镐柄，敲下去不带一丝回震。用它挖过的地方，第二天还会自己合上。"],
  ["gear_life_regalia", "生命之冠", "gear", [["lifeseed6",1],["soulgem6",1]], 720,
    {slot: "head", def: 320, mdef: 340, hp: 1200, mag: 180, energy: 0.15},
    "冠上一颗种子还在跳。戴上之后伤会一直在好，好得让人有点怕。"],
  ["potion_eternal", "永寂之露", "potion", [["frosteternal6",1],["eternal6",1]], 680,
    {energy: 100, mood: 30, hp: 600},
    "一整瓶不会化的冰髓化在水里。喝下去的一瞬间什么都听不见了，然后什么都好了。"],
  ["curio_world_seed", "生命之种的空壳", "curio", [["lifeseed6",1],["soulgem6",1]], 660,
    {},
    "种子发过芽之后留下的壳，轻得像没有。贴耳朵能听见很远的地方有风。"],
  ["scroll_world", "世界卷轴", "scroll", [["worldstone6",1],["lifeseed6",1]], 700,
    {type: "gather"},
    "整张摊开能看见这一带每一样东西的位置，看得久了会看见自己也在上面。"],
  ["gear_woodsword","木剑","gear",[["木",2],["石",1]],56,{"slot":"hand","atk":50}],
  ["gear_woodstaff","木枝法杖","gear",[["木",2],["草",1]],58,{"slot":"hand","mag":50}],
  ["gear_woodshield","木片盾","gear",[["木",2],["兽",1]],54,{"slot":"offhand","def":50}],
  ["gear_travelboots","旅行长靴","gear",[["皮",2],["布",1]],100,{"slot":"foot","spd":30,"duration":-0.06}],
  ["gear_silverblade","白银长剑","gear",[["矿",2],["光",1]],190,{"slot":"hand","atk":190,"spd":20}],
  ["gear_rimescepter","霜纹法杖","gear",[["冰",2],["晶",1]],195,{"slot":"hand","atk":30,"mag":200,"mdef":40}],
  ["gear_scaleshield","鳞片塔盾","gear",[["骨",2],["皮",1]],185,{"slot":"offhand","def":180,"mdef":70,"hp":300}],
  ["gear_dragontool","龙骨采集镐","gear",[["骨",2],["矿",1]],300,{"slot":"tool","extra":0.4,"rare":0.12,"job":"mining"}],
  // ── 四叶草系列（11 种武器 × 素坯 + 七色赋色，2026-11-17 按设定集重做）──
  // 分步合成：先炼素坯，再用同属性的料赋色。赋色版主属性 +35% 且该属性伤害 +20%。
  ["clover_staff", "四叶草·素坯", "gear", [["草",2],["石",2],["果",2]], 112, { slot: "hand", atk: 40, mag: 180, kind: "staff", desc: "四叶草芯的长杖素坯。杖芯是空的，等着一味属性灌进去，它才肯认主。" }],
  ["clover_mace", "百合·素坯", "gear", [["草",2],["石",2],["果",2]], 110, { slot: "hand", atk: 30, mag: 160, mdef: 40, kind: "staff", desc: "四叶草木整块削出来的长柄锤。锤头雕成一朵百合，砸下去时花瓣先散开，再合上。" }],
  ["clover_wand", "鸢尾·素坯", "gear", [["草",2],["石",2],["果",2]], 114, { slot: "hand", mag: 210, kind: "staff", desc: "一截鸢尾形的细杖。杖尾还留着叶子，走夜路时会一点点发亮。" }],
  ["clover_orb", "流星·素坯", "gear", [["草",2],["石",2],["果",2]], 118, { slot: "hand", atk: 80, mag: 170, kind: "hybrid", desc: "悬在掌心的四叶草球核，还没决定要化成什么。贴着耳朵能听见里面有风。" }],
  ["clover_sword", "护卫·素坯", "gear", [["草",2],["石",2],["果",2]], 116, { slot: "hand", atk: 200, def: 30, kind: "melee", desc: "护手是一片压平的四叶草。直刃，很轻，重心靠护手那边。" }],
  ["clover_bow", "狩猎·素坯", "gear", [["草",2],["石",2],["果",2]], 120, { slot: "hand", atk: 180, spd: 30, kind: "melee", desc: "弓臂是两枝活着的藤，弓弦绷着时会自己收一分。" }],
  ["clover_scythe", "收割·素坯", "gear", [["草",2],["石",2],["果",2]], 117, { slot: "hand", atk: 220, kind: "melee", desc: "长柄镰，刀刃像一片竖起来的叶子。挥起来几乎没有声音。" }],
  ["clover_axe", "破碎·素坯", "gear", [["草",2],["石",2],["果",2]], 122, { slot: "hand", atk: 240, spd: -10, kind: "melee", desc: "斧头厚得像块树桩，开刃处是四叶草心的颜色。沉，压手。" }],
  ["clover_rapier", "噬魂·素坯", "gear", [["草",2],["石",2],["果",2]], 124, { slot: "hand", atk: 190, crit: 0.06, kind: "melee", desc: "细剑，剑身缠着极细的藤。刺出去的时候，藤会先松弛一寸。" }],
  ["clover_katana", "净灵·素坯", "gear", [["草",2],["石",2],["果",2]], 126, { slot: "hand", atk: 210, spd: 20, kind: "melee", desc: "长刀，刀身有一道浅得几乎看不见的木纹。拔刀时它自己会离鞘一指。" }],
  ["clover_shield", "守护·素坯", "gear", [["草",2],["石",2],["果",2]], 113, { slot: "offhand", def: 200, mdef: 80, hp: 240, kind: "shield", desc: "盾面是一整片压实的四叶草叶脉，密得看不出接缝。" }],
  ["gear_boneboots", "龙骨战靴", "gear", [["dragon4",1],["骨",2],["矿",1]], 300, { slot: "foot", atk: 80, def: 120, spd: 20, hp: 200 }],
  ["gear_starstep", "星纹法靴", "gear", [["ice4",1],["星",2],["布",1]], 305, { slot: "foot", mag: 140, mdef: 100, spd: 20, guard: 0.05 }],
  ["gear_dragonheart_pendant", "龙心吊坠", "gear", [["dragon4",1],["晶",2],["火",1]], 340, { slot: "trinket", atk: 120, crit: 0.08, pierce: 0.08 }],
  ["gear_mooncharm", "月华护符", "gear", [["ice4",1],["月",1],["星",1]], 348, { slot: "trinket", mag: 150, mdef: 80, energy: 0.05 }],
  ["gear_dragon_gauntlet", "龙爪护手", "gear", [["dragon4",1],["兽",2],["矿",1]], 296, { slot: "gloves", atk: 90, def: 100, hp: 180 }],
  ["gear_bloodmantle", "血纹披风", "gear", [["dragon4",1],["布",2],["暗",1]], 336, { slot: "charm", def: 140, mdef: 120, hp: 400 }],
  ["gear_stariron_gloves", "陨铁护手", "gear", [["stariron5",1],["矿",2],["骨",1]], 470, { slot: "gloves", atk: 150, def: 160, hp: 300 }],
  ["gear_voidsilk_gloves", "虚空丝手套", "gear", [["voidbloom5",1],["布",2],["丝",1]], 462, { slot: "gloves", mag: 200, mdef: 140, energy: 0.05 }],
  ["gear_meteor_boots", "陨星战靴", "gear", [["stariron5",1],["皮",2],["风",1]], 476, { slot: "foot", atk: 160, def: 140, spd: 30, hp: 260 }],
  ["gear_moontear_boots", "月泪软靴", "gear", [["moontear5",1],["布",2],["水",1]], 480, { slot: "foot", mag: 200, mdef: 160, spd: 20, hp: 240 }],
  ["gear_phoenix_ring", "不死鸟指环", "gear", [["phoenixfeather5",1],["晶",2],["火",1]], 492, { slot: "trinket", atk: 140, mag: 140, hp: 300 }],
  ["gear_aether_veil", "以太面纱", "gear", [["aether5",1],["布",2],["光",1]], 486, { slot: "head", def: 200, mdef: 200, mag: 160 }],
  ["gear_titan_gauntlet", "泰坦护手", "gear", [["titanbone6",1],["陨铁",1],["骨",2]], 690, { slot: "gloves", atk: 240, def: 240, hp: 500 }],
  ["gear_eternal_silk", "永恒丝手套", "gear", [["soulgem6",1],["丝",2],["光",1]], 680, { slot: "gloves", mag: 300, mdef: 240, energy: 0.08 }],
  ["gear_worldstride", "世界行靴", "gear", [["worldbark6",1],["皮",2],["風",1]], 700, { slot: "foot", def: 260, mdef: 200, hp: 600, spd: 30 }],
  ["gear_starfall_shoes", "坠星法履", "gear", [["starfall6",1],["布",2],["星",1]], 712, { slot: "foot", mag: 340, mdef: 260, spd: 30, hp: 300 }],
  ["gear_life_crystal", "生命结晶", "gear", [["lifeseed6",1],["晶",2],["光",1]], 706, { slot: "trinket", def: 180, mdef: 180, hp: 900 }],
  ["gear_abyss_eye", "深渊之瞳", "gear", [["abyssgate6",1],["暗",2],["晶",1]], 724, { slot: "trinket", mag: 280, crit: 0.1, pierce: 0.1 }],
  ["curio_seashell", "海螺号角", "curio", [["海",1],["壳",1]], 42, {}, "贴在海螺口上听，说是有海的声音；其实只是自己耳朵里的血在响。"],
  ["curio_driftwood", "浮木小舟", "curio", [["木",1],["海",1]], 46, {}, "一块被海水磨圆的木头顶着片干叶子，放在水上会自己转。"],
  ["curio_featherpen", "羽毛笔", "curio", [["羽",1],["木",1]], 52, {}, "羽轴削得很薄，落笔有沙沙声。写下的字比说出来的话更容易赖掉。"],
  ["curio_pressedflower", "压花册", "curio", [["花",1],["草",1]], 56, {}, "每一页夹着一朵压平的花，颜色褪得很慢，像是被时间忘了。"],
  ["curio_teacup", "缺口的茶杯", "curio", [["砂石",1],["水",1]], 58, {}, "杯沿缺了一小块，倒水时会从缺口流出来一点点。她说这样正好，不会烫嘴。"],
  ["curio_winchime", "三管风铃", "curio", [["木",1],["矿",1]], 62, {}, "三根长短不一的管子，风一过就响。响的顺序永远不一样。"],
  ["curio_lantern_mini", "提灯小灯", "curio", [["光",1],["矿",1]], 70, {}, "拳头大的灯，罩子是薄矿片磨的。晚上挂在门口，能照到台阶第三级。"],
  ["curio_gomoku", "石子弹子棋", "curio", [["砂石",1],["砂石",1]], 74, {}, "黑白石子各一把，棋盘是刻在木片上的。下到一半往往就不下了。"],
  ["curio_birdnest", "空鸟巢", "curio", [["毛",1],["木",1]], 78, {}, "编得很密的小巢，里头的蛋早就飞走了。留着是因为觉得它暖。"],
  ["curio_sandglass", "双色沙漏", "curio", [["砂石",1],["晶",1]], 92, {}, "细沙里混了晶粉，漏下来会闪。半个时辰正好漏完，也可以不翻。"],
  ["curio_starmap_mini", "袖珍星图", "curio", [["星",1],["皮",1]], 108, {}, "折成四方的小星图，边角磨白了。有几颗星的位置被铅笔改过。"],
  ["curio_coralknife", "珊瑚小刀", "curio", [["壳",1],["鱼",1]], 118, {}, "刀身是整块珊瑚磨的，切果子会留下一道粉色的痕。"],
  ["curio_soiljar", "故土的罐子", "curio", [["草",1],["砂石",1]], 128, {}, "封着口的小陶罐，里面是某个地方的土。摇起来没有声音。"],
  ["curio_ribbon", "褪色丝带", "curio", [["丝",1],["花",1]], 142, {}, "原本该是很鲜的颜色，晒久了变成一种说不清的浅。系在箱子上当记号。"],
  ["curio_teapot", "三脚小壶", "curio", [["砂石",1],["火",1]], 158, {}, "壶底有三只短脚，坐在灰上很稳。壶嘴有点歪，倒的时候要往左偏一点。"],
  ["curio_puppet", "牵线木偶", "curio", [["木",1],["丝",1]], 176, {}, "关节能动，线却是断的。她说断线的木偶才是自由的，只是站不住。"],
  ["curio_clockwork_fish", "发条鱼", "curio", [["机",1],["鱼",1]], 196, {}, "拧三圈能在桌上扑腾一阵，然后侧躺不动。得再拧。"],
  ["curio_glassflower", "玻璃花", "curio", [["晶",1],["花",1]], 214, {}, "花瓣是吹出来的，薄得能看见背后的光。掉在地上就没了。"],
  ["curio_crystalball", "雾面水晶球", "curio", [["晶",1],["水",1]], 232, {}, "球里有一团散不开的雾。凑近看，雾会慢慢转成一张脸，再看就散了。"],
  ["curio_music_box", "八音匣", "curio", [["木",1],["机",1]], 248, {}, "上弦后会奏半支曲子就停，剩下的要再拧。匣底刻着一个磨平的名字。"],
  // ── 魔女系列（照设定集原名，60 件武器 + 9 件 CHARM）──
  ["witch4_fire_01", "艾尔索尔·元素之灵", "gear", [["ice4",1],["dragon4",1]], 380, { slot: "hand", kind: "melee", atk: 340, mag: 160, attr: "烈焰", attrBoost: 0.2 }],
  ["witch4_holy_02", "赫拉索尔德·神圣烈阳", "gear", [["ice4",1],["dragon4",1]], 375, { slot: "hand", kind: "melee", atk: 300, mag: 220, attr: "神圣", attrBoost: 0.2 }],
  ["witch4_thunder_03", "光电闪耀·闪光之刃", "gear", [["ice4",1],["dragon4",1]], 390, { slot: "hand", kind: "melee", atk: 360, spd: 40, crit: 0.06, attr: "雷电", attrBoost: 0.2 }],
  ["witch4_shadow_04", "布尔斯特·猩红魔刃", "gear", [["ice4",1],["dragon4",1]], 370, { slot: "hand", kind: "melee", atk: 320, crit: 0.08, pierce: 0.06, attr: "暗影", attrBoost: 0.2 }],
  ["witch4_star_05", "格拉威尔·护卫者", "gear", [["ice4",1],["dragon4",1]], 365, { slot: "hand", kind: "hybrid", atk: 240, mag: 200, def: 60, attr: "星辰", attrBoost: 0.2 }],
  ["witch4_holy_06", "净化之刃·奥术辉铋", "gear", [["ice4",1],["dragon4",1]], 400, { slot: "hand", kind: "melee", atk: 380, crit: 0.05, attr: "神圣", attrBoost: 0.2 }],
  ["witch4_star_07", "索利达尔·群星之怒", "gear", [["ice4",1],["dragon4",1]], 400, { slot: "hand", kind: "melee", atk: 350, spd: 50, attr: "星辰", attrBoost: 0.2 }],
  ["witch4_fire_08", "波拉法尔·地狱熔岩", "gear", [["ice4",1],["dragon4",1]], 395, { slot: "hand", kind: "melee", atk: 400, mag: 100, attr: "烈焰", attrBoost: 0.2 }],
  ["witch4_holy_09", "雷特卡蒂娅·神圣守护", "gear", [["ice4",1],["dragon4",1]], 405, { slot: "hand", kind: "melee", atk: 420, def: 100, mdef: 80, attr: "神圣", attrBoost: 0.2 }],
  ["witch4_earth_10", "迪卡哈莫·毁灭战锤", "gear", [["ice4",1],["dragon4",1]], 410, { slot: "hand", kind: "melee", atk: 440, spd: -30, pierce: 0.1, attr: "大地", attrBoost: 0.2 }],
  ["witch4_shadow_11", "塔尔艾斯·撕裂战斧", "gear", [["ice4",1],["dragon4",1]], 415, { slot: "hand", kind: "melee", atk: 450, crit: 0.08, attr: "暗影", attrBoost: 0.2 }],
  ["witch4_star_12", "流星之辉·星辰魔女", "gear", [["ice4",1],["dragon4",1]], 360, { slot: "hand", kind: "melee", atk: 260, mag: 300, spd: 30, attr: "星辰", attrBoost: 0.2 }],
  ["witch4_shadow_13", "虚空间隙·虚空魔女", "gear", [["ice4",1],["dragon4",1]], 360, { slot: "hand", kind: "melee", atk: 240, mag: 330, attr: "暗影", attrBoost: 0.2 }],
  ["witch4_star_14", "索尔德萨·夜空之刃", "gear", [["ice4",1],["dragon4",1]], 355, { slot: "hand", kind: "melee", atk: 290, mag: 220, attr: "星辰", attrBoost: 0.2 }],
  ["witch4_holy_15", "哈拉斯卡·白昼之刃", "gear", [["ice4",1],["dragon4",1]], 355, { slot: "hand", kind: "melee", atk: 280, mag: 240, attr: "神圣", attrBoost: 0.2 }],
  ["witch4_star_16", "路特斯·魔纹之杖", "gear", [["ice4",1],["dragon4",1]], 385, { slot: "hand", kind: "staff", atk: 100, mag: 520, attr: "星辰", attrBoost: 0.2 }],
  ["witch4_thunder_17", "塔佩塞特·雷电风暴", "gear", [["ice4",1],["dragon4",1]], 388, { slot: "hand", kind: "staff", atk: 80, mag: 540, attr: "雷电", attrBoost: 0.2 }],
  ["witch4_sea_18", "深渊漩涡·海洋指挥家", "gear", [["ice4",1],["dragon4",1]], 352, { slot: "hand", kind: "staff", atk: 60, mag: 460, attr: "海洋", attrBoost: 0.2 }],
  ["witch4_holy_19", "鲁比利斯塔·圣晶百合", "gear", [["ice4",1],["dragon4",1]], 372, { slot: "hand", kind: "hybrid", atk: 120, mag: 420, mdef: 80, attr: "神圣", attrBoost: 0.2 }],
  ["witch4_shadow_20", "索尔拉德·灵魂燃灯", "gear", [["ice4",1],["dragon4",1]], 368, { slot: "hand", kind: "hybrid", atk: 140, mag: 380, attr: "暗影", attrBoost: 0.2 }],
  ["witch5_fire_01", "奥斯塔尔·熔岩战斧", "gear", [["stariron5",1],["aether5",1]], 575, { slot: "hand", kind: "melee", atk: 620, mag: 120, attr: "烈焰", attrBoost: 0.2 }],
  ["witch5_earth_02", "奥伯莱恩·裂地之刃", "gear", [["stariron5",1],["aether5",1]], 590, { slot: "hand", kind: "melee", atk: 640, def: 140, pierce: 0.1, attr: "大地", attrBoost: 0.2 }],
  ["witch5_shadow_03", "阿尔特里·虚空破碎", "gear", [["stariron5",1],["aether5",1]], 545, { slot: "hand", kind: "melee", atk: 500, mag: 180, crit: 0.06, attr: "暗影", attrBoost: 0.2 }],
  ["witch5_shadow_04", "斯卡摩忒·虚空魔刃", "gear", [["stariron5",1],["aether5",1]], 548, { slot: "hand", kind: "melee", atk: 480, mag: 220, pierce: 0.08, attr: "暗影", attrBoost: 0.2 }],
  ["witch5_shadow_05", "阿尔特里忒·虚空破碎", "gear", [["stariron5",1],["aether5",1]], 598, { slot: "hand", kind: "melee", atk: 660, def: 120, attr: "暗影", attrBoost: 0.2 }],
  ["witch5_thunder_06", "翁德佩斯特·风暴羽翼", "gear", [["stariron5",1],["aether5",1]], 560, { slot: "hand", kind: "staff", atk: 120, mag: 740, spd: 40, attr: "雷电", attrBoost: 0.2 }],
  ["witch5_nature_07", "艾斯法尔·双色蛇杖", "gear", [["stariron5",1],["aether5",1]], 556, { slot: "hand", kind: "staff", atk: 160, mag: 700, attr: "自然", attrBoost: 0.2 }],
  ["witch5_fire_08", "熔岩珊瑚·天灾信标", "gear", [["stariron5",1],["aether5",1]], 566, { slot: "hand", kind: "staff", atk: 140, mag: 760, attr: "烈焰", attrBoost: 0.2 }],
  ["witch5_star_09", "奥斯特利特·奥术风暴", "gear", [["stariron5",1],["aether5",1]], 572, { slot: "hand", kind: "staff", atk: 100, mag: 800, attr: "星辰", attrBoost: 0.2 }],
  ["witch5_sea_10", "艾斯特拉尔·寒冰行者", "gear", [["stariron5",1],["aether5",1]], 570, { slot: "hand", kind: "staff", atk: 120, mag: 780, mdef: 100, attr: "海洋", attrBoost: 0.2 }],
  ["witch5_thunder_11", "温斯特卡尔·微风灵杖", "gear", [["stariron5",1],["aether5",1]], 552, { slot: "hand", kind: "staff", atk: 80, mag: 720, spd: 60, attr: "雷电", attrBoost: 0.2 }],
  ["witch5_nature_12", "赫拉尔·神圣之树", "gear", [["stariron5",1],["aether5",1]], 562, { slot: "hand", kind: "staff", atk: 100, mag: 740, hp: 300, attr: "自然", attrBoost: 0.2 }],
  ["witch5_holy_13", "生命之歌·神圣之力", "gear", [["stariron5",1],["aether5",1]], 558, { slot: "hand", kind: "staff", atk: 80, mag: 720, hp: 360, attr: "神圣", attrBoost: 0.2 }],
  ["witch5_nature_14", "生命之语·自然之叶", "gear", [["stariron5",1],["aether5",1]], 554, { slot: "hand", kind: "staff", atk: 80, mag: 700, hp: 400, attr: "自然", attrBoost: 0.2 }],
  ["witch5_star_15", "星空之夜·黄道之桥", "gear", [["stariron5",1],["aether5",1]], 560, { slot: "hand", kind: "hybrid", atk: 140, mag: 660, mdef: 140, attr: "星辰", attrBoost: 0.2 }],
  ["witch5_shadow_16", "斯佩提尔·虚空之链", "gear", [["stariron5",1],["aether5",1]], 556, { slot: "hand", kind: "hybrid", atk: 180, mag: 600, mdef: 100, attr: "暗影", attrBoost: 0.2 }],
  ["witch5_shadow_17", "索拉卡斯特·灵魂收割者", "gear", [["stariron5",1],["aether5",1]], 580, { slot: "hand", kind: "melee", atk: 580, mag: 240, attr: "暗影", attrBoost: 0.2 }],
  ["witch5_shadow_18", "索拉布瑞特·灵魂撕裂者", "gear", [["stariron5",1],["aether5",1]], 584, { slot: "hand", kind: "melee", atk: 600, mag: 220, crit: 0.07, attr: "暗影", attrBoost: 0.2 }],
  ["witch5_shadow_19", "灰鸦之爪·虚空撕裂者", "gear", [["stariron5",1],["aether5",1]], 578, { slot: "hand", kind: "melee", atk: 560, mag: 260, attr: "暗影", attrBoost: 0.2 }],
  ["witch5_shadow_20", "尤特拉布莱特·虚空破碎者", "gear", [["stariron5",1],["aether5",1]], 576, { slot: "hand", kind: "staff", atk: 120, mag: 820, attr: "暗影", attrBoost: 0.2 }],
  ["witch6_shadow_01", "毁灭暗影·布瑞克达尔", "gear", [["eternal6",1],["starfall6",1]], 940, { slot: "hand", kind: "melee", atk: 920, mag: 340, attr: "暗影", attrBoost: 0.2 }],
  ["witch6_fire_02", "无尽鲜血·尤达布莱尔", "gear", [["eternal6",1],["starfall6",1]], 935, { slot: "hand", kind: "melee", atk: 900, mag: 360, attr: "烈焰", attrBoost: 0.2 }],
  ["witch6_shadow_03", "无尽暗影·尤特拉达克斯", "gear", [["eternal6",1],["starfall6",1]], 930, { slot: "hand", kind: "melee", atk: 880, mag: 400, attr: "暗影", attrBoost: 0.2 }],
  ["witch6_shadow_04", "迪亚波特·恶魔操控者", "gear", [["eternal6",1],["starfall6",1]], 926, { slot: "hand", kind: "melee", atk: 860, mag: 440, attr: "暗影", attrBoost: 0.2 }],
  ["witch6_fire_05", "埃尔蒙德·元素核爆", "gear", [["eternal6",1],["starfall6",1]], 922, { slot: "hand", kind: "melee", atk: 840, mag: 480, attr: "烈焰", attrBoost: 0.2 }],
  ["witch6_star_06", "格拉希特尔·永恒星辰", "gear", [["eternal6",1],["starfall6",1]], 900, { slot: "hand", kind: "staff", atk: 180, mag: 1040, attr: "星辰", attrBoost: 0.2 }],
  ["witch6_star_07", "格拉希纳尔·无尽星辰", "gear", [["eternal6",1],["starfall6",1]], 906, { slot: "hand", kind: "staff", atk: 160, mag: 1080, attr: "星辰", attrBoost: 0.2 }],
  ["witch6_holy_08", "库列席斯特尔·神圣星空", "gear", [["eternal6",1],["starfall6",1]], 910, { slot: "hand", kind: "staff", atk: 140, mag: 1100, hp: 400, attr: "神圣", attrBoost: 0.2 }],
  ["witch6_shadow_09", "尤特拉西斯·无尽虚空", "gear", [["eternal6",1],["starfall6",1]], 904, { slot: "hand", kind: "staff", atk: 200, mag: 1060, attr: "暗影", attrBoost: 0.2 }],
  ["witch6_fire_10", "桑塔赫特·日蚀", "gear", [["eternal6",1],["starfall6",1]], 896, { slot: "hand", kind: "staff", atk: 220, mag: 1000, crit: 0.06, attr: "烈焰", attrBoost: 0.2 }],
  ["witch6_sea_11", "沐恩赫特·月蚀", "gear", [["eternal6",1],["starfall6",1]], 898, { slot: "hand", kind: "staff", atk: 200, mag: 1020, mdef: 200, attr: "海洋", attrBoost: 0.2 }],
  ["witch6_holy_12", "神圣之语·白昼之歌", "gear", [["eternal6",1],["starfall6",1]], 912, { slot: "hand", kind: "staff", atk: 120, mag: 1080, hp: 600, attr: "神圣", attrBoost: 0.2 }],
  ["witch6_star_13", "欧格斯塔·橙色星光", "gear", [["eternal6",1],["starfall6",1]], 918, { slot: "hand", kind: "melee", atk: 960, mag: 300, attr: "星辰", attrBoost: 0.2 }],
  ["witch6_fire_14", "斯卡雷特拉斯·猩红魔刺", "gear", [["eternal6",1],["starfall6",1]], 928, { slot: "hand", kind: "melee", atk: 1000, mag: 260, crit: 0.09, attr: "烈焰", attrBoost: 0.2 }],
  ["witch6_earth_15", "哥斯特拉·地脉灵杖", "gear", [["eternal6",1],["starfall6",1]], 932, { slot: "hand", kind: "melee", atk: 1020, mag: 240, def: 160, attr: "大地", attrBoost: 0.2 }],
  ["witch6_nature_16", "生命之光·世界之树", "gear", [["eternal6",1],["starfall6",1]], 916, { slot: "hand", kind: "staff", atk: 100, mag: 1060, hp: 800, attr: "自然", attrBoost: 0.2 }],
  ["witch6_holy_17", "白昼之光·蒂塔莱斯特", "gear", [["eternal6",1],["starfall6",1]], 908, { slot: "hand", kind: "staff", atk: 120, mag: 1040, hp: 700, attr: "神圣", attrBoost: 0.2 }],
  ["witch6_nature_18", "赫特莉莉·神圣百合", "gear", [["eternal6",1],["starfall6",1]], 902, { slot: "hand", kind: "staff", atk: 100, mag: 1020, hp: 740, attr: "自然", attrBoost: 0.2 }],
  ["witch6_holy_19", "晨曦之光·神圣信标", "gear", [["eternal6",1],["starfall6",1]], 898, { slot: "hand", kind: "staff", atk: 120, mag: 1000, hp: 760, attr: "神圣", attrBoost: 0.2 }],
  ["witch6_shadow_20", "阿比斯希卡·深渊绿洲", "gear", [["eternal6",1],["starfall6",1]], 924, { slot: "hand", kind: "hybrid", atk: 300, mag: 780, mdef: 260, attr: "暗影", attrBoost: 0.2 }],
  ["witch6_star_21", "CHARM·星辉者·MK·III", "gear", [["eternal6",1],["starfall6",1]], 1500, { slot: "hand", kind: "melee", atk: 1180, crit: 0.12, attr: "星辰", attrBoost: 0.2 }],
  ["witch6_star_22", "CHARM·星辉者·MK·IV", "gear", [["eternal6",1],["starfall6",1]], 1620, { slot: "hand", kind: "melee", atk: 1260, crit: 0.13, attr: "星辰", attrBoost: 0.2 }],
  ["witch6_shadow_23", "CHARM·虚空破碎·MK·III", "gear", [["eternal6",1],["starfall6",1]], 1520, { slot: "hand", kind: "melee", atk: 1200, mag: 300, attr: "暗影", attrBoost: 0.2 }],
  ["witch6_shadow_24", "CHARM·虚空破碎·MK·IV", "gear", [["eternal6",1],["starfall6",1]], 1640, { slot: "hand", kind: "melee", atk: 1280, mag: 340, attr: "暗影", attrBoost: 0.2 }],
  ["witch6_holy_25", "CHARM·冈格尼尔·MK·III", "gear", [["eternal6",1],["starfall6",1]], 1560, { slot: "hand", kind: "melee", atk: 1400, pierce: 0.16, attr: "神圣", attrBoost: 0.2 }],
  ["witch6_holy_26", "CHARM·冈格尼尔·MK·IV", "gear", [["eternal6",1],["starfall6",1]], 1680, { slot: "hand", kind: "melee", atk: 1500, pierce: 0.18, attr: "神圣", attrBoost: 0.2 }],
  ["witch6_fire_27", "CHARM·提尔锋·MK·II", "gear", [["eternal6",1],["starfall6",1]], 1720, { slot: "hand", kind: "melee", atk: 1560, crit: 0.15, attr: "烈焰", attrBoost: 0.2 }],
  ["witch6_earth_28", "CHARM·利萨纳乌特·MK·II", "gear", [["eternal6",1],["starfall6",1]], 1760, { slot: "hand", kind: "melee", atk: 1620, def: 200, attr: "大地", attrBoost: 0.2 }],
  ["witch6_star_29", "CHARM·阿斯忒里翁·EX", "gear", [["eternal6",1],["starfall6",1]], 1800, { slot: "hand", kind: "hybrid", atk: 600, mag: 1300, attr: "星辰", attrBoost: 0.2 }],
  // ── 魔女主题护具（照旧稿回填，图标沿用既有 good-witch*.webp）──
  ["witch4_hat", "魔女的尖帽", "gear", [["ice3",1],["core3",1]], 300,
    {slot: "head", def: 120, mdef: 220, mag: 120, skill: "sb030"},
    "帽檐压得很低，戴上能听见自己的呼吸变慢了。"],
  ["witch4_dress", "魔女的长裙", "gear", [["hide3",1],["essence3",1]], 320,
    {slot: "waist", def: 180, mdef: 280, hp: 400, mag: 100},
    "裙摆垂到脚踝，走起来没有一点声音，下摆沾不上灰。"],
  ["witch4_cloak", "星辰斗篷", "gear", [["star3",2],["essence3",1]], 360,
    {slot: "charm", def: 220, mdef: 360, hp: 500, mag: 160, skill: "sb085"},
    "里子绣满细小的星点，夜里会自己亮起来一点点。"],
  ["witch4_boots", "夜行长靴", "gear", [["hide3",1],["silk2",1]], 280,
    {slot: "foot", spd: 120, duration: -0.18},
    "靴筒到膝盖，鞋跟敲在地上几乎听不见。"],
  ["witch4_gloves", "星线手套", "gear", [["silk2",1],["glow3",1]], 290,
    {slot: "gloves", mag: 140, bonus: 12},
    "薄得能看见手背上的血管，指尖却一点也不冷。"],
  ["witch4_ring", "月之戒", "gear", [["gem2",1],["moon2",1]], 295,
    {slot: "trinket", mag: 180, mdef: 140, mp: 240},
    "戒面是一小块奶白的石头，凑近看里头有影子在动。"],
  ["witch4_veil", "雾面纱", "gear", [["silk3",1],["ice3",1]], 340,
    {slot: "head", mdef: 300, spd: 70, guard: 0.1},
    "罩在眼前像一层薄雾，看得见，又好像什么都没看清。"],
  ["witch4_crown", "星冠", "gear", [["gem2",2],["core3",1]], 420,
    {slot: "head", mag: 380, mdef: 320, hp: 560, skill: "sb114"},
    "细得像柳条编的，压不塌，也摘不下来。"],
  ["witch5_hat", "大魔女的尖帽", "gear", [["frostcore5",1],["core3",1]], 460,
    {slot: "head", def: 150, mdef: 280, mag: 160, skill: "sb030"},
    "帽檐压得很低，戴上能听见自己的呼吸变慢了。"],
  ["witch5_dress", "大魔女的长裙", "gear", [["abyssscale5",1],["essence3",1]], 480,
    {slot: "waist", def: 220, mdef: 340, hp: 520, mag: 130},
    "裙摆垂到脚踝，走起来没有一点声音，下摆沾不上灰。"],
  ["witch5_cloak", "大魔女的斗篷", "gear", [["moontear5",1],["star3",1]], 520,
    {slot: "charm", def: 270, mdef: 440, hp: 660, mag: 200, skill: "sb085"},
    "里子绣满细小的星点，夜里会自己亮起来一点点。"],
  ["witch5_boots", "大魔女的长靴", "gear", [["abyssscale5",1],["silk3",1]], 440,
    {slot: "foot", spd: 150, duration: -0.22},
    "靴筒到膝盖，鞋跟敲在地上几乎听不见。"],
  ["witch5_gloves", "大魔女的手套", "gear", [["moontear5",1],["silk3",1]], 450,
    {slot: "gloves", mag: 180, bonus: 16},
    "薄得能看见手背上的血管，指尖却一点也不冷。"],
  ["witch5_ring", "大魔女的戒指", "gear", [["moontear5",1],["moontear5",1]], 445,
    {slot: "trinket", mag: 240, mdef: 180, mp: 320},
    "戒面是一小块奶白的石头，凑近看里头有影子在动。"],
  ["witch5_veil", "大魔女的面纱", "gear", [["silk3",1],["frostcore5",1]], 500,
    {slot: "head", mdef: 380, spd: 90, guard: 0.14},
    "罩在眼前像一层薄雾，看得见，又好像什么都没看清。"],
  ["witch5_crown", "大魔女的冠", "gear", [["aether5",1],["moontear5",1]], 600,
    {slot: "head", mag: 480, mdef: 400, hp: 760, skill: "sb114"},
    "细得像柳条编的，压不塌，也摘不下来。"],
  ["witch6_hat", "魔女之王的尖帽", "gear", [["eternal6",1],["frostcore5",1]], 660,
    {slot: "head", def: 180, mdef: 340, mag: 220, skill: "sb030"},
    "帽檐压得很低，戴上能听见自己的呼吸变慢了。"],
  ["witch6_dress", "魔女之王的长裙", "gear", [["titanbone6",1],["abyssscale5",1]], 690,
    {slot: "waist", def: 260, mdef: 420, hp: 680, mag: 170},
    "裙摆垂到脚踝，走起来没有一点声音，下摆沾不上灰。"],
  ["witch6_cloak", "魔女之王的斗篷", "gear", [["starfall6",1],["moontear5",1]], 760,
    {slot: "charm", def: 320, mdef: 520, hp: 840, mag: 260, skill: "sb085"},
    "里子绣满细小的星点，夜里会自己亮起来一点点。"],
  ["witch6_boots", "魔女之王的长靴", "gear", [["titanbone6",1],["silk3",1]], 630,
    {slot: "foot", spd: 180, duration: -0.28},
    "靴筒到膝盖，鞋跟敲在地上几乎听不见。"],
  ["witch6_gloves", "魔女之王的手套", "gear", [["soulgem6",1],["moontear5",1]], 640,
    {slot: "gloves", mag: 240, bonus: 22},
    "薄得能看见手背上的血管，指尖却一点也不冷。"],
  ["witch6_ring", "魔女之王的戒指", "gear", [["soulgem6",1],["moontear5",1]], 635,
    {slot: "trinket", mag: 300, mdef: 220, mp: 440},
    "戒面是一小块奶白的石头，凑近看里头有影子在动。"],
  ["witch6_veil", "魔女之王的面纱", "gear", [["silk3",1],["frosteternal6",1]], 720,
    {slot: "head", mdef: 480, spd: 120, guard: 0.18},
    "罩在眼前像一层薄雾，看得见，又好像什么都没看清。"],
  ["witch6_crown", "魔女之王的冠", "gear", [["eternal6",1],["aether5",1]], 940,
    {slot: "head", mag: 620, mdef: 520, hp: 1000, skill: "sb114"},
    "细得像柳条编的，压不塌，也摘不下来。"],

  // ── 炼金装备：使用类（2026-11-17 用户 m03116 第 1 条）───────────────────
  // 原话：「改成2个饰品栏+3个炼金装备（使用类的，比如爆弹，强酸药剂，魔法炮等等，
  //   一轮战斗（到打完BOSS）每种只能使用一次，相当于2次技能）
  //   炼金装备不加消耗永久使用，不然太麻烦了」
  // ⇒ 穿在 alchemy1 / alchemy2 / alchemy3 三格；战斗里每件**整趟**只能放一次
  //   （不是「每场一次」—— 实现是 world.mjs 的 trip.usedAlchemy 记一趟，
  //   下一场不会回满，要等这趟出行结束），不扣体力也不扣魔力（"不加消耗永久使用"）。
  //   2026-11-24 描述审计第 10 条：这里原来写「每场一次…下一场又是满的」，
  //   与实现相反，照它写文案就会违反第三节第 4 条（次数口径必须是整趟一次）。
  //   `use` 决定它在战斗日志里怎么描述：burst 爆炸 / corrode 腐蚀 / cannon 炮击。
  // 2026-12-19 用户 m16637「都做 2换1阶料」+ 鱼鱼 fb:mxlbgp21：
  //   主料原为「硫×2」（硫族地板二阶），把整个配方顶成算式二阶，一阶炼金
  //   就吃越阶罚分。换成「土×2」（陶土/细砂，一阶）—— 粗陶小罐本来就是捏
  //   土做的，火族地板也是一阶，算式阶位回落 1，名实相符。
  ["gear_bomb1", "火油爆弹", "gear", [["土", 2], ["火", 1]], 78,
    {slot: "alchemy", use: "burst", element: "physical", power: 1.7},
    "粗陶小罐，塞紧木塞，一磕就炸。装罐的时候别穿好衣服。"],
  // 2026-12-23：硫料只到二阶（新补的硫晶是三阶但要给它留活路），主料合并成「火」（火族到六阶）。
  ["gear_bomb2", "烈焰爆弹", "gear", [["火", 4], ["星辉", 1]], 240,
    {slot: "alchemy", use: "burst", element: "physical", power: 2.0},
    "陶罐外头缠了一层浸过火油的麻布，扔出去会在半空先烧起来。"],
  ["gear_acid1", "强酸药剂", "gear", [["酸", 2], ["水", 1]], 84,
    {slot: "alchemy", use: "corrode", element: "magic", power: 1.5, weaken: 0.15},
    "瓶底沉着一点白雾，玻璃塞子得包着布才敢拔。"],
  ["gear_acid2", "腐蚀酸液", "gear", [["酸", 2], ["鳞", 1], ["星辉", 1]], 260,
    {slot: "alchemy", use: "corrode", element: "magic", power: 1.8, weaken: 0.2},
    "颜色像化开的绿松石，倒下去的地方连石头都在冒泡。"],
  ["gear_cannon1", "魔法炮", "gear", [["魔", 2], ["晶", 1]], 96,
    {slot: "alchemy", use: "cannon", element: "magic", power: 1.75},
    "一截铜管加一颗晶核，扛在肩上，后坐力能把人顶退半步。"],
  ["gear_cannon2", "星辉魔法炮", "gear", [["星辉", 2], ["星", 1], ["魔", 1]], 280,
    {slot: "alchemy", use: "cannon", element: "magic", power: 2.1, pierce: 0.2},
    "炮口收着一圈淡蓝色的光，开火的时候几乎没有声音。"],

  // ── 2026-11-22 用户 m05249 补格子 ─────────────────────────────────────
  // 原话：「配方完成了 但是部分格子是空的 我位置留好了，你参考B级的，把其他等级的
  //   装备补齐，饰品分为物理和魔法，装备也是，采集工具你帐篷炼金套装你补一下」
  // ⇒ 这一批填的是技能树配方页里用户已经排好位置的空格（原先只有 new_ 占位节点）：
  //   一阶学徒线 / 二阶金属与魔石线 / 三阶白银套，外加常备三件（帐篷·干粮·便携锅）。
  //   阶位由 recipeTier() 用「价值 + 材料族」反解（RECIPE_TIER_BASE = [0,86,155,260,430,610]），
  //   所以 value 和材料必须同时落在目标阶，改一个数就会跳阶。
  //   物理/魔法之分：物理件给 def/hp/spd，魔法件给 mdef/mag —— 数值类型本身就是标记，
  //   不另加字段（用户 m05249「饰品分为物理和魔法，装备也是」按这个理解落）。
  ["gear_apprentice_staff", "学徒法杖", "gear", [["木", 2], ["草", 1]], 78,
    {slot: "hand", mag: 60, mdef: 10},
    "一段直溜的柳枝，顶端缠着一小撮干草。刚学的人拿它还压不住手。"],
  ["gear_woodhelm", "包铁木盔", "gear", [["木", 2], ["矿", 1]], 80,
    {slot: "head", def: 30, mdef: 20},
    "木盔外头包了一圈铁皮，敲起来闷闷的，挡点落石够用。"],
  ["gear_pearl_pendant", "珍珠吊坠", "gear", [["海", 2], ["甜", 1]], 84,
    {slot: "trinket", mag: 30, mdef: 20},
    "一颗不大的珠子，用麻线串着。戴久了会觉得后颈凉凉的。"],
  ["gear_apprentice_gloves", "学徒手套", "gear", [["草", 2], ["兽", 1]], 76,
    {slot: "gloves", mag: 20, mdef: 15},
    "皮子裁得有点歪，指尖处缝了两块软布。念咒的时候手心不会打滑。"],
  ["gear_apprentice_robe", "学徒法袍", "gear", [["草", 3], ["兽", 1]], 82,
    {slot: "charm", def: 20, mdef: 40},
    "一整块粗布，中间开了个套头的洞。下摆拖在地上，走快了会踩到。"],
  ["gear_wizard_hat", "巫师帽", "gear", [["布", 1], ["魔", 1]], 120,
    {slot: "head", mag: 60, mdef: 50},
    "帽檐软塌塌的，帽尖立不起来。帽带里缝了一小片魔石屑。"],
  ["gear_ironhelm", "金属头盔", "gear", [["矿", 2], ["机", 1]], 128,
    {slot: "head", def: 80, mdef: 30},
    "整个扣下来的铁盔，护鼻压得很低，视野窄，但挨砸也不晃。"],
  ["gear_runebelt", "魔石扣带", "gear", [["晶", 1], ["矿", 1]], 118,
    {slot: "waist", mag: 50, mdef: 40},
    "皮带扣上镶着一小块晶石，走动的时候会跟着轻轻发亮。"],
  ["gear_ironbelt", "金属扣带", "gear", [["矿", 2], ["皮", 1]], 112,
    {slot: "waist", def: 60, hp: 80},
    "厚实的一条铁扣带，收紧了腰背就直一点，扛东西不容易闪腰。"],
  ["gear_mage_robe", "法师长袍", "gear", [["布", 2], ["魔", 1]], 145,
    {slot: "charm", def: 40, mdef: 70, hp: 160},
    "两层布夹着一层薄薄的符线，里外都看不见线脚。"],
  ["gear_silver_helm", "白银头盔", "gear", [["矿", 2], ["光", 1]], 190,
    {slot: "head", def: 110, mdef: 50},
    "锻成一片的银盔，脸颊两侧留了透气的孔。暗处会自己泛点光。"],
  ["gear_silverbelt", "白银腰带", "gear", [["矿", 2], ["光", 1]], 175,
    {slot: "waist", def: 90, hp: 150, energy: 0.05},
    "银片一片压一片扣起来，走长路的时候比皮带省力得多。"],
  ["gear_silver_gauntlets", "白银护手", "gear", [["矿", 2], ["光", 1]], 180,
    {slot: "gloves", def: 80, mdef: 30, rare: 0.12},
    "指节处加了一层压实银，握东西的时候能摸出更多门道。"],
  ["gear_silver_greaves", "白银战靴", "gear", [["矿", 2], ["光", 1]], 185,
    {slot: "foot", def: 70, spd: 25},
    "靴面是银灰的，鞋底很薄。走在石板上声音清清脆脆。"],
  ["gear_worldstaff", "世界树法杖", "gear", [["worldbark6", 1], ["worldstone6", 1]], 760,
    {slot: "hand", atk: 120, mag: 640, mdef: 800, skill: "sb010"},
    "整根都是从世界树上取下来的一截，握着能听见很慢的脉动。"],
  ["gear_dragonleather_gloves", "龙皮护手", "gear", [["dragon4", 1], ["皮", 2]], 320,
    {slot: "gloves", def: 120, mdef: 60, hp: 220},
    "龙皮的一面还留着细密的毛孔，热手放上去会自己收一收。"],
  ["gear_dragonleather_robe", "龙皮法袍", "gear", [["dragon4", 1], ["布", 2]], 340,
    {slot: "charm", def: 150, mdef: 110, hp: 320},
    "袍子内衬是朝里的，贴着皮肤暖，外头却一点也不闷。"],

  // ── 常备三件做成真配方（2026-11-22 用户 m05580 拍板）─────────────────
  // 原话选项：「做成真配方，背包判定改成认 uid」。
  // 背景：这三件原来只活在 catalog.mjs 的 GEAR/ALWAYS_SUPPLIED 里，按字符串 id 记，
  //   所以「没有边框、不能炼制」。现在给了 cat:"gear" + slot:"tool" + camp 标记，
  //   于是它们会出现在配方树的「工具」一列里、能炼、能放进工具栏；
  //   老存档里的字符串 id（"tent"/"ration"/"portable_pot"）继续被认，
  //   判定改成「字符串 id 或 camp 类成品的 uid 都算带了」——见 world.mjs 的 bagHasCamp()。
  ["gear_camp_tent", "露营套装", "gear", [["皮", 2], ["木", 1]], 82,
    {slot: "tool", camp: "tent"},
    "一卷帆布、几根短杆，外加一块防潮的皮垫。收起来能背在背后。"],
  ["gear_camp_ration", "干粮", "gear", [["肉", 1], ["谷", 1]], 45,
    {slot: "tool", camp: "ration"},
    "压得很实的几块饼，咸的。走得远了才知道它有多顶用。"],
  ["gear_camp_pot", "便携式炼金套装", "gear", [["矿", 2], ["机", 1]], 84,
    {slot: "tool", camp: "pot"},
    "一口能折起来的小锅，配三只叠在一起的烧杯。拎着叮当响。"],

  // ── 补齐装备（2026-11-23 用户 m08926）──────────────────────────────
  // 原话：「把装备补齐，物理和魔法都是5件装备缺的补一下 / 然后装备，没有双手物理武器，
  //   补一下，饰品再补一点，魔法和物理加成各补一点」
  // 配方页每阶按「法系防具(c3) / 物理防具(c4)」两列排，每列理想 five 件（head/waist/gloves/foot/charm）。
  //   补前缺口（按 2026-11-23 布局实测）：T1 法系缺腰/脚；T3 法系缺头/腰/脚；
  //   T4 法系缺头/腰、物理缺头/腰/手；T5 法系缺腰、物理缺头/腰/甲；T6 法系缺腰/甲、物理缺头/腰/甲。
  // 另外 hand 槽可炼的双手物理武器为零（双手的只有 clover/witch 那批任务件），每阶补一把。
  // 饰品补 T1/T3/T4/T5/T6，每阶物理、魔法各一件。
  // ⚠️ 阶位由 recipeTier() 反解，两条同时成立才落对：
  //   ① value 落在目标区间（T1<86 / T2 86~154 / T3 155~259 / T4 260~429 / T5 430~609 / T6≥610）
  //   ② 材料族的地板阶 ≤ 目标阶（布/晶/星/骨/光 = T2，龙 = T1，dragon4 = T4，
  //      stariron5/voidbloom5/phoenixfeather5 = T5，eternal6/titanbone6/worldstone6 = T6）

  ["gear_woodaxe", "木柄手斧", "gear", [["木", 2], ["矿", 1]], 78,
    {slot: "hand", atk: 72, spd: -5},
    "斧刃是拿旧犁头改的，木柄缠了三层麻绳。挥起来比看着沉。"],
  ["gear_iron_axe", "铁刃战斧", "gear", [["矿", 2], ["木", 1]], 128,
    {slot: "hand", atk: 180, def: 20},
    "整块铁锻出来的一把，斧背加了配重，落下去不太容易偏。"],
  ["gear_silver_axe", "白银战斧", "gear", [["矿", 3], ["光", 1]], 215,
    {slot: "hand", atk: 260, def: 30},
    "银白的斧面照得见人，刃口薄得近乎透光，得用两手才压得住。"],
  ["gear_dragonbone_axe", "龙骨巨斧", "gear", [["龙", 2], ["木", 2]], 380,
    {slot: "hand", atk: 520, def: 500},
    "斧柄是一整节龙骨，握久了掌心发烫，像里头还有东西在烧。"],
  ["gear_meteor_axe", "陨铁巨斧", "gear", [["stariron5", 1], ["矿", 3]], 520,
    {slot: "hand", atk: 680, def: 500},
    "陨铁打出来的双刃斧，举起来的时候风都往两边散。"],
  ["gear_titan_axe", "泰坦巨斧", "gear", [["titanbone6", 1], ["eternal6", 1]], 740,
    {slot: "hand", atk: 1100, def: 650},
    "没人说得清这是武器还是拆房子用的。她双手抱着的时候像抱一扇门。"],
  // ── 补 T5/T6 的普通纯法杖（2026-11-24，配方重整第一块）───────────────
  // 阶位由 recipeTier() 反解：value 落在目标区间 + 材料族地板阶 ≤ 目标阶。
  //   ① `gear_ether_staff` value 500 → T5[430,609)；[晶] 地板 T2、[木] 地板 T1。
  //   ② `gear_worldbranch` value 760 → T6[610+)；[木] T1、[晶] T2。
  // 之前 T5 是 {hybrid:2, melee:1}、T6 是 {hybrid:3, melee:1}，**纯法杖一把都没有**，
  // 法系玩家到这两阶只能拿 hybrid（魔导器）凑，而 hybrid 技能的 requires 只认 hybrid ——
  // 等于高阶法系根本没有自己的主手升级线（`_probe_handgap.mjs` 实测）。
  // mag 给到和同阶 melee 的 atk 同一量级（T5 700 / T6 1000），这样 strength 因子打满 1.1，
  // 区间自然落到同阶顶格（352~539 / 902~1408），和泰坦巨斧、陨铁巨斧对齐，不额外抬。
  ["gear_ether_staff", "以太星杖", "gear", [["aether5", 1], ["spiritwood5", 1]], 500,
    {slot: "hand", mag: 700, mdef: 450},
    "杖身里封着一层慢慢流动的淡光，走夜路时杖头会自己亮起来一截。"],
  ["gear_worldbranch", "世界枝杖", "gear", [["worldbark6", 1], ["soulgem6", 1]], 760,
    {slot: "hand", mag: 1000, mdef: 850},
    "从世界树上折下来的一枝，断了的地方还在往外冒新芽。握着它念咒，声音会自己变轻。"],
  ["gear_apprentice_belt", "学徒腰带", "gear", [["草", 2], ["皮", 1]], 80,
    {slot: "waist", mag: 12, mdef: 8},
    "几条素色布带编在一起，夹层里缝了一小片银箔。"],
  ["gear_apprentice_boots", "学徒软靴", "gear", [["草", 2], ["皮", 1]], 76,
    {slot: "foot", mag: 8, mdef: 10, spd: 5},
    "鞋底很软，踩在地上几乎没声音。学徒都穿这个。"],
  ["gear_silk_hood", "银丝兜帽", "gear", [["布", 2], ["晶", 1]], 215,
    {slot: "head", mag: 100, mdef: 70},
    "帽檐压得很低，银丝线在暗处会自己泛一层浅浅的亮。"],
  ["gear_silk_belt", "银丝腰带", "gear", [["布", 2], ["矿", 1]], 205,
    {slot: "waist", mag: 85, mdef: 65},
    "细银丝一根根拧成的腰带，勒紧的时候像有人在背后扶着。"],
  ["gear_silk_boots", "银丝软靴", "gear", [["布", 2], ["皮", 1]], 200,
    {slot: "foot", mag: 70, mdef: 75, spd: 15},
    "靴筒一直缠到小腿，走快了会有一层薄薄的光拖着。"],
  ["gear_star_crown", "星纹冠", "gear", [["星", 2], ["晶", 2]], 350,
    {slot: "head", mag: 190, mdef: 150},
    "额前那块星纹是一点点嵌进去的，仰头才看得清全貌。"],
  ["gear_star_sash", "星纹腰饰", "gear", [["星", 2], ["布", 2]], 340,
    {slot: "waist", mag: 170, mdef: 130, hp: 250},
    "长长的一条，绕两圈还垂下来一截，末端缀着碎星砂。"],
  ["gear_void_belt", "虚空腰带", "gear", [["voidbloom5", 1], ["布", 2]], 520,
    {slot: "waist", mag: 260, mdef: 200, hp: 500},
    "扣上的时候周围一声轻响，像把什么看不见的东西收住了。"],
  ["gear_eternal_belt", "永恒腰带", "gear", [["eternal6", 1], ["布", 2]], 700,
    {slot: "waist", mag: 380, mdef: 340, hp: 1000},
    "带身摸不出接缝，像是从来就是一根整的。"],
  ["gear_eternal_robe", "永恒法袍", "gear", [["eternal6", 1], ["silk3", 1]], 740,
    {slot: "charm", mag: 400, mdef: 400, hp: 1400},
    "袍角垂到地上也不沾灰。她穿着它坐在窗边，像本来就长在那里的。"],
  ["gear_dragonbone_helm", "龙骨战盔", "gear", [["龙", 2], ["骨", 2]], 380,
    {slot: "head", def: 240, mdef: 100},
    "额心那块是一整片龙骨，边缘被磨圆了，不硌人。"],
  ["gear_dragonbone_belt", "龙骨护腰", "gear", [["龙", 1], ["骨", 2]], 350,
    {slot: "waist", def: 200, hp: 500},
    "骨片一节压一节地穿起来，弯腰的时候咯吱响。"],
  ["gear_dragonbone_gloves", "龙骨护手", "gear", [["龙", 1], ["骨", 2]], 360,
    {slot: "gloves", def: 190, mdef: 80},
    "指节处垫了骨片，攥紧的时候能听见很轻的一声。"],
  ["gear_meteor_helm", "陨铁头盔", "gear", [["stariron5", 1], ["矿", 2]], 540,
    {slot: "head", def: 320, mdef: 140},
    "整顶扣下来只留一道视缝，里头的呼吸声会变闷。"],
  ["gear_meteor_belt", "陨铁腰带", "gear", [["stariron5", 1], ["矿", 1]], 520,
    {slot: "waist", def: 280, hp: 800},
    "扣环是拿陨铁车出来的，冰手，但压得住一身甲。"],
  ["gear_meteor_armor", "陨铁护甲", "gear", [["stariron5", 1], ["皮", 2]], 560,
    {slot: "charm", def: 340, mdef: 200, hp: 1000},
    "前胸一块整的，背后用皮带交叉扣住，穿上要人帮忙。"],
  ["gear_titan_helm", "泰坦头盔", "gear", [["titanbone6", 1], ["矿", 2]], 720,
    {slot: "head", def: 520, mdef: 240},
    "戴上去视野会窄一圈，但挨什么都不怎么晃。"],
  ["gear_titan_belt", "泰坦腰带", "gear", [["titanbone6", 1], ["皮", 2]], 680,
    {slot: "waist", def: 460, hp: 1600},
    "宽得像块板，一扣上整个人都站得更直。"],
  ["gear_titan_armor", "泰坦胸甲", "gear", [["titanbone6", 1], ["eternal6", 1]], 760,
    {slot: "charm", def: 560, mdef: 340, hp: 2000},
    "甲面有很淡的纹路，沿着肩背绕一圈，光打上去才看得见。"],
  ["gear_fang_necklace", "兽牙项链", "gear", [["兽", 1], ["矿", 1]], 82,
    {slot: "trinket", atk: 18, spd: 4},
    "一颗磨尖的兽牙挂在皮绳上。她说戴着它砍东西顺手。"],
  ["gear_moon_earring", "月华耳坠", "gear", [["花", 2], ["水", 1]], 84,
    {slot: "trinket", mag: 22, mdef: 15},
    "两粒淡白的坠子，转侧的时候会亮一下，像有人叫了她一声。"],
  ["gear_scale_ring", "硬鳞指环", "gear", [["晶", 1], ["矿", 2]], 200,
    {slot: "trinket", atk: 60, def: 45},
    "环身压着一圈细鳞纹，握拳时硌手，但那点硌反倒让人稳。"],
  ["gear_moon_pendant", "月华小坠", "gear", [["星", 1], ["花", 2]], 210,
    {slot: "trinket", mag: 75, mdef: 55},
    "比耳坠又小一圈，垂在锁骨上方，走近了才看得见。"],
  ["gear_iron_fang", "陨铁獠牙", "gear", [["矿", 3], ["兽", 1]], 400,
    {slot: "trinket", atk: 150, def: 100},
    "把陨铁磨成一颗獠牙的样子，坠在颈间压得人低头。"],
  ["gear_dragon_tear", "龙泪结晶", "gear", [["dragon4", 1], ["晶", 2]], 410,
    {slot: "trinket", mag: 190, mdef: 150},
    "据说是龙哭出来的，凉得不像这个世上的东西。"],
  ["gear_meteor_ring", "陨星指环", "gear", [["stariron5", 1], ["矿", 1]], 520,
    {slot: "trinket", atk: 230, def: 150},
    "一整圈都是陨铁，内侧刻了极小的记号，看不出来是谁刻的。"],
  ["gear_phoenix_tear", "不死鸟泪", "gear", [["phoenixfeather5", 1], ["晶", 1]], 540,
    {slot: "trinket", mag: 240, mdef: 200},
    "拈在手里是暖的，久了会觉得掌心发烫。"],
  ["gear_world_fang", "世界獠牙", "gear", [["worldstone6", 1], ["兽", 1]], 720,
    {slot: "trinket", atk: 360, def: 260},
    "一段老树心削出来的，摸上去还带着草木的凉意。"],
  ["gear_eternal_ring", "永恒指环", "gear", [["eternal6", 1], ["光", 1]], 700,
    {slot: "trinket", mag: 380, mdef: 320},
    "戴上就不太想摘。它好像知道你会回来。"],

  // ── 药剂 · 卷轴页（2026-11-22 用户 m06337）──────────────────────────────
  // 原话：「卷轴 药剂 做好了，按照这个逻辑补全下，多填充点内容」。
  // 用户在编辑器里把这一页排成五列，并在图上用红笔标了每列是什么：
  //   ① 材料（或者售卖）   ② 药水   ③ 卷轴   ④ 炼金饰品（可以装备释放的）
  //   ⑤ 食物（回复精力饱食度心情）
  // 下面 21 条按这五列补齐：13 条填用户留的占位格，8 条是新加的内容。
  // 阶位仍由 recipeTier() 反解（value 与材料阶要同时落阶），别手写 tier。
  //
  // ── ① 材料：三种墨水，写卷轴用（不喝，所以只给 type:"ink" 不给回血回精力）──
  ["potion_ink_magic", "魔法墨水", "potion", [["pow2", 2], ["water2", 1], ["star3", 1]], 210,
    {type: "ink"},
    "瓶口凝着一层薄薄的光，摇一摇会散开又聚回来。写在纸上干得很快。"],
  ["potion_ink_crystal", "魔晶墨水", "potion", [["magic3", 2], ["core3", 1], ["bloodink3", 1]], 330,
    {type: "ink"},
    "颜色像碎掉的星子沉在墨里，写的时候笔尖会轻轻发烫。"],
  ["potion_ink_dragon", "龙血墨水", "potion", [["bloodink3", 2], ["dragon3", 1], ["essence3", 1]], 470,
    {type: "ink"},
    "一滴就能洇开整张纸。写完的字过一会儿会自己往纸里沉一点。"],

  // ── ② 药水 ────────────────────────────────────────────────────────────
  ["potion_tea", "提神茶", "potion", [["leaf1", 2], ["water1", 1]], 70,
    {energy: 16, mood: 6},
    "清清的草味，不甜。她熬药熬到后半宿就靠这个撑着。"],
  ["potion_honey", "蜂蜜饮", "potion", [["honey2", 2], ["water1", 1]], 110,
    {hunger: 20, energy: 12},
    "蜜化在水里，喝到最后一口还是稠的。夏天冰一下更好。"],
  ["potion_herbbrew", "药草汤", "potion", [["herb2", 2], ["root2", 1]], 120,
    {energy: 24, hp: 120},
    "苦，回甘。熬得越久颜色越深，她说这才是把药性熬出来了。"],
  ["potion_moontea", "月见草茶", "potion", [["herb3", 2], ["water2", 1]], 190,
    {energy: 30, mood: 16},
    "只在夜里开的花，晒干之后泡出来是淡紫的。喝了睡得沉，醒了不懵。"],
  ["potion_element", "元素药剂", "potion", [["magic3", 1], ["fire3", 1], ["water2", 2]], 300,
    {energy: 45, mood: 18, hp: 200},
    "四色分层，喝之前得摇匀。喝下去先是凉的，然后是烫的，最后什么感觉都没有了。"],

  // ── ③ 卷轴：魔法类（原先只有采集/运气/回家三种）──────────────────────────
  // ⚠️ 卷轴效果和 scroll_gather 那几个一样，目前只是 describeEffect 里的文案，
  //    没有真正接上执行逻辑（grep 全库只有描述行）。要真生效得另开工。
  ["scroll_magic", "魔法卷轴", "scroll", [["magic3", 1], ["star3", 1], ["pow2", 2]], 205,
    {type: "magic"},
    "卷起来的时候能听见里面有一声很闷的响，像有人隔着墙敲了一下。"],
  ["scroll_magic_high", "魔法卷轴·高阶", "scroll", [["magic3", 2], ["essence3", 1], ["crystal1", 1]], 340,
    {type: "magic"},
    "轴头压着一小块晶簇。她说这一轴封的时候手抖了一下，差点没压住。"],
  ["scroll_arcane", "魔导卷轴", "scroll", [["magic3", 1], ["core3", 2], ["moonstone3", 1]], 320,
    {type: "arcane"},
    "纸比别的卷轴厚一倍，展开的时候会自己悬起来一点，不用手扶。"],
  ["scroll_dragonhide", "龙皮卷轴", "scroll", [["hide3", 1], ["dragonsaliva3", 1], ["bloodink3", 1]], 480,
    {type: "arcane"},
    "用龙皮做的，水火都浸不透。撕的时候得用刀，手指扯不断。"],

  // ── ④ 炼金饰品：装备在 alchemy1~3 三格，战斗里手动放一次 ──────────────────
  // 只认 element / power / pierce / weaken / heal 这几个字段（见 combat.mjs 的 gearUse 段）。
  ["gear_ice_shard", "冰晶", "gear", [["ice1", 2], ["water1", 1]], 75,
    {slot: "alchemy", use: "burst", element: "magic", power: 1.4, weaken: 0.08},
    "一颗化不开的冰，握久了手心发麻。扔出去会炸成一片白雾。"],
  ["gear_thunder_gem", "雷晶", "gear", [["sulphur2", 2], ["ember2", 1]], 130,
    {slot: "alchemy", use: "cannon", element: "magic", power: 1.6},
    "石头里有东西一直在动。凑近听能听见很轻的噼啪声。"],
  ["gear_heal_crystal", "治疗结晶", "gear", [["herb2", 2], ["water2", 1], ["光", 1]], 140,
    {slot: "alchemy", use: "heal", element: "magic", heal: 0.3},
    "握在手里会慢慢变温。她做这个的时候总是多留两块在自己兜里。"],
  ["gear_arcanet_pendant", "魔导吊坠", "gear", [["core3", 1], ["magic3", 1], ["木", 1]], 230,
    {slot: "alchemy", use: "cannon", element: "magic", power: 1.75, pierce: 0.1},
    "坠子里封着一条会自己转的光。挂在身上，放招的时候它会先亮一下。"],
  ["gear_dragonflame", "龙炎", "gear", [["dragon3", 1], ["fire3", 2], ["sulphur2", 1]], 350,
    {slot: "alchemy", use: "burst", element: "magic", power: 1.95, pierce: 0.15},
    "罐子里装的是一口没熄的火。抱着走路的时候得离衣服远一点。"],

  // ── ⑤ 食物：回精力、饱食、心情 ──────────────────────────────────────────
  ["potion_jelly", "蜜糖果冻", "potion", [["berry1", 2], ["甜", 1]], 66,
    {mood: 16, hunger: 10},
    "抖一抖会晃。她做的这个从来不放凉，说凉了就不好吃了。"],
  ["potion_grill", "烤鱼串", "potion", [["fish2", 1], ["salt1", 1], ["火", 1]], 105,
    {hunger: 30, energy: 10},
    "串起来的鱼，边上一圈焦。撒了盐，趁热吃最好。"],
  ["potion_pancake", "松饼", "potion", [["grain1", 2], ["milk1", 1], ["honey2", 1]], 100,
    {hunger: 26, mood: 14},
    "烙得很厚，中间软。淋了蜜，切开来会塌一点。"],
  ["potion_stew", "香草炖肉", "potion", [["meat2", 2], ["herb3", 1], ["water2", 1]], 180,
    {hunger: 45, energy: 18},
    "炖了一下午，肉一戳就散。汤面上浮着一层油花和几片叶子。"],

  // ── ⑤b 高阶食物（2026-11-24 用户 m00006 队列里那条：「你看下再加点M/ S级的食物」）──
  // M 级 = 四阶（炼金 Lv41~60）、S 级 = 五阶（Lv61~80，见 tierOfLevel 的映射）。
  // 原来四阶只有 3 条、五阶只有 1 条（以太精华），而且四阶那 3 条里两条是药不是饭。
  // 这里按「真要坐下来吃一顿」的思路各补 3 条，阶位靠 base 落区间
  // （RECIPE_TIER_BASE = [0,86,155,260,430,610]），料沿着本阶材料族走。
  ["potion_starplate", "星屑碟", "potion", [["starstone3", 1], ["grain1", 2], ["honey2", 1], ["星", 1]], 312,
    {hunger: 42, mood: 28, energy: 16},
    "细碎的星砂撒在煎得发脆的饼上，端出来的时候还在轻轻亮。她说这东西不能放凉了吃，凉了光就熄了。"],
  ["potion_frostsoup", "霜心炖盅", "potion", [["ice4", 1], ["meat2", 2], ["water2", 1]], 336,
    {hunger: 54, energy: 24, mood: 12},
    "用永冻之心化开的水炖的肉汤。锅沿一路结着薄霜，喝下去从喉咙暖到胃里，霜只在碗边。"],
  ["potion_dragonfeast", "龙心宴", "potion", [["dragon4", 1], ["meat2", 2], ["herb3", 1]], 388,
    {hunger: 62, energy: 32, mood: 20},
    "一小块龙心石磨成粉，只为把整桌菜的分量抬起来。她说这一顿做下来，够出门走一整天不找吃的。"],
  // ⚠️ 别在这几条里写 hp/mp/sp：文件下面那段「装备数值统一缩放」会对
  //    非专属装备的 atk/mag/def/mdef/hp/mp/sp 一律除以 10，药水也在它的
  //    遍历范围里（实测 potion_element 的 hp:200 落成 20），食物只用
  //    hunger/mood/energy 三个字段最稳。
  ["potion_aetherbrew", "以太酿", "potion", [["aether5", 1], ["water2", 2], ["leaf1", 2]], 468,
    {energy: 72, mood: 30},
    "倒进杯里的时候几乎看不见液体，只有一圈圈的光在往上浮。喝完不觉得饱，只觉得不累了。"],
  ["potion_phoenixfeast", "不死鸟盛宴", "potion", [["phoenixfeather5", 1], ["meat2", 2], ["herb3", 1]], 524,
    {hunger: 78, energy: 42, mood: 30},
    "一根不死鸟羽只取中间那一小段，余下的火气全进了肉里。吃完会有一阵短暂的暖，像刚晒过太阳。"],
  ["potion_moontear_tea", "月泪茶", "potion", [["moontear5", 1], ["water2", 1], ["herb3", 2]], 556,
    {mood: 46, energy: 36, hunger: 18},
    "月泪石在热水里化成一缕银线。她只在自己心里最乱的时候泡这个，说喝了能把念头捋顺。"],

  // ── 贤者之石（2026-11-23 用户 m09224 天赋「等价」的解锁物）────────────────
  // 用户空槽意图：「获取贤者之石配方」，备注「如果洗点自动失效」⇒ 这条配方本身
  // 不进技能树（布局里是 hidden，只在 DIY 图鉴里列出来），点「等价」时才写进已学清单。
  // 洗点时 talents 整个清空，s.known 里那条也要跟着摘掉（见 workshop.mjs 的 respecTalents）。
  ["sage_stone", "贤者之石", "gear", [["eternal6", 1], ["worldstone6", 1], ["phoenixheart6", 1]], 820,
    {slot: "trinket", mag: 260, atk: 260, mdef: 220, def: 220, hp: 900, energy: 0.1},
    "一小块红得发暗的石头，握久了像是能听见自己在说话。她做成之后不太敢多看它。"],

  // ══════════════════════════════════════════════════════════════════════════
  // 药剂 / 卷轴 / 炼金物品 大补（2026-11-23 用户 m11081）
  //
  // 原话：「我让你加点东西，你只知道吃是吧！！！什么各种药剂卷，炼金物品什么的 /
  //        实在不懂你可以参考一下 苏菲的炼金工房2」
  //
  // 参照那套体系补齐四条线，而不是继续堆食物：
  //   ① 爆弹 / 炮击 / 腐蚀 —— 原来只有 11 件且六阶是空的，这里按阶补满
  //   ② 新的三种战斗用法：drain 吸魔（伤害+回蓝）、barrier 结界（本场减伤）、
  //      purge 净化（回血回蓝）—— 原来只有 burst/corrode/cannon/heal 四种
  //   ③ 属性增益药（力量/守护/魔力/破甲/幸运）—— 喝下去挂 3 场战斗，
  //      走 buffs.mjs 的临时增益，不是立刻加数值
  //   ④ 卷轴真的能用了 —— 原来 10 条卷轴 type 只是 describeEffect 里一行字，
  //      全库没有执行逻辑（见本文件 :896 那条注释）。这里给新卷轴带上
  //      `spell`（封着一手法术，战斗里撕开就用）或 `buff`（挂若干趟采集增益），
  //      由 world.mjs 的 use_scroll 命令与 combat 的卷轴槽真正读起来。
  //
  // 阶位仍然由 recipeTier() 从 value + 材料反解（RECIPE_TIER_BASE = [0,86,155,260,430,610]），
  // 所以材料族的地板阶必须 ≤ 目标阶，value 必须落在目标区间。
  // ══════════════════════════════════════════════════════════════════════════

  // ── 一、爆弹 / 炮击 / 腐蚀：按阶补满，六阶不再空缺 ────────────────────────
  ["gear_ice_shard2", "霜爆晶", "gear", [["ice2", 1], ["water2", 1], ["星", 1]], 190,
    {slot: "alchemy", use: "burst", element: "magic", power: 1.85, weaken: 0.15},
    "比冰晶大一圈，里头冻着一缕没散开的白气。砸开的时候整片地面都会结霜。"],
  ["gear_thunder_gem2", "雷光晶", "gear", [["core3", 1], ["sulphur2", 2], ["星", 1]], 250,
    {slot: "alchemy", use: "cannon", element: "magic", power: 1.95, pierce: 0.1},
    "石头里的噼啪声变得更密了，隔着布也烫手。扔出去是一道直直的白线。"],
  ["gear_star_bomb", "星屑爆弹", "gear", [["star3", 1], ["sulphur2", 2], ["火", 1]], 250,
    {slot: "alchemy", use: "burst", element: "magic", power: 1.9},
    "罐子里装的是磨碎的星砂。炸开是一蓬细亮的光，落下来像下了一场小雨。"],
  ["gear_bomb3", "灭世爆弹", "gear", [["dragon3", 1], ["sulphur2", 2], ["星辉", 1]], 400,
    {slot: "alchemy", use: "burst", element: "physical", power: 2.3, pierce: 0.15},
    "外头那层陶换成了龙鳞衬里，炸开的时候连她自己的耳朵都要嗡一下。"],
  ["gear_bomb4", "星陨轰弹", "gear", [["eternal6", 1], ["sulphur2", 2], ["fire3", 1]], 700,
    {slot: "alchemy", use: "burst", element: "physical", power: 2.6, pierce: 0.25},
    "做成一枚沉甸甸的球。她说这个不是用来扔的，是用来「放下去然后快跑」的。"],
  ["gear_cannon3", "彗星炮", "gear", [["stariron5", 1], ["魔", 2], ["星辉", 1]], 520,
    {slot: "alchemy", use: "cannon", element: "magic", power: 2.35, pierce: 0.2},
    "铜管换成了陨铁，炮口那圈光变成了一条尾巴。开完炮要等它自己凉。"],
  ["gear_cannon4", "天穹炮", "gear", [["voidcore6", 1], ["magic3", 2], ["晶", 1]], 720,
    {slot: "alchemy", use: "cannon", element: "magic", power: 2.7, pierce: 0.3},
    "长的像一截空心柱子，里面什么都没有，却能听见很远的地方在回响。"],
  ["gear_acid3", "熔骨酸液", "gear", [["abyssgate6", 1], ["酸", 2], ["星辉", 1]], 660,
    {slot: "alchemy", use: "corrode", element: "magic", power: 2.4, weaken: 0.28},
    "瓶子得放在铅盒里。倒下去的地方先冒白烟，然后连声音都没了。"],

  // ── 二、新的三种战斗用法：吸魔 / 结界 / 净化 ──────────────────────────────
  ["gear_drain_orb", "吸魔水晶", "gear", [["core3", 1], ["pow2", 2]], 210,
    {slot: "alchemy", use: "drain", element: "magic", power: 1.5, drainMp: 0.25},
    "雾一样的东西在晶里打转。放完之后她自己的手指也会跟着亮一下。"],
  ["gear_drain_orb2", "灵魂汲器", "gear", [["voidbloom5", 1], ["core3", 2]], 470,
    {slot: "alchemy", use: "drain", element: "magic", power: 2.0, drainMp: 0.3},
    "黑色的漏斗，口朝下。用过一次要拿布裹起来，不然晚上会听见它在吸东西。"],
  ["gear_barrier1", "铁壁结界", "gear", [["石", 2], ["光", 1], ["魔", 1]], 120,
    {slot: "alchemy", use: "barrier", element: "physical", guard: 0.3},
    "一块刻了纹的河石。捏碎之后那层纹会浮起来，在身前撑一会儿。"],
  ["gear_barrier2", "圣盾结晶", "gear", [["crystal1", 1], ["光", 2], ["星辉", 1]], 320,
    {slot: "alchemy", use: "barrier", element: "magic", guard: 0.4},
    "指头大的晶体，光从里面折出来是六角的。撑开的时候安静得像进了屋子。"],
  ["gear_mirror_crystal", "镜像结晶", "gear", [["worldstone6", 1], ["crystal1", 2]], 680,
    {slot: "alchemy", use: "barrier", element: "magic", guard: 0.5},
    "对着它看会看见自己在看它。碎掉之前，打过来的东西都会先打在那层影子身上。"],
  ["gear_purge1", "净化之泪", "gear", [["water2", 2], ["herb2", 1], ["光", 1]], 130,
    {slot: "alchemy", use: "purge", element: "magic", heal: 0.2, restoreMp: 30},
    "落进水里会把水变清。她做这个的时候用的是自己攒的那个小玻璃瓶。"],
  ["gear_purge2", "圣泉之泪", "gear", [["aether5", 1], ["water2", 2], ["光", 1]], 480,
    {slot: "alchemy", use: "purge", element: "magic", heal: 0.35, restoreMp: 80},
    "颜色很淡，闻着像是下过雨的石头。喝一小口就够了，多了会想睡。"],
  ["gear_soul_pendant", "魂匣吊坠", "gear", [["moontear5", 1], ["core3", 1], ["光", 1]], 490,
    {slot: "alchemy", use: "purge", element: "magic", heal: 0.3, restoreMp: 100},
    "坠子里封着一小段别人留下来的力气，用一次就淡一分。她不太愿意问是谁的。"],

  // ── 三、属性增益药（喝下去挂 3 场战斗，走 buffs.mjs 的临时增益）──────────
  ["potion_mana", "魔力药剂", "potion", [["花", 2], ["water", 1]], 78,
    {mp: 20, buff: { magPct: 0.15 }, battles: 3},
    "喝下去舌根发凉，脑袋里会亮一块地方。她说写配方的时候喝这个最容易想起来。"],
  ["potion_mana2", "秘法药剂", "potion", [["gem2", 1], ["herb3", 1], ["water2", 1]], 210,
    {mp: 60, buff: { magPct: 0.3 }, battles: 3},
    "深紫色的，瓶壁上会留下旋涡。喝完之后看东西会多一层边。"],
  ["potion_str", "力量药剂", "potion", [["herb2", 1], ["骨", 1], ["火", 1]], 100,
    {buff: { atkPct: 0.2 }, battles: 3},
    "入口是烧的。她说这个不太适合配着饭吃，会咬到舌头。"],
  ["potion_str2", "巨人药剂", "potion", [["bone3", 1], ["herb4", 1], ["火", 2]], 300,
    {buff: { atkPct: 0.35 }, battles: 3},
    "颜色像浓汤，晃起来很慢。喝完之后手指会有点胀，握东西要用力气才松得开。"],
  ["potion_guard", "守护药剂", "potion", [["stone2", 1], ["herb2", 1], ["土", 1]], 105,
    {buff: { defPct: 0.2, mdefPct: 0.2 }, battles: 3},
    "灰白色，有细砂沉在底下。喝的时候得摇一摇，不然最后一口全是渣。"],
  ["potion_guard2", "磐石药剂", "potion", [["stone3", 1], ["ore3", 1], ["土", 1]], 310,
    {buff: { defPct: 0.35, mdefPct: 0.35 }, battles: 3},
    "喝完之后走路会觉得自己重了一点。她说这叫「心里有底」，不是胖。"],
  ["potion_focus", "破甲药剂", "potion", [["酸", 1], ["bone3", 1], ["星", 1]], 175,
    {buff: { pierce: 0.18 }, battles: 3},
    "味道很冲，喝的时候要捏着鼻子。眼睛会变得很尖，能看见甲片之间那条缝。"],
  ["potion_luck2", "幸运药剂", "potion", [["星", 1], ["草", 1], ["光", 1]], 120,
    {buff: { rare: 0.08, extra: 0.05 }, trips: 2},
    "亮晶晶的，喝起来像兑了糖的水。她每次出门前都会给自己留一瓶。"],
  ["potion_spring", "涌泉药", "potion", [["water2", 1], ["dew2", 1], ["草", 1]], 190,
    {mp: 80, sp: 40},
    "一股子青草味，喝完嘴里会回甘很久。她说这是她自己最常喝的一种。"],
  ["potion_sp", "体力药", "potion", [["肉", 1], ["herb2", 1], ["盐", 1]], 95,
    {sp: 50, energy: 6},
    "咸的，像把一顿饭熬成了一小瓶。打到一半喝这个最管用。"],
  ["potion_mind", "净心药", "potion", [["herb1", 2], ["water", 1], ["花", 1]], 58,
    {mood: 10, sp: 20},
    "很淡的一瓶，几乎尝不出味道。喝完心口那点堵会散开。"],

  // ── 四、卷轴：带上 spell / buff，真正能用了 ──────────────────────────────
  ["scroll_heal", "治愈卷轴", "scroll", [["herb2", 1], ["water2", 1], ["光", 1]], 120,
    {type: "magic", spell: { use: "heal", element: "magic", heal: 0.4}},
    "摊开的时候字会自己往回收。贴在伤口上，纸就一点点变透明了。"],
  ["scroll_massheal", "大治愈卷轴", "scroll", [["pearl3", 1], ["herb4", 1], ["aether5", 1]], 500,
    {type: "magic", spell: { use: "heal", element: "magic", heal: 0.7}},
    "整张纸面都写满了同一个小字。撕开的时候会有一阵很暖的风。"],
  ["scroll_fire", "火雨卷轴", "scroll", [["magic3", 1], ["fire3", 1], ["pow2", 2]], 330,
    {type: "magic", spell: { use: "burst", element: "magic", power: 2.2}},
    "轴头有一点焦。摊开之后上面那行字会先烧起来，然后整片天都红了。"],
  ["scroll_frost", "冰封卷轴", "scroll", [["magic3", 1], ["ice2", 2], ["crystal1", 1]], 300,
    {type: "magic", spell: { use: "burst", element: "magic", power: 2.0, weaken: 0.15}},
    "摸上去是凉的，放久了会把旁边的东西也冻住。撕开的时候声音很脆。"],
  ["scroll_thunder", "雷罚卷轴", "scroll", [["magic3", 1], ["starstone3", 1], ["core3", 1]], 460,
    {type: "magic", spell: { use: "cannon", element: "magic", power: 2.3, pierce: 0.2}},
    "卷着的时候看不见字，只有一道白。她说写这张的时候手一直在抖。"],
  ["scroll_gather2", "满载卷轴", "scroll", [["星辉", 1], ["骨", 1], ["光", 1]], 180,
    {type: "gather", buff: { extra: 0.25, rare: 0.15 }, trips: 2},
    "写满了这一带所有能捡的东西。出门前贴一张，回来的时候包会莫名地沉。"],
  ["scroll_lucky2", "鸿运卷轴", "scroll", [["star3", 1], ["starstone3", 1], ["花", 1]], 340,
    {type: "luck", buff: { rare: 0.3, extra: 0.2 }, trips: 3},
    "边角画了一圈很小的四叶草。她说这个其实没什么道理，但每次都很灵。"],
  ["scroll_escape", "脱身卷轴", "scroll", [["木", 2], ["羽", 1], ["草", 1]], 80,
    {type: "magic", spell: { use: "barrier", element: "magic", guard: 0.45}},
    "上面只有两个字：先走。撕开之后身后会起一阵很急的风。"],

  // ── 金属锭（2026-11-23 用户 m11771）──────────────────────────
  // 原话：「另外在DIY加上 各种金属锭的配方 在铁匠铺售卖，每个地方售卖的不一样」
  // ⇒ 八块锭，一阶到六阶各有着落，材料槽只写「矿/机」这种族名或低阶具体料，
  //   靠 value 把阶压在该在的地方（recipeTier 的规则见 recipeBaseTier）。
  //   它们不进 ALCHEMY_TREE（progress.mjs 里点名跳过），所以图鉴自动落在 DIY，
  //   学也只能在铁匠铺买 —— 六城的柜上各有各的产地货。
  // 用途：矿 → 锭 → 卖钱。锭的 value 一律压得比同阶矿石贵一截，
  //   所以「炼一锅再卖」是笔正经营生，不是白折腾。
  ["ingot_bronze", "青铜锭", "gear", [["矿", 2], ["机", 1]], 70,
    {ingot: true},
    "把破铜片和石头一起丢进去，出来是块沉甸甸的青铜。磕一下声音是闷的。"],
  ["ingot_pigiron", "生铁锭", "gear", [["矿", 3]], 55,
    {ingot: true},
    "最笨的那种锭，棱角都没磨平。她用来垫桌脚，也用来卖钱。"],
  ["ingot_iron", "铁锭", "gear", [["矿", 4]], 130,
    {ingot: true},
    "火候到位的铁锭，断面有一层细密的银灰。谁看了都知道这是好东西。"],
  ["ingot_steel", "钢锭", "gear", [["ore2", 2], ["fire3", 1]], 210,
    {ingot: true},
    "把铁在火里反复烧、反复砸。她说这一块比前一块听话多了。"],
  ["ingot_orichalcum", "山铜锭", "gear", [["ore3", 2], ["core3", 1]], 245,
    {ingot: true},
    "颜色像旧铜器，摸上去却是凉的。山里人拿它做不锈的东西。"],
  ["ingot_mithril", "秘银锭", "gear", [["ore4", 2], ["crystal1", 1]], 340,
    {ingot: true},
    "轻得不像金属，摆在窗边会自己泛一点点光。她不太舍得卖这一块。"],
  ["ingot_stariron", "陨铁锭", "gear", [["stariron5", 1], ["thunderore5", 1]], 500,
    {ingot: true},
    "从天上掉下来的铁，融的时候会噼啪响。冷却之后表面有细密的纹。"],
  ["ingot_abyss", "深渊锭", "gear", [["abyssgate6", 1], ["titanbone6", 1]], 720,
    {ingot: true},
    "黑得把光都吃进去了。拿在手里听不见声音，她说这块最好别带着睡觉。"],
  ["ingot_adamant", "精金锭", "gear", [["thunderore5", 2], ["frostcore5", 1]], 450,
    {ingot: true},
    "雷纹与霜心共同压出的精金，适合做五阶装备的机框。"],
];

// ── 四叶草赋色版（用户 m02553 第 3 条，2026-11-19）────────────────────
// 原来 88 张配方（11 素坯 + 77 赋色）把配方架占掉四分之一，玩家要翻七遍才看得完。
// 现在配方表里只留 11 张素坯；这 77 个赋色版退成派生数据 ——
// brew() 按锅里投进去的属性料现算颜色（见 cloverColorOf），算出哪个就取哪一行的
// 名字/效果/图，所以 `recipe(id)` 仍然查得到它们，老存档里炼好的赋色件也不会变成野数据。
const CLOVER_VARIANTS = [
  ["clover_staff_agate", "四叶草·玛瑙", "gear", [["草",2],["火",1],["药",1]], 144, { slot: "hand", atk: 5, mag: 24, kind: "staff", attr: "烈焰", attrBoost: 0.2 }],
  ["clover_staff_amber", "四叶草·琥珀", "gear", [["草",2],["土",1],["药",1]], 144, { slot: "hand", atk: 5, mag: 24, kind: "staff", attr: "大地", attrBoost: 0.2 }],
  ["clover_staff_jade", "四叶草·翡翠", "gear", [["草",2],["草",1],["药",1]], 144, { slot: "hand", atk: 5, mag: 24, kind: "staff", attr: "自然", attrBoost: 0.2 }],
  ["clover_staff_aqua", "四叶草·海蓝", "gear", [["草",2],["水",1],["药",1]], 144, { slot: "hand", atk: 5, mag: 24, kind: "staff", attr: "海洋", attrBoost: 0.2 }],
  ["clover_staff_fluor", "四叶草·萤石", "gear", [["草",2],["晶",1],["药",1]], 144, { slot: "hand", atk: 5, mag: 24, kind: "staff", attr: "雷电", attrBoost: 0.2 }],
  ["clover_staff_obsidian", "四叶草·黑耀", "gear", [["草",2],["酸",1],["药",1]], 144, { slot: "hand", atk: 5, mag: 24, kind: "staff", attr: "暗影", attrBoost: 0.2 }],
  ["clover_staff_diamond", "四叶草·钻石", "gear", [["草",2],["光",1],["药",1]], 144, { slot: "hand", atk: 5, mag: 24, kind: "staff", attr: "神圣", attrBoost: 0.2 }],
  ["clover_mace_agate", "百合·玛瑙", "gear", [["草",2],["火",1],["药",1]], 142, { slot: "hand", atk: 4, mag: 22, mdef: 5, kind: "staff", attr: "烈焰", attrBoost: 0.2 }],
  ["clover_mace_amber", "百合·琥珀", "gear", [["草",2],["土",1],["药",1]], 142, { slot: "hand", atk: 4, mag: 22, mdef: 5, kind: "staff", attr: "大地", attrBoost: 0.2 }],
  ["clover_mace_jade", "百合·翡翠", "gear", [["草",2],["草",1],["药",1]], 142, { slot: "hand", atk: 4, mag: 22, mdef: 5, kind: "staff", attr: "自然", attrBoost: 0.2 }],
  ["clover_mace_aqua", "百合·海蓝", "gear", [["草",2],["水",1],["药",1]], 142, { slot: "hand", atk: 4, mag: 22, mdef: 5, kind: "staff", attr: "海洋", attrBoost: 0.2 }],
  ["clover_mace_fluor", "百合·萤石", "gear", [["草",2],["晶",1],["药",1]], 142, { slot: "hand", atk: 4, mag: 22, mdef: 5, kind: "staff", attr: "雷电", attrBoost: 0.2 }],
  ["clover_mace_obsidian", "百合·黑耀", "gear", [["草",2],["酸",1],["药",1]], 142, { slot: "hand", atk: 4, mag: 22, mdef: 5, kind: "staff", attr: "暗影", attrBoost: 0.2 }],
  ["clover_mace_diamond", "百合·钻石", "gear", [["草",2],["光",1],["药",1]], 142, { slot: "hand", atk: 4, mag: 22, mdef: 5, kind: "staff", attr: "神圣", attrBoost: 0.2 }],
  ["clover_wand_agate", "鸢尾·玛瑙", "gear", [["草",2],["火",1],["药",1]], 146, { slot: "hand", mag: 28, kind: "staff", attr: "烈焰", attrBoost: 0.2 }],
  ["clover_wand_amber", "鸢尾·琥珀", "gear", [["草",2],["土",1],["药",1]], 146, { slot: "hand", mag: 28, kind: "staff", attr: "大地", attrBoost: 0.2 }],
  ["clover_wand_jade", "鸢尾·翡翠", "gear", [["草",2],["草",1],["药",1]], 146, { slot: "hand", mag: 28, kind: "staff", attr: "自然", attrBoost: 0.2 }],
  ["clover_wand_aqua", "鸢尾·海蓝", "gear", [["草",2],["水",1],["药",1]], 146, { slot: "hand", mag: 28, kind: "staff", attr: "海洋", attrBoost: 0.2 }],
  ["clover_wand_fluor", "鸢尾·萤石", "gear", [["草",2],["晶",1],["药",1]], 146, { slot: "hand", mag: 28, kind: "staff", attr: "雷电", attrBoost: 0.2 }],
  ["clover_wand_obsidian", "鸢尾·黑耀", "gear", [["草",2],["酸",1],["药",1]], 146, { slot: "hand", mag: 28, kind: "staff", attr: "暗影", attrBoost: 0.2 }],
  ["clover_wand_diamond", "鸢尾·钻石", "gear", [["草",2],["光",1],["药",1]], 146, { slot: "hand", mag: 28, kind: "staff", attr: "神圣", attrBoost: 0.2 }],
  ["clover_orb_agate", "流星·玛瑙", "gear", [["草",2],["火",1],["药",1]], 150, { slot: "hand", atk: 11, mag: 23, kind: "hybrid", attr: "烈焰", attrBoost: 0.2 }],
  ["clover_orb_amber", "流星·琥珀", "gear", [["草",2],["土",1],["药",1]], 150, { slot: "hand", atk: 11, mag: 23, kind: "hybrid", attr: "大地", attrBoost: 0.2 }],
  ["clover_orb_jade", "流星·翡翠", "gear", [["草",2],["草",1],["药",1]], 150, { slot: "hand", atk: 11, mag: 23, kind: "hybrid", attr: "自然", attrBoost: 0.2 }],
  ["clover_orb_aqua", "流星·海蓝", "gear", [["草",2],["水",1],["药",1]], 150, { slot: "hand", atk: 11, mag: 23, kind: "hybrid", attr: "海洋", attrBoost: 0.2 }],
  ["clover_orb_fluor", "流星·萤石", "gear", [["草",2],["晶",1],["药",1]], 150, { slot: "hand", atk: 11, mag: 23, kind: "hybrid", attr: "雷电", attrBoost: 0.2 }],
  ["clover_orb_obsidian", "流星·黑耀", "gear", [["草",2],["酸",1],["药",1]], 150, { slot: "hand", atk: 11, mag: 23, kind: "hybrid", attr: "暗影", attrBoost: 0.2 }],
  ["clover_orb_diamond", "流星·钻石", "gear", [["草",2],["光",1],["药",1]], 150, { slot: "hand", atk: 11, mag: 23, kind: "hybrid", attr: "神圣", attrBoost: 0.2 }],
  ["clover_sword_agate", "护卫·赤铁", "gear", [["火",1],["药",1]], 148, { slot: "hand", atk: 27, def: 4, kind: "melee", attr: "烈焰", attrBoost: 0.2 }],
  ["clover_sword_amber", "护卫·奥金", "gear", [["草",2],["土",1],["药",1]], 148, { slot: "hand", atk: 27, def: 4, kind: "melee", attr: "大地", attrBoost: 0.2 }],
  ["clover_sword_jade", "护卫·辉铋", "gear", [["草",2],["草",1],["药",1]], 148, { slot: "hand", atk: 27, def: 4, kind: "melee", attr: "自然", attrBoost: 0.2 }],
  ["clover_sword_aqua", "护卫·魔钢", "gear", [["草",2],["水",1],["药",1]], 148, { slot: "hand", atk: 27, def: 4, kind: "melee", attr: "海洋", attrBoost: 0.2 }],
  ["clover_sword_fluor", "护卫·紫铜", "gear", [["草",2],["晶",1],["药",1]], 148, { slot: "hand", atk: 27, def: 4, kind: "melee", attr: "雷电", attrBoost: 0.2 }],
  ["clover_sword_obsidian", "护卫·黑铁", "gear", [["草",2],["酸",1],["药",1]], 148, { slot: "hand", atk: 27, def: 4, kind: "melee", attr: "暗影", attrBoost: 0.2 }],
  ["clover_sword_diamond", "护卫·秘银", "gear", [["草",2],["光",1],["药",1]], 148, { slot: "hand", atk: 27, def: 4, kind: "melee", attr: "神圣", attrBoost: 0.2 }],
  ["clover_bow_agate", "狩猎·赤铁", "gear", [["草",2],["火",1],["药",1]], 152, { slot: "hand", atk: 24, spd: 4, kind: "melee", attr: "烈焰", attrBoost: 0.2 }],
  ["clover_bow_amber", "狩猎·奥金", "gear", [["草",2],["土",1],["药",1]], 152, { slot: "hand", atk: 24, spd: 4, kind: "melee", attr: "大地", attrBoost: 0.2 }],
  ["clover_bow_jade", "狩猎·辉铋", "gear", [["草",2],["草",1],["药",1]], 152, { slot: "hand", atk: 24, spd: 4, kind: "melee", attr: "自然", attrBoost: 0.2 }],
  ["clover_bow_aqua", "狩猎·魔钢", "gear", [["草",2],["水",1],["药",1]], 152, { slot: "hand", atk: 24, spd: 4, kind: "melee", attr: "海洋", attrBoost: 0.2 }],
  ["clover_bow_fluor", "狩猎·紫铜", "gear", [["草",2],["晶",1],["药",1]], 152, { slot: "hand", atk: 24, spd: 4, kind: "melee", attr: "雷电", attrBoost: 0.2 }],
  ["clover_bow_obsidian", "狩猎·黑铁", "gear", [["草",2],["酸",1],["药",1]], 152, { slot: "hand", atk: 24, spd: 4, kind: "melee", attr: "暗影", attrBoost: 0.2 }],
  ["clover_bow_diamond", "狩猎·秘银", "gear", [["草",2],["光",1],["药",1]], 152, { slot: "hand", atk: 24, spd: 4, kind: "melee", attr: "神圣", attrBoost: 0.2 }],
  ["clover_scythe_agate", "收割·赤铁", "gear", [["草",2],["火",1],["药",1]], 149, { slot: "hand", atk: 30, kind: "melee", attr: "烈焰", attrBoost: 0.2 }],
  ["clover_scythe_amber", "收割·奥金", "gear", [["草",2],["土",1],["药",1]], 149, { slot: "hand", atk: 30, kind: "melee", attr: "大地", attrBoost: 0.2 }],
  ["clover_scythe_jade", "收割·辉铋", "gear", [["草",2],["草",1],["药",1]], 149, { slot: "hand", atk: 30, kind: "melee", attr: "自然", attrBoost: 0.2 }],
  ["clover_scythe_aqua", "收割·魔钢", "gear", [["草",2],["水",1],["药",1]], 149, { slot: "hand", atk: 30, kind: "melee", attr: "海洋", attrBoost: 0.2 }],
  ["clover_scythe_fluor", "收割·紫铜", "gear", [["草",2],["晶",1],["药",1]], 149, { slot: "hand", atk: 30, kind: "melee", attr: "雷电", attrBoost: 0.2 }],
  ["clover_scythe_obsidian", "收割·黑铁", "gear", [["草",2],["酸",1],["药",1]], 149, { slot: "hand", atk: 30, kind: "melee", attr: "暗影", attrBoost: 0.2 }],
  ["clover_scythe_diamond", "收割·秘银", "gear", [["草",2],["光",1],["药",1]], 149, { slot: "hand", atk: 30, kind: "melee", attr: "神圣", attrBoost: 0.2 }],
  ["clover_axe_agate", "破碎·赤铁", "gear", [["草",2],["火",1],["药",1]], 154, { slot: "hand", atk: 32, spd: -1, kind: "melee", attr: "烈焰", attrBoost: 0.2 }],
  ["clover_axe_amber", "破碎·奥金", "gear", [["草",2],["土",1],["药",1]], 154, { slot: "hand", atk: 32, spd: -1, kind: "melee", attr: "大地", attrBoost: 0.2 }],
  ["clover_axe_jade", "破碎·辉铋", "gear", [["草",2],["草",1],["药",1]], 154, { slot: "hand", atk: 32, spd: -1, kind: "melee", attr: "自然", attrBoost: 0.2 }],
  ["clover_axe_aqua", "破碎·魔钢", "gear", [["草",2],["水",1],["药",1]], 154, { slot: "hand", atk: 32, spd: -1, kind: "melee", attr: "海洋", attrBoost: 0.2 }],
  ["clover_axe_fluor", "破碎·紫铜", "gear", [["草",2],["晶",1],["药",1]], 154, { slot: "hand", atk: 32, spd: -1, kind: "melee", attr: "雷电", attrBoost: 0.2 }],
  ["clover_axe_obsidian", "破碎·黑铁", "gear", [["草",2],["酸",1],["药",1]], 154, { slot: "hand", atk: 32, spd: -1, kind: "melee", attr: "暗影", attrBoost: 0.2 }],
  ["clover_axe_diamond", "破碎·秘银", "gear", [["草",2],["光",1],["药",1]], 154, { slot: "hand", atk: 32, spd: -1, kind: "melee", attr: "神圣", attrBoost: 0.2 }],
  ["clover_rapier_agate", "噬魂·赤铁", "gear", [["草",2],["火",1],["药",1]], 154, { slot: "hand", atk: 26, crit: 0.06, kind: "melee", attr: "烈焰", attrBoost: 0.2 }],
  ["clover_rapier_amber", "噬魂·奥金", "gear", [["草",2],["土",1],["药",1]], 154, { slot: "hand", atk: 26, crit: 0.06, kind: "melee", attr: "大地", attrBoost: 0.2 }],
  ["clover_rapier_jade", "噬魂·辉铋", "gear", [["草",2],["草",1],["药",1]], 154, { slot: "hand", atk: 26, crit: 0.06, kind: "melee", attr: "自然", attrBoost: 0.2 }],
  ["clover_rapier_aqua", "噬魂·魔钢", "gear", [["草",2],["水",1],["药",1]], 154, { slot: "hand", atk: 26, crit: 0.06, kind: "melee", attr: "海洋", attrBoost: 0.2 }],
  ["clover_rapier_fluor", "噬魂·紫铜", "gear", [["草",2],["晶",1],["药",1]], 154, { slot: "hand", atk: 26, crit: 0.06, kind: "melee", attr: "雷电", attrBoost: 0.2 }],
  ["clover_rapier_obsidian", "噬魂·黑铁", "gear", [["草",2],["酸",1],["药",1]], 154, { slot: "hand", atk: 26, crit: 0.06, kind: "melee", attr: "暗影", attrBoost: 0.2 }],
  ["clover_rapier_diamond", "噬魂·秘银", "gear", [["草",2],["光",1],["药",1]], 154, { slot: "hand", atk: 26, crit: 0.06, kind: "melee", attr: "神圣", attrBoost: 0.2 }],
  ["clover_katana_agate", "净灵·赤铁", "gear", [["草",2],["火",1],["药",1]], 154, { slot: "hand", atk: 28, spd: 3, kind: "melee", attr: "烈焰", attrBoost: 0.2 }],
  ["clover_katana_amber", "净灵·奥金", "gear", [["草",2],["土",1],["药",1]], 154, { slot: "hand", atk: 28, spd: 3, kind: "melee", attr: "大地", attrBoost: 0.2 }],
  ["clover_katana_jade", "净灵·辉铋", "gear", [["草",2],["草",1],["药",1]], 154, { slot: "hand", atk: 28, spd: 3, kind: "melee", attr: "自然", attrBoost: 0.2 }],
  ["clover_katana_aqua", "净灵·魔钢", "gear", [["草",2],["水",1],["药",1]], 154, { slot: "hand", atk: 28, spd: 3, kind: "melee", attr: "海洋", attrBoost: 0.2 }],
  ["clover_katana_fluor", "净灵·紫铜", "gear", [["草",2],["晶",1],["药",1]], 154, { slot: "hand", atk: 28, spd: 3, kind: "melee", attr: "雷电", attrBoost: 0.2 }],
  ["clover_katana_obsidian", "净灵·黑铁", "gear", [["草",2],["酸",1],["药",1]], 154, { slot: "hand", atk: 28, spd: 3, kind: "melee", attr: "暗影", attrBoost: 0.2 }],
  ["clover_katana_diamond", "净灵·秘银", "gear", [["草",2],["光",1],["药",1]], 154, { slot: "hand", atk: 28, spd: 3, kind: "melee", attr: "神圣", attrBoost: 0.2 }],
  ["clover_shield_agate", "守护·赤铁", "gear", [["木",2],["火",1],["药",1]], 145, { slot: "offhand", def: 27, mdef: 11, hp: 32, kind: "shield", attr: "烈焰", attrBoost: 0.2 }],
  ["clover_shield_amber", "守护·奥金", "gear", [["木",2],["土",1],["药",1]], 145, { slot: "offhand", def: 27, mdef: 11, hp: 32, kind: "shield", attr: "大地", attrBoost: 0.2 }],
  ["clover_shield_jade", "守护·辉铋", "gear", [["木",2],["草",1],["药",1]], 145, { slot: "offhand", def: 27, mdef: 11, hp: 32, kind: "shield", attr: "自然", attrBoost: 0.2 }],
  ["clover_shield_aqua", "守护·魔钢", "gear", [["木",2],["水",1],["药",1]], 145, { slot: "offhand", def: 27, mdef: 11, hp: 32, kind: "shield", attr: "海洋", attrBoost: 0.2 }],
  ["clover_shield_fluor", "守护·紫铜", "gear", [["木",2],["晶",1],["药",1]], 145, { slot: "offhand", def: 27, mdef: 11, hp: 32, kind: "shield", attr: "雷电", attrBoost: 0.2 }],
  ["clover_shield_obsidian", "守护·黑铁", "gear", [["木",2],["酸",1],["药",1]], 145, { slot: "offhand", def: 27, mdef: 11, hp: 32, kind: "shield", attr: "暗影", attrBoost: 0.2 }],
  ["clover_shield_diamond", "守护·秘银", "gear", [["木",2],["光",1],["药",1]], 145, { slot: "offhand", def: 27, mdef: 11, hp: 32, kind: "shield", attr: "神圣", attrBoost: 0.2 }],
];
const CLOVER_TAG = { agate: "火", amber: "土", jade: "草", aqua: "水", fluor: "晶", obsidian: "酸", diamond: "光" };
/** 成品素坯承担主体材料；赋色只补属性料与药料，不再重复要草/石/果。 */
for (const row of CLOVER_VARIANTS) row[3] = [[CLOVER_TAG[row[0].split("_").at(-1)] || "晶", 1], ["药", 1]];
const CLOVER_MAP = new Map(CLOVER_VARIANTS.map((r) => [r[0], r]));
export const CLOVER_VARIANT_ROWS = CLOVER_VARIANTS;
// 2026-12-23 用户 m07933：「把恶搞装备挪到 DIY / 按这个逻辑再做一些恶搞的药剂或者食物，
// 比如饥饿药水喝了 -饱食度这种；任务或者商店售卖都可以，这种配方直接放 DIY 就行」。
//   ①前 8 条是正经采集工具（树上，用户已排好位置）；
//   ②后面 18 条是恶搞工具，配方树里已挪进 DIY 组（hidden），这里只补数据；
//   ③最后 12 条是恶搞药剂/食物，没有树节点 ⇒ 自动进 DIY。
// 槽位一律用「标签」或素材 id，值都卡在阶位基准里（RECIPE_TIER_BASE），保证阶位算得准。
const EGG_RECIPES = [
  // ── 8 件正经采集工具 ──
  ["gear_nightlamp", "夜行灯", "gear", [["矿", 2]], 70, { slot: "tool", night: true, rare: 0.05 }, "灯芯是从萤石里抠出来的，走夜路看得清脚下。她说这灯最大的用处是不用再摸黑绕开石头。"],
  ["gear_mithril_pick", "秘银鹤嘴锄", "gear", [["矿", 2], ["木", 1]], 140, { slot: "tool", job: "mining", extra: 0.28, rare: 0.08 }, "锄头轻得像根树枝，敲下去石头自己裂开。"],
  ["gear_star_basket", "星辉背篓", "gear", [["皮", 2], ["草", 2]], 240, { slot: "tool", job: "herb", extra: 0.45 }, "篓子内壁衬着一层星辉，采下来的草药放进去不容易蔫。"],
  ["gear_star_fishing", "星辰鱼竿", "gear", [["布", 2], ["木", 2]], 410, { slot: "tool", job: "fishing", rare: 0.12, extra: 0.35 }, "竿身缠着星光一样的丝线，鱼咬钩时整根竿会亮一下。"],
  ["gear_rune_sickle", "灵纹镰刀", "gear", [["骨", 2], ["木", 2]], 600, { slot: "tool", job: "herb", rare: 0.2, extra: 0.25 }, "刀刃上刻着细细的灵纹，割草的时候几乎听不见声音。"],
  ["gear_moon_lantern", "月华提灯", "gear", [["星", 2], ["魔", 2]], 590, { slot: "tool", night: true, rare: 0.18 }, "灯罩里锁着一小片月光，照到的地方连影子都变淡。"],
  ["gear_star_compass", "星海罗盘", "gear", [["星", 2], ["星辉", 1]], 700, { slot: "tool", duration: -0.25 }, "指针不指北，指最近的路。"],
  ["gear_abyss_fishing", "深渊鱼竿", "gear", [["骨", 2], ["星辉", 1]], 720, { slot: "tool", job: "fishing", rare: 0.22, extra: 0.5 }, "线沉得进最深的水里，拉上来时还带着海底的冷气。"],
  // ── 18 件恶搞采集工具（配方树里都在 DIY） ──
  ["gear_joke_bass_rod", "鲈鱼垂钓者", "gear", [["鱼", 2], ["木", 1]], 150, { slot: "tool", job: "fishing", rare: -0.15, extra: 0.4, matBoost: { fish_bass: 0.4 } }, "名字叫鲈鱼垂钓者，只对鲈鱼有反应——拎着它去湖边，鲈鱼特别容易上钩，别的鱼倒不太理它。"],
  ["gear_joke_holenet", "千疮百孔的渔网", "gear", [["布", 1], ["草", 1]], 60, { slot: "tool", job: "fishing", extra: 0.5, rare: -0.25 }, "网眼大得能漏过整条鱼，但捞上来的东西反倒多了。"],
  ["gear_joke_rustpick", "生锈的鹤嘴锄", "gear", [["矿", 1]], 55, { slot: "tool", job: "mining", extra: 0.4, rare: -0.3 }, "锈到一敲就掉渣，渣子砸在石头上，反而崩出不少碎料。"],
  ["gear_joke_owl_lamp", "夜猫子提灯", "gear", [["矿", 1], ["水", 1]], 130, { slot: "tool", night: true, energy: 0.15 }, "灯油里掺了提神的东西，走一晚上都不困——就是白天也睡不着。"],
  ["gear_joke_greedy_basket", "贪心背篓", "gear", [["皮", 2]], 230, { slot: "tool", extra: 0.5, duration: 0.15 }, "背篓会自己往回捡东西，连走路都变慢了。"],
  ["gear_joke_scholar_compass", "学者的罗盘", "gear", [["机", 1], ["光", 1]], 230, { slot: "tool", duration: -0.2, rare: -0.1 }, "罗盘只认最短的路，绕开了所有好玩的地方。"],
  ["gear_joke_dew_sickle", "露水镰刀", "gear", [["草", 2]], 58, { slot: "tool", job: "herb", rare: 0.12, extra: -0.08 }, "刀刃上永远挂着一层露水，割得越细，掉得越多。"],
  ["gear_joke_halfpick", "三心二意的镐", "gear", [["矿", 1], ["木", 1]], 135, { slot: "tool", job: "mining", extra: 0.25, rare: -0.2 }, "挖两下就换地方，所以总能碰上别的东西。"],
  ["gear_joke_ghost_lamp", "鬼火提灯", "gear", [["火", 2], ["魔", 1]], 245, { slot: "tool", night: true, rare: 0.1, energy: 0.2 }, "火苗是绿的，照亮的路比灯本身还短。"],
  ["gear_joke_oldrod", "钓王的旧竿", "gear", [["木", 2]], 235, { slot: "tool", job: "fishing", extra: 0.3, rare: -0.12 }, "据说上过钓王的岸，鱼线早换了三回。"],
  ["gear_joke_tinbasket", "铁皮背篓", "gear", [["矿", 2]], 130, { slot: "tool", extra: 0.3, duration: 0.1 }, "薄铁皮敲的，装满会响。"],
  ["gear_joke_stardust_sickle", "星尘镰刀", "gear", [["星", 1], ["骨", 1]], 240, { slot: "tool", job: "herb", rare: 0.15, extra: -0.05 }, "刃口落满星尘，割草时沙沙作响。"],
  ["gear_joke_late_compass", "迟到的罗盘", "gear", [["机", 1]], 130, { slot: "tool", duration: 0.08, rare: 0.08 }, "它总比你先到一步，然后指条更远的路。"],
  ["gear_joke_fishgloves", "抓鱼的手套", "gear", [["皮", 1], ["布", 1]], 130, { slot: "tool", job: "fishing", rare: 0.15 }, "手套内侧全是倒刺，鱼进来就别想走。"],
  ["gear_joke_twigclip", "捡树枝的夹子", "gear", [["木", 1]], 58, { slot: "tool", job: "herb", extra: 0.2 }, "夹子专夹枯枝，夹多了自然带上别的。"],
  ["gear_joke_minerpick", "挖矿狂人镐", "gear", [["矿", 2], ["光", 1]], 400, { slot: "tool", job: "mining", extra: 0.6, duration: 0.1 }, "镐头磨得雪亮，挖起来不知道停。"],
  ["gear_joke_stool", "钓鱼佬的板凳", "gear", [["木", 2]], 60, { slot: "tool", job: "fishing", rare: 0.05, energy: 0.05 }, "一坐就坐一天，腰也不酸。"],
  ["gear_joke_darklamp", "夜盲的提灯", "gear", [["矿", 1], ["水", 1]], 62, { slot: "tool", night: true, rare: -0.1 }, "灯罩糊了层黑灰，照亮范围只有脚尖。"],
  // ── 12 件恶搞药剂 / 食物（负数效果真的会掉） ──
  ["potion_hunger", "饥饿药水", "potion", [["草", 1], ["酸", 1]], 34, { hunger: -35, kind: "drink" }, "喝下去胃里咕咕叫，饱食度掉了一大截。她说这东西拿去坑人挺合适。"],
  ["potion_insomnia", "失眠药水", "potion", [["菌", 1], ["水", 1]], 96, { energy: -40, mood: -6, kind: "drink" }, "喝完眼睛瞪得像铜铃。"],
  ["potion_gloom", "沮丧香", "potion", [["花", 2], ["菌", 1]], 190, { mood: -30, kind: "drink" }, "味道像雨天没晒干的被子。"],
  ["potion_hollow", "掏空丸", "potion", [["药", 2], ["土", 1]], 330, { hunger: -60, kind: "drink" }, "一颗下去，饿得能听见回声。"],
  ["potion_daydream", "空想秘药", "potion", [["星", 1], ["魔", 2]], 480, { energy: -60, mood: 15, kind: "drink" }, "精神飘到很远的地方，身体留在原地。"],
  ["potion_forget", "遗忘药水", "potion", [["灵", 2], ["水", 1]], 640, { mood: -45, energy: -20, kind: "drink" }, "喝完想不起来为什么要喝它。"],
  ["food_leftover", "隔夜饭", "potion", [["谷", 1], ["肉", 1]], 40, { hunger: 22, mood: -12 }, "凉了，还结着一层油。"],
  ["food_spicysoup", "辣到冒烟的汤", "potion", [["酸", 2], ["水", 1]], 110, { hunger: 16, energy: 15, mood: -10 }, "喝完眼泪直流，人倒是精神了。"],
  ["food_sourstew", "馊掉的炖菜", "potion", [["肉", 1], ["菌", 2]], 200, { hunger: 26, mood: -24 }, "闻着不对，吃着更不对。"],
  ["food_jittercoffee", "抖到停不下来的咖啡", "potion", [["酸", 2], ["水", 1]], 350, { energy: 45, mood: -15 }, "手抖得连杯子都端不稳。"],
  ["food_starsoda", "过期的星光汽水", "potion", [["星辉", 1], ["水", 2]], 500, { energy: 30, mood: -20 }, "气早就跑光了，剩一层发光的糖浆。"],
  ["food_dragonchili", "龙息辣椒", "potion", [["龙", 1], ["酸", 2]], 660, { hunger: 30, energy: 20, mood: -25 }, "咬一口，喉咙里像有龙在喷火。"],
  // ── 6 张恶搞卷轴（2026-12-30，用户「卷轴配方可以出一点恶搞的」）──
  // 全部 randomShop：只在《神秘的配方》盲盒 / 日常偶尔掉的那一池里；走真正的 use_scroll。
  ["scroll_prank_escape", "脚底抹油卷轴", "scroll", [["木", 2], ["风", 1], ["草", 1]], 60, { type: "home" }, "写了半页「先走」，剩下半页是「记得别回头」。撕开之后确实快，就是姿势不太好看。"],
  ["scroll_prank_fog", "糊脸卷轴", "scroll", [["草", 2], ["水", 1], ["土", 1]], 55, { type: "gather", buff: { extra: -0.15, rare: -0.2 }, trips: 2 }, "一撕开就起一团灰，糊自己一脸。她说本来是要糊别人的。"],
  ["scroll_prank_moth", "引蛾卷轴", "scroll", [["花", 2], ["光", 1], ["星", 1]], 90, { type: "luck", buff: { rare: 0.3, extra: -0.2 }, trips: 2 }, "夜里撕开，翅膀扑棱扑棱的。好东西确实来了，就是别的也来了。"],
  ["scroll_prank_dust", "起灰卷轴", "scroll", [["土", 2], ["矿", 1]], 70, { type: "gather", buff: { extra: 0.35, rare: -0.3 }, trips: 2 }, "纸上全是灰，一抖满屋子都是。灰多了，什么都能多捡两样。"],
  ["scroll_prank_hiccup", "打嗝卷轴", "scroll", [["谷", 1], ["水", 1], ["菌", 1]], 65, { type: "magic", spell: { use: "burst", element: "magic", damageMin: 1, damageMax: 3 } }, "撕开之后谁都忍不住打了个嗝。敌人好像被吓了一跳，好像又没有。"],
  ["scroll_prank_mirror", "照妖卷轴", "scroll", [["光", 1], ["魔", 1], ["水", 1]], 85, { type: "magic", spell: { use: "barrier", element: "magic", guard: 0.1 } }, "纸面亮得能照出人影。撕开后罩住的那一层薄得跟纸一样。"],
];
// 只有前 8 件正经工具留在配方树上（花炼金点学）；恶搞工具与恶搞药剂/食物
// 一律 `shopOnly: true` —— 不进 ALCHEMY_TREE（否则会占炼金点、且节点是 hidden 的学不到），
// 由 `shopRecipes()` 自动摆进配方小铺（8 倍价），也就符合用户「商店售卖，配方放 DIY」。
const EGG_TREE_IDS = new Set(EGG_RECIPES.slice(0, 8).map((r) => r[0]));
for (const row of EGG_RECIPES) {
  // 2027-01-01 text-audit P0：鲈鱼垂钓者（gear_joke_bass_rod）是恶搞任务奖励，
  // 若保留 shopOnly/randomShop 会同时能在商店买到（违背任务专属不发商店配方铁律），
  // 改为 questOnly（和其它恶搞任务奖励饰品一致）。
  if (row[0] === "gear_joke_bass_rod") {
    row[5] = { ...row[5], questOnly: true };
    delete row[5].shopOnly;
    delete row[5].randomShop;
    continue;
  }
  // 2026-12-23 用户：「新的配方可以做成随机的商店售卖，鱼鱼想要惊喜」
  // ⇒ shopOnly = 只能花钱在配方小铺学；randomShop = 不进任何城的固定货架，
  //   而是每天从这一池里随机摸一件摆出来（见 recipeShopFor）。
  if (!EGG_TREE_IDS.has(row[0])) row[5] = { ...row[5], shopOnly: true, randomShop: true };
}
for (const row of EGG_RECIPES) if (!RECIPES.some((r) => r[0] === row[0])) RECIPES.push(row);
export const EGG_RECIPE_IDS = EGG_RECIPES.map((r) => r[0]);
// 模型 A/B/C/E 生成配方（模型 A/B/C 带 shopOnly/randomShop/localShop/questOnly 标记，来源隔离见 progress.mjs）
for (const row of GENCONTENT.recipes || []) {
  if (!RECIPES.some((r) => r[0] === row[0])) RECIPES.push(row);
}
// 2027-01-01 方案②：21 城专属剧情纪念 curio（questOnly，不进树、不上货架）
for (const row of CITY_STORY_RECIPES) {
  if (!RECIPES.some((r) => r[0] === row[0])) RECIPES.push(row);
}
// 2027-01-01 方案③-B：T3 探索装备 + T4 储备装备/摆件 + T3 摆件
// shop 源的非 curio 用 shopShelfOnly（进配方小铺每日池、不进技能树、不走小卖部盲盒）；
// shop 源的 curio 用 localShop 之外的常规装饰走 shopRecipes 池（source=shop）。
for (const row of RECIPES_T34GC) {
  const id = row[0];
  const flags = { ...(RECIPE_T34GC_FLAGS?.[id] || {}) };
  if (RECIPE_T34GC_SOURCE?.[id] === "shop" && row[2] === "gear") {
    delete flags.shopOnly;
    flags.shopShelfOnly = true;
  }
  row[5] = { ...row[5], ...flags };
  if (!RECIPES.some((r) => r[0] === id)) RECIPES.push(row);
}
// 2027-01-01 方案③-A：25 个 T3 便携冒险药剂 + 15 张功能卷轴
for (const row of RECIPES_T3PS) {
  const id = row[0];
  const src = RECIPE_T3PS_SOURCE?.[id];
  row[5] = { ...row[5] };
  if (src === "shop") { row[5].shopShelfOnly = true; delete row[5].shopOnly; delete row[5].randomShop; }
  else if (src === "randomShop") { row[5].shopOnly = true; row[5].randomShop = true; }
  if (!RECIPES.some((r) => r[0] === id)) RECIPES.push(row);
}
const REC = new Map(RECIPES.map((r) => [r[0], r]));
// 赋色版不在 RECIPES 里，但 `recipe(id)` 必须仍然查得到它们 ——
// 老存档里炼好的四叶草·玛瑙要能继续显示名字、算价、拼 `good-clover_staff_agate.webp` 那张图。
export const recipe = (id) => REC.get(id) || CLOVER_MAP.get(id) || null;

/**
 * 工具栏里有没有「常备三件」里的某一件（2026-11-22 用户 m05580 拍板）。
 *
 * 原话选项：「做成真配方，背包判定改成认 uid」。
 * 背景：帐篷/干粮/便携锅原来只活在 catalog.mjs 的 GEAR 里，是按字符串 id 记的；
 *   现在它们同时是 alchemy.mjs 里的 gear_camp_* 三条真配方，炼出来按 uid 记。
 *   于是判定有两种写法，都得认：
 *     ① 老存档的字符串 id：backpack 里直接有 "tent" / "ration" / "portable_pot"
 *     ② 新成品：backpack 里放的是 uid，要顺着 uid 查到 recipeId，再看效果里的 `camp` 字段
 *
 * 放在 alchemy.mjs 而不是 world.mjs：workshop.mjs（开锅要查便携锅）也得用，
 * 而 workshop 已经 import 了这边、不能反过来 import world（会成环）。
 *
 * @param w     存档（要读 w.backpack 和 w.workshop.goods）
 * @param kind  "tent" | "ration" | "pot"
 */
export const CAMP_LEGACY_IDS = {
  tent: "tent",
  ration: "ration",
  pot: "portable_pot",
};
export function bagHasCamp(w, kind) {
  const legacy = CAMP_LEGACY_IDS[kind];
  if (!legacy) return false;
  const bag = (w && w.backpack) || [];
  if (bag.includes(legacy)) return true;
  const goods = (w && w.workshop && w.workshop.goods) || [];
  for (const id of bag) {
    const g = goods.find((x) => x.uid === id);
    if (!g) continue;
    const e = recipe(g.recipeId)?.[5] || {};
    if (e.camp === kind) return true;
  }
  return false;
}

// ── 分步合成的前件（任务包 10，2026-11-19）──────────────────────────
// 配方表 :436-437 那行注释写着「先炼素坯，再用同属性的料赋色」，但 brew() 只认素材 id
// （`material(id)` 查得到才算数），素坯是**成品**，带着 uid 躺在储物箱里，
// 根本进不了槽位 —— 于是 77 条赋色版一直能被直接凭空炼出来，素坯成了摆设。
//
// 这里把「谁是谁的前件」写成派生数据（不复制一份名单，改配方表自动跟着走），
// 真正的校验与消耗放在 workshop.craft()：成品要按 uid 找、要查有没有穿在身上/摆上架。
//
// ⚠️ 魔女三阶（witch4/5/6，93 条）**故意不设前件**：它们在设定集里是魔女 / 大魔女 /
// 魔女之王三种不同的武装，用的是 4/5/6 阶材料，不是同一件的三次升级；20 条武器之间
// 也没有确定的一对一映射，硬套「必须拿上一阶成品」会让一件前件能升成多件，
// 或者把玩家永久卡死在某一件上。所以只在四叶草这条真实的「素坯→赋色」链上接前置。
const CLOVER_COLOR =
  /^clover_(staff|mace|wand|orb|sword|bow|scythe|axe|rapier|katana|shield)_(agate|amber|jade|aqua|fluor|obsidian|diamond)$/;

/** 素坯本身（不带颜色后缀）。颜色由 cloverTintOf() 现算，不再靠独立配方。 */
const CLOVER_BASE =
  /^clover_(staff|mace|wand|orb|sword|bow|scythe|axe|rapier|katana|shield)$/;

/**
 * 这张配方要不要先投一件别的成品？返回 { recipeId, label, need } 或 null。
 *
 * 2026-11-19 用户 m02553 第 3 条之后这里恒返回 null：四叶草不再是「先炼素坯再赋色」
 * 两步走，而是同一张素坯配方按投进去的料现算颜色（见 cloverTintOf）。
 * 函数留在原地是因为 workshop.craft() 还在调它，谁要重新引入前件就从这里接。
 */
export function recipePrecursor(id) {
  return null;
}

// ── 四叶草定色（用户 m02553 第 3 条，2026-11-19）────────────────────
// 原来 77 张赋色配方各占一格，配方架被四叶草占掉四分之一（用户原话「不然四叶草
// 占据的配方位置太多了」）。现在配方表里只留 11 张素坯，颜色按锅里投了什么料现算：
// 数一数 picked 里带各属性标签的件数，最多（且至少 CLOVER_TINT_MIN 件）的那个属性
// 就是这锅的颜色；一样多时按下面这张表的先后取（前面的优先）。
//
// ⚠️「草」不算颜色 —— 每锅的槽位里固定有 2 件草料（素坯的底色），算进去就锅锅都是
// 自然色了。自然色（翡翠）改由「木」这条来出：芦苇、蒲草同时带 草+木，投两把就出翡翠。
// ⚠️「晶」排在「光」前面是必须的：紫水晶 / 晶簇同时带 石光晶，投两件时 光 和 晶 都记 2；
// 想要纯光色得用只带光的月长石 / 世界树石。
// ⚠️「酸」排最后：酸柠/橙子是最容易拿到的果类料（素坯的果槽就 2 件），要是排在前面，
// 锅锅都是黑耀色，别的颜色全出不来。想炼黑耀就得用「不带别的属性」的料把另外两槽占住。
const CLOVER_TINT = [
  ["晶", "fluor"],
  ["木", "jade"],
  ["水", "aqua"],
  ["火", "agate"],
  ["土", "amber"],
  ["光", "diamond"],
  ["酸", "obsidian"],
];
const CLOVER_TINT_MIN = 2;

/** 按投进去的料算这一锅出哪种颜色，算不出（没到 2 件）就返回 null = 素坯。 */
export function cloverTintOf(picked, componentGoods = []) {
  const count = new Map();
  // 只有「素坯 + 通用部件」才由宝石定色；已选好的彩色配方保留它指定的颜色。
  const body = componentGoods.find((g) => CLOVER_BASE.test(String(g.recipeId || "")));
  if (body) {
    const gem = componentGoods.map((g) => recipe(g.recipeId)).find((r) => r?.[5]?.color);
    return gem?.[5]?.color || null;
  }
  for (const id of picked || []) {
    const tags = material(id)?.[4] || [];
    for (const [tag] of CLOVER_TINT) {
      if (tags.includes(tag)) count.set(tag, (count.get(tag) || 0) + 1);
    }
  }
  let best = null;
  let bestN = 0;
  for (const [tag, color] of CLOVER_TINT) {
    const n = count.get(tag) || 0;
    if (n > bestN) {
      bestN = n;
      best = color;
    }
  }
  return bestN >= CLOVER_TINT_MIN ? best : null;
}

// 开局就会的五张，其余去商会学（花钱）。
export const START_RECIPES = [
  "potion_heal",
  "potion_energy",
  "gear_gloves",
  "curio_bell",
  "scroll_gather",
];
export const RECIPE_LEARN_FACTOR = 8; // 学费 = 基础价值 × 8
// 《神秘的配方》那张卷的图标（复用现成的卷轴图，别再新增素材）。
export const MYSTERY_ICON = "scroll_lucky2";

// ── 阶位（2026-11-09 用户 m02685 提出、m03197 拍板 5A/6A） ──────────────
// 配方按基础价值三等分：<71 一阶、<119 二阶、其余三阶（122 张切成 43/39/40）。
// 另外「槽位必须用到高阶材料」的配方会被抬上去 —— 不然会出现「10 级能炼龙鳞护甲」
// 这种明显不合理的事（它要的三阶料，10 级根本采不到、也买不起）。
// 2026-11-13 用户 m00440「第一组你一起改」：物价三条一起改，阈值跟着重解。
// 成品 base 补到「料值 × 2.5」（原来 107 张里 18 张低于成本线，补完 0 张），
// 涨幅封顶 ×2，免得一张龙的配方孤零零跳到天价。
// 阈值是按「新 base 分布 ＋ 旧的分档人数（40/40/24/3）」反解出来的，换阶 0 条。
// 2026-11-16 用户 m01157：「可以预先把 456阶的先预设」⇒ 阶位从 4 档扩到 6 档。
// 阈值按现有 110 张的 base 分布（26~618）反解，保证六档都不空：
// 一阶 56 / 二阶 24 / 三阶 13 / 四阶 12 / 五阶 4 / 六阶 1。
export const RECIPE_TIER_BASE = [0, 86, 155, 260, 430, 610]; // 下标 0 占位，tier 从 1 起
export function recipeBaseTier(base) {
  for (let t = MAX_TIER; t > 1; t--) {
    if (base >= RECIPE_TIER_BASE[t - 1]) return t;
  }
  return 1;
}
/** 配方「算式阶位」= max(基础价值那一档, 槽位要求的材料最低可得阶)。只留给炼制难度/品质用。 */
export function recipeTierRaw(id) {
  const r = recipe(id);
  if (!r) return 1;
  // 三阶专属武装有固定的玩法档位，不能被「草/药」这些低阶配方材料
  // 反向拖成二阶；四至六阶魔女继续按原配方与材料推导。
  if (id.startsWith("clover_") && r[5]?.slot === "hand") return 3;
  // 2026-11-13 用户 m00440：技能卷轴这一整类配方取消了（技能改成买来即会 / 周委托给），
  // 原来这里那条 skillTier 分支成了死代码，一并删掉。
  let tier = recipeBaseTier(r[4]);
  for (const [want] of r[3]) {
    tier = Math.max(tier, Math.min(MAX_TIER, minTierOfWant(want)));
  }
  return tier;
}

/**
 * 配方阶位：以编辑器里手配的为准（2026-12-12 用户 m12537「炼金术的等级和我配置的不匹配」、
 * m12923「2统一一下」）。图鉴 / 商店 / 委托单 / 学习门槛 / 背包角标 全走这一条；
 * 布局里没配才回落到算式阶位。炼制难度与品质仍按「算式阶位」算（见 recipeTierRaw）。
 */
export function recipeTier(id) {
  const t = layoutTierOf("r:" + id);
  return t || recipeTierRaw(id);
}

// ── 战斗数值重做（2026-11-23 用户 m00077）─────────────────────────────
// 鲸鱼七件（用户 m00571）：「等级B级强度+一点额外技能就行了，比如集齐一套
// （不算武器）额外的甩尾技能（鲸鱼尾巴攻击，物理+魔法伤害，任意武器都可以释放）」。
// ⇒ 门槛是不含主手的七件（护符/鳞盾/胸甲/软帽/手套/长靴/腰带），凑齐给套装技能；
//   数值全部落在二阶普通装备区间，比四叶草三阶专属低一档。
export const WHALE_SET_SLOTS = ["charm", "offhand", "head", "gloves", "foot", "waist", "trinket1", "trinket2"];
export const WHALE_SKILL = "sb_whale_tail";
// 八件对应南方海角八城（每城全足迹给一张）。护符/鳞盾是 DIY 里原有的鲸鱼件，
// 这里只补 whaleSet 标记；其余六件是新配方，只靠成就发图纸，商店与技能树都不出
// —— effect.achievementOnly 是这三道闸（配方小铺 / 公会小卖部 / 技能树）共用的判据。
const WHALE_ROWS = [
  ["gear_whale_armor", "鲸鱼胸甲", "gear", [["海", 1], ["皮", 2]], 132, { slot: "charm", def: 100, mdef: 50, hp: 200, whaleSet: true, achievementOnly: true },
    "鲸骨撑起来的胸甲，摸着凉，可穿上以后胸口一直是温的。"],
  ["gear_whale_helm", "鲸鱼软帽", "gear", [["海", 1], ["布", 2]], 104, { slot: "head", def: 40, mdef: 60, hp: 80, whaleSet: true, achievementOnly: true },
    "帽檐做得像尾鳍，低头的时候它会跟着轻轻晃一下。"],
  ["gear_whale_gloves", "鲸鱼手套", "gear", [["海", 1], ["皮", 1], ["布", 1]], 96, { slot: "gloves", def: 40, mdef: 30, hp: 60, whaleSet: true, achievementOnly: true },
    "掌心里那层皮又软又韧，握什么都像握住一块暖水。"],
  ["gear_whale_boots", "鲸鱼长靴", "gear", [["海", 1], ["皮", 2]], 110, { slot: "foot", def: 30, spd: 25, duration: -0.08, whaleSet: true, achievementOnly: true },
    "靴底压着一层鲸脂，走在碎石上也听不见声音。"],
  ["gear_whale_waist", "鲸鱼腰卷", "gear", [["海", 1], ["布", 1], ["皮", 1]], 98, { slot: "waist", def: 50, mdef: 30, hp: 60, whaleSet: true, achievementOnly: true },
    "缠在腰上的宽布带，走快了会有一股咸味扬起来。"],
  ["gear_whale_flute", "鲸鱼骨笛", "gear", [["海", 2], ["光", 1]], 118, { slot: "trinket", mag: 70, mdef: 40, energy: 0.05, whaleSet: true, achievementOnly: true },
    "用一截鲸骨磨出来的小笛，吹不响，可贴在心口会有回音。"],
];
RECIPES.push(...WHALE_ROWS);
// 和 PART_ROWS 同理：REC 快照建于 push 之前，不补 REC.set 的话
// recipe() 永远是 null —— 前端、技能树、成就、recipeTier 全都查不到这几件。
for (const row of WHALE_ROWS) REC.set(row[0], row);
for (const id of ["gear_charm", "gear_shield"]) RECIPES.find((r) => r[0] === id)[5].whaleSet = true;

// ── 拾遗宝匣（2026-11-24 用户 m01580）────────────────────────
// 用户原话：「获取全部的特产配方并且做出成品，可以获得一个收藏品或者一个新配方
// （需要实用的装备或者给炼金技能点）」。
// ⇒ 把 38 件商店特产小物全做出来之后，成就那边发这一张图纸（成就专属，商店/树里都不出）。
// 定位是「日常实用」而不是又一件毕业装：偏防御与续航，trinket 位，和深渊之瞳错开用途。
const TREASURE_ROWS = [
  ["gear_treasure_box", "拾遗宝匣", "gear", [["光", 1], ["晶", 2], ["布", 1]], 620,
    { slot: "trinket", def: 220, mdef: 220, hp: 700, crit: 0.04, achievementOnly: true },
    "把她路上捡回来的零碎都收在里头。匣盖内侧刻着一行小字，只有她自己看得懂。"],
];
RECIPES.push(...TREASURE_ROWS);
for (const row of TREASURE_ROWS) REC.set(row[0], row);

// ── 成就专属武器（2026-11-28 用户「2.做」）────────────────────────
// 用户 2026-11-25 定的 50 级奖励表：**5·15·25·35·45 给成就专属武器**
// （「5 级给剑、15 级给法杖」），一阶一件、五件一趟走完。
// 原来这一格发的是金属锭（当时手主武器非树的都在四叶草/魔女任务链里，不能重复发）；
// 现在改成**这五件谁也不发的自家武器**，任务链一件都没有，不撞四路隔离。
// 闸和三源一致：`achievementOnly: true` ⇒ RECIPE_SOURCE 判成 achievement，
// 配方小铺/小卖部/集市/铁匠铺/技能树全都不出，learn() 也拒绝，
// 只有成就里程碑用 `itemRecipeId` 直接给成品（成品进背包，图纸不给她）。
// 「里程」系列：一阶到五阶各一件，都是同阶普通武器的 1.1~1.2 倍，
// 定位是「陪你走过一个十级」的纪念品，不是毕业装 —— 毕业装在任务链/炼金树。
const ACH_WEAPON_ROWS = [
  ["ach_sword1", "里程·初愿剑", "gear", [["矿", 2], ["机", 1]], 80,
    { slot: "hand", kind: "melee", atk: 72, spd: 20, achievementOnly: true },
    "剑柄上刻着一条浅浅的横线，是你第一次把东西炼成的那天。"],
  ["ach_staff2", "里程·寻梦杖", "gear", [["木", 2], ["光", 1]], 140,
    { slot: "hand", kind: "staff", atk: 40, mag: 160, spd: 10, achievementOnly: true },
    "杖头那点光白天看不见，夜里会跟着你的呼吸一明一暗。"],
  ["ach_bow3", "里程·逐风弓", "gear", [["木", 2], ["兽", 1], ["风", 1]], 220,
    { slot: "hand", kind: "melee", atk: 220, spd: 30, achievementOnly: true },
    "弓弦是旧的，拉满的时候会响一声，像有人在很远的地方应你。"],
  ["ach_axe4", "里程·劈岩斧", "gear", [["矿", 3], ["火", 1]], 400,
    { slot: "hand", kind: "melee", atk: 360, mag: 90, def: 400, achievementOnly: true },
    "斧刃上留着几道崩口，你没磨掉——每一道都是砍开过什么。"],
  ["ach_spear5", "里程·长夜剑", "gear", [["stariron5", 1], ["光", 2]], 600,
    { slot: "hand", kind: "melee", atk: 640, def: 500, spd: 25, achievementOnly: true },
    "剑身比你还高一点。夜里握久了，会分不清是它在发凉还是你的手在发热。"],
];
RECIPES.push(...ACH_WEAPON_ROWS);
for (const row of ACH_WEAPON_ROWS) REC.set(row[0], row);

// ── 玛拉利亚 / 浮空群岛 第一批内容（2026-12-03 用户 m05725）──────────
// 用户原话：「配方和数值可以先做，这个不影响，特别是技能树外的各种小配方，
//   还有独立的配方，装备类的也可以加，还有炼金装备，比如魔法学园任务就可以给这种」。
// ⇒ 这批全部**不进炼金技能树**，靠四种标记分流（判据在 progress.mjs）：
//   · acadSet / skySet + achievementOnly ⇒ 成就发图纸（校服套 / 天空系列）
//   · smithOnly ⇒ 只在铁匠铺卖配方（金属装备武器、金属锭走 ingot 标记）
//   · shopOnly  ⇒ 只在配方小铺卖（当地特色小配方）
//   · questOnly ⇒ 只由任务链发（学园/云港任务给的三件炼金装备，等任务链落盘后接入）
// 数值口径：value 落在 260~430 ⇒ 三阶（Lv40~59 档），普通三阶装备档位。
// 属性在下面的 scaledCombat 里统一 ÷10，所以这里写的是 10 倍源码值。
const ACAD_ROWS = [
  ["gear_acad_cap", "学园校服帽", "gear", [["布", 1], ["魔", 1]], 190, { slot: "head", def: 170, mdef: 120, hp: 260, acadSet: true, achievementOnly: true },
    "帽檐压着一道学园的银线，低头的时候，能看见自己映在铜扣上的一小点。"],
  ["gear_acad_coat", "学园校服上衣", "gear", [["布", 2], ["魔", 1]], 240, { slot: "charm", def: 200, mdef: 150, hp: 340, acadSet: true, achievementOnly: true },
    "深蓝的料子里织着极细的银丝，要走到灯下才看得见。"],
  ["gear_acad_skirt", "学园校服裙", "gear", [["布", 2], ["晶", 1]], 175, { slot: "waist", def: 150, mdef: 110, hp: 220, acadSet: true, achievementOnly: true },
    "褶子熨得很平。跑起来的时候，裙摆总比人先一步拐弯。"],
  ["gear_acad_shoes", "学园校服皮鞋", "gear", [["皮", 1], ["布", 1]], 185, { slot: "foot", def: 120, spd: 60, duration: -0.05, acadSet: true, achievementOnly: true },
    "鞋跟敲在石板上是清脆的一声。那阵子她总刻意放轻脚步。"],
  ["gear_acad_badge", "学园校徽", "gear", [["晶", 1], ["光", 1]], 200, { slot: "trinket", mag: 260, mdef: 100, energy: 0.04, acadSet: true, achievementOnly: true },
    "一枚小小的星形徽章，别在胸口。摸上去比看上去暖。"],
];
const SKY_ROWS = [
  ["gear_sky_visor", "云海护目镜", "gear", [["晶", 1], ["风", 1]], 210, { slot: "head", def: 180, mdef: 140, spd: 40, skySet: true, achievementOnly: true },
    "镜片是拿岛上捡的碎云晶磨的，看远的东西会微微发蓝。"],
  ["gear_sky_cloak", "云纹披风", "gear", [["布", 2], ["风", 1]], 250, { slot: "charm", def: 220, mdef: 170, hp: 300, skySet: true, achievementOnly: true },
    "披风里子缝着几缕云絮，风一大它就会自己鼓起来。"],
  ["gear_sky_gloves", "风羽手套", "gear", [["羽", 1], ["布", 1]], 225, { slot: "gloves", def: 130, mdef: 100, spd: 40, skySet: true, achievementOnly: true },
    "指尖缝了一层薄薄的风羽，握绳子不磨手。"],
  ["gear_sky_boots", "浮空长靴", "gear", [["皮", 1], ["风", 1]], 235, { slot: "foot", def: 140, spd: 80, duration: -0.08, skySet: true, achievementOnly: true },
    "靴底是空的，踩在云上也不会陷下去。"],
  ["gear_sky_belt", "云带", "gear", [["布", 1], ["光", 1]], 215, { slot: "waist", def: 150, mdef: 110, hp: 200, skySet: true, achievementOnly: true },
    "一条软得不像腰带的带子，系上以后走路会轻一点。"],
  ["gear_sky_whistle", "云鲸哨", "gear", [["晶", 1], ["星", 1]], 259, { slot: "trinket", mag: 300, mdef: 120, energy: 0.05, skySet: true, achievementOnly: true },
    "含在嘴里不用吹，云鲸也听得见。她说这是岛上的规矩。"],
];
const SMITH_ROWS = [
  ["gear_smith_hammer", "铁匠大锤", "gear", [["矿", 3], ["机", 1]], 200, { slot: "hand", kind: "melee", atk: 250, def: 60, spd: -10, smithOnly: true },
    "锤头是整块铁锻出来的，柄上缠着旧布。抡起来的时候，风声比锤先到。"],
  ["gear_smith_blade", "锻铁短剑", "gear", [["矿", 2], ["机", 1]], 190, { slot: "hand", kind: "melee", atk: 230, spd: 10, smithOnly: true },
    "剑身上没有花纹，就是一条干净的铁。铁匠说，剑本来就该是这样。"],
  ["gear_smith_plate", "铁匠胸甲", "gear", [["矿", 2], ["皮", 1]], 210, { slot: "charm", def: 240, mdef: 60, hp: 300, smithOnly: true },
    "胸口那块钢板留着一道没打磨的锤痕，她说不碍事。"],
  ["gear_smith_gauntlets", "铸铁护手", "gear", [["矿", 2], ["机", 1]], 175, { slot: "gloves", def: 150, atk: 40, smithOnly: true },
    "护手内侧垫了软皮，握什么都稳。"],
  ["gear_smith_greaves", "铸铁战靴", "gear", [["矿", 2], ["皮", 1]], 185, { slot: "foot", def: 160, spd: 20, smithOnly: true },
    "靴筒上有一圈铆钉，走起路来会轻轻响。"],
  ["gear_smith_belt", "铁链腰带", "gear", [["矿", 1], ["机", 1]], 170, { slot: "waist", def: 140, mdef: 40, hp: 180, smithOnly: true },
    "一环扣一环的铁链，沉是沉了点，挂在腰上很安心。"],
];
const ALCHEMY_GEAR_ROWS = [
  ["gear_acad_flask", "学园魔导烧瓶", "gear", [["晶", 1], ["魔", 1]], 190, { slot: "alchemy", use: "cannon", element: "magic", power: 1.9, questOnly: true },
    "瓶底刻着一圈看不懂的符文。摇一摇，里面的药液会自己发亮。"],
  ["gear_acad_prism", "星辉棱镜", "gear", [["晶", 2], ["星", 1]], 240, { slot: "alchemy", use: "burst", element: "magic", power: 2.1, pierce: 0.1, questOnly: true },
    "把光折成七道再打出去。用完以后镜面上会留一层白霜。"],
  ["gear_sky_burner", "云焰喷灯", "gear", [["机", 1], ["火", 1]], 215, { slot: "alchemy", use: "burst", element: "physical", power: 2.0, questOnly: true },
    "铜壶里装着云底的冷火，喷出来却是烫的。"],
];
const LOCAL_RECIPE_ROWS = [
  ["potion_acad_focus", "学园清醒药水", "potion", [["草", 1], ["魔", 1]], 120, { energy: 30, mood: 8, kind: "drink", shopOnly: true },
    "喝下去先是苦的，然后整个脑子像被人擦干净的窗。"],
  ["potion_acad_night", "夜读明眸露", "potion", [["草", 1], ["光", 1]], 140, { energy: 22, kind: "drink", shopOnly: true },
    "图书馆闭馆以后才用得上的东西。眼睛不酸，字反而更清楚。"],
  ["potion_acad_tea", "学园花草茶", "potion", [["花", 1], ["草", 1]], 100, { mood: 14, energy: 10, kind: "drink", shopOnly: true },
    "宿舍窗台上晒的几种花，抓一把扔进壶里就是一晚。"],
  ["potion_sky_soda", "云海汽水", "potion", [["水", 1], ["甜", 1]], 110, { energy: 28, hunger: 6, kind: "drink", shopOnly: true },
    "开盖的时候会冒出一小团云。喝起来像含了一口凉风。"],
  ["potion_sky_warm", "云顶暖身汤", "potion", [["水", 1], ["火", 1]], 150, { energy: 18, hunger: 20, kind: "drink", shopOnly: true },
    "在云上待久了容易手脚发凉。这一碗下去，指尖先热起来。"],
  ["potion_sky_clear", "高空定神剂", "potion", [["菌", 1], ["风", 1]], 150, { energy: 24, mood: 12, kind: "drink", shopOnly: true },
    "风大的时候人会晃神。这一小瓶下去，世界会稳一点。"],
];
const LOCAL_INGOT_ROWS = [
  ["ingot_moonbrass", "月黄铜锭", "gear", [["ore2", 3], ["光", 1]], 230, { ingot: true },
    "黄铜里掺了一点点月长石粉，冷的时候会泛出淡淡的青。"],
  ["ingot_cloudsilver", "云银锭", "gear", [["ore3", 2], ["风", 1]], 250, { ingot: true },
    "银里裹着一缕风，铸好以后比看上去轻一半。"],
  ["ingot_acadsteel", "学园精钢锭", "gear", [["ore3", 2], ["core3", 1]], 255, { ingot: true },
    "学园铸造课的作业标准。断面平得像一面小镜子。"],
];
for (const rows of [ACAD_ROWS, SKY_ROWS, SMITH_ROWS, ALCHEMY_GEAR_ROWS, LOCAL_RECIPE_ROWS, LOCAL_INGOT_ROWS]) {
  RECIPES.push(...rows);
  for (const row of rows) REC.set(row[0], row);
}

// 2026-12-03 用户 m06122 第 1 条：「可以提升 5%-10% 左右」
// ⚠️ 属性值在下面那段全局缩放里会 ÷10（`scaledCombat`），所以这里写的是**源码值**：
// 想让玩家看到的运行时值 = TARGET × 1.08，源码就要写 TARGET × 10.8（四舍五入）。
// 早先直接写「17」结果运行时只有 1.7，等于白做一版，这里改成按目标运行时值反推。
const NEW_BATCH_GEAR_STATS = {
  gear_acad_cap:      { def: 13, mdef: 11 },
  gear_acad_coat:     { def: 17, mdef: 9, hp: 26 },
  gear_acad_skirt:    { def: 12, mdef: 8, hp: 16 },
  gear_acad_shoes:    { def: 10, spd: 40, duration: -0.05 },
  gear_acad_badge:    { mag: 28, mdef: 11, energy: 1 },
  gear_sky_visor:     { def: 14, mdef: 12, spd: 40 },
  gear_sky_cloak:     { def: 18, mdef: 10, hp: 30 },
  gear_sky_gloves:    { def: 13, mdef: 9, spd: 40 },
  gear_sky_boots:     { def: 11, spd: 60, duration: -0.08 },
  gear_sky_belt:      { def: 12, mdef: 9, hp: 18 },
  gear_sky_whistle:   { mag: 32, mdef: 12, energy: 1 },
  gear_smith_hammer:  { atk: 28, def: 7, spd: -10 },
  gear_smith_blade:   { atk: 26, spd: 10 },
  gear_smith_plate:   { def: 26, mdef: 8, hp: 32 },
  gear_smith_gauntlets: { def: 17, atk: 4 },
  gear_smith_greaves: { def: 18, spd: 20 },
  gear_smith_belt:    { def: 15, mdef: 5, hp: 20 },
};
const NEW_BATCH_GEAR_BUMP = 1.08;
const SCALED_STATS = new Set(["atk", "mag", "def", "mdef", "hp", "mp", "sp"]);
for (const row of [...ACAD_ROWS, ...SKY_ROWS, ...SMITH_ROWS, ...ALCHEMY_GEAR_ROWS, ...LOCAL_RECIPE_ROWS]) {
  const e = row[5] || {};
  const target = NEW_BATCH_GEAR_STATS[row[0]];
  if (target) {
    for (const k of ["atk", "mag", "def", "mdef", "hp", "mp", "sp"]) delete e[k];
    for (const k of Object.keys(target)) {
      const v = target[k];
      e[k] = SCALED_STATS.has(k) ? Math.round(v * NEW_BATCH_GEAR_BUMP * 10) : v;
    }
  } else {
    // 药水/锭这类不进缩放，直接按 8% 抬生活数值。
    for (const k of ["energy", "mood", "hunger"]) {
      if (typeof e[k] === "number" && e[k] > 0) e[k] = Math.max(1, Math.round(e[k] * NEW_BATCH_GEAR_BUMP));
    }
  }
}

// ── 学园学分兑换装备（2026-12-26 用户 m02307「学校的委托额外学分报酬，可以到校长室兑换，
//    比如玛拉利亚的装备 3.5 阶大概 40-50 级」）─────────────────────────────
// 定位：三阶（Lv40~59）与四阶（Lv60~79）之间的「3.5 阶」过渡装，只走校长室学分兑换，
// 不进技能树、不上任何商店货架（creditOnly → RECIPE_SOURCE 里判成 credit）。
// 数值口径：在三阶顶端（云纹披风 def19.4/mdef10.8/hp32.4 等）与四阶入门（龙鳞护甲 def22…
// /hp55）之间取中间值；源码值是运行时×10（下面 scaledCombat 统一 ÷10）。
const CREDIT_ROWS = [
  ["gear_credit_blade", "学园制式长剑", "gear", [["矿", 2], ["魔", 1]], 238, { slot: "hand", kind: "melee", atk: 250, spd: 15, creditOnly: true },
    "铸造课优等生的毕业作业：剑脊上压了一道学园银线，比普通银剑重，也更稳。"],
  ["gear_credit_robe", "学园制式长袍", "gear", [["布", 3], ["魔", 1]], 250, { slot: "charm", def: 230, mdef: 140, hp: 360, creditOnly: true },
    "深蓝长袍罩着一层魔导丝，胸口别着校徽位置的空扣眼——等你自己别上一枚。"],
  ["gear_credit_hat", "学园制式礼帽", "gear", [["布", 2], ["晶", 1]], 215, { slot: "head", def: 165, mdef: 120, creditOnly: true },
    "帽檐比校服帽宽一截，帽带里缝着几缕导魔的银丝。"],
  ["gear_credit_boots", "学园制式长靴", "gear", [["皮", 2], ["魔", 1]], 225, { slot: "foot", def: 120, mdef: 70, spd: 50, creditOnly: true },
    "靴筒翻出一道银边，走路几乎没声，踏进图书馆也不会被管理员瞪。"],
  ["gear_credit_gloves", "学园制式手套", "gear", [["皮", 1], ["布", 1], ["魔", 1]], 220, { slot: "gloves", def: 165, mdef: 100, atk: 30, creditOnly: true },
    "手心垫了防滑皮，手背绣着学院的花纹。握剑、翻书两不误。"],
  ["gear_credit_belt", "学园制式腰带", "gear", [["布", 2], ["晶", 1]], 210, { slot: "waist", def: 150, mdef: 110, hp: 220, creditOnly: true },
    "宽腰带里衬了软布，挂着魔导器也不勒。"],
  ["gear_credit_pendant", "学园优等生徽章", "gear", [["晶", 2], ["光", 1]], 235, { slot: "trinket", mag: 320, mdef: 130, energy: 0.05, creditOnly: true },
    "金边星形徽章，只有学分攒够了才换得到。别在胸口，念咒都顺一点。"],
  ["gear_credit_shield", "学园制式圆盾", "gear", [["矿", 2], ["皮", 1]], 228, { slot: "offhand", def: 195, mdef: 95, hp: 260, creditOnly: true },
    "圆盾正面铸着学院的星纹，背面衬了减震的皮。"],
];
RECIPES.push(...CREDIT_ROWS);
for (const row of CREDIT_ROWS) REC.set(row[0], row);
export const CREDIT_RECIPES = CREDIT_ROWS.map((r) => r[0]);

// ── 恶搞饰品（2026-12-26 / 12-23 方案落地）─────────────────────────
// 12 件「奇怪条件领取」的娱乐向饰品：全部 questOnly（任务专属）——
// 不进技能树、不上任何货架、也不能花钱学；图纸只由玛拉利亚 / 浮空群岛的
// 「奇怪任务」发（见 tasks.mjs 的 RANDOM_RAW）。
// 主打新机制 vsFamily：{ 怪物族名: 伤害加成 }，键名与 combat.mjs 的 ENEMY_TYPE 一致
// （地精 / 鱼 / 野兽 / 巨龙 / 飞龙 / 幽灵 / 恶魔 / 构造体 / 巨人）。
//   物攻/魔攻类的 atkPct / defPct 是整场百分比（effectsOf 汇总、combat 读）。
//   数值量级参考同阶普通饰品（一~三阶基值 74~260、四阶 340~410）。
const JOKE_TRINKETS = [
  ["gear_joke_goblinbadge", "哥布林杀手徽章", "gear", [["兽", 2], ["矿", 1]], 230,
    { slot: "trinket", vsFamily: { 地精: 0.30 }, questOnly: true, atk: 50 },
    "兽牙磨的小徽章，背面刻着一行歪歪扭扭的字：地精见了绕道走。别在胸口时，遇上地精总觉得手更痒。"],
  ["gear_joke_fishking", "鲈鱼王认证", "gear", [["鱼", 2], ["水", 1]], 210,
    { slot: "trinket", vsFamily: { 鱼: 0.25 }, questOnly: true, atkPct: -0.10 },
    "一张用鱼鳞压成的证书，证明你钓上过一条比胳膊还长的鲈鱼。对鱼特别狠，就是举着力气小了些。"],
  ["gear_joke_badluck", "倒霉蛋护符", "gear", [["兽", 1], ["草", 2]], 150,
    { slot: "trinket", rare: -0.20, hp: 200, questOnly: true },
    "据说戴过它的人都炸过锅。护符很沉，沉得人莫名踏实。"],
  ["gear_joke_goggles", "捡漏者的眼镜", "gear", [["光", 2], ["机", 1]], 160,
    { slot: "trinket", rare: 0.08, energy: -0.10, questOnly: true },
    "镜片擦得再亮也看不出哪里沾了灰。戴上后眼神好得过头，就是走两步就喘。"],
  ["gear_joke_dragonslayer", "巨龙屠夫", "gear", [["骨", 2], ["龙", 1]], 400,
    { slot: "trinket", vsFamily: { 飞龙: 0.25, 巨龙: 0.25 }, questOnly: true },
    "一枚刻着龙翼的铜牌，是自称屠过龙的人留下的。飞龙和巨龙闻见味儿就多长两分脾气。"],
  ["gear_joke_beastbane", "野兽克星", "gear", [["皮", 2], ["骨", 1]], 250,
    { slot: "trinket", vsFamily: { 野兽: 0.20 }, questOnly: true },
    "一撮狼毛编成的结。野狼、野猪、雪兔这类野兽见了都要多挨两下。"],
  ["gear_joke_undeadfoe", "亡者之敌", "gear", [["晶", 2], ["光", 1]], 250,
    { slot: "trinket", vsFamily: { 幽灵: 0.25, 恶魔: 0.25 }, questOnly: true },
    "一小截银十字挂着，夜里会自己发凉。幽灵和恶魔这类亡者之物都怕它。"],
  ["gear_joke_golembreaker", "构造体克星", "gear", [["矿", 2], ["火", 1]], 250,
    { slot: "trinket", vsFamily: { 构造体: 0.20, 巨人: 0.20 }, questOnly: true },
    "从魔像身上掰下来的一颗齿轮，掂起来还挺沉。构造体和巨人挨它一下特别疼。"],
  ["gear_joke_glasscannon", "玻璃大炮", "gear", [["晶", 2], ["火", 1]], 360,
    { slot: "trinket", atkPct: 0.30, defPct: -0.50, questOnly: true },
    "一颗雕成拳头形状的玻璃蛋，亮得晃眼。打出去的东西更狠，可自己也更容易碎。"],
  ["gear_joke_mala", "苦行僧念珠", "gear", [["草", 2], ["花", 1]], 150,
    { slot: "trinket", energy: 0.20, spd: -50, questOnly: true },
    "一串磨得发亮的木念珠。心静下来省力气，就是走得慢，慢得像在数珠子。"],
  ["gear_joke_floatstone", "反重力的石头", "gear", [["星", 2], ["光", 1]], 220,
    { slot: "trinket", duration: -0.15, hp: -100, questOnly: true },
    "一块永远落不了地的石头，拴在腰间连步子都轻了。就是一路上都觉得自己也飘着。"],
  ["gear_joke_cat_charm", "猫的护符", "gear", [["鱼", 1], ["羽", 1]], 130,
    { slot: "trinket", vsFamily: { 鱼: 0.15, 飞鸟: 0.15 }, questOnly: true },
    "一个小小的猫爪印牌子。戴上去以后，鱼和鸟都莫名招你恨。"],
];
for (const row of JOKE_TRINKETS) {
  if (!RECIPES.some((r) => r[0] === row[0])) RECIPES.push(row);
  REC.set(row[0], row);
}
export const JOKE_TRINKET_IDS = JOKE_TRINKETS.map((r) => r[0]);

// ── 玛拉利亚 / 浮空群岛 前置设计（2026-12-01 用户 m02223）────────────
// 用户原话：「玛拉利亚在25-50级之间 浮空岛在35-55级之间，图可以不用画，
//   你可以预先设计一些对应的怪物等，城市可以先用ABC代替⋯⋯预计15-20个你要画一个大图了」。
// 这里只落**数据**（不画图、不建城），供后面画图与建城直接引用：
//   · 每区 8 个采集点：tier 按等级区间换算（25~39 → 2 阶，40~50/55 → 3 阶）
//   · 专属怪 5~6 只/区，走现有 ENEMIES 的字段格式，靠「出没地」串到点上
//   · 校服套：玛拉利亚学园统一着装（成就专属）；天空系列：浮空岛的飞行装（成就专属）
export const MANALIA_LEVEL_BAND = [25, 50];
export const SKYISLE_LEVEL_BAND = [35, 55];
export const MANALIA_SPOT_PLAN = [
  { id: "acadlake", label: "学院湖畔", tier: 2, level: 28 },
  { id: "acadlawn", label: "草坪广场", tier: 2, level: 31 },
  { id: "acadcourt", label: "演武庭院", tier: 2, level: 33 },
  { id: "acadstone", label: "旧石回廊", tier: 2, level: 36 },
  { id: "acadgrove", label: "塔影林", tier: 2, level: 38 },
  { id: "acadarchive", label: "禁书区", tier: 3, level: 41 },
  { id: "acadforge", label: "学园铸造场", tier: 3, level: 44 },
  { id: "acadspire", label: "观星塔顶", tier: 3, level: 49 },
];
export const SKYISLE_SPOT_PLAN = [
  { id: "clouddock", label: "云港栈桥", tier: 2, level: 36 },
  { id: "cloudfield", label: "浮草原", tier: 2, level: 38 },
  { id: "cloudfall", label: "落云瀑", tier: 2, level: 39 },
  { id: "cloudnest", label: "风巢崖", tier: 3, level: 42 },
  { id: "cloudreef", label: "碎岛礁", tier: 3, level: 45 },
  { id: "cloudruin", label: "浮空遗迹", tier: 3, level: 48 },
  { id: "cloudwhale", label: "鲸歌海", tier: 3, level: 51 },
  { id: "cloudpeak", label: "云顶石台", tier: 3, level: 54 },
];
// 武器「111-222」是独立基础伤害，atk/mag 是另外的属性加成，不再让两者
// 各乘一次 power。表内装备效果直接原地补齐，旧成品仍保留自己的旧面板。
// 专属武器（四叶草 / 魔女 4~6 阶）自带的技能倍率。
// 2026-11-24 用户 m03027：「不要改已经改完的技能值，属性值，你要只是修改专属武器的数值」
// ⇒ 补偿只加在专属武器身上，全局 WEAPON_SKILL_SCALE（0.15）与技能表、怪物表一个字节都不动。
// 偏高是必须的：专属区间是同阶普通的 3 倍以上，技能基础只有 1.5~2 倍，
// 用 0.15 的话玩家穿专属会觉得「放技能不如直接砍」（m02876）。
const SPECIAL_SKILL_SCALE = { clover: 0.9, witch: { 4: 0.9, 5: 1.0, 6: 1.15 } };

// ── 2026-12-06 用户 m00636 拍板：武器基础伤害加分类权重 ─────────────────
// 原话：「比如武器x0.85 权重，四叶草权重是1.05类似这样，修改一下武器的基础伤害」
// 配合同一轮的加法结算（技能 = 武器那一手 + 技能本体）：
//   普通武器 0.85 把「普攻」压一点，技能叠在它上面才不会跟普攻贴太近；
//   四叶草 / 魔女作为专属，给 1.05，让它们在同阶里仍然占一档。
export const WEAPON_BAND_WEIGHT = { normal: 0.85, clover: 1.05, witch: 1.05 };
// 2026-12-06 用户 m00649：「魔法技能是不能加武器伤害的……还有法杖类似武器额外多添加魔攻就可以持平了」
// 2026-12-06 用户 m01215：「你魔法武器额外加魔攻不就行了，把数值补回来」
// ⇒ 魔法技吃不到武器区间（见 combat.mjs 的 scaledDamage 第 5 参），法系主手只能靠自己的 mag 补。
// 原来法杖 mag 是个位数到一两百的拍脑袋值（T1 的杖 mag 9、T6 的杖 mag 96~150），
// 区间却从 5 涨到 982 —— mag 只涨了 14 倍、区间涨了 190 倍，高阶魔法必然塌。
//
// 定系数：魔攻是法杖唯一的成长轴，普攻 = 区间 + 魔攻×0.25（法系普攻系数见 combat.mjs 的 weaponDamage），
// 技能 = 技能本体 + 魔攻×0.75。
// 「放一阶技能（本体≈0）也不低于普攻」要求 0.75·M ≥ 区间 + 0.25·M，即 M ≥ 2.0 × 区间。
// 实际给 2.5 倍，留一点余量：连最顶阶那把杖（区间 4873）放一阶技能也还有 1.2 倍，
// 不会出现「高阶杖反而技能不如平A」。
const STAFF_MAG_RATIO = 2.5;

const DAMAGE_BANDS = [
  [5.5, 8.5], [17, 27], [47, 74], [125, 190], [320, 490], [820, 1280],
];
// 装备沿用一位小数保留差异；怪物和等级成长单独缩放，不能在这里统一取整。
const scaledCombat = (n) => Math.max(1, Math.round(Number(n)) / 10);
for (const row of [...RECIPES, ...CLOVER_VARIANTS]) {
  const e = row[5] || {};
  const [lo, hi] = DAMAGE_BANDS[recipeBaseTier(row[4]) - 1];
  const isWeapon = (e.slot === "hand" || e.slot === "offhand") && (e.atk || e.mag);
  const isClover = row[0].startsWith("clover_") && e.slot === "hand";
  const isWitch = /^witch[456]_/.test(row[0]) && e.slot === "hand";
  // 四叶草是三阶专属、魔女是四至六阶专属。旧值曾是几十点属性，接上
  // 属性系数后几乎不增长；这里不只做同阶换皮，而是保留各自第二属性，
  // 统一给主属性台阶 + 独立高区间 + 对应元素 20% 伤害。
  if (isClover) {
    const magic = (e.mag || 0) > (e.atk || 0);
    // 主手只有一种主属性，避免把本来的近战/法杖统统洗成魔导器。
    if (magic) { e.atk = 0; e.mag = 40; }
    else { e.atk = 38; e.mag = 0; }
    const ww = WEAPON_BAND_WEIGHT.clover;
    e.damageMin = Math.round(135 * ww);
    e.damageMax = Math.round(210 * ww);
    // 2026-11-24 用户 m02876「都5-6阶了为什么还是普攻为主力输出？」——
    // 专属武器的区间是同阶普通的 3 倍以上，而技能基础只有 1.5~2 倍，
    // 结果穿上专属反而「技能不如直接砍」（实测 T3 技能/普攻 = ×0.91，T6 = ×0.54）。
    // 专属武器的区间优势只由普攻整份吃，技能只按全局 0.15 吃一小截。
    // 这里把补偿写在**武器自己身上**（skillScale），不动全局系数、不动技能值、不动怪物表。
    // 取值标准：让「技能 / 普攻」回到普通武器的 1.3 倍上下（实测见 skillScale 标定表）。
    e.skillScale = SPECIAL_SKILL_SCALE.clover;
  } else if (isWitch) {
    const tier = Number(row[0][5]);
    const magic = (e.mag || 0) > (e.atk || 0);
    const main = [0, 0, 0, 0, 76, 125, 205][tier];
    const secondary = [0, 0, 0, 0, 19, 31, 50][tier];
    const charm = row[1].startsWith("CHARM·") ? 1.25 : 1;
    if (magic) { e.atk = 0; e.mag = Math.round(main * charm); }
    else { e.atk = Math.round(main * charm); e.mag = 0; }
    const band = { 4: [290, 430], 5: [760, 1150], 6: [1950, 3000] }[tier];
    const ww = WEAPON_BAND_WEIGHT.witch;
    e.damageMin = Math.round(band[0] * charm * 1.5 * ww);
    e.damageMax = Math.round(band[1] * charm * 1.5 * ww);
    // 同四叶草：专属武器的技能倍率单独给，见上面那段注释。
    e.skillScale = SPECIAL_SKILL_SCALE.witch[tier] || 0.9;
  } else {
    for (const k of ["atk", "mag", "def", "mdef", "hp", "mp", "sp"]) {
      // 2026-12-26 恶搞饰品：反重力的石头 hp:-100 是「扣血」—— scaledCombat 原本
      // 只用 Math.max(1, …) 保正数，负数会被夹成 +1，扣血饰品变成加血。负数照绝对值
      // 缩放后把符号带回去；现有配方只有 spd 有负数、不在这张表里，所以不影响别的装备。
      if (e[k]) e[k] = e[k] < 0 ? -scaledCombat(-e[k]) : scaledCombat(e[k]);
    }
    if (isWeapon) {
      const physical = (e.atk || 0) >= (e.mag || 0);
      const strong = (e.atk || e.mag || 0) / (physical ? 12 : 10);
      // 属性是额外加成，不能再用高属性把基础区间抬成同阶专属的水平。
      const factor = Math.min(1.1, 0.82 + strong * 0.06);
      // 2026-11-24（docs/设计规范.md §2.6）：这里仍按 recipeBaseTier（只看 value）取带。
      // 已知副作用：value 档与材料地板阶不一致时会拿到低一档的带 —— 木杖 value 68 落在
      // T1 档、可它要「光」这种二阶料（recipeTier=2），区间只有 5~7，同阶宝石杖却是 15~25；
      // 骨匕同理（要「骨」，二阶）。修法有两条（抬 value / 改成 recipeTier 取带），
      // 两条都会动到既有数值，等用户拍板，别自己改。
      const ww = WEAPON_BAND_WEIGHT.normal; // 2026-12-06 用户 m00636：普通武器 ×0.85
      e.damageMin = Math.max(1, Math.round(lo * factor * ww));
      e.damageMax = Math.max(e.damageMin + 1, Math.round(hi * factor * ww));
    }
  }
  // 2026-12-06 用户 m00649 / m01215：魔法技吃不到武器区间，法系主手靠自己的魔攻补回来。
  // 统一在三条分支（普通/四叶草/魔女）算完之后收口，避免各写一份。
  // 只抬不压（取 max），所以重复执行也不会滚雪球。
  if (isWeapon && e.slot === "hand" && (e.mag || 0) > (e.atk || 0)) {
    const bandMid = ((e.damageMin || 0) + (e.damageMax || 0)) / 2;
    const staffMag = Math.round(bandMid * STAFF_MAG_RATIO);
    if (staffMag > (e.mag || 0)) e.mag = staffMag;
  }
  if (e.slot === "alchemy" && e.power) {
    e.damageMin = scaledCombat(lo * e.power * 0.9);
    e.damageMax = scaledCombat(hi * e.power * 0.9);
    if (e.element === "magic") e.magScale = 0.65;
    else e.atkScale = 0.65;
    delete e.power;
  }
  if (e.spell?.power) {
    e.spell.damageMin = scaledCombat(lo * e.spell.power * 1.05);
    e.spell.damageMax = scaledCombat(hi * e.spell.power * 1.05);
    e.spell.magScale = 0.85;
    delete e.spell.power;
  }
}
// 四张早期魔法卷轴也接到真实法术，不再只是「撕开没什么效果」的文案。
for (const id of ["scroll_magic", "scroll_magic_high", "scroll_arcane", "scroll_dragonhide"]) {
  const row = RECIPES.find((r) => r[0] === id);
  if (!row || row[5].spell) continue;
  const [lo, hi] = DAMAGE_BANDS[recipeBaseTier(row[4]) - 1];
  row[5].spell = { use: "burst", element: "magic", damageMin: scaledCombat(lo * 1.3), damageMax: scaledCombat(hi * 1.3), magScale: 0.85 };
}

// 修正历史配方里不存在的标签/ID；保留素材表与存档，只让槽位指向现有材料。
const MATERIAL_SLOT_ALIASES = { 月: "光", 暗: "魔", 丝: "布", 陨铁: "stariron5", 風: "风", 壳: "海", 砂石: "石", water: "水" };
for (const row of RECIPES) {
  for (const slot of row[3]) if (MATERIAL_SLOT_ALIASES[slot[0]]) slot[0] = MATERIAL_SLOT_ALIASES[slot[0]];
}

// ── 多部件制作（2026-11-23）────────────────────────────────────
// 部件是 DIY 成品，不占技能树、不进随机图纸；用现有金属锭和墨水串起制作链。
// 魔女七系共用七色宝石：属性语义固定映射，不依赖中文 id 恰好等于颜色 id。
const ATTR_GEM = { 烈焰: "agate", 大地: "amber", 自然: "jade", 海洋: "aqua", 雷电: "fluor", 暗影: "obsidian", 神圣: "diamond", 星辰: "fluor" };
// ⚠️ 金属锭不写进槽位（2026-11-24 修）：锭是「炼出来的成品」，住在 workshop.goods 里，
// 不在 MATERIALS 里 —— 写成槽位时 brew() 的 material() 查不到它，13 个部件全都炼不出来。
// 现在改成走共享部件那条老路：effect.ingotPart 声明要哪块锭（ingotPartCount 要几块），
// recipeComponents() 把它翻成一个 role:"ingot" 的部件槽，由 workshop.craft() 按 uid
// 从储物箱里取、炼成才扣。⚠️ 键名不能用 ingot —— 那是「这块配方本身是锭」的全局标记，
// 被 progress.mjs 的 isIngotRecipe / ALCHEMY_TREE 排除 / RECIPE_SOURCE 与锭柜共用。
const PART_ROWS = [
  ["part_handle", "武器把手", "gear", [["wood1", 2], ["布", 1]], 60, { type: "component", component: "handle", componentTier: 1, ingotPart: "ingot_bronze", ingotPartCount: 1 },
    "通用握柄。四叶草赋色武器和魔女武装都要它，一把武器配一件。"],
  ["part_frame_iron", "铁质机框", "gear", [["机", 1]], 145, { type: "component", component: "frame", componentTier: 2, ingotPart: "ingot_iron", ingotPartCount: 2 },
    "二阶机框。把铁锭吃掉的中间件，做机关/机械类玩意儿的基础骨架。"],
  ["part_frame_steel", "钢制机框", "gear", [["机", 1]], 240, { type: "component", component: "frame", componentTier: 3, ingotPart: "ingot_steel", ingotPartCount: 2 },
    "三阶机框。比铁框结实一档，钢锭主要就流向这里。"],
  ["part_alloy_orichalcum", "山铜合金片", "gear", [["机", 1]], 310, { type: "component", component: "alloy", componentTier: 4, ingotPart: "ingot_orichalcum", ingotPartCount: 2 },
    "四阶合金片。山铜锭压成的薄板，高阶机关的承力面。"],
  ["part_frame_adamant", "精金机框", "gear", [["机", 1]], 390, { type: "component", component: "frame", componentTier: 5, ingotPart: "ingot_adamant", ingotPartCount: 2 },
    "五阶机框。精金机框，雷矿石与霜核炼出来的精金锭专供它。"],
  ["part_blade3", "秘银刃部·A", "gear", [["core3", 1]], 190, { type: "component", component: "blade", componentTier: 3, ingotPart: "ingot_mithril", ingotPartCount: 2 },
    "三阶刃部。四叶草近战武器赋色时要的刀身，配把手和宝石才成一把。"],
  ["part_focus3", "法器核心·A", "gear", [["magic3", 2], ["星", 1]], 180, { type: "component", component: "focus", componentTier: 3, ingotPart: "ingot_mithril", ingotPartCount: 1 },
    "三阶法器核心。四叶草法杖/弓赋色时用它代替刀身。"],
  ["part_blade4", "魔钢刃部·M", "gear", [["core3", 1]], 300, { type: "component", component: "blade", componentTier: 4, ingotPart: "ingot_mithril", ingotPartCount: 2 },
    "四阶刃部。魔女武装四阶近战武器的刀身。"],
  ["part_blade5", "星铁刃部·S", "gear", [["stariron5", 1]], 480, { type: "component", component: "blade", componentTier: 5, ingotPart: "ingot_stariron", ingotPartCount: 2 },
    "五阶刃部。魔女武装五阶近战武器的刀身，星铁锭专供。"],
  ["part_blade6", "永恒刃部·EX", "gear", [["starfall6", 1]], 680, { type: "component", component: "blade", componentTier: 6, ingotPart: "ingot_abyss", ingotPartCount: 2 },
    "六阶刃部。魔女武装六阶近战武器的刀身，深渊锭加星陨矿才炼得出来。"],
  ["part_focus4", "法器核心·M", "gear", [["晶", 2]], 320, { type: "component", component: "focus", componentTier: 4, ingotPart: "ingot_mithril", ingotPartCount: 2 },
    "四阶法器核心。魔女武装四阶法杖/魔导器的核心。"],
  ["part_focus5", "法器核心·S", "gear", [["aether5", 1]], 500, { type: "component", component: "focus", componentTier: 5, ingotPart: "ingot_stariron", ingotPartCount: 2 },
    "五阶法器核心。魔女武装五阶法系武器的核心。"],
  ["part_focus6", "法器核心·EX", "gear", [["eternal6", 1]], 720, { type: "component", component: "focus", componentTier: 6, ingotPart: "ingot_abyss", ingotPartCount: 2 },
    "六阶法器核心。魔女武装六阶法系武器的核心。"],
];
for (const [tag, color] of CLOVER_TINT) {
  PART_ROWS.push([`part_gem_${color}`, `${color === "jade" ? "翡翠" : color === "aqua" ? "苍蓝" : color === "agate" ? "绯红" : color === "amber" ? "琥珀" : color === "diamond" ? "钻石" : color === "obsidian" ? "黑耀" : "紫晶"}元素宝石`, "gear", [["晶", 2], [tag, 1]], 220, { type: "component", component: "gem", color },
    `赋色用的${tag}属性宝石。四叶草/魔女武器的属性就是它定的，决定了成品是哪个赋色版。`]);
}
RECIPES.push(...PART_ROWS);
// REC 在 PART_ROWS 之前建立：新部件若只 push RECIPES，recipe() 和 brew() 都查不到。
for (const row of PART_ROWS) REC.set(row[0], row);

// ── 自己的飞空艇（M 版八件套，2026-11-29 用户 m03102「按这个来」）────────────
// 他先否掉了上一版：那套标着「S 阶」，材料里却塞了坠星核 / 世界树的树皮 / 神魂玉
// 三样六阶料（Lv.84+ 的六阶点才采得到），按 recipeTier 算实际是 EX，货不对板。
// 他给的口径是「从 M 级开始做」⇒ 八件全部吃三阶材料，基准价落在 260~430 那一档
// （RECIPE_TIER_BASE 的第四段），所以做出来正好是四阶 / M。
// 用途：八件每样都炼成过 ⇒ 算有了自己的飞空艇，跨城航程从 90 分钟减半（world.mjs）。
// 图纸只走任务链「自己的飞空艇」八段发，跟四叶草/魔女同一条规矩：任何商店都不卖。
// 2026-12-28 v2 难度重做（用户 m08156 E「加大投料量，比如飞空艇船体部件 木属性*50 *100 这种加大门槛」）：
// 八件飞艇部件的投料量整体拉高（合计从 43 份→ 约 400+ 份，单槽不超过 99 的上限），
// 且主料槽仍写死素材 id（不吃标签槽的阶位闸，见 mainTagSlot）。
const SHIP_PART_ROWS = [
  ["ship_core4", "魔钢·动力炉", "gear", [["ore3", 15], ["fire3", 10]], 300, { type: "component", component: "shipCore", componentTier: 4 },
    "炉心烧的是火晶，外壳是山铜。它一响，整条船都在抖。"],
  ["ship_balloon4", "魔钢·气囊", "gear", [["hide3", 20], ["silk3", 15]], 290, { type: "component", component: "shipBalloon", componentTier: 4 },
    "缝里灌满了轻气，硬皮在外、天蚕丝在内，戳一下会闷闷地响。"],
  ["ship_keel4", "魔钢·龙骨", "gear", [["wood3", 50], ["ore3", 15]], 330, { type: "component", component: "shipKeel", componentTier: 4 },
    "铁木做骨、山铜包边。船身所有的重量最后都压在它身上。"],
  ["ship_sail4", "魔钢·云帆", "gear", [["silk3", 30], ["feather3", 10]], 270, { type: "component", component: "shipSail", componentTier: 4 },
    "天蚕丝的帆面上缀了几片彩羽，风一过会自己找方向。"],
  ["ship_prop4", "魔钢·推进器", "gear", [["ore3", 20], ["core3", 12]], 340, { type: "component", component: "shipProp", componentTier: 4 },
    "桨叶后面接着魔石的回路，转起来几乎没有声音。"],
  ["ship_helm4", "魔钢·舵机", "gear", [["core3", 15], ["moonstone3", 10]], 310, { type: "component", component: "shipHelm", componentTier: 4 },
    "月长石嵌在刻度盘上，夜里发一点冷光，指哪儿船就往哪儿偏。"],
  ["ship_anchor4", "魔钢·锚索", "gear", [["bone3", 15], ["tusk3", 10]], 280, { type: "component", component: "shipAnchor", componentTier: 4 },
    "巨兽骨磨成的锚爪，缠着巨牙绞出来的粗索。落下去的时候声音很沉。"],
  ["ship_lamp4", "魔钢·导航灯", "gear", [["moonstone3", 10], ["pearl3", 10]], 295, { type: "component", component: "shipLamp", componentTier: 4 },
    "月光珍珠磨薄了做灯罩，隔着云也能看见一小团暖白。"],
];
RECIPES.push(...SHIP_PART_ROWS);
for (const row of SHIP_PART_ROWS) REC.set(row[0], row);
/** 自己的飞空艇八件套（顺序 = 任务链八段的顺序）。 */
export const SHIP_PARTS = SHIP_PART_ROWS.map((r) => r[0]);
export function recipeComponents(id) {
  const parts = baseComponents(id);
  // 金属锭不进槽位（锭是成品，不在 MATERIALS 里）：effect.ingotPart 在这里翻成
  // 一个 role:"ingot" 的共享部件槽，由 workshop.craft() 按 uid 从 goods 里取。
  const effect = recipe(id)?.[5] || {};
  if (effect.ingotPart) parts.push({ recipeId: effect.ingotPart, count: effect.ingotPartCount || 1, role: "ingot" });
  // 2026-11-25 用户 m14448：「武器装备金属类的应该需要锭，所以需要先合成
  //   再指定这个装备需要对应的金属锭」
  // ⇒ 名字明确是金属的普通装备，制作前必须先炼出对应阶的锭。
  // ⚠️ 只收「名字里带金属语素」的（铁/钢/银/铜/秘银/陨铁/精金/泰坦/以太…），
  //    「龙鳞甲」「天蚕手套」「骨匕」这类虽然槽位里有矿、但主体是骨/布/皮的 **不收** ——
  //    它们吃的是龙骨和丝，不是锭。判定表见 INGOT_OF_GEAR。
  const ingotNeed = INGOT_OF_GEAR[id];
  if (ingotNeed) parts.push({ recipeId: ingotNeed[0], count: ingotNeed[1], role: "ingot" });
  return parts;
}
// 金属类普通装备 → 需要哪块锭（[锭 id, 块数]）。
// 阶位对齐：T1 青铜 / T2 铁 / T3 钢 / T4 秘银 / T5 陨铁·精金 / T6 深渊。
const INGOT_OF_GEAR = {
  // ── 一阶 ──
  gear_woodhelm: ["ingot_bronze", 1],   // 包铁木盔
  gear_woodaxe: ["ingot_bronze", 1],    // 木柄手斧（铁头）
  // ── 二阶 ──
  gear_sword: ["ingot_iron", 1],        // 铜短剑
  gear_gloves2: ["ingot_iron", 1],      // 银丝手套
  gear_ironsword: ["ingot_iron", 1],    // 铁木长剑
  gear_ironhelm: ["ingot_iron", 1],     // 金属头盔
  gear_ironbelt: ["ingot_iron", 1],     // 金属扣带
  gear_iron_axe: ["ingot_iron", 1],     // 铁刃战斧
  // ── 三阶 ──
  gear_silverblade: ["ingot_steel", 1],     // 白银长剑
  gear_silver_helm: ["ingot_steel", 1],     // 白银头盔
  gear_silverbelt: ["ingot_steel", 1],      // 白银腰带
  gear_silver_gauntlets: ["ingot_steel", 1],// 白银护手
  gear_silver_greaves: ["ingot_steel", 1],  // 白银战靴
  gear_silver_axe: ["ingot_steel", 1],      // 白银战斧
  gear_silk_belt: ["ingot_steel", 1],       // 银丝腰带
  // ── 四阶 ──
  gear_dragonfang: ["ingot_mithril", 1],    // 龙牙剑（刃口是秘银）
  // ── 五阶 ──
  gear_ether_blade: ["ingot_adamant", 1],   // 以太长剑
  gear_star_bulwark: ["ingot_stariron", 1], // 陨铁巨盾
  gear_stariron_gloves: ["ingot_stariron", 1],
  gear_meteor_boots: ["ingot_stariron", 1],
  gear_meteor_axe: ["ingot_stariron", 1],
  gear_meteor_helm: ["ingot_stariron", 1],
  gear_meteor_belt: ["ingot_stariron", 1],
  gear_meteor_armor: ["ingot_stariron", 1],
  // ── 六阶 ──
  gear_titan_gauntlet: ["ingot_abyss", 1],  // 泰坦护手
  gear_titan_helm: ["ingot_abyss", 1],      // 泰坦头盔
};
function baseComponents(id) {
  // 素坯仍是自由配方；只有实际产出赋色版时才追加共享部件。
  if (CLOVER_BASE.test(id)) return [];
  if (CLOVER_COLOR.test(id)) {
    const color = id.split("_").at(-1);
    return [
      { recipeId: id.replace(/_[a-z]+$/, ""), count: 1, role: "body" },
      { recipeId: "part_handle", count: 1, role: "handle" },
      { recipeId: `part_gem_${color}`, color: true, count: 1, role: "gem" },
    ];
  }
  const match = /^witch([456])_/.exec(id);
  if (!match || recipe(id)?.[5]?.slot !== "hand") return [];
  const tier = Number(match[1]);
  const effect = recipe(id)?.[5] || {};
  const magic = ["staff", "orb", "mace", "wand"].some((part) => id.includes(`_${part}_`)) || (effect.mag || 0) > (effect.atk || 0);
  return [
    { recipeId: `part_${magic ? "focus" : "blade"}${tier}`, count: 1, role: "body" },
    { recipeId: "part_handle", count: 1, role: "handle" },
    { recipeId: `part_gem_${ATTR_GEM[recipe(id)[5].attr] || "fluor"}`, color: true, count: 1, role: "gem" },
  ];
}

// 墨水是卷轴的成品前件，不再只是没有下游用途的饮料。
export const SCROLL_INK = {
  // 配方 id → 成品墨水 id；名称不同但共用真实炼金产物。
  // 测试和界面都从这张表取，避免另写一套不存在的墨水 id。
  scroll_gather: "potion_ink_magic", scroll_lucky: "potion_ink_magic", scroll_home: "potion_ink_magic",
  scroll_magic: "potion_ink_magic", scroll_magic_high: "potion_ink_crystal", scroll_arcane: "potion_ink_crystal",
  scroll_fire: "potion_ink_crystal", scroll_frost: "potion_ink_crystal", scroll_thunder: "potion_ink_crystal",
  scroll_world: "potion_ink_dragon", scroll_dragonhide: "potion_ink_dragon", scroll_return_all: "potion_ink_dragon",
  scroll_escape: "potion_ink_crystal", scroll_massheal: "potion_ink_crystal",
  // 2026-12-30 恶搞卷轴（randomShop 池）
  scroll_prank_escape: "potion_ink_magic", scroll_prank_fog: "potion_ink_magic", scroll_prank_moth: "potion_ink_magic",
  scroll_prank_dust: "potion_ink_magic", scroll_prank_hiccup: "potion_ink_magic", scroll_prank_mirror: "potion_ink_magic",
  ...(GENCONTENT.scrollInks || {}),
  ...(RECIPE_T3PS_INK || {}),
};

// ── 品质 ───────────────────────────────────────────────
// score = 40 + (平均阶级 - 1) × 30 + 器材/运气修正。数值挂在产品上，直接决定卖价与效果强度。
export const QUALITY_TIERS = [
  { min: 95, key: "perfect", label: "完美" },
  { min: 80, key: "fine", label: "精品" },
  { min: 60, key: "good", label: "优良" },
  { min: 30, key: "plain", label: "普通" },
  { min: -1, key: "fail", label: "不明产物" },
];
export function qualityOf(score) {
  return QUALITY_TIERS.find((q) => score >= q.min);
}

// 品质分档倍率（2026-11-09 用户 m12050 + 鱼鱼 m 提出）：
// 「按品质分档给，普通没有、优良多一档、再往上翻倍，别按数字线性涨，不然越往后越离谱」。
// 原来属性走 0.75 ~ 1.05 的线性系数，同档里 95 分和 100 分看不出差别、跨档也没有台阶感，
// 好东西白炼。改成按档给固定倍率：同档完全一样，跨档才跳。
// ⚠️ 只作用于「属性/效果」，卖价见下面的 QUALITY_SALE_MULTIPLIER —— 两套倍率分开走：
// 属性差 1.9 倍、卖价差 5.5 倍，这样"炼得完美"才值得追，而不是越完美越不划算。
export const QUALITY_MULTIPLIER = {
  fail: 0.6, // 不明产物：残缺品，属性比裸还差
  plain: 0.9, // 普通：略低于标称
  good: 1.15, // 优良：开始有赚头
  fine: 1.4, // 精品
  perfect: 1.7, // 完美
};
export function qualityMultiplier(score) {
  return QUALITY_MULTIPLIER[qualityOf(score).key] ?? 1;
}

// 卖价按品质分档（2026-11-13 用户 m00440「第一组你一起改」）。
// 原来 priceOf 走 `0.7 + score/100` 的线性：普通 1.30 ~ 完美 1.70，只差 1.3 倍，
// 而属性差了 1.9 倍 —— 结果就是「品质越高越不划算」，没人愿意为完美品多花钱。
// 改成五档台阶：普通刚好回本，完美 2.2 倍。炸锅（fail）压到 0.4，亏是应该的。
export const QUALITY_SALE_MULTIPLIER = {
  fail: 0.4,
  plain: 1.0,
  good: 1.35,
  fine: 1.75,
  perfect: 2.2,
};
export function saleMultiplier(score) {
  return QUALITY_SALE_MULTIPLIER[qualityOf(score).key] ?? 1;
}

// 把一件成品的 effect 按它自己的品质缩放成「实际生效值」。
// effectsOf（算属性）和 describeEffect（面板文案）都走这里，
// 否则「面板写 +4、实际打出来 +6」这种对不上迟早出一次。
// 注意：duration（出行时长倍率）和 energy（精力消耗倍率）不缩放 ——
// 它们本身就是 1 附近的倍率，再乘一次会变成 1.4 倍行程，太离谱。
export function scaleEffectForQuality(effect, score) {
  const e = effect || {};
  const q = qualityMultiplier(score);
  const out = { ...e };
  if (e.rare) out.rare = e.rare * q;
  if (e.extra) out.extra = e.extra * q;
  if (e.bonus) out.bonus = Math.max(1, Math.round(e.bonus * q));
  for (const k of ["atk", "mag", "def", "mdef", "spd", "hp", "damageMin", "damageMax", "minDamage", "maxDamage"]) {
    if (e[k]) out[k] = Math.round(e[k] * q);
  }
  return out;
}
// 每次开火有 8% 概率手滑炸锅（跟配料无关）。熟练度越高越不容易炸 —— 做够 20 锅就稳了。
export const BREW_SLIP_CHANCE = 0.08;
// 卖价：基础价值 × 品质档位倍率（见 QUALITY_SALE_MULTIPLIER）。
// 普通档 = 刚好把料钱赚回来（base 已经补到 ≥ 料值），完美档 2.2 倍，炸锅 0.4 赔本。
export function priceOf(base, score) {
  return Math.max(1, Math.round(base * saleMultiplier(score)));
}

// ── 掉落 ───────────────────────────────────────────────
// 2026-11-11 用户 m13558 推翻了 18A 的「按环境标签大杂烩」：
//   「二阶图掉落二阶特定的素材，每个图都有特别的；然后低阶的随机掉落 相似属性的。
//     1阶图指定1阶掉落 / 2阶图指定2阶掉落 + 随机相似属性1阶 / 3阶图指定3阶掉落 + 随机相似属性1、2阶」
// ⇒ 每个地点多一个 own:[[素材id,权重]…]，就是这张图「这一阶」特产什么（手挑的，别的图没有）。
//    低阶池不手写，按「和 own 共享什么标签」现算 —— 雪地出石头、洞穴出兽骨，
//    加新素材只要打标签，低阶池自动跟着变。
//
// place = { tier:1|2|3, own:[[id,权重]…], env:[标签…], special?:[素材id…] }
export const LOOT_PROFILE = {
  1: { own: 100, low: {} }, // 一阶图：只产本图那一阶，不给别的阶
  2: { own: 78, low: { 1: 22 } }, // 二阶图：本阶特产 + 相似的一阶
  3: { own: 70, low: { 2: 18, 1: 12 } }, // 三阶图：本阶特产 + 相似的二阶、一阶
  // 四阶图（龙眠雪山）：本阶特产为主，下三阶都掉一点，但占比压得很低 ——
  // 让「专程去一趟」值得，又不至于一进雪山顶掉半份普通料。
  4: { own: 66, low: { 3: 16, 2: 12, 1: 6 } },
  // 2026-11-16 用户 m01157 预铺 5/6 阶：越往上「本图特产」越纯，低阶占比继续压，
  // 但保留一点 —— 高级图也得能顺手带回练手料，不然一趟只剩两三种东西。
  5: { own: 64, low: { 4: 16, 3: 10, 2: 6, 1: 4 } },
  6: { own: 62, low: { 5: 16, 4: 10, 3: 6, 2: 4, 1: 2 } },
};

// 件数按采集阶位加（拍板 11B：+0 / +2 / +4，四阶 +7；五、六阶各 +10 / +14）。
export const TIER_LOOT_EXTRA = { 1: 0, 2: 2, 3: 4, 4: 7, 5: 10, 6: 14 };

// 阶位遍历用的范围（2026-11-12 用户 m20052 把上限从 3 提到 4）。
// 所有「按阶循环」的地方都走这个，别再写死 [1,2,3]。
export const TIER_RANGE = Array.from({ length: MAX_TIER }, (_, i) => i + 1);

// 标签稀有度：越少见的标签越能说明「这是什么地方」。
// 「甜」有二十来种素材带，拿它当相似依据等于没依据；「星」「灵」只有两三种，一说就准。
const TAG_COUNT = Object.fromEntries(TIER_RANGE.map((t) => [t, new Map()]));
const TIER_COUNT = Object.fromEntries(TIER_RANGE.map((t) => [t, 0]));
for (const m of MATERIALS) {
  const tier = m[2];
  if (!TAG_COUNT[tier]) continue;
  TIER_COUNT[tier]++;
  for (const t of m[4] || []) TAG_COUNT[tier].set(t, (TAG_COUNT[tier].get(t) || 0) + 1);
}
function tagWeight(tier, tag) {
  const total = TIER_COUNT[tier] || 1;
  const n = TAG_COUNT[tier]?.get(tag) || 1;
  return Math.log(1 + total / n);
}

const POOL_CACHE = new WeakMap();

// 2026-12-23 用户 m03437：A 方案「补高阶料」—— 新料按采集点 id 追加进 own，
// 不去改 places.mjs 的既有表（那边的 own 是手写数据，改错会波及整张掉落表）。
export const EXTRA_OWN = {
  dragonsleep: [["egg2", 6]],
  moonforest: [["egg2", 5]],
  jadeforest: [["grain2", 6]],
  scree: [["acid2", 7]],
  sunkentower: [["gear3", 5], ["sulphur3", 5], ["acid3", 5], ["feather4", 5]],
  reedmaze: [["water4", 6], ["acid4", 4]],
  embercave: [["gear4", 5], ["ash4", 5]],
  moonshrine: [["silk4", 5], ["flower5", 6], ["wood4", 5], ["star4", 5]],
  eldergrove: [["silk5", 5]],
  mirrorabyss: [["silk6", 4], ["acid6", 4]],
  frostaltar: [["hide4", 6], ["bone4", 5]],
  hollowdeep: [["hide5", 6]],
  dragonspire: [["hide6", 4]],
  starlitmire: [["acid5", 5]],
};

function emptyPool() {
  const out = { spec: [], tags: [] };
  for (const t of TIER_RANGE) out[t] = [];
  return out;
}

function ownListOf(place) {
  const tier = Math.max(1, Math.min(MAX_TIER, place?.tier || 1));
  const extra = (EXTRA_OWN[place?.id] || []).filter(([id]) => material(id));
  const withExtra = (arr) => (extra.length ? arr.concat(extra) : arr);
  const own = Array.isArray(place?.own) ? place.own.filter(([id]) => material(id)) : [];
  if (own.length) return withExtra(own);
  // 老数据兜底：没有 own 就从 loot 里取同阶那批（等价于以前手写的表）。
  const legacy = (Array.isArray(place?.loot) ? place.loot : []).filter(([id]) => (material(id)?.[2] || 1) === tier);
  if (legacy.length) return withExtra(legacy);
  return withExtra((Array.isArray(place?.loot) ? place.loot : []).filter(([id]) => material(id)));
}

// ── 自定义属性采集池（2026-12-31，方案 ①：只对在编辑器里勾过并保存的点生效）──
// 全 OR（元素 OR 类型 OR 扩展）、有就放、没有就放空（绝不回退到默认一阶草料凑数）；
// 动物产出（骨/皮/肉/羽/角/蛋/爪/毛/鳞/丝）不放采集池里采，只从本点怪的掉落来（user m01131 铁律）。

function customNonAnimalPool(place) {
  const spotTier = Math.max(1, Math.min(MAX_TIER, place?.tier || 1));
  const out = emptyPool();
  const sel = place || {};
  const cands = MATERIALS.filter((m) =>
    !LIMITED_MATERIALS.includes(m[0]) &&
    m[2] <= spotTier &&
    !isAnimalMaterial(m[0], m) &&
    materialHitsSelection(m[0], m, sel),
  );
  const own = cands.filter((m) => m[2] === spotTier);
  if (own.length) {
    out[spotTier] = own.map((m) => ({ id: m[0], w: 10 }));
  }
  for (const low of TIER_RANGE) {
    if (low >= spotTier) continue;
    const list = cands.filter((m) => m[2] === low);
    if (list.length) out[low] = list.map((m) => ({ id: m[0], w: 10 }));
  }
  // 如果本阶 0 料、低阶有料，把低阶桶全部塞进本阶桶（有就放，保证至少能采到匹配料）
  if (!out[spotTier].length) {
    for (const low of TIER_RANGE) if (low < spotTier) out[spotTier].push(...out[low]);
  }
  return out;
}

/** 给编辑器/任务/预览用：该点自定义属性下筛出的本阶+低阶采集料（非动物料）。 */
export function customPoolMaterials(place) {
  const p = customNonAnimalPool(place);
  const out = [];
  for (const t of TIER_RANGE) for (const x of p[t] || []) if (!out.some((m) => m.id === x.id)) out.push({ id: x.id, tier: t });
  return out;
}

/** 这一带能产什么：{ 1:[{id,w}], 2:[…], 3:[…], spec:[id…], tags:[{tier,tags}] } */
export function placePool(place) {
  if (!place || typeof place !== "object") return emptyPool();
  if (hasCustomPool(place)) return customNonAnimalPool(place);
  const hit = POOL_CACHE.get(place);
  if (hit) return hit;
  const tier = Math.max(1, Math.min(MAX_TIER, place.tier || 1));
  const own = ownListOf(place);
  const out = emptyPool();
  out[tier] = own.map(([id, w]) => ({ id, w: Math.max(1, Number(w) || 1) }));

  // 本阶 own 的标签画像：tag → 出现几次。
  const profile = new Map();
  for (const { id } of out[tier]) for (const t of material(id)?.[4] || []) profile.set(t, (profile.get(t) || 0) + 1);

  for (const low of TIER_RANGE) {
    if (low >= tier) continue;
    const scored = [];
    for (const m of MATERIALS) {
      if (m[2] !== low) continue;
      let score = 0;
      const shared = [];
      for (const t of m[4] || []) {
        const n = profile.get(t);
        if (!n) continue;
        score += Math.log(1 + n) * tagWeight(low, t);
        shared.push(t);
      }
      if (score <= 0) continue;
      scored.push({ id: m[0], score, shared });
    }
    scored.sort((a, b) => b.score - a.score);
    const keep = scored.slice(0, Math.max(3, Math.min(14, scored.length)));
    const max = keep[0]?.score || 1;
    out[low] = keep.map((x) => ({ id: x.id, w: Math.max(1, Math.round((x.score / max) * 8)) }));
    out.tags.push({ tier: low, tags: [...new Set(keep.flatMap((x) => x.shared))].slice(0, 6) });
  }
  const ownTags = [...new Set(out[tier].flatMap((x) => material(x.id)?.[4] || []))].slice(0, 6);
  out.tags.push({ tier, tags: ownTags });
  out.spec = (Array.isArray(place.special) ? place.special : []).filter((id) => material(id));
  POOL_CACHE.set(place, out);
  return out;
}

/** 老接口：摊平成 [[id, 权重]…]，给「多带一件」「按标签找地点」这些地方用。 */
export function lootTableOf(place) {
  const pool = placePool(place);
  const tier = Math.max(1, Math.min(MAX_TIER, place?.tier || 1));
  const prof = LOOT_PROFILE[tier] || LOOT_PROFILE[1];
  const out = [];
  for (const t of TIER_RANGE) {
    const list = pool[t];
    if (!list.length) continue;
    const share = t === tier ? prof.own : prof.low?.[t] || 0;
    if (share <= 0) continue;
    const sum = list.reduce((acc, x) => acc + x.w, 0) || 1;
    for (const x of list) out.push([x.id, (share * x.w) / sum]);
  }
  for (const id of pool.spec) out.push([id, 1.2]);
  return out;
}

/**
 * 面板用：本图这一阶产什么、外加哪几阶的相似料（拍板 20C 的「随机（N 种）」）。
 * 返回 [{tier, own, label, chance, count, tags, ids}]，按阶倒序。
 */
export function lootRows(place, playerTier = 1) {
  const pool = placePool(place);
  const tier = Math.max(1, Math.min(MAX_TIER, place?.tier || 1));
  const prof = LOOT_PROFILE[tier] || LOOT_PROFILE[1];
  const rows = [];
  const totalChance = prof.own + Object.values(prof.low || {}).reduce((a, b) => a + b, 0) || 1;
  const push = (t, share) => {
    const list = pool[t];
    if (!list.length || share <= 0) return;
    const tagBox = pool.tags.find((x) => x.tier === t);
    rows.push({
      tier: t,
      own: t === tier,
      label: t === tier ? "指定" : "相似",
      chance: Math.round((share / totalChance) * 100),
      count: list.length,
      tags: tagBox ? tagBox.tags : [],
      ids: list.map((x) => x.id),
    });
  };
  push(tier, prof.own);
  for (const t of TIER_RANGE.filter((x) => x < tier).sort((a, b) => b - a)) {
    if (t >= tier) continue;
    push(t, prof.low?.[t] || 0);
  }
  if (!rows.length && pool.spec.length) {
    rows.push({ tier: 1, own: false, label: "限定", chance: 100, count: pool.spec.length, tags: [], ids: pool.spec });
  }
  return rows.sort((a, b) => b.tier - a.tier);
}

/**
 * 摇一地点的一趟掉落。
 * tier = 采集者的阶位（决定件数），rare = 采集装备的稀有加成（让低阶里更偏难得的那几样）。
 */
export function rollLoot(place, { rare = 0, extra = 0, tier = 1, matBoost = {} } = {}) {
  const pool = placePool(place);
  const pTier = Math.max(1, Math.min(MAX_TIER, Math.round(tier) || 1));
  const spot = Math.max(1, Math.min(MAX_TIER, place?.tier || 1));
  const prof = LOOT_PROFILE[spot] || LOOT_PROFILE[1];
  const buckets = [];
  if (pool[spot].length && prof.own > 0) buckets.push({ w: prof.own, list: pool[spot] });
  for (const t of TIER_RANGE.filter((x) => x < spot).sort((a, b) => b - a)) {
    const share = prof.low?.[t] || 0;
    if (share > 0 && pool[t].length) buckets.push({ w: share * (1 + rare * 0.5), list: pool[t] });
  }
  const total = buckets.reduce((a, b) => a + b.w, 0);
  const count = 3 + (Math.random() < 0.5 ? 1 : 0) + extra + (TIER_LOOT_EXTRA[pTier] || 0);
  const picked = new Set();
  const out = [];
  // 2026-12-26 恶搞饰品：matBoost = { 素材 id: 概率加成 }（鲈鱼垂钓者 → 鲈鱼 +40%）。
  // 只在该素材已被本地点掉落池收录时才有意义（没收录的 boost 不会凭空造出它）。
  const boostOf = (id) => (Number(matBoost?.[id]) || 0) + (Number(matBoost?.all) || 0);
  const wOf = (x) => x.w * (1 + Math.max(0, boostOf(x.id)));
  const pickFrom = (list) => {
    const rest = list.filter((x) => !picked.has(x.id));
    const from = rest.length ? rest : list;
    let roll = Math.random() * from.reduce((a, x) => a + wOf(x), 0);
    for (const x of from) {
      roll -= wOf(x);
      if (roll <= 0) {
        picked.add(x.id);
        return x.id;
      }
    }
    const last = from[from.length - 1];
    picked.add(last.id);
    return last.id;
  };
  for (let i = 0; i < count; i++) {
    if (total <= 0) break;
    let roll = Math.random() * total;
    let hit = buckets[0];
    for (const bucket of buckets) {
      roll -= bucket.w;
      if (roll <= 0) {
        hit = bucket;
        break;
      }
    }
    if (!hit?.list?.length) continue;
    out.push(pickFrom(hit.list));
  }
  // 限定地点的特殊素材（用户 m03131）。（自定义属性池不塞 special 默认料，守「没有就放空」）
  if (!hasCustomPool(place) && pool.spec.length && Math.random() < 0.18) out.push(pickFrom(pool.spec.map((id) => ({ id, w: 1 }))));
  if (!out.length && !hasCustomPool(place)) {
    const fallback = pool[spot].length ? pool[spot] : MATERIALS.filter((m) => m[2] === 1).map((m) => ({ id: m[0], w: 1 }));
    if (fallback.length) out.push(fallback[Math.floor(Math.random() * fallback.length)].id);
  }
  return out;
}


// ── 活计加成 ───────────────────────────────────────────
// 用户 2026-11-08：「如果有钓鱼或者采集，或者战斗事件（随机执行），可以获取对应的额外素材 1-2」。
// 按地点的主要活计（fishing/herb/mining）挑同类素材，45% 概率多带 1~2 件。
const JOB_TAGS = {
  fishing: ["鱼", "水", "海"],
  herb: ["草", "花", "菌", "果", "谷"],
  mining: ["矿", "石", "火", "机"],
};
export function rollJobBonus(place, { luck = 0, matBoost = {} } = {}) {
  const tags = JOB_TAGS[place.action] || [];
  const table = lootTableOf(place);
  const same = table.filter(([id]) => (material(id)?.[4] || []).some((t) => tags.includes(t)));
  // 自定义属性池不拿「不符合勾选属性的 table 料」兜底（有就放没有就放空）
  const pool = same.length ? same : hasCustomPool(place) ? [] : table;
  if (!pool.length) return [];
  if (Math.random() > 0.45 + luck) return [];
  const n = Math.random() < 0.55 ? 1 : 2;
  const out = [];
  // 额外素材也不该重样：挑过的先从池子里摘掉，池子不够才允许重复。
  const rest = [...pool];
  const boostOf = (id) => Math.max(0, Number(matBoost?.[id]) || 0) + Math.max(0, Number(matBoost?.all) || 0);
  for (let i = 0; i < n && rest.length; i++) {
    const wOf = ([id, w]) => w * (1 + boostOf(id));
    let roll = Math.random() * rest.reduce((a, row) => a + wOf(row), 0);
    let idx = rest.length - 1;
    for (let j = 0; j < rest.length; j++) {
      roll -= wOf(rest[j]);
      if (roll <= 0) {
        idx = j;
        break;
      }
    }
    out.push(rest[idx][0]);
    rest.splice(idx, 1);
  }
  return out;
}

// ── 炼金 ───────────────────────────────────────────────
// picked 是玩家实际投进去的素材 id 列表，必须与槽位一一对上。
// 返回 null 表示投料不匹配（前端应已拦住，这里再校验一次防止手改请求）。
// 2026-12-23 用户 m03367：「二阶装备用一阶材料就能炼成，会偷工减料」
//   ⇒ A 方案：主料（数量最多的那个**标签**槽）里至少要有一件「阶位 ≥ 配方阶」的料。
//   固定 id 槽（锭/素坯/部件这类）不参与判定；一阶配方不卡。
export function mainTagSlot(recipeId) {
  const r = recipe(recipeId);
  if (!r) return null;
  let main = null;
  for (const [want, n] of r[3] || []) {
    if (MAT.get(want)) continue; // 写死 id 的槽位，不吃标签
    if (!main || n > main.n) main = { want, n };
  }
  return main;
}

/** 返回一句「材料阶不够」的说明；没问题返回 null。materials 给了就顺带提示柜里够阶的料。 */
export function pickTierProblem(recipeId, picked, materials) {
  const r = recipe(recipeId);
  if (!r) return null;
  const main = mainTagSlot(recipeId);
  if (!main) return null;
  const needTier = recipeTier(recipeId);
  if (!(needTier > 1)) return null;
  const famTier = (id) => {
    const m = material(id);
    if (!m) return 0;
    return id === main.want || (m[4] || []).includes(main.want) ? m[2] || 1 : 0;
  };
  const best = (picked || []).reduce((a, id) => Math.max(a, famTier(id)), 0);
  if (best >= needTier) return null;
  const canUse = Object.entries(materials || {})
    .filter(([id, n]) => Number(n) > 0 && famTier(id) >= needTier)
    .map(([id, n]) => `${material(id)?.[1] || id}×${n}`);
  const hint = canUse.length
    ? `；柜里够阶的有：${canUse.join("、")}`
    : `；柜里没有 ${needTier} 阶的「${main.want}」，得先去采或者买`;
  return `材料阶不够：这是 ${needTier} 阶配方，主料「${main.want}×${main.n}」里至少要投一件 ${needTier} 阶的料${hint}`;
}

export function brew(recipeId, picked, { bonus = 0, slipMul = 1, componentGoods = [], forceSlip = null, slipAdd = 0 } = {}) {
  const r = recipe(recipeId);
  if (!r) return null;
  const slots = r[3];
  const need = slots.reduce((a, [, n]) => a + n, 0);
  if (!Array.isArray(picked) || picked.length !== need) return null;
  const pool = [...picked];
  // 「舍得用好料」的奖励：某个槽位本该用族里最低阶的料，你用了更高阶的，
  // 就每件 +3（最多 +9）。2026-11-09 之前这里是「素材 id 恰好等于槽位名」才 +6，
  // 但槽位写的是中文族名（木/草/水）、素材 id 是 wood1/herb1，永远对不上，
  // 277 个槽位里只有 12 个 id 型槽位能触发 —— 等于这一项常年是 0。
  let upgraded = 0;
  for (const [want, n] of slots) {
    const floor = minTierOfWant(want);
    for (let i = 0; i < n; i++) {
      const idx = pool.findIndex((id) => {
        const m = material(id);
        return m && (id === want || (m[4] || []).includes(want));
      });
      if (idx < 0) return null;
      const got = material(pool[idx])?.[2] || 1;
      if (got > floor) upgraded++;
      pool.splice(idx, 1);
    }
  }
  if (pool.length) return null;
  // 2026-12-23：阶位门槛（A 方案）。brew 是最后一道闸，autopilot/测试直接调也拦得住。
  if (pickTierProblem(recipeId, picked)) return null;
  const tiers = picked.map((id) => material(id)?.[2] || 1);
  const avg = tiers.reduce((a, b) => a + b, 0) / tiers.length;
  // 手滑炸锅：跟配料好坏无关，纯运气。不这样的话 score 的下限是 36，
  // 「不明产物」那档永远碰不到，失败品就成了摆设。
  // 2026-11-20 用户 m03848：炼金天赋「稳手」点了要真降炸锅率（slipMul < 1）。
  const slipped = forceSlip === null
    ? Math.random() < Math.max(0, BREW_SLIP_CHANCE * (1 - bonus / 24) * slipMul + (Number(slipAdd) || 0))
    : !!forceSlip;
  // 2026-11-09 用户 m03085 指出「基础给太高，等级加成后都 100 以上」：
  // 原来 40 + (avg-1)*30，从一阶料跨到二阶料就 +30 分，三阶料直接常驻完美，
  // 上限 100 还被 clamp 白丢一大截。现在 base 34 / 斜率 20，
  // 把上方空间留给熟练度（最多 +16）和等级加成（最多 +8）——
  // 三阶裸炼落在「优良」，完美要「三阶料 + 练很久 + 等级够」才稳定。
  const normal = Math.round(
    34 + (avg - 1) * 20 + Math.min(9, upgraded * 3) + bonus + (Math.random() * 8 - 4),
  );
  const score = slipped
    ? 6 + Math.floor(Math.random() * 18) // 6~23，必然落进 fail 档
    : Math.max(0, Math.min(100, normal));
  const q = qualityOf(score);
  // 四叶草定色（用户 m02553 第 3 条）：素坯炼成后按这锅投进去的属性料决定变成哪一色。
  // 算不出颜色就是素坯本身；算出颜色就把返回体换成那一行赋色版的数据
  // （名字 / 效果 / 基础价都取赋色版，分数还用这锅自己摇出来的）。
  let outId = recipeId;
  let outLabel = r[1];
  let outBase = r[4];
  const directColor = CLOVER_COLOR.test(recipeId) ? recipeId.slice(recipeId.lastIndexOf("_") + 1) : null;
  const tint = directColor || (CLOVER_BASE.test(recipeId) ? cloverTintOf(picked, componentGoods) : null);
  if (tint) {
    const variant = CLOVER_MAP.get(`${CLOVER_BASE.test(recipeId) ? recipeId : recipeId.replace(/_[a-z]+$/, "")}_${tint}`);
    if (variant) {
      outId = variant[0];
      outLabel = variant[1];
      outBase = variant[4];
    }
  }
  return {
    recipeId: outId,
    score,
    quality: q.key,
    qualityLabel: q.label,
    value: priceOf(outBase, score),
    tint,
    label: q.key === "fail" ? "不明的" + outLabel : outLabel,
  };
}

// 主手这件东西算什么兵种。2026-11-16 用户 m13207 ④「技能要和装备绑定」。
// ⚠️ 这张表原先住在 combat.mjs，而 combat 又 import 了 alchemy（用 skill()），
// 反向导入会成环 ⇒ 把它放这里，combat 再从这里 re-export，两边共用一个判断。
//
// 2026-11-17 用户 m03850「魔女武装的特效就是物理和魔法没用限制」：
// `hybrid` 这个兵种的**语义就是「不限制」**——物理技、魔法技、混合技全部放得出。
// 以前 witch4/5/6_staff 是全靠「atk>0 且 mag>0」被自动推成 hybrid 的**巧合**，
// 一旦有人把 atk 调成 0 就突然只剩魔法技了。所以这里把整条魔女武装线
// **显式登记**成 hybrid，让「不限制」变成写下来的规则而不是数值副作用。
export const WEAPON_KIND = {
  // 普通法杖 / 兵器
  gear_staff: "staff",
  gear_wand: "staff",
  gear_gemwand: "staff",
  gear_bloodwand: "staff",
  // 2026-11-24 补齐：T5/T6 原来一把纯法杖都没有（见 recipe 上那段注释）。
  // 不登记的话 weaponKindOf 会按 atk/mag 兜底 —— 下面这两把 mag>0 && atk<=0 兜底
  // 恰好也是 staff，但显式写下来更稳：以后谁给它们加了 atk，兵种也不会被悄悄改掉。
  gear_ether_staff: "staff",
  gear_worldbranch: "staff",
  gear_sword: "melee",
  gear_ironsword: "melee",
  gear_dragonfang: "melee",
  gear_dagger: "melee",
  // 魔导器（三阶以上限量料做的）
  gear_hybrid_orb: "hybrid",
  gear_hybrid_staff: "hybrid",
  gear_hybrid_blade: "hybrid",
  // 魔女武装 · 4/5/6 三档（特效：物理魔法无限制）
  // 五/六阶普通线里的混合向武器
  gear_ether_blade: "hybrid",
  gear_eternal_edge: "hybrid",
  gear_rimescepter: "hybrid",
  // 魔女系列
  witch4_fire_01: "melee",
  witch4_holy_02: "melee",
  witch4_thunder_03: "melee",
  witch4_shadow_04: "melee",
  witch4_star_05: "hybrid",
  witch4_holy_06: "melee",
  witch4_star_07: "melee",
  witch4_fire_08: "melee",
  witch4_holy_09: "melee",
  witch4_earth_10: "melee",
  witch4_shadow_11: "melee",
  witch4_star_12: "melee",
  witch4_shadow_13: "melee",
  witch4_star_14: "melee",
  witch4_holy_15: "melee",
  witch4_star_16: "staff",
  witch4_thunder_17: "staff",
  witch4_sea_18: "staff",
  witch4_holy_19: "hybrid",
  witch4_shadow_20: "hybrid",
  witch5_fire_01: "melee",
  witch5_earth_02: "melee",
  witch5_shadow_03: "melee",
  witch5_shadow_04: "melee",
  witch5_shadow_05: "melee",
  witch5_thunder_06: "staff",
  witch5_nature_07: "staff",
  witch5_fire_08: "staff",
  witch5_star_09: "staff",
  witch5_sea_10: "staff",
  witch5_thunder_11: "staff",
  witch5_nature_12: "staff",
  witch5_holy_13: "staff",
  witch5_nature_14: "staff",
  witch5_star_15: "hybrid",
  witch5_shadow_16: "hybrid",
  witch5_shadow_17: "melee",
  witch5_shadow_18: "melee",
  witch5_shadow_19: "melee",
  witch5_shadow_20: "staff",
  witch6_shadow_01: "melee",
  witch6_fire_02: "melee",
  witch6_shadow_03: "melee",
  witch6_shadow_04: "melee",
  witch6_fire_05: "melee",
  witch6_star_06: "staff",
  witch6_star_07: "staff",
  witch6_holy_08: "staff",
  witch6_shadow_09: "staff",
  witch6_fire_10: "staff",
  witch6_sea_11: "staff",
  witch6_holy_12: "staff",
  witch6_star_13: "melee",
  witch6_fire_14: "melee",
  witch6_earth_15: "melee",
  witch6_nature_16: "staff",
  witch6_holy_17: "staff",
  witch6_nature_18: "staff",
  witch6_holy_19: "staff",
  witch6_shadow_20: "hybrid",
  witch6_star_21: "melee",
  witch6_star_22: "melee",
  witch6_shadow_23: "melee",
  witch6_shadow_24: "melee",
  witch6_holy_25: "melee",
  witch6_holy_26: "melee",
  witch6_fire_27: "melee",
  witch6_earth_28: "melee",
  witch6_star_29: "hybrid",
};

/**
 * 四叶草素坯的 id。77 个赋色派生（`clover_orb_agate` 这类）没在
 * WEAPON_KIND / WEAPON_GRIP 两张按 id 写死的表里登记过 —— 它们是从素坯
 * 现算出来的，所以查表前先把颜色后缀剥掉，退回去找素坯那一行。
 * 不剥的话派生件会掉进「按属性猜」的兜底：纯魔力件被猜成双手、
 * 弓/镰/斧/太刀被猜成单手（白送一个副手位），魔导器的 hybrid 塌成 staff。
 */
const CLOVER_TINT_SUFFIX = /_(agate|aqua|amber|jade|fluor|diamond|obsidian)$/;
export function weaponBaseId(id) {
  const s = String(id || "");
  return s.startsWith("clover_") ? s.replace(CLOVER_TINT_SUFFIX, "") : s;
}

/** 手里这件是什么东西。没拿 → null。表里没登记就看配方自己声明的 kind，最后才按属性推。 */
export function weaponKindOf(hand) {
  if (!hand) return null;
  const id = hand.recipeId;
  const known = WEAPON_KIND[id] || WEAPON_KIND[weaponBaseId(id)];
  if (known) return known;
  // 生成器把四叶草的双属性洗成单属性（orb 只剩 mag），光看 atk/mag 会把
  // 声明 hybrid 的魔导器推成 staff —— 所以先认配方自己写的 kind。
  const declared = recipe(id)?.[5]?.kind;
  if (declared) return declared;
  const atk = Number(hand.atk) || 0;
  const mag = Number(hand.mag) || 0;
  if (mag > 0 && atk <= 0) return "staff";
  if (atk > 0 && mag <= 0) return "melee";
  if (atk > 0 && mag > 0) return "hybrid";
  return null;
}

export const WEAPON_LABEL = { staff: "法杖", melee: "兵器", hybrid: "魔导器" };

// ── 握持方式（用户 m07430 原话）──────────────────────────────
// 「你主手副手你要注意，比如法杖是双手的，你主手装了副手就不了装了，
//   双手剑也是，单手剑双持你要点天赋才能使用，不然只能带盾牌」
// ⇒ 三种握法：
//   "two"    双手 —— 占住副手，副手必须空着（法杖/长杖/扫帚/弓箭/太刀/镰刀/双手剑斧锤/长枪）
//   "one"    单手 —— 副手可以放盾，也可以再放一件单手武器（**前提是点了「双持」天赋**）
//   "shield" 盾   —— 只能进副手，且主手不能是双手武器
// 这张表是显式登记的地面真相；表里没有的按「副手件⇒盾 / 纯法术⇒双手 / 其余⇒单手」推。
export const WEAPON_GRIP = {
  // 普通法杖 / 长杖：双手
  gear_staff: "two",
  gear_wand: "two",
  gear_bloodwand: "two",
  gear_woodstaff: "two",
  gear_rimescepter: "two",
  gear_hybrid_staff: "two",
  // T5/T6 新补的两把纯法杖也是长杖，双手。
  gear_ether_staff: "two",
  gear_worldbranch: "two",
  // 短杖：单手（能空出一只手拿盾）
  gear_gemwand: "one",
  // 魔导器：单手
  gear_hybrid_orb: "one",
  gear_hybrid_blade: "one",
  gear_ether_blade: "one",
  gear_eternal_edge: "one",
  // 双手物理武器（2026-11-23 用户 m08926「没有双手物理武器，补一下」）
  // 可炼的普通武器原来全是单手，双手的只有 clover / witch 那批（任务/工坊拿，炼不出来）
  gear_woodaxe: "two",
  gear_iron_axe: "two",
  gear_silver_axe: "two",
  gear_dragonbone_axe: "two",
  gear_meteor_axe: "two",
  gear_titan_axe: "two",
  // 普通兵器：单手
  gear_sword: "one",
  gear_ironsword: "one",
  gear_dragonfang: "one",
  gear_dagger: "one",
  gear_woodsword: "one",
  gear_silverblade: "one",
  // 盾
  gear_shield: "shield",
  gear_coralshield: "shield",
  gear_woodshield: "shield",
  gear_scaleshield: "shield",
  gear_dragonbone_shield: "shield",
  gear_star_bulwark: "shield",
  gear_world_shield: "shield",
  // 魔女武装（法杖 / 扫帚 = 双手）
  // 四叶草（设定集：法杖/祭祀杖/镰刀/弓箭/斧锤/太刀是双手，剑/短剑/刺剑/魔杖/魔导器/盾单手）
  clover_staff: "two", clover_mace: "two", clover_wand: "one", clover_orb: "one",
  clover_sword: "one", clover_bow: "two", clover_scythe: "two", clover_axe: "two",
  clover_rapier: "one", clover_katana: "two", clover_shield: "shield",
  // 魔女系列
  witch4_fire_01: "one",
  witch4_holy_02: "one",
  witch4_thunder_03: "one",
  witch4_shadow_04: "one",
  witch4_star_05: "one",
  witch4_holy_06: "two",
  witch4_star_07: "two",
  witch4_fire_08: "two",
  witch4_holy_09: "two",
  witch4_earth_10: "two",
  witch4_shadow_11: "two",
  witch4_star_12: "one",
  witch4_shadow_13: "one",
  witch4_star_14: "one",
  witch4_holy_15: "one",
  witch4_star_16: "two",
  witch4_thunder_17: "two",
  witch4_sea_18: "one",
  witch4_holy_19: "one",
  witch4_shadow_20: "one",
  witch5_fire_01: "two",
  witch5_earth_02: "two",
  witch5_shadow_03: "one",
  witch5_shadow_04: "one",
  witch5_shadow_05: "two",
  witch5_thunder_06: "two",
  witch5_nature_07: "two",
  witch5_fire_08: "two",
  witch5_star_09: "two",
  witch5_sea_10: "two",
  witch5_thunder_11: "two",
  witch5_nature_12: "two",
  witch5_holy_13: "two",
  witch5_nature_14: "two",
  witch5_star_15: "one",
  witch5_shadow_16: "one",
  witch5_shadow_17: "two",
  witch5_shadow_18: "two",
  witch5_shadow_19: "two",
  witch5_shadow_20: "two",
  witch6_shadow_01: "two",
  witch6_fire_02: "two",
  witch6_shadow_03: "two",
  witch6_shadow_04: "two",
  witch6_fire_05: "two",
  witch6_star_06: "two",
  witch6_star_07: "two",
  witch6_holy_08: "two",
  witch6_shadow_09: "two",
  witch6_fire_10: "two",
  witch6_sea_11: "two",
  witch6_holy_12: "two",
  witch6_star_13: "two",
  witch6_fire_14: "two",
  witch6_earth_15: "two",
  witch6_nature_16: "two",
  witch6_holy_17: "two",
  witch6_nature_18: "two",
  witch6_holy_19: "two",
  witch6_shadow_20: "one",
  witch6_star_21: "one",
  witch6_star_22: "one",
  witch6_shadow_23: "one",
  witch6_shadow_24: "one",
  witch6_holy_25: "two",
  witch6_holy_26: "two",
  witch6_fire_27: "two",
  witch6_earth_28: "two",
  witch6_star_29: "two",
};

/** 这件东西怎么握。传 hand 对象或 recipeId 都行；认不出来就 null。 */
export function weaponGripOf(handOrId) {
  const id = typeof handOrId === "string" ? handOrId : handOrId?.recipeId;
  if (!id) return null;
  // 赋色派生件先回素坯查表（见 weaponBaseId 上面那段注释）。
  const known = WEAPON_GRIP[id] || WEAPON_GRIP[weaponBaseId(id)];
  if (known) return known;
  const e = recipe(id)?.[5] || {};
  if (e.slot === "offhand") return "shield";
  if (e.slot !== "hand") return null;
  const atk = Number(e.atk) || 0;
  const mag = Number(e.mag) || 0;
  // 只给魔力不给攻击的，一律当法杖（双手）——现实里也没人单手抡大杖。
  if (mag > 0 && atk <= 0) return "two";
  return "one";
}

export const GRIP_LABEL = { two: "双手", one: "单手", shield: "盾" };

/** 这个条目的 requires 与当前兵种配不配得上。 */
export function skillReqOk(need, kind) {
  if (!need) return true;
  if (!kind) return false;
  if (need === "hybrid") return kind === "hybrid";
  if (need === "staff") return kind === "staff" || kind === "hybrid";
  if (need === "melee") return kind === "melee" || kind === "hybrid";
  return true;
}

/**
 * 这个技能现在能不能放（只看装备，不看等级/蓝量 —— 那两个另有地方卡）。
 * 规则（用户 m13207 原话「不带法杖就不能使用魔法，不带剑就不能使用近战」）：
 *   · 魔法系（element === "magic"）→ 必须拿法杖
 *   · 物理系（element === "physical"）→ 必须拿兵器
 *   · 混合属性（技能上写了 requires: "hybrid"）→ 要魔武同体的特殊装备，
 *     也就是「像魔女武装那样得复杂合成」的那类，光靠普通剑/杖放不出来
 *   · 其余（治疗、采集、生活、音乐、尾巴被动）不占手，随时可用
 */
export function skillAllowed(sk, handKind) {
  if (!sk) return false;
  const need = sk.requires || (sk.element === "magic" ? "staff" : sk.element === "physical" ? "melee" : null);
  return skillReqOk(need, handKind);
}

/**
 * 「需要学会同等级某某系魔法」的门槛（2026-11-20 用户 m07185 的备注）。
 *
 * 备注原文：「附加圣神伤害，需要学会同等级圣神魔法」—— 涉及圣击 / 圣刃 /
 * 神圣风暴 / 奥义·神圣审判 四条。设定集里写的是「圣神」，代码里的系名是「神圣」，
 * 这里两个都认（以及以后可能出现的近义写法都从 SERIES_ALIAS 走）。
 *
 * 判定口径：玩家已学会的技能里，有任意一条**主系**是这一系、且阶位 >= 本条技能的阶位。
 * 只认主系（attr 的第一段），不认复合技的副系 —— 否则「战技·神圣」自己就能给自己当药引，
 * 那就等于没有门槛。
 */
export function needSeriesOk(need, tier, learned) {
  if (!need) return true;
  const alias = { 斩击: "战技", 暴风: "风暴", 治疗: "神圣", 毒液: "特殊", 圣神: "神圣" };
  const want = alias[need] || need;
  const list = learned instanceof Set ? [...learned] : learned || [];
  for (const id of list) {
    const sk = SKILLS[id];
    if (!sk) continue;
    if ((BOOK_TIER[id] || 1) < (tier || 1)) continue;
    const attr = String(sk.attr || "").trim();
    const main = attr ? attr.split("·")[0].trim() : "";
    const series = alias[main] || main;
    if (series === want) return true;
  }
  return false;
}

/**
 * 六元素的系名（2026-11-22 用户 m02702）。
 *
 * 技能树备注里「按照同阶学会的 6 个元素属性数量加成，每学会一个加成就多一层」
 * 里的「6 个元素属性」＝ 烈焰 / 冰霜 / 雷电 / 风暴 / 大地 / 海洋。
 * 「元素」「奥术」是这一页的通用系（元素系魔法本身、无属性奥术），不算元素属性 ——
 * 否则同一阶只学两条通用招就能白拿两层。
 */
export const SIX_ELEMENTS = ["烈焰", "冰霜", "雷电", "风暴", "大地", "海洋"];

/**
 * 按阶位统计「已学会的六元素系技能有几条」。
 *
 * 返回 `{ 1: 2, 3: 4 }` 这种形状（阶位 → 条数，最多 6）。
 * 只认主系（attr 第一段），复合技的副系不算 —— 与 needSeriesOk 同口径。
 * combat.mjs 出手那步拿它乘 `scaleByElements`（见 effectsOf 的 elementTierCount）。
 */
export function elementTierCounts(learned) {
  const out = {};
  const list = learned instanceof Set ? [...learned] : learned || [];
  const per = {};
  for (const id of list) {
    const sk = SKILLS[id];
    if (!sk) continue;
    const attr = String(sk.attr || "").trim();
    const main = attr ? attr.split("·")[0].trim() : "";
    if (!SIX_ELEMENTS.includes(main)) continue;
    const tier = BOOK_TIER[id] || 1;
    (per[tier] = per[tier] || new Set()).add(main);
  }
  for (const [tier, set] of Object.entries(per)) out[tier] = Math.min(SIX_ELEMENTS.length, set.size);
  return out;
}

// 装备加成汇总：rare 稀有率、duration 出行时长倍率、energy 精力消耗倍率、
// extra 每趟多带一件的概率、night 提灯（白天也能去夜里的地方）、bonus 炼金品质、
// 以及战斗属性 atk/mag/def/mdef/spd 和装备自带的技能列表。
export function effectsOf(equipped, goodsById, learned, carried = []) {
  const out = {
    rare: 0,
    duration: 1,
    energy: 1,
    extra: 0,
    night: false,
    crit: 0,
    bonus: 0,
    atk: 0,
    mag: 0,
    def: 0,
    mdef: 0,
    spd: 0,
    // 2026-11-13 用户 m01589 拍板第 5 条 B：护甲/尾巴可以带血量，
    // 等级加成也走这个字段（见 workshop.mjs 的 effects()），最后在 combat.fight() 里叠到精力上。
    hp: 0,
    // 2026-11-16 用户 m14267：魔力上限与体力上限。装备/技能/等级都能给，
    // 具体叠法见 workshop.mjs 的 effects()；这里只留字段，别让 undefined 流出去。
    mp: 0,
    sp: 0,
    // 2026-11-16 用户 m03586「加个天赋 战斗冥想，每回合回复5%的MP」/
    //   m03595「或者加个节约魔力消耗」：战斗里的资源侧天赋。
    //   mpRegen = 每回合回「魔上限的百分比」；mpCostRate/spCostRate = 技能消耗倍率（<1 就是省）。
    mpRegen: 0,
    spRegen: 0,
    mpCostRate: 1,
    spCostRate: 1,
    // 2026-11-17 用户 m02423「B 后缀那个是对应的属性，玛瑙/琥珀/翡翠/海蓝/萤石/黑耀/钻石
    //   红黄绿蓝紫黑白 火 土 自然 水 雷/风 暗隐/光明 类似这样，你可以按照这样加成属性
    //   比如火系+20%伤害」：四叶草/魔女武装的赋色件带 `attr` + `attrBoost`，
    //   这里汇总成「属性 → 加成倍率」的字典，交给 combat.mjs 按技能属性匹配。
    //   键是属性汉字（烈焰/大地/自然/海洋/雷电/暗影/神圣/星辰…），值是可累加的 +X。
    attrBoost: {},
    // 2026-11-09 技能扩充后新增的战斗侧加成
    guard: 0,      // 受到的伤害减少比例
    weaken: 0,     // 敌人攻击削弱比例
    first: 0,      // 第一回合额外伤害
    pierce: 0,     // 无视防御比例
    flee: 0,       // 遭遇率降低比例
    heal: 0,       // 打赢后额外回的精力
    // 2026-11-19 任务包 8：职业精通「料理/烘焙/酿造/咖啡/红茶/红酒」要有个真实落点。
    // 游戏里唯一跟「吃」有关的操作是旅社点菜（world.mjs 的 inn/meal），
    // 所以这六条接在「吃完回多少心情」上，而不是挂一条没人读的百分比。
    mealMood: 0,
    // 2026-11-19 任务包 8：文艺类（音乐/作曲/文学/占卜）接「旅社歇一会儿回多少心情」。
    // 跟 mealMood 一样，是给一条真实操作加的，不是没人读的百分比。
    restMood: 0,
    // 2026-11-19 任务包 8：制作类（手艺/木工/锻造/裁缝/制皮/雕刻/机械/医药）接
    // 「开锅时这一锅有概率不扣料」—— 和炼金天赋的「省料」同一个落点，两者相加封顶。
    materialSave: 0,
    // 2026-11-19 任务包 8：鉴定类（文物/珠宝）接「成品卖价」——
    // 鉴得出货的成色，经纪人给的价就不一样。落点在 workshop.mjs 的 sell/sellDirect。
    sellBonus: 0,
    mood: 0,       // 心情
    // 2026-11-19 用户 m02553 第 4 条：按活计分开的采集加成（采矿 / 采药 / 钓鱼）。
    // 结构 `{ mining: {rare, extra}, herb: {...}, fishing: {...} }`，
    // 由 carried（工具栏）里写了 `job` 的工具填；没写 job 的工具仍进 out.rare/out.extra，
    // 那是「三种活计都算」的通用件。真正结算在 world.mjs 的采集那段。
    job: {},
    // 2026-11-17 尾巴整批删除（用户 m02472）⇒ tailChance / tailPower /
    // tailMagic / tailDouble 四个字段连同「尾击」机制一起移除。
    // 2026-11-16 用户 m13207「技能要和装备绑定 —— 不带法杖就不能使用魔法，
    // 不带剑就不能使用近战」：战斗里要知道「手里这件是什么」，
    // 所以主手单独留一份档案（不是加成，是资格证）。没拿东西就是 null。
    // 2026-11-20 用户 m07185「参考下我写备注的几个技能类似的你可以加上」：
    // 备注里有几类新机制，全都收在这里往下传，别在建 obj 的地方现拼。
    //   seriesBoost = { 星辰: 0.2 }  「星辰战斗系的技能伤害 +20%」
    //                                 combat.mjs 按技能 attr 的每一段去查，取最大。
    //   atkPct / defPct              「本轮物理伤害 +10% / 防御 -10%」这类整场增减。
    //   firstStrike / chase / rndMagic / ignoreDef 是「放这一招时」的一次性效果，
    //   挂在技能自己身上、由 combat.mjs 在出手那一步读，不在这里汇总。
    seriesBoost: {},
    atkPct: 0,
    defPct: 0,
    // 2026-12-26：恶搞饰品的两个新字段（只从装备格汇总，不读技能）。
    //   vsFamily = { 怪物族名: 伤害加成 } —— 对 ENEMY_TYPE 同名族打出来多 X（combat.mjs 叠加）。
    //   matBoost = { 素材 id 或「全部」: 概率加成 } —— 指定素材的获取概率（world.mjs 采集时读）。
    vsFamily: {},
    matBoost: {},
    // 2026-11-20 用户 m07185 备注里的两条**被动**（学会就一直生效）：
    //   元素附魔「每次攻击随机附带一次魔法伤害」→ rndMagic
    //   电光一闪「被动技能，冲刺后附带额外攻击」→ chase
    // 它们不是「放这一招时才有」，所以要在 effectsOf 里汇总，combat.fight() 每回合读。
    rndMagic: 0,
    chase: 0,
    // 2026-11-20 用户 m07185：备注里「需要学会同等级圣神魔法」的招（圣击/圣刃/
    //   神圣风暴/奥义·神圣审判）不能白放 —— 要真有一条同阶神圣魔法在 learned 里。
    //   这里只是把「学会的神圣系技能 → 阶位」记下来，判定在 effectsOf 末尾。
    // 2026-11-22 用户 m02702：技能树备注里「按照同阶学会的 6 个元素属性数量加成，
    //   每学会一个加成就多一层」——魔法射手 / 元素弹雨 / 聚焦之虹 三条要按这个走。
    //   这里按「阶位 → 已学会的六元素系技能条数」记一份，交给 combat 在出手那步乘。
    elementTierCount: {},
    // 2026-11-22 用户 m02702：精通备注里三条没有现成落点的「分门别类」加成：
    //   dropExtra   狩猎精通「提升击败怪物掉落物采集几率」→ world.mjs 战斗胜利后多掉一件
    //   brewSuccess 药剂精通「提高药水成功率」→ workshop.mjs 的 slipMul（降炸锅）
    //   bonusByKind 雕刻精通「提升卷轴类成功和品质」→ 按成品类别加品质 { scroll: 2 }
    dropExtra: 0,
    brewSuccess: 0,
    bonusByKind: {},
    hand: null,
    skills: [],
  };
  for (const [slot, uid] of Object.entries(equipped || {})) {
    const g = uid && goodsById.get(uid);
    if (!g) continue;
    const r = recipe(g.recipeId);
    const e = r?.[5] || {};
    // 品质按档给倍率（见 QUALITY_MULTIPLIER）：同档一样，跨档才跳。
    // 缩放统一走 scaleEffectForQuality，跟面板文案（describeEffect）用同一套算法。
    const se = scaleEffectForQuality(e, g.score);
    if (slot === "hand")
      out.hand = {
        recipeId: g.recipeId,
        label: g.label,
        atk: se.atk || 0,
        mag: se.mag || 0,
        damageMin: se.damageMin || 0,
        damageMax: se.damageMax || 0,
        skill: e.skill || null,
        // 专属武器（四叶草 / 魔女 4~6 阶）自带的技能倍率；普通武器没有这个键。
        // 结算在 combat.mjs 的 weaponSkillBonus 里读，普通武器仍走全局 0.15。
        skillScale: se.skillScale || 0,
      };
    // 2026-11-23 用户 m09224「双持」备注：「一回合可以攻击2次，副手算50%伤害，
    //   技能看双武器合计加成，副手也只计算50%」⇒ 副手武器要单独留一份，
    //   战斗里才知道「这第二下该按多少算」。只认带 atk/mag 的兵器，盾不算。
    if (slot === "offhand" && (se.atk || se.mag))
      out.offhand = {
        recipeId: g.recipeId,
        label: g.label,
        atk: se.atk || 0,
        mag: se.mag || 0,
        damageMin: se.damageMin || 0,
        damageMax: se.damageMax || 0,
        skill: e.skill || null,
      };
    if (se.rare) out.rare += se.rare;
    if (se.duration) out.duration += se.duration;
    if (se.energy) out.energy -= se.energy;
    if (se.extra) out.extra += se.extra;
    if (se.crit) out.crit += Number(se.crit);
    if (se.bonus) out.bonus += se.bonus;
    if (e.night) out.night = true;
    if (se.atk) out.atk += se.atk;
    if (se.mag) out.mag += se.mag;
    if (se.def) out.def += se.def;
    if (se.mdef) out.mdef += se.mdef;
    if (se.spd) out.spd += se.spd;
    if (se.hp) out.hp += se.hp;
    if (se.mp) out.mp += se.mp;
    if (se.sp) out.sp += se.sp;
    // 2026-12-26 恶搞饰品：对特定种族伤害 / 指定素材获取率（同样只从装备格汇总）。
    if (e.vsFamily && typeof e.vsFamily === "object") {
      for (const [fam, v] of Object.entries(e.vsFamily)) {
        if (Number(v)) out.vsFamily[fam] = (out.vsFamily[fam] || 0) + Number(v);
      }
    }
    // 2027-01-01 审计补漏：装备的 guard/pierce/first/flee/weaken/heal 之前在技能循环才累加，装备身上写了却不生效！
    if (se.guard) out.guard += Number(se.guard);
    if (se.pierce) out.pierce += Number(se.pierce);
    if (se.first) out.first += Number(se.first);
    if (se.flee) out.flee += Number(se.flee);
    if (se.weaken) out.weaken += Number(se.weaken);
    if (se.heal) out.heal += Number(se.heal);
    if (e.matBoost && typeof e.matBoost === "object") {
      for (const [mid, v] of Object.entries(e.matBoost)) {
        if (Number(v)) out.matBoost[mid] = (out.matBoost[mid] || 0) + Number(v);
      }
    }
    // 恶搞饰品的整场百分比（玻璃大炮 +30% 物攻 / 鲈鱼王认证 -10% 物攻）。
    // 技能那条汇总在后面的 skills 循环里接着累加，两条不冲突。
    if (e.atkPct) out.atkPct += Number(e.atkPct);
    if (e.defPct) out.defPct += Number(e.defPct);
    // 赋色件的主属性加成（用户 m02423）：同一属性叠多件就累加，最后夹在 60%。
    if (e.attr && e.attrBoost) {
      out.attrBoost[e.attr] = (out.attrBoost[e.attr] || 0) + e.attrBoost;
    }
    // 资源侧天赋（用户 m03586/m03595）：装备也能带 —— 比如「冥想指环」每回合回蓝。
    if (se.mpRegen) out.mpRegen += se.mpRegen;
    if (se.spRegen) out.spRegen += se.spRegen;
    if (se.mpCostRate) out.mpCostRate -= 1 - se.mpCostRate;
    if (se.spCostRate) out.spCostRate -= 1 - se.spCostRate;
    // 尾巴已移除（2026-11-17 用户 m02472）。
    if (e.skill) out.skills.push(e.skill);
  }
  // 2026-11-17 用户 m03116 第 2 条：采集工具不再占装备格，改由工具栏带着。
  // 「采集工具全部放这边」⇒ 带在工具栏里的那几件必须照样给加成（稀有素材 /
  // 多带一件 / 提灯 / 出行时长），否则把工具从装备格搬走就等于把加成也删了。
  // carried 传的是工具栏里那几件成品的 uid；重复的（既穿着又带着）跳过，
  // 免得算两遍 —— 穿着的那一份上面那个循环已经算过了。
  for (const uid of carried || []) {
    if (!uid) continue;
    if (Object.values(equipped || {}).includes(uid)) continue;
    const g = goodsById.get(uid);
    if (!g) continue;
    const e = recipe(g.recipeId)?.[5] || {};
    // 只有采集工具走这条口子：其它装备必须穿在身上才算。
    if (e.slot !== "tool") continue;
    const se = scaleEffectForQuality(e, g.score);
    // 2026-11-19 用户 m02553 第 4 条「不同的工具加成要分开，比如搞头就是和矿石相关的
    // 素材提升获取率或者多获取一件，现在工具加成都是一样的」：
    // 工具带 `job`（mining/herb/fishing）时，它的稀有率/多带一件**只在那种活计上生效**；
    // 不写 `job` 的（矿工灯、罗盘、提灯）是通用件，照旧对三种活计都算。
    // 分开放进 out.job，不然「拿镐去钓鱼也能多带一件」跟没分一样。
    if (e.job) {
      const b = (out.job[e.job] ||= { rare: 0, extra: 0 });
      if (se.rare) b.rare += se.rare;
      if (se.extra) b.extra += se.extra;
    } else {
      if (se.rare) out.rare += se.rare;
      if (se.extra) out.extra += se.extra;
    }
    if (se.duration) out.duration += se.duration;
    if (se.energy) out.energy -= se.energy;
    if (se.bonus) out.bonus += se.bonus;
    if (e.night) out.night = true;
    // 2026-12-26 恶搞工具：鲈鱼垂钓者这类「指定素材获取率」写在工具栏那几件上。
    // 带 job 的只在该活计里生效（放 out.job.<job>.matBoost），不写 job 的才是通用。
    if (e.matBoost && typeof e.matBoost === "object") {
      const dst = e.job ? ((out.job[e.job] ||= { rare: 0, extra: 0, matBoost: {} }).matBoost ||= {}) : (out.matBoost ||= {});
      for (const [mid, v] of Object.entries(e.matBoost)) {
        if (Number(v)) dst[mid] = (dst[mid] || 0) + Number(v);
      }
    }
  }
  // 学会的技能是永久的，不占装备位。
  for (const id of learned || []) if (skill(id)) out.skills.push(id);
  out.skills = [...new Set(out.skills)];
  // 2026-11-16 用户 m13207 ④：显式写了 requires 的技能（魔导器专属那几条）要连**被动加成**
  // 一起挡住 —— 不能出现「空着手还挂着 25% 减伤」。攻击技另有一道闸在 fight() 里挑技能时过。
  // 这里只拦显式 requires 的，不去动老技能由 element 推出来的那套（那套只影响能不能放，不影响加成）。
  const handKind = weaponKindOf(out.hand);
  const reqOk = skillReqOk;
  // 技能带来的加成一并算进来 —— 以前只算 gather 的 rare/extra，
  // 其余字段（guard/weaken/first/pierce/flee/heal/bonus/属性）全被丢掉了，
  // 2026-11-09 技能扩充时一并对齐。
  for (const id of out.skills) {
    const sk = skill(id);
    if (!sk) continue;
    if (sk.requires && !reqOk(sk.requires, handKind)) continue;
    // 2026-11-22 用户 m02702「参考其中几个备注把效果补齐」：
    // 采集精通的备注写的是**分门别类**的（「提升植物类采集几率」「提升矿物类采集几率」），
    // 而原来四条采集精通都往 out.rare / out.extra 里加 —— 变成「学草药也能多挖矿」。
    // 带 gatherJob 的就只进对应的活计（out.job），和工具那条 job 走同一张表。
    if (sk.gatherJob) {
      const b = (out.job[sk.gatherJob] ||= { rare: 0, extra: 0 });
      if (sk.rare) b.rare += sk.rare;
      if (sk.extra) b.extra += sk.extra;
    } else {
      if (sk.rare) out.rare += sk.rare;
      if (sk.extra) out.extra += sk.extra;
    }
    // 辅助技能按设定是学会常驻；攻击技的防护/回复/穿透/削弱等
    // 是招式触发，不应因为「学会」就无条件挂满一身。
    const isPassive = sk.kind !== "attack";
    // 2026-11-24：护盾类不叠加，取最强的那一条。
    // 原来 54 条 life 技能逐条 += ，学满树必然顶到 0.7 上限 ⇒ 学满就无敌（模拟 0 掉血）。
    if (isPassive && sk.guard) out.guard = Math.max(out.guard, sk.guard);
    // 2026-11-22 用户 m02702：狩猎精通「提升击败怪物掉落物采集几率」
    // —— 怪身上掉的那件是 world.mjs 里「每只怪最多 1 件」，这里给的是「再掉落一件的概率」。
    if (sk.dropExtra) out.dropExtra += sk.dropExtra;
    // 2026-11-22 用户 m02702：药剂精通「提高药水成功率」/ 雕刻精通「提升卷轴类成功和品质」
    //   brewSuccess  → workshop.mjs 的 slipMul（降炸锅概率）
    //   bonusByKind  → 只对某类成品（potion/scroll/gear/curio）加品质
    if (sk.brewSuccess) out.brewSuccess += sk.brewSuccess;
    if (sk.bonusByKind) {
      for (const [k, v] of Object.entries(sk.bonusByKind)) {
        out.bonusByKind[k] = (out.bonusByKind[k] || 0) + v;
      }
    }
    if (isPassive && sk.weaken) out.weaken += sk.weaken;
    if (isPassive && sk.first) out.first += sk.first;
    if (isPassive && sk.pierce) out.pierce += sk.pierce;
    if (isPassive && sk.flee) out.flee += sk.flee;
    // 同上：场末回复取最强的那条，不求和（原来 16 条相加 = 6621，远超最大 HP）。
    if (isPassive && sk.heal) out.heal = Math.max(out.heal, sk.heal);
    if (sk.bonus) out.bonus += sk.bonus;
    if (sk.mood) out.mood += sk.mood;
    if (sk.mealMood) out.mealMood += sk.mealMood;
    if (sk.restMood) out.restMood += sk.restMood;
    if (sk.materialSave) out.materialSave += sk.materialSave;
    if (sk.sellBonus) out.sellBonus += sk.sellBonus;
    if (sk.duration) out.duration += sk.duration - 1;
    if (sk.energy) out.energy -= 1 - sk.energy;
    if (isPassive && sk.atk) out.atk += sk.atk;
    if (isPassive && sk.mag) out.mag += sk.mag;
    if (isPassive && sk.def) out.def += sk.def;
    if (isPassive && sk.mdef) out.mdef += sk.mdef;
    if (isPassive && sk.spd) out.spd += sk.spd;
    if (isPassive && sk.hp) out.hp += sk.hp;
    if (isPassive && sk.mp) out.mp += sk.mp;
    if (isPassive && sk.sp) out.sp += sk.sp;
    // 资源侧天赋/技能（用户 m03586「战斗冥想，每回合回复5%的MP」、m03595「节约魔力消耗」）
    if (sk.mpRegen) out.mpRegen += sk.mpRegen;
    if (sk.spRegen) out.spRegen += sk.spRegen;
    // 2026-11-24：攻击技自带的「呼吸回复」——同阶学会就有一档基础回蓝/回体力。
    // 全 155 条攻击技都有，所以必须「取最大不累加」，否则又变成学满就无限蓝。
    if (sk.baseMpRegen) out.mpRegen = Math.max(out.mpRegen, sk.baseMpRegen);
    if (sk.baseSpRegen) out.spRegen = Math.max(out.spRegen, sk.baseSpRegen);
    if (sk.mpCostRate) out.mpCostRate -= 1 - sk.mpCostRate;
    if (sk.spCostRate) out.spCostRate -= 1 - sk.spCostRate;
    // 2026-11-20 用户 m07185 的备注：「奥义·星光之舞 / 暗夜之舞 / 虚空之舞 /
    //   元素之舞」= 某一系战斗技能伤害 +20%。
    //   累加成「系名 → +X」，同系多条叠加上限 60%（和 attrBoost 一个口径）。
    if (isPassive && sk.seriesBoost) {
      for (const s of sk.seriesBoost) {
        out.seriesBoost[s] = (out.seriesBoost[s] || 0) + (sk.seriesBoostV ?? 0.2);
      }
    }
    // 「战意怒吼」的「本轮物理伤害 +10%、防御 -10%」：整场生效的一条换算。
    if (sk.atkPct) out.atkPct += sk.atkPct;
    if (sk.defPct) out.defPct += sk.defPct;
    // 被动附赠伤害（元素附魔 / 电光一闪）：学会就一直带着，封顶 100%
    //（再高就等于每回合白送一整个回合的输出）。
    // 2026-11-25 用户 m14657「2个技能修正」：
    //   ①电光一闪 → 「只有施放这一招时才附带」⇒ chase 改成招式级效果，不再进 stats 汇总。
    //     用 isPassive 挡住：电光一闪是 kind:"attack"，isPassive=false，所以它自己的 chase
    //     不会被累加进来，只有 combat.mjs 结算那一手时读 `use.chase`。
    //   ②元素附魔是 kind:"life"（被动辅助，本身不会被施放），所以保留每次攻击都生效。
    if (isPassive && sk.rndMagic) out.rndMagic += sk.rndMagic;
    if (isPassive && sk.chase) out.chase += sk.chase;
  }
  // 2026-11-22 用户 m02702：技能树备注「按照同阶学会的 6 个元素属性数量加成，
  // 每学会一个加成就多一层」—— 魔法射手 / 元素弹雨 / 聚焦之虹 三条读这份。
  // 与上面那些「累加成一条数」不同，这个是「按阶位查表」，所以整体算一次挂在 out 上。
  out.elementTierCount = elementTierCounts(out.skills);
  out.duration = Math.max(0.6, Math.min(1.15, out.duration));
  out.energy = Math.max(0.5, Math.min(1, out.energy));
  out.extra = Math.min(0.75, out.extra);
  out.guard = Math.min(0.7, out.guard);
  out.weaken = Math.min(0.6, out.weaken);
  out.flee = Math.min(0.5, out.flee);
  out.pierce = Math.min(0.6, out.pierce);
  out.crit = Math.min(0.6, Math.max(0, out.crit || 0));
  // 资源侧天赋上下限（用户 m03586/m03595）：
  //   每回合回蓝最多 20%（再高就等于无限蓝，天赋就没意义了）；
  //   消耗最多打 5 折（再多会让高阶完全不怕烧蓝）。
  out.mpRegen = Math.min(0.2, Math.max(0, out.mpRegen));
  out.spRegen = Math.min(0.2, Math.max(0, out.spRegen));
  out.mpCostRate = Math.max(0.5, Math.min(1, out.mpCostRate));
  out.spCostRate = Math.max(0.5, Math.min(1, out.spCostRate));
  // 2026-11-19 任务包 8：新加的三条「生活系」加成也要封顶，否则全学满会失控。
  //   mealMood / restMood：心情上限就是 100，给到 +15 已经是「吃顿好的乐半天」的量级。
  //   materialSave：和炼金天赋的省料叠在一起用，总概率封顶 40%（再高就等于不耗料了）。
  //   sellBonus：卖价加成封顶 +25%（比行情热门的 +25% 再多一档就到头）。
  out.mealMood = Math.min(15, Math.max(0, out.mealMood));
  out.restMood = Math.min(10, Math.max(0, out.restMood));
  out.materialSave = Math.min(0.4, Math.max(0, out.materialSave));
  out.sellBonus = Math.min(0.25, Math.max(0, out.sellBonus));
  // 属性加成单条最多 +60%（三件同色叠满就到顶，再多也不该无限涨）。
  for (const k of Object.keys(out.attrBoost)) {
    out.attrBoost[k] = Math.min(0.6, out.attrBoost[k]);
    if (out.attrBoost[k] <= 0) delete out.attrBoost[k];
  }
  // 2026-11-20 用户 m07185：系别加成同样封顶 +60%（四条「奥义·X之舞」叠起来是 80%，
  // 不封顶会出现「只练舞、不放招」的怪配装；60% 已经等于把一条招翻倍）。
  for (const k of Object.keys(out.seriesBoost)) {
    out.seriesBoost[k] = Math.min(0.6, out.seriesBoost[k]);
    if (out.seriesBoost[k] <= 0) delete out.seriesBoost[k];
  }
  out.atkPct = Math.min(0.6, Math.max(-0.5, out.atkPct));
  out.defPct = Math.min(0.6, Math.max(-0.5, out.defPct));
  // 恶搞饰品：单族加成封顶 +60（和 seriesBoost 一个量级）；指定素材获取率封顶 +80%。
  for (const k of Object.keys(out.vsFamily)) {
    out.vsFamily[k] = Math.min(0.6, out.vsFamily[k]);
    if (out.vsFamily[k] <= 0) delete out.vsFamily[k];
  }
  for (const k of Object.keys(out.matBoost)) {
    out.matBoost[k] = Math.min(0.8, out.matBoost[k]);
    if (!out.matBoost[k]) delete out.matBoost[k];
  }
  out.rndMagic = Math.min(1, Math.max(0, out.rndMagic));
  out.chase = Math.min(1, Math.max(0, out.chase));
  return out;
}

// ── 每日行情 ───────────────────────────────────────────
// 商会每天换个口味：一个类目抢手（卖出 +25%），一个类目滞销（−15%）。
// 用北京日做种子，同一天所有人看到的是同一个行情，刷新不会变。
// 2026-11-13 用户 m00440 第二组：技能卷轴这一整类配方取消掉了（技能改成买来即会 /
// 周委托给），行情表里再留 "skill" 就永远轮不到、还会白白占掉一个「抢手」名额。
export const CATEGORIES = ["potion", "gear", "scroll", "curio"];
export const MARKET_HOT = 0.25;
export const MARKET_COLD = -0.15;

export function marketFor(day) {
  const order = [...CATEGORIES].sort((a, b) =>
    createHash("sha256")
      .update("market:" + day + a)
      .digest("hex")
      .localeCompare(createHash("sha256").update("market:" + day + b).digest("hex")),
  );
  const hot = order[0];
  const cold = order[order.length - 1];
  const rows = order.map((c) => ({
    category: c,
    rate: c === hot ? MARKET_HOT : c === cold ? MARKET_COLD : 0,
  }));
  return { day, hot, cold, rows };
}

// 按行情折算实际能卖多少（上架标价不动，卖出时按当天行情结算）。
export function marketPrice(base, category, market) {
  // 2027-01-01 修：无 value 的异常/测试成品会让 base 为 undefined → NaN，
  // s.gold += NaN 后 JSON.stringify 把 gold 存成 null（鱼鱼 11.1 万金币瞬间变 null）。
  const safeBase = Number.isFinite(Number(base)) ? Number(base) : 0;
  if (!market) return Math.max(1, Math.round(safeBase));
  const row = (market.rows || []).find((r) => r.category === category);
  const rate = row ? row.rate : 0;
  const out = Math.round(safeBase * (1 + rate));
  return Number.isFinite(out) ? Math.max(1, out) : 1;
}

// ── 简介 ───────────────────────────────────────────────
// 点开物品时给她看的一句话。写成「她自己会怎么形容」，不要写成说明书。
export const MATERIAL_DESC = {
  wood1: "从树下捡的细枝，晒得半干，捏一下会响。烧起来有松木的香。",
  herb1: "贴着石头长的一层湿软苔。闻着是泥土味，捣碎了能当药引子。",
  leaf1: "总能在一片草里认出它来。据说踩到会倒霉，所以她走路都看着地。",
  berry1: "熟透的一捏就破，指头会染成紫色。她总是一边走一边吃，带回来剩的不多。",
  stone1: "海边最常见的石头，棱角被水磨圆了。能压纸，也能垫在锅底下。",
  ore2: "敲开灰壳，断面有金属的亮点。一个人搬不动太多，挑几块好的就够。",
  ore3: "在火里烧过一遍都不变形，颜色像旧铜器。不常见，碰上了要带走。",
  water1: "从岩缝里淌出来的活水，凉得手指发麻。装一瓶回来煮药最合适。",
  fish1: "巴掌长的小鱼，鳞片在光下泛银。她用草绳串起来提着。",
  shell1: "被浪推上岸的空壳，里面还留着一层珠光。攒一兜能串成风铃。",
  shell2: "得掰开才知道里面有没有东西。她从不敢随便掰，怕弄坏了。",
  fang1: "掉在地上的，不知道是谁的。硬得像石头，能磨成粉。",
  hide1: "不知道什么动物蜕下的皮，晒硬了。泡软了还能用，就是味儿有点大。",
  scrap1: "锈得发绿的金属片，边角卷着。看着没用，却能顶替不少零件。",
  gear2: "齿口还严丝合缝，不知道是多少年前的。转一下能听见咔哒声。",
  core3: "握在手心里会慢慢变暖，夜里能看见里面有一点光在动。很贵，也很少见。",
  pow2: "从菌褶上刮下来的细粉，一碰就飘。装在瓶里像一团紫雾。",
  salt1: "退潮后留在石洼里的白霜，刮下来就是盐。尝一口是海的味道。",
  glass2: "浪磨了不知多少年，玻璃没了棱角，成了一块雾色的小石头。",
  cap1: "伞盖圆圆的，背面是细密的褶。烤一下会出水，汤会变鲜。",
  glow2: "一碰就亮，松手慢慢暗下去。她喜欢摆在床头当小灯。",
  grain1: "路边野生的，颗粒不大但很实。搓一把就有小半把麦子。",
  flower1: "颜色很淡，摘下来半天就蔫了。她还是喜欢带一朵回来插在瓶里。",
  honey2: "蜂巢边渗出来的，甜里带一点苦。得小心别惹到主人。",
  fire3: "摸上去是烫的，会像心跳一样微微鼓动。装不进木箱，得单独包好。",
  sulphur2: "黄绿色的小块，闻着一股刺鼻味。遇火会冒出蓝焰。",
  obs3: "断口像玻璃一样锋利，能映出人影。她总说这石头看着冷。",
  star3: "抓一把会从指缝里漏光，剩下的还在发微光。只有退潮后的沙滩上有。",
  moon2: "只在没有月亮的夜里显出来，一碰就散出淡蓝的光。",
  dew2: "叶尖上聚成一颗的那滴，比别处的水都清。得赶在天亮前去收。",
  wood2: "有一股干净的香味，虫子不怎么肯碰。做柜子、做弓背都用它。",
  herb3: "只在月出后开一次花，天亮前就合上了。摘的时候手指会沾到一点凉。",
  fish2: "侧线亮得像镀了银，挣扎起来打手。烤着吃比煮汤香。",
  fish_bass: "背上有一道青黑的纹，性子比银鳞鱼凶。钓上来还会甩尾巴，得双手按住。",
  crab2: "躲在礁石缝里，钳子比身子还大。抓它得从背后按住壳。",
  clay1: "河边挖出来的软泥，捏得出形状，烧过之后会变硬。",
  silk2: "不知道是谁留下的，一抽就能抽很长。轻得像没有重量。（商店/委托/事件才有）",
  resin2: "把树干划开流出来的，凝固后像一块蜜色的糖。加热会变黏。（商店/委托/事件才有）",
  ember2: "从熄灭很久的炉灰底下翻出来的，捏起来还是热的。（商店/委托/事件才有）",
  feather2: "不知什么鸟落的，握着它站在高处会觉得自己轻一点。（商店/委托/事件才有）",
  pearl3: "在月光下会自己发出一层柔光，颜色像夜色掺了奶。（商店/委托/事件才有）",
  magic3: "棱角分明的一小块，对着光能看见里面有星屑在慢慢转。（商店/委托/事件才有）",
  hide2: "摸起来比粗皮革软得多，边缘还带着一层细绒。缝东西最好用。",
  hide3: "表面有一圈一圈的鳞纹，硬得能挡住刀刃。得先用热水泡软才切得开。",
  bone2: "中空的，敲一下会响。磨成粉能入药，整根留着能做把手。",
  bone3: "比她手臂还粗的一节，沉得抱不动。估计是某种很大的东西留下的。",
  horn2: "弯弯的一支，末端已经磨秃了。摸上去是温的，不像石头。",
  tusk3: "从中间断开的巨牙，断面是细密的纹。谁都不敢随便碰。",
  meat1: "还带着体温，用叶子包着。得当天吃掉，不然会坏。",
  meat2: "肉质紧实，烤过之后皮会脆。她总说这是最香的一种。",
  apple1: "皮上有一点晒斑，咬开脆得响。树下的落果最好吃。",
  grape1: "一小串，酸里带甜。压碎了能发酵，她试过一次失败了。",
  berry2: "比树莓小一圈，颜色深到发紫。摘一把手指就全蓝了。",
  peach2: "熟透了会自己裂开一道口子，汁水顺着手腕往下淌。",
  lemon1: "酸得让人眯眼。切片泡水，或者擦在鱼上去腥。",
  grass1: "叶片很长，边缘有点割手。晒干能编成绳，也能垫箱子。",
  herb2: "闻起来清清苦苦的，是药里最常见的那一味。",
  moss2: "厚厚一层绒，按下去会自己慢慢回弹。吸水特别厉害。",
  reed1: "空心的一根，风一吹会响。编帘子、做鱼篓都用它。",
  feather1: "轻飘飘的一根，根部还是暖的。插在帽子上或者拿来逗猫。",
  egg1: "壳上有细密的小斑点，还带着草窝的余温。煮了吃或者留着孵。",
  stone2: "被水磨得圆滑的一块，握在手里正好。压纸、配重、投石都行。",
  grass2: "叶子又长又韧，晒干了编东西最顺手。河边的长得最好。",
  moss3: "漂在水面上的一层绿，捞起来黏黏的。鱼喜欢躲在下面。",
  herb4: "叶背有一条发亮的金线，只在月光明亮的夜里才看得见。",
  herb5: "苦得舌根发麻，但熬成汤能压住烧。她每次都要捏着鼻子喝。",
  root2: "埋在土里很深，挖出来带着泥。切片晒干能存很久。",
  flower2: "一串小白铃铛，风过的时候好像真会响。摘下来很快就蔫。",
  flower3: "红得刺眼，花瓣薄得透光。籽能磨成粉，别乱吃。",
  flower4: "夜里才开，花瓣边缘泛着星一样的浅光。天一亮就合上。",
  apple2: "比野苹果大三圈，甜得发腻。做糖浆最合适。",
  orange1: "皮厚，剥开满手都是香气。酸得笑起来。",
  melon2: "敲一敲声音闷闷的就熟了。切开的瞬间整间屋都是甜的。",
  nut1: "壳上有一道缝，烤过之后一捏就开。",
  cap2: "伞面撑得很开，底下是细密的褶。煮汤鲜。",
  cap3: "泡开之后软软的一大片，咬起来咯吱响。",
  glow3: "细得像丝，一碰就散出淡淡的光。装在瓶里能亮一整晚。",
  wood3: "沉得压手，刀砍上去会崩口。得用锯慢慢来。",
  branch1: "随便捡的一根，烧火或者垫在箱子底下。",
  bark2: "剥下来还是湿的，闻着有点苦。煮水能退烧。",
  stone3: "灰白带黑点，砸开断面很糙。垫锅最稳。",
  ore4: "银亮的一块，不怎么沾灰。据说能挡魔法的东西。",
  gem2: "透明的紫，对着光会散出好几道亮线。",
  sand1: "细得从指缝里漏下去。混进陶土里烧东西不易裂。",
  crystal1: "一小丛棱柱挤在一起长出来的。敲下来一整块才值钱。",
  water2: "从山石缝里渗出来的，比河水干净。直接喝有点甜。",
  salt2: "结成方方的一块，敲碎了撒。海边的盐田里堆得最多。",
  coral2: "粉白色的小枝，连着的时候是软的，干了就硬。",
  fish3: "额前垂着一根发光的须，深水里能看见一点点光在游。",
  eel1: "滑得抓不住，得用布裹着。肉质紧，烤着最好吃。",
  shell3: "一圈一圈绕上去，凑近了能听见海的声音。",
  claw2: "弯而尖的一枚，断面是角质的。能做钩子。",
  tail1: "蓬松的一大条，摸起来很舒服。做成掸子正好。",
  wool2: "软乎乎的一团，还带着草场的气味。纺成线能织东西。",
  milk1: "装在陶罐里，上面结着一层皮。得赶紧喝。",
  scale2: "一片一片叠着，边缘发亮。缝在衣服上能挡一下。",
  slime2: "透明的一团，捏起来会自己弹回去。黏手，但能当胶用。",
  feather3: "会随着角度变色，从蓝到绿。做装饰最惹眼。",
  ink1: "黑得发沉，沾在纸上一会儿就干了。写字、画符都行。",
  ash1: "烧完之后剩下的一捧灰，细得像面粉。能净水，也能上釉。",
  wax1: "一小块淡黄的蜡，捏软了能塑形。烧起来有蜂蜜味。",
  // 2026-11-09 第六批限量素材
  essence3: "一小滴在半空里打着转，怎么也落不下来。看着就让人心里发凉。",
  starstone3: "从天上落下来的石头，敲一下会有钝钝的回响。夜里能看见里面有点亮。",
  dragonsaliva3: "装在小罐里，颜色说不清，凑近了有股焦味。据说非常烫手。",
  glass3: "几粒透亮的砂，会在光下变颜色。烧过之后就成了琉璃。",
  bloodink3: "浓得发黑的红墨水，一滴就能把整张纸染透。写着会发热。",
  silk3: "白得近乎透明的一缕，轻得几乎拿不住。风吹过会自己飘起来。",
  royaljelly2: "稠稠的一小罐，尝起来又甜又呛。精力不好时吃一口很顶事。",
  moonstone3: "表面有一层淡淡浮动的光，像月亮照在水面上。",
  plume2: "一根雪白的羽毛，边缘带一点银光。落下来的时候一点声音都没有。",
  deepcoral3: "从很深的水底捞上来的珊瑚，红得发暗，还带着湿气。",
  // ── 2026-11-16 补：老的冰/龙十条一直没写简介 ──
  ice1: "崖壁上结的一层白霜，捻一下就成了水。她不戴手套不敢久拿。",
  ice2: "从冰瀑底下掰下来的一截，透明得能看见对面的手。放在瓶里一整天才化。",
  ice3: "冰层最里面那一段发蓝的芯，摸着刺骨。她说这东西会自己往冷的地方挪。",
  ice4: "整块冰的芯子，常年不化。凑近了能听见很细的一声响，像有人在很远的地方叹气。",
  dragon1: "从冻土里刮下来的碎鳞屑，边缘还亮着。太小了做不了东西，攒起来却有用。",
  dragon2: "幼龙的鳞，软，边上有一圈没长硬的绒毛。落在雪地上像一枚铜钱。",
  dragon3: "巴掌大的一片，硬得敲不动。对着光看，里面有一层一层叠着的纹路。",
  dragon4: "石头一样的沉，握久了会自己热起来。据说整条山谷的呼吸就是它发出来的。",
  snow1: "雪线以上才有的细绒草，一碰就散。装在布袋里，走一路漏一路。",
  frostmoss2: "结着一层薄霜的苔，踩上去咔一声碎。捣开以后是清苦的草味。",
  // ── 2026-11-16 用户 m01157：五、六阶新素材 ──
  aether5: "不在任何一张图鉴上的晶体，转动时光会从里面穿过去而不留下影。她拿在手里掂了很久。",
  stariron5: "从天上掉下来的铁，砸进山里那一下把周围的土都烤红了。断面有细密的星点。",
  voidbloom5: "长在没有光的地方的花，花瓣是往里凹的。凑近看会有种被反过来看的感觉。",
  phoenixfeather5: "烧过一遍的羽毛，边角焦着却不碎。放在灰里会自己重新变亮。",
  dragonbone5: "整节脊骨，比门框还高。断面上的髓腔里还渗着一点没干的东西。",
  abyssscale5: "从很深的海底带上来的鳞，压手，表面泛着不属于这里的颜色。",
  moontear5: "像一滴被冻住的眼泪，对着月亮会自己发亮。她不太敢多拿。",
  frostcore5: "冰层最深处那一小块心，隔着三层布还是冻得手疼。敲它会有回声。",
  thunderore5: "矿脉里那种带纹的石头，摸上去指尖发麻。打雷的夜里它会轻轻震。",
  spiritwood5: "被灵素浸透的木头，轻得不像木头。削开会有一股说不清的味道。",
  goldsand5: "河床上筛出来的细砂，每一粒都在反光。装一小袋就觉得沉。",
  bloodamber5: "琥珀里裹着一点暗红色的东西，不知道是血还是树脂。摇一摇，它会动。",
  eternal6: "像一块凝固下来的时间。盯着看久了，周围的声音会一点点退远。",
  dragonheart6: "古龙的心只剩这一块还热着。捧在手里，能听见很慢、很慢的一下。",
  voidcore6: "什么都没有，但拿在手里有分量。她试过往里面看，什么都没看见。",
  worldstone6: "从世界树的根缝里撬出来的，表面长着一层不会枯的青。",
  abyssgate6: "门塌了以后留下的碎屑，摸着是屑状的，看着却像一段很深的通道。",
  phoenixheart6: "心羽的中心那一撮，被火燎过千百次还是软的。贴在心口会发烫。",
  starfall6: "坠星最里面那一小块核，外皮早就烧没了，剩下的是硬的。",
  frosteternal6: "没化过的东西。她把它放进温水里，水当场结成了冰。",
  lifeseed6: "一颗还活着的种子，埋在土里过一夜就会冒头。种什么不知道。",
  soulgem6: "里面有一小团东西在慢慢转。看久了会听见有人在很远的地方叫名字。",
  worldbark6: "世界树脱落的一块树皮，背面刻着看不清的纹。轻得像纸。",
  titanbone6: "一整根，横在地上像一道梁。敲一下，整片山谷都在响。",
};

export const RECIPE_DESC = {
  potion_heal: "草和水熬出来的淡绿色，喝下去胃里先暖起来。她做得最多的就是这个。",
  potion_energy: "甜得有点腻，一口下去人就醒了。只在真的累垮的时候才喝。",
  potion_calm: "点着冒一缕白烟，闻着像雨后的木头。睡不着的晚上用。",
  potion_warm: "辣口的红汤，手脚冰凉的时候喝一小杯。",
  potion_clear: "清得几乎看不出颜色，蘸在布上擦眼睛。看书久了用。",
  potion_night: "深紫色，喝了瞳孔会撑开一点。走夜路前备一瓶。",
  scroll_gather: "展开能看见附近每样东西大致在哪儿。用完就揉成一团塞回包里。",
  scroll_lucky: "字会自己慢慢挪位置，看久了头晕。说是能改运，谁知道。",
  scroll_home: "撕开的那一刻，脚下就变成了家门口。用一次少一张，很贵。",
  gear_gloves: "掌心多加了一层厚皮，翻石头不硌手。她说戴上能摸到更多东西。",
  gear_boots: "底子软，走远路不磨脚。穿上走起来会快一些。",
  gear_charm: "小小一只鲸鱼挂在颈上，走起来会轻轻碰响。",
  gear_lamp: "挂在腰上的一盏小灯，照得不远，但够看清脚下。进洞没它不敢走。",
  gear_basket: "编得松松的，背在身上不硌。能多塞不少东西。",
  curio_lens: "对着东西看会放大好几倍。她用来看两块石头有什么不一样。",
  curio_bell: "挂在窗边，风一来就响一声，像很远的地方有水。",
  curio_candle: "烧起来是甜的，烟一直直直往上飘，不歪。",
  curio_ink: "写在纸上会微微发亮，干了就看不见。得对着光才读得出来。",
  curio_toy: "缝得歪歪扭扭，但尾巴摇起来很可爱。",
  curio_orb: "转起来里面有一整片星空在动。她可以看很久。",
  gear_staff: "削得很直的一根木杖，顶端嵌了一小片光。她举起来的时候杖头会热。",
  gear_sword: "刃口不算锋利，胜在压手。挥起来有一点闷响。",
  gear_wand: "杖头是一尾小鲸鱼的形状，蓝宝石嵌在尾巴尖。挥动时有水声。",
  gear_shield: "鳞片一片压一片地叠着，敲上去是石头的声音。挡过几次狠的。",
  gear_armor: "厚皮缝的，肩上一道旧线。穿久了会软下来，贴着她走。",
  gear_ring: "细鳞串成的圈，戴在手上会随体温变温。转一下能看见很淡的蓝。",
  potion_dream: "睡前一小勺，梦里会出现很平整的草地。醒来嘴有点甜。",
  potion_iron: "铁锈色的浓汤，喝完手不抖了。挖矿前喝最合适。",
  potion_sea: "咸里带甜，一口就想起海。夏天卖得最好。",
  curio_mobile: "贝壳串在细木枝上，风一来就是一串叮咚。挂在工房门口。",
  curio_box: "香柏木做的，合上之后一屋子都是那个味儿。里面垫了绒布。",
  gear_apron: "围裙上多缝了一层厚布，溅到药水也不怕。穿上手更稳。",
  gear_gloves2: "丝线编的，薄得像没戴，却能摸出手套摸不到的东西。",
  gear_lantern: "灯罩里封着一小片星辉，照出的光偏蓝。夜里看得特别清。",
  potion_pearl: "半透明的乳白，晃一晃里面有细小的光在打转。很贵，很少做。",
  curio_orb2: "比星象仪小一号，拿在手里转，星轨会跟着你的手走。",
  gear_ring2: "琥珀里封着一小片光。戴久了指头会暖暖的。",
  scroll_return: "比归途卷轴更快，撕开的同时风就把人带走了。",
  gear_fishing: "细木杆子，线上挂着一枚小浮标。甩出去的时候手腕要侧一下。",
  gear_sickle: "弯弯的一小把，刃口薄。割草割药都不伤根。",
  gear_pick: "一头尖一头平，掂着有分量。敲石头比用手快得多。",
  gear_basket2: "用兽皮缝的大背篓，背在身上不勒肩。装得比藤编的那个多。",
  gear_dagger: "骨头磨的刃，白得发亮。轻，抽出来几乎没声音。",
  gear_hideboots: "靴筒高到小腿，穿上走起来很稳。怕水的皮，她自己上过油。",
  gear_bonecharm: "几节小骨串在一起，用皮绳系着。据说能挡一下邪的东西。",
  gear_hat: "宽檐草帽，编得松松的。夏天遮阳，下雨也能挡一点。",
  potion_apple: "熬到发稠的苹果糖浆，兑水喝。甜得有点上头。",
  potion_sour: "酸得牙齿发麻，但喝完人就精神了。",
  curio_drum: "巴掌大的小鼓，皮面绷得很紧。敲起来声音闷闷的。",
  curio_bonepipe: "吹起来是一声长长的呜咽，能把林子的鸟惊起来。",
  curio_mobile2: "把几根鸟羽吊在细线上，风一过就轻轻打转。",
  curio_egg: "蛋壳上画了很细的花，摆在窗台上。她不太敢碰，怕碎了。",
  potion_meat: "熬到汤色发浑的肉羹，撒一把麦子。冷天喝一碗最实在。",
  gear_feather: "一层层羽毛叠起来的小披肩，走路的时候会轻轻晃。",
  gear_stoneboots: "护腕上嵌着一块磨圆的河石，抬手挡的时候沉甸甸的。",
  potion_bloom: "花瓣泡出来的淡粉色水，闻着像整片春天。喷在手腕上。",
  potion_nutri: "稠稠的一罐，一勺就顶一顿。她自己不太爱吃，但带着省事。",
  potion_deep: "咸里带鲜，喝下去从喉咙暖到肚子。海边人才会这么配。",
  potion_ash: "灰白色的一包粉，冲开是清淡的汤。据说能压住不该进身的东西。",
  potion_wool: "煮到发白的甜汤，浮着一层薄薄的油花。冷天最受欢迎。",
  potion_ink: "黑乎乎的一小瓶，味道不怎么样。喝完脑子会清醒一整夜。",
  curio_wing: "几根羽毛和干花扎在一起，挂起来会轻轻摆。",
  curio_eggcup: "空蛋壳里放了一小片亮的东西，晚上摆在桌上像盏小灯。",
  curio_coral: "一小丛粉白的枝，插在浅盘里。凑近了像看着海。",
  curio_gembox: "一块紫色的石头嵌在木座里，压纸的时候会散出细碎的亮。",
  curio_inkstone: "墨玉打的小砚台，磨墨的时候声音很轻。她写字总用这个。",
  curio_woolbag: "塞满羊毛的小布袋，抱在怀里暖乎乎的。冬天不离手。",
  gear_ironsword: "铁木做柄、矿铁做刃，比铜剑沉但砍得动硬壳。",
  gear_gemwand: "杖头嵌着一块紫水晶，挥动时能拖出一线淡淡的光。",
  gear_coralshield: "珊瑚打磨成圆盘，外面包了一圈皮边。轻，但很抗打。",
  gear_scalearmor: "一片片硬鳞缝上去的，穿上像背了一层壳。沉，可心里踏实。",
  gear_woolcoat: "厚厚的一件披风，风钻不进去。走路的时候会有点热。",
  gear_moonring: "银环上镶着一小片发淡光的石，夜里会亮一点点。",
  gear_compass: "指针永远晃个不停，但她相信自己认路比它准。",
  gear_gloves3: "手掌处加了一层硬皮，抓石头挖土都不会磨破。",
  gear_hat2: "一圈刚摘的花编成，戴着有香味。隔天就蔫了，所以常编常换。",
  gear_belt: "普通的宽皮带，扣子是她自己换的。挂着东西很稳。",
  // ── 2026-11-09 第二批技能卷轴（用户 m12687 要洛奇式的六系技能）──
  potion_essence: "喝下去肚子里像点了盏灯。这瓶东西熬的时候一直在冒细光。",
  potion_starfall: "暗蓝色的一小瓶，晃一晃会有亮点在里面打旋。喝完像睡了一整夜。",
  potion_dragon: "一包发烫的粉，冲开是暗红的汤。她只敢小口喝。",
  curio_glass: "透明的琉璃瓶子，插两支花进去，光一照亮得很干净。",
  curio_moonstone: "月亮形状的石头挂在细链上，靠近了会觉得有点凉。",
  curio_deepcoral: "底座是黄铜，上面一丛红珊瑚，灯一点会透出微光。",
  gear_dragonscale: "鳞片一片片叠上去，摸着有点发烫。穿上像裹了一层壳。",
  gear_bloodwand: "深红的墨在杖身里缓缓流动，挥动时有血腥味一闪而过。",
  gear_silkgloves: "薄得几乎看不见，套在手上却一点也不闷。抓东西的手感格外准。",
  gear_plumecape: "缝满白色羽毛的披肩，轻得几乎没有重量。走起来像被托着。",
  gear_jellyring: "黄色的小石嵌在细戒圈里，戴着不饿也不困。",
  gear_starpick: "镐头那块星陨石一直微微发亮，敲石头时会轻轻震一下。",
  // ── 魔导器（用户 m13207 ④「混合属性要特殊装备」）──
  gear_hybrid_orb: "一颗被木架托着的星辉球，转动时里面的光会跟着慢半拍。她伸出左手它就亮，右手握拳它就沉。",
  gear_hybrid_staff: "杖身是从龙心石里长出来的，握久了掌心发烫。一挥是风，一点是火，中间没有开关。",
  gear_hybrid_blade: "刃口薄得像一层月光，砍下去的时候会自己拐个弯。她试了三次才敢相信那是她的力气。",
  // ── 2026-11-17 尾巴整批删除（用户 m02472）⇒ 九件尾击装备的简介一并移除 ──

  // ── 龙套 9 件（拍板 8，2026-11-16 补简介）──
  gear_dragonfang: "整颗龙牙磨成的刃，根部还留着一圈釉色的裂。挥出去的时候风里有点腥。",
  gear_dragonbone_shield: "一片压扁的龙肩骨，骨纹本身就是最好的加强筋。敲上去像叩石头。",
  gear_dragonscale_gloves: "掌心那几片是按鳞的方向顺过来的，握紧了不会硌。抓东西的时候能多摸出一点门道。",
  gear_dragonarmor: "整整一副胸甲，鳞片一片咬一片，边缘用龙筋收了口。穿上之后走路会听见很轻的摩擦声。",
  gear_dragonboots: "龙皮鞣得又软又韧，靴筒到小腿中间。走远路脚不热，走夜路也不冷。",
  gear_dragonpick: "龙角磨的镐头，敲下去会先陷进去一点再崩开。石头裂得比平常整齐。",
  gear_dragonring: "一小截龙心石箍在指上，戴着的时候指尖一直是温的。放技能没那么费神。",
  gear_clover_ring: "四片叶子压进树脂里做的戒指，戴久了会微微发热。据说找到它的人很难再丢东西。",
  gear_clover_charm: "晒干的一枝压在粗布上，缝得歪歪扭扭。挂在脖子上，走夜路时心里踏实些。",
  gear_clover_boots: "鞋底编进了晒软的草茎，踩在碎石上没什么声。走起来轻，就是不太耐穿。",
  gear_clover_gloves: "指头尖染成了淡绿，摸什么都能多留一层。采东西的时候最管用。",
  gear_clover_lamp: "灯罩里塞了一把会自己发亮的草叶，不用点也不会灭。",

  gear_ether_blade: "剑刃里封着一层流动的淡光，挥起来像划开一段水。握久了掌心会发烫。",
  gear_star_bulwark: "盾面全是砸出来的凹坑，每一个坑都还在往下掉细小的火星。",
  gear_phoenix_pick: "镐头点着一小簇不灭的火。敲在石头上会溅出一片细碎的光点，那些光点常常带着东西回来。",
  gear_spirit_quiver: "背篓自己会微微收口，装进去的东西掉不出来。夜里篓底还透出一点冷光。",
  gear_moontear_cloak: "披肩上的小石子会随着月相变亮变暗。满月那几夜，整件都在发光。",
  potion_ether: "一小瓶会缓慢旋转的银蓝色液体，喝下去像有一阵凉风从头顶灌到脚底。",
  scroll_return_all: "摊开能看见所有走过的路，每条路都还在发亮。用完之后那些光会一起暗下去。",
  curio_star_chart: "圆盘上的刻度会自己转，转到某个位置就停下来。据说那是天的位置，不是人的。",
  gear_eternal_edge: "刃身没有一丝纹理，看进去是空的。握着它的人不太记得自己挥过几刀。",
  gear_world_shield: "一整块沉甸甸的木头，边缘还在慢慢长。挡下东西之后会听见里面有很轻的呼吸声。",
  gear_titan_tool: "骨做的镐柄，敲下去不带一丝回震。用它挖过的地方，第二天还会自己合上。",
  gear_life_regalia: "冠上一颗种子还在跳。戴上之后伤会一直在好，好得让人有点怕。",
  potion_eternal: "一整瓶不会化的冰髓化在水里。喝下去的一瞬间什么都听不见了，然后什么都好了。",
  curio_world_seed: "种子发过芽之后留下的壳，轻得像没有。贴耳朵能听见很远的地方有风。",
  scroll_world: "整张摊开能看见这一带每一样东西的位置，看得久了会看见自己也在上面。",

  gear_woodsword: "削直的一段硬木，握柄缠着布条。砍不死什么，但总比空手强。",
  gear_woodstaff: "树枝顶端绑了颗磨圆的石子。勉强能把魔力导出去。",
  gear_woodshield: "几块木板拼起来钉在一起。挡一下还是可以的。",
  gear_travelboots: "鞋底加厚的皮靴，走远路不打脚。",
  gear_silverblade: "剑身泛着银白的光，刃口薄得能看见对面的影子。",
  gear_rimescepter: "杖头嵌着一小片霜晶，挥动时带起白雾。",
  gear_scaleshield: "一片片硬鳞叠成的塔盾，箭矢扎上去会滑开。",
  gear_dragontool: "用龙骨磨成的镐头，敲开矿石像掰饼干。",
  clover_staff: "四叶草芯的长杖素坯。杖芯是空的，等着一味属性灌进去，它才肯认主。",
  clover_staff_agate: "四叶草的玛瑙版。整把都浸透了烈焰的味道，烈焰系的招式经它一过，比平常狠两成。",
  clover_staff_amber: "四叶草的琥珀版。整把都浸透了大地的味道，大地系的招式经它一过，比平常狠两成。",
  clover_staff_jade: "四叶草的翡翠版。整把都浸透了自然的味道，自然系的招式经它一过，比平常狠两成。",
  clover_staff_aqua: "四叶草的海蓝版。整把都浸透了海洋的味道，海洋系的招式经它一过，比平常狠两成。",
  clover_staff_fluor: "四叶草的萤石版。整把都浸透了雷电的味道，雷电系的招式经它一过，比平常狠两成。",
  clover_staff_obsidian: "四叶草的黑耀版。整把都浸透了暗影的味道，暗影系的招式经它一过，比平常狠两成。",
  clover_staff_diamond: "四叶草的钻石版。整把都浸透了神圣的味道，神圣系的招式经它一过，比平常狠两成。",
  clover_mace: "四叶草木整块削出来的长柄锤。锤头雕成一朵百合，砸下去时花瓣先散开，再合上。",
  clover_mace_agate: "百合的玛瑙版。整把都浸透了烈焰的味道，烈焰系的招式经它一过，比平常狠两成。",
  clover_mace_amber: "百合的琥珀版。整把都浸透了大地的味道，大地系的招式经它一过，比平常狠两成。",
  clover_mace_jade: "百合的翡翠版。整把都浸透了自然的味道，自然系的招式经它一过，比平常狠两成。",
  clover_mace_aqua: "百合的海蓝版。整把都浸透了海洋的味道，海洋系的招式经它一过，比平常狠两成。",
  clover_mace_fluor: "百合的萤石版。整把都浸透了雷电的味道，雷电系的招式经它一过，比平常狠两成。",
  clover_mace_obsidian: "百合的黑耀版。整把都浸透了暗影的味道，暗影系的招式经它一过，比平常狠两成。",
  clover_mace_diamond: "百合的钻石版。整把都浸透了神圣的味道，神圣系的招式经它一过，比平常狠两成。",
  clover_wand: "一截鸢尾形的细杖。杖尾还留着叶子，走夜路时会一点点发亮。",
  clover_wand_agate: "鸢尾的玛瑙版。整把都浸透了烈焰的味道，烈焰系的招式经它一过，比平常狠两成。",
  clover_wand_amber: "鸢尾的琥珀版。整把都浸透了大地的味道，大地系的招式经它一过，比平常狠两成。",
  clover_wand_jade: "鸢尾的翡翠版。整把都浸透了自然的味道，自然系的招式经它一过，比平常狠两成。",
  clover_wand_aqua: "鸢尾的海蓝版。整把都浸透了海洋的味道，海洋系的招式经它一过，比平常狠两成。",
  clover_wand_fluor: "鸢尾的萤石版。整把都浸透了雷电的味道，雷电系的招式经它一过，比平常狠两成。",
  clover_wand_obsidian: "鸢尾的黑耀版。整把都浸透了暗影的味道，暗影系的招式经它一过，比平常狠两成。",
  clover_wand_diamond: "鸢尾的钻石版。整把都浸透了神圣的味道，神圣系的招式经它一过，比平常狠两成。",
  clover_orb: "悬在掌心的四叶草球核，还没决定要化成什么。贴着耳朵能听见里面有风。",
  clover_orb_agate: "流星的玛瑙版。整把都浸透了烈焰的味道，烈焰系的招式经它一过，比平常狠两成。",
  clover_orb_amber: "流星的琥珀版。整把都浸透了大地的味道，大地系的招式经它一过，比平常狠两成。",
  clover_orb_jade: "流星的翡翠版。整把都浸透了自然的味道，自然系的招式经它一过，比平常狠两成。",
  clover_orb_aqua: "流星的海蓝版。整把都浸透了海洋的味道，海洋系的招式经它一过，比平常狠两成。",
  clover_orb_fluor: "流星的萤石版。整把都浸透了雷电的味道，雷电系的招式经它一过，比平常狠两成。",
  clover_orb_obsidian: "流星的黑耀版。整把都浸透了暗影的味道，暗影系的招式经它一过，比平常狠两成。",
  clover_orb_diamond: "流星的钻石版。整把都浸透了神圣的味道，神圣系的招式经它一过，比平常狠两成。",
  clover_sword: "护手是一片压平的四叶草。直刃，很轻，重心靠护手那边。",
  clover_sword_agate: "护卫的玛瑙版。整把都浸透了烈焰的味道，烈焰系的招式经它一过，比平常狠两成。",
  clover_sword_amber: "护卫的琥珀版。整把都浸透了大地的味道，大地系的招式经它一过，比平常狠两成。",
  clover_sword_jade: "护卫的翡翠版。整把都浸透了自然的味道，自然系的招式经它一过，比平常狠两成。",
  clover_sword_aqua: "护卫的海蓝版。整把都浸透了海洋的味道，海洋系的招式经它一过，比平常狠两成。",
  clover_sword_fluor: "护卫的萤石版。整把都浸透了雷电的味道，雷电系的招式经它一过，比平常狠两成。",
  clover_sword_obsidian: "护卫的黑耀版。整把都浸透了暗影的味道，暗影系的招式经它一过，比平常狠两成。",
  clover_sword_diamond: "护卫的钻石版。整把都浸透了神圣的味道，神圣系的招式经它一过，比平常狠两成。",
  clover_bow: "弓臂是两枝活着的藤，弓弦绷着时会自己收一分。",
  clover_bow_agate: "狩猎的玛瑙版。整把都浸透了烈焰的味道，烈焰系的招式经它一过，比平常狠两成。",
  clover_bow_amber: "狩猎的琥珀版。整把都浸透了大地的味道，大地系的招式经它一过，比平常狠两成。",
  clover_bow_jade: "狩猎的翡翠版。整把都浸透了自然的味道，自然系的招式经它一过，比平常狠两成。",
  clover_bow_aqua: "狩猎的海蓝版。整把都浸透了海洋的味道，海洋系的招式经它一过，比平常狠两成。",
  clover_bow_fluor: "狩猎的萤石版。整把都浸透了雷电的味道，雷电系的招式经它一过，比平常狠两成。",
  clover_bow_obsidian: "狩猎的黑耀版。整把都浸透了暗影的味道，暗影系的招式经它一过，比平常狠两成。",
  clover_bow_diamond: "狩猎的钻石版。整把都浸透了神圣的味道，神圣系的招式经它一过，比平常狠两成。",
  clover_scythe: "长柄镰，刀刃像一片竖起来的叶子。挥起来几乎没有声音。",
  clover_scythe_agate: "收割的玛瑙版。整把都浸透了烈焰的味道，烈焰系的招式经它一过，比平常狠两成。",
  clover_scythe_amber: "收割的琥珀版。整把都浸透了大地的味道，大地系的招式经它一过，比平常狠两成。",
  clover_scythe_jade: "收割的翡翠版。整把都浸透了自然的味道，自然系的招式经它一过，比平常狠两成。",
  clover_scythe_aqua: "收割的海蓝版。整把都浸透了海洋的味道，海洋系的招式经它一过，比平常狠两成。",
  clover_scythe_fluor: "收割的萤石版。整把都浸透了雷电的味道，雷电系的招式经它一过，比平常狠两成。",
  clover_scythe_obsidian: "收割的黑耀版。整把都浸透了暗影的味道，暗影系的招式经它一过，比平常狠两成。",
  clover_scythe_diamond: "收割的钻石版。整把都浸透了神圣的味道，神圣系的招式经它一过，比平常狠两成。",
  clover_axe: "斧头厚得像块树桩，开刃处是四叶草心的颜色。沉，压手。",
  clover_axe_agate: "破碎的玛瑙版。整把都浸透了烈焰的味道，烈焰系的招式经它一过，比平常狠两成。",
  clover_axe_amber: "破碎的琥珀版。整把都浸透了大地的味道，大地系的招式经它一过，比平常狠两成。",
  clover_axe_jade: "破碎的翡翠版。整把都浸透了自然的味道，自然系的招式经它一过，比平常狠两成。",
  clover_axe_aqua: "破碎的海蓝版。整把都浸透了海洋的味道，海洋系的招式经它一过，比平常狠两成。",
  clover_axe_fluor: "破碎的萤石版。整把都浸透了雷电的味道，雷电系的招式经它一过，比平常狠两成。",
  clover_axe_obsidian: "破碎的黑耀版。整把都浸透了暗影的味道，暗影系的招式经它一过，比平常狠两成。",
  clover_axe_diamond: "破碎的钻石版。整把都浸透了神圣的味道，神圣系的招式经它一过，比平常狠两成。",
  clover_rapier: "细剑，剑身缠着极细的藤。刺出去的时候，藤会先松弛一寸。",
  clover_rapier_agate: "噬魂的玛瑙版。整把都浸透了烈焰的味道，烈焰系的招式经它一过，比平常狠两成。",
  clover_rapier_amber: "噬魂的琥珀版。整把都浸透了大地的味道，大地系的招式经它一过，比平常狠两成。",
  clover_rapier_jade: "噬魂的翡翠版。整把都浸透了自然的味道，自然系的招式经它一过，比平常狠两成。",
  clover_rapier_aqua: "噬魂的海蓝版。整把都浸透了海洋的味道，海洋系的招式经它一过，比平常狠两成。",
  clover_rapier_fluor: "噬魂的萤石版。整把都浸透了雷电的味道，雷电系的招式经它一过，比平常狠两成。",
  clover_rapier_obsidian: "噬魂的黑耀版。整把都浸透了暗影的味道，暗影系的招式经它一过，比平常狠两成。",
  clover_rapier_diamond: "噬魂的钻石版。整把都浸透了神圣的味道，神圣系的招式经它一过，比平常狠两成。",
  clover_katana: "长刀，刀身有一道浅得几乎看不见的木纹。拔刀时它自己会离鞘一指。",
  clover_katana_agate: "净灵的玛瑙版。整把都浸透了烈焰的味道，烈焰系的招式经它一过，比平常狠两成。",
  clover_katana_amber: "净灵的琥珀版。整把都浸透了大地的味道，大地系的招式经它一过，比平常狠两成。",
  clover_katana_jade: "净灵的翡翠版。整把都浸透了自然的味道，自然系的招式经它一过，比平常狠两成。",
  clover_katana_aqua: "净灵的海蓝版。整把都浸透了海洋的味道，海洋系的招式经它一过，比平常狠两成。",
  clover_katana_fluor: "净灵的萤石版。整把都浸透了雷电的味道，雷电系的招式经它一过，比平常狠两成。",
  clover_katana_obsidian: "净灵的黑耀版。整把都浸透了暗影的味道，暗影系的招式经它一过，比平常狠两成。",
  clover_katana_diamond: "净灵的钻石版。整把都浸透了神圣的味道，神圣系的招式经它一过，比平常狠两成。",
  clover_shield: "盾面是一整片压实的四叶草叶脉，密得看不出接缝。",
  clover_shield_agate: "守护的玛瑙版。整把都浸透了烈焰的味道，烈焰系的招式经它一过，比平常狠两成。",
  clover_shield_amber: "守护的琥珀版。整把都浸透了大地的味道，大地系的招式经它一过，比平常狠两成。",
  clover_shield_jade: "守护的翡翠版。整把都浸透了自然的味道，自然系的招式经它一过，比平常狠两成。",
  clover_shield_aqua: "守护的海蓝版。整把都浸透了海洋的味道，海洋系的招式经它一过，比平常狠两成。",
  clover_shield_fluor: "守护的萤石版。整把都浸透了雷电的味道，雷电系的招式经它一过，比平常狠两成。",
  clover_shield_obsidian: "守护的黑耀版。整把都浸透了暗影的味道，暗影系的招式经它一过，比平常狠两成。",
  clover_shield_diamond: "守护的钻石版。整把都浸透了神圣的味道，神圣系的招式经它一过，比平常狠两成。",
  gear_boneboots: "龙骨削成靴骨，踩在碎石上不响。走长途的人爱穿。",
  gear_starstep: "鞋底缀着细星屑，夜里会亮一小片。轻得像没穿。",
  gear_dragonheart_pendant: "一小块龙心石裹在铜丝里，贴身戴久了会发烫。",
  gear_mooncharm: "月泪石磨的薄片，晃一下里面有白光流过。",
  gear_dragon_gauntlet: "龙爪的弧度刚好套住手背，握剑时像多长了一节。",
  gear_bloodmantle: "暗红色的披风，背面绣着看不出形状的纹。风吹起来才显。",
  gear_stariron_gloves: "陨铁打的手甲，内衬垫了软皮。能空手接刀刃。",
  gear_voidsilk_gloves: "虚空花抽的丝，薄得能看见手纹，摸上去却是凉的。",
  gear_meteor_boots: "鞋跟嵌了陨铁片，落地很稳，走山路不打滑。",
  gear_moontear_boots: "月泪石碾粉染过的布靴，走夜路时脚边有淡光。",
  gear_phoenix_ring: "不死鸟羽烧成的环，戴久了指节会微微发热。",
  gear_aether_veil: "以太晶抽丝织的面纱，罩在肩上像一层水汽。",
  gear_titan_gauntlet: "泰坦骨磨的护手，重得离谱，挥一下就带风。",
  gear_eternal_silk: "神魂玉养出来的丝，戴上手会安静下来。",
  gear_worldstride: "世界树的树皮压成鞋底，走在哪都像踩在活土上。",
  gear_starfall_shoes: "坠星核的碎片嵌在鞋尖，走快了会拖出一条细光。",
  gear_life_crystal: "生命之种凝的结晶，握在手里能感觉到很慢的脉动。",
  gear_abyss_eye: "深渊之门碎屑里剖出来的一颗，看久了会觉得它在回望。",
  // 魔女系列
  witch4_fire_01: "单手剑。魔女系列，为 M 级以上的人定制，造价贵得离谱。烈焰系伤害 +20%。",
  witch4_holy_02: "单手剑。魔女系列，为 M 级以上的人定制，造价贵得离谱。神圣系伤害 +20%。",
  witch4_thunder_03: "双剑。魔女系列，为 M 级以上的人定制，造价贵得离谱。雷电系伤害 +20%。",
  witch4_shadow_04: "单手剑。魔女系列，为 M 级以上的人定制，造价贵得离谱。暗影系伤害 +20%。",
  witch4_star_05: "枪剑。魔女系列，为 M 级以上的人定制，造价贵得离谱。星辰系伤害 +20%。",
  witch4_holy_06: "太刀。魔女系列，为 M 级以上的人定制，造价贵得离谱。神圣系伤害 +20%。",
  witch4_star_07: "弓箭。魔女系列，为 M 级以上的人定制，造价贵得离谱。星辰系伤害 +20%。",
  witch4_fire_08: "长枪。魔女系列，为 M 级以上的人定制，造价贵得离谱。烈焰系伤害 +20%。",
  witch4_holy_09: "双手剑。魔女系列，为 M 级以上的人定制，造价贵得离谱。神圣系伤害 +20%。",
  witch4_earth_10: "重锤。魔女系列，为 M 级以上的人定制，造价贵得离谱。大地系伤害 +20%。",
  witch4_shadow_11: "战斧。魔女系列，为 M 级以上的人定制，造价贵得离谱。暗影系伤害 +20%。",
  witch4_star_12: "单手剑。魔女系列，为 M 级以上的人定制，造价贵得离谱。星辰系伤害 +20%。",
  witch4_shadow_13: "单手剑。魔女系列，为 M 级以上的人定制，造价贵得离谱。暗影系伤害 +20%。",
  witch4_star_14: "单手剑。魔女系列，为 M 级以上的人定制，造价贵得离谱。星辰系伤害 +20%。",
  witch4_holy_15: "单手剑。魔女系列，为 M 级以上的人定制，造价贵得离谱。神圣系伤害 +20%。",
  witch4_star_16: "法杖。魔女系列，为 M 级以上的人定制，造价贵得离谱。星辰系伤害 +20%。",
  witch4_thunder_17: "法杖。魔女系列，为 M 级以上的人定制，造价贵得离谱。雷电系伤害 +20%。",
  witch4_sea_18: "魔杖。魔女系列，为 M 级以上的人定制，造价贵得离谱。海洋系伤害 +20%。",
  witch4_holy_19: "魔导器。魔女系列，为 M 级以上的人定制，造价贵得离谱。神圣系伤害 +20%。",
  witch4_shadow_20: "魔导器。魔女系列，为 M 级以上的人定制，造价贵得离谱。暗影系伤害 +20%。",
  witch5_fire_01: "战斧。魔女系列，为 S 级以上的人定制，造价贵得离谱。烈焰系伤害 +20%。",
  witch5_earth_02: "双手剑。魔女系列，为 S 级以上的人定制，造价贵得离谱。大地系伤害 +20%。",
  witch5_shadow_03: "单手剑。魔女系列，为 S 级以上的人定制，造价贵得离谱。暗影系伤害 +20%。",
  witch5_shadow_04: "单手剑。魔女系列，为 S 级以上的人定制，造价贵得离谱。暗影系伤害 +20%。",
  witch5_shadow_05: "双手剑。魔女系列，为 S 级以上的人定制，造价贵得离谱。暗影系伤害 +20%。",
  witch5_thunder_06: "法杖。魔女系列，为 S 级以上的人定制，造价贵得离谱。雷电系伤害 +20%。",
  witch5_nature_07: "法杖。魔女系列，为 S 级以上的人定制，造价贵得离谱。自然系伤害 +20%。",
  witch5_fire_08: "法杖。魔女系列，为 S 级以上的人定制，造价贵得离谱。烈焰系伤害 +20%。",
  witch5_star_09: "法杖。魔女系列，为 S 级以上的人定制，造价贵得离谱。星辰系伤害 +20%。",
  witch5_sea_10: "法杖。魔女系列，为 S 级以上的人定制，造价贵得离谱。海洋系伤害 +20%。",
  witch5_thunder_11: "法杖。魔女系列，为 S 级以上的人定制，造价贵得离谱。雷电系伤害 +20%。",
  witch5_nature_12: "祭祀杖。魔女系列，为 S 级以上的人定制，造价贵得离谱。自然系伤害 +20%。",
  witch5_holy_13: "祭祀杖。魔女系列，为 S 级以上的人定制，造价贵得离谱。神圣系伤害 +20%。",
  witch5_nature_14: "祭祀杖。魔女系列，为 S 级以上的人定制，造价贵得离谱。自然系伤害 +20%。",
  witch5_star_15: "魔导器。魔女系列，为 S 级以上的人定制，造价贵得离谱。星辰系伤害 +20%。",
  witch5_shadow_16: "魔导器。魔女系列，为 S 级以上的人定制，造价贵得离谱。暗影系伤害 +20%。",
  witch5_shadow_17: "长柄镰刀。魔女系列，为 S 级以上的人定制，造价贵得离谱。暗影系伤害 +20%。",
  witch5_shadow_18: "长柄镰刀。魔女系列，为 S 级以上的人定制，造价贵得离谱。暗影系伤害 +20%。",
  witch5_shadow_19: "长柄镰刀。魔女系列，为 S 级以上的人定制，造价贵得离谱。暗影系伤害 +20%。",
  witch5_shadow_20: "法杖。魔女系列，为 S 级以上的人定制，造价贵得离谱。暗影系伤害 +20%。",
  witch6_shadow_01: "长柄镰刀。魔女系列，为 EX 级以上的人定制，造价贵得离谱。暗影系伤害 +20%。",
  witch6_fire_02: "长柄镰刀。魔女系列，为 EX 级以上的人定制，造价贵得离谱。烈焰系伤害 +20%。",
  witch6_shadow_03: "长柄镰刀。魔女系列，为 EX 级以上的人定制，造价贵得离谱。暗影系伤害 +20%。",
  witch6_shadow_04: "长柄镰刀。魔女系列，为 EX 级以上的人定制，造价贵得离谱。暗影系伤害 +20%。",
  witch6_fire_05: "长柄镰刀。魔女系列，为 EX 级以上的人定制，造价贵得离谱。烈焰系伤害 +20%。",
  witch6_star_06: "法杖。魔女系列，为 EX 级以上的人定制，造价贵得离谱。星辰系伤害 +20%。",
  witch6_star_07: "法杖。魔女系列，为 EX 级以上的人定制，造价贵得离谱。星辰系伤害 +20%。",
  witch6_holy_08: "法杖。魔女系列，为 EX 级以上的人定制，造价贵得离谱。神圣系伤害 +20%。",
  witch6_shadow_09: "法杖。魔女系列，为 EX 级以上的人定制，造价贵得离谱。暗影系伤害 +20%。",
  witch6_fire_10: "法杖。魔女系列，为 EX 级以上的人定制，造价贵得离谱。烈焰系伤害 +20%。",
  witch6_sea_11: "法杖。魔女系列，为 EX 级以上的人定制，造价贵得离谱。海洋系伤害 +20%。",
  witch6_holy_12: "祭祀杖。魔女系列，为 EX 级以上的人定制，造价贵得离谱。神圣系伤害 +20%。",
  witch6_star_13: "长枪。魔女系列，为 EX 级以上的人定制，造价贵得离谱。星辰系伤害 +20%。",
  witch6_fire_14: "长枪。魔女系列，为 EX 级以上的人定制，造价贵得离谱。烈焰系伤害 +20%。",
  witch6_earth_15: "战斧。魔女系列，为 EX 级以上的人定制，造价贵得离谱。大地系伤害 +20%。",
  witch6_nature_16: "祭祀杖。魔女系列，为 EX 级以上的人定制，造价贵得离谱。自然系伤害 +20%。",
  witch6_holy_17: "祭祀杖。魔女系列，为 EX 级以上的人定制，造价贵得离谱。神圣系伤害 +20%。",
  witch6_nature_18: "祭祀杖。魔女系列，为 EX 级以上的人定制，造价贵得离谱。自然系伤害 +20%。",
  witch6_holy_19: "祭祀杖。魔女系列，为 EX 级以上的人定制，造价贵得离谱。神圣系伤害 +20%。",
  witch6_shadow_20: "魔导器。魔女系列，为 EX 级以上的人定制，造价贵得离谱。暗影系伤害 +20%。",
  witch6_star_21: "双剑。魔女系列，为 EX 级以上的人定制，造价贵得离谱。星辰系伤害 +20%。",
  witch6_star_22: "双剑。魔女系列，为 EX 级以上的人定制，造价贵得离谱。星辰系伤害 +20%。",
  witch6_shadow_23: "双剑。魔女系列，为 EX 级以上的人定制，造价贵得离谱。暗影系伤害 +20%。",
  witch6_shadow_24: "双剑。魔女系列，为 EX 级以上的人定制，造价贵得离谱。暗影系伤害 +20%。",
  witch6_holy_25: "双手剑。魔女系列，为 EX 级以上的人定制，造价贵得离谱。神圣系伤害 +20%。",
  witch6_holy_26: "双手剑。魔女系列，为 EX 级以上的人定制，造价贵得离谱。神圣系伤害 +20%。",
  witch6_fire_27: "双手剑。魔女系列，为 EX 级以上的人定制，造价贵得离谱。烈焰系伤害 +20%。",
  witch6_earth_28: "战斧。魔女系列，为 EX 级以上的人定制，造价贵得离谱。大地系伤害 +20%。",
  witch6_star_29: "魔导炮。魔女系列，为 EX 级以上的人定制，造价贵得离谱。星辰系伤害 +20%。",
  // 魔女主题护具
  witch4_hat: "帽檐压得很低，戴上能听见自己的呼吸变慢了。",
  witch4_dress: "裙摆垂到脚踝，走起来没有一点声音，下摆沾不上灰。",
  witch4_cloak: "里子绣满细小的星点，夜里会自己亮起来一点点。",
  witch4_boots: "靴筒到膝盖，鞋跟敲在地上几乎听不见。",
  witch4_gloves: "薄得能看见手背上的血管，指尖却一点也不冷。",
  witch4_ring: "戒面是一小块奶白的石头，凑近看里头有影子在动。",
  witch4_veil: "罩在眼前像一层薄雾，看得见，又好像什么都没看清。",
  witch4_crown: "细得像柳条编的，压不塌，也摘不下来。",
  witch5_hat: "帽檐压得很低，戴上能听见自己的呼吸变慢了。",
  witch5_dress: "裙摆垂到脚踝，走起来没有一点声音，下摆沾不上灰。",
  witch5_cloak: "里子绣满细小的星点，夜里会自己亮起来一点点。",
  witch5_boots: "靴筒到膝盖，鞋跟敲在地上几乎听不见。",
  witch5_gloves: "薄得能看见手背上的血管，指尖却一点也不冷。",
  witch5_ring: "戒面是一小块奶白的石头，凑近看里头有影子在动。",
  witch5_veil: "罩在眼前像一层薄雾，看得见，又好像什么都没看清。",
  witch5_crown: "细得像柳条编的，压不塌，也摘不下来。",
  witch6_hat: "帽檐压得很低，戴上能听见自己的呼吸变慢了。",
  witch6_dress: "裙摆垂到脚踝，走起来没有一点声音，下摆沾不上灰。",
  witch6_cloak: "里子绣满细小的星点，夜里会自己亮起来一点点。",
  witch6_boots: "靴筒到膝盖，鞋跟敲在地上几乎听不见。",
  witch6_gloves: "薄得能看见手背上的血管，指尖却一点也不冷。",
  witch6_ring: "戒面是一小块奶白的石头，凑近看里头有影子在动。",
  witch6_veil: "罩在眼前像一层薄雾，看得见，又好像什么都没看清。",
  witch6_crown: "细得像柳条编的，压不塌，也摘不下来。",
};

Object.assign(MATERIAL_DESC, (GENCONTENT && GENCONTENT.materialDesc) || {});
Object.assign(MATERIAL_DESC, EXTRA_FILTER_MATERIAL_DESC);
Object.assign(RECIPE_DESC, CITY_STORY_DESC || {});
Object.assign(RECIPE_DESC, RECIPE_T34GC_DESC || {});
Object.assign(RECIPE_DESC, RECIPE_T3PS_DESC || {});
export const materialDesc = (id) => MATERIAL_DESC[id] || "";
// 用户 m00188 任务包 2：RECIPE_DESC 里有 26 条漏写（20 件装饰 curio + 6 件
// 炼金装备 bomb/acid/cannon 各两阶），但**这些配方的说明其实都写在配方数组
// 第 7 位**（[id, label, category, slots, base, effect, desc]）里。
// 原来 recipeDesc 只查 RECIPE_DESC、不读数组，于是这 26 条详情页是一片空白。
// 改成「先查表、查不到回落到数组第 7 位」，不用再手工补 26 条重复文案。
export const recipeDesc = (id) => {
  const hit = RECIPE_DESC[id];
  if (hit) return hit;
  const r = RECIPES.find((x) => x[0] === id);
  return (r && r[6]) || "";
};

// ── 技能 ───────────────────────────────────────────────
// 技能只挂在装备上（穿着才能用），或者靠技能卷轴学会（永久）。
// kind: attack 战斗 / gather 采集 / life 生活
// cat:  面板上的分类（战斗 / 弓箭 / 魔法 / 炼金 / 生活 / 音乐），只影响显示分组。
// 字段含义（2026-11-09 扩充，参考洛奇那套「简单好用」的技能思路）：
//   power/element/crit  攻击：倍率、走物攻还是魔攻、暴击率
//   guard               减伤：受到的伤害 ×(1-guard)
//   weaken              削弱：敌人攻击 ×(1-weaken)
//   first               先手：第一回合伤害 ×(1+first)
//   pierce              破防：结算时防御只算 (1-pierce)
//   heal                打赢后回血（结算到 HP，不是精力 SP）
//   flee                遭遇率 ×(1-flee)
//   rare/extra          采集：稀有率 / 多带一件的概率
//   bonus               炼金品质
//   duration/energy/mood  出行时长倍率 / 精力消耗倍率 / 心情
//   atk/mag/def/mdef/spd  被动属性
// 设定集导出的技能表（id → 阶位 / 图标 key），下面 SKILLS 合并时填。
export const BOOK_TIER = {};
export const BOOK_ICON = {};

export const SKILLS = {};
// 技能表只认设定集《技能精通.txt》（用户 m03384 逐字贴了全书、m03386「删掉之前版本的技能」）。
// 旧版 43 条手写技能已整段删除，SKILLS 从空对象开始，全部由下面的循环从 SKILL_BOOK 灌进来。
// 它们全部带 attr（括号里那个属性），所以「战技·X → SP+MP 双扣」这套规则自动生效。
const OLD_LABELS = new Set(Object.values(SKILLS).map((s) => s.label));
let merged = 0;
let dupSkipped = 0;
for (const b of SKILL_BOOK) {
  if (SKILLS[b.id]) continue;
  if (OLD_LABELS.has(b.label)) { dupSkipped++; continue; }
  const row = {
    label: b.label,
    kind: b.kind,
    cat: b.cat,
    element: b.element,
    attr: b.attr,
    cost: b.cost,
    desc: b.desc,
  };
  if (b.power) row.power = b.power;
  if (b.heal) row.heal = b.heal;
  if (b.guard) row.guard = b.guard;
  // 2026-11-18 用户 m07519「辅助技能你都没给效果，辅助可以直接给属性加成(被动)」：
  // 生成器给 49 条辅助技能补了永久属性，但这里原来是**白名单拷贝**，
  // 只搬 power/heal/guard 三个字段 —— 其余全在新字段上被丢掉，等于白写。
  // 按技能可能带的加成逐项搬（缺省不写，避免 SKILLS 里塞一堆 undefined）。
  for (const k of [
    "atk", "mag", "def", "mdef", "spd", "hp", "mp", "sp",
    "mpRegen", "spRegen", "mpCostRate", "spCostRate",
    "damageMin", "damageMax", "atkScale", "magScale",
    "rare", "extra", "bonus", "duration", "energy", "mood",
    "flee", "weaken", "first", "pierce", "crit", "requires",
    // 用户 m07185（2026-11-20）「你看下战斗技能，数值填一下」：
    // 逐条战斗招式的数值（首回合额外一击 / 追击 / 随机附魔 / 无视防御 /
    // 物理伤害与物防的增减 / 某系加成 / 需要同阶某系魔法）都是新字段，
    // 生成器写进 SKILL_BOOK 之后必须在这里搬一道，否则等于白填
    //（2026-11-18 m07519「辅助技能你都没给效果」就是栽在这个白名单上）。
    "tier", "srcCat", "firstStrike", "chase", "rndMagic", "ignoreDef",
    "atkPct", "defPct", "needSeries",
    "seriesBoost", "seriesBoostV",
    // 2026-11-24：攻击技自带的呼吸回复（生成器按阶给 baseMpRegen/baseSpRegen）
    "baseMpRegen", "baseSpRegen",
  ]) {
    if (b[k] !== undefined) row[k] = b[k];
  }
  SKILLS[b.id] = row;
  BOOK_TIER[b.id] = b.tier;
  BOOK_ICON[b.id] = b.icon;
  merged++;
}
if (typeof globalThis !== "undefined") globalThis.__BOOK_MERGED = { merged, dupSkipped };

// ── 职业精通（炼金加成 / 采集加成）─────────────────────
// 2026-11-18 用户 m00516「B A档」：设定集《技能精通.txt》第 12 行「采集类」4 条 +
// 第 15 行「炼金类」7 条，一共 11 条，全部做成技能树「炼金」列里可花炼金点点出来的技能。
// 用户 m02016 定的「炼金 = 配方 + 炼金加成 + 采集加成」到这里才真正补齐。
//
// 为什么单独一张表、不写进 skillbook.mjs：
//   那个文件是 scripts/_gen_skillbook.mjs 生成的（头注释「不要手改」），
//   而且生成器只解析设定集「战技&魔法」段（第 39-135 行），不读上面的「职业精通&技能」段。
//
// 为什么在 SKILL_BOOK 循环**之后**并入：
//   上面那个循环用 OLD_LABELS 按**中文名**去重，而设定集里「宝石精通」在
//   采集类、炼金类各出现一次（两条不同的技能，同名）。放进同一个循环会被当成
//   重复直接丢掉一条。这里按 id 合并，不受名字影响。
//
// 字段只用 SKILLS 认的那套（rare/extra/bonus/属性），加成链路早就接好了：
//   采集 → effects().rare / extra（world.mjs:495 rollLoot、:499 多带一件、:508 rollJobBonus）
//   炼金 → effects().bonus（workshop.mjs:534 craftBonus）
// element 一律不写：留空 ⇒ requires 为 null ⇒ 不会被「手上没拿对家伙」挡掉加成。
export const PROFICIENCY_SKILLS = [
  // ── 采集类 4 条（kind gather）──────────────────────
  {
    id: "sb_g_mineral",
    label: "矿物精通",
    tier: 1,
    kind: "gather",
    cat: "alchemy",
    attr: "采集",
    icon: "earth-5",
    // 2026-11-22 用户 m02702：备注原文「提升矿物类采集几率」⇒ 只对采矿生效。
    gatherJob: "mining",
    rare: 0.2,
    desc: "认得出矿脉里的好东西，挖矿时更容易撞见稀有矿物。",
  },
  {
    id: "sb_g_herb",
    label: "草药精通",
    tier: 1,
    kind: "gather",
    cat: "alchemy",
    attr: "采集",
    icon: "nature-6",
    // 备注原文「提升植物类采集几率」⇒ 只对采药生效
    gatherJob: "herb",
    extra: 0.2,
    desc: "知道哪株能连根拔，采药时常常多带一把回来。",
  },
  {
    id: "sb_g_gem",
    label: "宝石勘探",
    tier: 2,
    kind: "gather",
    cat: "alchemy",
    attr: "采集",
    icon: "star-6",
    // 备注原文「宝石类稀有素材出得更多」。游戏里宝石只有挖矿才出（没有单独的采宝石活计），
    // 所以这条也归到 mining 那一类。
    gatherJob: "mining",
    rare: 0.35,
    desc: "一眼看得出石头里有没有货，宝石类稀有素材出得更多。",
  },
  {
    id: "sb_g_hunt",
    label: "狩猎精通",
    tier: 2,
    kind: "gather",
    cat: "alchemy",
    attr: "采集",
    icon: "atk-pierce-2",
    // 备注原文「提升击败怪物掉落物采集几率」⇒ 战斗掉落，落点是 world.mjs 的 dropExtra。
    // 另外两条采集加成没变（多带一件 / 稀有），但**不再归到采集活计**，
    // 因为这条讲的是「从怪身上剥」，跟矿/草/鱼不是一回事。
    dropExtra: 0.2,
    extra: 0.1,
    rare: 0.05,
    desc: "下刀的位置挑得准，猎物身上能带走的东西更多。",
  },

  // ── 炼金类 7 条（kind life）────────────────────────
  {
    id: "sb_a_metal",
    label: "金属炼成",
    tier: 1,
    kind: "life",
    cat: "alchemy",
    attr: "炼金",
    icon: "fire-4",
    bonus: 3,
    desc: "火候和锻打都更稳，金属类成品品质更高。",
  },
  {
    id: "sb_a_potion",
    label: "药剂精通",
    tier: 1,
    kind: "life",
    cat: "alchemy",
    attr: "炼金",
    icon: "life",
    // 2026-11-22 用户 m02702：备注原文「提高药水成功率和品质」——
    // 成功率走 brewSuccess（和天赋「稳手」同一条 slipMul），品质走 bonusByKind.potion。
    bonus: 2,
    heal: 30,
    brewSuccess: 0.04,
    bonusByKind: { potion: 3 },
    desc: "配比记得熟，药水品质更稳、也更不容易失手，喝下去还更顶用。",
  },
  {
    id: "sb_a_crystal",
    label: "魔晶炼成",
    tier: 2,
    kind: "life",
    cat: "alchemy",
    attr: "炼金",
    icon: "arcane-6",
    bonus: 3,
    mp: 40,
    desc: "把魔力压进晶体里不掉劲，魔晶类成品品质更高。",
  },
  {
    id: "sb_a_poison",
    label: "毒物精通",
    tier: 2,
    kind: "life",
    cat: "alchemy",
    attr: "炼金",
    icon: "shadow-6",
    bonus: 3,
    atk: 20,
    desc: "毒的分寸拿捏得住，毒物类成品更烈。",
  },
  {
    id: "sb_a_gem",
    label: "宝石镶嵌",
    tier: 3,
    kind: "life",
    cat: "alchemy",
    attr: "炼金",
    icon: "star-7",
    bonus: 4,
    mag: 30,
    desc: "切割镶嵌都到手了，宝石类成品品质更高。",
  },
  {
    id: "sb_a_rune",
    label: "魔纹精通",
    tier: 3,
    kind: "life",
    cat: "alchemy",
    attr: "炼金",
    icon: "atk-rune-2",
    bonus: 4,
    mdef: 30,
    desc: "魔纹刻得细，符文类成品更稳当。",
  },
  {
    id: "sb_a_arcane",
    label: "魔导精通",
    tier: 3,
    kind: "life",
    cat: "alchemy",
    attr: "炼金",
    icon: "arcane-8",
    bonus: 5,
    mpRegen: 0.03,
    desc: "魔导器的脾气摸透了，做出来的东西更听话。",
  },

  // ══ 2026-11-19 任务包 8：补齐设定集剩下的 24 条职业精通 ══════════
  // 依据 `_ref\witch\技能精通.txt:9-18`（用户给的设定集，就是规格书）。
  // 每条都挂在**已有的真实操作**上，不挂没人读的百分比：
  //   料理 6     → effects().mealMood    → 旅社点菜回心情（world.mjs inn/meal）
  //   文艺 4     → effects().restMood    → 旅社歇一会儿回心情（world.mjs inn/rest）
  //   实用 1     → effects().duration    → 出门路上花多久（world.mjs prepare 的 duration）
  //   鉴定 2     → effects().sellBonus   → 成品卖价（workshop.mjs sell / sellDirect）
  //   制作 8     → effects().materialSave→ 开锅时这一锅有概率不扣料（workshop.mjs brew）
  //   战斗 3     → atk / spd / pierce，靠 requires 卡「手上得拿对家伙」
  // 设定集里的「魔法类 12 条」（元素/奥术/神圣…）**不做新技能** ——
  // 它们和现有的元素/生命/星空各系一一对应，已经在技能表里了，
  // 再塞 12 条就是空壳（任务包 8 计划里明说「不能重复塞 13 个空技能」）。

  // ── 料理类 6 条（mealMood）────────────────────────
  {
    id: "sb_c_cook",
    label: "料理精通",
    tier: 1,
    kind: "life",
    cat: "alchemy",
    attr: "料理",
    icon: "fire-5",
    mealMood: 3,
    desc: "家常菜做得像样，下馆子也更会点，一顿饭吃得格外熨帖。",
  },
  {
    id: "sb_c_bake",
    label: "烘焙精通",
    tier: 1,
    kind: "life",
    cat: "alchemy",
    attr: "料理",
    icon: "nature-7",
    mealMood: 3,
    desc: "面团的性子摸清了，甜点端上来的时候心情先好一半。",
  },
  {
    id: "sb_c_brew",
    label: "酿造精通",
    tier: 2,
    kind: "life",
    cat: "alchemy",
    attr: "料理",
    icon: "nature-9",
    mealMood: 4,
    desc: "酒液在桶里怎么走都心里有数，饭桌上的酒也挑得更准。",
  },
  {
    id: "sb_c_coffee",
    label: "咖啡精通",
    tier: 2,
    kind: "life",
    cat: "alchemy",
    attr: "料理",
    icon: "mind",
    mealMood: 4,
    desc: "豆子的烘焙度一闻就知道，喝完那杯浑身都轻。",
  },
  {
    id: "sb_c_tea",
    label: "红茶精通",
    tier: 3,
    kind: "life",
    cat: "alchemy",
    attr: "料理",
    icon: "holy-6",
    mealMood: 5,
    desc: "水温、出汤、回甘都拿捏得住，一盏茶能把一天的毛躁压下去。",
  },
  {
    id: "sb_c_wine",
    label: "红酒精通",
    tier: 3,
    kind: "life",
    cat: "alchemy",
    attr: "料理",
    icon: "shadow-7",
    mealMood: 5,
    desc: "年份、产区、醒多久都尝得出来，晚饭配对了酒就是过节。",
  },

  // ── 文艺类 4 条（restMood）────────────────────────
  {
    id: "sb_l_music",
    label: "音乐精通",
    tier: 1,
    kind: "life",
    cat: "alchemy",
    attr: "文艺",
    icon: "soul-4",
    restMood: 2,
    desc: "随手弹两句就能把心气捋顺，歇一会儿也歇得更透。",
  },
  {
    id: "sb_l_compose",
    label: "作曲精通",
    tier: 2,
    kind: "life",
    cat: "alchemy",
    attr: "文艺",
    icon: "soul-5",
    restMood: 3,
    desc: "心里那点动静能写成调子，写完了人就松了。",
  },
  {
    id: "sb_l_write",
    label: "文学精通",
    tier: 2,
    kind: "life",
    cat: "alchemy",
    attr: "文艺",
    icon: "soul-6",
    restMood: 3,
    desc: "读得进去也写得出来，一个人待着的时辰不再难熬。",
  },
  {
    id: "sb_l_divine",
    label: "占卜精通",
    tier: 3,
    kind: "life",
    cat: "alchemy",
    attr: "文艺",
    icon: "star-8",
    restMood: 4,
    desc: "牌面看得懂，心里那点没着落的事也就放下了。",
  },

  // ── 实用类 1 条（duration）────────────────────────
  {
    id: "sb_p_drive",
    label: "驾驶精通",
    tier: 2,
    kind: "life",
    cat: "alchemy",
    attr: "实用",
    icon: "storm-4",
    duration: 0.95,
    desc: "车马飞艇都驾得稳，同样的路别人走一天，她半天就到。",
  },

  // ── 鉴定类 2 条（sellBonus）───────────────────────
  {
    id: "sb_t_relic",
    label: "文物鉴定",
    tier: 2,
    kind: "life",
    cat: "alchemy",
    attr: "鉴定",
    icon: "space-2",
    sellBonus: 0.06,
    desc: "看得出年头和来路，收货的人不敢糊弄她。",
  },
  {
    id: "sb_t_jewel",
    label: "珠宝鉴定",
    tier: 3,
    kind: "life",
    cat: "alchemy",
    attr: "鉴定",
    icon: "star-9",
    sellBonus: 0.09,
    desc: "净度、切工、成色一眼睛的事，宝石能卖出该有的价。",
  },

  // ── 制作类 8 条（materialSave）────────────────────
  {
    id: "sb_m_craft",
    label: "手艺精通",
    tier: 1,
    kind: "life",
    cat: "alchemy",
    attr: "制作",
    icon: "physical",
    materialSave: 0.03,
    desc: "手上功夫扎实，同样一锅料别人废掉的那点她省得下来。",
  },
  {
    id: "sb_m_wood",
    label: "木工精通",
    tier: 1,
    kind: "life",
    cat: "alchemy",
    attr: "制作",
    icon: "earth-6",
    materialSave: 0.03,
    desc: "顺着木纹下刀，边角料也能留下有用的那截。",
  },
  {
    id: "sb_m_forge",
    label: "锻造精通",
    tier: 2,
    kind: "life",
    cat: "alchemy",
    attr: "制作",
    icon: "fire-6",
    materialSave: 0.03,
    desc: "火色看得准，返工少，料也就少糟蹋。",
  },
  {
    id: "sb_m_tailor",
    label: "裁缝精通",
    tier: 2,
    kind: "life",
    cat: "alchemy",
    attr: "制作",
    icon: "nature-10",
    materialSave: 0.03,
    desc: "排料排得紧，一块布能多裁出一片来。",
  },
  {
    id: "sb_m_leather",
    label: "制皮精通",
    tier: 2,
    kind: "life",
    cat: "alchemy",
    attr: "制作",
    icon: "nature-11",
    materialSave: 0.03,
    desc: "鞣制和裁切都不浪费，整张皮能用到最后一角。",
  },
  {
    id: "sb_m_carve",
    label: "雕刻精通",
    tier: 3,
    kind: "life",
    cat: "alchemy",
    attr: "制作",
    icon: "ice-5",
    // 2026-11-22 用户 m02702：备注原文「提升卷轴类成功和品质」——
    // 这条不是省料那一路，改成「卷轴这一类的成功率和品质」，落点与药剂精通同一套。
    materialSave: 0.02,
    brewSuccess: 0.03,
    bonusByKind: { scroll: 2 },
    desc: "一凿下去没有回头路，所以每一凿都下在该下的地方；刻符文的活儿也顺。",
  },
  {
    id: "sb_m_machine",
    label: "机械精通",
    tier: 3,
    kind: "life",
    cat: "alchemy",
    attr: "制作",
    icon: "thunder-5",
    materialSave: 0.04,
    desc: "齿轮咬合算得准，试装一次就能对上，不用拆了重来。",
  },
  {
    id: "sb_m_med",
    label: "医药精通",
    tier: 3,
    kind: "life",
    cat: "alchemy",
    attr: "制作",
    icon: "holy-7",
    materialSave: 0.04,
    desc: "药性配得准，一份药材能顶别人两份用。",
  },

  // ── 战斗类 3 条（requires 卡手上拿什么）──────────────
  // 这三条是「被动战斗加成」，不是可放的招（power 为 0，不会被挑去当攻击技）。
  // requires 正好用上现成机制：effectsOf 里 `if (sk.requires && !reqOk(...)) continue;`
  // ⇒ 手上没拿兵器时「武器精通」整个不生效，语义天然对齐。
  {
    id: "sb_k_weapon",
    label: "武器精通",
    tier: 1,
    kind: "life",
    cat: "alchemy",
    attr: "战斗",
    icon: "atk-slash",
    requires: "melee",
    atk: 30,
    pierce: 0.04,
    desc: "兵器在手里就是手的延伸，砍下去更透。",
  },
  {
    id: "sb_k_shoot",
    label: "射击精通",
    tier: 2,
    kind: "life",
    cat: "alchemy",
    attr: "战斗",
    icon: "atk-bow",
    requires: "melee",
    atk: 20,
    spd: 30,
    first: 0.05,
    desc: "出手比对面快半拍，第一下就压住了。",
  },
  {
    id: "sb_k_fist",
    label: "格斗精通",
    tier: 2,
    kind: "life",
    cat: "alchemy",
    attr: "战斗",
    icon: "atk-fist",
    atk: 30,
    spd: 20,
    desc: "空着手也不吃亏，拳脚本身就是兵器。",
  },

  // ── 2026-11-22 用户 m07026 补的四条 ─────────────────
  // 用户在编辑器里摆了这四格（`new_mwqpvxpv` 冶炼精通 / `new_mwqq0wpt` 养殖精通 /
  // `new_mwqq7eqm` 护甲精通 / `new_mwqq98fk` 饰品精通），源码里一条都没有，
  // 所以「精通」页只显示 20 条、这四格是空壳（`treeSnapshot()` 不吐，页面上
  // 根本不出现）。位置与前置按草稿里写死的 req.prevFrom 来：
  //   冶炼精通 ← sb_g_mineral（矿物精通）、养殖精通 ← sb_g_herb（草药精通）、
  //   护甲精通 ← sb_k_weapon（武器精通）、饰品精通 ← sb_m_craft（手艺精通）。
  {
    id: "sb_a_smelt",
    label: "冶炼精通",
    tier: 2,
    kind: "life",
    cat: "alchemy",
    attr: "炼金",
    icon: "fire-7",
    // 「把矿石里的杂去掉」⇒ 炼金成品品质 + 省料，两个通道都是现成的。
    bonus: 4,
    materialSave: 0.04,
    desc: "矿石下锅前先看一遍成色，杂质去得干净，炼出来的东西更结实。",
  },
  {
    id: "sb_g_ranch",
    label: "养殖精通",
    tier: 2,
    kind: "gather",
    cat: "alchemy",
    attr: "采集",
    icon: "nature-8",
    // 养殖的产出走「多带一件 + 稀有」；`gatherJob` 不填 —— 它不是矿/草/鱼任何一类，
    // 而是从自己养的牲口身上取，所以三类活计都不该加。
    extra: 0.15,
    rare: 0.1,
    desc: "知道哪只养得肥、什么时候收，自家圈里的出产总比别家多一份。",
  },
  {
    id: "sb_k_armor",
    label: "护甲精通",
    tier: 3,
    kind: "life",
    cat: "alchemy",
    attr: "战斗",
    icon: "atk-guard",
    // 和武器精通同族：穿对了甲才生效。`requires` 机制只认手上的兵器类型，
    // 认不了身上穿的哪一槽，所以这里不加 requires —— 无条件生效，
    // 代价是数值给得比武器精通低一档。
    def: 40,
    mdef: 30,
    hp: 120,
    desc: "甲片怎么贴身子、哪里该松哪里该紧，她都清楚，挨打时少吃几分力。",
  },
  {
    id: "sb_a_trinket",
    label: "饰品精通",
    tier: 3,
    kind: "life",
    cat: "alchemy",
    attr: "制作",
    icon: "star-10",
    // 「小件做得精细」⇒ 品质 + 卖价，两条现成通道。
    bonus: 3,
    sellBonus: 0.05,
    desc: "指环、吊坠这些小件最考手劲，她做出来的一眼就看出不一样。",
  },
];

// 并入 SKILLS / 阶位 / 图标（和上面 SKILL_BOOK 循环走同一套登记，面板不用改）
for (const b of PROFICIENCY_SKILLS) {
  if (SKILLS[b.id]) continue;
  const row = {
    label: b.label,
    kind: b.kind,
    cat: b.cat,
    attr: b.attr,
    cost: 1,
    desc: b.desc,
  };
  for (const k of [
    "rare", "extra", "bonus", "heal", "atk", "mag", "def", "mdef",
    "spd", "hp", "mp", "sp", "mpRegen", "duration", "energy", "mood",
    // 2026-11-19 任务包 8：新增的四条生活系通道 + 战斗精通的 requires/pierce/first。
    // 少了这几个键，条目会被**静默丢弃**（早期就是因为这份白名单没跟上，
    // 技能上写了 guard/weaken 却在 effects() 里查不到源头）。
    "mealMood", "restMood", "materialSave", "sellBonus",
    "requires", "pierce", "first",
    // 2026-11-22 用户 m02702「参考其中几个备注把效果补齐」：
    // 精通的备注里出现了引擎早就接好、但白名单没放行的键。
    // 不放行 = 写了也进不了 SKILLS，effectsOf 里查不到源头，等于没写。
    //   mpCostRate  魔力之泉「所有魔法消耗减少 50%」
    //   seriesBoost/seriesBoostV  元素之舞「提升全部 6 元素魔法伤害」
    //   atkPct/defPct  战意怒吼那类整场增减（留给以后的精通用）
    //   rndMagic/chase  附魔/追击这类被动附赠伤害
    //   ignoreDef/firstStrike/needSeries  战斗条目的特判
    //   scaleByElements  「按同学会的元素属性数量叠层」（魔法射手/元素弹雨/聚焦之虹）
    "mpCostRate", "spCostRate", "seriesBoost", "seriesBoostV",
    "atkPct", "defPct", "rndMagic", "chase",
    "ignoreDef", "firstStrike", "needSeries", "scaleByElements",
    // 采集精通的「分门别类」：gatherJob 指向 mining/herb/fishing，加成只进那一类活计
    "gatherJob",
    // 2026-11-22 用户 m02702：精通备注里三条没有现成落点的「分门别类」加成
    "dropExtra", "brewSuccess", "bonusByKind",
  ]) {
    if (b[k] !== undefined) row[k] = b[k];
  }
  SKILLS[b.id] = row;
  BOOK_TIER[b.id] = b.tier;
  BOOK_ICON[b.id] = b.icon;
}

// ── 套装技能（用户 m00571 的「甩尾」）──────────────────────────
// 原话：「集齐一套（不算武器）额外的甩尾技能（鲸鱼尾巴攻击，物理+魔法伤害，
//   任意武器都可以释放）」。
// 三条硬约束，缺一条就不成立：
//   ① 任意武器可放 ⇒ 不能写 element:"physical"/"magic"，也不能写 requires。
//      skillAllowed（本文件 :2214）的 need 是 `sk.requires || (element==="magic"?"staff":
//      element==="physical"?"melee":null)`，只有 need 为 null 才对所有手型放行。
//   ② 物理+魔法两段 ⇒ attr 必须写成「战技·海洋」这种「战技·X」形态，
//      combat.mjs 的 isCompositeSkill 才认，走 COMPOSITE_SPLIT 0.6/0.4 两段结算。
//   ③ 必须带 power ⇒ combat.mjs:1057/1065 的候选池过滤条件是
//      `s.kind === "attack" && s.power && ...`，power 是门票，不是倍率
//      （有 damageMax 时 :1284 会把它顶成 1，伤害只吃基础区间和属性系数）。
// 数值按二阶（B 级）攻击技区间 29~63 取，略高于同阶单体、低于三阶 84~167；
// cost:0 表示不占资源 —— 它是套装奖励，不该把玩家的蓝和体力再分一份出去。
export const SET_SKILLS = [
  {
    id: WHALE_SKILL,
    label: "甩尾",
    kind: "attack",
    cat: "combat",
    attr: "战技·海洋",
    cost: 0,
    power: 4.5,
    damageMin: 36,
    damageMax: 64,
    atkScale: 0.45,
    magScale: 0.35,
    pierce: 0.05,
    tier: 2,
    icon: "blade-sea",
    desc: "把鲸尾的姿态学下来的一击：前半段靠身体拧过去，后半段是回潮的那一下。",
  },
];
for (const b of SET_SKILLS) {
  if (SKILLS[b.id]) continue;
  const row = { label: b.label, kind: b.kind, cat: b.cat, attr: b.attr, cost: b.cost, desc: b.desc };
  for (const k of [
    "power", "damageMin", "damageMax", "atkScale", "magScale",
    "pierce", "first", "requires", "element",
  ]) {
    if (b[k] !== undefined) row[k] = b[k];
  }
  SKILLS[b.id] = row;
  BOOK_TIER[b.id] = b.tier;
  BOOK_ICON[b.id] = b.icon;
}
/** 套装技能 id（progress.mjs 用它把这几条挡在技能树外 —— 树归用户，不能自己长节点）。 */
export const SET_SKILL_IDS = SET_SKILLS.map((s) => s.id);
const SET_SKILL_SET = new Set(SET_SKILL_IDS);
export function isSetSkill(id) {
  return SET_SKILL_SET.has(id);
}
/** 穿在身上的八格是否全是鲸鱼件。w 是整个存档（和 effects 的入参一致）。 */
export function whaleSetComplete(w) {
  const eq = w?.workshop?.equipment || {};
  return WHALE_SET_SLOTS.every((slot) => {
    const uid = eq[slot];
    if (!uid) return false;
    const g = (w.workshop.goods || []).find((x) => x.uid === uid);
    if (!g) return false;
    return !!recipe(g.recipeId)?.[5]?.whaleSet;
  });
}

/** 职业精通那 35 条的 id（progress.mjs 用它填 ALCHEMY_SKILL_IDS，商店/周委托用它排除）。 */
export const PROFICIENCY_SKILL_IDS = PROFICIENCY_SKILLS.map((s) => s.id);
const PROFICIENCY_SET = new Set(PROFICIENCY_SKILL_IDS);
// 职业精通的 attr 是分类名（采集/炼金/料理/文艺/实用/鉴定/制作/战斗），不是战斗属性。
// describeSkill 会给带 attr 的技能补「（属性）」+「耗魔力」，这两句对这类技能是错的。
const PROFICIENCY_ATTRS = new Set(["采集", "炼金", "料理", "文艺", "实用", "鉴定", "制作", "战斗"]);
/** 这条技能是不是「职业精通」（只能在技能树上花炼金点学，不进商店、不做周委托奖励）。 */
export function isProficiencySkill(id) {
  return PROFICIENCY_SET.has(id);
}

export const skill = (id) => SKILLS[id] || null;

/**
 * 会传送的三条技能（2026-11-22 用户 m02702）。
 *
 * 技能树备注原文：
 *   sb113 传送「不使用飞空艇也能在不同区域移动，没有旅行时间，也可以在城镇间转移，
 *             或者从采集点立刻返回」
 *   sb201 虚空信标 / sb202 星辰坐标「同传送」
 *
 * 以前这三条只有 `guard/spd/flee` 三个数值，备注里的功能一行没实现。
 * 现在把它们当「资格证」：学会了就放开 travel_city 的两道闸 ——
 * ① 没去过的城也能直接传（普通玩家只能走过去/雇马车）
 * ② 传送冷却从 2 小时缩到 20 分钟（「没有旅行时间」的量级）
 */
export const TELEPORT_SKILL_IDS = ["sb113", "sb201", "sb202"];

/** 学会任意一条传送技能没有。learned 传 w.workshop.skills 那种 id 数组/Set。 */
export function hasTeleportSkill(learned) {
  const list = learned instanceof Set ? learned : new Set(learned || []);
  return TELEPORT_SKILL_IDS.some((id) => list.has(id));
}

// 技能阶位（用户 m02685「技能也分等级」+「10级以下只能学一级技能 20级学习2级 30级3级」）。
// 判定口径：攻击技看倍率，倍率越高越吃等级；辅助/生活/采集技看它到底值多少事。
// 一阶 15 个 / 二阶 11 个 / 三阶 7 个（见 tests 之外的 probe 复核）。
export const SKILL_TIER = {};
// 设定集技能的阶位（BOOK_TIER 在 SKILLS 合并时填），一起并进来
Object.assign(SKILL_TIER, BOOK_TIER);
export function skillTier(id) {
  // 2026-12-13 延续 m12923「统一一下」：技能阶位也一样，编辑器布局里配了就以布局为准
  // （16 条技能布局与游戏不一致，比如 sb001 布局二阶、游戏仍按一阶）。
  const fromLayout = layoutTierOf(id);
  if (fromLayout) return fromLayout;
  return Math.max(1, Math.min(MAX_TIER, SKILL_TIER[id] || 1));
}

// 技能分类的中文名（面板分组用）—— 技能树五列就是这五个。
export const SKILL_CATS = {
  combat: "战斗",
  element: "元素",
  life: "生命",
  star: "星空",
  alchemy: "炼金",
};
// 技能图标（2026-11-16 用户 m13207「技能图标换成通用的，不带鱼鱼形象的」）。
// 旧图是「她放这个技能的动作」立绘，跟现在白毛女主的气质不搭；改成按属性通用的 17 张
// （el-<key>.webp，128×128，从新版炼金工房搬过来的）。每个技能挑一个最贴其用途的属性。
export const SKILL_ICON = {};
// 设定集技能的图标 key（BOOK_ICON 在 SKILLS 合并时填）
Object.assign(SKILL_ICON, BOOK_ICON);
/** 技能图标路径。技能谱上没有登记的掉回 physical，不会 404。 */
export function skillIcon(id) {
  const key = SKILL_ICON[id] || "physical";
  return `/assets/el-${key}.webp`;
}


// 技能的中文说明（技能栏卡片副标题、学技能提示都用它）
// 2026-11-09：技能卡原来显示 `kind`（攻击/采集/生活），但铁壁这种「战斗系、
// kind 却是 life」的会写成「生活 · 已学会」，读起来自相矛盾。
// 改成直接说这个技能到底干什么。
// 2026-11-25 用户 m15202：「消耗这边，不要放到效果里面，单独起一行 消耗 : SP 6 + MP 6」
// ⇒ 消耗从「效果」那一串里拆出来，单独一个字段给详情卡用。
// describeSkill 仍然保留消耗（其它地方比如播报还在用一整串），
// 详情卡那边会把这个字段单独摆一行、并从效果里剔掉。
export function describeCost(id) {
  const s = skill(id);
  if (!s) return "";
  const c = costVitals(s);
  if (c.sp > 0 && c.mp > 0) return `SP ${c.sp} + MP ${c.mp}`;
  if (c.sp > 0) return `SP ${c.sp}`;
  if (c.mp > 0) return `MP ${c.mp}`;
  return "";
}

export function describeSkill(id) {
  const s = skill(id);
  if (!s) return "";
  const p = [];
  // 2026-11-20 用户 m09721：「而且这种魔法魔剑技，应该不应该是攻击x1.27，
  // 应该是 物攻x0.9 + 魔攻x0.37 类似这样描述。物攻就是物攻，魔攻就是魔攻」
  // ⇒ 伤害那一段不再混写成「攻击 ×N」：
  //   · 「战技·X」复合技 = 物攻 ×(power×0.6) + 魔攻 ×(power×0.4)，系数与
  //     combat.mjs 的 COMPOSITE_SPLIT 一致（那边真按这两段分别打 def/mdef）
  //   · 纯法术（element === "magic"）= 魔攻 ×N
  //   · 纯武技 = 物攻 ×N
  const attrRaw = String(s.attr || "").trim();
  const attrParts = attrRaw.split("·").map((x) => x.trim()).filter(Boolean);
  const composite = attrParts.includes("战技") && attrParts.some((x) => x !== "战技");
  if (s.damageMax > 0) {
    const scale = (v) => `${Math.round(v * 100) / 100}`;
    // 2026-11-25 用户 m14743：「你这个要改下说明 比如 效果: 伤害 20~30 + ATK x 0.55 /
    //   魔伤 10~20 + MAG x 0.32」，并且要「一行显示完全，不要文本换行」。
    // ⇒ 复合技（战技·X）不再写「基础 X~Y + 物攻×a + 魔攻×b」一整串（那串在窄栏里必折行），
    //   而是按真实结算拆成两行：物理段用自己的区间×60%，魔法段×40%。
    //   这样也顺手省掉了原来那句「基础按物理60%/魔法40%分别过防」——两行本身就是答案。
    //   ⚠️ 数值必须和 combat.mjs 的复合技分支同源（那里 base×COMPOSITE_SPLIT 再各自过防）。
    if (composite) {
      const pHi = Math.round(s.damageMax * 0.6), pLo = Math.round(s.damageMin * 0.6);
      const mLo = Math.round(s.damageMin * 0.4), mHi = Math.round(s.damageMax * 0.4);
      p.push(`伤害 ${pLo}~${pHi}` + (s.atkScale ? ` + 物攻×${scale(s.atkScale)}` : ""));
      p.push(`魔伤 ${mLo}~${mHi}` + (s.magScale ? ` + 魔攻×${scale(s.magScale)}` : ""));
    } else {
      p.push(`伤害 ${s.damageMin}~${s.damageMax}` + (s.atkScale ? ` + 物攻×${scale(s.atkScale)}` : "") + (s.magScale ? ` + 魔攻×${scale(s.magScale)}` : ""));
    }
  } else if (s.power) {
    const round2 = (v) => Math.round(v * 100) / 100;
    p.push(composite ? `物攻 ×${round2(s.power * 0.6)} + 魔攻 ×${round2(s.power * 0.4)}` : `${s.element === "magic" ? "魔攻" : "物攻"} ×${s.power}`);
  }
  if (s.crit) p.push("暴击 +" + Math.round(s.crit * 100) + "%");
  if (s.guard) p.push("减伤 " + Math.round(s.guard * 100) + "%");
  if (s.weaken) p.push("削敌攻 " + Math.round(s.weaken * 100) + "%");
  if (s.first) p.push("首回合 +" + Math.round(s.first * 100) + "%");
  if (s.pierce) p.push("破防 " + Math.round(s.pierce * 100) + "%");
  if (s.heal) p.push("每场胜利回血 " + s.heal);
  if (s.flee) p.push("少遇敌 " + Math.round(s.flee * 100) + "%");
  if (s.rare) p.push("稀有素材 +" + Math.round(s.rare * 100) + "%");
  if (s.extra) p.push("多带一件 " + Math.round(s.extra * 100) + "%");
  if (s.bonus) p.push("炼金品质 +" + s.bonus);
  // 2026-11-19 任务包 8：「驾驶精通」给的是 duration 0.95，直接印 95% 会让人以为
  // 出行时间变长了。低于 1 的一律写成省了多少。
  if (s.duration) {
    const pct = Math.round((s.duration - 1) * 100);
    p.push("出行时长 " + (pct > 0 ? "+" : "") + pct + "%");
  }
  if (s.mood) p.push("心情 +" + s.mood);
  // 2026-11-19 任务包 8：四条生活系通道各自说清楚「学完到底改了什么」——
  // 不然面板上只写「料理精通」四个字，玩家不知道它挂在哪。
  if (s.mealMood) p.push("旅社吃饭多回心情 +" + s.mealMood);
  if (s.restMood) p.push("旅社歇着多回心情 +" + s.restMood);
  if (s.materialSave) p.push("开锅省料 " + Math.round(s.materialSave * 100) + "%");
  if (s.sellBonus) p.push("卖价 +" + Math.round(s.sellBonus * 100) + "%");
  if (s.atk) p.push("物攻 +" + s.atk);
  if (s.mag) p.push("魔攻 +" + s.mag);
  if (s.def) p.push("物防 +" + s.def);
  if (s.mdef) p.push("魔防 +" + s.mdef);
  if (s.spd) p.push("速度 +" + s.spd);
  // 2026-11-18 用户 m07519：「辅助技能你都没给效果，辅助可以直接给属性加成(被动)」
  // ⇒ 生成器给 49 条辅助技能补了 hp/mp/sp/mpRegen 这类永久属性，
  //   这里必须一并说出来，否则面板上看不到「学会了到底加什么」。
  if (s.hp) p.push("血量 +" + s.hp);
  if (s.mp) p.push("魔力 +" + s.mp);
  if (s.sp) p.push("体力 +" + s.sp);
  if (s.mpRegen) p.push("每回合回蓝 +" + Math.round(s.mpRegen * 100) + "%");
  if (s.spRegen) p.push("每回合回体力 +" + Math.round(s.spRegen * 100) + "%");
  // 2026-11-25 用户 m14742「1、这个回复取消」：攻击技的「呼吸回蓝/回体力」已撤
  //（155 条卡面都挂同一句、又只取最大值，刷屏且误导）。这里保留判断是为了兼容
  // 老存档里 field 仍存在的技能 —— 生成器那边 BASE_REGEN 已全 0，新表不会再写。
  const bm = Math.round((s.baseMpRegen || 0) * 100);
  const bs = Math.round((s.baseSpRegen || 0) * 100);
  if (bm && bs && bm === bs) p.push(`习得后每回合回 魔力/体力 +${bm}%`);
  else {
    if (bm) p.push("习得后每回合回蓝 +" + bm + "%");
    if (bs) p.push("习得后每回合回体力 +" + bs + "%");
  }
  // ── 2026-11-20 用户 m07185 备注里那批新机制的说明 ──────────────
  // 备注本身**不进**描述（用户明说「备注只是说明，不要放到技能描述中」），
  // 这里写的全是「这一招实际会做什么」，由字段驱动。
  if (s.firstStrike) p.push("首回合多打一下");
  // 2026-11-25 用户 m14657：电光一闪从「学会后每次攻击都追加」改成「只有放这一招时才追加」，
  // 措辞跟着改，否则卡面还在说「每次攻击」（会误导成被动）。
  if (s.chase) p.push("这一击追加 " + Math.round(s.chase * 100) + "% 伤害");
  if (s.rndMagic) p.push("每次攻击附带 " + Math.round(s.rndMagic * 100) + "% 随机元素伤害");
  if (s.ignoreDef) p.push("无视防御");
  if (s.atkPct) p.push("物攻 " + (s.atkPct > 0 ? "+" : "") + Math.round(s.atkPct * 100) + "%");
  if (s.defPct) p.push("物防 " + (s.defPct > 0 ? "+" : "") + Math.round(s.defPct * 100) + "%");
  if (s.seriesBoost && s.seriesBoost.length) {
    p.push(s.seriesBoost.join("/") + "系伤害 +" + Math.round((s.seriesBoostV || 0.2) * 100) + "%");
  }
  // 2026-11-25（用户「燃烧可以改成被动，比如任意火焰魔法都可以点燃目标…冰系减速，雷系麻痹，
  // 风系加速，地系降防」）：魔法攻击技命中后按系挂状态。
  // ⚠️ 这几句必须和 combat.mjs 里的数值**同源**，改一处要改两处（那边是唯一真值）。
  // 2026-11-25 用户 m14708 拍板：只保留烈焰的灼烧，其余四系特效不要了。
  if (s.kind === "attack" && s.element === "magic") {
    // ⚠️ attr 里有别名（「暴风」「毒液」），对不上时回退 srcCat。
    //    这行必须和 combat.mjs 挂状态那段用同样的判定，否则描述说会点燃、实际不会。
    const attrFirst2 = String(s.attr || "").split("·")[0].trim();
    const seriesFirst = attrFirst2 === "烈焰" ? "烈焰" : String(s.srcCat || "").trim();
    if (seriesFirst === "烈焰") p.push("命中后点燃：下 3 回合各烧掉这一击 8% 的伤害");
  }
  if (s.needSeries) p.push("需同阶" + s.needSeries + "魔法");
  // 2026-11-17 用户 m03738/m03745：括号里的属性会对「扣哪条资源」产生影响 ——
  // 「战技·星辰」这种双属性是 SP 和 MP 一起扣，面板得写出来，不然看不明白为什么蓝掉得这么快。
  // 职业精通那 11 条的 attr 是「采集」「炼金」，那不是战斗属性（不决定扣蓝扣体力），
  // 写进括号会被当成「放这个技能要耗魔力」，所以这类不补括号。
  const attrText = attrRaw;
  // 2026-11-20 用户 m09721「描述部分，没有写具体消耗多少体力多少魔力」
  // ⇒ 直接问 vitals.mjs 要真实消耗，和战斗里扣的那一份同源。
  const c = costVitals(s);
  if (c.sp > 0 && c.mp > 0) p.push("消耗 体力 " + c.sp + " + 魔力 " + c.mp);
  else if (c.sp > 0) p.push("消耗 体力 " + c.sp);
  else if (c.mp > 0) p.push("消耗 魔力 " + c.mp);
  if (attrText && PROFICIENCY_ATTRS.has(attrText)) return p.join(" · ");
  if (attrText) p.push("（" + attrText + "）");
  return p.join(" · ");
}

// 装备品类（2026-11-08 用户 m07080：主手是武器、手部是手套，工具和饰品各两格）
// 2026-11-17 用户 m03116 第 1 条：tool 两格撤掉（采集工具搬去工具栏），
// 换成三格「炼金装备」—— 使用类，爆弹/强酸/魔法炮这种，战斗里每场各限一次。
export const GEAR_KIND_LABEL = {
  hand: "主手",
  offhand: "副手",
  head: "头部",
  gloves: "手部",
  charm: "护甲",
  waist: "腰部",
  foot: "脚部",
  tool: "采集工具",
  trinket: "饰品",
  alchemy: "炼金装备",
};

// 把 effect 对象说成人话。配方卡、成品卡、简介页都用它，别各写一套。
// score 可选：传了成品分数，属性就用「品质缩放后的实际生效值」，
// 不传（配方卡、还没做出来的东西）就按标称值显示。
export function describeEffect(effect, score) {
  const nominal = effect || {};
  const e =
    typeof score === "number" ? scaleEffectForQuality(nominal, score) : nominal;
  // 2026-11-19 用户 m02553 第 4 条：工具加成按活计分开之后，文案也得说清是哪一种活计，
  // 不然「稀有素材 +12%」在用户眼里还是跟以前一样看不出区别。
  // 2026-11-25 用户 m16179：「效果：钓鱼稀有素材+7% / 钓鱼额外素材+17%」
  // ⇒ 活计名**提到前面当定语**，不再用「（只在钓鱼时）」这种括号尾巴。
  const JOB_LABEL = { mining: "采矿", herb: "采药", fishing: "钓鱼" };
  const jobPrefix = e.job ? JOB_LABEL[e.job] || e.job : "";
  if (e.slot) {
    const parts = ["装备在" + (GEAR_KIND_LABEL[e.slot] || e.slot)];
    if (e.rare) {
      const rp = Math.round(e.rare * 100);
      parts.push(`${jobPrefix}稀有素材 ${rp > 0 ? "+" : ""}${rp}%`);
    }
    if (e.duration) {
      const pct = Math.round(e.duration * 100);
      parts.push("出行时长 " + (pct > 0 ? "+" : "") + pct + "%");
    }
    if (e.energy) {
      const pct = Math.round(Math.abs(e.energy) * 100);
      parts.push(e.energy > 0 ? "精力消耗 -" + pct + "%" : "精力消耗 +" + pct + "%");
    }
    // 2026-11-09 用户 m12050：储物箱上限根本没边，+20 格毫无意义，
    // 改成「每趟有 X 概率多带回来一件」，肉眼可见。
    // 2026-11-25 用户 m16179：简写成「钓鱼额外素材 +17%」。
    if (e.extra) {
      const ep = Math.round(e.extra * 100);
      parts.push(`${jobPrefix}额外素材 ${ep > 0 ? "+" : ""}${ep}%`);
    }
    if (e.crit) parts.push("暴击 +" + Math.round(e.crit * 100) + "%");
    if (e.bonus) parts.push("炼金品质 +" + e.bonus);
    if (e.night) parts.push("夜里也看得清路");
    // 2026-11-24 描述审计（docs/描述审计报告.md 第 11 行）：`spd` 这类字段可以是负数
    // （四叶草斧、魔女土系十号都带 -10 速度），原来用 "速度 +" + e.spd 会拼出
    // 「速度 +-10」。统一走 signed()：正数「+N」、负数「-N」、零不出现。
    // 2026-11-25 用户 m16179 给了新模板：「效果：魔攻+1 / 魔防+1 / 速度+6」——
    // 每一条**各占一行**（前端按 ` · ` 拆行，所以这里一条就是一个 part，
    // 不能再 join(" ") 挤成一行），而且数字紧贴词、中间不留空格。
    const signed = (v) => (v < 0 ? "-" + Math.abs(v) : "+" + v);
    if (e.hp) parts.push("血量" + signed(e.hp));
    if (e.atk) parts.push("物攻" + signed(e.atk));
    if (e.mag) parts.push("魔攻" + signed(e.mag));
    if (e.def) parts.push("物防" + signed(e.def));
    if (e.mdef) parts.push("魔防" + signed(e.mdef));
    if (e.spd) parts.push("速度" + signed(e.spd));
    // 2026-12-26 恶搞饰品：种族克制 + 整场百分比增减（由字段生成，desc 不写数字）。
    if (e.vsFamily && typeof e.vsFamily === "object") {
      for (const [fam, v] of Object.entries(e.vsFamily)) {
        if (Number(v)) parts.push(`对${fam}伤害 +${Math.round(Number(v) * 100)}%`);
      }
    }
    if (e.atkPct) parts.push("物攻" + signed(Math.round(e.atkPct * 100)) + "%");
    if (e.defPct) parts.push("物防" + signed(Math.round(e.defPct * 100)) + "%");
    if (e.matBoost && typeof e.matBoost === "object") {
      for (const [mid, v] of Object.entries(e.matBoost)) {
        if (Number(v)) {
          const nm = mid === "all" ? "全部素材" : material(mid)?.[1] || mid;
          parts.push(`${nm}获取率 +${Math.round(Number(v) * 100)}%`);
        }
      }
    }
    // 2026-11-24 描述审计（docs/描述审计报告.md 第 3 条）：146 件赋色装备带着
    // `attr` + `attrBoost`（四叶草 77 + 魔女 69 的赋色后缀），但 describeEffect
    // 从来没把它们写进卡面 —— 加成数字只藏在手写的 desc 里，四叶草那 77 条还只写
    // 「比平常狠两成」不写数。规范第三节第 1、3 条要求「由字段生成、区间写全」，
    // 所以在这里统一由字段拼，desc 只留文学描写。
    if (e.attr) parts.push(`${e.attr}系伤害 +${Math.round(Number(e.attrBoost || 0) * 100)}%`);
    // 2026-11-17 用户 m03116 第 1 条：炼金装备是「使用类」的，得让人一眼看出
    // 它是战斗里手动放的一手，而不是被动加成。
    if (e.damageMax > 0) parts.unshift(`伤害 ${e.damageMin}~${e.damageMax}`);
    // 2026-11-24 用户 m03027：专属武器的技能补偿挂在 effect.skillScale 上（普通武器吃全局 0.15，不写出来，
    // 省得一百多张普通武器卡上都挂一句）。专属的写出来，玩家才看得出「这把刀放技能也疼」是它独有的。
    if (e.slot === "hand" && e.damageMax > 0 && Number(e.skillScale) > 0) {
      parts.push(`技能额外吃区间 ×${Number(e.skillScale).toFixed(2)}`);
    }
    if (e.slot === "alchemy") {
      const damageText = e.damageMax > 0 ? `${e.damageMin}~${e.damageMax}${e.magScale ? ` + 魔攻×${e.magScale}` : ` + 物攻×${e.atkScale || 0}`}` : `×${e.power || 1}`;
      // 2026-11-23 用户 m11081 补的三种新用法：吸魔 / 结界 / 净化。
      const USE_LABEL = {
        burst: "爆炸",
        corrode: "腐蚀",
        cannon: "炮击",
        heal: "治疗",
        drain: "吸魔",
        barrier: "结界",
        purge: "净化",
      };
      if (e.use === "drain") {
        parts.push(
          `战斗里放一次 吸魔（${damageText}，回 ${Math.round((e.drainMp || 0) * 100)}% 魔力，整趟一次）`,
        );
      } else if (e.use === "barrier") {
        parts.push(
          `战斗里放一次 结界（这只怪受到的伤害 -${Math.round((e.guard || 0) * 100)}%，整趟一次）`,
        );
      } else if (e.use === "purge") {
        parts.push(
          `战斗里放一次 净化（回 ${Math.round((e.heal || 0) * 100)}% 血量 + ${e.restoreMp || 0} 点魔力，整趟一次）`,
        );
      } else if (e.heal) {
        // 2026-11-22 用户 m06337：治疗结晶这一类是「回血」，不打伤害。
        parts.push(
          `战斗里放一次 治疗（回 ${Math.round(e.heal * 100)}% 血量，整趟一次，不耗体力魔力）`,
        );
      } else {
        parts.push(
          `战斗里放一次 ${USE_LABEL[e.use] || "使用"}（${damageText}，整趟一次，不耗体力魔力）`,
        );
      }
      if (e.pierce) parts.push("无视 " + Math.round(e.pierce * 100) + "% 防御");
      if (e.weaken) parts.push("削弱 " + Math.round(e.weaken * 100) + "%");
    }
    const sk = skill(e.skill);
    if (sk) parts.push("穿着能用「" + sk.label + "」");
    return parts.join(" · ");
  }
  if (e.learn) {
    const sk = skill(e.learn);
    // 用户 m2862：「没有学会的技能是看不到属性加成的，显示一下，另外对应的未学会的
    // 配方也是」—— 技能卷轴原来只说「学会「X」」，看不出学了之后加什么。
    // 这里把 describeSkill 的加成一并挂上，配方架、训练页、简介栏都复用这一句。
    const gain = describeSkill(e.learn);
    return (
      "学会「" +
      (sk ? sk.label : e.learn) +
      "」，以后不穿装备也能用" +
      (gain ? " · " + gain : "")
    );
  }
  const parts = [];
  if (e.type === "component") {
    const name = { handle: "武器把手", blade: "刃部", focus: "法器核心", gem: "元素宝石", frame: "机框", alloy: "合金片" }[e.component] || "共享部件";
    // 2026-11-24 修 ingot→part 断链后，部件的锭需求从槽位挪到 effect.ingotPart，
    // 这句话里必须补上「要几块什么锭」，否则卡面上看不出它还得先炼一块锭。
    const ingotNeed = e.ingotPart
      ? ` · 需「${recipe(e.ingotPart)?.[1] || e.ingotPart}」×${e.ingotPartCount || 1}`
      : "";
    return `${name} · ${e.componentTier || 1} 阶 · 用于多部件制作${e.color ? " · 决定元素颜色" : ""}${ingotNeed}`;
  }
  // 2026-11-23 用户 m11771 的金属锭：不穿不喝，就是一块能用的料。
  // 2026-12-27 用户拍板：金属锭归「素材」显示，并且中间产物不能售卖 —— 文案同步改掉「能卖钱」。
  if (e.ingot) parts.push("铸好的金属锭，可制作共享部件与装备");
  // 2026-12-23：恶搞药剂/食物会写负数效果，原来「回 -35 点饱食」读不通，
  // 统一按符号拼：正数仍是「回 N 点X」，负数写成「X -N」。
  const statText = (v, unit) => (v < 0 ? `${unit} ${v}` : `回 ${v} 点${unit}`);
  if (e.hunger) parts.push(statText(e.hunger, "饱食"));
  if (e.energy) parts.push(statText(e.energy, "精力"));
  if (e.mood) parts.push(e.mood < 0 ? "心情 " + e.mood : "心情 +" + e.mood);
  if (e.hp) parts.push("回 " + e.hp + " 点生命");
  if (e.mp) parts.push("回 " + e.mp + " 点魔力");
  if (e.sp) parts.push("回 " + e.sp + " 点体力");
  // 2026-12-31：文案跟着真实效果走——有 buff 时由下面 buff 段自己说明加减（负数不再先说「能多带回」）；
  //   只有不带 buff 的纯类型才用类型兜底句。arcane 兜底句改成「这张卷轴里封着一层增益」，不再误导成魔导攻击术。
  if (e.type === "gather" && !e.buff) parts.push("下一趟能多带回一件");
  if (e.type === "luck" && !e.buff) parts.push("下一趟运气好一点");
  if (e.type === "home") parts.push("撕开就能直接回家");
  // 2026-11-22 用户 m06337 拆出的五列里新增的两类：
  //   ① type:"ink"   —— 写卷轴用的材料，不能喝
  //   ② type:"magic"/"arcane" —— 封印类卷轴
  if (e.type === "ink") parts.push("写卷轴用的墨水，不能喝");
  if (e.type === "magic" && !e.spell) parts.push("封着一手魔法，撕开就能放出来");
  if (e.type === "arcane" && !e.spell && !e.buff) parts.push("封着一层魔导增益");
  // 2026-11-23 用户 m11081：卷轴原来只到上面那行为止 —— type 写完就没了，
  if (e.type === "magic" && e.spell) parts.push("封着一手魔法");
  if (e.type === "arcane" && e.buff) parts.push("魔导纸面上的增益");
  // 面板上看不出「撕开到底会发生什么」。spell 是封着的战术（战斗里当一手用），
  // buff 是挂若干趟采集增益。
  if (e.spell && typeof e.spell === "object" && (e.spell.damageMin || e.spell.damageMax || e.spell.heal || e.spell.guard)) {
    const sp = e.spell;
    const label =
      sp.use === "heal"
        ? `回 ${Math.round((sp.heal || 0) * 100)}% 血量`
        : sp.use === "barrier"
          ? `这场减伤 ${Math.round((sp.guard || 0) * 100)}%`
          : `${sp.use === "cannon" ? "炮击" : "爆炸"} ${sp.damageMin || 0}~${sp.damageMax || 0} + 魔攻×${sp.magScale || 0}`;
    parts.push(`战斗里撕开就能用：${label}（整趟一次，耗一整回合）`);
  }
  if (e.buff && typeof e.buff === "object") {
    const NAME = {
      atkPct: "物攻",
      magPct: "魔攻",
      defPct: "物防",
      mdefPct: "魔防",
      pierce: "破防",
      guard: "减伤",
      extra: "多带一件",
      rare: "稀有素材",
      rndMagic: "随机魔法",
      first: "先手",
      flee: "脱身",
      energy: "省精力",
    };
    const bits = Object.entries(e.buff)
      .filter(([, v]) => Number(v))
      .map(([k, v]) => `${NAME[k] || k} ${v > 0 ? "+" : ""}${Math.round(Number(v) * 100)}%`);
    if (bits.length) {
      const dur = e.battles
        ? `持续 ${e.battles} 场战斗`
        : e.trips
          ? `持续 ${e.trips} 趟出门`
          : "下一场生效";
      parts.push(`${bits.join(" ")}（${dur}）`);
    }
  }
  if (!parts.length) parts.push("摆着好看，别的没什么用");
  return parts.join(" · ");
}

// 每日商会委托：按北京日从「已学会配方」里挑几单（用 sha 排序保证当天稳定）。
// 用户 m06987：「每日委托要多条」—— 原来一天只有 1 单，做一次就没事干了。
// 三单按难度递减给钱：第一单 ×3、第二单 ×2.5、第三单 ×2。
export const DAILY_COMMISSIONS = 3;

// 用户 m02685：「每日委托和周委托不能出现超过当前等级的任务」。
// 所以这两个函数都吃一个 maxTier：等级不够的配方不进池子。
// 池子被过滤到空时（低等级的极端情况）退回不过滤，宁可给一单也别让人没活干。
function commissionPool(known, maxTier) {
  const all = (known || []).filter((id) => recipe(id));
  const ok = all.filter((id) => recipeTier(id) <= maxTier);
  return ok.length ? ok : all;
}

// 每城委托「按照城市附近特产」（用户 m03131）：把该城能去的采集点掉落表里的
// 素材名收成一个集合，用来把「本地才有的活」排到前面。
// 用采集点的中文标签（草/水/矿…）匹配配方的槽位名 —— 配方本来就是按标签要料的。
export function nearbyMaterials(cityId) {
  const ids = new Set();
  const area = AREA_MAPS[cityId];
  const spots = area ? area.spots.map((s) => s.id) : [];
  for (const spot of spots) {
    const place = PLACES.find((p) => p.id === spot);
    if (!place) continue;
    for (const [id] of lootTableOf(place)) ids.add(id);
  }
  // 换成本地素材带得动的「品类标签」，再比对配方槽位。
  const tags = new Set();
  for (const id of ids) {
    const m = material(id);
    for (const t of m?.[4] || []) tags.add(t);
  }
  return {
    has(id) {
      const r = recipe(id);
      if (!r) return false;
      const slots = r[3] || [];
      return slots.some(([name]) => tags.has(name));
    },
    tags,
    ids,
  };
}

export function commissionListFor(
  day,
  known,
  maxTier = MAX_TIER,
  city = "",
  source = null,
) {
  const pool = commissionPool(known, maxTier);
  if (!pool.length) return [];
  // 每城独立委托（用户 m03131）：「每个城市的委托是独立的，每天也不一样（按照城市附近特产）」。
  // 做法：把城市并进排序盐 —— 同一张配方在萨林和霜脊关会排到不同名次，
  // 于是各城的单子自然不同；再按「该城附近能采到的料」排个序，让委托看着像本地的活。
  const salt = "commission:" + day + (city ? "|" + city : "");
  const localIds = city ? nearbyMaterials(city) : null;
  const sorted = [...pool]
    .sort((a, b) => {
      if (localIds) {
        const la = localIds.has(a) ? 0 : 1;
        const lb = localIds.has(b) ? 0 : 1;
        if (la !== lb) return la - lb;
      }
      return createHash("sha256")
        .update(salt + a)
        .digest("hex")
        .localeCompare(createHash("sha256").update(salt + b).digest("hex"));
    });
  const n = Math.min(DAILY_COMMISSIONS, sorted.length);
  const out = [];
  // 2026-11-09 用户 m12050：限量素材也从委托里出。每天第一单（最贵那单）
  // 额外搭一份「采集地采不到」的素材，按日期稳定，不会刷新变。
  // 用户 m13588「种子可以在…委托…获得」：第二单搭一包种子（隔天换品种）。
  const limSorted = [...LIMITED_MATERIALS].sort((a, b) =>
    createHash("sha256")
      .update("comlim:" + day + a)
      .digest("hex")
      .localeCompare(
        createHash("sha256").update("comlim:" + day + b).digest("hex"),
      ),
  );
  // 用户 m04863：「委托就不要配方了，换成给成品或者素材，目前配方数量不够那么多用」
  // ⇒ 原来第一单会搭一张图纸（blueprintRewardFor），现在改成搭一件**成品**：
  //   按 天 + 城 洗牌挑一件同阶能炼的东西，炼成「优良」品质直接放进库房。
  //   不限于「已学会」的配方 —— 库里只有三张药方时也能拿到一件像样的装备。
  //   任务专属（quest）/ 成就专属（achievement）与部件（part_）一律不搭：
  //   那些是「只能靠任务/成就拿」的东西，白送就把话推翻了。
  const takenIds = new Set(sorted.slice(0, n));
  const goodPool = RECIPES.filter(
    ([id, , category]) =>
      category !== "part" &&
      !id.startsWith("part_") &&
      !takenIds.has(id) &&
      recipeTier(id) <= maxTier &&
      (!source ||
        (source[id]?.source !== "quest" &&
          source[id]?.source !== "achievement" &&
          source[id]?.source !== "credit" &&
          !recipe(id)?.[5]?.achievementOnly &&
          !recipe(id)?.[5]?.creditOnly)),
  );
  const goodSorted = [...goodPool].sort((a, b) =>
    createHash("sha256")
      .update("commgood:" + day + (city ? "|" + city : "") + a[0])
      .digest("hex")
      .localeCompare(
        createHash("sha256")
          .update("commgood:" + day + (city ? "|" + city : "") + b[0])
          .digest("hex"),
      ),
  );
  const goodId = goodSorted[0]?.[0] || "";
  for (let i = 0; i < n; i++) {
    const id = sorted[i];
    const mult = i === 0 ? 3 : i === 1 ? 2.5 : 2;
    const bonusId = limSorted[i % limSorted.length];
    const giveGood = i === 0 && goodId;
    out.push({
      index: i,
      id: `${city ? city + "@" : ""}${day}#${i}`,
      city: city || null,
      recipeId: id,
      reward: Math.round(recipe(id)[4] * mult),
      bonusMaterial: bonusId,
      bonusLabel: material(bonusId)?.[1] || "",
      // 用户 m04863：第一单另搭一件成品（优良），不再给图纸。
      bonusGood: giveGood ? goodId : "",
      bonusGoodLabel: giveGood ? recipe(goodId)?.[1] || "" : "",
    });
  }
  return out;
}

// 老接口：只取第一单（历史回填、别处兼容还用它）。
export function commissionFor(day, known, maxTier = MAX_TIER) {
  return commissionListFor(day, known, maxTier)[0] || null;
}

// 周委托：一周一单，比每日难得多 —— 要交三件、而且品质得在「优良」以上。
// 用户 m06987：「周委托加难」；m14499 拍板选 B（再加一档难）。
// 奖励跟着涨（×18），否则三件的成本压不住，没人愿意做。
// weekKey 用北京时间的 ISO 周（如 2026-W46），跨周自动换。
export const WEEKLY_NEED_COUNT = 3;
// 必须和「优良」档的下限对齐：面板写「品质优良以上」，那 score≥60 的就必须都算数。
// 2026-11-09 鱼鱼反馈「明明有 3 个优良品质为啥不能交任务」——
// 原来这里写死 70，把 61~69 分的优良品判成不够格，玩家按标签数必然数错。
// 宁可要难，也不能让文案和判据两套标准；难度靠「要 3 件」撑着。
export const WEEKLY_NEED_SCORE = QUALITY_TIERS.find((q) => q.key === "good").min;
export function weekKeyOf(now) {
  const bj = new Date(now + 28800000);
  const d = new Date(
    Date.UTC(bj.getUTCFullYear(), bj.getUTCMonth(), bj.getUTCDate()),
  );
  const dayNum = (d.getUTCDay() + 6) % 7; // 周一 = 0
  d.setUTCDate(d.getUTCDate() - dayNum + 3); // 挪到本周四
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const week =
    1 + Math.round((d - firstThursday) / 86400000 / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export function weeklyCommissionFor(
  weekKey,
  known,
  maxTier = MAX_TIER,
  city = "",
  skills = [],
  battleTier = MAX_TIER,
) {
  const pool = commissionPool(known, maxTier);
  if (!pool.length) return null;
  // 每周委托也按城分开（用户 m15791「每个城镇的工会贩卖物品和每日每周任务不一样」）：
  // 盐里带上 city，同一周在萨林和霜脊关排出来的就是不同那张。
  const salt = "weekly:" + weekKey + (city ? "|" + city : "");
  const localIds = city ? nearbyMaterials(city) : null;
  const sorted = [...pool]
    .sort((a, b) => {
      if (localIds) {
        const la = localIds.has(a) ? 0 : 1;
        const lb = localIds.has(b) ? 0 : 1;
        if (la !== lb) return la - lb;
      }
      return createHash("sha256")
        .update(salt + a)
        .digest("hex")
        .localeCompare(createHash("sha256").update(salt + b).digest("hex"));
    });
  // 取「按城错开」的那一个：五座城固定按序各占池子的一段，
  // 保证同一周三座城里不会撞成同一张（用户 m15791「每个城镇的…每日每周任务不一样」）。
  const order = [
    "salin",
    "frostgate",
    "mirror",
    "hollow",
    "redcliff",
    // 用户 m04249 新加的三城（2026-11-13）：加进来才能各占一段，不跟老五城撞同一张。
    "mosstone",
    "amberhold2",
    "deercreek",
  ];
  const idx = Math.max(0, order.indexOf(city || ""));
  const step = Math.max(1, Math.floor(sorted.length / order.length));
  const id = sorted[(sorted.length - 1 - idx * step + sorted.length * 2) % sorted.length];
  return {
    city: city || null,
    recipeId: id,
    reward: Math.round(recipe(id)[4] * 18),
    need: WEEKLY_NEED_COUNT,
    minScore: WEEKLY_NEED_SCORE,
    // 2026-11-13 用户 m00440：「把技能练成取消掉，直接改成售卖图纸或者任务给（周长才给）」
    // ⇒ 周委托除了金币，再带一个还没学会的技能（战斗阶够得着的最低那批里挑一个）。
    //   没有可给的（全学会了 / 战斗阶不够）就返回空串，这一周只给钱。
    // 技能只从技能树用技能点学习；旧函数仅保留给迁移兼容，不再发技能。
    skillId: "",
  };
}

// 周委托附带的技能奖励（2026-11-13 用户 m01589 拍板第 3 条：
// 「只有周长送，一阶只送一阶，随机送，不一定每个都有」）。
//   ① 只送「和一阶对等」的：技能阶 == 当前战斗阶，不越阶也不拿一阶凑数；
//   ② 随机：仍用 sha256 盐排序，但**先掷一次概率**决定这周到底有没有；
//   ③ 不一定每个都有：命中率 55%，空手的时候面板就不显示这一栏。
// 同一套盐保证「面板看到的」和「交货真拿到的」是同一个结果，不会打架。
const WEEKLY_SKILL_CHANCE = 0.55;
export function weeklySkillReward(weekKey, city = "", skills = [], battleTier = MAX_TIER) {
  const tier = Math.max(1, Math.min(MAX_TIER, Math.floor(battleTier) || 1));
  // 四阶没有技能（SKILL_TIER 最高只到 3），这时往下找一档，
  // 免得 31 级往上的人永远领不到东西 —— 但绝不往上越阶。
  let useTier = tier;
  let pool = [];
  while (useTier >= 1 && !pool.length) {
    pool = Object.keys(SKILLS).filter(
      // 职业精通那 11 条不进周委托奖励池（同上：只能花炼金点点）
      (id) => !skills.includes(id) && skillTier(id) === useTier && !PROFICIENCY_SET.has(id),
    );
    if (!pool.length) useTier -= 1;
  }
  if (!pool.length) return "";
  const salt = "weeklySkill:" + weekKey + (city ? "|" + city : "");
  const h = (s) => createHash("sha256").update(salt + s).digest("hex");
  // 先决定「这周送不送」：拿一个不在池里的占位串掷，避免和选技能的那次排序共用一个哈希。
  const roll = parseInt(h("#roll").slice(0, 8), 16) / 0xffffffff;
  if (roll >= WEEKLY_SKILL_CHANCE) return "";
  const sorted = [...pool].sort((a, b) => h(a).localeCompare(h(b)));
  return sorted[0];
}

// ── 冒险者工会的小卖部 ────────────────────────────────
// 每天换一批货（按 sha 稳定）。四种：技能书 / 新配方 / 素材（3 个一包）/ 成品装备。
// 用户要求「留接口做商店」——以后要加别的品类，往这里加一条 kind 就行。
// 用户 m15791「每个城镇的工会贩卖物品…不一样」：盐里带 city 之后各城货单不同；
// 素材那一格再优先挑「这座城附近采得到的」，让摊子看着像本地产的。
const shopRank = (day, tag, city = "") =>
  createHash("sha256")
    .update("shop:" + day + ":" + (city ? city + ":" : "") + tag)
    .digest("hex");

// ── 随机打折（用户 m03217：「商店可以随机打折这样更有意思」）──────────
// 折扣同样由 sha 派生，盐前缀用 discount:，所以：
//   · 同一天、同一座城、同一件货的折扣是固定的 —— 关掉弹窗再打开不会变价；
//   · 换天 / 换城自动重摇，不用存库，也不会有"刷新页面对比价格"的漏洞。
// 命中率 35%，力度一成到四成；折后价至少 1 枚（免费送东西会破坏经济）。
const DISCOUNT_CHANCE = 0.35;
function discountOf(day, tag, city = "") {
  const h = createHash("sha256")
    .update("discount:" + day + ":" + (city ? city + ":" : "") + tag)
    .digest("hex");
  const roll = parseInt(h.slice(0, 4), 16) / 0xffff;
  if (roll >= DISCOUNT_CHANCE) return 0;
  const span = parseInt(h.slice(4, 8), 16) / 0xffff;
  return 0.1 + span * 0.3; // 10% ~ 40%
}

// 给货单逐件盖折扣戳。只写三个字段，前端有 origPrice 就打折线价。
// buyItem / buyRecipe / stall 全部读 it.price，所以扣钱那一侧一行都不用改。
function applyDiscount(items, day, city, tagOf) {
  for (const it of items) {
    const rate = discountOf(day, tagOf(it), city);
    if (!rate) continue;
    const orig = it.price;
    const next = Math.max(1, Math.round(orig * (1 - rate)));
    if (next >= orig) continue;
    it.origPrice = orig;
    it.price = next;
    it.discount = Math.round(rate * 100);
  }
  return items;
}

// 用户 m18422：「不能售卖或者任务给高于当前炼金或者战斗阶级的」。
// 判定口径：技能卷轴归战斗阶管（recipeTier 内部也按 skillTier 算），其余归炼金阶。
// 货架、委托、周委托三处共用这一个函数，免得各写一份又跑偏。
// ⇒ 货架只摆当前够得着的（想看目标去配方架，134 张全列着、锁着标「需要 Lv.11」）；
//   buy() 里另有一道闸做双保险 —— 万一货单哪天被别处改宽了，也买不走。
export function withinTier(id, category, alchemyTier = MAX_TIER, _battleTier = MAX_TIER) {
  // 2026-11-13 用户 m00440：已无 skill 类配方（技能不再走配方/卷轴），
  // 所有配方一律归炼金阶管，battleTier 参数留着只是为了不破坏既有调用签名。
  return recipeTier(id) <= alchemyTier;
}

// 用户 m18422「你需要再任务给图纸奖励」+「任务奖励不能超过不然会直接学会」。
// 图纸 = 一张还没学会的配方。
// 阶位上限硬绑当前炼金阶：低等级只会拿到一阶图纸，不会白送二阶。
// 池子被过滤空了就返回空串，宁可这单不搭，也不给越阶的。
// 2026-11-19 用户 m00188「根据上面的计划开工」（任务包 4 · 配方来源隔离）：
// 池子原来只按「没学过 + 阶位够」筛，于是三种来源混成一锅：
//   · tree  炼金技能树里的（该花炼金点学，或者花金币在小卖部买）
//   · shop  配方小铺摆的装饰类
//   · quest 四叶草 / 魔女武装 / 少数装饰（只能靠任务给）
// 图纸奖励本身是一种「任务给」，所以 quest 可以抽到（allowQuest 默认 true）；
// 但 tree 不能抽 —— 否则「点满技能树才有的配方」被日常委托白送，
// 炼金点那套经济当场失效。source 不传时保持旧行为，老探针/老调用不受影响。
export function blueprintRewardFor(
  seed,
  known = [],
  maxTier = MAX_TIER,
  { source = null, allowQuest = true } = {},
) {
  const pool = RECIPES.filter(([id]) => {
    if (known.includes(id)) return false;
    if (id.startsWith("part_")) return false;
    if (recipeTier(id) > maxTier) return false;
    if (source) {
      const src = source[id]?.source || "";
      if (src === "tree") return false;
      if (src === "quest" && !allowQuest) return false;
      if (src === "credit" || src === "achievement") return false;
    }
    return true;
  });
  if (!pool.length) return "";
  const sorted = [...pool].sort((a, b) =>
    createHash("sha256")
      .update("blueprint:" + seed + a[0])
      .digest("hex")
      .localeCompare(createHash("sha256").update("blueprint:" + seed + b[0]).digest("hex")),
  );
  return sorted[0][0];
}

// ── 可销售装备清单（2026-11-24 用户 m00417 拍板）────────────────────
// 原话：「我更倾向于做一个可销售清单，因为不可销售的目前是大多数」
// ⇒ 从「黑名单排除」（只排 quest / achievement）改成「白名单放行」：
//    默认一件都不卖，只有列在下面这些 id 里的才允许摆上柜台。
//
// 为什么必须这么改：学徒五件（法杖 / 手套 / 法袍 / 腰带 / 软靴）是技能树
// 一阶的入门奖励，`RECIPE_SOURCE` 里都是 `tree` 源。原来 gearPool 只排
// quest / achievement，于是它们被当成「优良成品」摆在公会小卖部和铁匠铺里
// （用户 18:41 截图举报「学徒手套是技能树点出来的，现在还是有贩卖」）。
//
// 清单口径（手工挑的，不是按 source 自动算）：
//   · 收：日用小件与家什 —— 帽子 / 腰带 / 鞋 / 手套、木剑木盾木杖、
//         藤编篓 / 鱼竿 / 采药镰 / 鹤嘴锄、露营三件、矿工灯。
//         这些东西「杂货铺顺手买一件」说得通，玩家也可以从技能树自己点。
//   · 不收：学徒五件（技能树入门套装，只能自己点）、四叶草 / 鲸鱼 / 魔女
//         三种系列（任务或成就专属）、饰品与炼金器械（不该出现在柜台）。
//   · 想吃更少 / 更多，直接改这一个 Set 就行，两处货架同时生效。
export const SHOP_SELLABLE_GEAR = new Set([
  // —— 一阶日用小件 ——
  "gear_hat", // 草帽
  "gear_hat2", // 花冠
  "gear_belt", // 皮腰带
  "gear_boots", // 旅人靴
  "gear_hideboots", // 兽皮靴
  "gear_gloves", // 采集手套
  "gear_stoneboots", // 河石护腕
  "gear_woodhelm", // 包铁木盔
  // —— 一阶兵器（木质入门） ——
  "gear_woodsword", // 木剑
  "gear_woodstaff", // 木枝法杖
  "gear_woodshield", // 木片盾
  "gear_woodaxe", // 木柄手斧
  // —— 家什（全阶都可卖，铁匠铺与杂货铺都摆） ——
  "gear_basket", // 藤编篓
  "gear_basket2", // 兽皮背篓
  "gear_fishing", // 鱼竿
  "gear_sickle", // 采药镰
  "gear_pick", // 鹤嘴锄
  "gear_camp_tent", // 露营套装
  "gear_camp_ration", // 干粮
  "gear_camp_pot", // 便携式炼金套装
  // —— 二阶 ——
  "gear_dagger", // 骨匕
  "gear_sword", // 铜短剑
  "gear_ironsword", // 铁木长剑
  "gear_iron_axe", // 铁刃战斧
  "gear_compass", // 旅者罗盘
  "gear_lamp", // 矿工灯
  "gear_lantern", // 星辉提灯
  // —— 三阶以上家什 ——
  "gear_starpick", // 星陨镐
  "gear_dragonpick", // 龙角镐
  "gear_dragontool", // 龙骨采集镐
  "gear_phoenix_pick", // 不死鸟镐
  "gear_spirit_quiver", // 灵纹背篓
  "gear_titan_tool", // 泰坦采集镐
]);

export function shopFor(
  day,
  {
    known = [],
    skills = [],
    city = "",
    alchemyTier = MAX_TIER,
    battleTier = MAX_TIER,
    source = null,
    rule = {},
  } = {},
) {
  alchemyTier = Math.min(alchemyTier, Math.max(1, Number(rule.maxTier) || MAX_TIER));
  battleTier = Math.min(battleTier, alchemyTier);
  const countOf = (key, fallback) => rule[key] == null ? fallback : Math.max(0, Number(rule[key]) || 0);
  const items = [];

  // 1) 技能书：还没学会的技能里挑 2 个 —— 只挑战斗阶够得着的
  //    职业精通那 11 条（炼金加成/采集加成）不上货架：它们只能花炼金点在技能树上点，
  //    否则「炼金点的价值」会被 300 金一本的技能书直接买穿（用户 m00516 B-A档）。
  const skillPool = []; // 2026-11-23：技能树是唯一技能来源，商店不再售技能。
  const skillSorted = [...skillPool].sort((a, b) =>
    shopRank(day, a, city).localeCompare(shopRank(day, b, city)),
  );
  for (const id of skillSorted.slice(0, 2)) {
    const s = SKILLS[id];
    items.push({
      id: "book:" + id,
      kind: "skill",
      skillId: id,
      label: `${s.label}·技能书`,
      price: 300 + (s.kind === "attack" ? 80 : 0),
      desc: s.desc,
      icon: skillIcon(id),
    });
  }

  // 2) 新配方：还没学会的配方里挑几张，比自学贵一点（省了来回跑）
  //    用户 m18422：只摆炼金阶够得着的 —— 越阶的让她自己去配方架看「需要 Lv.11」。
  //    用户 m00188 任务包 4：任务专属（quest）不许上小卖部，否则「只能靠委托拿」
  //    这句话就是假的 —— 花钱直接买穿。source 不传时保持旧行为。
  //    用户 m04863 / m05506：柜台的配方格也只在本地那几张装饰小物里挑（见 city.mjs
  //    的 CITY_RECIPE_SHELF），不卖技能树/任务/成就系列里的配方。
  const shopOnly =
    Array.isArray(rule.only) && rule.only.length ? new Set(rule.only) : null;
  const recipePool = RECIPES.filter(
    ([id, , category, , , effect]) =>
      !known.includes(id) &&
      !id.startsWith("part_") &&
      // 2026-12-23 用户 m07736「塔尔艾斯·撕裂战斧 这个是魔女武装吧？肯定不能上架」：
      // 四叶草 / 魔女武装（4~6 阶）是委托专属（source=quest），任何货架都不许摆；
      // 即使调用方没传 source，这里也挡住，避免移植/新调用点漏过滤（移植版真漏过）。
      !/^(witch[456]|clover)_/.test(id) &&
      !effect?.questOnly &&
      // 2026-12-26：学园学分装备不上任何货架（不论调用方有没有传 source）。
      !effect?.creditOnly &&
      withinTier(id, category, alchemyTier, battleTier) &&
      // 2026-12-26：小卖部只卖本城货架（rule.only）上的那几张。原来这里放行了
      // `effect.shopOnly`，结果 30 条恶搞配方（盲盒池）+ 外地药水全都直接摆在
      // 每座城的公会柜台上 —— 盲盒等于白做。shopOnly/randomShop/smithOnly 一律不许走小卖部。
      (!shopOnly || shopOnly.has(id)) &&
      !effect?.shopOnly && !effect?.randomShop && !effect?.smithOnly &&
      (!source || source[id]?.source === "shop" || (source[id]?.source === "tree" && !shopOnly)),
  );
  const recipeSorted = [...recipePool].sort((a, b) =>
    shopRank(day, a[0], city).localeCompare(shopRank(day, b[0], city)),
  );
  const shelfPushedIds = new Set(recipeSorted.slice(0, countOf("recipes", 2)).map((r) => r[0]));
  for (const [id, label, , , base, effect] of recipeSorted.slice(0, countOf("recipes", 2))) {
    items.push({
      id: "recipe:" + id,
      kind: "recipe",
      recipeId: id,
      label: `${label}·配方`,
      price: Math.round((base * RECIPE_LEARN_FACTOR) / 2),
      desc: recipeDesc(id),
      effect,
      icon: `/assets/good-${id}.webp`,
    });
  }
  // 2026-12-31 模型 B「地方小物」独立柜台格：不占原货架 recipe 名额（保护 38 件特产轮换率），
  // 每天从本城两件 localShop 小物里按日签挑一件没学会的摆在柜台上。
  {
    const localIds = (GENCONTENT.cityShelfExtra || {})[city] || [];
    const localPool = RECIPES.filter(([id, , , , , eff]) =>
      localIds.includes(id) && eff?.localShop && !known.includes(id) &&
      withinTier(id, "curio", alchemyTier, battleTier),
    ).sort((a, b) => shopRank(day, "local-curio:" + a[0], city).localeCompare(shopRank(day, "local-curio:" + b[0], city), "en"));
    const lp = localPool[0];
    if (lp && !shelfPushedIds.has(lp[0])) {
      items.push({
        id: "recipe:" + lp[0],
        kind: "recipe",
        recipeId: lp[0],
        label: lp[1] + "·地方配方",
        price: Math.round((lp[4] * RECIPE_LEARN_FACTOR) / 2),
        desc: recipeDesc(lp[0]),
        effect: lp[5],
        localSpecialty: true,
        icon: `/assets/good-${lp[0]}.webp`,
      });
    }
  }

  // 3) 素材：挑 2 种，3 个一包。
  //    用户 m15791「每个城镇的工会贩卖物品…不一样」：先挑"这座城附近采得到的"，
  //    让摊子上摆的东西看着像本地产的；本地产不够两格才回退到全表。
  const localIds = city ? nearbyMaterials(city) : null;
  // 2026-12-23 用户发移植版截图指出「售卖错误」：普通素材这一支原来**没有按阶位过滤**，
  // 一阶柜台上会摆五阶神砂（×3 = 645 金）、六阶永恒之核（×3 = 1860 金）。
  // 配方 / 成品 / 技能书都有闸，只有素材漏了 —— 这里补上（用户 m18422「不能售卖高于当前阶级的」）。
  // 2026-12-30 审计：普通素材这一支之前没排除限量料 —— `LIMITED_MATERIALS` 里那几条
  // 在下面 3b 的限量池里还会再取一次，同一天同一城就出现「同一种素材两条货」。
  const tierOkMats = MATERIALS.filter((m) => (m[2] || 1) <= alchemyTier && !LIMITED_MATERIALS.includes(m[0]));
  const matSorted = [...tierOkMats].sort((a, b) => {
    if (localIds) {
      const la = localIds.has(a[0]) ? 0 : 1;
      const lb = localIds.has(b[0]) ? 0 : 1;
      if (la !== lb) return la - lb;
    }
    return shopRank(day, a[0], city).localeCompare(shopRank(day, b[0], city));
  });
  for (const [id, label, tier, value] of matSorted.slice(0, countOf("materials", 2))) {
    items.push({
      id: "material:" + id,
      kind: "material",
      materialId: id,
      count: 3,
      label: `${label}×3`,
      // 2026-11-13 用户 m00440「第一组你一起改」：原来 `value*tier*6` 是拍脑袋加价，
      // 三件一包卖到 T4 1280 金，比成品还贵，成品自然没人买。
      // 改成「按基础价值平价卖」：一包三件 = value×3，即单价 = 素材自身价值。
      price: Math.max(4, Math.round(value * 3)),
      desc: materialDesc(id),
      icon: `/assets/mat-${id}.webp`,
    });
  }

  // 3b) 限量素材：每天固定上架一种（2026-11-08 用户：「还有部分东西只能商店出售
  //     或者委托，随机事件获取」）。这些在采集地永远采不到，所以贵一点。
  // 2026-12-23 同上：限量料也按阶位过滤 —— 一阶柜台上不该出现三阶深海珊瑚（640 金）。
  // 已核过：一阶配方没有任何一条依赖限量料，所以一阶时这一格空着不会卡住谁。
  const limitedOk = LIMITED_MATERIALS.filter((id) => (material(id)?.[2] || 1) <= alchemyTier);
  const limitedSorted = [...limitedOk].sort((a, b) =>
    shopRank(day, a, city).localeCompare(shopRank(day, b, city)),
  );
  const limId = limitedSorted[0];
  const lim = material(limId);
  if (lim && countOf("limited", 1) > 0) {
    items.push({
      id: "material:" + limId,
      kind: "material",
      materialId: limId,
      count: 1,
      limited: true,
      label: `${lim[1]}×1`,
      // 限量料：单件 = value × 8（比平价贵 8 倍，因为它只能买/委托/事件拿，采不到）
      price: Math.max(20, Math.round(lim[3] * 8)),
      desc: materialDesc(limId),
      icon: `/assets/mat-${limId}.webp`,
    });
  }

  // 4) 成品装备：挑 1 件能直接穿的（做成「优良」品质的成品）
  //    用户 m18422：成品也按炼金阶过滤 —— 买成品绕不过「学会」那道闸（它不记 known），
  //    所以这里必须自己拦住，否则一阶号能直接买三阶装备穿。
  //    用户 m00188 任务包 4：任务专属装备（四叶草 / 魔女武装）也不许当成品卖，
  //    否则「这些只能靠任务拿」当场被一件 2.2 倍价钱的成品推翻。
  // 2026-11-24 用户 m00417：「我更倾向于做一个可销售清单」⇒ 白名单放行。
  // 原来只排 quest / achievement，tree 源的学徒五件就漏出去当成品卖了
  // （用户 18:41 截图：「学徒手套是技能树点出来的，现在还是有贩卖」）。
  // 现在改成「只有 SHOP_SELLABLE_GEAR 里列着的才卖」，默认一件都不卖。
  const gearPool = RECIPES.filter(
    ([id, , category]) =>
      category === "gear" &&
      SHOP_SELLABLE_GEAR.has(id) &&
      !known.includes(id) &&
      !id.startsWith("part_") &&
      withinTier(id, category, alchemyTier, battleTier) &&
      (!source ||
        (source[id]?.source !== "quest" &&
          source[id]?.source !== "achievement" &&
          source[id]?.source !== "credit" &&
          !recipe(id)?.[5]?.achievementOnly &&
          !recipe(id)?.[5]?.creditOnly)),
  );
  const gearPick = [...gearPool].sort((a, b) =>
    shopRank(day, a[0], city).localeCompare(shopRank(day, b[0], city)),
  )[0];
  if (gearPick && countOf("gear", 1) > 0) {
    const [id, label, , , base, effect] = gearPick;
    items.push({
      id: "gear:" + id,
      kind: "gear",
      recipeId: id,
      label: `${label}（优良）`,
      // 优良品市场价 = base × 1.35；店里再赚 6 成溢价（买现成本来就该贵），
      // 1.35 × 1.6 ≈ 2.2。跟 priceOf 的新档位是对得上的，不是随手乘的。
      price: Math.round(base * 2.2),
      desc: recipeDesc(id),
      effect,
      icon: `/assets/good-${id}.webp`,
    });
  }

  // 用户 m01163：卡片边框按阶位 C/B/A/M/S/EX 上色 —— 小卖部的货也要带阶位，
  // 技能书看技能阶、配方/成品看配方阶、素材看素材自身阶。
  // 前端只认 item.tier，0/undefined 一律不描边。
  for (const it of items) {
    if (it.kind === "skill") it.tier = skillTier(it.skillId);
    else if (it.kind === "recipe" || it.kind === "gear") it.tier = recipeTier(it.recipeId);
    else if (it.kind === "material") it.tier = material(it.materialId)?.[2] || 1;
  }
  // 用户 m03217：随机打折。同一件货按「天 + 城 + 货号」稳定散列，
  // 关掉面板再打开价格不会变；换天换城重摇。
  return applyDiscount(items, day, city, (it) => it.id);
}
// ── 配方小铺（用户 m12773）─────────────────────────────
// 「湖畔工坊不是炼金工坊，你就当成一个小店，有炼金配方可以买」
// ⇒ 和工会小卖部分开：这里只摆配方（工会那边只是顺带卖一张）。
//   价格沿用同一条公式，免得同一张配方两个价，玩家会问哪个才是真的。
//
// 用户 m04863 + m05506 + m05550 + m05558：「另外一个地区的商店可以购买的配方要不一样…
//   售卖只卖技能树任务之外的，不是系列的零零碎碎的那种配方，一个城镇 2-3 张顶多了」
//   「比如海边就要和大海相关的，矿山和矿山相关，森林，湖泊等等」「配方以娱乐性为主」
// ⇒ 池子只认 source === "shop"（那 38 件装饰小物，跟技能树/任务/成就都无关）；
//   具体哪几张由 rule.only（各城自己的货架清单，见 city.mjs 的 CITY_RECIPE_SHELF）限定，
//   再按 shopRank(day, ..., city) 每天随机摆一张 —— 所以八城卖的东西互不相同，
//   同一座城明天又换一张。
export function recipeShopFor(
  day,
  { known = [], city = "", alchemyTier = MAX_TIER, source = null, rule = {} } = {},
) {
  alchemyTier = Math.min(alchemyTier, Math.max(1, Number(rule.maxTier) || MAX_TIER));
  // 2026-11-17 用户 m07369：「已经学会的不给再买，能看到买不了」
  // ⇒ 池子不再滤掉 known，学会的那张照旧摆出来，只打上 known 标记；
  //   真正拦住的是 buyRecipe 里那道闸（这里只是显示）。
  const only = Array.isArray(rule.only) && rule.only.length ? new Set(rule.only) : null;
  const sellable = (id) => {
    const src = source ? source[id]?.source || "" : "";
    if (!src) return true;
    return src === "shop";
  };
  const pool = RECIPES.filter(
    ([id, , , , , effect]) => (!effect?.randomShop && !effect?.shopOnly) || effect?.shopShelfOnly || only?.has(id),
  ).filter(
    ([id, , category]) =>
      withinTier(id, category, alchemyTier) &&
      sellable(id) &&
      (!only || only.has(id)),
  );
  const sorted = [...pool].sort((a, b) =>
    shopRank(day, "recipeshop:" + a[0], city).localeCompare(
      shopRank(day, "recipeshop:" + b[0], city),
    ),
  );
  // 不能把学会的排到队尾 —— 那样它们直接被 slice 掉，玩家永远看不到，
  // 和「能看到买不了」正好相反。货单就按当天排名取前四张，学没学过只是标记不同。
  const cardOf = ([id, label, , want, base, effect]) => ({
    id: "recipe:" + id,
    kind: "recipe",
    recipeId: id,
    // 卡片模板自己会拼「配方 · ¥N」（KIND_LABEL），这里别再重复加「·配方」。
    label,
    price: Math.round((base * RECIPE_LEARN_FACTOR) / 2),
    desc: recipeDesc(id),
    want,
    effect,
    known: known.includes(id),
    // 用户 m01163：配方小铺的卡也按阶位上色。
    tier: recipeTier(id),
    icon: `/assets/good-${id}.webp`,
  });
  const picked = sorted.slice(0, Math.max(0, Number(rule.recipes) || 4)).map(cardOf);
  // 2026-12-23 用户：「新的配方可以做成随机的商店售卖，鱼鱼想要惊喜」
  //        「恶搞的配方可以名字是，神秘的配方，然后随机开出配方，已经获取的就转成金币」
  // ⇒ 恶搞配方**不直接上架**，店里每天固定多一件《神秘的配方》；买下拿到一张没鉴定的卷，
  //   拆开才随机出一张（全池见 effect.randomShop），已经会了的按 30% 折金币（errands.open）。
  if (rule.randomShop !== false) {
    if (!picked.some((it) => it.id === "recipe:mystery"))
      picked.push({
        id: "recipe:mystery",
        kind: "recipe",
        recipeId: "",
        label: "神秘的配方",
        price: 260,
        desc: "封着的随机配方，买到手拆开才知道是什么；已经有了的会折成金币。",
        want: [],
        effect: { mystery: true },
        known: false,
        tier: 1,
        icon: `/assets/good-${MYSTERY_ICON}.webp`,
      });
  }
  // 用户 m03217：随机打折 —— 只改 price / 加 origPrice，buyRecipe 那边不用动。
  return applyDiscount(picked, day, city, (it) => "recipe:" + it.recipeId);
}

// ── 铁匠铺（用户 m05892）────────────────────────────────
// 原话：「熔炉工房进去怎么变成炼金工房了，这个是铁匠铺，你可以买金属类的配方
//   或者是金属素材，铁质工具，金属武器等（非魔法武器）」
// ⇒ 别人的炉子不再「进去用她的锅」，而是一间只卖金属货的铺子，四类货：
//   金属素材 / 金属配方 / 铁质工具 / 非魔法金属武器。
//
// 为什么单独开一张货单而不是塞进小卖部：
//   · 小卖部是「每天七件随机」，讲的是碰运气；铁匠铺讲的是「这间店的属性」——
//     它就该有金属料、金属配方，不该出现草和布。
//   · 金属配方全部 source === "tree"（技能树里的），而 recipeShopFor 只摆 "shop"，
//     所以铁匠铺必须自己决定「tree 配方能不能在店里买」——这里放行（花金币学，
//     和技能树花炼金点是两条路，跟小卖部 shopFor 的宽口径一致），quest 一律不摆。
//
// ⛔ 2026-11-27 用户定的**四路隔离铁律**（「撤掉，另外加上规则以防以后再出现这种问题」）：
//
//   一条配方的来源（progress.mjs 的 RECIPE_SOURCE）决定了它只能从哪条路获得：
//     ① tree         → 只能花炼金点在炼金技法树解锁；**配方格可售**（既定设计，花金币是第二条路），
//                       但**成品格不卖 tree 源的装备**（走 SHOP_SELLABLE_GEAR 白名单）。
//     ② quest        → 只能由任务链接取时发放；**任何商店都不上架**（配方和成品都不卖），
//                       learn() 也拒绝（「这张是委托给的，花钱学不到」）。
//     ③ achievement  → 只能由成就发图纸；**任何商店都不上架**，learn() 也拒绝。
//     ④ shop         → 商店/配方小铺的正常货。
//
//   为什么这条规则要写在这里：2026-11-27 发现 14 张**任务链奖励部件**
//   （武器把手、七色元素宝石、四~六阶刃部/法器核心）在铁匠铺也卖一遍，
//   根因有两个短路点 —— 本函数里 `part_*` 的**提前 return** 跳过了 quest 闸，
//   以及把手还有一格**常驻成品/配方**硬塞。两处都已改为先判 source。
//   ⇒ **以后新增「任务/成就专属」的东西，只需要在 quests/achievements 里发它，
//     RECIPE_SOURCE 会自动把它标成 quest/achievement，四处售卖闸自动生效，
//     不需要再手抄名单、也不要在本函数里为某个前缀写提前 return。**
const SMITH_MATERIAL_IDS = [
  "ore2", "ore3", "ore4", "scrap1", "gear2", "core3",
  "fire3", "wood3", "stariron5", "thunderore5", "abyssgate6",
];
// 「金属货」判据：配方的 want 里出现 矿/机 tag，或直接点名某种金属料。
// 不能只按 tag —— 星陨镐要 stariron5（带矿）、陨铁护手也是，但有些配方写的是具体 id。
function isMetalWant(want) {
  return (want || []).some(
    ([k]) => k === "矿" || k === "机" || SMITH_MATERIAL_IDS.includes(k),
  );
}

const smithRank = (day, tag, city = "") =>
  createHash("sha256")
    .update("smith:" + day + ":" + (city ? city + ":" : "") + tag)
    .digest("hex");

export function smithFor(
  day,
  { known = [], city = "", alchemyTier = MAX_TIER, source = null, rule = {} } = {},
) {
  alchemyTier = Math.min(alchemyTier, Math.max(1, Number(rule.maxTier) || MAX_TIER));
  const countOf = (key, fallback) => rule[key] == null ? fallback : Math.max(0, Number(rule[key]) || 0);
  const items = [];

  // ① 金属素材：每天四包，每包三份。高阶料（陨铁/雷纹矿/深渊碎屑）按炼金阶放行，
  //    不然一阶就能买到 t6 料，采点的意义当场没了。
  //    ⚠️ 排序必须「先按阶位高→低、再按当天盐」：只按盐排的话，一阶料永远挤在前面，
  //    到了五阶柜上还是破铜片（2026-11-20 实测踩到），玩家升阶后看不到新料。
  const mats = SMITH_MATERIAL_IDS.filter(
    (id) => (material(id)?.[2] || 1) <= alchemyTier,
  ).sort((a, b) => {
    const ta = material(a)?.[2] || 1;
    const tb = material(b)?.[2] || 1;
    if (ta !== tb) return tb - ta; // 高阶优先
    return smithRank(day, "mat:" + a, city).localeCompare(smithRank(day, "mat:" + b, city));
  });
  for (const id of mats.slice(0, countOf("materials", 4))) {
    const m = material(id);
    if (!m) continue;
    const count = 3;
    items.push({
      id: "smith:mat:" + id,
      kind: "material",
      materialId: id,
      count,
      label: `${m[1]}×${count}`,
      price: Math.max(4, Math.round(m[3] * count)),
      desc: materialDesc(id),
      tier: m[2] || 1,
      icon: `/assets/mat-${id}.webp`,
    });
  }

  // ①b 成品部件。2026-11-27 用户：「撤掉，另外加上规则以防以后再出现这种问题」。
  // 武器把手是四叶草任务链的奖励 ⇒ 不再摆成现成货，统一由任务链发放；
  // 规则与配方格同源：source === "quest" 的东西任何商店都不卖。
  if (countOf("parts", 1) > 0 && (source?.["part_handle"]?.source || "") !== "quest") {
    const handle = recipe("part_handle");
    items.push({ id: "smith:part:part_handle", kind: "gear", recipeId: "part_handle", label: `${handle[1]}（优良）`, price: Math.max(10, Math.round(handle[4] * 2.2)), desc: recipeDesc("part_handle"), effect: handle[5], tier: 1, icon: "/assets/good-part_handle.webp" });
  }

  // ② 金属配方：每天三张。
  //    witch / clover 一律排除 —— 它们的 want 里也有 stariron5 这类金属料，
  //    不排的话魔女武装 20 件全会命中，把「铁匠铺」变成「魔女武器店」。
  //    hand 只留纯物理（effect.mag 缺失或 ≤0），用户明确要「非魔法武器」。
  const pool = RECIPES.filter(([id, , category, want, , effect]) => {
    if (category !== "gear") return false;
    // 金属锭单独走第 ④ 段（招牌锭 + 当天轮换）。原来这里没排 `effect.ingot`，
    // 而锭的 want 里带「矿」，被 isMetalWant 判成金属配方 ⇒ 同一块锭在柜上
    // 出现两个位置（smith:recipe:ingot_bronze 与 smith:ingot:ingot_bronze 同天并存）。
    if (effect?.ingot) return false;
    // 部件（part_*）：以前这里是「提前 return」，只要 componentTier 过关就直接放行，
    // 后面的 witch/clover、isMetalWant、withinTier、quest 全部跳过。而 part_gem_*
    // 没有 componentTier 字段，`|| 1` 兜底成一阶 ⇒ 一阶号能在柜上看到三阶宝石。
    // 现在只是把阶位判准（没 componentTier 就按配方自身阶位），不再短路其它闸。
    if (id.startsWith("part_")) {
      // ⚠️ 2026-11-27 用户：「撤掉，另外加上规则以防以后再出现这种问题」。
      // 这段原来**提前 return**，只判阶位、把后面的 quest 闸全跳过了 ⇒
      // 四叶草/魔女任务链奖励的那 14 张部件（把手、七色宝石、四~六阶刃部/法器核心）
      // 一边当任务奖励发，一边在铁匠铺卖，任务等于白给。
      // 规则：**凡 source === "quest" 的配方，任何商店都不上架**，部件也一样。
      if (source && source[id]?.source === "quest") return false;
      const need = Number(effect.componentTier) || recipeTier(id);
      return need <= alchemyTier;
    }
    if (id.startsWith("witch") || id.startsWith("clover")) return false;
    if (!isMetalWant(want)) return false;
    if (!withinTier(id, category, alchemyTier)) return false;
    // quest / achievement 专属不许在柜台卖（和 buy() 里那道闸同源）。
    // 2026-11-28：成就专属武器（ach_*）要的材料是 矿/机，能过 isMetalWant，
    // 原来这一格只挡 quest ⇒ 五件「里程」武器会直接摆上铁匠铺配方格，成就等于白给。
    if (effect?.achievementOnly) return false;
    if (effect?.creditOnly) return false;
    if (source && (source[id]?.source === "quest" || source[id]?.source === "achievement" || source[id]?.source === "credit")) return false;
    if ((effect?.slot || "") === "head") return false;
    if ((effect?.slot || "") === "hand" && (effect?.mag || 0) > 0) return false;
    return true;
  }).sort((a, b) =>
    smithRank(day, "recipe:" + a[0], city).localeCompare(
      smithRank(day, "recipe:" + b[0], city),
    ),
  );
  // 基础把手常驻配方格：2026-11-27 起改为「任务链专属」，不再上架（用户：「撤掉」）。
  // 保留 `known` 判断的位置不变，只把 quest 源从货架上摘掉，规则与其余配方一致。
  if (countOf("recipes", 3) > 0 && alchemyTier >= 1 && (source?.["part_handle"]?.source || "") !== "quest") {
    const handle = recipe("part_handle");
    items.push({ id: "smith:recipe:part_handle", kind: "recipe", recipeId: "part_handle", label: handle[1], price: Math.round(handle[4] * RECIPE_LEARN_FACTOR / 2), desc: recipeDesc("part_handle"), want: handle[3], effect: handle[5], known: known.includes("part_handle"), tier: 1, icon: "/assets/good-part_handle.webp" });
  }
  for (const [id, label, , want, base, effect] of pool.filter(([id]) => id !== "part_handle").slice(0, countOf("recipes", 3))) {
    items.push({
      id: "smith:recipe:" + id,
      kind: "recipe",
      recipeId: id,
      label,
      price: Math.round((base * RECIPE_LEARN_FACTOR) / 2),
      desc: recipeDesc(id),
      want,
      effect,
      known: known.includes(id),
      tier: recipeTier(id),
      icon: `/assets/good-${id}.webp`,
    });
  }

  // ③ 现成的铁质工具 + 非魔法金属武器：各两件，摆了就能直接拿走用。
  //    排序和素材同理：先按阶位高→低，再按当天盐 —— 否则升到五阶柜上还是骨匕、铜短剑。
  // 2026-11-24 用户 m00417「可销售清单」：铁匠铺的成品格也走同一份白名单，
  // 否则学徒五件在小卖部收住了，还会从这格的 tree 源工具/武器漏出去
  // （实测出现过 gear_dragontool / dragonpick / dragonfang / silver_axe）。
  const bySlot = (slot) =>
    pool
      .filter(
        ([id, , , , , effect]) =>
          (effect?.slot || "") === slot && SHOP_SELLABLE_GEAR.has(id),
      )
      .sort((a, b) => {
        const ta = recipeTier(a[0]);
        const tb = recipeTier(b[0]);
        if (ta !== tb) return tb - ta;
        return smithRank(day, "gear:" + a[0], city).localeCompare(
          smithRank(day, "gear:" + b[0], city),
        );
      });
  for (const slot of ["tool", "hand"]) {
    for (const [id, label, , , base, effect] of bySlot(slot).slice(0, countOf("gearPerSlot", 2))) {
      items.push({
        id: "smith:gear:" + id,
        kind: "gear",
        recipeId: id,
        label: `${label}（优良）`,
        price: Math.round(base * 2.2),
        desc: recipeDesc(id),
        effect,
        tier: recipeTier(id),
        icon: `/assets/good-${id}.webp`,
      });
    }
  }

  // ④ 金属锭（2026-11-23 用户 m11771「另外在DIY加上 各种金属锭的配方 在铁匠铺售卖，
  //    每个地方售卖的不一样」）。
  //
  //    分成两层，才既「认得出这间店」又「每天不一样」：
  //    · 招牌锭：这城固定卖的那一种（下表写死）。军需工坊卖铁、熔炉工房卖钢、
  //      大锻炉卖秘银、熔炼坊卖山铜、树洞工房卖青铜、空洞镇卖生铁 —— 六城没有重的。
  //    · 当天轮换：再从「阶位够的锭」里按 smithRank(day, "ingot:"+id, city) 挑两块。
  //      盐里带 city，所以同一块锭不会六城同一价同一货。
  //    招牌锭算进轮换池要排掉，不然同一种在柜上出现两个位置。
  //    阶位闸照旧：五阶前柜上不会冒出陨铁锭、深渊锭。
  const INGOT_SIGNATURE = {
    frostgate: "ingot_iron", // 霜脊关·军需工坊
    mirror: "ingot_steel", // 月镜镇·熔炉工房
    hollow: "ingot_pigiron", // 空洞镇·铁匠铺
    redcliff: "ingot_orichalcum", // 赤崖港·熔炼坊
    amberhold2: "ingot_mithril", // 琥珀堡·大锻炉
    deercreek: "ingot_bronze", // 鹿溪村·树洞工房
  };
  const ingotPool = RECIPES.filter(
    ([id, , category, , , effect]) =>
      category === "gear" &&
      effect?.ingot &&
      withinTier(id, category, alchemyTier),
  ).map(([id]) => id);
  const signature = INGOT_SIGNATURE[city];
  const ingotIds = [];
  if (signature && ingotPool.includes(signature)) ingotIds.push(signature);
  const rest = ingotPool
    .filter((id) => id !== signature)
    .sort((a, b) =>
      smithRank(day, "ingot:" + a, city).localeCompare(
        smithRank(day, "ingot:" + b, city),
      ),
    );
  for (const id of rest) {
    if (ingotIds.length >= countOf("ingots", 3)) break;
    ingotIds.push(id);
  }
  for (const id of ingotIds.slice(0, countOf("ingots", 3))) {
    const r = recipe(id);
    if (!r) continue;
    const base = r[4] || 0;
    items.push({
      id: "smith:ingot:" + id,
      kind: "recipe",
      recipeId: id,
      label: r[1],
      // 和别张配方同口径（学费 = 基础价值 ×8 的一半），别让锭变成另一种定价体系。
      price: Math.round((base * RECIPE_LEARN_FACTOR) / 2),
      desc: recipeDesc(id),
      want: r[3],
      effect: r[5],
      known: known.includes(id),
      tier: recipeTier(id),
      icon: `/assets/good-${id}.webp`,
    });
  }

  // 同一件被「配方」和「成品」同时摆出来是合理的（学配方 / 直接买货），
  // 所以 id 前缀分开，buyFromList 也是按 id 精确找，不会串。
  return applyDiscount(items, day, city, (it) => it.id);
}

// ── 集市（用户 m20910）──────────────────────────────────
// 「集市也可以买卖东西，类似进入工会的界面…只有店铺的菜单，东西随机（素材居多），
//   不要和工会重复就行了」
//
// 和小卖部的分工：
//   · 工会小卖部 = 技能书 / 配方 / 素材 / 成品装备（教你东西、卖你装备）
//   · 集市     = 素材为主 + 现成的药水和杂货（能立刻用，不教你任何配方）
// 两边的货单互斥：这里先把当天小卖部的货算出来，抽中的 id 全部排掉。
//
// 每天按 sha 重摇，五城不同（盐里带 city）。id 前缀用 stall:，不会和 shop: 撞。
export function stallFor(
  day,
  {
    known = [],
    skills = [],
    city = "",
    alchemyTier = MAX_TIER,
    battleTier = MAX_TIER,
    source = null,
    rule = {},
  } = {},
) {
  alchemyTier = Math.min(alchemyTier, Math.max(1, Number(rule.maxTier) || MAX_TIER));
  battleTier = Math.min(battleTier, alchemyTier);
  const countOf = (key, fallback) => rule[key] == null ? fallback : Math.max(0, Number(rule[key]) || 0);
  const stallRank = (tag) =>
    createHash("sha256")
      .update("stall:" + day + ":" + (city ? city + ":" : "") + tag)
      .digest("hex");

  // 先把工会当天的货算出来，只为了拿到它们的 id 做排除。
  let avoid = new Set();
  try {
    const guild = shopFor(day, { known, skills, city, alchemyTier, battleTier, source });
    avoid = new Set(
      guild.map((it) => it.materialId || it.recipeId || it.skillId || it.id).filter(Boolean),
    );
  } catch {
    avoid = new Set();
  }

  const items = [];

  // 1) 素材：6 格，主力。只挑当前阶位够得着、且不是限量料的。
  const matPool = MATERIALS.filter(
    ([id, , tier]) =>
      !LIMITED_MATERIALS.includes(id) && tier <= alchemyTier && !avoid.has(id),
  );
  const matPicked = [...matPool]
    .sort((a, b) => stallRank(a[0]).localeCompare(stallRank(b[0])))
    .slice(0, countOf("materials", 6));
  for (const [id, label, tier, value] of matPicked) {
    // 集市给得多、单价也比小卖部便宜一点（一包 4 个），图的是"走量"。
    const count = tier >= 3 ? 2 : 4;
    items.push({
      id: "stall:material:" + id,
      kind: "material",
      materialId: id,
      count,
      label: `${label}×${count}`,
      // 2026-11-13 与工会小卖部同口径（单价 = 素材价值），集市再便宜 15% 图个走量。
      price: Math.max(3, Math.round(value * count * 0.85)),
      desc: materialDesc(id),
      icon: `/assets/mat-${id}.webp`,
    });
  }

  // 2) 现成药水 / 杂货：2 格。这类小卖部永远不卖（它只卖配方），所以天然不重复。
  //    用户 m00188 任务包 4：任务专属的装饰（quest）不许摆到集上 —— 集市是「路过随便买」，
  //    一旦能买到，「只能靠委托拿」的设定就漏了。source 不传时保持旧行为。
  const craftPool = RECIPES.filter(
    ([id, , category]) =>
      (category === "potion" || category === "curio") &&
      !avoid.has(id) &&
      withinTier(id, category, alchemyTier, battleTier) &&
      (!source || (source[id]?.source !== "quest" && source[id]?.source !== "credit")),
  );
  const craftPicked = [...craftPool]
    .sort((a, b) => stallRank(a[0]).localeCompare(stallRank(b[0])))
    .slice(0, countOf("crafts", 2));
  for (const [id, label, category, , base] of craftPicked) {
    items.push({
      id: "stall:craft:" + id,
      kind: "craft",
      recipeId: id,
      label,
      price: Math.max(6, Math.round(base * 1.4)),
      desc: recipeDesc(id),
      icon: `/assets/good-${id}.webp`,
      category,
    });
  }

  // 用户 m01163：集市的货同样带阶位（素材看自身阶、现成货看配方阶）。
  for (const it of items) {
    if (it.kind === "material") it.tier = material(it.materialId)?.[2] || 1;
    else if (it.recipeId) it.tier = recipeTier(it.recipeId);
  }
  // 用户 m03217：集市也打折（和两个小卖部同一套规则，盐不同所以命中不同）。
  return applyDiscount(items, day, city, (it) => it.id);
}
