/**
 * 从设定集《技能精通.txt》的「战技&魔法」整段生成 skillbook.mjs。
 *
 * 用户 m03384/m03386（2026-11-17）：「你又给我瞎做，你根本就没有按照这个来，删掉之前版本的技能」
 *   → 技能表以 `_ref/witch/技能精通.txt` 第 39-135 行为**唯一真源**，
 *     之前那批手写技能（铁壁/反击/风车/突击/弓术/火焰箭/箭雨/致命箭/魔导器四条…）全部作废。
 *
 * 用法：node scripts/_gen_skillbook.mjs [--write]
 *   不给 --write 只打印统计；给了才覆盖 src/core/skillbook.mjs。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const SRC = path.join(ROOT, "..", "_ref", "witch", "技能精通.txt");
const OUT = path.join(ROOT, "src", "core", "skillbook.mjs");
const WRITE = process.argv.includes("--write");

const TIER_HEAD = [
  ["初阶C级", 1, "C"],
  ["中阶B级", 2, "B"],
  ["高阶A级", 3, "A"],
  ["大师M级", 4, "M"],
  ["使者S级", 5, "S"],
  ["传奇EX级", 6, "EX"],
];

// ── 读设定集 ──────────────────────────────────────────────
const lines = fs.readFileSync(SRC, "utf8").split(/\r?\n/);
let started = false;
let tier = 0;
let tierKey = "";
let prefix = "";
const rows = [];

for (const raw of lines) {
  const s = raw.trim();
  if (!s) continue;
  if (!started) {
    if (s === "战技&魔法") started = true;
    continue;
  }
  const head = TIER_HEAD.find(([k]) => s.startsWith(k));
  if (head) {
    tier = head[1];
    tierKey = head[2];
    prefix = "";
    continue;
  }
  const m = s.match(/^([^：:/]{1,8})：\s*(.*)$/);
  let body;
  if (m) {
    prefix = m[1].trim();
    body = m[2];
  } else {
    body = s;
  }
  if (!tier) continue;
  for (const part of body.split("/")) {
    const t = part.trim();
    if (!t) continue;
    const mm = t.match(/^(.+?)\s*（\s*([^）]*?)\s*）\s*$/);
    const label = mm ? mm[1].trim() : t;
    const attr = mm ? mm[2].trim() : "";
    rows.push({ label, attr, prefix, tier, tierKey });
  }
}

// ── 归类口径 ──────────────────────────────────────────────
// 设定集里几个写成近义/错字的分量，归一到正式系名（原文保留在 attr 里）
const SERIES_ALIAS = {
  斩击: "战技",
  暴风: "风暴",
  治疗: "神圣",
  毒液: "特殊",
};

const GROUP_OF_SERIES = {
  战技: "combat",
  元素: "element",
  烈焰: "element",
  冰霜: "element",
  雷电: "element",
  风暴: "element",
  大地: "element",
  海洋: "element",
  奥术: "element",
  神圣: "life",
  暗影: "life",
  自然: "life",
  恶魔: "life",
  鲜血: "life",
  生命: "life",
  灵魂: "life",
  精灵: "life",
  精神: "life",
  特殊: "life",
  星辰: "star",
  虚空: "star",
};

const ICON_OF_SERIES = {
  战技: "physical",
  元素: "space",
  烈焰: "fire",
  冰霜: "ice",
  雷电: "thunder",
  风暴: "storm",
  大地: "earth",
  海洋: "sea",
  奥术: "arcane",
  神圣: "holy",
  暗影: "shadow",
  自然: "nature",
  恶魔: "void",
  鲜血: "soul",
  生命: "life",
  灵魂: "soul",
  精灵: "nature",
  精神: "mind",
  特殊: "arcane",
  星辰: "star",
  虚空: "void",
};

// ── 战技的细分图标 ────────────────────────────────────────────
// 用户 m06394（2026-11-18）：「你现在战斗技能图标全部都一样还没做，怎么一直在偷懒？？？？」
// 根因：上面 ICON_OF_SERIES 把「战技」一律映射成 physical，而 49 条 combat 的 series
//       要么是「战技」、要么是「战技·X」（series 取「·」前那段，也是「战技」）
//       ⇒ 49 条全走同一张 el-physical.webp。
// 现在按招式分两类图：
//   复合技（战技·X）→ el-blade-<元素>.webp（元素附魔长剑，11 张）
//   纯战技          → el-atk-<招式>.webp（挥砍/重劈/突刺/旋风/冲刺/拳/弓/箭/盾/怒吼/
//                      潜行/魔光/双刀/光刃/奥义，15 张）
// 两张图集切出来的图见 game/_slice_skill.mjs 的说明。
const BLADE_OF_ELEMENT = {
  烈焰: "fire",
  冰霜: "ice",
  雷电: "thunder",
  大地: "earth",
  神圣: "holy",
  暗影: "shadow",
  星辰: "star",
  虚空: "void",
  灵魂: "soul",
  海洋: "sea",
  风暴: "storm",
  暴风: "storm",
  空间: "space",
  元素: "arcane",
};

// 用户 m08227「战斗系的技能图标可以重新画了，现在还都是通用的」
// ⇒ 同名元素用同一张「附魔剑」时，一阶圣击和五阶奥义·神圣审判长得一模一样。
// 这里逐个点名换成专属图（2026-11-20 新画，豆包 2x2 拼版 + 右下格裁底去水印）。
// 优先级最高，命中就不再看 COMBAT_ICON / BLADE_OF_ELEMENT / 关键词兜底。
const ICON_FIX = {
  圣刃: "blade-holy-2",
  神圣风暴: "blade-holy-3",
  "奥义·神圣审判": "blade-holy-4",
  "奥义·粉碎冲击": "atk-fist-2",
  电光一闪: "atk-flash",
  "奥义·螺旋刺击": "atk-spiral",
  "奥义·暗夜之舞": "blade-night",
  雷熔魔剑: "blade-thunder-2",
  超重击: "blade-earth-2",
  重力冲击: "blade-earth-3",
  冻结之刃: "blade-ice-2",
  虚幻魔剑: "atk-rune-2",
  元素附魔: "atk-rune-3",
  阴影传送: "atk-stealth-2",
  "奥义·毒蛇震击": "atk-pierce-2",
  流星圣刃: "blade-star-2",
  "奥义·星辉斩": "blade-star-3",
  "奥义·流星轰击": "blade-star-4",
  "奥义·熔岩魔焰": "blade-fire-2",
  "奥义·灵魂收割": "blade-soul-2",
  虚空穿梭: "blade-void-2",
  "奥义·虚空湮灭": "blade-void-3",
  "奥义·虚空之舞": "blade-void-4",
};

// 纯战技（以及少数复合技）按名字点名的图标。表里没有的走下面的关键词兜底。
const COMBAT_ICON = {
  重击: "atk-heavy",
  冲刺: "atk-dash",
  旋风斩击: "atk-whirl",
  战意怒吼: "atk-roar",
  狂怒击: "atk-slash",
  粉碎之拳: "atk-fist",
  电光一闪: "atk-dash",
  魔剑侵袭: "atk-rune",
  阴影潜行: "atk-stealth",
  引导箭: "atk-arrow",
  虚幻魔剑: "atk-rune",
  守护晶壁: "atk-guard",
  音速突袭: "atk-pierce",
  暴风狙击: "atk-bow",
  元素附魔: "atk-rune",
  阴影传送: "atk-stealth",
  "二之太刀·斩魔剑": "atk-twin",
  "奥义·元素之舞": "atk-ultimate",
  "奥义·粉碎冲击": "atk-fist",
  "奥义·毒蛇震击": "atk-pierce",
  "奥义·螺旋刺击": "atk-whirl",
  "奥义·星光之舞": "atk-lightfall",
};

// 关键词兜底（设定集以后加新战技时不用改表也能出个像样的图）
const COMBAT_RULES = [
  [/箭|狙击|矢/, "atk-arrow"],
  [/弓/, "atk-bow"],
  [/拳|掌|爪/, "atk-fist"],
  [/螺旋|旋风|回旋/, "atk-whirl"],
  [/突刺|穿刺|枪|矛/, "atk-pierce"],
  [/冲刺|疾|突袭|一闪|瞬/, "atk-dash"],
  [/斩|切割|刃|挥/, "atk-slash"],
  [/重劈|重击|巨剑|超重/, "atk-heavy"],
  [/盾|壁|守护/, "atk-guard"],
  [/吼|怒|咆哮/, "atk-roar"],
  [/潜行|隐匿|传送到/, "atk-stealth"],
  [/奥义|究极|终焉/, "atk-ultimate"],
  [/双刀|太刀|二刀/, "atk-twin"],
];


// ── 非战斗三页（元素/生命/星空）的专属图标 ──────────────────
// 用户 m08227「战斗系的技能图标可以重新画了，现在还都是通用的」→
// 用户 m08520「做」⇒ 三页 161 条也各配一张。
// 原来 161 条只用 17 张（holy 17 条 / void 16 / arcane 15 / shadow 14 …），
// 现在按 id 精确指定，同名的（奥术爆破/神圣屏障/水龙卷 各有两条）也能分开。
// 少数没画的 id 不在表里，会退回 ICON_OF_SERIES 的系列图。
const ICON_BY_ID = {
  "sb001": "space",
  "sb068": "space-2",
  "sb110": "space-3",
  "sb162": "space-4",
  "sb002": "arcane",
  "sb003": "arcane-2",
  "sb004": "arcane-3",
  "sb030": "arcane-4",
  "sb031": "arcane-5",
  "sb032": "arcane-6",
  "sb069": "arcane-7",
  "sb070": "arcane-8",
  "sb097": "arcane-9",
  "sb111": "arcane-10",
  "sb112": "arcane-11",
  "sb113": "arcane-12",
  "sb163": "arcane-13",
  "sb164": "arcane-14",
  "sb205": "arcane-15",
  "sb005": "holy",
  "sb033": "holy-2",
  "sb034": "holy-3",
  "sb035": "holy-4",
  "sb036": "holy-5",
  "sb071": "holy-6",
  "sb072": "holy-7",
  "sb073": "holy-8",
  "sb074": "holy-9",
  "sb114": "holy-10",
  "sb115": "holy-11",
  "sb116": "holy-12",
  "sb165": "holy-13",
  "sb166": "holy-14",
  "sb167": "holy-15",
  "sb168": "holy-16",
  "sb206": "holy-17",
  "sb006": "shadow",
  "sb037": "shadow-2",
  "sb038": "shadow-3",
  "sb039": "shadow-4",
  "sb075": "shadow-5",
  "sb076": "shadow-6",
  "sb077": "shadow-7",
  "sb117": "shadow-8",
  "sb118": "shadow-9",
  "sb119": "shadow-10",
  "sb169": "shadow-11",
  "sb170": "shadow-12",
  "sb171": "shadow-13",
  "sb172": "shadow-14",
  "sb007": "nature",
  "sb040": "nature-2",
  "sb041": "nature-3",
  "sb042": "nature-4",
  "sb078": "nature-5",
  "sb079": "nature-6",
  "sb120": "nature-7",
  "sb121": "nature-8",
  "sb173": "nature-9",
  "sb174": "nature-10",
  "sb177": "nature-11",
  "sb010": "fire",
  "sb011": "fire-2",
  "sb012": "fire-3",
  "sb053": "fire-4",
  "sb054": "fire-5",
  "sb055": "fire-6",
  "sb056": "fire-7",
  "sb098": "fire-8",
  "sb099": "fire-9",
  "sb100": "fire-10",
  "sb151": "fire-11",
  "sb152": "fire-12",
  "sb204": "fire-13",
  "sb013": "ice",
  "sb014": "ice-2",
  "sb015": "ice-3",
  "sb016": "ice-4",
  "sb057": "ice-5",
  "sb058": "ice-6",
  "sb059": "ice-7",
  "sb101": "ice-8",
  "sb102": "ice-9",
  "sb153": "ice-10",
  "sb154": "ice-11",
  "sb203": "ice-12",
  "sb017": "sea",
  "sb018": "sea-2",
  "sb019": "sea-3",
  "sb060": "sea-4",
  "sb103": "sea-5",
  "sb104": "sea-6",
  "sb155": "sea-7",
  "sb156": "sea-8",
  "sb020": "thunder",
  "sb021": "thunder-2",
  "sb022": "thunder-3",
  "sb061": "thunder-4",
  "sb062": "thunder-5",
  "sb063": "thunder-6",
  "sb105": "thunder-7",
  "sb106": "thunder-8",
  "sb157": "thunder-9",
  "sb023": "storm",
  "sb024": "storm-2",
  "sb025": "storm-3",
  "sb064": "storm-4",
  "sb065": "storm-5",
  "sb107": "storm-6",
  "sb158": "storm-7",
  "sb159": "storm-8",
  "sb026": "earth",
  "sb027": "earth-2",
  "sb028": "earth-3",
  "sb029": "earth-4",
  "sb066": "earth-5",
  "sb067": "earth-6",
  "sb108": "earth-7",
  "sb109": "earth-8",
  "sb160": "earth-9",
  "sb161": "earth-10",
  "sb043": "void",
  "sb044": "void-2",
  "sb080": "void-3",
  "sb081": "void-4",
  "sb086": "void-5",
  "sb087": "void-6",
  "sb122": "void-7",
  "sb123": "void-8",
  "sb130": "void-9",
  "sb131": "void-10",
  "sb132": "void-11",
  "sb175": "void-12",
  "sb186": "void-13",
  "sb187": "void-14",
  "sb208": "void-15",
  "sb209": "void-16",
  "sb082": "soul",
  "sb083": "soul-2",
  "sb096": "soul-3",
  "sb124": "soul-4",
  "sb125": "soul-5",
  "sb126": "soul-6",
  "sb178": "soul-7",
  "sb179": "soul-8",
  "sb180": "soul-9",
  "sb181": "soul-10",
  "sb182": "soul-11",
  "sb207": "soul-12",
  "sb084": "star",
  "sb085": "star-2",
  "sb127": "star-3",
  "sb128": "star-4",
  "sb129": "star-5",
  "sb183": "star-6",
  "sb184": "star-7",
  "sb185": "star-8",
  "sb201": "star-9",
  "sb202": "star-10",
  "sb210": "star-11",
  "sb176": "life",
};

function iconOfCombat(row, series) {
  // 专属图标优先（m08227 重画的那 23 张）
  const fixed = ICON_FIX[row.label];
  if (fixed) return fixed;
  const named = COMBAT_ICON[row.label];
  if (named) return named;
  // 复合技：用「·」后面那个元素的附魔剑
  const seg = String(row.attr || "").split("·");
  if (seg.length > 1 && BLADE_OF_ELEMENT[seg[1]]) return `blade-${BLADE_OF_ELEMENT[seg[1]]}`;
  for (const [re, icon] of COMBAT_RULES) if (re.test(row.label)) return icon;
  return ICON_OF_SERIES[series] || "physical";
}


// 辅助/防御/召唤类（不是伤害招）——按名字点名的清单。
const SUPPORT = new Set([
  "魔力盾", "奥术启迪", "恢复", "快速生长", "冰墙", "冻结", "旋风盾", "石肤术", "地泽术",
  "冥想", "神圣屏障", "神圣祝福", "自然之语", "恶魔契约", "战意怒吼", "守护晶壁",
  "冰封之地", "元素之舞", "传送", "神圣礼赞", "治愈", "群体治疗", "树精召唤",
  "领主召唤", "灵魂献祭", "守护晶壁", "神圣守护", "净化结界", "快速治愈",
  "阴影潜行", "元素附魔", "阴影传送", "自然印记", "自然祝福", "自然之语",
  "生命之泉", "生命礼赞", "死者复苏", "群体复活", "灵魂操控", "亡者复生",
  "群星降临", "星夜降临", "白昼降临", "星光祝福", "自然之怒", "森林之语",
  "海洋领域", "风暴结界", "大地屏障", "神圣", "元素弹雨",
  // 2026-11-22 用户 m03582「祝福防护类的技能做成被动的」：
  // 这三条名字是「治疗 / 回春 / 群体传送」，机制上跟「治愈 / 恢复 / 传送」一模一样，
  // 却因为不在清单里被当成攻击招（power 1.25~1.7、每回合抢一次出手），
  // 学会之后面板上看不到任何被动加成 —— 补进来。
  "治疗", "回春术", "群体传送",
  // 同一族里漏掉的：「树精召唤」「领主召唤」都在清单里，这两条召唤机制完全一样，
  // 却是攻击招 —— 一起收进来。
  "恶魔召唤", "式神召唤",
  // 用户 m02702 给「魔力之泉」写的备注是「所有魔法消耗减少50%」——
  // 纯被动，没有伤害成分，所以不能当攻击招（power 2 那部分本来就不该有）。
  // 它的 mpCostRate 走 MECHANIC_BY_ID，那一步在 kind 判定之后，不受影响。
  "魔力之泉",
]);

// 治疗量（support 里带回复的）
const HEAL_WORDS = /恢复|回春|治疗|治愈|礼赞|祝福|生命之泉|亡者复生|复苏|群体复活/;

// ── 辅助技能的「被动加成」（用户 m07519） ───────────────────────
// 原话：「还有辅助技能你都没给效果，辅助可以直接给属性加成(被动)，各种祝福什么的」
// 以前 49 条辅助只有 heal 或 guard 一个字段，等于除了回血/减伤什么都不干。
// 现在按「名字关键词优先、系兜底」给一套永久属性 —— 学会就生效，不用穿装备。
//
// ⚠️ 消费端不用改：alchemy.mjs 的 effectsOf() 已经把
//    atk/mag/def/mdef/spd/hp/mp/sp/heal/guard/mpRegen…全部累加过一遍，
//    这里写上字段，战斗和面板立刻就看得到。
// 2026-11-25：三条「召唤/献祭」原来全落进同一个桶（mag r2(4,k) + mp r2(4,k)），
// 四阶 树精召唤/领主召唤/灵魂献祭 卡面一字不差。按系拆开：
//   自然 → 树精（血厚皮实）· 恶魔 → 领主（力大能打）· 灵魂 → 献祭（换魔力与体力）
const PASSIVE_NAME = [
  // [正则, 加成函数(tier, 强度)] —— 顺序即优先级，命中就停
  // ⚠️ 这里不写 heal：heal 是「放这个技能回多少精力」，每场战斗现算的，
  //    不是永久属性。之前误加进去把「恢复」的 heal 25 覆盖成了 2。
  [/石肤术/, (k) => ({ def: r2(5, k) })],
  [/地泽术/, (k) => ({ hp: r2(5, k), def: r2(1, k) })],
  [/树精|森林之灵/, (k) => ({ hp: r2(6, k), def: r2(3, k) })],
  [/领主召唤|恶魔召唤/, (k) => ({ atk: r2(5, k), mag: r2(4, k) })],
  [/灵魂献祭|式神/, (k) => ({ mp: r2(7, k), sp: r2(5, k) })],
  [/祝福|礼赞|庇佑/, (k) => ({ hp: r2(8, k), mdef: r2(2, k), mood: 2 })],
  [/治愈|治疗|恢复|复苏|之泉/, (k) => ({ hp: r2(6, k), mdef: r2(1, k) })],
  [/屏障|护盾|盾|晶壁|结界|冰墙|墙$/, (k) => ({ def: r2(3, k), mdef: r2(3, k) })],
  [/召唤|契约/, (k) => ({ mag: r2(4, k), mp: r2(4, k) })],
  [/怒吼|战意/, (k) => ({ atk: r2(4, k), hp: r2(4, k) })],
  [/潜行|传送|闪避/, (k) => ({ spd: r2(2, k), flee: 0.04 })],
  [/附魔|印记/, (k) => ({ atk: r2(2, k), mag: r2(2, k) })],
  [/冥想|启迪|掌控/, (k) => ({ mp: r2(6, k), mpRegen: 0.02 })],
  [/生长|之语|自然/, (k) => ({ hp: r2(5, k), def: r2(2, k) })],
  [/舞|领域|降临/, (k) => ({ mag: r2(3, k), spd: r2(1, k) })],
];

// 名字没命中就按「系」给 —— 每个系的气质不同，别让辅助都长一个样。
const PASSIVE_SERIES = {
  神圣: (k) => ({ hp: r2(6, k), mdef: r2(2, k) }),
  自然: (k) => ({ hp: r2(5, k), def: r2(2, k) }),
  奥术: (k) => ({ mp: r2(6, k), mpRegen: 0.02 }),
  冰霜: (k) => ({ mdef: r2(4, k) }),
  大地: (k) => ({ def: r2(4, k) }),
  风暴: (k) => ({ spd: r2(2, k) }),
  海洋: (k) => ({ hp: r2(5, k) }),
  元素: (k) => ({ mag: r2(3, k), mp: r2(3, k) }),
  星辰: (k) => ({ mag: r2(3, k), mp: r2(3, k) }),
  虚空: (k) => ({ mag: r2(3, k) }),
  恶魔: (k) => ({ atk: r2(3, k), mag: r2(3, k) }),
  灵魂: (k) => ({ mp: r2(5, k), sp: r2(4, k) }),
  精灵: (k) => ({ spd: r2(2, k), mp: r2(3, k) }),
  鲜血: (k) => ({ atk: r2(3, k), hp: r2(4, k) }),
  战技: (k) => ({ atk: r2(3, k), def: r2(2, k) }),
  特殊: (k) => ({ hp: r2(4, k) }),
  生命: (k) => ({ hp: r2(6, k) }),
};

// tier 1~6 的强度系数：C 0.6 / B 0.9 / A 1.2 / M 1.6 / S 2.0 / EX 2.6
const TIER_K = { 1: 0.6, 2: 0.9, 3: 1.2, 4: 1.6, 5: 2.0, 6: 2.6 };

// 2026-11-25：剩下几对「名字撞模板、被动也撞」的辅助技，按 id 各给一项很小的专属加成。
// 只动这几条，其它 55 条一条不碰；量级都是最小档，不影响平衡。
const PASSIVE_ID_TWEAK = {
  sb015: { mdef: 2 },           // 冰墙（和 sb023 旋风盾同签）→ 冰霜偏魔防
  sb023: { spd: 1 },            // 旋风盾 → 风暴偏速度
  sb065: { spd: 1 },            // 风暴结界（和 sb066 大地屏障同签）→ 风暴偏速度
  sb066: { hp: 4 },             // 大地屏障 → 大地偏血
  sb073: { mdef: 2 },           // 净化结界（和 sb072 神圣屏障同签）→ 更偏魔防
  sb096: { mp: 3 },             // 式神召唤（和 sb081 恶魔召唤同签）→ 更偏魔力
  sb116: { hp: 2 },             // 治愈（和 sb115 群体治疗同签）→ 略多血
  sb174: { mp: 4 },             // 生命之泉（和 sb167 死者复苏同签）→ 回蓝侧
  sb185: { hp: 4 },             // 白昼降临（和 sb184 星夜降临同签）→ 白昼偏血
  sb120: { hp: 4 },             // 树精召唤（和 sb122/sb123 同签）→ 树精皮厚
  sb122: { atk: 3 },            // 领主召唤 → 偏物攻
};
// 2026-11-23 用户 m01047：全局战斗单位缩至 1/10；攻防/血量同比缩小。
// 百分比、次数、速度、资源消耗不缩放。
const UNIT = 1;
const r2 = (base, k) => Math.max(UNIT, Math.round(base * k * UNIT));

function passiveOf(row) {
  const k = TIER_K[row.tier] || 1;
  const hit = PASSIVE_NAME.find(([re]) => re.test(row.label));
  const base = hit ? hit[1](k) : (PASSIVE_SERIES[row.srcCat] ? PASSIVE_SERIES[row.srcCat](k) : { hp: r2(4, k) });
  // 2026-11-25：最后几对「名字与系都撞车」的辅助技（同名机制在不同阶各列一次，
  // 或两个系共用一个名字模板）。各给一项很轻的专属属性把它们分开，
  // 量都取最小档（1~6 点 / 1 点速度），叠满也不会改变胜率。
  const tw = PASSIVE_ID_TWEAK[row.id];
  return tw ? { ...base, ...Object.fromEntries(Object.entries(tw).map(([k2, v]) => [k2, (base[k2] || 0) + v])) } : base;
}

// 固定基础伤害 + 属性加成；TUNING.pow 只缩放基础区间，不再是攻击倍率。
const SKILL_BASE = {
  1: [7, 13], 2: [30, 54], 3: [90, 150],
  4: [240, 400], 5: [500, 820], 6: [1200, 2000],
};
const ATTACK_SCALE = { physical: 0.65, magic: 0.75, hybrid: 0.50 };
// 2026-11-24：「战技·X」两段结算（combat.mjs isCompositeSkill：物理段 base×0.6+atk×atkScale 过 def，
// 魔法段 base×0.4+mag×magScale 过 mdef）。之前 magScale 恒为 0，魔法段只剩 base×0.4 吃不到 mag，
// 于是复合招比同阶纯战技低 7~20%（T2 -20% / T3 -15% / T4 -10% / T5 -7%），与「两段各吃一份属性」的意图相反。
// 实测（真实造档面板 + 各阶怪 def/mdef 中位）搜索后取 atk 0.5 / mag 0.15，
// 四个阶相对同阶纯战技的偏差为 +3% / +1% / 0% / +1%。
const COMPOSITE_SCALE = { atk: 0.50, mag: 0.15 };
// 「X·Y」跨系魔法复合（不是「战技·X」）走单段结算，只吃 mag。之前给 hybrid 0.5，
// 相对同阶纯魔法 T3 -26% / T4 -18% / T5 -12% / T6 -7%，等于双系反而挨罚。
// 给 0.70 后只剩 1~5% 的象征性差距，双系不至于变成负收益。
const CROSS_SCALE = 0.70;
// 2026-11-24：法系 cost 原为同阶物理的 3~8 倍（物理走 TUNE 手写小值），
// 导致法师一管蓝只够放 0.9 发六阶招、整条魔法线被资源卡死。
// 现改为「按档统一、法系略高」：物理仍走 TUNE，未覆盖时用这里的 0.6 折。
const COST = { 1: 9, 2: 15, 3: 24, 4: 36, 5: 52, 6: 72 };
const PHYS_COST_RATE = 0.6;
// 2026-11-24 曾加「基础资源回复」—— 每阶学会战斗技能就有的「呼吸回蓝/回体力」，
// 本意是解决「法师一管蓝只够放 0.9 发六阶招」。
// ⚠️ 2026-11-25 用户 m14742 拍板取消：「1、这个回复取消」—— 155 条攻击技卡面
//    全都挂着「习得后每回合回 魔力/体力 +3~8%」，看着像每条技能都给一样的被动，
//    实际 effectsOf 只取最大值。刷屏且误导，全部去掉。
// 蓝不够的问题改由「消耗/资源成长」另找解法，不要再往回加。
const BASE_REGEN = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };

// ── 设定集里写错/写岔的属性（只改归类，不动原 txt）────────────────
// 用户 m07185 在编辑器里给「奥义·暗夜之舞」写的备注是「暗影战斗系的伤害提升20%」，
// 而设定集第 130 行把它列在「星辰」后面 —— 以用户的备注为准。
const ATTR_FIX = {
  "奥义·暗夜之舞": "战技·暗影",
};

// ── 战斗技能的数值档（用户 m07185「你看下战斗技能，数值填一下」）──────
// 改之前 49 条战斗技能是**同阶一个数**（POWER[tier]），所以「重击」和
// 「奥义·虚空湮灭」在三阶前完全等价，挑招只看属性不看招式 —— 这是用户说
// 「数值填一下」要解决的事。这里按招式气质逐条给：
//   pow   倍率（同阶基准上乘一个系数）
//   cost  消耗（同上）
//   crit / pierce / weaken / first  引擎已有字段，按招式的「打法」给
//   firstStrike  首回合额外攻击次数（冲刺）
//   chase        每次攻击之后追加一击的伤害系数（电光一闪）
//   rndMagic     每次攻击附带一次随机元素魔法伤害（系数，元素附魔）
//   ignoreDef    这一击无视防御（虚空湮灭）
//   seriesBoost  对某一系技能的伤害加成（奥义·X之舞）
//   needSeries   需要学会同阶的这一系魔法才放得出来（圣神三连）
//   atkPct/defPct 物理伤害/物防的百分比增减（战意怒吼）
const TUNING = {
  // ── 一阶 ──
  重击: { pow: 1.1, cost: 5, pierce: 0.06 },
  冲刺: { pow: 0.9, cost: 4, crit: 0.08, firstStrike: 1 },
  // ── 二阶 ──
  旋风斩击: { pow: 1.0, cost: 6, crit: 0.04 },
  战意怒吼: { atkPct: 0.1, defPct: -0.1, guard: 0.18 },
  狂怒击: { pow: 1.06, cost: 7, crit: 0.08 },
  暗影冲击: { pow: 1.02, cost: 6, pierce: 0.06 },
  水流斩击: { pow: 1.0, cost: 6, weaken: 0.04 },
  圣击: { pow: 0.96, cost: 7, needSeries: "神圣" },
  超重剑: { pow: 1.16, cost: 8, pierce: 0.1 },
  冰霜斩击: { pow: 1.02, cost: 6, weaken: 0.05 },
  // ── 三阶 ──
  粉碎之拳: { pow: 1.07, cost: 10, pierce: 0.12 },
  电光一闪: { pow: 0.93, cost: 9, chase: 0.15 },
  魔剑侵袭: { pow: 1.04, cost: 10 },
  阴影潜行: { spd: 2, flee: 0.05 },
  引导箭: { pow: 1.01, cost: 9, crit: 0.12 },
  超重击: { pow: 1.11, cost: 11, pierce: 0.12 },
  闪电冲击: { pow: 1.04, cost: 9, crit: 0.06 },
  圣刃: { pow: 1.0, cost: 10, needSeries: "神圣" },
  // ── 四阶 ──
  虚幻魔剑: { pow: 1.04, cost: 13 },
  守护晶壁: { def: 5, mdef: 5, guard: 0.3 },
  音速突袭: { pow: 1.0, cost: 11, crit: 0.16 },
  暴风狙击: { pow: 1.1, cost: 14, crit: 0.1 },
  重力冲击: { pow: 1.08, cost: 13, weaken: 0.06 },
  雷熔魔剑: { pow: 1.06, cost: 13 },
  冻结之刃: { pow: 1.02, cost: 13, weaken: 0.06 },
  星光辉刃: { pow: 1.07, cost: 14 },
  流星圣刃: { pow: 1.08, cost: 14 },
  炽焰切割: { pow: 1.05, cost: 13 },
  风压切割: { pow: 1.04, cost: 13, crit: 0.05 },
  // 2026-11-25 逐技能数值细化：这对撞车（星光辉刃 1.07 / 噬魂影刃 1.05+吸血）见上两行改动。
  噬魂影刃: { pow: 1.05, cost: 14, heal: 8 },
  神圣风暴: { pow: 1.08, cost: 14, needSeries: "神圣" },
  次元之刃: { pow: 1.09, cost: 15, pierce: 0.1 },
  虚空穿梭: { spd: 3, flee: 0.05, guard: 0.24 },
  元素附魔: { rndMagic: 0.12, mag: 3, atk: 3 },
  二之太刀·斩魔剑: { pow: 1.1, cost: 15, crit: 0.08 },
  阴影传送: { spd: 3, flee: 0.05, guard: 0.2 },
  // ── 五阶（奥义）──
  "奥义·星辉斩": { pow: 1.06, cost: 18 },
  "奥义·元素之舞": { seriesBoost: ["烈焰", "冰霜", "雷电", "风暴", "大地", "海洋", "奥术", "元素"], v: 0.2 },
  "奥义·粉碎冲击": { pow: 1.12, cost: 19, pierce: 0.15 },
  "奥义·毒蛇震击": { pow: 1.0, cost: 17, weaken: 0.1 },
  "奥义·螺旋刺击": { pow: 1.02, cost: 17, crit: 0.1 },
  "奥义·虚空湮灭": { pow: 1.0, cost: 20, ignoreDef: 1 },
  "奥义·神圣审判": { pow: 1.04, cost: 19, needSeries: "神圣" },
  "奥义·熔岩魔焰": { pow: 1.07, cost: 18 },
  "奥义·灵魂收割": { pow: 1.04, cost: 18, heal: 10 },
  "奥义·流星轰击": { pow: 1.1, cost: 19 },
  "奥义·星光之舞": { seriesBoost: ["星辰"], v: 0.2 },
  "奥义·暗夜之舞": { seriesBoost: ["暗影"], v: 0.2 },
  "奥义·虚空之舞": { seriesBoost: ["虚空"], v: 0.2 },
};

// ── 法术的「招式气质」（2026-11-25 用户 m03479「找几个不同等级的技能模拟一下，
//    然后再制定全部技能的数值」）──────────────────────────────────
//
// 改之前 111 条法术攻击是**同阶一个数**：
//   T2 火球/冰刃/雷击/石之枪/奥术飞弹/圣光术/暗影箭… 23 条一字不差 30~54 + 魔攻×0.75
//   T3 22 条 90~150、T4 19 条 240~400、T5 19 条 500~820、T6 5 条 1200~2000
// ⇒ 挑招只看属性不看招式，「火球」和「陨石冲击」在三阶前完全等价。
// 物理侧早就靠 TUNING 逐条给过了，这次只补法术这一边。
//
// 做法分两层，都不改同阶总量（对齐在下面 normalizeMagic() 里）：
//   ① MAGIC_STYLE —— 按名字认「这一招是怎么打的」，给 倍率/消耗/附带效果
//      单发弹 → 便宜、略低、易暴击；范围爆发 → 贵、高伤；
//      贯穿 → 破防；连击 → 多段追加；诅咒 → 削敌攻；噬取 → 吸血
//   ② 每条的确定性小抖动（±5%，由 id 哈希算，不随机）
//      —— 保证「同阶同型的两个招」也不会完全一样，而且每次重跑结果一致。
//
// ⚠️ 归一化必须保留：用户要的是「招与招之间有差异」，不是「整体变强/变弱」。
//    每阶按 pow 均值归 1，胜率与原来持平（_probe_tune.mjs 实测复核）。
const MAGIC_STYLE = [
  // [正则, 名称, pow 系数, 消耗增减(比例), 附带字段]
  // 顺序即优先级：先认「终结级」，再认范围/贯穿这类更强的气质。
  [/终结|末日|天击|黄道|世界|坠落|奇点|狄拉克|庭园|审判/, "终结", 1.16, 0.16, {}],
  [/陨石|星陨|群星陨落|星辰陨落|流星|星雨|群星/, "陨星", 1.10, 0.08, { pierce: 0.06 }],
  // ⚠️ 这里不用 chase：effectsOf 对 `sk.chase` 的汇总**没有 isPassive 闸**
  //（电光一闪的 chase 本来就是设计成永久被动的），挂在法术上会变成
  //「学会连环闪电 ⇒ 之后每次攻击都 +12%」，那是被动不是招式。
  [/弹幕|连环|之雨|暴风雪|毁灭之雨|混乱之雨/, "连击", 0.86, -0.02, { crit: 0.10 }],
  [/枪|矛|穿刺|音爆|千针/, "贯穿", 0.96, -0.04, { pierce: 0.08 }],
  [/刃|切割|镰|撕裂/, "锋刃", 1.0, -0.02, { crit: 0.06 }],
  [/风暴|飓风|领域|新星|爆破|爆裂|冲击|爆炸/, "爆发", 1.08, 0.08, {}],
  [/诅咒|毒|痛苦/, "削弱", 0.90, -0.04, { weaken: 0.08 }],
  [/之舞|闪烁|跳跃|闪耀|光线|一闪|突袭/, "灵动", 0.94, -0.10, { crit: 0.05 }],
  [/吞噬|吸取|噬/, "噬取", 0.95, -0.02, { heal: 10 }],
  // 兜底：单发直击 —— 但按「系」再分一层，否则一阶二十条法术全落进同一个桶。
  // 每个系的打法不一样：冰封、疾雷、重击、炙烧、涌流、侵蚀、血刃、虚空、生机、奥能、圣光。
  [null, "直击", 1.0, 0, {}],
];

// 「直击」兜底再按系细分的骑马字段（只在名字规则完全没命中时用）
const MAGIC_SERIES_STYLE = {
  雷电: { name: "疾雷", pow: 1.0, cost: 0, fields: { crit: 0.06 } },
  大地: { name: "重击", pow: 1.04, cost: 0.04, fields: { pierce: 0.06 } },
  烈焰: { name: "炙烧", pow: 1.05, cost: 0.04, fields: {} },
  海洋: { name: "涌流", pow: 0.97, cost: -0.05, fields: {} },
  暗影: { name: "侵蚀", pow: 0.98, cost: -0.02, fields: { weaken: 0.05 } },
  鲜血: { name: "血刃", pow: 1.0, cost: 0, fields: { heal: 6 } },
  星辰: { name: "虚空", pow: 1.02, cost: 0.02, fields: { pierce: 0.05 } },
  虚空: { name: "虚空", pow: 1.03, cost: 0.03, fields: { pierce: 0.05 } },
  自然: { name: "生机", pow: 0.98, cost: -0.02, fields: { heal: 8 } },
  生命: { name: "生机", pow: 0.98, cost: -0.02, fields: { heal: 8 } },
  灵魂: { name: "摄魂", pow: 0.99, cost: 0, fields: { weaken: 0.04 } },
  精灵: { name: "生机", pow: 0.98, cost: -0.02, fields: { heal: 8 } },
  奥术: { name: "奥能", pow: 1.02, cost: 0.02, fields: { crit: 0.05 } },
  元素: { name: "奥能", pow: 1.02, cost: 0.02, fields: { crit: 0.05 } },
  神圣: { name: "圣光", pow: 1.02, cost: 0.02, fields: {} },
  恶魔: { name: "噬魂", pow: 1.02, cost: 0.02, fields: { heal: 5 } },
  特殊: { name: "侵蚀", pow: 0.98, cost: -0.02, fields: { weaken: 0.05 } },
  风暴: { name: "疾风", pow: 1.0, cost: 0, fields: { crit: 0.05 } },
};

function magicStyleOf(id, label, series) {
  const byId = MAGIC_STYLE_BY_ID[id];
  if (byId) {
    const hit = MAGIC_STYLE.find(([, name]) => name === byId);
    if (hit) return { name: hit[1], pow: hit[2], cost: hit[3], fields: hit[4] };
  }
  for (const [re, name, pow, cost, fields] of MAGIC_STYLE) {
    // 兜底那一项（re === null）先跳过，留给按系细分
    if (!re) continue;
    if (re.test(label)) return { name, pow, cost, fields };
  }
  const bySeries = MAGIC_SERIES_STYLE[series];
  if (bySeries) return bySeries;
  return { name: "直击", pow: 1, cost: 0, fields: {} };
}

// 按 id 点名覆盖气质：名字规则认不出来的，以及同阶全是「终结」导致又变回一个数的情况。
// 取的是「这一招在设定集里是什么打法」，不是数值偏好 —— 六阶六条终结各有各的形态。
const MAGIC_STYLE_BY_ID = {
  // 六阶（EX）：六条不能都套「终结」同一个桶，否则又回到「同阶一个数」
  sb203: "终结",   // 世界终结
  sb204: "陨星",   // 末日烈阳 —— 烈阳坠落
  sb207: "噬取",   // 枯渇庭园 —— 吸干
  sb208: "终结",   // 狄拉克之海
  sb209: "陨星",   // 天空坠落
  sb210: "连击",   // 黄道十二宫 —— 十二宫连打
  // 一阶（C）：三条只差一个数太敷衍，按名字分开
  sb001: "爆发",   // 魔法射手
  sb002: "直击",   // 魔力弹
  sb006: "削弱",   // 侵蚀弹 —— 侵蚀
};

// 由 id 算的确定性抖动（不调 Math.random，重跑结果稳定）
const hashId = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};
const jitterOf = (id, span) => ((hashId(id) % 1001) / 1000 - 0.5) * 2 * span;

// 2026-11-25：取整之后仍有几对法术撞成同一个区间（燃烧/奥术爆破 都在 T2、气质不同但落点相同）。
// 按 id 给一个很小的倍率偏移把它们分开；量级 ≤3%，不影响强度。
const MAGIC_POW_ADJUST = {
  sb012: 0.97,   // 燃烧 —— 持续烧，单下略低
  sb032: 1.03,   // 奥术爆破 —— 爆发，单下略高
};

const round2 = (v) => Math.round(v * 100) / 100;

// ── 按 id 点名的机制（2026-11-22 用户 m02702「参考其中几个备注把效果补齐」）──
// 用户给技能树写了几条备注，说这些技能的「备注里写的事」还没接：
//   「按照同阶学会的 6 个元素属性数量加成，每学会一个加成就多一层」
//       → 魔法射手 / 元素弹雨 / 聚焦之虹  三条：scaleByElements
//   「提升全部 6 元素魔法（包括元素系）魔法的伤害，被动」
//       → 元素之舞：seriesBoost 六系 + 奥术/元素
//   「所有魔法消耗减少 50%」
//       → 魔力之泉：mpCostRate 0.5（effectsOf 会翻成 0.5，正好到封顶下限）
//
// ⚠️ 用 id 而不是名字，是因为设定集里有同名技能（「圣光术」「奥术爆破」各两条），
//    名字匹配会连坐。id 是生成脚本自己按顺序编的，稳。
//
// 传送/虚空信标/星辰坐标 不在表里：那三条的「功能」不存在技能字段上，
// 而是按「学会没学会」判定（见 alchemy.mjs 的 hasTeleportSkill + world.mjs 的 travel_city）。
const MECHANIC_BY_ID = {
  // 魔法射手（一阶）：每学会一种同阶六元素，这一招多 10% 伤害
  sb001: { scaleByElements: 0.1 },
  // 元素弹雨（三阶）：同上，起点更高一档
  sb068: { scaleByElements: 0.15 },
  // 聚焦之虹（五阶）：同上，最高一档
  sb162: { scaleByElements: 0.2 },
  // 元素之舞（四阶，被动）：六元素 + 奥术/元素 全部 +20%
  sb110: { seriesBoost: ["烈焰", "冰霜", "雷电", "风暴", "大地", "海洋", "奥术", "元素"], seriesBoostV: 0.2 },
  // 魔力之泉（六阶）：所有魔法消耗 -50%
  sb205: { mpCostRate: 0.5 },
};

const out = [];
const seenLabel = new Map();
let seq = 0;

for (const r of rows) {
  // 系：括号里第一段优先（战技·暗影 → 战技；烈焰·风暴 → 烈焰），否则用行首前缀
  let series = (r.attr ? r.attr.split("·")[0] : "") || r.prefix;
  if (SERIES_ALIAS[series]) series = SERIES_ALIAS[series];
  const group = GROUP_OF_SERIES[series];
  if (!group) {
    console.error(`!! 分不了组：${r.label}（${r.attr} / 前缀 ${r.prefix}）`);
    continue;
  }
  seq += 1;
  const id = `sb${String(seq).padStart(3, "0")}`;
  const isSupport = SUPPORT.has(r.label);
  const kind = isSupport ? "life" : "attack";
  const physical = series === "战技";
  const attr = ATTR_FIX[r.label] || r.attr || series;
  const tune = TUNING[r.label] || {};
  // 2026-11-25：法术攻击技的「招式气质」（见 MAGIC_STYLE）。
  // 物理侧本来就有 TUNING 逐条给，这里只补法术这一边；life 辅助不动。
  const style = kind === "attack" && !physical ? magicStyleOf(id, r.label, series) : null;
  // 确定性小抖动（±5%）：同阶同型的两个招也不至于一模一样。物理侧沿用 TUNING 的 pow，不加抖动。
  const stylePow = style ? style.pow * (1 + jitterOf(id, 0.05)) * (MAGIC_POW_ADJUST[id] ?? 1) : 1;
  const powMul = tune.pow ?? stylePow;
  // 图标按最终 attr 挑（奥义·暗夜之舞 修正成暗影之后要拿暗影那把剑）
  const iconKey = group === "combat"
    ? iconOfCombat({ label: r.label, attr }, series)
    : (ICON_BY_ID[id] || ICON_OF_SERIES[series] || "arcane");
  const row = {
    id,
    label: r.label,
    tier: r.tier,
    tierKey: r.tierKey,
    group,
    cat: group,
    srcCat: series,
    attr,
    element: physical ? "physical" : "magic",
    kind,
    // power 仅保留为旧档兼容字段；战斗读取下面的区间与属性加成。
    power: kind === "attack" ? round2((SKILL_BASE[r.tier][0] + SKILL_BASE[r.tier][1]) / 20 * powMul) : 0,
    damageMin: kind === "attack" ? Math.round(SKILL_BASE[r.tier][0] * powMul) : 0,
    damageMax: kind === "attack" ? Math.round(SKILL_BASE[r.tier][1] * powMul) : 0,
    atkScale: kind === "attack" && (physical || attr.includes("战技·")) ? (attr.includes("战技·") ? COMPOSITE_SCALE.atk : ATTACK_SCALE.physical) : 0,
    // 「战技·X」的魔法段要真的吃到魔攻，否则 base×0.4 单独过 mdef 必然低于同阶纯战技。
    // 「X·Y」跨系魔法复合走单段，给 CROSS_SCALE（略显双系的象征差，不再按 hybrid 0.5 罚）。
    magScale: kind === "attack"
      ? (attr.includes("战技·") ? COMPOSITE_SCALE.mag : (physical ? 0 : (attr.includes("·") ? CROSS_SCALE : ATTACK_SCALE.magic)))
      : 0,
    cost: tune.cost ?? Math.max(1, Math.round(COST[r.tier] * (physical ? PHYS_COST_RATE : 1) * (style ? 1 + style.cost : 1))),
    // 2026-11-24：每阶学会战斗技就有的基础呼吸回复（effectsOf 里按「取最大」汇总，不累加）
    baseMpRegen: kind === "attack" ? (BASE_REGEN[r.tier] ?? 0) : 0,
    baseSpRegen: kind === "attack" ? (BASE_REGEN[r.tier] ?? 0) : 0,
    icon: iconKey,
  };
  // 气质附带的打法（和 TUNING 那批字段同名，走同一套消费端）
  if (style) {
    for (const [k, v] of Object.entries(style.fields)) {
      if (row[k] === undefined) row[k] = v;
    }
  }
  if (kind === "life") {
    // 辅助技也耗对应资源；治疗量按同阶血量校准。
    if (HEAL_WORDS.test(r.label)) row.heal = Math.round(SKILL_BASE[r.tier][1] * 0.9);
    else row.guard = Math.min(0.5, 0.12 + r.tier * 0.06);
    // 用户 m07519：辅助技能要有永久被动加成，学会就生效。
    Object.assign(row, passiveOf(row));
  }
  // 招式自带的数值（暴击/破防/削攻/额外一击/随机附魔/无视防御/系别加成/前置魔法）
  for (const k of [
    "crit", "pierce", "weaken", "first",
    "firstStrike", "chase", "rndMagic", "ignoreDef",
    "atkPct", "defPct", "needSeries",
  ]) {
    if (tune[k] !== undefined) row[k] = tune[k];
  }
  if (tune.seriesBoost) {
    row.seriesBoost = tune.seriesBoost.slice();
    row.seriesBoostV = tune.v ?? 0.2;
  }
  // 2026-11-22 用户 m02702：备注里点名的那几条机制（见 MECHANIC_BY_ID）。
  // 放在 TUNING 之后，所以它给的字段优先级更高（TUNING 是「招式数值」，这里是「机制」）。
  const mech = MECHANIC_BY_ID[id];
  if (mech) Object.assign(row, mech);
  // 2026-11-24 描述审计（docs/描述审计报告.md 第 6、7 行）：
  //   ① 原来 life 的 desc 写「（设定集 C 阶）」—— 「设定集」是内部资产名，玩家看到会
  //      以为是游戏里的道具；改成世界观说法「秘传 · C 阶」。
  //   ② 原来同名技能会往 desc 里追加「（与 X 阶同名，设定集在不同阶各列了一次）」，
  //      那是写给自己看的备注，按规范第三节第 2 条绝不能进玩家文案 —— 挪去 stderr 日志。
  // 数值一律不在 desc 里承载：卡面上 effectText = describeSkill(id) 已经由字段生成
  // （基础区间 / 物攻魔攻系数 / 破防 / 回蓝…），desc 只留一句风味。
  row.desc = kind === "life"
    ? `${series}系的辅助招式（秘传 · ${r.tierKey} 阶）。`
    : `${series}系${physical ? "战技" : "魔法"}，基础伤害 ${row.damageMin}～${row.damageMax}${row.atkScale ? ` + 物攻×${row.atkScale}` : ""}${row.magScale ? ` + 魔攻×${row.magScale}` : ""}。`;
  if (seenLabel.has(r.label)) {
    console.warn(`  · 同名技能：${r.label}（${seenLabel.get(r.label)} / ${r.tierKey} 阶）—— 只记日志，不写进 desc`);
  } else {
    seenLabel.set(r.label, `${r.tierKey} 阶`);
  }
  out.push(row);
}

// ── 归一化：法术攻击的「同阶总量」不许变 ────────────────────────────
// 用户要的是「招与招之间有差异」，不是「法术整体变强/变弱」。
// 所以把每阶法术攻击的 pow 均值归回 1（只缩放伤害区间，消耗按各自气质保留）。
// 这样 _probe_tune.mjs 的胜率/回合数应与改动前持平，差异只体现在「挑哪一招」。
function normalizeMagic() {
  const byTier = {};
  for (const x of out) {
    if (x.kind !== "attack" || x.element !== "magic") continue;
    (byTier[x.tier] ||= []).push(x);
  }
  for (const [t, list] of Object.entries(byTier)) {
    const base = SKILL_BASE[Number(t)];
    const mean = list.reduce((a, x) => a + x.damageMax / base[1], 0) / list.length;
    if (!(mean > 0)) continue;
    const k = 1 / mean;
    for (const x of list) {
      x.damageMin = Math.max(1, Math.round(x.damageMin * k));
      x.damageMax = Math.max(x.damageMin + 1, Math.round(x.damageMax * k));
      x.power = round2((x.damageMin + x.damageMax) / 20);
    }
  }
}
// ── 2026-12-06 用户 m01215：「你魔法武器额外加魔攻不就行了，把数值补回来」 ──
// 魔法技吃不到武器区间（combat.mjs scaledDamage 的第 5 参），缺口改由「法系武器自己的魔攻」补：
// alchemy.mjs 里 STAFF_MAG_RATIO = 1.33，法系主手 mag = max(原值, 区间中位 × 1.33)。
// 所以这里不再对技能本体加权（原来是 1.12~1.65，会与法杖补的魔攻重复计算），保留函数只作开关。
const MAGIC_TIER_MUL = { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 };
function boostMagic() {
  for (const x of out) {
    if (x.kind !== "attack" || x.element !== "magic") continue;
    const k = MAGIC_TIER_MUL[x.tier];
    if (!k || k === 1) continue;
    x.damageMin = Math.max(1, Math.round(x.damageMin * k));
    x.damageMax = Math.max(x.damageMin + 1, Math.round(x.damageMax * k));
    x.power = round2((x.damageMin + x.damageMax) / 20);
    if (x.desc) x.desc = x.desc.replace(/基础伤害 \d+～\d+/, `基础伤害 ${x.damageMin}～${x.damageMax}`);
  }
}
// 2026-12-31 技术债修复：重跑脚本绝不能把已校准的 desc 洗回归一化前的旧值。
// 原来 row.desc 在 normalizeMagic() 之前用归一化前的 damageMin/Max 拼好，
// 归一化只替换了「基础伤害 N～M」里魔法技的那段数字，T4~T6 另有 59 条
// 在后续单招微调/归一化轮次中改过区间却没同步 desc（如 sb203 世界终结：
// 真实区间 1256~2094，旧 desc 却写 1327～2212），一重跑就会把校准洗回去。
// 统一口径：归一化/微调全部跑完之后，按**最终** row 字段重算每一条 desc，
// 与 alchemy.mjs 的 describeSkill(id) 使用的 damageMin/damageMax/atkScale/magScale 同源。
// 同时把用户 2026-12-02 拍板的三处重名技能改名（见 _rename_dupes.mjs / CHANGELOG.md）
// 固化进生成口径，免得重跑把 sb070/sb072/sb103 洗回原名。
const FINAL_LABEL = {
  sb070: "奥术崩解", // 原「奥术爆破」（低阶 sb032 保留原名）
  sb072: "圣光壁垒", // 原「神圣屏障」（低阶 sb035 保留原名）
  sb103: "深渊漩涡", // 原「水龙卷」（低阶 sb060 保留原名）
};
function describeRow(row) {
  if (row.kind === "life") return `${row.srcCat}系的辅助招式（秘传 · ${row.tierKey} 阶）。`;
  const scale = row.atkScale ? ` + 物攻×${row.atkScale}` : "";
  const mscale = row.magScale ? ` + 魔攻×${row.magScale}` : "";
  return `${row.srcCat}系${row.element === "physical" ? "战技" : "魔法"}，基础伤害 ${row.damageMin}～${row.damageMax}${scale}${mscale}。`;
}

normalizeMagic();
// ⚠️ 必须放在 normalizeMagic 之后：归一化会把每阶均值拉回 1，顺序错了会被洗掉。
boostMagic();
for (const row of out) {
  if (FINAL_LABEL[row.id]) row.label = FINAL_LABEL[row.id];
  row.desc = describeRow(row);
}

// ── 统计 ──────────────────────────────────────────────────
const byGroup = {};
const byTier = {};
const bySeries = {};
for (const x of out) {
  byGroup[x.group] = (byGroup[x.group] || 0) + 1;
  byTier[x.tier] = (byTier[x.tier] || 0) + 1;
  bySeries[x.srcCat] = (bySeries[x.srcCat] || 0) + 1;
}
console.log(`设定集「战技&魔法」共 ${rows.length} 条，生成 ${out.length} 条`);
console.log("分组：", JSON.stringify(byGroup));
console.log("阶位：", JSON.stringify(byTier));
console.log("系  ：", JSON.stringify(bySeries));
console.log(`辅助 ${out.filter((x) => x.kind === "life").length} / 攻击 ${out.filter((x) => x.kind === "attack").length}`);

if (!WRITE) {
  console.log("\n── 法术攻击的招式气质（预览）──");
  const mags = out.filter((x) => x.kind === "attack" && x.element === "magic");
  for (const t of [1, 2, 3, 4, 5, 6]) {
    const g = mags.filter((x) => x.tier === t);
    if (!g.length) continue;
    console.log(`\nT${t}（${g.length} 条）`);
    for (const x of g) {
      const st = magicStyleOf(x.id, x.label, x.srcCat);
      console.log(
        `  ${x.id} ${x.label.padEnd(10, "　")} ${st.name.padEnd(3, "　")} d=${x.damageMin}~${x.damageMax} cost=${x.cost}` +
        (x.pierce ? ` pierce=${x.pierce}` : "") + (x.crit ? ` crit=${x.crit}` : "") +
        (x.chase ? ` chase=${x.chase}` : "") + (x.weaken ? ` weaken=${x.weaken}` : "") + (x.heal ? ` heal=${x.heal}` : ""),
      );
    }
  }
  console.log("\n（预览模式，没写文件。加 --write 才覆盖 skillbook.mjs）");
  process.exit(0);
}

// ── 写 skillbook.mjs ─────────────────────────────────────
const HEAD = `/**
 * 设定集《技能精通.txt》「战技&魔法」整段导出的技能表。
 *
 * ⚠️ 本文件由 \`game/scripts/_gen_skillbook.mjs\` 生成，**不要手改**。
 *    改设定集 → 改 \`_ref/witch/技能精通.txt\` → 重跑生成脚本 → 重启 3203。
 *
 * 用户 m03384/m03386（2026-11-17）：「你又给我瞎做，你根本就没有按照这个来，删掉之前版本的技能」
 *   ⇒ 技能表唯一真源是设定集第 39-135 行，旧的手写技能（铁壁/反击/风车/突击/弓术/火焰箭/箭雨/致命箭/魔导器四条…）全部作废。
 *
 * 归类口径（用户 m03259 定的四组 + 炼金）：
 *   战斗 = 战技（含「战技·X」复合）
 *   元素 = 元素/烈焰/冰霜/雷电/风暴/大地/海洋/奥术
 *   生命 = 神圣/暗影/自然/恶魔/鲜血/生命/灵魂/精灵/精神/特殊
 *   星空 = 星辰/虚空
 *
 * \`attr\` 里的「·」是设定集原文，复合判定见 combat.mjs 的 isCompositeSkill()
 * （只有「战技·X」才是物伤+魔伤两段；「烈焰·风暴」这类是两个魔法系）。
 *
 * 共 ${out.length} 条。
 */

const row = (x) => x;

export const SKILL_BOOK = [
`;

const body = out
  .map((x) => {
    const parts = [
      `id: ${JSON.stringify(x.id)}`,
      `label: ${JSON.stringify(x.label)}`,
      `tier: ${x.tier}`,
      `tierKey: ${JSON.stringify(x.tierKey)}`,
      `group: ${JSON.stringify(x.group)}`,
      `cat: ${JSON.stringify(x.cat)}`,
      `srcCat: ${JSON.stringify(x.srcCat)}`,
      `attr: ${JSON.stringify(x.attr)}`,
      `element: ${JSON.stringify(x.element)}`,
      `kind: ${JSON.stringify(x.kind)}`,
      `power: ${x.power}`,
      `damageMin: ${x.damageMin || 0}`,
      `damageMax: ${x.damageMax || 0}`,
      `atkScale: ${x.atkScale || 0}`,
      `magScale: ${x.magScale || 0}`,
      `cost: ${x.cost}`,
      `icon: ${JSON.stringify(x.icon)}`,
    ];
    if (x.heal) parts.push(`heal: ${x.heal}`);
    if (x.guard) parts.push(`guard: ${x.guard}`);
    // 用户 m07519：辅助技能的被动加成（学会就永久生效，消费端在 alchemy.mjs effectsOf）
    for (const k of ["atk", "mag", "def", "mdef", "spd", "hp", "mp", "sp"]) {
      if (x[k]) parts.push(`${k}: ${x[k]}`);
    }
    if (x.mpRegen) parts.push(`mpRegen: ${x.mpRegen}`);
    if (x.spRegen) parts.push(`spRegen: ${x.spRegen}`);
    if (x.flee) parts.push(`flee: ${x.flee}`);
    if (x.mood) parts.push(`mood: ${x.mood}`);
    // 用户 m07185：战斗招式的逐条数值（暴击/破防/额外一击/随机附魔/无视防御…）
    for (const k of [
      "crit", "pierce", "weaken", "first",
      "firstStrike", "chase", "rndMagic", "ignoreDef",
      "atkPct", "defPct", "needSeries",
    ]) {
      if (x[k] !== undefined) parts.push(`${k}: ${JSON.stringify(x[k])}`);
    }
    if (x.seriesBoost) {
      parts.push(`seriesBoost: ${JSON.stringify(x.seriesBoost)}`);
      parts.push(`seriesBoostV: ${x.seriesBoostV}`);
    }
    // 2026-11-22 用户 m02702：备注里点名的机制字段（见 MECHANIC_BY_ID）
    //   scaleByElements —— 按「同阶学会的六元素数量」每层加伤害（魔法射手/元素弹雨/聚焦之虹）
    //   mpCostRate     —— 魔法消耗倍率（魔力之泉 0.5 = 打五折）
    if (x.scaleByElements) parts.push(`scaleByElements: ${x.scaleByElements}`);
    // 2026-11-24：基础资源回复也要序列化进 skillbook，否则改了等于没改
    if (x.baseMpRegen) parts.push(`baseMpRegen: ${x.baseMpRegen}`);
    if (x.baseSpRegen) parts.push(`baseSpRegen: ${x.baseSpRegen}`);
    if (x.mpCostRate !== undefined) parts.push(`mpCostRate: ${x.mpCostRate}`);
    parts.push(`desc: ${JSON.stringify(x.desc)}`);
    return `  { ${parts.join(", ")} },`;
  })
  .join("\n");

const TAIL = `
];

export const SKILL_BOOK_BY_ID = new Map(SKILL_BOOK.map((x) => [x.id, x]));

export const SKILL_GROUP_LABEL = {
  combat: "战斗",
  element: "元素",
  life: "生命",
  star: "星空",
};

void row;
`;

fs.writeFileSync(OUT, HEAD + body + TAIL, "utf8");
console.log(`\n已写 ${OUT}（${out.length} 条）`);
