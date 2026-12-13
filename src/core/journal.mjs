// 日记（用户 m07796）：「改成每天记录 去了哪些地方，赚了多少花了多少，
// 打倒了哪些怪物，等等；左右可以翻页，可以选日期」。
//
// 原来日记走的是老桥接 3102 的接口，桥接一关就只剩一句「尚未连接QQ」。
// 这里改成直接读本机的 events 表 —— 它本来就一笔一笔记着出门、战斗、卖货、
// 买货、炼成、种地、养鱼、逛城，只是以前没人把它按天整理出来。
//
// 设计口径：
//   · 一天一篇，篇内分块（去了哪 / 钱 / 怪物 / 炼成 / 带回 / 后花园 / 鱼池 / 别的）
//   · 只记「发生了什么」，不做文学加工 —— 数字必须能对得上账
//   · 老存档里有些 destination 是上一版地图的 id（doorstep/zhongshan…），
//     所以地点名一律取事件里存下来的 label，查不到就不写，绝不硬猜
import { MATERIALS, RECIPES, QUALITY_TIERS } from "./alchemy.mjs";
import { BJ } from "./clock.mjs";

export const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

export const dayOf = (at) => new Date(at + BJ).toISOString().slice(0, 10);

export function weekdayOf(day) {
  return WEEKDAYS[new Date(day + "T00:00:00Z").getUTCDay()] || "";
}

export function dayLabel(day) {
  const [, m, d] = String(day).split("-").map(Number);
  if (!m || !d) return String(day);
  return `${m} 月 ${d} 日 · ${weekdayOf(day)}`;
}

const MAT = new Map(MATERIALS.map((m) => [m[0], m]));
const REC = new Map(RECIPES.map((r) => [r[0], r]));
const matLabel = (id) => MAT.get(id)?.[1] || id || "";
const recLabel = (id) => REC.get(id)?.[1] || id || "";
// events 里存的是品质 key（plain/good…），日记要写中文标签；
// 老事件里可能没有 key，就按分数反推。
const qualityLabel = (key, score) =>
  QUALITY_TIERS.find((q) => q.key === key)?.label ||
  QUALITY_TIERS.find((q) => (score ?? 0) >= q.min)?.label ||
  "";

// 一条 SQL 把整本账拿出来。events 表只增不删，行数很少（几天也才几百行）。
export function readEvents(db, limit = 40000) {
  const n = Number(limit) > 0 ? Math.floor(Number(limit)) : 40000;
  const out = [];
  for (const row of db
    .prepare(`SELECT json FROM events ORDER BY revision DESC LIMIT ${n}`)
    .all()) {
    try {
      out.push(JSON.parse(row.json));
    } catch {
      /* 坏行跳过，不让一行脏数据毁掉整本日记 */
    }
  }
  return out.reverse();
}

export function journalDays(events) {
  const set = new Set();
  for (const e of events) if (e?.at) set.add(dayOf(e.at));
  return [...set].sort().reverse();
}

export function journalFor(events, day) {
  const list = events.filter((e) => dayOf(e.at) === day);
  const places = new Map(); // label -> { gathers, jobs, visits, hit }
  const touch = (label, patch) => {
    if (!label) return;
    const cur = places.get(label) || {
      label,
      gathers: 0,
      jobs: 0,
      visits: 0,
      hit: 0,
      earned: 0,
    };
    places.set(label, { ...cur, ...patch(cur) });
  };

  const earned = [];
  const spent = [];
  const battles = [];
  const brews = [];
  const failed = [];
  const loot = new Map();
  const garden = { planted: 0, harvested: 0, seeds: [] };
  const pond = { stocked: 0, harvested: 0 };
  const levels = [];
  const other = [];
  let meals = 0;
  let photos = 0;
  let restocks = 0;
  let visitsHit = 0;

  for (const e of list) {
    const d = e.data || {};
    switch (e.type) {
      case "returned": {
        // 采集/散步回来的那一笔，place 是出门时冻结的地点名
        if (d.place && d.place !== "家附近")
          touch(d.place, (c) => ({ gathers: c.gathers + 1 }));
        else touch(d.place || "家附近", (c) => ({ gathers: c.gathers + 1 }));
        break;
      }
      case "job_done": {
        touch(d.label || "打零工", (c) => ({
          jobs: c.jobs + 1,
          earned: c.earned + (d.pay || 0),
        }));
        if (d.pay) earned.push({ label: d.label || "打零工", amount: d.pay });
        break;
      }
      case "city_visit": {
        touch(d.label || "", (c) => ({
          visits: c.visits + 1,
          hit: c.hit + (d.hit ? 1 : 0),
        }));
        if (d.hit) visitsHit++;
        break;
      }
      case "battle_won":
      case "battle_lost":
        battles.push({
          label: d.label || d.enemy || "不知名的东西",
          won: e.type === "battle_won",
          rounds: d.rounds || 0,
        });
        break;
      case "material_gained": {
        const k = matLabel(d.item);
        loot.set(k, (loot.get(k) || 0) + 1);
        break;
      }
      case "brewed":
        brews.push({
          label: recLabel(d.recipeId),
          score: d.score ?? 0,
          quality: qualityLabel(d.quality, d.score),
        });
        break;
      case "brew_failed":
        failed.push({ label: recLabel(d.recipeId), score: d.score ?? 0 });
        break;
      case "sold":
        if (d.price) earned.push({ label: d.label || "卖货", amount: d.price });
        break;
      case "commission_claimed":
        if (d.reward)
          earned.push({
            label: (d.weekly ? "周委托 · " : "委托 · ") + recLabel(d.recipeId),
            amount: d.reward,
          });
        break;
      case "shop_bought":
        if (d.price) spent.push({ label: d.label || d.itemId || "买货", amount: d.price });
        break;
      case "recipe_learned":
        if (d.cost) spent.push({ label: "学配方 · " + recLabel(d.recipeId), amount: d.cost });
        break;
      case "garden_planted":
        garden.planted++;
        break;
      case "garden_harvested":
        garden.harvested++;
        break;
      case "garden_seed_gained":
        if (d.label) garden.seeds.push(d.label);
        break;
      case "pond_stocked":
        pond.stocked++;
        break;
      case "pond_harvested":
        pond.harvested++;
        break;
      case "level_up":
        levels.push({
          track: d.track === "battle" ? "战斗" : "炼金",
          level: d.level || 0,
        });
        break;
      case "meal":
      case "travel_meal":
        meals++;
        break;
      case "photo_captured":
        photos++;
        break;
      case "potion_drunk":
        other.push(`喝了「${d.label || "药水"}」`);
        break;
      case "restocked":
        if (!d.automatic && d.actor === "guest") restocks++;
        break;
      default:
        break;
    }
  }

  const placeRows = [...places.values()].map((p) => ({
    ...p,
    reason: [p.gathers ? "去过" : "", p.jobs ? "干活" : "", p.visits ? "逛过" : ""]
      .filter(Boolean)
      .join("·"),
  }));
  const earnedTotal = earned.reduce((n, x) => n + (x.amount || 0), 0);
  const spentTotal = spent.reduce((n, x) => n + (x.amount || 0), 0);

  return {
    day,
    label: dayLabel(day),
    weekday: weekdayOf(day),
    places: placeRows,
    earned,
    spent,
    earnedTotal,
    spentTotal,
    net: earnedTotal - spentTotal,
    battles,
    brews,
    failed,
    loot: [...loot.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count),
    garden,
    pond,
    levels,
    other,
    meals,
    photos,
    restocks,
    visitsHit,
    empty: !placeRows.length && !earned.length && !battles.length && !brews.length,
  };
}

// 给页面用的块：一块一个小标题 + 一行正文。客户端只负责排版，不再拼业务逻辑。
export function journalBlocks(entry) {
  const blocks = [];
  const push = (title, text) => {
    if (text) blocks.push({ title, text });
  };
  if (entry.places.length) {
    push(
      "去了哪儿",
      entry.places
        .map((p) => {
          if (p.jobs) return `${p.label}（干活）`;
          if (p.gathers) return p.gathers > 1 ? `${p.label} ×${p.gathers}` : p.label;
          return `${p.label}${p.hit ? "（撞上热闹）" : ""}`;
        })
        .join("、"),
    );
  }
  if (entry.earnedTotal || entry.spentTotal) {
    const lines = [];
    const group = (arr) => {
      const m = new Map();
      for (const x of arr) m.set(x.label, (m.get(x.label) || 0) + x.amount);
      return [...m.entries()].map(([k, v]) => `${k} ${v} 枚`);
    };
    if (entry.earnedTotal) lines.push(`赚了 ${entry.earnedTotal} 枚：${group(entry.earned).join("，")}`);
    if (entry.spentTotal) lines.push(`花了 ${entry.spentTotal} 枚：${group(entry.spent).join("，")}`);
    push("钱", lines.join("\n"));
  }
  if (entry.battles.length) {
    push(
      "打倒了",
      entry.battles
        .map((b) => `${b.label}${b.won ? "" : "（没打过，退回来了）"}`)
        .join("、"),
    );
  }
  if (entry.brews.length) {
    push(
      "开锅",
      entry.brews
        .map((b) => `${b.label}（${b.quality} ${b.score} 分）`)
        .join("、"),
    );
  }
  if (entry.failed.length) {
    push("手滑", entry.failed.map((b) => `${b.label}（${b.score} 分，糊了）`).join("、"));
  }
  if (entry.loot.length) {
    push(
      "带回",
      entry.loot.map((x) => (x.count > 1 ? `${x.label}×${x.count}` : x.label)).join("、"),
    );
  }
  if (entry.garden.planted || entry.garden.harvested || entry.garden.seeds.length) {
    const bits = [];
    if (entry.garden.planted) bits.push(`种下 ${entry.garden.planted} 格`);
    if (entry.garden.harvested) bits.push(`收了 ${entry.garden.harvested} 格`);
    if (entry.garden.seeds.length) bits.push(`得了 ${entry.garden.seeds.join("、")}`);
    push("后花园", bits.join("，"));
  }
  if (entry.pond.stocked || entry.pond.harvested) {
    const bits = [];
    if (entry.pond.stocked) bits.push(`下了 ${entry.pond.stocked} 池苗`);
    if (entry.pond.harvested) bits.push(`捞了 ${entry.pond.harvested} 池`);
    push("鱼池", bits.join("，"));
  }
  if (entry.levels.length) {
    push(
      "长进",
      entry.levels.map((l) => `${l.track}到了 ${l.level} 级`).join("、"),
    );
  }
  const misc = [];
  if (entry.meals) misc.push(`吃了 ${entry.meals} 顿`);
  if (entry.photos) misc.push(`拍了 ${entry.photos} 张照片`);
  if (entry.restocks) misc.push(`添了 ${entry.restocks} 次冰箱`);
  if (entry.other.length) misc.push(entry.other.join("，"));
  if (misc.length) push("别的", misc.join("，"));
  return blocks;
}
