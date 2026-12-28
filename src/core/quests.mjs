// 具名任务链（2026-11-19，任务包 9）
//
// 以前只有「商会每日三单 + 工会周单一单」，都是按日期抽配方、没有名字、没有前后关系，
// 玩家永远看不出自己在往哪儿走。187 张任务专属配方（clover 88 + witch4/5/6 93 + 装饰 6）
// 也只是躺着，等哪天被 blueprintRewardFor 抽到。
//
// 这里补的是**有名字、有阶段、有前置、能从头看到尾**的系列任务：
//   · 接取 → 交东西 → 拿奖励 → 解锁下一阶段，串成一条线；
//   · 奖励在接取时就能看见（奖励预览），不是交了才知道给什么；
//   · 每一阶段只能领一次，进度写进存档，重进游戏还在（幂等领取）；
//   · 阶段前置只认「上一阶段交完了」，不跳级 —— 所以不会有人第一天就来要六阶魔女武装。
//
// 只挂四条真实的线（不硬造 187 个孤立任务）：
//   clover  「四叶草之路」5 阶段 —— 素坯 → 七色 → 兵种齐全 → 全色二段
//   witch   「魔女的武装」3 阶段 —— 四阶入门 → 五阶 → 六阶
//   curio   「旅人的藏品」2 阶段 —— 杂货 → 成套
//   airship 「云海造船」8 阶段 —— 浮空群岛主线（2026-12-28 用户拍板 1A/2A/3A/4A/5A/6A/7B/8A）：
//           八件一套，炼一件发下一张图纸；在卡拉米尔云港的空港船坞接与交，35 级 + 到过云港。
//           （2026-11-29 用户 m03102「按这个来」；八件集齐航程减半，见 world.mjs）
//
// ⚠️ 与任务包 10（分步合成）分开算：素坯前置是 brew 的硬规则，这里是「任务要你交什么」，
// 两边互不冒充对方的完成度。
//
// 2026-12-03：任务链的条件判定接进 tasks.mjs 的 taskProgress（它零 import，不会成环），
// 这样「搜集素材 / 通关副本 / 打倒怪物 / 累计完成委托」四种口径都能直接复用。
import { taskProgress } from "./tasks.mjs";


// 交东西的判据：每条 need 是一个 { test(good) → bool, count, distinct }
//   test    : 这个成品算不算数
//   count   : 要几件
//   distinct: 是否要求「各不一样」（按 recipeId 去重）
const CLOVER_BASE = /^clover_(staff|mace|wand|orb|sword|bow|scythe|axe|rapier|katana|shield)$/;
const CLOVER_COLOR =
  /^clover_(staff|mace|wand|orb|sword|bow|scythe|axe|rapier|katana|shield)_(agate|amber|jade|aqua|fluor|obsidian|diamond)$/;
const WITCH_TIER = (n) => new RegExp("^witch" + n + "_");
// 魔女系列的护具（hat/dress/cloak/boots/gloves/ring/veil/crown）和 20 件武器分开算：
// 设定集里护具是随阶位整套换的，武器才是逐把做的。
const WITCH_GEAR = /^witch(\d)_(hat|dress|cloak|boots|gloves|ring|veil|crown)$/;
const WITCH_WEAPON = /^witch(\d)_[a-z]+_\d+$/;
const CURIO = /^curio_/;

const need = (test, count, distinct = false) => ({ test, count, distinct });
// 2026-12-03 用户 m06122 第 3 条：任务链要能按「搜集素材 / 通关副本 / 打倒怪物 /
// 累计完成委托」这几种口径推进（以前只支持「制成记录」和「交成品」两种）。
// 这里直接复用 tasks.mjs 的进度判定（零依赖，不会成环），怪物和采集点先用
// `__acad_*` 这种填充符占位，等学园城与周边采集点做好再换成真 id。
const cond = (spec, count, label) => ({ source: "task", need: spec, count, label });

// 任务按「终身制成总账」推进：不会要求吞掉玩家正在使用的装备，也不要求先交物品才解锁制作它的图纸。
export const craftedValue = (w, test, distinct = false) => {
  const entries = Object.entries(w.workshop?.crafted || {}).filter(([id]) => test({ recipeId: id }));
  return distinct ? entries.filter(([, n]) => Number(n) > 0).length : entries.reduce((a, [, n]) => a + Number(n || 0), 0);
};
export const craftedAtValue = (w, test, since = 0) => Object.entries(w.workshop?.craftedAt || {})
  .filter(([id, row]) => Number(row?.at) >= Number(since || 0) && test({ recipeId: id }))
  .reduce((sum, [, row]) => sum + (Number(row?.count) || 0), 0);
const stageNeed = (stage) => stage?.need?.source === "goods" ? stage.need : null;
export function stagePick(stage, w) {
  if (stageNeed(stage)) return pickForStage(stage, w.workshop?.goods || [], new Set(Object.values(w.workshop?.equipment || {}).filter(Boolean)));
  if (stage.need?.source === "task") {
    const value = taskProgress(w, { need: stage.need.need || {} });
    const count = Number(stage.need.count) || 1;
    return {
      ok: value >= count,
      picked: [],
      progress: Math.min(value, count),
      why: value >= count ? "" : `还需 ${count - value}（${stage.need.label || "进度"}）`,
    };
  }
  const chainId = stage.id.split("-")[0];
  const acceptedAt = w.workshop?.quests?.[chainId]?.acceptedAt || 0;
  const value = stage.need.source === "crafted" ? craftedAtValue(w, stage.need.test, acceptedAt) : craftedValue(w, stage.need.test, stage.need.distinct);
  return { ok: value >= stage.need.count, picked: [], progress: Math.min(value, stage.need.count), why: value >= stage.need.count ? "" : `还需制成 ${stage.need.count - value} 件` };
}

// 长链入门配方随任务解锁，不新增一套平行技能树：接取时学会素坯，第一步再给赋色与部件。
export const QUEST_START_RECIPES = {
  clover: ["clover_sword", "clover_staff", "clover_bow"],
  witch: [],
  // 自己的飞空艇：接任务时先给第一件（动力炉），后面七件靠八段任务一段发一张。
  airship: ["ship_core4"],
};

export const QUEST_CHAINS = [
  {
    id: "clover",
    name: "四叶草之路",
    desc: "工房老师傅留下的活计：先把素坯打出来，再一件件给它赋色。",
    // 没有任何前置：这是入门线，谁都能接。
    unlock: null,
    // 用户 m05506：「四叶草和魔女线是后期，不急玛拉利亚地图开启后才开四叶草任务暂时封存」
    // ⇒ 数据保留（奖励、阶段、图纸都不动），只是先不对外开接取口。
    //   等玛拉利亚地图开放，把这个 sealed 删掉就整条线复活。
    // 2026-12-26 用户 m02307：「记得设计四叶草装备的任务，校长室需要特殊设计」——
    // 玛拉利亚地图开了，四叶草线不再封存：35 级、到过学园城才能在校门口接到。
    minLevel: 35,
    needCity: "manaliaacad",
    stages: [
      {
        id: "clover-1",
        title: "先打一件素坯",
        hint: "先炼出任意一把四叶草素坯。任务按制成记录推进，不会吞掉你的装备。",
        need: need((g) => CLOVER_BASE.test(String(g.recipeId || "")), 1),
        // ⚠️ 2026-11-24 孤儿审计：原来这里发 part_blade3 与 part_focus3（秘银刃部·A /
        // 法器核心·A）。四叶草赋色走的是「素坯 + 武器把手 + 七色宝石」三件，从来不
        // 用刃部/法器核；而 blade/focus 的 3 阶版本原本是给魔女三阶武器用的，可魔女
        // 武装从四阶起步（`baseComponents` 只认 /^witch([456])_/）⇒ 这两张图纸发下去
        // 永远炼不成任何成品，是纯死奖。改成实打实能用的：把手 + 七色宝石 + 赋色图纸。
        reward: { gold: 120, recipes: ["part_handle", "part_gem_agate", "part_gem_amber", "part_gem_jade", "part_gem_aqua", "part_gem_fluor", "part_gem_obsidian", "part_gem_diamond", "clover_sword_agate", "clover_staff_agate", "clover_bow_agate", "clover_sword_amber", "clover_sword_jade", "clover_sword_aqua", "clover_sword_fluor", "clover_sword_obsidian", "clover_sword_diamond"], label: "120 金币 · 武器把手、七色宝石与赋色图纸" },
      },
      {
        id: "clover-2",
        title: "七色各来一件",
        hint: "七种颜色都要做过。按你的制成记录结算，已拥有的好装备不会被吃掉。",
        need: need((g) => CLOVER_COLOR.test(String(g.recipeId || "")), 7),
        reward: { gold: 380, label: "380 金币 · 三阶赋色熟练证明" },
      },
      {
        id: "clover-3",
        title: "换三个兵种试试",
        hint: "法杖、近战、弓 —— 不同的兵器各制成一件，装备继续留着。",
        need: need(
          (g) => CLOVER_COLOR.test(String(g.recipeId || "")) && /_(staff|sword|bow)_/.test(String(g.recipeId || "")),
          3,
          true,
        ),
        reward: { gold: 520, label: "520 金币" },
      },
      {
        id: "clover-4",
        title: "凑齐一整轮",
        hint: "七种颜色都制成过。按制成记录核验，不需要交出装备。",
        need: need((g) => CLOVER_COLOR.test(String(g.recipeId || "")), 7),
        reward: { gold: 900, recipes: ["witch4_hat"], label: "900 金币 · 四阶魔女护具图纸 · 解锁「魔女的武装」" },
      },
    ],
  },
  {
    id: "witch",
    name: "魔女的武装",
    desc: "魔女、大魔女、魔女之王 —— 三套不同的行头，一件比一件难。",
    // 系列解锁：四叶草线走完（第 4 阶段交完）才开放。
    unlock: { chain: "clover", stage: "clover-4" },
    // 2026-12-28 全流程模拟发现：玛拉利亚地图已经开了（四叶草线 12-26 已解封），但魔女线
    // 的 sealed 还留着 → clover-4 奖励写着「解锁『魔女的武装』」，玩家却永远接不了。
    // 删掉 sealed，恢复「四叶草走完 → 魔女线开放」的原本设计（不需要到城里接，任何地方可接）。
    stages: [
      {
        id: "witch-1",
        title: "四阶的门槛",
        hint: "先制成一件四阶护具 —— 帽、裙、斗篷、靴、手套、戒指、面纱、冠，任选一样。",
        need: need((g) => {
          const m = WITCH_GEAR.exec(String(g.recipeId || ""));
          return !!m && m[1] === "4";
        }, 1),
        reward: { gold: 600, recipes: ["part_blade4", "part_focus4", "witch4_fire_01", "witch4_star_16"], label: "600 金币 · 四阶刃部/法器核心/物魔两张武器图纸" },
      },
      {
        id: "witch-2",
        title: "四阶的两把兵器",
        hint: "制成两件不同的四阶武器；两张入门图纸先给你。",
        need: need((g) => {
          const m = WITCH_WEAPON.exec(String(g.recipeId || ""));
          return !!m && m[1] === "4";
        }, 2, true),
        reward: { gold: 1100, recipes: ["part_blade5", "part_focus5", "witch5_fire_01", "witch5_star_15"], label: "1100 金币 · 五阶刃部/法器核心/物魔两张武器图纸" },
      },
      {
        id: "witch-3",
        title: "踏进五阶",
        hint: "制成一件五阶武器，物攻或法杖都可。",
        need: need((g) => {
          const m = WITCH_WEAPON.exec(String(g.recipeId || ""));
          return !!m && m[1] === "5";
        }, 1),
        reward: { gold: 2000, recipes: ["part_blade6", "part_focus6", "witch6_star_06"], label: "2000 金币 · 六阶刃部/法器核心/魔女武器图纸" },
      },
      {
        id: "witch-4", title: "魔女的尽头",
        hint: "制成一件六阶魔女武器，证明这条路已经走到最后。",
        need: need((g) => WITCH_WEAPON.test(String(g.recipeId || "")) && String(g.recipeId).startsWith("witch6_"), 1),
        reward: { gold: 3200, label: "3200 金币 · 魔女线完成纪念" },
      },
    ],
  },
  {
    id: "curio",
    name: "旅人的藏品",
    desc: "不值钱、但看着开心的东西。收到整套，柜台上就摆得好看。",
    unlock: null,
    stages: [
      {
        id: "curio-1",
        title: "先收三样小玩意儿",
        hint: "海螺、浮木、羽毛笔之类的都算，三件不重样。",
        need: need((g) => CURIO.test(String(g.recipeId || "")), 3, true),
        reward: { gold: 150, label: "150 金币" },
      },
      {
        id: "curio-2",
        title: "凑成一套",
        hint: "五件不重样的藏品，摆出来才像回事。",
        need: need((g) => CURIO.test(String(g.recipeId || "")), 5, true),
        reward: { gold: 420, label: "420 金币" },
      },
    ],
  },
  {
    // 2026-11-29 用户 m03102：「按这个来」—— 上一版八件套标着 S 阶，材料却是六阶货
    // （坠星核 / 世界树的树皮 / 神魂玉），只在 Lv.84+ 的六阶点才采得到，等于画饼。
    // 改成 M 版：八件全部吃三阶材料，做出来是四阶；每炼成一件发下一张图纸，
    // 八件都有炼制记录就算装好了自己的飞空艇，跨城航程 90 → 45 分钟。
    id: "airship",
    name: "云海造船",
    desc: "浮空群岛的城都悬在云上，空港船坞的老匠手里有八张没画完的图纸，每一张对应船上的一个部位。炼一件，老匠就把下一张给你。",
    unlock: null,
    // 2026-12-28：浮空群岛主线。和马纳利亚的四叶草线同口径 —— 35 级、到过云港，在空港船坞接与交。
    minLevel: 35,
    needCity: "skyport",
    stages: [
      {
        id: "airship-1",
        title: "先点火：动力炉",
        hint: "八件里的第一件。山铜做壳、火晶做心，炼出来炉子才会着。",
        need: need((g) => g.recipeId === "ship_core4", 1),
        reward: { gold: 400, dockTickets: 2, recipes: ["ship_balloon4"], label: "400 金币 · 2 船坞工票 · 气囊图纸" },
      },
      {
        id: "airship-2",
        title: "把船浮起来：气囊",
        hint: "硬皮在外、天蚕丝在内。这一件做完，你才知道船该有多大。",
        need: need((g) => g.recipeId === "ship_balloon4", 1),
        reward: { gold: 450, dockTickets: 3, recipes: ["ship_keel4"], label: "450 金币 · 3 船坞工票 · 龙骨图纸" },
      },
      {
        id: "airship-3",
        title: "支起骨架：龙骨",
        hint: "铁木做骨、山铜包边。所有的重量最后都压在它身上。",
        need: need((g) => g.recipeId === "ship_keel4", 1),
        reward: { gold: 520, dockTickets: 4, recipes: ["ship_sail4"], label: "520 金币 · 4 船坞工票 · 云帆图纸" },
      },
      {
        id: "airship-4",
        title: "让它认风：云帆",
        hint: "天蚕丝的帆面缝起来很费工，但风一过它自己会找方向。",
        need: need((g) => g.recipeId === "ship_sail4", 1),
        reward: { gold: 560, dockTickets: 4, recipes: ["ship_prop4"], label: "560 金币 · 4 船坞工票 · 推进器图纸" },
      },
      {
        id: "airship-5",
        title: "给它力气：推进器",
        hint: "桨叶接上魔石回路，转起来几乎没有声音——夜里飞也不吵。",
        need: need((g) => g.recipeId === "ship_prop4", 1),
        reward: { gold: 640, dockTickets: 5, recipes: ["ship_helm4"], label: "640 金币 · 5 船坞工票 · 舵机图纸" },
      },
      {
        id: "airship-6",
        title: "教它听话：舵机",
        hint: "月长石嵌在刻度盘上，夜里发一点冷光，指哪儿船就往哪儿偏。",
        need: need((g) => g.recipeId === "ship_helm4", 1),
        reward: { gold: 720, dockTickets: 5, recipes: ["ship_anchor4"], label: "720 金币 · 5 船坞工票 · 锚索图纸" },
      },
      {
        id: "airship-7",
        title: "拴住它：锚索",
        hint: "巨兽骨的锚爪、巨牙绞的粗索。落下去的时候声音很沉。",
        need: need((g) => g.recipeId === "ship_anchor4", 1),
        reward: { gold: 800, dockTickets: 6, recipes: ["ship_lamp4"], label: "800 金币 · 6 船坞工票 · 导航灯图纸" },
      },
      {
        id: "airship-8",
        title: "最后点一盏灯",
        hint: "月光珍珠磨薄做灯罩，隔着云也能看见。装好这一件，船就是你的了——以后跨城不用再等那么久，航程短一半。",
        need: need((g) => g.recipeId === "ship_lamp4", 1),
        reward: { gold: 1600, dockTickets: 8, label: "1600 金币 · 8 船坞工票 · 飞空艇八件齐（跨城航程减半）" },
      },
    ],
  },
  // ── 玛拉利亚 · 学园的委托（2026-12-03 用户 m06122 第 3 条预配）──────────
  // 用户原话：「任务链你可以先预配，比如搜集多少素材，通关什么副本，打倒多少只怪物，
  //   还可以设置累计完成多少次委托，至于怪物和采集点你可以先用填充符替代，
  //   后面实际设计好之后再替换」。
  // ⇒ 五段都按「素材 / 击杀 / 通关 / 委托 / 头目」五种口径摆好，怪物与采集点
  //   一律用 `__acad_*` 填充符占位；学园城（校长室）建好后把占位换真 id、
  //   删掉 sealed，这条线就活了。35 级可领、做到 50 级。
  {
    id: "acad",
    name: "玛拉利亚 · 学园的委托",
    desc: "校长室递来的第一张单子：先把学园缺的补上，再跟着老师出门走一趟。",
    unlock: null,
    minLevel: 35,
    stages: [
      {
        id: "acad-1",
        title: "书库缺的那味草",
        hint: "草药房的老师说，学园后山的那种青苔快用完了。先攒二十份回来。",
        need: cond({ type: "gather", material: "herb1" }, 20, "青苔"),
        reward: { gold: 150, credits: 10, label: "150 金币 · 10 学分" },
      },
      {
        id: "acad-2",
        title: "把后山清一清",
        hint: "后山那片林子里最近不太平。打退十五只，学生才敢去上课。",
        // ⚠️ 填充符：等学园周边采集点设计好，把 __acad_spot_1 换成真实的点 id。
        need: cond({ type: "kill", spot: "acadcourt" }, 15, "附近森林的野兽"),
        reward: { gold: 200, credits: 15, label: "200 金币 · 15 学分" },
      },
      {
        id: "acad-3",
        title: "地下书库的清点",
        hint: "禁书区在地底下，得有人下去走一趟、把里面的东西清干净。",
        // ⚠️ 填充符：等副本做好，把 __acad_dungeon_1 换成真实的点 id。
        need: cond({ type: "clearSpots", spots: ["acadstone"] }, 1, "旧石回廊"),
        reward: { gold: 260, credits: 20, recipes: ["gear_acad_flask"], label: "260 金币 · 20 学分 · 学园魔导烧瓶图纸" },
      },
      {
        id: "acad-4",
        title: "五张单子",
        hint: "校长说，光会读书不行。先去把柜台上挂着的委托做满五张。",
        need: cond({ type: "commissions" }, 5, "累计委托"),
        reward: { gold: 320, credits: 30, label: "320 金币 · 30 学分" },
      },
      {
        id: "acad-5",
        title: "门口的石像",
        hint: "学园大门那两尊石像，夜里会动。老师说那是试炼，不是闹鬼。",
        // ⚠️ 填充符：等头目设计好，把 __acad_boss_1 换成真实的点 id。
        need: cond({ type: "boss", spot: "acadmanalialake" }, 1, "马纳利亚湖的星陨君王"),
        reward: {
          gold: 420,
          credits: 50,
          recipes: ["gear_acad_prism", "gear_sky_burner"],
          label: "420 金币 · 50 学分 · 星辉棱镜 / 云焰喷灯图纸",
        },
      },
    ],
  },
];

const CHAIN_BY_ID = new Map(QUEST_CHAINS.map((c) => [c.id, c]));


export const chainById = (id) => CHAIN_BY_ID.get(String(id || "")) || null;
export const chainIds = () => QUEST_CHAINS.map((c) => c.id);
export const stageOf = (chain, stageId) =>
  chain ? chain.stages.find((s) => s.id === stageId) || null : null;

// 一条链的「当前阶段序号」：已交完的条数（0 = 还没开始，等于下一个该交第 0 阶段）。
export function stageIndexDone(progress) {
  const done = Array.isArray(progress?.done) ? progress.done : [];
  return done.length;
}

// 存档里这条链现存的进度骨架（不存在就返回一个空壳，不写回）。
export const blankProgress = () => ({ accepted: false, done: [] });

// 这条链能不能接？返回 { ok, why }
export function canAccept(chain, quests, w) {
  if (!chain) return { ok: false, why: "没有这条任务链" };
  // 用户 m05506：封存线（四叶草 / 魔女）先不开口，等玛拉利亚地图。
  if (chain.sealed) return { ok: false, why: chain.sealed };
  // 2026-12-03 用户 m06122 第 3 条：玛拉利亚这条要 35 级才能领。等级取战斗等级。
  const minLevel = Number(chain.minLevel) || 0;
  if (minLevel > 0) {
    const lv = Number(w?.levels?.battle?.level || 0);
    if (lv < minLevel) return { ok: false, why: `战斗等级到 Lv.${minLevel} 才能接（现在 Lv.${lv}）` };
  }
  // 2026-12-26：有的线要人到过某座城才开（四叶草线：先到玛拉利亚学园城、在校长室接）。
  if (chain.needCity) {
    const visited = !!(w?.visitedCities || {})[chain.needCity];
    if (!visited) {
      const office = OFFICE_BY_CITY[chain.needCity];
      const cn = office ? office.cityName : chain.needCity;
      const room = office ? `（${office.officeName}）` : "";
      return { ok: false, why: `先到${cn}才接得到这条线${room}` };
    }
  }
  const u = chain.unlock;
  if (!u) return { ok: true, why: "" };
  const up = quests?.[u.chain];
  const done = Array.isArray(up?.done) ? up.done : [];
  if (!done.includes(u.stage)) {
    const upChain = chainById(u.chain);
    const upStage = stageOf(upChain, u.stage);
    return {
      ok: false,
      why: `要先交完「${upChain?.name || u.chain}」的「${upStage?.title || u.stage}」`,
    };
  }
  return { ok: true, why: "" };
}
// 2026-12-28：办公室线的两处落点：学园城的校长办公室（四叶草 / 学园线）与云港的空港船坞（云海造船）。
// 两处各管各的接取面板（principalChains / shipyardChains），公会那边都不重复摆。
const OFFICE_BY_CITY = {
  manaliaacad: { cityName: "玛拉利亚学园城", officeName: "校长办公室" },
  skyport: { cityName: "卡拉米尔云港", officeName: "空港船坞" },
};
/** 这条线是不是「校长室线」（只能在学园城的校长办公室接/交）。 */
export const isPrincipalChain = (chain) => !!chain && (chain.id === "clover" || chain.id === "acad" || chain.needCity === "manaliaacad");
/** 这条线是不是「船坞线」（只能在云港的空港船坞接/交）。 */
export const isShipyardChain = (chain) => !!chain && (chain.id === "airship" || chain.needCity === "skyport");
/** 校长室线的接取/交付额外要求：人就在学园城（在校长办公室逛过一次会 noteHere，这里只认据点城）。 */
export function atPrincipalOffice(w, chain) {
  if (isShipyardChain(chain)) {
    if ((w?.base || "salin") !== "skyport")
      return { ok: false, why: "这条线要人在卡拉米尔云港、到空港船坞才办得了" };
    return { ok: true, why: "" };
  }
  if (!isPrincipalChain(chain)) return { ok: true, why: "" };
  if ((w?.base || "salin") !== "manaliaacad")
    return { ok: false, why: "这条线要人在玛拉利亚学园城、到校长办公室才办得了" };
  // 学园线是校长室递来的委托，跟四叶草线一样在校长办公室接与交。
  return { ok: true, why: "" };
}

// 从一堆成品里挑出「这一阶段要交的那几件」，返回 { ok, picked, why }
// 前置条件：不穿在身上、不摆在货架上（摆在架上是待售，交掉会让玩家吃哑巴亏）。
export function pickForStage(stage, goods, wornUids = new Set()) {
  const spec = stage.need;
  // 计数型里程碑（终身制成总账）不消耗成品，详细提交留给旧的可交物任务。
  if (!stageNeed(stage)) return { ok: false, picked: [], why: "这一阶段按制成记录结算，不消耗成品" };
  const pool = (goods || []).filter(
    (g) => spec.test(g) && !wornUids.has(g.uid) && g.price == null,
  );
  if (!spec.distinct) {
    if (pool.length < spec.count) {
      return { ok: false, picked: [], why: `还差 ${spec.count - pool.length} 件` };
    }
    // 同一种东西挑分数最低的那几件交（把好东西留给玩家自己用）。
    const sorted = [...pool].sort((a, b) => (a.score || 0) - (b.score || 0));
    return { ok: true, picked: sorted.slice(0, spec.count), why: "" };
  }
  // 要求各不一样：按 recipeId 去重，每种只取分数最低的一件。
  const byRecipe = new Map();
  for (const g of pool) {
    const cur = byRecipe.get(g.recipeId);
    if (!cur || (g.score || 0) < (cur.score || 0)) byRecipe.set(g.recipeId, g);
  }
  const picked = [...byRecipe.values()]
    .sort((a, b) => (a.score || 0) - (b.score || 0))
    .slice(0, spec.count);
  if (picked.length < spec.count) {
    return {
      ok: false,
      picked,
      why: `要 ${spec.count} 种不一样的，现在只有 ${picked.length} 种`,
    };
  }
  return { ok: true, picked, why: "" };
}
