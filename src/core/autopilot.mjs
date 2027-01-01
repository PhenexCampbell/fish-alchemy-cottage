// 她不在家的时候什么都不会发生，所以「回家炼金 → 交委托 → 卖存货」这一环
// 必须由她自己走完，否则播报里永远等不到「炼了一锅」和「交到柜台」。
// 这里只做决策（返回一条待执行的命令），真正执行还是走 store.transact，
// 这样事件、播报、存档全和手动操作完全一致。
import { MATERIALS, recipe, lootTableOf, recipeComponents, SCROLL_INK, mainTagSlot, recipeTier } from "./alchemy.mjs";
import { MENU, dailySupply } from "./catalog.mjs";
import { commissionList, noSellReason, shop, stall, questPanel } from "./workshop.mjs";
import { claimCheck, taskById, taskPanel, hereNow } from "./tasks.mjs";
import { SEEDS } from "./garden.mjs";
import { PLACES } from "./places.mjs";
import { ensureLevels, tierOfLevel } from "./levels.mjs";
import { CITY } from "./city.mjs";
import { regionPlace, isLiveSpot } from "./region.mjs";

const MAT = new Map(MATERIALS.map((m) => [m[0], m]));
const tagsOf = (id) => MAT.get(id)?.[4] || [];
// workshop 里的 ensure() 没导出，这里自己兜一层：只读地拿到储物箱数据。
const bagOf = (w) => w.workshop || {};

// 哪个地点能采到「这个标签/这个 id」的素材？返回最好去的那一个。
// 判据：loot 表里直接含该 id，或含带该标签的素材；同类里优先路近的。
function placeFor(want, w) {
  let best = null;
  const lv = ensureLevels(w);
  const myTier = Math.max(tierOfLevel(lv.alchemy.level), tierOfLevel(lv.battle.level));
  const base = (w && w.base) || CITY.id;
  for (const p of PLACES) {
    // 2026-12-09（用户 m110459「已经删除的采集点没删干净」）：
    // 已经从区域底图上删掉的点别再来当推荐位 —— 她走到那儿核心会拒，看着像「不肯出门」。
    if (!isLiveSpot(p.id)) continue;
    if (p.nightOk && !isNight(w)) continue; // 夜市现在去不了
    // 区域准入（用户 m05495 拍板 9C）+ 据点（用户 m03131）：去不了的别推荐，
    // 否则她会被 depart() 一路拒到底、看着像"不肯出门"。
    if ((p.tier || 1) > myTier + 1) continue;
    const home = regionPlace(p.id)?.city || null;
    if (home && home !== base) continue;
    const hit = lootTableOf(p).some(([id]) => {
      if (id === want) return true;
      return tagsOf(id).includes(want);
    });
    if (!hit) continue;
    const cost = (p.min || 0) + (p.max || 0);
    if (!best || cost < best.cost) best = { place: p, cost };
  }
  return best?.place || null;
}

const isNight = (w) => {
  // 存档里没有「现在几点」，只能看最后一次结算的时间；这里交给调用方传 now 更准。
  // 为了简单，nightOk 地点一律当作「只在夜里」处理，白天不走。
  const h = new Date(Date.now() + 28800000).getUTCHours();
  return h >= 19 && h < 23;
};

// ── 这一带采不到时，能不能在城里买到？────────────────────────────────
// 2026-11-19（用户 m03628 截图里鱼鱼的实际困境）：她在苔石镇，委托要营养膏，
// 缺「谷」；苔石镇这一带的 7 个点没有一个出谷（谷只在萨林/月镜/翠谷/赤崖/巨木
// 那几个城的地里），而 planHomeWork 里 `placeFor` 又只会找**当前据点这一带**的点
// ⇒ 返回 null ⇒ 整条流程静默空转，玩家看到的就是「她明明在家却什么也不做」。
//
// 出路有两条，按代价从低到高：
//   ① 城里就有卖的（小卖部 / 集市每天会摆，实测 60 天里 mosstone 出过 8 次谷）
//   ② 换据点（太重，不该由 autopilot 自己决定搬家的城）
// 所以这里先查货单；查到就买，查不到才继续往后走（不硬塞搬家）。
const GOODS_BAG = (w) => w.workshop || {};
function buyableFor(want, w, now) {
  const s = GOODS_BAG(w);
  if (!s.materials) return null;
  const priceOK = (gold, it) => gold >= (it.price || 0);
  const hits = [];
  const scan = (list) =>
    list.forEach((it) => {
      const id = it.materialId;
      if (!id) return;
      const tags = tagsOf(id);
      if (id !== want && !tags.includes(want)) return;
      hits.push(it);
    });
  try {
    scan(shop(w, now));
  } catch {}
  try {
    scan(stall(w, now));
  } catch {}
  const gold = Number(s.gold) || 0;
  const afford = hits.filter((it) => priceOK(gold, it) && !it.bought);
  if (!afford.length) return null;
  return [...afford].sort((a, b) => (a.price || 0) - (b.price || 0))[0];
}

// ── 手上有没有能把它种出来的种子？──────────────────────────────────
// 后花园能种出来的标签（实测 SEEDS 的作物标签）：草/果/甜/谷/花/菌/水/药/光/星。
// 「奶」「酸」种不出来 —— 这两种只能靠买、靠采、靠事件。
// 苔石镇缺谷时，她柜子里常年躺着一包麦穗种子（`seed_grain`），
// 而 planHomeWork 原来只会在世界地图上找采集点、找不到就放弃，
// 于是那颗种子永远躺在柜子里没被用过。
function plantableFor(want, w) {
  const seeds = (w.garden && w.garden.seeds) || {};
  const plots = (w.garden && w.garden.plots) || [];
  if (!plots.some((p) => !p)) return null; // 地全种满了，种不下
  for (const [seedId, label, crop] of SEEDS) {
    if (!(seeds[seedId] > 0)) continue;
    const tags = tagsOf(crop);
    if (crop !== want && !tags.includes(want)) continue;
    return { seedId, label, crop };
  }
  return null;
}

// ── 主食：`depart()` 里 `place.min >= 45` 的远路必须带一份 `gain===30` 的饭。
// 冰箱常年只有汤和饮料，于是每次远行都被拒，看起来像「她只爱吃家门口」。
// 这里让 autopilot 主动补一份，而且只补今天菜单上真有的那道。
const isMain = (row) => row?.[2] === 30;
const hasMainDish = (w) =>
  MENU.some((row) => isMain(row) && (w.stock?.[row[0]] || 0) > 0);
function mainDishToday(now) {
  const sup = dailySupply(now);
  const hit = MENU.filter(isMain).find(([id]) => sup.food.includes(id));
  return hit ? hit[0] : null;
}

// 逐槽位挑料：每个槽都要凑够 need 个，同一种素材不会被两个槽重复占。
// 优先用数量多的（先把囤货消化掉），再优先阶级低的（好料留着做更贵的东西）。
function pickFor(s, slots, recipeId = "") {
  // 2026-12-28：二阶以上配方的主料槽（mainTagSlot）至少要有一件够阶的料，不然会被
  // pickTierProblem 拒掉「材料阶不够」。先给主料槽留一个够阶的位置，其余照旧按
  // 「数量多、阶级低」挑 —— 别为了凑阶把好料全扔进去，够一件就行。
  const main = recipeId ? mainTagSlot(recipeId) : null;
  const needTier = recipeId ? recipeTier(recipeId) : 1;
  const pool = Object.entries(s.materials)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => ({ id, n, tier: MAT.get(id)?.[2] ?? 1 }))
    .sort((a, b) => b.n - a.n || a.tier - b.tier);
  const used = new Map();
  const picked = [];
  for (const [want, need] of slots) {
    let got = 0;
    // 主料槽且二阶以上：先挑一件够阶的（从低阶够阶的里挑，省着用好料）
    if (main && want === main.want && needTier > 1) {
      const hi = pool
        .filter((m) => m.tier >= needTier && (m.id === want || tagsOf(m.id).includes(want)))
        .sort((a, b) => a.tier - b.tier || b.n - a.n)[0];
      if (!hi || hi.n - (used.get(hi.id) || 0) <= 0) return null; // 没有够阶的料：这单做不了
      used.set(hi.id, (used.get(hi.id) || 0) + 1);
      picked.push(hi.id);
      got = 1;
    }
    for (const m of pool) {
      if (got >= need) break;
      const already = used.get(m.id) || 0;
      if (m.n - already <= 0) continue;
      const hit = m.id === want || tagsOf(m.id).includes(want);
      if (!hit) continue;
      if (main && want === main.want && needTier > 1 && m.tier >= needTier && got === 0) continue; // 上面已经处理
      used.set(m.id, already + 1);
      picked.push(m.id);
      got++;
    }
    if (got < need) return null; // 这个槽凑不齐，这条配方就做不了
  }
  return picked;
}

// 返回一条要执行的命令，或者 null 表示无事可做。
// 优先级：先把委托要的东西做出来 → 交掉能交的 → 多余的卖掉换钱。
export function planHomeWork(w, now) {
  const s = bagOf(w);
  if (!s.materials || !s.goods) return null;
  if (w.travel.current) return null; // 还在路上
  if (w.energy != null && Number(w.energy) < 20) return null; // 太累了先歇着

  // ⓪-a 低心情先休息恢复，避免后续任何动作在低心情下空转（与 work 心情门槛一致）。
  if ((w.mood?.value ?? 60) < 20) {
    return { type: "activity", args: { name: "rest" } };
  }

  // ⓪ 冰箱里没有主食了：先补一份。跳过这条的话，凡是单程 ≥45 分钟的远路
  //    都会被核心以「走这么远得给她带份饭」拒掉，远行概率永远上不去
  //    （2026-11-09 实测：冰箱只剩汤和饮料，模型连续 4 次选对岸小岛全被拒）。
  //    放在最前面，因为补饭是「一次做好、后面都能用」，不该排在采料之后。
  if (!hasMainDish(w)) {
    const item = mainDishToday(now);
    if (item) {
      return {
        type: "restock",
        args: { item, menuDay: w.kitchen?.menuDay },
      };
    }
  }

  // ⓪ 精力太低就喝瓶药（用户 m14499 第 4 条 A：药水能喝，不必只当商品）。
  // 放在最前：精力低什么都干不动，先把自己补起来才谈得上炼金/出门。
  if ((w.energy || 0) < 35) {
    const potion = s.goods.find((g) => {
      const r = recipe(g.recipeId);
      return r && r[2] === "potion" && (r[5]?.energy || 0) > 0;
    });
    if (potion) return { type: "drink_potion", args: { uid: potion.uid } };
  }

  const list = commissionList(w, now).filter((c) => !c.claimed);

  // ① 手上已经有货的委托：先递到柜台（交货最省事，也最先把钱拿到手）
  const ready = list.find((c) => c.have);
  if (ready)
    return { type: "claim_commission", args: { index: ready.index, id: ready.id } };

  // ② 还没做的委托：缺料就去采，有料就炼一锅
  for (const c of list) {
    if (c.have) continue;
    if (!s.known.includes(c.recipeId)) continue;
    const r = recipe(c.recipeId);
    if (!r) continue;
    // 2026-11-24：部件（part_*）与锭自带「共享部件槽」，光凑齐 slots 是炼不出来的 ——
    // 得按 uid 从储物箱里点要投哪几件成品。委托池里确实会抽到 part_*（实测 40 天
    // 八城共 59 次），以前这里会给出「料齐了」的命令、然后被 craft() 以
    // 「请选择对应的成品部件」拒掉，于是她卡在同一个委托上反复空转。
    // 凑不出部件就直接跳过这单，别让它把整轮决策卡死。
    const needs = [...recipeComponents(c.recipeId)];
    // 2026-12-28：需要炼金墨水的卷轴，墨水和 part_* 一样是「成品部件」，不凑出来 core
    // 会直接拒「请选择对应的成品部件（炼金墨水）」—— 所以也在这里凑，凑不出就跳过这单。
    const inkId = SCROLL_INK[c.recipeId];
    if (inkId) needs.push({ recipeId: inkId, count: 1, role: "ink" });
    let componentUids = [];
    if (needs.length) {
      const wornSet = new Set(Object.values(s.equipment || {}).filter(Boolean));
      const usedUid = new Set();
      for (const slot of needs) {
        const want = slot.count || 1;
        const pool = s.goods
          .filter((g) => {
            if (usedUid.has(g.uid)) return false;
            if (g.price != null) return false;
            if (wornSet.has(g.uid)) return false;
            const ge = recipe(g.recipeId)?.[5] || {};
            return slot.recipeId ? g.recipeId === slot.recipeId : slot.color ? !!ge.color : false;
          })
          .slice(0, want);
        if (pool.length < want) { componentUids = null; break; }
        for (const g of pool) { usedUid.add(g.uid); componentUids.push(g.uid); }
      }
      if (!componentUids) continue;
    }
    const picked = pickFor(s, r[3] || [], c.recipeId);
    if (picked)
      return {
        type: "alchemy_brew",
        args: { recipeId: c.recipeId, picked, count: 1, ...(componentUids.length ? { componentUids } : {}) },
      };
    // 料不够 —— 别干等着，去能采到缺失那种料的地方。
    // （不加这条会卡死：采集卷轴要「谷」，箱子里一直没有谷，
    //   于是既炼不出也交不了，整条流程停在那儿。）
    for (const [want] of r[3] || []) {
      // 这个槽已经有料了就不管它，只找真缺的那个
      const need = (r[3] || []).filter(([w2]) => w2 === want);
      let have = 0;
      for (const [id, n] of Object.entries(s.materials))
        if (id === want || tagsOf(id).includes(want)) have += n;
      if (have >= need.reduce((a, [, k]) => a + k, 0)) continue;
      const dest = placeFor(want, w);
      if (!dest) {
        // 这一带压根没有出这个标签的点（苔石镇没有谷就是这种）。
        // 出路按成本从低到高：① 城里有卖的先买（当天就能用）
        //                    ② 手上有能种出它的种子就种（几小时，但不用挪窝）
        //                    ③ 都没有就跳过，别硬塞搬家
        const buy = buyableFor(want, w, now);
        if (buy) {
          return {
            type: buy.id.startsWith("stall:") ? "stall_buy" : "buy_item",
            args: { itemId: buy.id },
          };
        }
        const plant = plantableFor(want, w);
        if (plant) {
          return { type: "garden_plant", args: { seedId: plant.seedId } };
        }
        continue; // 也没得卖、也没种子：只能等商店刷新/事件
      }
      return {
        type: "gather_go",
        args: {
          destination: dest.id,
          reason: `委托要「${r[1]}」，缺${want}，去${dest.label}弄一点`,
          wish: `${dest.actionLabel || "采集"}，找${want}`,
        },
      };
    }
  }

  // ②-b 推进已接的任务（taskPanel current 里 ready 的）与具名任务链（2027-01-01 sim-life 修复：
  // 原 autopilot 完全不管 tasks/questLines，导致 30 天只交 0~2 个任务）。
  try {
    const tp = taskPanel(w, w.base || "salin");
    for (const t of tp.current) {
      if (t.status !== "ready") continue;
      const full = taskById(t.id);
      if (!full) continue;
      const here = hereNow(w, now);
      const chk = claimCheck(w, full, here);
      if (chk.ok) return { type: "task_claim", args: { id: t.id } };
      if (t.turnIn?.kind === "place" && t.turnIn.city === (w.base || "salin") && t.turnIn.place && here?.place !== t.turnIn.place) {
        return { type: "city_visit", args: { place: t.turnIn.place } };
      }
    }
    for (const q of questPanel(w)) {
      if (!q.accepted || q.sealed) continue;
      const cur = (q.stages || []).find((st) => st.current);
      if (!cur || !cur.ready) continue;
      if (q.principal && w.base !== "manaliaacad") continue;
      if (q.shipyard && w.base !== "skyport") continue;
      return { type: "quest_turnin", args: { chainId: q.id } };
    }
  } catch {}

  // ③ 存货太多了：卖一两件换钱（装备中的、已上架的不动）
  const equipped = new Set(Object.values(s.equipment).filter(Boolean));
  // 2026-12-24 鱼鱼反馈 fb:my0vudk9：工具栏里装着的采集工具被这一条当「存货」卖掉了，
  // 卖完 w.backpack 里那条 uid 失效、settle 一过滤就「凭空消失」。
  // 所以工具栏里的成品一律不算存货；采集工具（slot=tool）也不自动卖。
  const inBar = new Set(Array.isArray(w.backpack) ? w.backpack : []);
  const isToolGood = (g) => recipe(g.recipeId)?.[5]?.slot === "tool";
  // 2026-12-27 用户拍板：中间产物（金属锭 / 共享部件 / 飞艇件）和任务限定件都不能卖，
  // 自动卖存货时也要跳过 —— 不能把它们当普通存货卖出去。
  const noSell = (g) => !!noSellReason(g.recipeId);
  const spare = s.goods.filter(
    (g) =>
      !equipped.has(g.uid) &&
      g.price == null &&
      !inBar.has(g.uid) &&
      !isToolGood(g) &&
      !String(g.uid || "").startsWith("test-") &&
      !noSell(g),
  );
  if (spare.length > 3) {
    // 先卖最不值钱的，把好货留着
    const worst = [...spare].sort((a, b) => (a.value || 0) - (b.value || 0))[0];
    return { type: "sell_direct", args: { uid: worst.uid } };
  }

  // ④ 没钱了去打工（用户 m14499 第 2 条 A「没钱鱼鱼就要去工作」）。
  // 放在最后：先把手上的活干完、货卖掉，真没钱了才出去站 2 小时。
  // 门槛 80 金币：够买一包素材/一两种种子，说明还没到要打工的地步。
  const gold = Number(s.gold) || 0;
  const hasOrder = list.length > 0;
  const moodVal = w.mood?.value ?? 60;
  // 2027-01-01 sim-life 修复：低心情（<25）去打工必被「提不起劲」拒绝（仿真 30 天撞了 405 次），
  // 心情低时改去休息/睡觉回血回心情，不要反复空转 work。
  if (moodVal < 25) {
    return { type: "activity", args: { name: (w.energy || 0) < 60 ? "sleep" : "rest" } };
  }
  if (gold < 80 && !hasOrder && (w.energy || 0) >= 30) {
    return { type: "work", args: {} };
  }

  return null;
}
