/**
 * 三条战斗资源（2026-11-16 用户 m14267）。
 *
 *   HP 生命 —— 挨打掉这条，掉光就算被打退。
 *        以前「血量 = 精力」（maxHpOf 拿 energy 当血条），拆分之后精力只管累不累。
 *        上限刻意保持「和以前满精力一样宽」：以前满精力时血量 = 100 + 装备/等级 hp，
 *        所以 HP_BASE 取 100 —— 回家回满后数字还是她熟悉的那个，不会忽然变脆。
 *   MP 魔力 —— 魔法类技能（element === "magic"）要吃这条。
 *   SP 体力 —— 近战/远程技能（element === "physical"）要吃这条。
 *
 * 上限只表达「能连放几下」，不是伤害来源 —— 伤害还是靠 atk/mag 和 power。
 */

export const HP_BASE = 100;
export const MP_BASE = 40;
export const SP_BASE = 40;

/** 三条上限。stats 直接吃 workshop.effects() 的产物（hp / mp / sp 三个加成字段）。 */
export function vitalsMax(stats) {
  const s = stats || {};
  return {
    hp: Math.max(20, Math.round(HP_BASE + (Number(s.hp) || 0))),
    mp: Math.max(10, Math.round(MP_BASE + (Number(s.mp) || 0))),
    sp: Math.max(10, Math.round(SP_BASE + (Number(s.sp) || 0))),
  };
}

/** 存档里的值。老存档没有这三个字段 → null 当「满的」，别让她一上来就 0 血。 */
export function pickVital(value, max) {
  // ⚠️ Number(null) === 0 且 Number.isFinite(0) === true —— 直接判 isFinite 会把
  // 「没写过」(null/undefined/"") 当成 0 血。必须先挡掉这几种再转数字。
  if (value === null || value === undefined || value === "") return max;
  const v = Number(value);
  if (!Number.isFinite(v)) return max;
  return Math.max(0, Math.min(max, Math.round(v)));
}

/** 一条技能吃哪条资源。null = 不占资源（治疗/生活/音乐/尾巴被动）。 */
export function costVital(sk) {
  if (!sk) return null;
  if (sk.element === "magic") return "mp";
  if (sk.element === "physical") return "sp";
  return null;
}

/**
 * 一条技能到底扣多少 MP / SP（2026-11-17 用户 m03738「后面括号是（战技·星辰）」+
 * m03745「SP+MP消耗的」）。
 *
 * 设定集里技能后面的括号会写成「战技·星辰」「烈焰·风暴」这种双属性：
 *   · 「战技·X」  = 拿兵器打、但掺了 X 系的力量 ⇒ **体力 SP 和魔力 MP 一起扣**
 *     （这就是「星辉斩」的味道：挥刀的力气要出，星辰的魔力也要垫进去）
 *   · 「X·Y」     = 纯法术复合 ⇒ 只扣魔力
 *   · 「战技」    = 纯武技 ⇒ 只扣体力
 * 没有 attr 字段的老技能（现有 43 条）走 element 那套老判定，不破坏原有手感。
 */
export function costVitals(sk) {
  if (!sk) return { sp: 0, mp: 0 };
  const raw = Math.max(0, Number(sk.cost) || 0);
  const attr = String(sk.attr || "").trim();
  if (attr.includes("·")) {
    const parts = attr.split("·").map((s) => s.trim()).filter(Boolean);
    const hasFight = parts.includes("战技");
    const elems = parts.filter((p) => p !== "战技");
    if (hasFight && elems.length) return { sp: raw, mp: raw };
    if (!hasFight && elems.length) return { sp: 0, mp: raw };
    if (hasFight) return { sp: raw, mp: 0 };
  }
  const c = costVital(sk);
  if (c === "mp") return { sp: 0, mp: raw };
  if (c === "sp") return { sp: raw, mp: 0 };
  return { sp: 0, mp: 0 };
}

/** 这条技能是不是「体力魔力一起上」的双资源技。 */
export function isDualCost(sk) {
  const c = costVitals(sk);
  return c.sp > 0 && c.mp > 0;
}
