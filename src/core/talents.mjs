// ── 天赋系统（用户 m01541 / m03193 / m03848 / m09224） ──────────────
//
// 口径（全部来自用户原话）：
//   · m01541「天赋分成 战斗+魔法+炼金+旅行」—— 四系，不是 v2 的八系。
//   · m03193「天赋还没做每5级一个点，天赋分为 战斗/魔法/炼金/旅行
//     每种5个天赋技能（要很潜力的那种）到100级最后一个点（生活部分放旅行）」
//     ⇒ 每 5 级 1 点：Lv5/10/15/…/100 = **20 点**；生活类归到旅行系。
//   · m03848「这个是天赋，20个天赋，每个只加一点，不要3点或者4系
//     每个系8个技能这样最多点出2系+1系一半就行了，除了等级之外，
//     以后成就也可以加天赋点，这样就更灵活」
//     ⇒ **每个天赋只 1 级**，4 系 × 8 个 = 32 个格子，20 点刚好点满 2 系 + 第 3 系 4 个。
//   · m09224「天赋我也做好了，你改改下文本描述，我不一定写的好，图标补上
//     然后根据新天赋再次测试模拟战斗数值」
//     ⇒ 用户已经在天赋树编辑器里把 32 格全部排好、写了名字和说明、并**给出了
//       11 个原本空槽的意图**。这一版就是把这些意图落成真效果（此前 11 个槽
//       在源码里根本没有对应天赋，树上显示灰格子、点了不生效）。
//
// 字段怎么用（谁读它）：
//   战斗内动态 —— combat.mjs 的 fight() 读 `stats.talent`（clamp 上限在那边硬写）：
//     combo 连击 / counter* 反击 / rage* 狂战士 / lastStand* 最后意志 /
//     resonance 元素共鸣 / dualAttr 战斗法师 / attrPower 元素附魔 /
//     fastcast 魔力爆发 / doubleCast 双重施法 / magByMana 魔导大师 /
//     mpSave 魔法精通 / spStart 战意沸腾
//   常驻汇总 —— workshop.mjs 的 battleStats()：pierce / first / extra / duration / bonus / mpBoost
//   炼金 —— workshop.mjs 的 craft()：brewSuccess / bonus / qualityPct / materialSave
//     / extraGood / extraConsumable / alchemyExp
//   旅行 —— world.mjs：gatherBonus / campRegen / nightFree / routeKnown
//     / huntExp / weirdFish / innRest
//   解锁类 —— dualWield（单手双持）/ titanGrip（双手也能双持）/ sageRecipe（贤者之石）

import { layoutTalentOf, layoutRowsOf, talentLayoutRaw } from "./talent-layout.mjs";

/** 每系该有的格子数（用户 m03848「每个系8个技能」）—— 和 talent-tree-data 保持一致。 */
export const TALENT_SLOTS_PER_BRANCH = 8;

export const TALENT_BRANCHES = [
  { key: "combat", label: "战斗", desc: "近身与远程的底子。挨得住、打得穿，越打越狠。" },
  { key: "magic", label: "魔法", desc: "元素与奥术的亲和。魔力更厚，放得更狠，也省得更久。" },
  { key: "alchemy", label: "炼金", desc: "开锅的手感。成功率、品质、省料，还有多出来的那一份。" },
  { key: "travel", label: "旅行", desc: "路上的功夫。走得快、背得多、扎营能缓过来（生活类也归这里）。" },
];

// 每个天赋只有 1 级（用户 m03848）。`per` 是这一个点给的值。
// `kind` 只是给读代码的人看的分类，不参与计算。
export const TALENTS = [
  // ── 战斗 ──────────────────────────────────────────
  { id: "t_combo", branch: "combat", label: "连击", field: "combo", per: 0.06, kind: "dynamic",
    desc: "同一场里越打越顺。连着出手，每一层多 6% 伤害，最多叠三层（一断就归零）。" },
  { id: "t_armorbreak", branch: "combat", label: "破甲", field: "pierce", per: 0.1, kind: "stat",
    desc: "看准甲缝下手。无视目标一成防御。" },
  { id: "t_dualwield", branch: "combat", label: "双持", field: "dualWield", per: 1, max: 1, kind: "unlock",
    desc: "两把单手武器一起用，副手算五成伤害。双手武器仍然占两手。" },
  // 用户 m09224 在编辑器里把它改成「挨打之后回一手。25% 概率反打 30% 伤害」+ 备注「限定物理伤害」
  // ⇒ 概率和倍率从代码里硬写的 35%/60% 改成天赋自己的两个字段，并且反击只算物理（打 foe.def）。
  { id: "t_counter", branch: "combat", label: "反击", field: "counter", per: 0.25, kind: "dynamic",
    counterPower: 0.3,
    desc: "挨打之后回一手。25% 概率反打 30% 伤害（只算物理，打对方的物防）。" },
  // 用户 m09224 改名「狂战士」，说明「按照当前生命值消耗量增加物攻数值，最高30%」
  // ⇒ 按「已损失生命比例」给物攻加成，最多 +30%（血越少打得越重）。
  { id: "t_rage", branch: "combat", label: "狂战士", field: "rage", per: 0.3, kind: "dynamic",
    desc: "血掉得越多，手越重。按已损失生命的比例提高物攻，最多 +30%。" },
  // 用户 m09224 改名「最后意志」，说明「受到致死一击时只是把血降低到1点，
  //   并且下次物理攻击伤害增加+50%」，备注「一轮战斗一次，再次受到伤害就寄」
  // ⇒ 每场一次免死，免死之后那一手物理 +50%。
  { id: "t_laststand", branch: "combat", label: "最后意志", field: "lastStand", per: 0.5, kind: "dynamic",
    desc: "每场战斗一次：吃下致命一击时血只掉到 1 点。顶住之后下一次物理攻击 +50%。" },
  // 用户 m09224 空槽意图：「每场战斗开始时回复5%体力」
  { id: "combat_slot7", branch: "combat", label: "战意沸腾", field: "spStart", per: 0.08, kind: "dynamic",
    desc: "战斗一开始就热血上头。开场回 8% 体力上限，每回合再回 4%。" },
  // 用户 m09224 空槽意图：「可以双持双手武器」，备注「加成和双持一样」
  // ⇒ 解锁类：点了之后双手武器也能一左一右各拿一把（副手仍算五成）。
  { id: "combat_slot8", branch: "combat", label: "泰坦之握", field: "titanGrip", per: 1, max: 1, kind: "unlock",
    desc: "双手武器也能一左一右各握一把（要先点「双持」，副手同样算五成伤害）。" },

  // ── 魔法 ──────────────────────────────────────────
  { id: "t_resonance", branch: "magic", label: "元素共鸣", field: "resonance", per: 0.08, kind: "dynamic",
    desc: "连着放同一属性的法术会共鸣，第二发起 +8% 伤害。" },
  // 用户 m09224 把数值从 10% 抬到 15%
  { id: "t_manapool", branch: "magic", label: "魔力涌流", field: "mpBoost", per: 0.15, kind: "stat",
    desc: "魔力量本身更厚。魔力上限 +15%。" },
  // 用户 m09224 改名「战斗法师」
  { id: "t_dualattr", branch: "magic", label: "战斗法师", field: "dualAttr", per: 0.12, kind: "dynamic",
    desc: "「战技·星辰」这类复合技额外吃一份加成。+12% 伤害。" },
  // 用户 m09224 改名「魔力爆发」，说明改成「释放魔法时 10% 概率再释放一轮」
  // ⇒ 放法术时有 10% 再结算一次（同一招、不额外扣资源，否则等于自罚）。
  { id: "t_fastcast", branch: "magic", label: "魔力爆发", field: "fastcast", per: 0.1, kind: "dynamic",
    desc: "放法术时有 10% 概率再释放一轮（同样的招再来一次，不额外扣魔力）。" },
  // 用户 m09224 改名「元素附魔」，说明「『战技·魔法』复合技能，魔攻加成效果提升 20%」
  // ⇒ 属性加成（attrBoost）放大 20%。
  { id: "t_convert", branch: "magic", label: "元素附魔", field: "attrPower", per: 0.2, kind: "dynamic",
    desc: "把装备上的属性加成再放大两成。属性加成效果 +20%。" },
  // 用户 m09224 空槽意图：「释放魔法时，魔力消耗减少 15%」
  { id: "magic_slot6", branch: "magic", label: "魔法精通", field: "mpSave", per: 0.15, kind: "dynamic",
    desc: "法术用得更省。魔法的魔力消耗 −15%。" },
  // 用户 m09224 空槽意图：「一轮一次，一次释放2次魔法，魔力消耗增加 50%」，备注
  //   「一轮战斗，3战+Boss这种一轮，你改下描述」
  // ⇒ 每场战斗一次：那一手同时放两遍，代价是这一手魔力多扣 50%。
  { id: "magic_slot7", branch: "magic", label: "双重施法", field: "doubleCast", per: 1, max: 1, kind: "dynamic",
    desc: "每场战斗一次：一回合内连放两次法术，那一下的魔力消耗多五成。" },
  // 用户 m09224 空槽意图：「按照当前魔力剩余量增加魔攻数值，最高30%」
  { id: "magic_slot8", branch: "magic", label: "魔导大师", field: "magByMana", per: 0.3, kind: "dynamic",
    desc: "蓝越多，法术越狠。按剩余魔力的比例提高魔攻，最多 +30%。" },

  // ── 炼金 ──────────────────────────────────────────
  { id: "t_success", branch: "alchemy", label: "稳手", field: "brewSuccess", per: 0.05, kind: "brew",
    desc: "手稳。炸锅概率再降 5%。" },
  // 用户 m09224 把「品质分 +30」改成「品质分 +20%」⇒ 这一锅的分数按比例抬，不再是一刀切的 +30。
  { id: "t_quality", branch: "alchemy", label: "火候", field: "qualityPct", per: 0.2, kind: "brew",
    desc: "对火候的直觉。这一锅的品质分 +20%。" },
  // 用户 m09224 备注「描述改下，2个及以上才触发，15%少一份物品素材，并且需要有提示触发省料」
  // ⇒ 只在一次炼多件（count ≥ 2）时触发，触发要写日志。
  { id: "t_saving", branch: "alchemy", label: "省料", field: "materialSave", per: 0.15, kind: "brew",
    desc: "一次炼两件以上时才有用：15% 概率少扣一份材料（省到了会提示）。" },
  // 用户 m09224 备注「只针对消耗品，药水，卷轴，食物这些」
  { id: "t_extra", branch: "alchemy", label: "余量", field: "extraGood", per: 0.1, kind: "brew",
    desc: "锅底总会多留一口。炼药水、卷轴、食物时 10% 概率多出一件（装备不算）。" },
  // 用户 m09224 把 20% 改成 10%
  { id: "t_exp", branch: "alchemy", label: "心得", field: "alchemyExp", per: 0.1, kind: "brew",
    desc: "每锅都记一笔。炼金经验 +10%。" },
  // 用户 m09224 空槽意图：「采集时10%概率多获取一件」，备注「每个素材都有概率触发」
  { id: "alchemy_slot6", branch: "alchemy", label: "眼神", field: "eyeGather", per: 0.1, kind: "travel",
    desc: "采集时眼尖。每份素材各有 10% 概率再多捡一件。" },
  // 用户 m09224 空槽意图：「卖出时销售额+15%，买入售价减少10%」
  { id: "alchemy_slot7", branch: "alchemy", label: "口才", field: "haggle", per: 0.15, kind: "travel",
    haggleBuy: 0.1,
    desc: "会讲价。卖东西多拿 15%，买东西少付 10%。" },
  // 用户 m09224 空槽意图：「获取贤者之石配方」，备注「如果洗点自动失效」
  // ⇒ 解锁类：点了就把「贤者之石」配方记进已学清单（洗点会跟着 ranks 一起清掉）。
  { id: "alchemy_slot8", branch: "alchemy", label: "等价", field: "sageRecipe", per: 1, max: 1, kind: "unlock",
    desc: "悟出等价交换。直接得到「贤者之石」的配方（洗点后会失去）。" },

  // ── 旅行（生活类都放这里）────────────────────────
  // 用户 m09224 把 −8% 改成 −20%，备注「必须去过一次」
  { id: "t_route", branch: "travel", label: "熟路", field: "duration", per: -0.2, kind: "travel",
    desc: "走过的路自然快。去过的地方行程时间 −20%。" },
  { id: "t_gather", branch: "travel", label: "眼力", field: "gatherBonus", per: 1, kind: "travel",
    desc: "看得见别人看不见的。每趟多采一件。" },
  { id: "t_carry", branch: "travel", label: "负重", field: "extra", per: 0.2, kind: "stat",
    desc: "背得更多。额外掉落概率 +20%。" },
  { id: "t_night", branch: "travel", label: "夜行", field: "nightFree", per: 0.34, kind: "travel",
    desc: "夜里也不怕。夜行多耗的精力 −34%。" },
  { id: "t_camp", branch: "travel", label: "野营", field: "campRegen", per: 0.08, kind: "travel",
    desc: "扎营能缓过来。野外休息时按上限 8% 回血回蓝。" },
  // 用户 m09224 空槽意图：「战斗胜利后经验提升10%」
  { id: "travel_slot6", branch: "travel", label: "狩猎", field: "huntExp", per: 0.1, kind: "travel",
    desc: "打完架收获得更实在。战斗胜利的经验 +10%。" },
  // 用户 m09224 空槽意图：「钓鱼5%概率钓到奇怪的东西」，备注「素材，图纸，装备，垃圾，
  //   还有任务触发，比如xxx的戒指，交还获取报酬」
  { id: "travel_slot7", branch: "travel", label: "空军", field: "weirdFish", per: 0.05, kind: "travel",
    desc: "钓鱼时有 5% 概率钓上点奇怪的东西——可能是素材、图纸，也可能是件旧装备。" },
  // 用户 m09224 空槽意图：「在旅社休息效果提升50%」
  { id: "travel_slot8", branch: "travel", label: "休息", field: "innRest", per: 0.5, kind: "travel",
    desc: "在旅社歇得更透。过夜和歇脚回的精力、饱食、心情都提升 50%。" },
];

export const TALENT_BY_ID = new Map(TALENTS.map((t) => [t.id, t]));
export const TALENTS_OF = {};
for (const b of TALENT_BRANCHES) TALENTS_OF[b.key] = TALENTS.filter((t) => t.branch === b.key);

// 2026-11-29 用户 m03712「天赋需要按照顺序，不点第一层第二层不允许点」
// ⇒ 前置 = 同一系里**视觉上一层**那个格子（按布局 row 排好序后的前一个），
//   不是代码数组顺序 —— 布局里 row 是乱序存编号的，用户看到的从上到下才是「第一层、第二层」。
export function prevTalentIdOf(id) {
  const t = TALENT_BY_ID.get(id);
  if (!t) return "";
  const rows = layoutRowsOf(t.branch);
  const ids = rows.length ? rows.map((r) => r.id) : (TALENTS_OF[t.branch] || []).map((x) => x.id);
  const i = ids.indexOf(id);
  return i > 0 ? ids[i - 1] : "";
}

/** 只查「顺序」这一条：上一层没点就点不了。返回 {ok, needId, needLabel}。 */
export function talentOrderCheck(ranks, id) {
  const preId = prevTalentIdOf(id);
  const pre = preId ? TALENT_BY_ID.get(preId) : null;
  if (!pre) return { ok: true, needId: "", needLabel: "" };
  if (rankOf(ranks, preId) >= 1) return { ok: true, needId: "", needLabel: "" };
  const lay = layoutTalentOf(preId) || {};
  return { ok: false, needId: preId, needLabel: lay.label || pre.label };
}

export const TALENT_MAX_RANK = 1;
/** 每个天赋自己的上限（没写 max 就是 1 级；用户 m03848「每个只加一点」） */
export const maxRankOf = (t) => Math.max(1, Math.min(TALENT_MAX_RANK, Number(t?.max) || TALENT_MAX_RANK));
/** 每 5 级 1 点，Lv5 起给，Lv100 是最后一点 ⇒ 20 点 */
export const TALENT_STEP = 5;
export const TALENT_POINTS_MAX = 20;

/** 总点数 = 等级给的（每 5 级 1 点，上限 20）+ 成就/任务给的 bonusPoints。 */
export function talentPointsTotal(battleLevel, bonusPoints = 0) {
  const lv = Math.max(0, Math.min(100, Number(battleLevel) || 0));
  const bonus = Math.max(0, Number(bonusPoints) || 0);
  return Math.min(TALENT_POINTS_MAX, Math.floor(lv / TALENT_STEP)) + bonus;
}

/** 天赋能点的门槛：点数（用户 m03848「不用等级限制，反正每5级一个天赋点」）
 *  + 顺序（用户 m03712「不点第一层第二层不允许点」）。 */
export function canRankUp(ranks, id, battleLevel, bonusPoints = 0) {
  const t = TALENT_BY_ID.get(id);
  if (!t) return { ok: false, why: "没有这个天赋" };
  const cur = rankOf(ranks, id);
  if (cur >= maxRankOf(t)) return { ok: false, why: "已经点过了" };
  const order = talentOrderCheck(ranks, id);
  if (!order.ok) return { ok: false, why: `要先点上一层的「${order.needLabel}」`, needLabel: order.needLabel };
  const total = talentPointsTotal(battleLevel, bonusPoints);
  const spent = talentPointsSpent(ranks);
  if (spent >= total) {
    return { ok: false, why: `天赋点不够了（等级 ${battleLevel} 一共给 ${total} 点，已用 ${spent} 点）` };
  }
  return { ok: true, why: "" };
}

export function talentPointsSpent(ranks) {
  let n = 0;
  for (const [id, v] of Object.entries(ranks || {})) {
    const t = TALENT_BY_ID.get(id);
    n += Math.max(0, Math.min(maxRankOf(t), Number(v) || 0));
  }
  return n;
}

/** 某个天赋点的等级（0 = 没点） */
export function rankOf(ranks, id) {
  const v = Number((ranks || {})[id]) || 0;
  return Math.max(0, Math.min(maxRankOf(TALENT_BY_ID.get(id)), Math.round(v)));
}

/** 把 ranks 摊平成 effects 能直接读的字段表（只算增量，不改 origin） */
export function applyTalents(ranks) {
  const out = {
    combo: 0, pierce: 0, counter: 0, counterPower: 0, rage: 0, lastStand: 0, dualWield: 0,
    titanGrip: 0, spStart: 0,
    resonance: 0, mpBoost: 0, dualAttr: 0, first: 0, attrPower: 0,
    fastcast: 0, doubleCast: 0, magByMana: 0, mpSave: 0,
    brewSuccess: 0, bonus: 0, qualityPct: 0, materialSave: 0, extraGood: 0,
    extraConsumable: 0, alchemyExp: 0, eyeGather: 0, haggle: 0, haggleBuy: 0, sageRecipe: 0,
    duration: 0, gatherBonus: 0, extra: 0, nightFree: 0, campRegen: 0,
    huntExp: 0, weirdFish: 0, innRest: 0,
  };
  for (const t of TALENTS) {
    const r = rankOf(ranks, t.id);
    if (r <= 0) continue;
    out[t.field] = (out[t.field] || 0) + t.per * r;
    // 附带字段（反击倍率 / 讲价买入比例这类）
    for (const [k, v] of Object.entries(t)) {
      if (!/^[a-z][A-Za-z]*$/.test(k)) continue;
      if (["id", "branch", "label", "field", "per", "kind", "desc", "max"].includes(k)) continue;
      out[k] = (out[k] || 0) + Number(v) * r;
    }
  }
  // 解锁类：点过 1 级就算解锁（per=1，所以 rank>0 时值≥1）
  for (const k of ["dualWield", "titanGrip", "sageRecipe"]) out[k] = out[k] >= 1 ? 1 : 0;
  return out;
}

/** 给 UI 的快照（前端天赋树页用）—— 按布局文件里的顺序/名字/说明/图标出。 */
export function talentSnapshot(battleLevel, ranks, bonusPoints = 0) {
  const total = talentPointsTotal(battleLevel, bonusPoints);
  const spent = talentPointsSpent(ranks);
  const points = { total, spent, left: Math.max(0, total - spent) };
  const layout = talentLayoutRaw() || {};
  const layoutBranch = new Map();
  for (const b of layout.branches || []) layoutBranch.set(b.key, b.rows || []);
  return {
    level: battleLevel,
    points,
    branches: TALENT_BRANCHES.map((b) => {
      const own = TALENTS_OF[b.key] || [];
      // 布局里的格子（按 row 排好序）；没有布局就用代码顺序
      let slots = (layoutBranch.get(b.key) || [])
        .slice()
        .sort((x, y) => (Number(x.row) || 0) - (Number(y.row) || 0));
      if (!slots.length) {
        slots = [];
        for (let i = 0; i < TALENT_SLOTS_PER_BRANCH; i++) {
          const t = own[i];
          slots.push({ id: t ? t.id : `${b.key}_slot${i + 1}`, row: i });
        }
      }
      const rows = slots.map((lay, i) => {
        const t = TALENT_BY_ID.get(lay.id);
        if (t) {
          const chk = canRankUp(ranks, t.id, battleLevel, bonusPoints);
          const rank = rankOf(ranks, t.id);
          const max = maxRankOf(t);
          return {
            id: t.id,
            label: lay.label || t.label,
            // 编辑器里「说明」存的 desc、「备注」存的 note —— 这里要的是说明。
            desc: lay.desc || t.desc,
            icon: lay.icon || "talent-placeholder",
            rank,
            max,
            canRank: chk.ok,
            // 顺序没轮到时的提示（点过 / 点数不够 / 最高层 都留空）
            needLabel: rank >= max ? "" : (chk.needLabel || ""),
            per: t.per,
            field: t.field,
            placeholder: false,
            row: Number(lay.row) || i,
          };
        }
        return {
          id: lay.id,
          label: lay.label || "",
          desc: lay.desc || "",
          icon: lay.icon || "talent-placeholder",
          rank: 0,
          max: 1,
          canRank: false,
          per: 0,
          field: "",
          placeholder: true,
          row: Number(lay.row) || i,
        };
      });
      return { ...b, talents: rows };
    }),
  };
}

export const TALENT_BRANCH_LABEL = Object.fromEntries(TALENT_BRANCHES.map((b) => [b.key, b.label]));
