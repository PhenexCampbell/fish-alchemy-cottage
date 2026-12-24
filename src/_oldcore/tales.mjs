// 城里「看热闹」的小故事（用户 m02132 原话）：
//   「看热闹部分，不要就看过了就行了，要有点内容，比如看到两只狗打架，心情+2，
//     或者捡到5块钱心情+1，或者获取素材等等，直接随机生成一些小故事什么的，
//     比如吃了小吃饱食度+5类似这样的随机事件才有意思」
//
// 做法：原来 kind="sight" 的事件只是「记一件见闻」——详情页翻来覆去就那句
// 「今天这儿的热闹已经看过了」，什么也没发生。现在领的时候真的掷一段小故事，
// 故事里带具体的好处（心情/金币/饱食/精力/素材），并且把「发生了什么事 + 拿到了什么」
// 都写进存档，详情页在已完成状态下照样把那一段显示出来（不再是一块空白）。
import { material } from "./alchemy.mjs";

// tags 为空 = 任何地点都可能发生；否则按城内设施的 kind 过滤
// （kind: square 广场 / shop 店 / guild 公会 / school 学校 / port 港口 / nature 自然 / craft 工房 / inn 旅社）。
export const TALES = [
  // ── 心情类 ──────────────────────────────────────────────
  {
    id: "dogs",
    tags: ["square", "shop"],
    text: "两条狗为了一根骨头在井台边吵起来，围观的人比狗还起劲。她挤在人堆里看得直乐。",
    gain: { mood: 2 },
  },
  {
    id: "kite",
    tags: ["square", "nature"],
    text: "有孩子把风筝挂在了树杈上，急得直转圈。她捡了根长竿帮他够下来，孩子笑得比风筝还高。",
    gain: { mood: 2 },
  },
  {
    id: "cats",
    tags: ["shop", "inn"],
    text: "摊子底下窝着一只花猫，见她蹲下来就翻过身把肚皮露出来。她挠了半天，猫还不肯放她走。",
    gain: { mood: 2 },
  },
  {
    id: "song",
    tags: ["guild", "inn", "school"],
    text: "有个喝得脸红的汉子起了个头，半条街的人跟着唱，唱到后面谁也不记得调子。",
    gain: { mood: 3 },
  },
  {
    id: "kids",
    tags: ["school", "square"],
    text: "几个孩子非要她当「守城的将军」，举着木棍排成一列。她只好叉腰站了一刻钟。",
    gain: { mood: 2 },
  },

  // ── 金币类 ──────────────────────────────────────────────
  {
    id: "coin",
    tags: [],
    text: "石板缝里卡着一枚被人踩得发暗的金币，她抠了半天才抠出来，擦干净还能花。",
    gain: { gold: 5 },
  },
  {
    id: "coin2",
    tags: ["port", "shop", "square"],
    text: "搬运工扛货时从口袋里掉了两枚，她追上去还给他。那人愣了愣，硬塞了一枚给她。",
    gain: { gold: 4, mood: 1 },
  },
  {
    id: "bet",
    tags: ["guild", "inn"],
    text: "两桌人赌谁先把那碗面吃完，吵得掀了房顶。她押的那桌赢了，赢家分了她几个铜板。",
    gain: { gold: 6, mood: 1 },
  },
  {
    id: "purse",
    tags: ["craft", "guild"],
    text: "工作台底下踢到一个小钱袋，鼓鼓的。她喊了一圈，没人认，只好先替人收着。",
    gain: { gold: 7 },
  },

  // ── 饱食类 ──────────────────────────────────────────────
  {
    id: "skewer",
    tags: ["shop", "square"],
    text: "卖小吃的摊子要收了，锅底还剩两串，摊主摆摆手说「拿去吃，倒了也是倒」。",
    gain: { hunger: 5 },
  },
  {
    id: "pie",
    tags: ["shop", "inn"],
    text: "烤糊了一炉的师傅满脸不好意思，把没糊的那几个挑出来塞给她，说别浪费。",
    gain: { hunger: 4, mood: 1 },
  },
  {
    id: "soup",
    tags: ["inn", "nature"],
    text: "路边支着一口大锅在炖东西，掌勺的大娘舀了一碗给她，说看她走过来就瘦。",
    gain: { hunger: 6 },
  },
  {
    id: "apple",
    tags: ["nature", "square"],
    text: "树上的果子熟透了往下掉，她在树下捡了几个，当场啃了一个，汁水顺着手指流。",
    gain: { hunger: 3, items: ["apple1"] },
  },

  // ── 精力类 ──────────────────────────────────────────────
  {
    id: "shade",
    tags: ["nature", "square"],
    text: "老树下有一片荫，风穿过去凉丝丝的。她靠着树干坐了会儿，居然打了个盹。",
    gain: { energy: 5 },
  },
  {
    id: "well",
    tags: ["square", "school"],
    text: "井水刚打上来，冰凉。她掬了一捧浇在脸上，一下清醒过来。",
    gain: { energy: 4 },
  },

  // ── 素材类 ──────────────────────────────────────────────
  {
    id: "packet",
    tags: ["shop", "craft"],
    text: "收摊的人把扫出来的碎料拢成一小堆，说这些搁着也是搁着，让她带走。",
    gain: { items: ["wood1", "leaf1"] },
  },
  {
    id: "lost",
    tags: ["port", "guild"],
    text: "码头上有人掉了半包东西，她在后面喊，人已经上船了。包里的玩意儿倒还算新鲜。",
    gain: { items: ["fish1"] },
  },
  {
    id: "field",
    tags: ["nature", "school"],
    text: "墙根下不知谁撒了一把种子，长成一小片。她蹲下来挑好的摘，手上都是土。",
    gain: { items: ["leaf1", "flower1"] },
  },
  {
    id: "workshop",
    tags: ["craft"],
    text: "师傅扫炉膛扫出些亮晶晶的碎屑，朝她努努嘴：「你懂这个，拿去吧。」",
    gain: { items: ["ore2"] },
  },
  {
    id: "shell",
    tags: ["port", "nature"],
    text: "退潮退得远，露出一片平时踩不到的湿滩，她弯腰挑了几块还带着凉气的。",
    gain: { items: ["shell1"] },
  },
  {
    id: "ink",
    tags: ["school"],
    text: "学堂在清仓库，翻出半瓶干了的墨和一堆废纸。先生说这些留着占地方，随便拿。",
    gain: { items: ["ink1"] },
  },

  // ── 组合类（有故事也有两样好处） ────────────────────────
  {
    id: "rain",
    tags: ["nature", "square"],
    text: "突来的阵雨把人都赶到了屋檐下，谁也不认识谁，却聊得很热闹。雨停时天边挂出一道虹。",
    gain: { mood: 2, energy: 2 },
  },
  {
    id: "fair",
    tags: ["square", "shop"],
    text: "集市临时加了一场小型比试，她上去试了一把，赢了一小包东西和一屋子人的叫好。",
    gain: { mood: 2, items: ["berry1"] },
  },
  {
    id: "grandma",
    tags: ["inn", "school", "shop"],
    text: "门口的老人拦着她讲自己年轻时的事，讲了很久，最后往她手里塞了点吃的。",
    gain: { mood: 1, hunger: 3 },
  },
];

/** 把 gain 翻成一句人能读的收获（「心情 +2，金币 +5」）。 */
export function effectTextOf(gain = {}) {
  const bits = [];
  if (gain.mood > 0) bits.push(`心情 +${gain.mood}`);
  if (gain.gold > 0) bits.push(`金币 +${gain.gold}`);
  if (gain.hunger > 0) bits.push(`饱食 +${gain.hunger}`);
  if (gain.energy > 0) bits.push(`精力 +${gain.energy}`);
  for (const id of gain.items || []) {
    const m = material(id);
    if (m) bits.push(`${m[1]} +1`);
  }
  return bits.join("，");
}

/**
 * 掷一段小故事。placeKind 是城内设施的 kind（square/shop/guild/…）；
 * 优先在「这个场合说得通」的那些里挑，挑不到再退回不限场合的那几条。
 */
export function rollTale(placeKind = "square", rnd = Math.random) {
  const fit = TALES.filter((t) => t.tags && t.tags.includes(placeKind));
  const any = TALES.filter((t) => !t.tags || !t.tags.length);
  const pool = fit.length ? fit : any.length ? any : TALES;
  const tale = pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))];
  return {
    id: tale.id,
    text: tale.text,
    gain: { ...tale.gain },
    effectText: effectTextOf(tale.gain),
  };
}
