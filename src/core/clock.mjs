// 时间口径（用户 m11068：「别半夜发消息，委托也是早上刷新」；
// 用户 m14499 最终定稿：「11点之后 到早上8点不发，你每日委托改成8点发布，不要0点，鱼鱼看到就要做」）。
// 1) 普通游戏数据（菜单、小卖部、市场）仍按北京时间零点换日 —— 老存档与老测试都依赖这个。
// 2) 委托单独一套：**早上 8 点换日**，且委托播报就在 8 点发出去 ——
//    「鱼鱼看到就要做」，所以发布时刻必须和换日时刻是同一刻。
// 3) 消息（bulletin / share）23:00~08:00 一律压到早上 8 点再发。
export const BJ = 28800000; // 北京时间偏移
export const DAY_START_HOUR = 8; // 委托换日时刻（也是每日委托播报时刻）
export const QUIET_FROM = 23; // 安静时段开始
export const QUIET_TO = 8; // 安静时段结束

export const bjHour = (now) => new Date(now + BJ).getUTCHours();

// 北京时间日期（零点换日）
export const dayKey = (now) =>
  new Date(now + BJ).toISOString().slice(0, 10);

// 委托用的日期键：早上 8 点才换，凌晨 0~8 点仍算前一天。
export const commissionDayKey = (now) =>
  new Date(now + BJ - DAY_START_HOUR * 3600000).toISOString().slice(0, 10);

export const isQuiet = (now) => {
  const h = bjHour(now);
  return h >= QUIET_FROM || h < QUIET_TO;
};

// 下一个「早上 8 点」的时间戳（已经在白天时返回 now）。
export function nextQuietEnd(now) {
  if (!isQuiet(now)) return now;
  const bj = new Date(now + BJ);
  const target = new Date(
    Date.UTC(
      bj.getUTCFullYear(),
      bj.getUTCMonth(),
      bj.getUTCDate() + (bj.getUTCHours() >= QUIET_TO ? 1 : 0),
      QUIET_TO,
      0,
      0,
    ),
  );
  return target.getTime() - BJ;
}
