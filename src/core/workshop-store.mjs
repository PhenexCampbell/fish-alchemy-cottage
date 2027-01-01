/**
 * 工房存档的初始化与 ensure()（从 workshop.mjs 拆出，打断循环依赖）。
 *
 * 原来 errands.mjs 要 import workshop.mjs 的 ensure() 来补 w.workshop，
 * 而 workshop.mjs 又要 import errands.mjs 的 errandPanel() 拼总面板 —— 成了环。
 * 这里只放「无业务依赖的存档结构初始化/迁移」：
 *   · 只从 alchemy.mjs / levels.mjs / talents.mjs / clock.mjs 取静态表和纯函数；
 *   · 不 import workshop.mjs、errands.mjs，也不 import 其他状态机模块。
 * workshop.mjs 继续 `export { ensure, workshopInitial }` 保持对外导出不变。
 */
import {
  RECIPES,
  START_RECIPES,
  recipe,
  commissionFor,
  weeklyCommissionFor,
  weekKeyOf,
  SKILLS,
} from "./alchemy.mjs";
import { ALCHEMY_TREE } from "./progress.mjs";
import { applyTalents } from "./talents.mjs";

// 装备位定义：主手/副手/头部/护甲/手部/腰部/脚部/饰品×2/炼金×3。
// kind 是「这件东西属于哪一类」，recipe 的 effect.slot 写 kind；
// id 是「穿在哪一格」，同 kind 的多格共用一套装备品类。
export const SLOT_DEFS = [
  { id: "hand", kind: "hand", label: "主手" },
  { id: "offhand", kind: "offhand", label: "副手" },
  { id: "head", kind: "head", label: "头部" },
  { id: "charm", kind: "charm", label: "护甲" },
  { id: "gloves", kind: "gloves", label: "手部" },
  { id: "waist", kind: "waist", label: "腰部" },
  { id: "foot", kind: "foot", label: "脚部" },
  { id: "trinket1", kind: "trinket", label: "饰品一" },
  { id: "trinket2", kind: "trinket", label: "饰品二" },
  { id: "alchemy1", kind: "alchemy", label: "炼金一" },
  { id: "alchemy2", kind: "alchemy", label: "炼金二" },
  { id: "alchemy3", kind: "alchemy", label: "炼金三" },
];
export const SLOTS = SLOT_DEFS.map((d) => d.id);
const SLOT_BY_ID = new Map(SLOT_DEFS.map((d) => [d.id, d]));
const LEGACY_SLOT = { tool: "tool1", trinket: "trinket1" };
export const kindOfSlot = (id) => SLOT_BY_ID.get(id)?.kind || null;
export const slotsOfKind = (kind) => SLOT_DEFS.filter((d) => d.kind === kind).map((d) => d.id);

// 周 key（2026-W45）→ 那一周周一中午（北京时间）的时间戳，用来给历史的周委托排序。
// weekKeyOf 用的是 ISO 周（周一是第一天），所以基准要按 ISO 规则找年份里第一个周四。
function weekStartAt(key) {
  const m = /^(\d{4})-W(\d{2})$/.exec(key);
  if (!m) return 0;
  const year = +m[1];
  const no = +m[2];
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Day = (jan4.getUTCDay() + 6) % 7; // 周一=0
  const week1Mon = jan4.getTime() - jan4Day * 86400000;
  return week1Mon + (no - 1) * 7 * 86400000 + 4 * 3600000; // +4h ≈ 北京时间中午
}

export function workshopInitial(now) {
  return {
    gold: 120,
    // 学园学分（2026-12-26 用户 m02307）：学校委托额外给、到校长室兑换 3.5 阶装备。
    credits: 0,
    creditBought: {}, // 校长室兑换记录：货品 id → 已兑次数
    // 船坞工票（2026-12-28 浮空群岛主线）：浮空各城每日委托 + 云海造船各段给，到空港船坞换补给。
    dockTickets: 0,
    dockBought: {}, // 船坞兑换记录：货品 id → 已兑次数
    // 2026-12-28 v2（用户 m08156 F「就用现在的」）：学园学分 / 船坞工票的「累计获得」总账。
    // 只增不减 —— 花掉不影响任务链的累计门槛（creditsEarned / dockTicketsEarned）。
    creditsEarned: 0,
    dockTicketsEarned: 0,
    // 2026-12-28 v2 限购（用户 m08156 C）：按「本周 / 今天」记的已兑次数，刷新周期自然归零。
    creditPeriod: {}, // id → { key, n }
    dockPeriod: {},
    materials: {}, // id → 数量
    goods: [], // 成品，见 makeGood()
    equipment: {
      hand: null,
      offhand: null,
      // 2026-11-18 用户 m06394「装备栏再加 头部 腰部这样一共12个栏」：这两格是新的，
      // 老存档由 ensure() 里的「品类不匹配就摘下重放」补齐，新档直接给 null。
      head: null,
      gloves: null,
      charm: null,
      waist: null,
      foot: null,
      trinket1: null,
      trinket2: null,
      alchemy1: null,
      alchemy2: null,
      alchemy3: null,
    },
    known: [...START_RECIPES],
    skills: [], // 用战斗点学会的战斗技能，永久可用
    // 2026-11-17 用户 m03974「炼金技能用的是炼金等级的技能点和战斗无关别搞混淆了」：
    // 炼金技法树的节点单独存一份，跟战斗技能完全分开两套点池。
    alchemyNodes: [],
    // 2026-11-17 用户 m03193「天赋还没做每5级一个点，天赋分为战斗/魔法/炼金/旅行
    //   每种5个天赋技能…到100级最后一个点」：天赋单独一格，记「天赋 id → 已点级数」。
    //   点池按战斗等级算（每 5 级 1 点，满级 20 点），跟战斗技能点、炼金技法点都不共池。
    talents: {},
    crafts: 0,
    sales: [],
    learnedAt: {},
    found: {}, // 图鉴：素材 id → 第一次捡到的时间
    // 用户 m05744 第 4 条「素材要显示……累计获取数量」：found 只记第一次到手的时间，
    // 数量得另开一本总账（储物箱里的 count 会被炼金扣掉，拿它当「累计获取」是错的）。
    gained: {}, // 图鉴：素材 id → 累计到手件数
    // 用户 m05744 第 4 条「成品要显示炼成数量（以后做成就用）」：按配方累计成功炼成的件数。
    // 失败品不算（炸锅炸出来的是另一回事，记在 fails 里）。
    crafted: {}, // 图鉴：配方 id → 累计炼成件数
    fails: [], // 失败品收藏：每次炸锅留一条，纯记录，东西照样进成品库能卖
    claimedDay: "",
    claimedDaily: {}, // 每日委托一天多单：日期 → 已交的序号数组（2026-11-08）
    weekClaimed: "", // 已经交过的周委托（周 key，如 2026-W46）
    // 历史委托：每交一次记一条，委托面板底下的「历史委托」读它（2026-11-08 用户要求）
    claimHistory: [],
    shopBought: {}, // 工会小卖部：货品 id → 买过的日期（每天每种限一次）
    stallBought: {}, // 集市摊子：货品 id → 买过的日期（用户 m20910）
    // 具名任务链（任务包 9）：chainId → { accepted: bool, done: [stageId…] }。
    // 只有 done 里的阶段算交过，交过才发奖、才解锁下一阶段 —— 所以这里天然幂等：
    // 同一个 stageId 不会进数组两次（发奖前会查）。
    quests: {},
    seededAt: now,
  };
}

export function ensure(w) {
  if (!w.workshop || typeof w.workshop !== "object")
    w.workshop = workshopInitial(Date.now());
  const s = w.workshop;
  if (typeof s.credits !== "number" || !Number.isFinite(s.credits)) s.credits = 0;
  if (!s.creditBought || typeof s.creditBought !== "object") s.creditBought = {};
  if (typeof s.dockTickets !== "number" || !Number.isFinite(s.dockTickets)) s.dockTickets = 0;
  if (!s.dockBought || typeof s.dockBought !== "object") s.dockBought = {};
  // 2026-12-28 v2：累计总账（老档没有 —— 拿现有余额兜底当起点，总比全 0 好）。
  if (typeof s.creditsEarned !== "number" || !Number.isFinite(s.creditsEarned))
    s.creditsEarned = Math.max(0, Number(s.credits) || 0);
  if (typeof s.dockTicketsEarned !== "number" || !Number.isFinite(s.dockTicketsEarned))
    s.dockTicketsEarned = Math.max(0, Number(s.dockTickets) || 0);
  if (!s.creditPeriod || typeof s.creditPeriod !== "object") s.creditPeriod = {};
  if (!s.dockPeriod || typeof s.dockPeriod !== "object") s.dockPeriod = {};
  if (!s.materials) s.materials = {};
  if (!Array.isArray(s.goods)) s.goods = [];
  if (!s.equipment) s.equipment = workshopInitial(Date.now()).equipment;
  // 老存档只有四格（hand/foot/charm/tool），后来的档有六格（多了 offhand/trinket）。
  // 工具和饰品现在各拆成两格：老的那件迁到「一」，第二格留空。
  for (const [from, to] of Object.entries(LEGACY_SLOT)) {
    if (Object.prototype.hasOwnProperty.call(s.equipment, from)) {
      if (!s.equipment[to]) s.equipment[to] = s.equipment[from];
      delete s.equipment[from];
    }
  }
  // 2026-11-17 用户 m03116 第 1 条：tool1/tool2 两个装备格撤掉了，采集工具搬去工具栏。
  // 老存档里那两格上的东西不能就这么丢掉（都是花材料炼的），迁进 s.tools。
  if (!Array.isArray(s.tools)) s.tools = [];
  for (const old of ["tool1", "tool2"]) {
    const uid = s.equipment?.[old];
    if (uid && !s.tools.includes(uid)) s.tools.push(uid);
    if (s.equipment) delete s.equipment[old];
  }
  for (const slot of SLOTS)
    if (!Object.prototype.hasOwnProperty.call(s.equipment, slot))
      s.equipment[slot] = null;
  // 别处可能留着已经不认识的格子名，一并清掉，免得「穿在 ghost 上」看不见。
  for (const key of Object.keys(s.equipment))
    if (!SLOT_BY_ID.has(key)) delete s.equipment[key];
  // 手套以前算「手上」，老档里它可能还挂在主手格 —— 按品类把位置纠正过来。
  // 两段式：先把放错的都摘下来，再逐件找对应品类的空格，避免互相覆盖。
  const byUid = new Map(s.goods.map((g) => [g.uid, g]));
  const misplaced = [];
  for (const id of SLOTS) {
    const uid = s.equipment[id];
    if (!uid) continue;
    const g = byUid.get(uid);
    // 悬空 uid（那件成品已经不在了）：直接清掉
    if (!g) {
      s.equipment[id] = null;
      continue;
    }
    const kind = recipe(g.recipeId)?.[5]?.slot;
    if (!kind || !slotsOfKind(kind).length) continue; // 看不出品类就先不动
    // 2026-11-23 用户 m09224「双持」：副手格本来只收盾（kind "offhand"），
    // 现在点了双持 / 泰坦之握之后副手能放兵器（recipe 的 kind 是 "hand"）。
    // 所以「副手格 + hand 品类」是合法组合，不能被当成放错位置挪回主手。
    const kindOk =
      kind === SLOT_BY_ID.get(id).kind || (SLOT_BY_ID.get(id).kind === "offhand" && kind === "hand");
    if (!kindOk) {
      s.equipment[id] = null;
      misplaced.push([uid, kind]);
    }
  }
  for (const [uid, kind] of misplaced) {
    const targets = slotsOfKind(kind);
    // 2026-11-23 用户 m09224：兵器（kind "hand"）有主副手两个可用格。放错位置时
    // 先找自己品类那一格（hand），但副手格如果空着且点了双持，也是合法落点 ——
    // 之前这里会把它硬塞回主手，等于每次 ensure() 都把副手武器摘掉。
    const tlFix = applyTalents(s.talents || {});
    const dualFix = (tlFix.dualWield || 0) > 0 || (tlFix.titanGrip || 0) > 0;
    const pool = kind === "hand" && dualFix ? ["hand", "offhand"] : targets;
    const to = pool.find((x) => !s.equipment[x]) || pool[0];
    s.equipment[to] = uid;
  }
  if (!Array.isArray(s.known) || !s.known.length)
    s.known = [...START_RECIPES];
  if (!Array.isArray(s.skills)) s.skills = [];
  // 2026-11-18 用户 m03384/m03386 把技能表整批换成设定集的 210 条（sb001…sb210）之后，
  // 老存档里的技能 id（final_shot / tail_whip / assault / herbalist / windmill 这批）
  // 在 SKILLS 里一个都查不到 —— 不清理的话「已学会的技能」那页永远显示 0 个，
  // 而且技能页签里看到的是空的（用户 m06394 刚加的页签，一进去就空着像坏了）。
  // 学过的点不退，只把查不到的 id 剔掉。
  if (s.skills.some((id) => !SKILLS[id])) s.skills = s.skills.filter((id) => SKILLS[id]);
  if (!Array.isArray(s.alchemyNodes)) s.alchemyNodes = [];
  // 2026-11-17 用户 m02472：技法树从「品类×阶」的 16 个聚合节点改成一条配方一个节点
  // ⇒ 老存档里的 gear2 / potion1 这些 key 在 ALCHEMY_TREE 里已经查不到了，
  //   留着会被 pointsOf 算成花掉的点数（还显示不出来）。这里清掉，
  //   已经学会的配方留在 s.known 里不动 —— 学过的不会因为节点没了就变回没学过。
  else s.alchemyNodes = s.alchemyNodes.filter((k) => ALCHEMY_TREE[k]);
  if (!s.talents || typeof s.talents !== "object") s.talents = {};
  // 2026-11-13 用户 m00440：技能卷轴那一整类配方取消了（技能改成买来即会 / 周委托给）。
  // 老存档里可能还留着 skill_* 的「已学会配方」和没吃掉的卷轴成品 —— 那些 id 已经
  // 在 RECIPES 里查不到了，留着会在配方架/成品库里渲染成一行空白，这里顺手清掉。
  if (s.known.some((id) => !recipe(id)))
    s.known = s.known.filter((id) => recipe(id));
  if (s.goods.some((g) => g.category === "skill" || !recipe(g.recipeId)))
    s.goods = s.goods.filter((g) => g.category !== "skill" && recipe(g.recipeId));
  if (!Array.isArray(s.sales)) s.sales = [];
  if (!s.found || typeof s.found !== "object") s.found = {};
  // 用户 m05744 第 4 条：图鉴要显示「累计获取数量」与「累计炼成数量」。
  // 老存档没有这两本账 —— 拿储物箱余量兜底当起点，总比全 0 好（至少不会出现
  // 「箱子里有 12 个、图鉴写着到手 0 个」这种自相矛盾的画面）。
  if (!s.gained || typeof s.gained !== "object") s.gained = { ...s.materials };
  if (!s.crafted || typeof s.crafted !== "object") s.crafted = {};
  if (!Array.isArray(s.fails)) s.fails = [];
  if (typeof s.weekClaimed !== "string") s.weekClaimed = "";
  if (!Array.isArray(s.claimHistory)) s.claimHistory = [];
  // 每日委托从「一天一单」改成「一天三单」：老档的 claimedDay 表示那天的单已交，
  // 迁到 claimedDaily（只算第 0 单，另外两单照常可接）。
  if (!s.claimedDaily || typeof s.claimedDaily !== "object") s.claimedDaily = {};
  if (s.claimedDay && !Array.isArray(s.claimedDaily[s.claimedDay]))
    s.claimedDaily[s.claimedDay] = [0];
  // 加「历史委托」之前交过的单没有记录，这里补回来：claimedDay / weekClaimed 还留着日期，
  // 拿那天的委托公式重算一遍就能知道交的是哪件、拿了多少 —— 不补的话老档打开是空的。
  if (s.claimedDay && !s.claimHistory.some((h) => !h.weekly && h.day === s.claimedDay)) {
    const old = commissionFor(s.claimedDay, s.known);
    if (old)
      s.claimHistory.push({
        at: Date.parse(s.claimedDay + "T12:00:00+08:00") || 0,
        weekly: false,
        day: s.claimedDay,
        recipeId: old.recipeId,
        label: recipe(old.recipeId)[1],
        reward: old.reward,
      });
  }
  if (s.weekClaimed && !s.claimHistory.some((h) => h.weekly && h.day === s.weekClaimed)) {
    const oldW = weeklyCommissionFor(s.weekClaimed, s.known);
    if (oldW)
      s.claimHistory.push({
        at: weekStartAt(s.weekClaimed),
        weekly: true,
        day: s.weekClaimed,
        recipeId: oldW.recipeId,
        label: recipe(oldW.recipeId)[1],
        reward: oldW.reward,
      });
  }
  if (!s.shopBought || typeof s.shopBought !== "object") s.shopBought = {};
  // 集市（用户 m20910）是后来加的，老存档没这个字段。
  if (!s.stallBought || typeof s.stallBought !== "object") s.stallBought = {};
  // 具名任务链（任务包 9）是后来加的，老档没有 —— 给空对象，不能给 undefined，
  // 否则 questPanel() 里 `quests[chain.id].done` 直接炸。
  if (!s.quests || typeof s.quests !== "object") s.quests = {};
  // 从旧档补图鉴：箱子里已有的素材说明她捡到过，只是那时候还没有图鉴。
  for (const id of Object.keys(s.materials))
    if (!s.found[id]) s.found[id] = s.seededAt || Date.now();
  return s;
}
