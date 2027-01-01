// 事件 → 播报任务 的映射（用户 m06948 的全流程播报）。
// 放在 core 里、且**不依赖 sharp**：这里只决定「什么事件要发什么」，真正拼图在
// game/bulletin.mjs，由 bridge-adapter 在发消息时调用。
//
// 返回 { id, payload } 或 null。id 用事件 id，天然去重（outbox 是 INSERT OR IGNORE）。

const STAGE = {
  departed: (e) => ({ stage: "depart", tripId: e.data.tripId }),
  battle_won: (e) => ({
    stage: "battle",
    tripId: e.data.tripId,
    outcome: "won",
    enemy: e.data.label,
    rounds: e.data.rounds,
  }),
  battle_lost: (e) => ({
    stage: "battle",
    tripId: e.data.tripId,
    outcome: "lost",
    enemy: e.data.label,
    rounds: e.data.rounds,
  }),
  returned: (e) => ({ stage: "loot", tripId: e.data.tripId }),
  brewed: (e) => ({
    stage: "brew",
    uid: e.data.uid,
    recipeId: e.data.recipeId,
    quality: e.data.quality,
    score: e.data.score,
  }),
  brew_failed: (e) => ({
    stage: "brew",
    uid: e.data.uid,
    recipeId: e.data.recipeId,
    quality: "fail",
    score: e.data.score,
  }),
  commission_claimed: (e) => ({
    stage: "claim",
    recipeId: e.data.recipeId,
    reward: e.data.reward,
    weekly: !!e.data.weekly,
    // 2026-11-09 m12050：委托额外送一份限量素材
    bonusMaterial: e.data.bonusMaterial || "",
    bonusLabel: e.data.bonusLabel || "",
    // 用户 m04863：委托搭赠从「图纸」换成「成品」（优良品质）
    bonusGoodLabel: e.data.bonusGoodLabel || "",
  }),
  sold: (e) => ({
    stage: "sell",
    uid: e.data.uid,
    label: e.data.label,
    price: e.data.price,
  }),
  // 打工（用户 m14499 第 2 条 A：「没钱鱼鱼就要去工作」，并要一张打工立绘）
  job_done: (e) => ({
    stage: "job",
    tripId: e.data.tripId,
    label: e.data.label,
    pay: e.data.pay,
  }),
  // 2027-01-01 称号解锁播报
  title_unlocked: (e) => ({
    stage: "title",
    titleId: e.data.id,
    titleName: e.data.name,
    prefix: e.data.prefix,
    quote: e.data.quote || "",
  }),
  // 喝药（用户 m14499 第 4 条 A）：不必播报，但留着方便以后加。
};

// 炸锅时 brew_failed 和 brewed 会连着来（同一个 uid），只要报一次「失败」。
// 这里把 brewed 里 quality==="fail" 的那条过滤掉，避免重复播报。
export function bulletinFor(e, w) {
  const make = STAGE[e.type];
  if (!make) return null;
  if (e.type === "brewed" && e.data.quality === "fail") return null;
  return { id: `bulletin:${e.type}:${e.id}`, payload: make(e) };
}

// 每天第一单委托下来时的「今日委托」播报（server 的 5 秒 tick 每 30 分钟
// 会考虑要不要出门，顺手在这里挂一条每日一次的卡片）。
export function dailyBulletinId(day) {
  return `bulletin:daily:${day}`;
}
