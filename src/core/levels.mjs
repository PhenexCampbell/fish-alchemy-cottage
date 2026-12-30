// 等级系统（用户 m02685 提出，m03197 拍板 1A/2A/3A/4A/5A/6A/7A）。
//
// 两条经验线，分开记等级：
//   · alchemyLv —— 炼金术等级：炼成一锅就加，决定「能炼几阶配方 / 能学几阶技能」。
//   · battleLv  —— 战斗等级：打退怪物加，决定「能学几阶战斗技能」。
//
// 阶位（tier）是真正生效的那一层：10 级以下 = 一阶，11~20 = 二阶，21~30 = 三阶，31~40 = 四阶。
// 配方、材料、技能、怪物各自有阶，等级不到就练不动 / 学不会 / 打不过。
//
// 数值口径（用户 m03197 原话）：
//   「1-10 每级+100 11开始 每级 +200 21开始每级+300 这样 31开始+400」
//   → 升到下一级需要的经验按这个增量往上叠，不是固定值。
//
// 2026-11-12 用户 m20052：「我建议龙眠雪山加到Lv.4」⇒ 阶位上限从 3 提到 4（31~40 级）。
// 四阶是「龙眠雪山」那一档 —— 冰 + 龙属性，只有练到 31 级才够。

// 用户 m05875（2026-11-17）：「EX是 100+ 没有等级上限，100-999这样」
// ⇒ 等级开到 999，100 级以上全部算六阶（EX）。六阶就是顶点档，不会再出七阶。
export const MAX_LEVEL = 999;
export const MAX_TIER = 6;
/** 六阶从几级开始 —— 100 级以上通通 EX。 */
export const EX_LEVEL = 100;
/** 属性成长的天花板：100 级以后数值不再涨，等级只用来点天赋、记成就。 */
export const GROWTH_CAP_LEVEL = 100;

/** 升到下一级所需的经验。 */
export function expToNext(level) {
  const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level) || 1));
  if (lv <= 10) return lv * 100; // 1级100 … 10级1000
  if (lv <= 20) return 1000 + (lv - 10) * 200; // 11级1200 … 20级3000
  if (lv <= 30) return 3000 + (lv - 20) * 300; // 21级3300 … 30级6000
  if (lv <= 40) return 6000 + (lv - 30) * 400; // 31级6400 … 40级10000
  if (lv <= 50) return 10000 + (lv - 40) * 500; // 41级10500 … 50级15000
  if (lv <= 60) return 15000 + (lv - 50) * 600; // 51级15600 … 60级21000
  if (lv <= 70) return 21000 + (lv - 60) * 800; // 61级21800 … 70级29000
  if (lv <= 80) return 29000 + (lv - 70) * 1100; // 71级30100 … 80级40000
  if (lv <= 90) return 40000 + (lv - 80) * 1500; // 81级41500 … 90级55000
  if (lv <= 100) return 55000 + (lv - 90) * 2000; // 91级57000 … 100级75000
  // 用户 m05875：100 级以后没有等级上限（到 999）。
  // 这一段只是「把数读出来」，属性成长已经封在 100 级（见 GROWTH_CAP_LEVEL），
  // 所以再往上纯属刷记录，别让它涨得太离谱就行。
  return 75000 + (lv - 100) * 3000; // 101级78000 … 999级 2,772,000
}

/** 从 1 级练到 level 级一共要多少经验（面板上显示进度用）。 */
export function cumExpFor(level) {
  const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level) || 1));
  let sum = 0;
  for (let i = 1; i < lv; i++) sum += expToNext(i);
  return sum;
}

/** 等级 → 阶位。20 级一档（对齐新版）：1~19 C / 20~39 B / 40~59 A / 60~79 M / 80~99 S / 100+ EX。 */
export function tierOfLevel(level) {
  const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level) || 1));
  // 20 级一档：1~19→1，20~39→2，40~59→3，60~79→4，80~99→5，100 以上→6。
  // 用户 m05875：100 级往上全是六阶（EX），阶位封顶在 6，不会再出七阶。
  return Math.max(1, Math.min(MAX_TIER, Math.floor(lv / 20) + 1));
}

export const TIER_LABEL = { 1: "一阶", 2: "二阶", 3: "三阶", 4: "四阶", 5: "五阶", 6: "六阶" };

/** 新版（v2）那套阶位字母，一阶=C … 六阶=EX。界面想显示「B 二阶」时用它配。 */
export const TIER_KEY = { 1: "C", 2: "B", 3: "A", 4: "M", 5: "S", 6: "EX" };
/** 新版阶位中文名。 */
export const TIER_TITLE = { 1: "初阶", 2: "中阶", 3: "高阶", 4: "大师", 5: "使者", 6: "传奇" };

/**
 * 这一阶最低要几级才够（一阶 1、二阶 11、三阶 21、四阶 31）。
 * 用户 m08379：卡片上要直接写「需要 Lv.20」这种具体等级，
 * 界面上好几处原来各自拼 `(tier-1)*10+1`，拼错了不好查，统一走这里。
 */
export function tierMinLevel(tier) {
  const t = Math.max(1, Math.min(MAX_TIER, Math.floor(tier) || 1));
  return t === 1 ? 1 : (t - 1) * 20;
}

/** 一阶/二阶/三阶/四阶对应的「炼金品质分加成」（用户 m02705「品质这块也可以按照等级加成」）。 */
export const TIER_QUALITY_BONUS = { 1: 0, 2: 8, 3: 16, 4: 26, 5: 38, 6: 52 };

/** 越阶罚分：每高出一阶，炼金品质分扣 14（同时更容易炸锅）。 */
export const TIER_OVERSHOOT_PENALTY = 14;

/** 采集「多带一件」的概率（用户拍板 3A：按概率多给件数，不动背包结构）。 */
export const TIER_GATHER_EXTRA = { 1: 0, 2: 0.3, 3: 0.55, 4: 0.8, 5: 1.05, 6: 1.3 };

/** 炼成经验：按产物阶位给（用户「一级的物品，每次+10点，二级+20点」，三阶定 +40，四阶 +70）。 */
export const ALCHEMY_EXP = { 1: 30, 2: 40, 3: 80, 4: 140, 5: 240, 6: 400 };
// ⚠️ 2026-11-27 用户拍板（鱼鱼反馈「炼金升级太慢」）：
//   ① 一阶基准 20 → **30**（一阶是玩家停留最久的一段，基数太小，倍率放大也没用）；
//   ② 某个配方**第一次**炼成时经验 ×10（`firstCraft` 看 `crafted[id]` 是否为空，天然只给一次，
//      不需要另存标记 —— 老存档已炼过的配方不会补发）；
//   ③ 之后按品质给加成（见 ALCHEMY_QUALITY_EXP）：失败 0.5 / 普通 1 / 优良 1.5 / 精品 2 / 完美 2.5。
//   实测口径：改前 1→20 级要 1325 次一阶产物；改后约 630 次（含首炼奖励还会更短）。
//   档位差 5 倍是刻意的上限 —— 再陡就会逼玩家只刷完美品，低品配方再没人碰。
export const ALCHEMY_FIRST_CRAFT_MULT = 10;
export const ALCHEMY_QUALITY_EXP = {
  fail: 0.5,
  plain: 1,
  good: 1.5,
  fine: 2,
  perfect: 2.5,
};
/** 炸锅也给一点，别让人觉得白练了。 */
export const ALCHEMY_FAIL_EXP = 1;

/**
 * 战斗经验：按怪物阶位 × 战果。
 * 用户：「战斗经验随机吧，看是否战斗成功，大成功就多加点，失败就减半或者很少」。
 * 大成功 = 打完还剩 60% 以上血；惨胜 = 剩不到 25%。
 *
 * 2026-11-11 用户 m05495 拍板 10B：整体 ×3（原 20/12/8/3 → 60/36/24/9）。
 * 理由：她 70 趟只打了 7 场、攒了 8 点经验，一阶升二阶要 5500 —— 原表要打两个多月。
 */
export const BATTLE_EXP = {
  1: { great: 120, win: 72, narrow: 48, lose: 18 },
  2: { great: 240, win: 150, narrow: 96, lose: 36 },
  3: { great: 480, win: 300, narrow: 192, lose: 72 },
  4: { great: 920, win: 580, narrow: 370, lose: 140 },
  5: { great: 1640, win: 1040, narrow: 660, lose: 250 },
  6: { great: 2800, win: 1800, narrow: 1140, lose: 430 },
};

/**
 * 出行历练：只要出了门就按目的地阶位给经验，跟有没有打架无关。
 * 2026-11-11 用户拍板 17B（8 / 20 / 40）。
 * 这条是「安全区一天也有一点长进」的保底 —— 光靠遭遇战，安全区一趟才 3~10 点。
 */
export const TRAVEL_EXP = { 1: 16, 2: 40, 3: 80, 4: 150, 5: 260, 6: 420 };

/**
 * 越阶打的经验系数（用户「到2阶了还跟1级怪物战斗经验就减半；到3阶 2阶减半 1阶没经验」，
 * 反过来低阶打赢高阶也打折，因为它本来就打不动）。
 * key = 玩家阶位 - 目标阶位。
 */
export const EXP_RATE = {
  "3": 0, // 四阶打一阶：没经验
  "2": 0, // 三阶打一阶：没经验
  "1": 0.5, // 二阶打一阶：减半
  "0": 1,
  "-1": 0.6, // 一阶打二阶：赢了也只算六成
  "-2": 0.2, // 一阶打三阶：两成
  "-3": 0.08, // 一阶打四阶：聊胜于无
  "4": 0, // 五阶打一阶
  "5": 0, // 六阶打一阶
  "-4": 0.04, // 一阶打五阶
  "-5": 0.02, // 一阶打六阶
};

/**
 * 战斗等级带来的属性成长（用户 m03383：「战斗等级提升后属性值好像没加？」）。
 *
 * 之前等级只影响两件事：能学几阶技能、越阶经验打折 —— 战力本身完全看不出等级。
 * 这里按等级给一份固定加成，和装备/技能的加成相加后再进 `fight()`：
 *   · 每 3 级 +1 物攻、+1 魔攻
 *   · 每 4 级 +1 速度
 *   · 每 5 级 +1 物防、+1 魔防
 * 30 级满时是 +10/+10/+7/+6/+6，对齐的参照是怪物数值表（三阶怪 atk 28~36、
 * 玩家裸装 def 3 / 毕业 def 16）—— 加到 def 9 时减伤从 10.7% 到 26%，感觉得到但不会让三阶怪失去威胁。
 */
export function levelGrowth(level) {
  const raw = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level) || 1));
  // 用户 m05875：等级开到 999，但**属性成长封顶在 100 级**（GROWTH_CAP_LEVEL），
  // 不然 999 级会 +333 攻 +1998 血，把辛苦标定的六阶战斗数值一次顶穿。
  // 101 级往上还能继续涨的只有天赋点和经验记录。
  const lv = Math.min(GROWTH_CAP_LEVEL, raw);
  return {
    level: lv,
    // 属性线性成长，六阶的技能/武器区间承担主要台阶。
    atk: Math.floor(lv * 1.8),
    mag: Math.floor(lv * 1.8),
    spd: Math.floor(lv * 2),
    def: Math.floor(lv * 1.2),
    mdef: Math.floor(lv * 1.2),
    // 2026-11-13 用户 m01589 拍板第 5 条 B：「HP 加上等级加成」。
    // 之前血量直接等于精力（20~100 封顶），三阶怪 atk 30 上下、每回合吃 15~18，
    // 六回合就被打穿 —— 等级涨到头也还是那个血量。这里每级 +2，
    // 40 级满时 +80，配上护甲/尾巴给的 hp，才打得动冰鳞幼龙往上的怪。
    hp: lv * 4,
  };
}

export function expRate(playerTier, targetTier) {
  const key = String(playerTier - targetTier);
  const rate = EXP_RATE[key];
  return rate === undefined ? 1 : rate;
}

/** 战果等级：great / win / narrow / lose。 */
export function battleGrade(outcome, hpLeft, maxHp) {
  if (outcome !== "won") return "lose";
  const ratio = maxHp > 0 ? hpLeft / maxHp : 0;
  if (ratio >= 0.6) return "great";
  if (ratio < 0.25) return "narrow";
  return "win";
}

/** 一条经验线的初始值。 */
export function trackInitial() {
  return { level: 1, exp: 0 };
}

/**
 * 世界状态里那条等级记录（`w.levels`）。
 * 老存档没有这一块，读到时补上（跟 garden/pond 的 ensure 一个路子）。
 */
export function ensureLevels(w) {
  if (!w.levels || typeof w.levels !== "object") w.levels = {};
  const box = w.levels;
  if (!box.alchemy || typeof box.alchemy !== "object") box.alchemy = trackInitial();
  if (!box.battle || typeof box.battle !== "object") box.battle = trackInitial();
  box.alchemy.level = Math.max(1, Math.min(MAX_LEVEL, Math.floor(box.alchemy.level) || 1));
  box.battle.level = Math.max(1, Math.min(MAX_LEVEL, Math.floor(box.battle.level) || 1));
  box.alchemy.exp = Math.max(0, Number(box.alchemy.exp) || 0);
  box.battle.exp = Math.max(0, Number(box.battle.exp) || 0);
  return box;
}

/** 简写：拿（必要时补）等级记录。 */
export function levelsOf(w) {
  return ensureLevels(w);
}

/**
 * 加经验，返回 { level, exp, gained, levels }。
 * levels = 涨了几级（0 表示没升级）。
 */
export function addExp(track, gain) {
  const t = track && typeof track === "object" ? track : trackInitial();
  let level = Math.max(1, Math.min(MAX_LEVEL, Math.floor(t.level) || 1));
  let exp = Math.max(0, Number(t.exp) || 0);
  const gained = Math.max(0, Math.round(Number(gain) || 0));
  exp += gained;
  let levels = 0;
  while (level < MAX_LEVEL && exp >= expToNext(level)) {
    exp -= expToNext(level);
    level++;
    levels++;
  }
  // 2026-12-30 审计：满级（Lv.999）时以前把 exp 清零，加多少经验 final exp 都是 0。
  // 满级后经验保留（不再溢出升级），至少能看出还在攒；need=0 照旧表示「已满级」。
  t.level = level;
  t.exp = exp;
  return { level, exp, gained, levels };
}

/** 面板用：把一条经验线压成「等级 / 阶位 / 距下一级还差多少」。 */
export function publicTrack(track) {
  const t = track && typeof track === "object" ? track : trackInitial();
  const level = Math.max(1, Math.min(MAX_LEVEL, Math.floor(t.level) || 1));
  const exp = Math.max(0, Number(t.exp) || 0);
  const need = level >= MAX_LEVEL ? 0 : expToNext(level);
  const tier = tierOfLevel(level);
  return {
    level,
    exp,
    need,
    tier,
    tierLabel: TIER_LABEL[tier],
    maxed: level >= MAX_LEVEL,
    progress: need > 0 ? Math.min(1, exp / need) : 1,
    total: cumExpFor(level) + exp,
  };
}
