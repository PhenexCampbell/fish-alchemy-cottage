// 鱼池（用户 m00703 第 11 条）：和草药园并排的另一块后院功能，4 个池子（2026-12-17 从 2 翻倍）。
// 结构和后花园一模一样：挑鱼苗 → 放进池子 → 到点捞上来进储物箱。
// 数据来自 world().pond（后端 game/src/core/fishpond.mjs），不进炼金素材箱。
type Deps = {
  open: (title: string) => number;
  body: HTMLElement;
  command: (type: string, args: any, button?: HTMLButtonElement) => Promise<boolean>;
  notice: (text: string) => void;
  world: () => any;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = "", cls = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

function img(src: string, alt: string, cls = "") {
  const node = document.createElement("img");
  node.src = src;
  node.alt = alt;
  node.draggable = false;
  if (cls) node.className = cls;
  return node;
}

// 剩余时间写成人话：2 小时 15 分 / 9 分钟 / 好了
function leftText(ms: number) {
  if (ms <= 0) return "好了";
  const min = Math.ceil(ms / 60000);
  if (min < 60) return `${min} 分钟`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} 小时 ${m} 分` : `${h} 小时`;
}

export function createPondUI(deps: Deps) {
  const { open, body, command, notice, world } = deps;
  // 选中要放的鱼苗（点「放养」用它）；null = 还没选
  let picking: string | null = null;

  function refresh(title = "鱼池") {
    open(title);
    render();
  }

  function render() {
    const p = world()?.pond;
    if (!p) {
      body.append(el("p", "鱼池暂时打不开。", "subtle"));
      return;
    }

    // 场景图 + 说明 + 2 个池子（用户 m08885，和后花园同一套版式）：
    // 图在左、说明压在图的下面；右边放养殖位；鱼苗挪到最下面。
    // 顶部这一整块是 sticky 的，只有下面的鱼苗区跟着滚。
    const head = el("div", "", "yard-head");
    const top = el("div", "", "yard-top");

    const leftCol = el("div", "", "yard-left");
    leftCol.append(img("/assets/yard-pond.webp", "后院的鱼池", "yard-banner"));

    const ready = p.readyCount || 0;
    leftCol.append(
      el(
        "p",
        ready
          ? `有 ${ready} 个池子可以捞了。`
          : `${p.emptyCount || 0} 个池子空着，鱼苗在最下面挑。`,
        "subtle",
      ),
    );
    const grown = (p.slots || []).filter((x: any) => !x.empty);
    if (grown.length) {
      const list = el("p", "", "yard-growing");
      list.textContent =
        "养着：" +
        grown
          .map(
            (x: any) =>
              `第${x.index + 1}池 ${x.fishLabel}` +
              (x.ready ? "（能捞了）" : `（还有 ${leftText(x.leftMs)}）`),
          )
          .join("、");
      leftCol.append(list);
    }

    // ── 右边：4 个池子 ──
    const rightCol = el("div", "", "yard-right");
    // 4 个池子也按两列排（2026-12-17 翻倍后仍是 2 列 2 行）。
    const grid = el("div", "", "plot-grid is-pair");
    for (const s of p.slots || []) {
      const cell = el(
        "div",
        "",
        "plot" + (s.ready ? " is-ready" : "") + (s.empty ? " is-empty" : ""),
      );
      cell.append(el("span", `第 ${s.index + 1} 池`, "plot-no"));

      if (s.empty) {
        cell.append(el("p", "空着", "plot-empty"));
      } else {
        if (s.icon) cell.append(img(s.icon, s.fishLabel || "", "plot-icon"));
        cell.append(el("strong", s.fishLabel || s.fish || ""));
        cell.append(
          el(
            "small",
            s.ready ? "可以捞了" : `还要 ${leftText(s.leftMs)}`,
            s.ready ? "plot-ready" : "subtle",
          ),
        );
      }

      const btn = el("button", "", s.ready ? "primary" : "") as HTMLButtonElement;
      btn.type = "button";
      if (s.ready) {
        btn.textContent = "捞";
        btn.onclick = async () => {
          btn.disabled = true;
          const ok = await command("pond_harvest", { slot: s.index }, btn);
          if (ok) {
            notice(`捞上「${s.fishLabel}」，放到储物箱了。`);
            refresh();
          } else btn.disabled = false;
        };
      } else if (s.empty) {
        btn.textContent = "放养";
        btn.disabled = !picking;
        btn.onclick = async () => {
          if (!picking) return;
          // 先把鱼苗信息抓住：放完之后这包可能正好用完，
          // 从 world 里再查就已经找不到它了。
          const pickedId = picking;
          const f = (world()?.pond?.fries || []).find((x: any) => x.id === pickedId);
          btn.disabled = true;
          const ok = await command("pond_stock", { fryId: pickedId, slot: s.index }, btn);
          if (ok) {
            // 2026-12-01 用户 m04241：同上，「鱼苗 ? 小时」不再出现。
            notice(
              f?.hours != null
                ? `放养「${f.label}」，${f.hours} 小时后能捞。`
                : "放养了。",
            );
            refresh();
          } else btn.disabled = false;
        };
      } else {
        btn.textContent = "游着呢";
        btn.disabled = true;
      }
      cell.append(btn);
      grid.append(cell);
    }
    rightCol.append(grid);

    // 一键全放苗（2026-12-23 鱼鱼反馈：一池一池放太累）
    const fryPacks = (p.fries || []).reduce((n: number, f: any) => n + (f.count || 0), 0);
    const emptyCount = p.emptyCount || 0;
    const stockAllRow = el("div", "", "confirm-row");
    const stockAll = el("button", "", "primary") as HTMLButtonElement;
    stockAll.type = "button";
    stockAll.textContent =
      fryPacks && emptyCount
        ? `一键全放（${Math.min(fryPacks, emptyCount)} 池）`
        : fryPacks
          ? "池子都放满了"
          : "没有鱼苗了";
    stockAll.disabled = !(fryPacks && emptyCount);
    stockAll.onclick = async () => {
      stockAll.disabled = true;
      const ok = await command("pond_stock_all", {}, stockAll);
      if (ok) {
        notice("能放的都放上了。");
        refresh();
      } else stockAll.disabled = false;
    };
    stockAllRow.append(stockAll);
    rightCol.append(stockAllRow);

    const row = el("div", "", "confirm-row");
    const all = el("button", "", "primary") as HTMLButtonElement;
    all.type = "button";
    all.textContent = ready ? `全捞（${ready} 池）` : "还没有能捞的";
    all.disabled = !ready;
    all.onclick = async () => {
      all.disabled = true;
      const ok = await command("pond_harvest_all", {}, all);
      if (ok) {
        notice("捞好了，都堆到储物箱里了。");
        refresh();
      } else all.disabled = false;
    };
    row.append(all);
    rightCol.append(row);

    top.append(leftCol, rightCol);
    head.append(top);
    body.append(head);

    // ── 鱼苗 ──
    body.append(el("p", "鱼苗", "subtle"));
    const fries = p.fries || [];
    if (!fries.length) {
      body.append(el("p", "没有鱼苗了。小卖部偶尔会有。", "subtle"));
    } else {
      const fgrid = el("div", "", "item-grid");
      for (const f of fries) {
        const card = el(
          "button",
          "",
          "item-card seed-card" + (picking === f.id ? " is-picked" : ""),
        ) as HTMLButtonElement;
        card.type = "button";
        if (f.icon) card.append(img(f.icon, f.label));
        card.append(
          el("span", `${f.label} ×${f.count}`),
          el("small", `${f.fishLabel} · ${f.hours} 小时`),
        );
        card.onclick = () => {
          picking = picking === f.id ? null : f.id;
          render();
        };
        fgrid.append(card);
      }
      body.append(fgrid);
    }
    // 和后花园保持一致：这一页不加钉顶（场景图 + 2 个池子本来就占一半高度），
    // 整页滚更好读；用户只要求池子卡片高度固定（.plot min-height 已做）。
  }

  return {
    open() {
      // 默认选中第一种鱼苗（没有就 null），省得每次都要先点一下
      picking = (world()?.pond?.fries || [])[0]?.id || null;
      refresh();
    },
    render,
    get picking() {
      return picking;
    },
  };
}
