/**
 * 用户 m01163：「额外加一个给 C B A M S EX 的物品/技能/怪物等加个边框
 * 绿/蓝/紫/金/橙/红」。
 *
 * 只做一件事：把阶位写到卡片的 data-tier 上，颜色全部交给 style.css 的
 * `.item-card[data-tier="1..6"]` —— 这样以后调色只改 CSS，不用把所有面板翻一遍。
 *
 * tier 为 0 / 空 = 不上色（炸锅出来的「不明产物」这类本来就没有阶位，
 * 硬套一个一阶绿边框反而是错的）。
 */
export function paintTier<T extends HTMLElement>(card: T, tier?: number | null): T {
  const n = Math.round(Number(tier) || 0);
  if (n >= 1 && n <= 6) card.dataset.tier = String(n);
  return card;
}

/** 六阶的字母（一阶 C … 六阶 EX），跟 levels.mjs 的 TIER_KEY 同一套。 */
export const TIER_KEY_OF: Record<number, string> = {
  1: "C",
  2: "B",
  3: "A",
  4: "M",
  5: "S",
  6: "EX",
};
