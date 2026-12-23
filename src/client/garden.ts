// 后花园（用户 m13588）：12 块地（2026-12-17 从 6 翻倍），种草药，到时间成熟，收进储物箱。
// 种子不进炼金素材箱，单独一份存货 —— 所以这面板只画 garden 的数据。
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
export function leftText(ms: number) {
  if (ms <= 0) return "好了";
  const min = Math.ceil(ms / 60000);
  if (min < 60) return `${min} 分钟`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} 小时 ${m} 分` : `${h} 小时`;
}

export function createGardenUI(deps: Deps) {
  const { open, body, command, notice, world } = deps;
  // 选中要种的种子（点「种下」用它）；null = 还没选
  let picking: string | null = null;

  function refresh(title = "后花园") {
    open(title);
    render();
  }

  function render() {
    const g = world()?.garden;
    if (!g) {
      body.append(el("p", "后花园暂时打不开。", "subtle"));
      return;
    }

    // 场景图 + 说明 + 12 块地（用户 m08885）：
    // 图在左半边、说明压在图的下面；右边放种植位；种子挪到最下面。
    // 顶部这一整块是 sticky 的，只有下面的种子区跟着滚。
    const head = el("div", "", "yard-head");
    const top = el("div", "", "yard-top");

    const leftCol = el("div", "", "yard-left");
    leftCol.append(img("/assets/yard-herb.webp", "后院的草药园", "yard-banner"));

    const ready = g.readyCount || 0;
    leftCol.append(
      el(
        "p",
        ready
          ? `有 ${ready} 块地可以收了。`
          : `${g.emptyCount || 0} 块地空着，种子在最下面挑。`,
        "subtle",
      ),
    );
    // 说明下面再压一行「哪块地长着什么」，右边留给地，这里空着太可惜。
    const growing = (g.plots || []).filter((x: any) => !x.empty);
    if (growing.length) {
      const list = el("p", "", "yard-growing");
      list.textContent =
        "长着：" +
        growing
          .map(
            (x: any) =>
              `第${x.index + 1}块 ${x.cropLabel}` +
              (x.ready ? "（能收了）" : `（还有 ${leftText(x.leftMs)}）`),
          )
          .join("、");
      leftCol.append(list);
    }

    // ── 右边：12 块地 ──
    const rightCol = el("div", "", "yard-right");
    const grid = el("div", "", "plot-grid");
    for (const p of g.plots || []) {
      const cell = el("div", "", "plot" + (p.ready ? " is-ready" : "") + (p.empty ? " is-empty" : ""));
      const idx = el("span", `第 ${p.index + 1} 块`, "plot-no");
      cell.append(idx);

      if (p.empty) {
        cell.append(el("p", "空着", "plot-empty"));
      } else {
        if (p.icon) cell.append(img(p.icon, p.cropLabel || "", "plot-icon"));
        cell.append(el("strong", p.cropLabel || p.crop || ""));
        cell.append(
          el(
            "small",
            p.ready ? "可以收了" : `还要 ${leftText(p.leftMs)}`,
            p.ready ? "plot-ready" : "subtle",
          ),
        );
      }

      const btn = el("button", "", p.ready ? "primary" : "") as HTMLButtonElement;
      btn.type = "button";
      if (p.ready) {
        btn.textContent = "收";
        btn.onclick = async () => {
          btn.disabled = true;
          const ok = await command("garden_harvest", { plot: p.index }, btn);
          if (ok) {
            notice(`收了「${p.cropLabel}」，放到储物箱了。`);
            refresh();
          } else btn.disabled = false;
        };
      } else if (p.empty) {
        // 空地：点了就用当前选中的种子种下（没选种子就不让点）
        btn.textContent = "种下";
        btn.disabled = !picking;
        btn.onclick = async () => {
          if (!picking) return;
          // 先把种子信息抓住：种完之后这一包可能正好用完，
          // 从 world 里再查就已经找不到它了（提示会变成「种子 ? 小时」）。
          const pickedId = picking;
          const s = (world()?.garden?.seeds || []).find((x: any) => x.id === pickedId);
          btn.disabled = true;
          const ok = await command("garden_plant", { seedId: pickedId, plot: p.index }, btn);
          if (ok) {
            // 2026-12-01 用户 m04241「不存在的不要显示出来」：拿不到种子信息时
            // 以前会印「种子 ? 小时后能收」—— 那两个问号是纯粹的乱码感，改成只说种下了。
            notice(
              s?.hours != null
                ? `种下「${s.label}」，${s.hours} 小时后能收。`
                : "种下了。",
            );
            refresh();
          } else btn.disabled = false;
        };
      } else {
        btn.textContent = "长着呢";
        btn.disabled = true;
      }
      cell.append(btn);
      grid.append(cell);
    }
    rightCol.append(grid);

    // 一键全种（2026-12-23 鱼鱼反馈：12 块地只能一块一块种，手点十几次太累）
    const seedPacks = (g.seeds || []).reduce((n: number, s: any) => n + (s.count || 0), 0);
    const emptyCount = g.emptyCount || 0;
    const plantAllRow = el("div", "", "confirm-row");
    const plantAll = el("button", "", "primary") as HTMLButtonElement;
    plantAll.type = "button";
    plantAll.textContent =
      seedPacks && emptyCount
        ? `一键全种（${Math.min(seedPacks, emptyCount)} 株）`
        : seedPacks
          ? "地都种满了"
          : "没有种子了";
    plantAll.disabled = !(seedPacks && emptyCount);
    plantAll.onclick = async () => {
      plantAll.disabled = true;
      const ok = await command("garden_plant_all", {}, plantAll);
      if (ok) {
        notice("能种的都种下了。");
        refresh();
      } else plantAll.disabled = false;
    };
    plantAllRow.append(plantAll);
    rightCol.append(plantAllRow);

    const row = el("div", "", "confirm-row");
    const all = el("button", "", "primary") as HTMLButtonElement;
    all.type = "button";
    all.textContent = ready ? `全收（${ready} 块）` : "还没有熟的";
    all.disabled = !ready;
    all.onclick = async () => {
      all.disabled = true;
      const ok = await command("garden_harvest_all", {}, all);
      if (ok) {
        notice("收好了，都堆到储物箱里了。");
        refresh();
      } else all.disabled = false;
    };
    row.append(all);
    rightCol.append(row);

    top.append(leftCol, rightCol);
    head.append(top);
    body.append(head);

    // ── 种子 ──
    body.append(el("p", "种子", "subtle"));
    const seeds = g.seeds || [];
    if (!seeds.length) {
      body.append(
        el("p", "没有种子了。小卖部偶尔会有，委托报酬和城里的热闹也可能给。", "subtle"),
      );
    } else {
      const sgrid = el("div", "", "item-grid");
      for (const s of seeds) {
        const card = el(
          "button",
          "",
          "item-card seed-card" + (picking === s.id ? " is-picked" : ""),
        ) as HTMLButtonElement;
        card.type = "button";
        if (s.icon) card.append(img(s.icon, s.label));
        card.append(
          el("span", `${s.label} ×${s.count}`),
          el("small", `${s.cropLabel} · ${s.hours} 小时`),
        );
        card.onclick = () => {
          picking = picking === s.id ? null : s.id;
          render();
        };
        sgrid.append(card);
      }
      body.append(sgrid);
    }
    // 这一页不加钉顶：场景图 + 12 块地本来就占了 430px，再钉住会把种子区
    // 压到只剩 120px（2026-11-10 实测），整页滚反而看得舒服。用户只要求
    // 卡片高度固定（.plot min-height + grid-auto-rows 已做）。
  }

  // 点「种下」时需要先选种子：把 pickedSeed 暴露给外部按钮用
  function plantAt(plotIndex: number, seedId: string, btn: HTMLButtonElement) {
    return command("garden_plant", { seedId, plot: plotIndex }, btn);
  }

  return {
    open() {
      // 默认选中第一种种子（没有就 null），省得每次都要先点一下
      picking = (world()?.garden?.seeds || [])[0]?.id || null;
      refresh();
    },
    render,
    plantAt,
    get picking() {
      return picking;
    },
  };
}
