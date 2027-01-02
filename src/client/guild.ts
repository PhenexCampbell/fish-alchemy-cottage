// 冒险者工会的面板层。房间切换和热区绑定在 main.ts，这里只负责"点开之后看到什么"。
// 三块：委托板（每日 + 每周）、前台（交委托）、小卖部（买）+ 卖东西。
// 数据全部来自 world.workshop（服务端 publicWorkshop 的快照），前端不自己算数值。
import { splitPanelScroll } from "./panel-layout";
// 用户 m01163：卡片按阶位 C/B/A/M/S/EX 描边（绿/蓝/紫/金/橙/红）。
import { paintTier } from "./tier-paint";
import { mountNpcStrip } from "./npc-cards";

type Deps = {
  open: (title: string) => number;
  body: HTMLElement;
  command: (
    type: string,
    args: any,
    button?: HTMLButtonElement,
  ) => Promise<boolean>;
  notice: (text: string) => void;
  world: () => any;
};

const KIND_LABEL: Record<string, string> = {
  skill: "技能书",
  recipe: "配方",
  material: "素材",
  gear: "成品",
  seed: "种子",
  fry: "鱼苗",
};

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = "",
  cls = "",
) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

function image(src: string, alt = "") {
  const img = el("img");
  img.src = src;
  img.alt = alt;
  img.loading = "lazy";
  img.draggable = false;
  return img;
}

// 金币行放在模块级，公会和集市（用户 m20910「复用工会界面」）共用一份。
function goldLine(w: any) {
  const line = el("div", "", "gold-line");
  line.append(el("span", "金币"), el("strong", String(w.workshop.gold)));
  return line;
}

// 用户 m03217：「商店可以随机打折这样更有意思」。
// 打折那件货服务端已经盖好 origPrice / discount，前端只要把钱写得让人看得出省了多少：
//   「配方 · ¥̶2̶0̶0̶ ¥140 -30%」
// 没打折的照旧一行「技能书 · ¥300」，不要为了统一给每件都加破折号。
function priceTag(it: any, kindLabel: string) {
  const box = el("small", "", "price-line");
  if (!it?.discount || !it?.origPrice || it.origPrice <= it.price) {
    box.textContent = `${kindLabel} · ¥${it?.price ?? 0}`;
    return box;
  }
  box.append(el("span", kindLabel + " · ", ""));
  box.append(el("s", "¥" + it.origPrice, "price-was"));
  box.append(el("em", "¥" + it.price, "price-now"));
  box.append(el("em", "-" + it.discount + "%", "price-off"));
  return box;
}

// 用户 m03217 的同一句：「商店可以随机打折」⇒ 结算那一行也要把钱说清楚。
// 打折时写「原价 X，现在 Y，省了 Z 枚」；没打折就还是原来那句。
// 三个入口（小卖部 / 配方铺 / 集市）共用，免得各写一份又跑偏。
function buySummary(it: any) {
  const label = it?.label ?? "";
  const price = it?.price ?? 0;
  if (!it?.discount || !it?.origPrice || it.origPrice <= price) {
    return `要买的是「${label}」，${price} 枚金币。`;
  }
  return `要买的是「${label}」，原价 ${it.origPrice} 枚，打折后 ${price} 枚，省了 ${it.origPrice - price} 枚。`;
}

export function createGuildUI(deps: Deps) {
  const { open, body, command, notice, world } = deps;
  let spot = "quest";
  // 小卖部点了某件之后先挂在这儿，等「确认买下」才真的扣钱。
  let pendingBuy: string | null = null;
  // 买完的提示要画在面板里 —— 全局 #notice 在弹窗背后，被遮罩挡住看不见。
  let lastBought: string | null = null;
  // 已完成任务默认只铺最近 12 条，这个按钮展开全部。
  let taskFinishedAll = false;

  // 2026-11-20 用户 m09296「点击查看详情现在有bug，点之后会滚动条跳到最上头」
  // + m09347「不只技能其他页面都一样」：refresh() 每次都走 open() → replaceChildren()，
  // 整块重建后滚动位置自然回到 0 —— 商店第 8 件买完就跳回第一条，跟刷新了一次一样。
  // 这里在重建前后各存/取一次滚位；真正滚的可能是 .stick-scroll（金币行钉住那套），
  // 也可能是 #panelBody 本身（委托这种没拆两段的页），两个都试。
  function scrollTopOf(): number {
    const host = body.closest("dialog")?.querySelector("#panelBody") as HTMLElement | null;
    if (!host) return 0;
    const inner = host.querySelector(".stick-scroll") as HTMLElement | null;
    return (inner || host).scrollTop;
  }
  function restoreScrollTop(top: number) {
    if (!top) return;
    const host = body.closest("dialog")?.querySelector("#panelBody") as HTMLElement | null;
    if (!host) return;
    const inner = host.querySelector(".stick-scroll") as HTMLElement | null;
    (inner || host).scrollTop = top;
  }

  const section = (text: string) => el("h3", text, "panel-section");

  // 打工（用户 m14499 第 2 条 A「没钱鱼鱼就要去工作」+「额外加一张打工立绘」）。
  // 她靠 autopilot 自己判断要不要去；这里给人一个手动点的地方，
  // 顺便把「今天轮到哪份活、给多少钱」摆出来。
  function workRow(w: any) {
    const job = w.workshop.jobToday;
    const away = w.travel?.phase === "away";
    const box = el("div", "", "work-row");
    const l = el("div", "", "work-text");
    l.append(
      el("strong", job ? job.label : "今天没什么零活"),
      el(
        "small",
        job
          ? `${job.wish} · 两个钟头，大概 ${job.pay} 金币`
          : "等明天再来看看",
        "subtle",
      ),
    );
    box.append(l);
    if (away) {
      box.append(el("span", `她还在${w.travel?.destination || "外面"}`, "subtle"));
    } else {
      const b = el("button", "", "primary") as HTMLButtonElement;
      b.type = "button";
      b.textContent = job ? "去打工" : "没活";
      b.disabled = !job;
      b.onclick = async () => {
        b.disabled = true;
        if (await command("work", {}, b)) {
          notice(`她去${job?.label || "城里"}干活了，两个钟头后回来。`);
          refresh();
        } else b.disabled = false;
      };
      box.append(b);
    }
    return box;
  }

  function refresh() {
    const w = world();
    if (!w?.workshop) {
      notice("工会还在开门，稍等一会儿。");
      return;
    }
    // 买完一件、点个页签都走这里，重建整块面板 —— 滚位得自己搬过去，
    // 否则货架一多，买第 8 件就跳回第一条（用户 m09296 / m09347）。
    const keepTop = scrollTopOf();
    const headings: Record<string, string> = {
      quest: "委托",
      shop: "小卖部",
      sell: "柜台 · 卖东西",
      // 集市（用户 m20910）：和公会一样的界面，只是只留买卖。
      market: "集市",
      market_sell: "集市 · 卖东西",
      // 配方小铺（用户 m12773）：「湖畔工坊不是炼金工房，你就当成一个小店，
      // 有炼金配方可以买」。只卖配方，不卖技能书/素材/成品。
      recipeshop: "配方小铺",
      // 铁匠铺（用户 m05892）：熔炉工房那类「借别人炉子」的地方，
      // 卖金属料 / 金属配方 / 铁质工具 / 非魔法金属武器。
      smith: "铁匠铺",
      // 用户 m05554「在这边加一个任务还有成就的入口」：
      // 常驻菜单新加的两颗（任务 / 成就）从工会面板开，但只显示自己那段，
      // 不再把整页委托+成就+成品+历史一起倒出来。
      task: "任务",
      ach: "成就",
    };
    // 用户 m15041「每个城市的公会你都没做功能」：三块内容本来就是按据点城算的
    // （服务端 commissionKey 用 w.base），但标题从来不写在哪座城，看起来像五城共用。
    // 把城名带上，玩家一眼能确认「换城真的换了一批单子」。
    const city = w?.city?.name || w?.region?.base || w?.region?.current || "";
    const base = headings[spot] || "冒险者工会";
    // 用户 m00186「另外顶上的标题错了」：成就页是全局的（采集/炼金/战斗/旅行/南方海角
    // 全在一个面板里），跟据点城无关，挂城名会让人以为「成就是月镜镇专属的」。
    // 委托 / 小卖部 / 集市这些确实是按据点城换货的，城名照留。
    open(spot === "ach" ? base : city ? `${base} · ${city}` : base);
    // 2027-01-02 用户 m02180：街坊放进对应设施内部并带立绘。公会接待员/集市摊主/铁匠在各自室内面板顶部也能直接聊。
    if (spot === "quest" || spot === "shop") {
      mountNpcStrip(body, { npcIds: spot === "quest" ? ["npc_guild_clerk"] : ["npc_fruit_peddler", "npc_cloth_aunt", "npc_baker_boy"], title: spot === "quest" ? "柜台旁的居民" : "集市里的居民" }, { open, body, command, notice, world });
    } else if (spot === "market") {
      mountNpcStrip(body, { npcIds: ["npc_fruit_peddler", "npc_cloth_aunt"], title: "集市里的居民" }, { open, body, command, notice, world });
    } else if (spot === "smith") {
      mountNpcStrip(body, { npcIds: ["npc_smith", "npc_potter"], title: "铺子里的手艺人" }, { open, body, command, notice, world });
    }
    if (spot === "quest") quest(w);
    // 用户 m05554：常驻菜单的「任务」「成就」两颗各开一段。
    else if (spot === "task") taskPage(w);
    else if (spot === "ach") achievementPage(w);
    else if (spot === "shop") shop(w);
    else if (spot === "market") stall(w);
    else if (spot === "recipeshop") recipeShop(w);
    else if (spot === "smith") smithShop(w);
    else if (spot === "market_sell") sell(w);
    else sell(w);
    // 画完再搬回去。放在最后，因为 splitPanelScroll 是各页收尾时调用的，
    // 滚位要等 .stick-scroll 真的存在了才设得进去。
    restoreScrollTop(keepTop);
  }

  // 一件委托：做出来没有、交没交过，都写在按钮上。
  function commissionRow(
    w: any,
    data: any,
    kindLabel: string,
    claimType: string,
    args: any = {},
  ) {
    const row = el("div", "", "slot-row");
    const info = el("div", "", "slot-body");
    info.append(el("div", `${kindLabel} · ${data.label}`));
    const bits = [`报酬 ${data.reward}`];
  // 2026-12-26：玛拉利亚一带的委托多给学分（学校委托），在报酬后面写出来。
  if (data.credits) bits.push(`+${data.credits} 学分`);
  // 2026-12-28：浮空群岛各城的委托多给船坞工票，同样在报酬后面写出来。
  if (data.dockTickets) bits.push(`+${data.dockTickets} 船坞工票`);
    // 用户 m02685：委托不许超过当前等级 —— 阶位直接写在单子上，别让人猜。
    if (data.tierLabel) bits.push(data.tierLabel);
    // 2026-11-09 m12050：每单还额外送一份采集地拿不到的素材
    if (data.bonusLabel) bits.push(`附 ${data.bonusLabel}`);
    // 用户 m04863：搭赠从「图纸」改成「成品」（优良品质，直接进库房）
    if (data.bonusGoodLabel) bits.push(`附成品「${data.bonusGoodLabel}」`);
    // 2026-12-02 鱼鱼 fb:mwsyoyg9：周委托不再附技能（claimWeekly 有硬闸不发了），
    // 面板也就不能再写「附技能」—— 写了就是空头承诺。
    if (typeof data.have === "number") {
      // 周委托：要几件够格的
      bits.push(`够格的 ${data.have}/${data.need}`);
      if (data.minScore) bits.push(`品质优良以上`);
      // 穿着的不算能交，但得说出来，否则玩家会以为「明明有 3 件」。
      if (data.haveEquipped) bits.push(`另有 ${data.haveEquipped} 件穿着`);
    } else if (data.have) bits.push("库里有货");
    if (data.claimed) bits.push("已交过");
    info.append(el("small", bits.join(" · "), "subtle"));
    row.append(info);
    const btn = el("button", "", "") as HTMLButtonElement;
    btn.type = "button";
    const enough =
      typeof data.have === "number" ? data.have >= (data.need || 1) : !!data.have;
    if (data.claimed) {
      btn.textContent = "已交";
      btn.disabled = true;
    } else if (!enough) {
      btn.textContent = "还没做";
      btn.disabled = true;
    } else {
      btn.textContent = "交货";
      btn.onclick = async () => {
        if (await command(claimType, args, btn)) {
          const extra = data.bonusLabel ? `，还搭了一份「${data.bonusLabel}」` : "";
          const bg = data.bonusGoodLabel ? `，另给了一件成品「${data.bonusGoodLabel}」（优良）` : "";
          const sk = data.skillLabel ? `，还学会了「${data.skillLabel}」` : "";
    const cr = data.credits ? `，另得 ${data.credits} 学分` : "";
    const dk = data.dockTickets ? `，另得 ${data.dockTickets} 张船坞工票` : "";
    notice(`交了${kindLabel}「${data.label}」，拿到 ${data.reward} 金币${extra}${bg}${sk}${cr}${dk}。`);
          refresh();
        }
      };
    }
    row.append(btn);
    return row;
  }

  // ── 任务页（2026-11-24 用户排队消息 #e0b58f88）─────────────────
  // 用户原话：「委托就是委托，不要把任务放进去……这边需要又当前任务，已完成任务」。
  // ⇒ 这一页只有「当前任务 / 已完成任务」两块，委托仍留在委托页，两边不混。
  // 数据全由服务端 tasks.mjs 的 taskPanel() 算好（进度、够不够交、在哪交都在里面），
  // 前端只负责摆，不自己数一遍 —— 否则又会出现「面板说能交、点下去说凑不齐」。
  const KIND_CLASS: Record<string, string> = { 主线: "main", 攻略: "guide", 随机: "random", 恶搞: "prank", 地方: "local" };

  function taskRow(w: any, task: any, finished = false) {
    const row = el("div", "", "quest-line task-row" + (finished ? " is-finished" : ""));
    const head = el("div", "", "quest-line-head");
    const tag = el("em", task.kindLabel, "task-kind task-kind-" + (KIND_CLASS[task.kindLabel] || "random"));
    head.append(tag, el("strong", task.title));
    if (task.cityLabel) head.append(el("span", task.cityLabel, "subtle"));
    // 进度用「3/19」的写法；攻略那种点很多的，正好一眼看出还剩几个点。
    if (!finished) head.append(el("em", `${task.progress}/${task.needMax}`, "quest-line-got"));
    else head.append(el("em", "已完成", "market-tag cold"));
    row.append(head);
    if (task.desc) row.append(el("p", task.desc, "subtle"));

    const bits: string[] = [];
    if (task.needText) bits.push(task.needText);
    if (task.rewardText) bits.push("奖励 " + task.rewardText);
    if (bits.length) row.append(el("small", bits.join(" · "), "subtle"));

    // 在哪触发、在哪交 —— 用户原话「任务不能直接点完成，需要去某个地点」，
    // 所以这两句必须显式写出来，不能让人自己猜。
    if (task.triggerText && task.status === "available") {
      row.append(el("small", `去${task.triggerText}那边转转，遇上了才算接下`, "subtle task-where"));
    }
    if (task.turnInText && task.status !== "available") {
      row.append(el("small", `办完拿到${task.turnInText}交`, "subtle task-where"));
    }

    // 攻略：把这一批要清的点列成小格，打过的打勾。
    if (task.spotItems?.length) {
      const grid = el("div", "", "task-spots");
      for (const sp of task.spotItems) {
        grid.append(el("span", (sp.done ? "✓ " : "") + sp.label, "task-spot" + (sp.done ? " is-done" : "")));
      }
      row.append(grid);
    }

    if (!finished && task.status === "ready") {
      // 2027-01-02 用户 m02790：交任务按钮变小（同「去打工」）并放到卡片右上角对齐
      const b = el("button", "交任务", "primary task-claim-btn") as HTMLButtonElement;
      b.type = "button";
      b.onclick = async () => {
        b.disabled = true;
        if (await command("task_claim", { id: task.id }, b)) {
          notice(`了结「${task.title}」，拿到 ${task.rewardText}。`);
          refresh();
        } else b.disabled = false;
      };
      row.append(b);
      row.classList.add("has-claim-btn");
    } else if (!finished && task.status === "active") {
      row.append(el("small", "还差一些，接着弄。", "subtle"));
    } else if (!finished && task.status === "available") {
      row.append(el("small", "还没遇上。", "subtle"));
    }
    return row;
  }

  function taskPage(w: any) {
    const head = el("div", "", "quest-head");
    head.append(goldLine(w));
    head.append(
      el("p", "这些是故事，不是委托。主线、攻略、街头巷尾的零碎事都在这里；委托另有一页。", "subtle"),
    );
    head.append(workRow(w));
    body.append(head);

    const panel: any = w.workshop.tasks || { current: [], finished: [], hiddenCount: 0 };
    const current: any[] = panel.current || [];
    const finished: any[] = panel.finished || [];

    // 三类分开摆，比一条长列表好扫 —— 用户要「当前任务」看得见现在该做什么。
    for (const kind of ["主线", "攻略", "地方", "随机", "恶搞"]) {
      const mine = current.filter((x: any) => x.kindLabel === kind);
      if (!mine.length) continue;
      body.append(section(`当前 · ${kind} · ${mine.length} 条`));
      for (const task of mine) body.append(taskRow(w, task));
    }
    if (!current.length) {
      body.append(section("当前任务"));
      body.append(el("p", "眼下没有缠着她的事。出去走走，或者在城里转转。", "subtle"));
    }

    body.append(section(`已完成 · ${finished.length} 条`));
    if (!finished.length) body.append(el("p", "还没有了结过一件。", "subtle"));
    else {
      // 完成的一多就长了，默认只铺最近 12 条，剩下的折起来。
      const shown = taskFinishedAll ? finished : finished.slice(-12).reverse();
      for (const task of shown) body.append(taskRow(w, task, true));
      if (finished.length > 12) {
        const more = el("button", taskFinishedAll ? "收起" : `展开其余 ${finished.length - 12} 条`, "ach-back") as HTMLButtonElement;
        more.type = "button";
        more.onclick = () => {
          taskFinishedAll = !taskFinishedAll;
          refresh();
        };
        body.append(more);
      }
    }
    if (panel.hiddenCount) {
      body.append(el("p", `另有 ${panel.hiddenCount} 条要先把前一批弄完才会露出来。`, "subtle"));
    }
    splitPanelScroll(body, ".quest-head");
  }

  // 系列任务一条线一整块：名字 + 说明 + 进度 + 当前阶段（能交就交）+ 后面几阶段的奖励预览。
  // 数据全由服务端 questPanel() 算好（够不够交、还差几件都在 why 里），这里只呈现，
  // 免得前端自己数一遍导致「面板说能交、点下去说凑不齐」。
  function questLineRow(line: any) {
    const box = el("div", "", "quest-line");
    const head = el("div", "", "quest-line-head");
    head.append(el("strong", line.name));
    head.append(el("em", `${line.doneCount}/${line.totalCount}`, "quest-line-got"));
    if (line.allDone) head.append(el("em", "走完了", "market-tag cold"));
    box.append(head);
    if (line.desc) box.append(el("p", line.desc, "subtle"));

    // 没接：先给一句前置说明，能接就一颗「接下这条线」。
    if (!line.accepted) {
      if (!line.canAccept) {
        box.append(el("p", line.why || "还接不了。", "subtle quest-locked"));
      } else {
        const b = el("button", "接下这条线", "") as HTMLButtonElement;
        b.type = "button";
        b.onclick = async () => {
          if (await command("quest_accept", { chainId: line.id }, b)) {
            notice(`接下了「${line.name}」。`);
            refresh();
          }
        };
        box.append(b);
      }
    }

    // 阶段逐条列：交过的打勾，当前阶段高亮并带交货按钮，后面的只显示奖励预览。
    for (const st of line.stages) {
      const row = el("div", "", "quest-stage" + (st.done ? " is-done" : st.current ? " is-current" : ""));
      const info = el("div", "", "slot-body");
      info.append(el("div", st.done ? `✓ ${st.title}` : st.title));
      const conds: any[] = Array.isArray(st.conditions) ? st.conditions : [];
      if (conds.length) {
        // 2026-12-28 v2：多条件段（备料 / 积分门槛 / 开锅）逐项列出来。
        for (const c of conds) {
          const mark = c.ok ? " ✓" : "";
          const text = c.kind === "crafted"
            ? (c.label ? `开锅：${c.label} ${c.progress}/${c.need}${mark}` : `制成 ${c.progress}/${c.need} 件（保留成品）${mark}`)
            : `${c.label || "进度"} ${c.progress}/${c.need}${mark}`;
          info.append(el("small", text, "subtle"));
        }
      } else {
        const bits: string[] = [];
        const prev: any[] = Array.isArray(st.previewConditions) ? st.previewConditions : [];
        if (st.minAlchemyLevel) bits.push(`炼金等级 ≥ Lv.${st.minAlchemyLevel}`);
        for (const pc of prev) {
          if (pc.kindTag === "goods") bits.push(pc.label ? `${pc.label} ${pc.need} 件` : `交 ${pc.need} 件`);
          else if (pc.kindTag === "crafted") bits.push(pc.label ? `炼成 ${pc.label} ×${pc.need}（保留成品）` : `制成 ${pc.need} 件`);
          else if (pc.label) bits.push(`${pc.label} ×${pc.need}`);
        }
        if (!prev.length) {
          if (st.consumesGoods) bits.push(st.needDistinct ? `交 ${st.needCount || 1} 件不重样` : `交 ${st.needCount || 1} 件`);
          else if (st.needLabel) bits.push(`${st.needLabel} 0/${st.needCount || 1}`);
          else if (!bits.length) bits.push(`制成 ${st.progress || 0}/${st.needCount || 1} 件（保留成品）`);
        }
        info.append(el("small", bits.join(" · "), "subtle"));
      }
      if (st.reward?.label) info.append(el("small", `奖励 ${st.reward.label}`, "subtle"));
      else if (st.reward?.gold) info.append(el("small", `奖励 ${st.reward.gold} 金币`, "subtle"));
      if (st.current && st.hint) info.append(el("small", st.hint, "subtle"));
      if (st.current && !st.ready && st.why) info.append(el("small", st.why, "subtle"));
      row.append(info);
      if (st.current && st.ready && line.accepted) {
        const b = el("button", st.consumesGoods ? "交货" : "记录并领奖", "") as HTMLButtonElement;
        b.type = "button";
        b.onclick = async () => {
          if (await command("quest_turnin", { chainId: line.id }, b)) {
            notice(`完成了「${st.title}」，拿到 ${st.reward?.gold || 0} 金币${st.reward?.credits ? ` · ${st.reward.credits} 学分` : ""}${st.reward?.dockTickets ? ` · ${st.reward.dockTickets} 张船坞工票` : ""}。`);
            refresh();
          }
        };
        row.append(b);
      }
      box.append(row);
    }
    return box;
  }

  // ── 成就（2026-11-24 第三次改，用户 m04487）──
  //
  // 用户原话：
  //   「成就改下，需要知道奖励预览，Lv1/2/3 累计点数奖励是什么」
  //   「类似这种采集类，制作药水数量可以变成 1/10 或者 1/5」
  //   「最好是界面有个总览，然后点击图标进入 采集，炼金，战斗，旅行 4个分类
  //     每个分类上面显示获取成就数量和总数量」
  //   「另外总成就的点数奖励需要考虑，可以是额外的技能/炼金点数/还可以是天赋点数」
  //
  // ⇒ 两层结构：
  //   ① 总览：四张分类卡（图标 + 已获得/总数 + 可领数）+ 累计成就点里程碑 + 南方海角入口；
  //   ② 分类详情：每条阶梯线一行 Lv.1~Lv.7 的小格子，当前档位高亮、后面几档显示门槛与奖励预览。
  // 每条线「下一档」单独一行写清楚「还差 N 份 / 下一档给什么」，这样玩家不用点开也知道值不值。
  let achTab = "overview";
  // 成就页的顶层页签：成就（原有总览/分类/区域） | 称号（titlePanel 数据，w.titles）
  let achPageTab: "ach" | "titles" = "ach";
  // 称号页的分类筛选（"" = 全部）
  let titleCatFilter = "";
  // 被顶部「意外之喜」横幅点进来时要高亮的称号 id
  let titleHighlight = "";
  // 区域先选后进（用户 m02676 第 2 条）：目前只有南方海角是开放的，
  // 其余地区只能显示「未开放」，不点进空页面。
  let achRegion = "cape";
  // 只展示当前规划内的区域；区域名称由核心统一提供，前端不再另起一套名字。
  const ACH_REGION_IDS = ["cape", "manalia", "skyisle"];

  function achRow(a: any) {
    const row = el("div", "", "slot-row achievement-row" + (a.claimable ? " claimable" : ""));
    const info = el("div", "", "slot-body");
    // 2026-11-26 用户 m02968「每个成就加一个图标」：地区/单条成就也是成就，
    // 跟阶梯线一样在名字前面挂一张小图，别只有分类详情里有。
    const labelRow = el("div", "", "ach-row-label");
    if (a.icon) {
      const icon = el("img", "", "ach-row-icon") as HTMLImageElement;
      icon.src = `/assets/${a.icon}.webp`;
      icon.alt = "";
      icon.loading = "lazy";
      labelRow.append(icon);
    }
    labelRow.append(el("span", a.label));
    info.append(labelRow);
    // 进度条比「3/20」好认：差多少一眼能看出来。
    const track = el("div", "", "ach-track ach-track-row");
    const afill = el("span", "", "ach-fill");
    afill.style.width = `${a.need ? Math.round((a.progress / a.need) * 100) : 0}%`;
    track.append(afill);
    info.append(track);
    const tail = [`${a.progress}/${a.need}`, a.rewardText || ""];
    if (a.points) tail.push(`+${a.points} 点`);
    info.append(el("small", tail.filter(Boolean).join(" · "), "subtle"));
    // 地区成就把「还差哪几处」直接列出来 —— 不然八城几十个设施，
    // 玩家只知道「9/12」，没法知道剩下三个在哪。
    const missing = (a.detail || []).filter((d: any) => !d.done);
    if (missing.length && missing.length <= 6) {
      info.append(el("small", `还差：${missing.map((d: any) => d.label).join("、")}`, "subtle"));
    }
    const b = el("button", a.claimed ? "已领" : a.claimable ? "领取" : "未完成", "") as HTMLButtonElement;
    b.type = "button";
    b.disabled = a.claimed || !a.claimable;
    b.onclick = async () => {
      if (await command("achievement_claim", { id: a.id }, b)) {
        notice(`成就达成：${a.label}，${a.rewardText || ""}`);
        refresh();
      }
    };
    row.append(info, b);
    return row;
  }

  function achHead(name: string, got: number, total: number, can: number) {
    const gh = el("div", "", "ach-group-head");
    gh.append(el("span", name, "ach-group-name"));
    gh.append(el("span", `${got}/${total}${can ? ` · ${can} 条可领` : ""}`, "ach-group-count"));
    const gbar = el("div", "", "ach-track ach-track-thin");
    const gfill = el("span", "", "ach-fill");
    gfill.style.width = `${total ? Math.round((got / total) * 100) : 0}%`;
    gbar.append(gfill);
    gh.append(gbar);
    return gh;
  }

  // 一条阶梯线：标题 + 「已过 N/7」+ 七个小格子 + 下一档预览。
  // 2026-11-26 用户 m02968「这种全部改成进度条，可以的话每个成就加一个图标」
  // ⇒ 原来一排七个小格子（Lv.1~Lv.7）信息密度高但看不出"整条线走到哪了"，
  //    现在换成一根进度条：完成度 = 每档 min(1, 进度/门槛) 之和 ÷ 档数，
  //    档位分界用小竖线标出来；到线没领的在行尾挂一颗「领取 Lv.N」（原来点格子领，格子没了要给替代入口）。
  function achLineRow(line: any) {
    const box = el("div", "", "ach-line");
    const claim: any = (line.levels || []).find((lv: any) => lv.claimable) || null;
    const head = el("div", "", "ach-line-head");
    const title = el("div", "", "ach-line-title");
    if (line.icon) {
      const icon = el("img", "", "ach-line-icon") as HTMLImageElement;
      icon.src = `/assets/${line.icon}.webp`;
      icon.alt = "";
      icon.loading = "lazy";
      title.append(icon);
    }
    title.append(el("span", line.name, "ach-line-name"));
    head.append(title);
    const right = el("div", "", "ach-line-right");
    // 每个子分支自己的等级（用户 m02676 第 1 条）：
    // 已达 Lv.N = 已过 N 档，不写死级数上限；N/M 只是给玩家看进度用的。
    right.append(el("span", `Lv.${line.level}${line.finished ? " · 已封顶" : ` · ${line.cleared}/${line.maxLevel}`}`, "ach-line-count"));
    if (claim) {
      const btn = el("button", `领取 Lv.${claim.level}`, "ach-line-claim") as HTMLButtonElement;
      btn.type = "button";
      btn.onclick = async () => {
        if (await command("achievement_claim", { id: claim.id }, btn)) {
          notice(`${line.name} Lv.${claim.level} 达成，${claim.rewardText}`);
          refresh();
        }
      };
      right.append(btn);
    }
    head.append(right);
    box.append(head);

    // 进度条 = 「已满档数 + 当前档内进度」÷ 档数。
    // 不把同一份进度同时算进后面几档（那样 117 次在 200/500/1000 三档各贡献一截，
    // 条会虚高到 71%，看着像快走完了，实际离 Lv.6 还差 383 次）。
    const levels = line.levels || [];
    const clearedCount = levels.filter((lv: any) => lv.need && lv.progress >= lv.need).length;
    const current = levels.find((lv: any) => lv.need && lv.progress < lv.need) || null;
    const partial = current ? Math.min(1, current.progress / current.need) : 0;
    const done = clearedCount + partial;
    const bar = el("div", "", "ach-track ach-track-line" + (claim ? " ach-track-ready" : ""));
    const fill = el("span", "", "ach-fill");
    fill.style.width = `${line.maxLevel ? Math.min(100, Math.round((done / line.maxLevel) * 100)) : 0}%`;
    bar.append(fill);
    for (let i = 1; i < (line.maxLevel || 0); i += 1) {
      const tick = el("i", "", "ach-tick");
      tick.style.left = `${(i / line.maxLevel) * 100}%`;
      bar.append(tick);
    }
    bar.title = (line.levels || [])
      .map((lv: any) => `Lv.${lv.level} ${Math.min(lv.progress, lv.need)}/${lv.need} ${line.unit || ""} → ${lv.rewardText}`)
      .join("\n");
    box.append(bar);

    if (line.next) {
      box.append(
        el(
          "small",
          `下一档 Lv.${line.next.level}：${line.next.progress}/${line.next.need} ${line.unit || ""} · ${line.next.rewardText} · +${line.next.points} 点`,
          "subtle ach-line-next",
        ),
      );
    } else {
      box.append(el("small", "全档已完成", "subtle ach-line-next"));
    }
    return box;
  }

  function achCategoryCard(cat: any) {
    const card = el("div", "", "ach-cat-card");
    card.tabIndex = 0;
    const icon = el("img", "", "ach-cat-icon") as HTMLImageElement;
    icon.src = `/assets/${cat.icon}.webp`;
    icon.alt = cat.cat;
    icon.loading = "lazy";
    const info = el("div", "", "ach-cat-info");
    info.append(el("div", cat.cat, "ach-cat-name"));
    info.append(el("small", cat.desc || "", "subtle"));
    const bar = el("div", "", "ach-track ach-track-thin");
    const fill = el("span", "", "ach-fill");
    fill.style.width = `${cat.total ? Math.round((cat.done / cat.total) * 100) : 0}%`;
    bar.append(fill);
    info.append(bar);
    const right = el("div", "", "ach-cat-right");
    right.append(el("div", `${cat.done}/${cat.total}`, "ach-cat-count"));
    // 2026-11-25 用户 m02547：「可以在炼金这边奖励比如 完成5个就奖励一点 / 战斗部分类似」
    // ⇒ 分类卡上直接写清这一类怎么换点，别让它藏在某条成就里。
    const pt = cat.point;
    const ptLine = pt
      ? `已完成 ${cat.done} 条 · 每 ${pt.every} 条 ${pt.per} ${pt.label}（已拿 ${pt.got}/${pt.max}${pt.nextAt ? `，还差 ${pt.nextAt - cat.done} 条下一档` : ""}）`
      : "";
    if (cat.claimable) right.append(el("small", `${cat.claimable} 条可领`, "ach-cat-can"));
    else right.append(el("small", ptLine || `成就点 ${cat.points}`, "subtle"));
    if (cat.claimable && ptLine) right.append(el("small", ptLine, "subtle"));
    card.append(icon, info, right);
    const go = () => {
      achTab = cat.cat;
      refresh();
    };
    card.onclick = go;
    card.onkeydown = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") go();
    };
    return card;
  }

  // 可领取列表已从总览移除（2026-11-26 m02286），这个开关随之作废。

  function achOverview(w: any, list: any[], achSummary: any) {
    // ① 累计成就（50 级）—— 2026-11-26 用户 m00426：「累计奖励直接放上面，LV1 领完
    //    再刷LV2领取一个一个领，不要全部列出来」；m02286 又补了两条：
    //    「不需要看成就总数，这边只要看等级」「只要一个等级条后面领取就行了」。
    //    ⇒ 一行搞定：等级名 + **一根**等级条 + 领的那一下。不再有组头 + 行两层
    //      （那是同一个进度画两条条、写两遍数字，用户连续两轮红框都点在这上面）。
    const queue: any[] = achSummary?.milestoneQueue || [];
    if (queue.length) {
      const level = achSummary?.milestoneLevel || 0;
      const pts = achSummary?.points || 0;
      const cur = queue[0];
      const prevNeed = Number(cur.prevNeed) || 0;
      const span = Math.max(1, cur.need - prevNeed);
      const inLevel = Math.max(0, Math.min(span, pts - prevNeed));
      const row = el("div", "", "ach-level-row" + (cur.claimable ? " claimable" : ""));
      const info = el("div", "", "slot-body");
      const labelRow = el("div", "", "ach-row-label");
      // 显示的必须是**这一条正在说的事**那一级（cur.level），不是「已达等级」。
      // 两个数经常不等：攒着没领时可达 Lv.4、待领的是 Lv.3，写达成等级就会
      // 出现「Lv.4 … 银丝×6」这种把两级的数配错行的情况（上一版就这样）。
      labelRow.append(el("span", `成就 Lv.${cur.level}`, "ach-level-name"));
      if (cur.icon) {
        const icon = el("img", "", "ach-row-icon") as HTMLImageElement;
        icon.src = `/assets/${cur.icon}.webp`;
        icon.alt = "";
        icon.loading = "lazy";
        labelRow.prepend(icon);
      }
      info.append(labelRow);
      const bar = el("div", "", "ach-track ach-track-line" + (cur.claimable ? " ach-track-ready" : ""));
      const fill = el("span", "", "ach-fill");
      fill.style.width = `${Math.round((inLevel / span) * 100)}%`;
      bar.append(fill);
      for (let i = 1; i < 10; i += 1) {
        const tick = el("i", "", "ach-tick");
        tick.style.left = `${i * 10}%`;
        bar.append(tick);
      }
      bar.title = `成就 Lv.${cur.level} 需要 ${cur.need} 点（上一级 ${prevNeed} → 本级 ${cur.need}）`;
      info.append(bar);
      const tail = cur.claimable
        ? `${cur.rewardText || ""}`
        : `${Math.min(pts, cur.need)}/${cur.need} 点 · 还差 ${Math.max(0, cur.need - pts)} 点`;
      info.append(el("small", tail, "subtle"));
      const b = el("button", cur.claimed ? "已领" : cur.claimable ? "领取" : "未完成", "") as HTMLButtonElement;
      b.type = "button";
      b.disabled = cur.claimed || !cur.claimable;
      b.onclick = async () => {
        if (await command("achievement_claim", { id: cur.id }, b)) {
          notice(`成就达成：${cur.label}，${cur.rewardText || ""}`);
          refresh();
        }
      };
      row.append(info, b);
      body.append(row);
    }

    // 2026-12-24 鱼鱼 fb:mxiumsn7：「achievement_claim 一次只能点一个 id，
    // 我连点四个手都酸了，想要个一键领取」⇒ 总览顶上给一颗，一次领掉所有可领的。
    const canAll = list.filter((a: any) => a && a.claimable).length;
    if (canAll > 0) {
      const strip = el("div", "", "ach-claim-all");
      const b = el("button", `一键领取可领的 ${canAll} 条`, "primary") as HTMLButtonElement;
      b.type = "button";
      b.onclick = async () => {
        if (await command("achievement_claim_all", {}, b)) {
          notice(`领了 ${canAll} 条成就奖励`);
          refresh();
        }
      };
      strip.append(b);
      body.append(strip);
    }

    // ② 分类卡。这才是这一页的主角，紧跟累计成就后面。
    body.append(section("分类"));
    const grid = el("div", "", "ach-cat-grid");
    for (const cat of achSummary?.categories || []) grid.append(achCategoryCard(cat));
    body.append(grid);

    // ③ 南方海角不再单列：2026-11-26 六分类之后它已经是分类卡里的「区域」一张，
    //    再单开一段「地区」卡片就是同一个入口出现两遍。进入方式改成点那张分类卡。

    // ④ 可领取列表已删（2026-11-26 用户 m02286：「图二下面这部分不要显示去明细分类领，
    //    总览这边不要显示」）。每条成就的可领状态都在它自己所属的分类详情里，
    //    总览再铺一遍就是同一批东西出现两处，还把分类卡挤出第一屏。
  }

  function achCategoryDetail(w: any, list: any[], achSummary: any, catName: string) {
    const back = el("button", "← 返回总览", "ach-back") as HTMLButtonElement;
    back.type = "button";
    back.onclick = () => {
      achTab = "overview";
      refresh();
    };
    body.append(back);

    // 区域（南方海角）：按城铺，每城四档足迹 + 街坊的事；其余五类都是「阶梯线」。
    // 2026-11-26 六分类之后这里不能再靠「不是采集/炼金/战斗/旅行就按城铺」来判 ——
    // 新增的「收藏」也是阶梯线，但它不在那四个名字里，会被误当成地区页铺成一堆行。
    if (catName === "区域" || catName === "南方海角") {
      // 区域选择只属于区域页，不能出现在战斗/炼金等其他分类里。
      const regionList = (achSummary?.regionList || []).filter((r: any) => ACH_REGION_IDS.includes(r.id));
      if (regionList.length) {
        const nav = el("div", "", "ach-region-nav");
        for (const r of regionList) {
          const b = el("button", r.open ? r.name : `${r.name} · 未开放`, "ach-region-btn" + (r.id === achRegion ? " active" : "")) as HTMLButtonElement;
          b.type = "button";
          b.disabled = !r.open;
          b.title = r.open ? `进入${r.name}` : "这片区域还没开放，不能进入";
          if (r.open) {
            b.onclick = () => {
              achRegion = r.id;
              achTab = "区域";
              refresh();
            };
          }
          nav.append(b);
        }
        body.append(nav);
      }
      if (achRegion !== "cape") return; // 未开放地区没有页面可进
      const own = list.filter((a: any) => a.scope === "region");
      body.append(achHead(catName, own.filter((a: any) => a.claimed).length, own.length, own.filter((a: any) => a.claimable).length));
      for (const a of own.filter((x: any) => !x.city)) body.append(achRow(a));
      // 按区域 id 找，不依赖数组下标；否则以后前面插入新区域就会整页空白。
      const region = (achSummary?.regions || []).find((r: any) => r.id === "cape" || r.name === "南方海角");
      for (const city of region?.cities || []) {
        const mine = own.filter((a: any) => a.city === city.id);
        if (!mine.length) continue;
        const ch = el("div", "", "ach-city-head");
        ch.append(el("span", city.label, ""));
        ch.append(el("span", `${mine.filter((a: any) => a.claimed).length}/${mine.length}`, "subtle"));
        body.append(ch);
        for (const a of mine) body.append(achRow(a));
      }
      return;
    }

    const cat = (achSummary?.categories || []).find((c: any) => c.cat === catName);
    if (!cat) return;
    // 顶部先给「这一分类的总等级/总进度」（用户 m02676 第 4 条），下面再列分支。
    body.append(achHead(`${cat.cat} Lv.${cat.level}`, cat.level, cat.maxLevel, cat.claimable));
    for (const line of cat.lines || []) body.append(achLineRow(line));
  }

  function achievementsSection(w: any) {
    const list: any[] = w.workshop.achievements || [];
    const achSummary: any = w.workshop.achievementSummary || null;
    if (achSummary) {
      // 2026-11-26 用户 m02286 在「已领 3 / 493 · 76 条可领 · 成就点 89 / 814」这行上
      // 打了一个大红叉：「不需要看成就总数，这边只要看等级」。
      // ⇒ 顶部不再摆总数/总点数/总进度条 —— 等级与它的那根条已经在下一条里说了，
      //    这里只留「成就额外给的点」，那是别处看不到的信息。
      const bonus = achSummary.bonus || {};
      const extra: string[] = [];
      if (bonus.battle) extra.push(`战斗点 +${bonus.battle}`);
      if (bonus.alchemy) extra.push(`炼金点 +${bonus.alchemy}`);
      if (bonus.talent) extra.push(`天赋点 +${bonus.talent}`);
      if (extra.length) {
        const head = el("div", "", "ach-summary");
        head.append(el("small", `成就额外给的点：${extra.join(" · ")}`, "subtle"));
        body.append(head);
      }
    }
    if (achTab === "overview") achOverview(w, list, achSummary);
    else achCategoryDetail(w, list, achSummary, achTab);
  }

  // ── 成就 / 称号 页签条（成就页顶部）──
  function achPageTabs() {
    const bar = el("div", "", "tab-bar ach-page-tabs");
    for (const [key, label] of [
      ["ach", "成就"],
      ["titles", "称号"],
    ] as ["ach" | "titles", string][]) {
      const b = el("button", label, "tab-chip") as HTMLButtonElement;
      b.type = "button";
      b.setAttribute("aria-pressed", String(achPageTab === key));
      b.onclick = () => {
        achPageTab = key;
        if (key !== "titles") titleHighlight = "";
        refresh();
      };
      bar.append(b);
    }
    return bar;
  }

  // 称号属性增减：把后端 effect 数值拆成一个个带正负颜色的 span。
  // 口径与 titles.mjs 的 describeTitleEffect 一致；「越大越坏」的 key
  // （duration / energy / brewFailAdd）要翻符号再判收益，不能只看文字里的 +/−。
  function titleEffectPieces(item: any) {
    const eff: any = item?.effect && typeof item.effect === "object" ? item.effect : {};
    const box = el("span", "", "title-effect");
    const n = (v: any) => Number(v);
    const has = (k: string) => Number.isFinite(n(eff[k])) && n(eff[k]) !== 0;
    const pct = (v: any) => `${Math.round(Math.abs(n(v)) * 100)}%`;
    const signed = (v: any) => (n(v) < 0 ? `-${Math.abs(n(v))}` : `+${Math.abs(n(v))}`);
    const signedPct = (v: any) => `${n(v) < 0 ? "-" : "+"}${pct(v)}`;
    const rows: [string, () => string, () => boolean][] = [
      ["atk", () => `物攻 ${signed(eff.atk)}`, () => n(eff.atk) > 0],
      ["mag", () => `魔攻 ${signed(eff.mag)}`, () => n(eff.mag) > 0],
      ["def", () => `物防 ${signed(eff.def)}`, () => n(eff.def) > 0],
      ["mdef", () => `魔防 ${signed(eff.mdef)}`, () => n(eff.mdef) > 0],
      ["spd", () => `速度 ${signed(eff.spd)}`, () => n(eff.spd) > 0],
      ["hp", () => `血量 ${signed(eff.hp)}`, () => n(eff.hp) > 0],
      ["mp", () => `魔力 ${signed(eff.mp)}`, () => n(eff.mp) > 0],
      ["sp", () => `体力 ${signed(eff.sp)}`, () => n(eff.sp) > 0],
      ["bonus", () => `炼金品质 ${signed(eff.bonus)}`, () => n(eff.bonus) > 0],
      ["brewFailAdd", () => `炼金炸锅率 ${signedPct(eff.brewFailAdd)}`, () => n(eff.brewFailAdd) < 0],
      ["rare", () => `稀有素材 ${signedPct(eff.rare)}`, () => n(eff.rare) > 0],
      ["extra", () => `额外素材 ${signedPct(eff.extra)}`, () => n(eff.extra) > 0],
      ["duration", () => `出门时长 ${signedPct(eff.duration)}`, () => n(eff.duration) < 0],
      ["energy", () => `精力消耗 ${n(eff.energy) > 0 ? "+" : "-"}${pct(eff.energy)}`, () => n(eff.energy) < 0],
      ["buyRate", () => `买价 ${n(eff.buyRate) > 0 ? "-" : "+"}${pct(eff.buyRate)}`, () => n(eff.buyRate) > 0],
      ["sellBonus", () => `卖价 ${signedPct(eff.sellBonus)}`, () => n(eff.sellBonus) > 0],
      ["guard", () => `减伤 ${signedPct(eff.guard)}`, () => n(eff.guard) > 0],
      ["first", () => `首回合伤害 ${signedPct(eff.first)}`, () => n(eff.first) > 0],
      ["pierce", () => `无视防御 ${signedPct(eff.pierce)}`, () => n(eff.pierce) > 0],
      ["weaken", () => `削弱敌人 ${signedPct(eff.weaken)}`, () => n(eff.weaken) > 0],
      ["flee", () => `遇敌率 ${n(eff.flee) > 0 ? "-" : "+"}${pct(eff.flee)}`, () => n(eff.flee) > 0],
      ["materialSave", () => `炼金省料 ${signedPct(eff.materialSave)}`, () => n(eff.materialSave) > 0],
      ["mealMood", () => `旅社吃饭心情 ${signed(eff.mealMood)}`, () => n(eff.mealMood) > 0],
      ["restMood", () => `旅社歇脚心情 ${signed(eff.restMood)}`, () => n(eff.restMood) > 0],
      ["mood", () => `战斗胜利心情 ${signed(eff.mood)}`, () => n(eff.mood) > 0],
      ["mpRegen", () => `每回合回魔 ${signedPct(eff.mpRegen)}`, () => n(eff.mpRegen) > 0],
      ["spRegen", () => `每回合回体 ${signedPct(eff.spRegen)}`, () => n(eff.spRegen) > 0],
      ["fishRate", () => `钓鱼成功率 ${signedPct(eff.fishRate)}`, () => n(eff.fishRate) > 0],
      ["mineRate", () => `采矿成功率 ${signedPct(eff.mineRate)}`, () => n(eff.mineRate) > 0],
      ["herbRate", () => `采药成功率 ${signedPct(eff.herbRate)}`, () => n(eff.herbRate) > 0],
    ];
    const known = new Set(rows.map(([k]) => k));
    const pieces: [string, boolean][] = [];
    for (const [k, make, good] of rows) {
      if (!has(k)) continue;
      pieces.push([make(), good()]);
    }
    for (const k of Object.keys(eff)) {
      if (known.has(k)) continue;
      if (!Number.isFinite(n(eff[k])) || n(eff[k]) === 0) continue;
      pieces.push([`${k} ${signed(eff[k])}`, n(eff[k]) > 0]);
    }
    if (!pieces.length) {
      box.append(el("span", "无属性变化", "subtle"));
      return box;
    }
    pieces.forEach(([text, good], i) => {
      if (i) box.append(el("span", " · ", "title-effect-sep"));
      box.append(el("span", text, good ? "title-eff-pos" : "title-eff-neg"));
    });
    return box;
  }

  // 已佩戴称号的卡片 + 冷却提示 + 卸下按钮
  function titleWornCard(w: any) {
    const T = w.titles || {};
    const list: any[] = Array.isArray(T.list) ? T.list : [];
    const worn = list.find((x: any) => x && x.worn) || null;
    const card = el("div", "", "title-worn-card");
    const baseName = String(T.baseName || "鱼鱼");
    const preview = el("div", "", "title-preview");
    if (worn) {
      preview.textContent = worn.previewName || baseName;
    } else {
      preview.textContent = `${baseName}（未佩戴称号）`;
    }
    card.append(preview);
    if (worn) {
      card.append(
        el("div", `当前佩戴：「${worn.title}」`, "title-worn-name"),
      );
      card.append(titleEffectPieces(worn));
    } else {
      card.append(el("div", "去下面挑一个喜欢的戴起来吧。", "subtle"));
    }
    const cd = Number(T.cooldownLeftMs) || 0;
    const row = el("div", "", "title-worn-row");
    if (worn) {
      const un = el("button", "卸下称号", "title-unwear") as HTMLButtonElement;
      un.type = "button";
      un.disabled = cd > 0;
      un.onclick = async () => {
        un.disabled = true;
        if (await command("title_wear", { id: "" }, un)) {
          notice("称号已卸下。");
          refresh();
        } else un.disabled = false;
      };
      row.append(un);
    }
    if (cd > 0) {
      const sec = Math.ceil(cd / 1000);
      row.append(
        el(
          "span",
          `换称号冷却中（还需 ${Math.floor(sec / 60)} 分 ${sec % 60} 秒）`,
          "title-cooldown",
        ),
      );
    }
    card.append(row);
    return card;
  }

  // 一条称号卡片
  function titleCard(item: any, cd: number) {
    const card = el(
      "div",
      "",
      "title-card" + (item.worn ? " worn" : "") + (item.unlocked ? "" : " locked") +
        (item.cat === "黑历史与自嘲" ? " title-card-evil" : "") +
        (titleHighlight && titleHighlight === item.id ? " title-highlight" : ""),
    );
    card.dataset.id = item.id;
    const top = el("div", "", "title-card-top");
    if (item.icon && item.unlocked) {
      const img = document.createElement("img");
      img.src = item.icon;
      img.alt = "";
      img.loading = "lazy";
      img.style.cssText = "width:34px;height:34px;border-radius:8px;vertical-align:middle;margin-right:8px;object-fit:cover";
      top.append(img);
    }
    const name = el("strong", item.unlocked ? item.title : "？？？", "title-card-name");
    top.append(name);
    if (item.worn) top.append(el("span", "已佩戴", "title-badge worn-badge"));
    else if (item.unlocked) top.append(el("span", "已获得 ✓", "title-badge ok-badge"));
    else top.append(el("span", "未解锁", "title-badge lock-badge"));
    card.append(top);
    if (item.unlocked) {
      card.append(
        el("div", `佩戴后：${item.previewName || ""}`, "title-preview-line"),
      );
    }
    card.append(titleEffectPieces(item));
    if (item.unlocked) {
      card.append(el("div", String(item.desc || ""), "title-desc"));
    } else {
      card.append(el("div", `提示：${item.hint || "达成条件后自动解锁。"}`, "title-desc title-hint"));
    }
    // 进度
    const target = Math.max(1, Number(item.target) || 1);
    const prog = Math.max(0, Math.min(target, Number(item.progress) || 0));
    const progLine = el("div", "", "title-progress-line");
    progLine.append(el("span", `${prog}/${target}`, "title-progress-num"));
    const bar = el("div", "", "ach-track ach-track-thin");
    const fill = el("span", "", "ach-fill");
    fill.style.width = `${Math.round((prog / target) * 100)}%`;
    bar.append(fill);
    progLine.append(bar);
    card.append(progLine);
    // 操作按钮
    const btn = el("button", "", "title-wear-btn") as HTMLButtonElement;
    btn.type = "button";
    if (item.worn) {
      btn.textContent = "卸下";
      btn.disabled = true;
    } else if (!item.unlocked) {
      btn.textContent = "佩戴";
      btn.disabled = true;
    } else if (cd > 0) {
      btn.textContent = "冷却中";
      btn.disabled = true;
    } else {
      btn.textContent = "佩戴";
      btn.disabled = false;
    }
    btn.onclick = async () => {
      if (btn.disabled) return;
      btn.disabled = true;
      const ok = await command(
        "title_wear",
        { id: item.worn ? "" : item.id },
        btn,
      );
      if (ok) {
        notice(item.worn ? "称号已卸下。" : `已佩戴「${item.title}」。`);
        refresh();
      } else btn.disabled = false;
    };
    card.append(btn);
    return card;
  }

  // 称号页（成就页的「称号」页签）
  function titlesPage(w: any) {
    const T = w.titles || {};
    const list: any[] = Array.isArray(T.list) ? T.list : [];
    const cd = Number(T.cooldownLeftMs) || 0;
    body.append(titleWornCard(w));
    // 进度总览
    body.append(
      el(
        "p",
        `已解锁 ${Number(T.unlockedCount) || 0}/${Number(T.totalCount) || list.length} 个称号 —— 达成条件会自动解锁，戴上会改变名字和属性。`,
        "subtle title-total-line",
      ),
    );
    // 分类筛选
    const cats: string[] = [];
    for (const it of list) {
      const c = String(it.cat || "其他");
      if (!cats.includes(c)) cats.push(c);
    }
    const filter = el("div", "", "tab-bar title-filter");
    const chip = (label: string, value: string) => {
      const b = el("button", label, "tab-chip") as HTMLButtonElement;
      b.type = "button";
      b.setAttribute("aria-pressed", String(titleCatFilter === value));
      b.onclick = () => {
        titleCatFilter = value;
        refresh();
      };
      return b;
    };
    filter.append(chip("全部", ""));
    for (const c of cats) filter.append(chip(c, c));
    body.append(filter);
    // 分组展示
    const shown = titleCatFilter ? list.filter((x: any) => x.cat === titleCatFilter) : list;
    if (!shown.length) {
      body.append(el("p", "这个分类下还没有称号。", "subtle"));
      return;
    }
    let lastCat = "";
    for (const it of shown) {
      if (it.cat !== lastCat) {
        lastCat = it.cat;
        body.append(section(it.cat || "其他"));
      }
      body.append(titleCard(it, cd));
    }
  }

  // ── 成就单独一页（用户 m05554：常驻菜单的「成就」颗）──
  function achievementPage(w: any) {
    const head = el("div", "", "quest-head");
    head.append(goldLine(w));
    head.append(
      el("p", "做成一件算一件。达成之后回到这儿领，奖励直接进包。", "subtle"),
    );
    body.append(head);
    body.append(achPageTabs());
    if (achPageTab === "titles") {
      titlesPage(w);
    } else {
      body.append(section("成就 · 达成后领取"));
      achievementsSection(w);
    }
    splitPanelScroll(body, ".quest-head, .ach-page-tabs");
    // 被横幅点进来时，滚到那张新卡并高亮（高亮只亮这一次，之后滚动刷新不再重复滚）
    if (titleHighlight) {
      const target = body.querySelector(`.title-card[data-id="${titleHighlight}"]`) as HTMLElement | null;
      if (target) target.scrollIntoView({ block: "center", behavior: "smooth" });
      titleHighlight = "";
    }
  }

  // ── 委托：每日 + 每周 + 库里的成品 + 历史（合成一页）────────
  // 用户 m08272：「你这个 3 给委托其实没有太大区别，留这一个界面就行了，再加个历史委托」
  // ⇒ 告示板、前台交货、委托单三处原来各开一个面板，现在统一走这一个。
  // 用户 m05554 之后多一个 mode：常驻菜单的「任务」只开前半段（委托+系列任务），
  // 不再把成就/成品库/历史一起倒出来 —— 那三块在各自的地方能单独看。
  // ── 日常（2026-12-21 用户 m02333 1B/6A：放委托页里、名字叫「日常」）──
  // 和三单不一样：天天能做、单数不设上限，只有「同类今天第几单」让要求变高。
  // 每条一行：名字 + 一句要交什么 + 右侧按钮（接单 / 交付 / 还差多少）。
  function errandsSection(w: any) {
    const E = w.workshop.errands;
    if (!E || !Array.isArray(E.types)) return;
    body.append(section("日常"));
    body.append(
      el(
        "p",
        "天天都能做的零活，做多少单都行 —— 只是同一类今天每多做一单，要交的东西就多一点。",
        "subtle",
      ),
    );
    body.append(el("p", "交单的时候偶尔会掉一张「神秘的配方」，去配方小铺也能花 260 金买一张。", "subtle"));

    for (const t of E.types) {
      const row = el("div", "", "slot-row");
      const info = el("div", "", "slot-body");
      const head = el("div", "");
      head.append(el("strong", String(t.label || "")));
      if (t.tierLabel) head.append(el("small", ` · ${t.tierLabel}`, "subtle"));
      if (t.seq > 1) head.append(el("small", ` · 今天第 ${t.seq} 单`, "subtle"));
      info.append(head);
      if (t.icon) {
        // 素材单给个图标，一眼看出要交什么
        const im = el("img", "", "mat-icon") as HTMLImageElement;
        im.src = t.icon;
        im.alt = t.targetLabel || "";
        head.prepend(im);
      }
      info.append(el("div", String(t.desc || ""), "subtle"));
      const gain: string[] = [];
      if (t.exp) gain.push(`${t.track === "battle" ? "战斗" : "炼金"}经验 +${t.exp}`);
      if (t.gold) gain.push(`金币 +${t.gold}`);
      if (gain.length) info.append(el("div", gain.join(" · "), "subtle"));
      row.append(info);

      // 状态单独起一行：small 是行内元素，直接跟在金币后面会粘成一串。
      const statusLine = (txt: string) => info.append(el("div", txt, "subtle"));
      // 按钮直接挂在行上（和 commissionRow 一样），多包一层没样式的 div 会把对齐搞乱。
      if (t.type === "package") {
        if (E.parcel) statusLine(`正在送往${E.parcel.label}`);
        else if (t.busy) statusLine("她还在外面，回来了才能抱包裹出门");
        else if (!t.dests || !t.dests.length)
          statusLine("先去一趟别的城，认了路才送得了");
        else {
          for (const d of t.dests) {
            const b = el("button", "", "primary") as HTMLButtonElement;
            b.type = "button";
            b.textContent = `送→${d.label}`;
            b.onclick = async () => {
              b.disabled = true;
              if (await command("errand_parcel", { city: d.id }, b)) {
                notice(`她抱着包裹去${d.label}了。`);
                refresh();
              } else b.disabled = false;
            };
            row.append(b);
          }
        }
      } else if (!t.accepted) {
        const b = el("button", "", "primary") as HTMLButtonElement;
        b.type = "button";
        b.textContent = "接单";
        b.onclick = async () => {
          b.disabled = true;
          if (await command("errand_accept", { type: t.type }, b)) refresh();
          else b.disabled = false;
        };
        row.append(b);
      } else if (t.ready) {
        const b = el("button", "", "primary") as HTMLButtonElement;
        b.type = "button";
        b.textContent = "交付";
        b.onclick = async () => {
          b.disabled = true;
          if (await command("errand_deliver", { type: t.type }, b)) {
            notice("这单交了。");
            refresh();
          } else b.disabled = false;
        };
        row.append(b);
      } else {
        statusLine(`还差 ${Math.max(0, (t.need || 0) - (t.have || 0))}`);
      }
      body.append(row);
    }

    if (Array.isArray(E.scrolls) && E.scrolls.length) {
      body.append(section("没鉴定的小物配方"));
      body.append(
        el("p", "送包裹回礼里的卷子，拆开才知道是哪一张；已经会了的换成金币。", "subtle"),
      );
      for (const sc of E.scrolls) {
        const row = el("div", "", "slot-row");
        const info = el("div", "", "slot-body");
        info.append(el("strong", "未鉴定的小物配方"));
        info.append(el("small", "还不知道是什么，拆开看看", "subtle"));
        row.append(info);
        const b = el("button", "", "primary") as HTMLButtonElement;
        b.type = "button";
        b.textContent = "拆开";
        b.onclick = async () => {
          b.disabled = true;
          if (await command("errand_open", { uid: sc.uid }, b)) refresh();
          else b.disabled = false;
        };
        row.append(b);
        body.append(row);
      }
    }
  }

  function quest(w: any, mode: "all" | "task" = "all") {
    // 委托页内容长（每日三单 + 每周 + 库里成品 + 历史），顶部金币和那句说明
    // 跟着滚走就看不到自己有多少钱了（用户 m09771 全量巡检后统一）。
    const head = el("div", "", "quest-head");
    head.append(goldLine(w));
    head.append(
      el(
        "p",
        "商会每天派三单，冒险者工会每周派一单。做出来递到柜台就能结钱。",
        "subtle",
      ),
    );
    // 每座城的委托是分开派的（用户 m03131「每个城市的委托是独立的，每天也不一样
    // （按照城市附近特产）」）：这行说明当前这三单是哪座城的。
    const cityName = w?.city?.name;
    if (cityName)
      head.append(
        el("p", `这三单是${cityName}商会派的，按这一带的特产挑的。`, "subtle quest-city"),
      );
    head.append(workRow(w));
    body.append(head);

    body.append(section("每日委托"));
    // 一天三单（2026-11-08 用户 m06987「每日委托要多条」）—— 三单各自算交货状态。
    const list: any[] = w.workshop.commissions || [];
    if (!list.length) body.append(el("p", "今天没有委托。", "subtle"));
    else {
      // 全交完就只留一句淡提示（用户 m08240：「委托交货了就不显示」）
      if (list.every((x) => x.claimed))
        body.append(el("p", "今天的委托都交过了，明天再来。", "subtle"));
      for (const c of list) {
        if (c.claimed) continue;
        body.append(
          commissionRow(w, c, "商会", "claim_commission", {
            index: c.index,
            id: c.id,
          }),
        );
      }
    }

    // 日常（2026-12-21 用户 m02333 1B/6A）：夹在每日和每周之间，不占那三单的额度。
    errandsSection(w);

    body.append(section("每周委托"));
    const wk = w.workshop.weekly;
    if (!wk) body.append(el("p", "这周没有委托。", "subtle"));
    else if (wk.claimed)
      body.append(el("p", "这周的委托已经交过了，下周再来。", "subtle"));
    else {
      body.append(
        el(
          "p",
          `本周 · ${wk.week}：要交 ${wk.need} 件、品质优良以上，一周只结一次。`,
          "subtle",
        ),
      );
      body.append(commissionRow(w, wk, "周委托", "claim_weekly"));
    }

    // ── 系列任务（任务包 9）：有名字、有阶段、交过就不再来 ──
    // 跟上面每日/每周委托是两套：那两套按日期抽、有额度；这条线按顺序走，跨天都算。
    // 用户 m05506：四叶草 / 魔女两条线封存（等玛拉利亚地图），这里整块先不列出来。
    // 2026-12-26：校长室线（四叶草 / 学园线）只在校长办公室接取与交付，公会列表不重复摆。
    const lines: any[] = (w.workshop.questLines || []).filter((l: any) => !l.sealed && !l.principal && !l.shipyard && !l.mageHome);
    if (lines.length) {
      body.append(section("系列任务"));
      body.append(
        el(
          "p",
          "一条线一个故事，按顺序交，交过的那一阶段不会再要你交第二次。",
          "subtle",
        ),
      );
      for (const line of lines) body.append(questLineRow(line));
    }

    // 用户 m05554：常驻菜单的「任务」只开到系列任务为止；
    // 成就 / 库里的成品 / 历史委托 三块各有各的入口，不在这页重复铺。
    if (mode === "task") {
      splitPanelScroll(body, ".quest-head");
      return;
    }

    // 成就（2026-11-24 重做）：35 条分 6 组。
    // 排版口径：先给一行总进度，再按组分开，每组一条细进度条 + 组内条目。
    // 一条条平铺 35 行没人看得下去，分组之后才看得出「我哪条线最靠前」。
    body.append(section("成就 · 达成后领取"));
    achievementsSection(w);

    // 库里的成品列一下，方便对照「是不是已经做出来了」
    // 2026-11-09 用户 m02865：穿在身上的不算库存，不列在这里。
    const allGoods: any[] = w.workshop.goods || [];
    const goods = allGoods.filter((g: any) => !g.equipped);
    const wornCount = allGoods.length - goods.length;
    body.append(section(`库里的成品 · ${goods.length} 件`));
    if (wornCount)
      body.append(el("p", `另有 ${wornCount} 件正穿着，不算在库存里。`, "subtle"));
    if (!goods.length) {
      body.append(el("p", "成品库是空的。", "subtle"));
    } else {
      const grid = el("div", "", "item-grid");
      for (const g of goods) {
        const card = el(
          "div",
          "",
          "item-card" + (g.quality === "fail" ? " fail-card" : ""),
        );
        paintTier(card, g.tier);
        card.append(
          image(g.icon, g.label),
          el("span", g.label),
          el("small", g.qualityLabel + " · 值 " + g.value),
        );
        grid.append(card);
      }
      body.append(grid);
    }

    // ── 历史委托：交过的每一单都留着，最新的在最上面 ──
    const history: any[] = w.workshop.claimHistory || [];
    body.append(section(`历史委托 · ${history.length} 单`));
    if (!history.length) {
      body.append(el("p", "还没交过委托。", "subtle"));
      return;
    }
    for (const h of history) {
      const row = el("div", "", "slot-row");
      const thumb = image(h.icon, h.label);
      thumb.className = "slot-thumb";
      const info = el("div", "", "slot-body");
      info.append(el("div", h.label));
      const bits = [
        h.weekly ? "周委托" : "每日委托",
        h.qualityLabel,
        `报酬 ${h.reward}`,
        // 周委托的 day 是 2026-W45 这种 key，直接摆出来太像内部编号，换成「第 45 周」。
        h.weekly ? h.day.replace(/^\d{4}-W(\d+)$/, "第 $1 周") : h.day,
      ].filter(Boolean);
      info.append(el("small", bits.join(" · "), "subtle"));
      row.append(thumb, info, el("span", `+${h.reward}`, "subtle"));
      body.append(row);
    }

    // 用户 m02274：委托页顶部（金币 + 说明 + 做几个工）钉住，下面的单子自己滚。
    splitPanelScroll(body, ".quest-head");
  }

  // ── 小卖部：买技能书 / 配方 / 素材 / 成品 ──────────────
  // 点一下只是「选中」，真正扣钱要再点一次「确认买下」（m07319 用户要求）。
  function shop(w: any) {
    body.append(goldLine(w));
    body.append(
      el(
        "p",
        "货架每天换一批，每种一天只能买一次。想学新东西、缺素材，都可以来这儿碰运气。",
        "subtle",
      ),
    );
    const items: any[] = w.workshop.shop || [];
    if (!items.length) {
      body.append(el("p", "今天的货架空了。", "subtle"));
      return;
    }
    const picked = items.find((it: any) => it.id === pendingBuy) || null;
    if (pendingBuy && !picked) pendingBuy = null;

    const grid = el("div", "", "item-grid");
    for (const it of items) {
      const card = el("button", "", "item-card") as HTMLButtonElement;
      card.type = "button";
      paintTier(card, it.tier);
      // 用户 m07819：「不要显示待确认，没有学会的都显示未学会」
      // ⇒ 技能书/配方这两种会「学会」的货，标签只分已学会 / 未学会；
      //   其余（素材、成品、种子、鱼苗）本来就没有学会这回事，只保留「已买」。
      const learnable = it.kind === "skill" || it.kind === "recipe";
      const learned = learnable && !!it.learned;
      const affordable = w.workshop.gold >= it.price && !it.bought && !learned;
      if (it.bought || learned) card.classList.add("unaffordable");
      if (it.id === pendingBuy) card.classList.add("pending");
      card.append(
        image(it.icon, it.label),
        el("span", it.label),
        priceTag(it, KIND_LABEL[it.kind] || "货品"),
      );
      if (learnable) card.append(el("em", learned ? "已学会" : "未学会", learned ? "market-tag cold" : "market-tag"));
      else if (it.bought) card.append(el("em", "已买", "market-tag cold"));
      card.title = it.desc || "";
      card.onclick = async () => {
        if (learned) {
          notice("这个已经学会了，买回去也是重复的。");
          return;
        }
        if (it.bought) {
          notice("这件今天买过了，明天再来。");
          return;
        }
        if (!affordable) {
          notice(`金币不够，要 ${it.price} 枚。`);
          return;
        }
        // 只选中，不扣钱
        pendingBuy = pendingBuy === it.id ? null : it.id;
        refresh();
      };
      grid.append(card);
    }
    body.append(grid);

    if (picked) {
      const row = el("div", "", "confirm-row");
      const back = el("button", "", "") as HTMLButtonElement;
      back.type = "button";
      back.textContent = "再想想";
      back.onclick = () => {
        pendingBuy = null;
        refresh();
      };
      const yes = el("button", "", "primary") as HTMLButtonElement;
      yes.type = "button";
      yes.textContent = `确认买下 · ¥${picked.price}`;
      yes.onclick = async () => {
        const id = picked.id;
        const label = picked.label;
        const price = picked.price;
        const ok = await command("buy_item", { itemId: id }, yes);
        if (ok) {
          pendingBuy = null;
          lastBought = `买了「${label}」，花了 ${price} 金币。`;
          notice(lastBought);
          refresh();
        }
      };
      row.append(back, yes);
      body.append(row);
      body.append(el("p", buySummary(picked), "subtle"));
    } else if (lastBought) {
      // 弹窗盖住了 #notice，所以成交结果也画在面板里，刷新后仍看得见
      body.append(el("p", lastBought, "shop-toast"));
    }

    body.append(
      el(
        "p",
        "买来的技能书当场学会；配方记进配方书；成品直接进储物箱。",
        "subtle",
      ),
    );
    // 小卖部也一样：金币和那句说明钉住，货架自己滚。
    const host = body.closest("dialog")?.querySelector("#panelBody");
    const head = body.children[0] as HTMLElement | undefined;
    if (host && head) {
      const fixed = document.createElement("div");
      fixed.className = "stick-fixed";
      const scroll = document.createElement("div");
      scroll.className = "stick-scroll";
      fixed.append(head);
      for (const node of Array.from(body.children)) if (node !== head) scroll.append(node);
      body.append(fixed, scroll);
      host.classList.add("stick-mode");
    }
  }

  // ── 配方小铺（用户 m12773）──────────────────────────
  // 「湖畔工坊不是炼金工房，你就当成一个小店，有炼金配方可以买」
  // 卡片 / 选中 / 确认两步照抄小卖部（玩家已认这套操作），
  // 区别只有三处：货单来自 w.workshop.recipeShop、只摆配方、
  // 买入走 buy_recipe 而不是 buy_item。
  function recipeShop(w: any) {
    body.append(goldLine(w));
    body.append(
      el(
        "p",
        "店里只卖配方，纸是现抄的，字还带墨味。每天换四张，同一张一天只卖一回。",
        "subtle",
      ),
    );
    const items: any[] = w.workshop.recipeShop || [];
    if (!items.length) {
      body.append(el("p", "今天的抄本卖完了，明天再来。", "subtle"));
      return;
    }
    const picked = items.find((it: any) => it.id === pendingBuy) || null;
    if (pendingBuy && !picked) pendingBuy = null;

    const grid = el("div", "", "item-grid");
    for (const it of items) {
      const card = el("button", "", "item-card") as HTMLButtonElement;
      card.type = "button";
      paintTier(card, it.tier);
      // 用户 m07369：「已经学会的不给再买，能看到买不了」⇒ 学会的卡照样画，灰掉标「已学会」。
      const learned = !!it.known;
      // 2026-12-23：《神秘的配方》是封着的卷，不算「未学会」，标签单独写。
      const sealed = !!(it.effect && it.effect.mystery);
      const affordable = w.workshop.gold >= it.price && !it.bought && !learned;
      if (it.bought || learned) card.classList.add("unaffordable");
      if (it.id === pendingBuy) card.classList.add("pending");
      card.append(
        image(it.icon, it.label),
        el("span", it.label),
        priceTag(it, "配方"),
      );
      if (learned) card.append(el("em", "已学会", "market-tag cold"));
      else if (sealed) card.append(el("em", "封着", "market-tag warm"));
      else card.append(el("em", "未学会", "market-tag"));
      card.title = it.desc || "";
      card.onclick = async () => {
        if (learned) {
          notice("这张已经学会了，买回去也是重复的。");
          return;
        }
        if (it.bought) {
          notice("这张今天买过了，明天再来。");
          return;
        }
        if (!affordable) {
          notice(`金币不够，要 ${it.price} 枚。`);
          return;
        }
        pendingBuy = pendingBuy === it.id ? null : it.id;
        refresh();
      };
      grid.append(card);
    }
    body.append(grid);

    if (picked) {
      const row = el("div", "", "confirm-row");
      const back = el("button", "", "") as HTMLButtonElement;
      back.type = "button";
      back.textContent = "再想想";
      back.onclick = () => {
        pendingBuy = null;
        refresh();
      };
      const yes = el("button", "", "primary") as HTMLButtonElement;
      yes.type = "button";
      yes.textContent = `确认买下 · ¥${picked.price}`;
      yes.onclick = async () => {
        const id = picked.id;
        const label = picked.label;
        const price = picked.price;
        const ok = await command("buy_recipe", { itemId: id }, yes);
        if (ok) {
          pendingBuy = null;
          lastBought = picked.effect && picked.effect.mystery
            ? `买下「${label}」，花了 ${price} 金币。去「委托 → 日常」里拆开看是什么。`
            : `买下「${label}」，花了 ${price} 金币。`;
          notice(lastBought);
          refresh();
        }
      };
      row.append(back, yes);
      body.append(row);
      body.append(el("p", buySummary(picked), "subtle"));
    } else if (lastBought) {
      body.append(el("p", lastBought, "shop-toast"));
    }

    body.append(el("p", "买下的配方当场记进配方书，回去就能开锅。", "subtle"));
    splitPanelScroll(body, ".gold-line");
  }

  // ── 铁匠铺（用户 m05892）────────────────────────────
  // 「熔炉工房进去怎么变成炼金工房了，这个是铁匠铺，你可以买金属类的配方
  //   或者是金属素材，铁质工具，金属武器等（非魔法武器）」
  // ⇒ 界面照抄配方小铺那套（卡片 + 选中 + 确认），货单来自 w.workshop.smith
  //   （服务端 smithFor 只挑金属货），买入走 smith_buy。
  // 和小卖部/小铺的差别只有一处：货单里有「配方」也有「成品」，
  // 所以卡片上的标签要按 kind 分开 —— 配方分已学会/未学会，成品分已买/没买。
  function smithShop(w: any) {
    body.append(goldLine(w));
    body.append(
      el(
        "p",
        "炉子是人家的，柜上只摆金属货：料、配方、几把趁手的家什。魔法的东西这儿不做。",
        "subtle",
      ),
    );
    const items: any[] = w.workshop.smith || [];
    if (!items.length) {
      body.append(el("p", "今天柜上空了，明天再来。", "subtle"));
      return;
    }
    const picked = items.find((it: any) => it.id === pendingBuy) || null;
    if (pendingBuy && !picked) pendingBuy = null;

    const grid = el("div", "", "item-grid wide-cards");
    for (const it of items) {
      const card = el("button", "", "item-card") as HTMLButtonElement;
      card.type = "button";
      paintTier(card, it.tier);
      const learnable = it.kind === "recipe";
      const learned = learnable && !!it.known;
      const affordable = w.workshop.gold >= it.price && !it.bought && !learned;
      if (it.bought || learned) card.classList.add("unaffordable");
      if (it.id === pendingBuy) card.classList.add("pending");
      card.append(
        image(it.icon, it.label),
        el("span", it.label),
        priceTag(it, KIND_LABEL[it.kind] || "货品"),
      );
      if (learnable)
        card.append(
          el("em", learned ? "已学会" : "未学会", learned ? "market-tag cold" : "market-tag"),
        );
      else if (it.bought) card.append(el("em", "已买", "market-tag cold"));
      card.title = it.desc || "";
      card.onclick = async () => {
        if (learned) {
          notice("这张已经学会了，买回去也是重复的。");
          return;
        }
        if (it.bought) {
          notice("这件今天买过了，明天再来。");
          return;
        }
        if (!affordable) {
          notice(`金币不够，要 ${it.price} 枚。`);
          return;
        }
        pendingBuy = pendingBuy === it.id ? null : it.id;
        refresh();
      };
      grid.append(card);
    }
    body.append(grid);

    if (picked) {
      const row = el("div", "", "confirm-row");
      const back = el("button", "", "") as HTMLButtonElement;
      back.type = "button";
      back.textContent = "再想想";
      back.onclick = () => {
        pendingBuy = null;
        refresh();
      };
      const yes = el("button", "", "primary") as HTMLButtonElement;
      yes.type = "button";
      yes.textContent = `确认买下 · ¥${picked.price}`;
      yes.onclick = async () => {
        const id = picked.id;
        const label = picked.label;
        const price = picked.price;
        const ok = await command("smith_buy", { itemId: id }, yes);
        if (ok) {
          pendingBuy = null;
          lastBought = `买下「${label}」，花了 ${price} 金币。`;
          notice(lastBought);
          refresh();
        }
      };
      row.append(back, yes);
      body.append(row);
      body.append(el("p", buySummary(picked), "subtle"));
    } else if (lastBought) {
      body.append(el("p", lastBought, "shop-toast"));
    }

    body.append(
      el("p", "配方当场记进配方书；料进储物箱；工具和兵器直接进储物箱，要去装备页穿上才生效。", "subtle"),
    );
    // 用户 m05892 要「金属武器（非魔法武器）」，但数据侧纯物理的金属兵器最低是二阶
    // （骨匕/铜短剑/铁木长剑都 t2），一阶玩家推开门会发现柜上没兵器 —— 与其让他以为坏了，
    // 不如明说还差几级。
    const handAvailable = items.some(
      (it: any) => it.kind === "gear" && (it.effect?.slot || "") === "hand",
    );
    if (!handAvailable) {
      body.append(
        el("p", "柜上今天没有趁手的兵器——打铁的活儿要炼金二阶才接得上。", "subtle"),
      );
    }
    splitPanelScroll(body, ".gold-line");
  }

  // ── 集市摊子（用户 m20910）──────────────────────────
  // 「集市也可以买卖东西，类似进入工会的界面，你可以复用工会界面，只有店铺的菜单，
  //   东西随机（素材居多），不要和工会重复就行了」
  // ⇒ 界面照抄小卖部那套（卡片 + 选中 + 确认），货单来自 w.workshop.stall
  //   （服务端 stallFor 已经先扣掉公会当天卖的那批，所以两边不撞），
  //   买入走 stall_buy 而不是 buy_item。
  function stall(w: any) {
    const head = el("div", "", "quest-head");
    head.append(goldLine(w));
    head.append(
      el(
        "p",
        `${w?.city?.name || "这一带"}的集市。摊子上多是素材，偶尔有现成的药和杂货；一天一批，卖完就收。`,
        "subtle",
      ),
    );
    body.append(head);

    const items: any[] = w.workshop.stall || [];
    if (!items.length) {
      body.append(el("p", "今天集上没什么可买的，明天再来看看吧。", "subtle"));
      return;
    }
    const picked = items.find((it: any) => it.id === pendingBuy) || null;
    if (pendingBuy && !picked) pendingBuy = null;

    const grid = el("div", "", "item-grid");
    for (const it of items) {
      const card = el("button", "", "item-card") as HTMLButtonElement;
      card.type = "button";
      paintTier(card, it.tier);
      const affordable = w.workshop.gold >= it.price && !it.bought;
      if (it.bought) card.classList.add("unaffordable");
      if (it.id === pendingBuy) card.classList.add("pending");
      // 用户 m03217「集市也打折」：后端 stallFor 早就在写 origPrice/price/discount 了，
      // 但这里一直自己拼「品类 · ¥原价」，折扣字段全白算（2026-11-19 修）。
      // 统一走 priceTag，和小卖部 / 配方小铺同一个口径。
      card.append(image(it.icon, it.label), el("span", it.label), priceTag(it, KIND_LABEL[it.kind] || "货品"));
      // 素材是一把一把卖的，得写清几件，不然「4 件 = 这个价」看不出来。
      if (it.kind === "material" && it.count > 1) {
        card.append(el("small", `一包 ${it.count} 件`, "stall-count"));
      }
      // 用户 m07819：集上只有素材和杂货，没有「学会」这回事，标签只留「已买」。
      if (it.bought) card.append(el("em", "已买", "market-tag cold"));
      card.title = it.desc || "";
      card.onclick = async () => {
        if (it.bought) {
          notice("这件今天从集上买过了，明天再来。");
          return;
        }
        if (!affordable) {
          notice(`金币不够，要 ${it.price} 枚。`);
          return;
        }
        pendingBuy = pendingBuy === it.id ? null : it.id;
        refresh();
      };
      grid.append(card);
    }
    body.append(grid);

    if (picked) {
      const row = el("div", "", "confirm-row");
      const back = el("button", "", "") as HTMLButtonElement;
      back.type = "button";
      back.textContent = "再想想";
      back.onclick = () => {
        pendingBuy = null;
        refresh();
      };
      const yes = el("button", "", "primary") as HTMLButtonElement;
      yes.type = "button";
      yes.textContent = `确认买下 · ¥${picked.price}`;
      yes.onclick = async () => {
        const id = picked.id;
        const label = picked.label;
        const price = picked.price;
        if (await command("stall_buy", { itemId: id }, yes)) {
          pendingBuy = null;
          lastBought = `买了「${label}」，花了 ${price} 金币。`;
          notice(lastBought);
          refresh();
        }
      };
      row.append(back, yes);
      body.append(row);
      // 折扣摘要也统一走 buySummary：打折时要能看出原价、现价、省了多少。
      body.append(el("p", buySummary(picked), "subtle"));
    } else if (lastBought) {
      body.append(el("p", lastBought, "shop-toast"));
    }

    body.append(
      el(
        "p",
        "素材直接进储物箱；现成的药和杂货进储物箱。这里的东西和公会小卖部不重复。",
        "subtle",
      ),
    );
    splitPanelScroll(body, ".quest-head");
  }

  // ── 柜台：卖东西（不用先上架）────────────────────────
  // 集市复用这一页（用户 m20910「复用工会界面」），但文案不能还叫「柜台」——
  // 站在摊子前听说「柜台按行情收货」很出戏，按当前是哪个 spot 换一句。
  function sell(w: any) {
    body.append(goldLine(w));
    body.append(
      el(
        "p",
        spot === "market_sell"
          ? "路边摊按今天的行情收货，不用先摆出来。穿在身上的东西卖不了。"
          : "柜台按今天的行情收货，不用先摆出来。穿在身上的东西卖不了。",
        "subtle",
      ),
    );
    const allGoods: any[] = (w.workshop.goods || []).filter((g: any) => !g.equipped);
    // 2026-12-03 用户：任务/成就给的限定件不能卖（四叶草部件那种），柜台直接不列出来。
    // 2026-12-27 用户拍板：中间产物（金属锭 / 共享部件 / 飞艇件）也不能卖，同样不列出来。
    const goods: any[] = allGoods.filter((g: any) => !g.noSell);
    const hidden = allGoods.length - goods.length;
    if (!goods.length) {
      body.append(
        el(
          "p",
          hidden
            ? `没有能卖的东西。柜里那 ${hidden} 件是任务/成就限定或中间产物，不能卖。`
            : "没有能卖的东西。去炼金锅做点出来吧。",
          "subtle",
        ),
      );
      return;
    }
    if (hidden)
      body.append(el("p", `另有 ${hidden} 件是任务/成就限定或中间产物，不能卖，就不列在这里了。`, "subtle"));
    for (const g of goods) {
      const row = el("div", "", "slot-row");
      const info = el("div", "", "slot-body");
      info.append(el("div", g.label));
      const bit = [`${g.qualityLabel} · 值 ${g.value}`];
      if (g.price != null) bit.push("上架标价 ¥" + g.price);
      info.append(el("small", bit.join(" · "), "subtle"));
      const thumb = image(g.icon, g.label);
      thumb.className = "slot-thumb";
      row.append(thumb, info);
      const btn = el("button", "卖掉") as HTMLButtonElement;
      btn.type = "button";
      btn.onclick = async () => {
        if (await command("sell_direct", { uid: g.uid }, btn)) {
          const last = (world()?.workshop?.sales || [])[0];
          notice(last ? `卖掉「${last.label}」，${last.price} 金币到手。` : "卖掉了。");
          refresh();
        }
      };
      row.append(btn);
      body.append(row);
    }

    const sales: any[] = w.workshop.sales || [];
    if (sales.length) {
      body.append(section("最近卖出"));
      for (const s of sales.slice(0, 6)) {
        const row = el("div", "", "sale-row");
        row.append(
          el("span", s.label),
          el("span", "+" + s.price + " 金币", "subtle"),
        );
        body.append(row);
      }
    }
    // 用户 m02274：柜台也一样，金币和说明钉住，货单自己滚。
    splitPanelScroll(body, ".gold-line");
  }

  return {
    show(next: string) {
      if (next !== spot) {
        pendingBuy = null; // 换面板就取消没确认的购买
        lastBought = null;
      }
      // 从菜单重新打开「成就」时回到「成就」页签（横幅跳转走 showTitles）
      if (next === "ach") {
        achPageTab = "ach";
        titleHighlight = "";
      }
      spot = next;
      refresh();
    },
    /** 外部（顶部称号横幅）跳转：打开成就页的「称号」页签并高亮某张卡 */
    showTitles(id = "") {
      if (spot !== "ach") {
        pendingBuy = null;
        lastBought = null;
      }
      spot = "ach";
      achPageTab = "titles";
      titleHighlight = id || "";
      titleCatFilter = "";
      refresh();
    },
    refresh,
  };
}
