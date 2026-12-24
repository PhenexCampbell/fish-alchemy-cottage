// 临时增益（2026-11-23 用户 m11081「我让你加点东西，你只知道吃是吧！！！
// 什么各种药剂卷，炼金物品什么的 / 实在不懂你可以参考一下 苏菲的炼金工房2」）。
//
// 苏菲那套里，药水和卷轴是两条平行线：
//   药水  → 喝掉，回资源 / 挂一段增益（回蓝、加攻、加防、加破防…）
//   卷轴  → 撕开，一次性把一手效果放出来（多带一件、运气好、直接回家、封着一手法术）
// 我们这边原来只有「回饱食/精力/心情」这一档，喝下去就是立刻加数值，没有「持续一段」的概念；
// 卷轴更惨 —— `type` 只是 describeEffect 里的一行字，全库没有任何执行逻辑。
//
// 这个模块补的就是「持续一段」那层。设计取舍：
//   · 不新建战斗队列（combat.mjs:1010 那条注释说过「别再开一套 buff 队列」，那是针对
//     「学会即常驻」的技能说的）。这里的是**临时**的，所以必须有个地方记着还剩几次。
//   · 计量单位用「还能撑几场战斗 / 几趟出门」，不用真实时间。理由：她出门一趟可能
//     几个小时，用时间算的话增益会在她还在路上时就悄悄过期，玩家完全看不出来。
//   · buff 的字段名和 effectsOf() 汇总出来的完全一致（atkPct / defPct / magPct /
//     mdefPct / pierce / guard / extra / rare / rndMagic / first），
//     这样 effects() 只要把两边相加，战斗那边一行都不用改。

// 允许进 buff 的字段。写错字段名会被静默丢掉 —— 所以这里明确列白名单，
// 和 alchemy.mjs 并入 SKILLS 时那段白名单是同一个道理。
export const BUFF_FIELDS = [
  "atkPct",
  "magPct",
  "defPct",
  "mdefPct",
  "pierce",
  "guard",
  "extra",
  "rare",
  "rndMagic",
  "first",
  "flee",
  "energy",
];

function num(n) {
  const v = Number(n);
  return Number.isFinite(v) ? v : 0;
}

// 老存档没有 w.buffs，settle 一上来就会问 effects() —— 所以处处都要先 ensure。
export function ensureBuffs(w) {
  if (!Array.isArray(w.buffs)) w.buffs = [];
  // 只留认识的结构，别让半截对象（比如只剩 label）流到界面上去。
  w.buffs = w.buffs.filter((b) => b && typeof b === "object" && (b.label || b.recipeId));
  return w.buffs;
}

// data 里只认白名单字段；battles / trips 是「还能撑几场 / 几趟」，至少有一个 > 0。
export function makeBuff({ label, recipeId, data, battles = 0, trips = 0, note = "" }) {
  const clean = {};
  for (const k of BUFF_FIELDS) {
    const v = num(data?.[k]);
    if (v) clean[k] = v;
  }
  return {
    label: String(label || ""),
    recipeId: String(recipeId || ""),
    data: clean,
    battles: Math.max(0, Math.round(num(battles))),
    trips: Math.max(0, Math.round(num(trips))),
    note: String(note || ""),
  };
}

// 同名（同 recipeId）的增益不叠加，重新挂就覆盖 —— 否则连喝五瓶力量药能叠成神。
export function addBuff(w, spec, at) {
  const list = ensureBuffs(w);
  const buff = makeBuff(spec);
  if (!Object.keys(buff.data).length) return null;
  if (!buff.battles && !buff.trips) buff.battles = 1; // 没写次数就按「下一场」算，别挂个永远不会过期的
  buff.at = at || Date.now();
  const i = list.findIndex((x) => x.recipeId && x.recipeId === buff.recipeId);
  if (i >= 0) list[i] = buff;
  else list.push(buff);
  return buff;
}

// 现在生效的增益（只读，不改数组）。
export function activeBuffs(w) {
  return ensureBuffs(w).filter((b) => b.battles > 0 || b.trips > 0);
}

// 把所有生效增益的字段加总。effects() 拿它去叠。
export function sumBuffs(w) {
  const out = {};
  for (const b of activeBuffs(w)) {
    for (const [k, v] of Object.entries(b.data || {})) out[k] = (out[k] || 0) + num(v);
  }
  return out;
}

// 打完一场：所有「按场算」的增益扣一次，扣到 0 就摘掉。
// 返回被摘掉的（给她看「XX 的劲儿过去了」）。
export function consumeBattle(w) {
  const list = ensureBuffs(w);
  const expired = [];
  for (const b of list) {
    if (b.battles > 0) b.battles -= 1;
  }
  w.buffs = list.filter((b) => {
    const keep = b.battles > 0 || b.trips > 0;
    if (!keep) expired.push(b);
    return keep;
  });
  return expired;
}

// 一趟出门结束：所有「按趟算」的增益扣一次。
export function consumeTrip(w) {
  const list = ensureBuffs(w);
  const expired = [];
  for (const b of list) {
    if (b.trips > 0) b.trips -= 1;
  }
  w.buffs = list.filter((b) => {
    const keep = b.battles > 0 || b.trips > 0;
    if (!keep) expired.push(b);
    return keep;
  });
  return expired;
}

// 界面上那一行「现在挂着什么」。
export function describeBuffs(w) {
  return activeBuffs(w).map((b) => {
    const left = [];
    if (b.battles > 0) left.push(`还能撑 ${b.battles} 场`);
    if (b.trips > 0) left.push(`还能撑 ${b.trips} 趟`);
    return { label: b.label, left: left.join(" · "), note: b.note || "", data: b.data };
  });
}
