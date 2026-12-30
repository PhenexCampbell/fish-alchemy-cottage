// 飞空艇（2026-12-30 拍板 1A~5A）：静态侧视剖面总图 + 百分比热区 + 小房间功能面板。
// 与城区同一套交互：点热区看介绍与操作按钮；纯景观位只有介绍 + 「去逛逛」（每天一次小故事）。

type Deps = {
  open: (title: string) => number;
  body: HTMLElement;
  command: (type: string, args: any, button?: HTMLButtonElement) => Promise<boolean>;
  notice: (text: string) => void;
  world: () => any;
  workshopUI: { show: (name: string) => void; cookInn: () => void };
  gardenOpen: () => void;
  pondOpen: () => void;
  openRegion: () => void;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = "", cls = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

function fmtLeft(ms: number) {
  const m = Math.max(1, Math.ceil((ms || 0) / 60000));
  return m < 60 ? `${m} 分钟` : `${Math.floor(m / 60)} 小时 ${m % 60 ? (m % 60) + " 分" : ""}`;
}

export function createAirshipUI(deps: Deps) {
  const { open, body, command, notice, world, workshopUI, gardenOpen, pondOpen, openRegion } = deps;
  let pickedTarget = "";

  function snap() {
    return (world() as any)?.airship || null;
  }

  function syncScene() {
    const a = snap();
    const label = document.getElementById("airshipTitleLabel");
    if (label) {
      const rawDest = a?.trip?.label || a?.trip?.target || "目的地";
      const cleanDest = String(rawDest).replace(/^飞往/, "");
      label.textContent = a?.flying
        ? `飞空艇 · 飞往 ${cleanDest}（剩 ${fmtLeft(a?.trip?.leftMs || 0)}）`
        : `飞空艇 · 停靠 ${a?.baseLabel || "港口"}`;
    }
    const frame = document.querySelector("#airship .airship-map-wrap") as HTMLElement | null;
    if (!frame || !a) return;
    // 用服务端快照 places（含用户在城区编辑器里保存的最新热区）动态铺热区
    frame.querySelectorAll(".airship-pin").forEach((n) => n.remove());
    for (const p of a.places || []) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "hotspot airship-pin" + (p.kind === "sight" ? " is-sight" : "");
      b.style.left = `${p.x}%`;
      b.style.top = `${p.y}%`;
      b.style.width = `${p.w}%`;
      b.style.height = `${p.h}%`;
      b.dataset.spot = p.id;
      const sp = el("span", p.label);
      b.append(sp);
      b.onclick = () => openSpot(p.id);
      frame.append(b);
    }
  }

  function openSpot(id: string) {
    const a = snap();
    const p = (a?.places || []).find((x: any) => x.id === id);
    if (!p) return;
    if (p.kind === "sight") {
      open(p.label);
      body.append(el("p", p.desc, "airship-desc"));
      const st = a?.strollNotes?.[p.id];
      const row = el("div", "", "confirm-row place-actions");
      const go = el("button", st ? "今天已经看过了" : "去逛逛", "primary") as HTMLButtonElement;
      go.type = "button";
      go.disabled = !!st;
      go.onclick = async () => {
        go.disabled = true;
        try {
          await command("airship_act", { act: "stroll", spotId: p.id }, go);
          openSpot(p.id);
        } finally { go.disabled = !!snap()?.strollNotes?.[p.id]; }
      };
      row.append(go);
      body.append(row);
      renderLastNote(p.id);
      return;
    }

    open(`${p.label}`);
    const bannerMap: Record<string, string> = {
      helm: "airship-helm",
      engine: "airship-engine",
      deck_front: "airship-deck",
      deck_back: "airship-deck",
      lookout: "airship-deck",
      greenhouse: "airship-greenhouse",
      cabin: "airship-cabin",
      library: "airship-cabin",
    };
    if (bannerMap[id]) {
      const im = document.createElement("img");
      im.src = `/assets/${bannerMap[id]}.webp`;
      im.alt = p.label;
      im.className = "airship-room-banner";
      im.loading = "lazy";
      body.append(im);
    }
    body.append(el("p", p.desc || "", "airship-desc"));
    const sub = el("p", p.spotDesc || "", "subtle");
    body.append(sub);

    // 航行状态提示
    if (a?.flying) {
      body.append(el("p", `船正在空中飞行（目的地：${String(a.trip?.label || "").replace(/^飞往/, "")}，剩余约 ${fmtLeft(a.trip?.leftMs || 0)}）。在船上照常能用舱内设施，但不能中途改目的地或下船。`, "airship-banner"));
    }

    if (id === "helm") return renderHelm(a);
    if (id === "greenhouse") return renderGreenhouse();
    if (id === "kitchen") return renderKitchen();
    if (id === "engine") return renderEngine(a);
    if (id === "dining") return renderDining();
    if (id === "cabin") return renderCabin();
    if (id === "deck_front" || id === "deck_back") return renderDeck(a, id === "deck_front");
    if (id === "lookout") return renderLookout(a);

    // 直接打开现有功能页的小房间
    const jump = el("div", "", "airship-btn-grid");
    const addBtn = (label: string, fn: () => void, primary = false) => {
      const b = el("button", label, primary ? "primary" : "") as HTMLButtonElement;
      b.type = "button";
      b.onclick = fn;
      jump.append(b);
    };
    if (id === "alchemy") {
      addBtn("点炼金大锅（开锅）", () => workshopUI.show("cauldron"), true);
      addBtn("配方架", () => workshopUI.show("drugshelf"));
      addBtn("储物箱取料", () => workshopUI.show("chest"));
    } else if (id === "cargo") {
      addBtn("打开储物箱", () => workshopUI.show("chest"), true);
      addBtn("随身背包", () => workshopUI.show("pack"));
      addBtn("素材图鉴", () => workshopUI.show("codex"));
    } else if (id === "library") {
      addBtn("查看配方与图鉴", () => workshopUI.show("codex"), true);
      addBtn("技能", () => workshopUI.show("train"));
      addBtn("天赋", () => workshopUI.show("talent"));
      addBtn("怪物图鉴", () => workshopUI.show("bestiary"));
    }
    body.append(jump);
  }

  function renderLastNote(id: string) {
    const a = snap();
    const rec = a?.strollNotes?.[id];
    if (rec) body.append(el("p", `上次的见闻：${rec.text}${rec.effectText ? "（" + rec.effectText + "）" : ""}`, "subtle"));
  }

  function renderHelm(a: any) {
    const box = el("div", "", "airship-panel");
    if (a?.flying) {
      box.append(el("p", `正在飞向 ${a.trip?.label || a.trip?.target}，大约还要 ${fmtLeft(a.trip?.leftMs || 0)}。航行途中不能改道，到港后自动停稳。`, "subtle"));
      body.append(box);
      return;
    }
    if (!a?.dockHere) {
      box.append(el("p", `当前位置（${a?.baseLabel || "这里"}）没有飞空艇码头。要飞去别的国家，得先回到本区域主城的码头。`, "subtle"));
    }
    box.append(el("p", "把海图铺在航图桌上，选一个目的地起航（自有飞空艇航程 45 分钟）：", "subtle"));
    const grid = el("div", "", "airship-btn-grid");
    // 目的地从 region 快照里的有码头城市读
    const portsSet = new Set<string>((((world() as any)?.inn?.airship?.ports || []) as any[]).map((p: any) => String(p.id || p)));
    const nations = (world() as any)?.region?.nations || [];
    const ports: Array<{ id: string; label: string }> = [];
    for (const n of nations) {
      for (const c of n.cities || []) {
        if (portsSet.has(String(c.id))) ports.push({ id: c.id, label: c.label || c.name || c.id });
      }
    }
    for (const c of ports) {
      if (c.id === a?.base) continue;
      const b = el("button", `飞往 ${c.label}`, "primary") as HTMLButtonElement;
      b.type = "button";
      b.disabled = !a?.dockHere || pickedTarget === c.id;
      b.onclick = async () => {
        pickedTarget = c.id;
        b.disabled = true;
        const ok = await command("travel_city", { city: c.id, airship: true }, b);
        pickedTarget = "";
        if (ok) {
          notice(`飞空艇起飞了，目的地 ${c.label}，舱内设施照常可用。`);
          closePanelToShip();
        }
      };
      grid.append(b);
    }
    box.append(grid);
    body.append(box);
  }

  function closePanelToShip() {
    const dlg = document.querySelector("dialog[open]") as HTMLDialogElement | null;
    if (dlg) dlg.close();
  }

  function renderGreenhouse() {
    const row = el("div", "", "airship-btn-grid");
    const g = el("button", "进草药园种地", "primary") as HTMLButtonElement;
    g.type = "button";
    g.onclick = () => gardenOpen();
    const p = el("button", "去养鱼池捞鱼", "primary") as HTMLButtonElement;
    p.type = "button";
    p.onclick = () => pondOpen();
    row.append(g, p);
    body.append(row);
  }

  function renderKitchen() {
    const w = world() as any;
    const stock = w?.stock || {};
    const labels: Record<string, string> = {};
    for (const it of (w?.fridge?.items || [])) labels[it.id] = it.label;
    const foodNames: Record<string, string> = { tomato: "番茄炒蛋", wings: "可乐鸡翅", pork: "小酥肉", soup: "紫菜蛋花汤", milk_tea: "奶茶", omelet_rice: "蛋包饭", curry_rice: "咖喱鸡饭", noodles: "番茄牛肉面", buns: "鲜肉小笼包", fried_rice: "扬州炒饭" };
    const have = Object.entries(stock).filter(([, n]: any) => Number(n) > 0);
    body.append(el("p", have.length ? `冰箱里现成存着 ${have.length} 种食物，点一下就能端去餐厅吃掉。` : "冰箱这会儿是空的。去城里补给后，回船上冰箱就能吃到。", "subtle"));
    const grid = el("div", "", "airship-btn-grid");
    for (const [id, n] of have) {
      const b = el("button", `${foodNames[id] || labels[id] || id} ×${n}（吃掉）`, "primary") as HTMLButtonElement;
      b.type = "button";
      b.onclick = async () => {
        const ok = await command("activity", { name: "eat", item: id }, b);
        if (ok) { notice("在船上吃了一份热乎的。"); openSpot("kitchen"); }
      };
      grid.append(b);
    }
    body.append(grid);
  }

  function renderEngine(a: any) {
    const box = el("div", "", "engine-parts");
    box.append(el("p", `魔钢部件安装进度：${a?.partsOk || 0} / 8。部件按炼制记录结算，卖掉成品也不会拆掉船上的设备。`, "subtle"));
    const list = el("div", "", "airship-btn-grid");
    for (const p of a?.parts || []) {
      const item = el("div", `${p.ok ? "✓ " : "○ "}${p.label}${p.ok ? "（已装好）" : "（未炼成）"}`, "part-chip" + (p.ok ? " is-ok" : ""));
      list.append(item);
    }
    box.append(list);
    const row = el("div", "", "confirm-row place-actions");
    const b = el("button", "检查一遍动力炉（精力+5，每天一次）", "primary") as HTMLButtonElement;
    b.type = "button";
    b.onclick = async () => { const ok = await command("airship_act", { act: "inspect_engine" }, b); if (ok) openSpot("engine"); };
    row.append(b);
    body.append(box, row);
  }

  function renderDining() {
    const row = el("div", "", "airship-btn-grid");
    const e = el("button", "吃顿正餐（饱食）", "primary") as HTMLButtonElement;
    e.type = "button";
    e.onclick = async () => { const ok = await command("activity", { name: "eat" }, e); if (ok) notice("在飞空艇上吃了顿热饭。"); };
    const t = el("button", "喝杯茶歇口气", "") as HTMLButtonElement;
    t.type = "button";
    t.onclick = async () => { const ok = await command("activity", { name: "tea" }, t); if (ok) notice("端着热茶看舷窗外的云，心情松快了一点。"); };
    row.append(e, t);
    body.append(row);
  }

  function renderCabin() {
    const row = el("div", "", "airship-btn-grid");
    const s = el("button", "上床睡一觉（精力+42）", "primary") as HTMLButtonElement;
    s.type = "button";
    s.onclick = async () => { const ok = await command("airship_act", { act: "sleep" }, s); if (ok) notice("在软和的被子里睡了一觉，精神好多了。"); };
    const g = el("button", "打开衣柜（装备配置）", "") as HTMLButtonElement;
    g.type = "button";
    g.onclick = () => workshopUI.show("gear");
    row.append(s, g);
    body.append(row);
  }

  function renderDeck(a: any, front: boolean) {
    const row = el("div", "", "airship-btn-grid");
    const r = el("button", "吹吹海风晒晒太阳（心情+5，每天一次）", "primary") as HTMLButtonElement;
    r.type = "button";
    r.onclick = async () => { const ok = await command("airship_act", { act: "deck_rest" }, r); if (ok) openSpot(front ? "deck_front" : "deck_back"); };
    row.append(r);
    if (!a?.flying && !a?.flyingNow && a?.baseLabel && !a?.trip) {
      if (a?.aboard) {
        const leave = el("button", `下船进港（回${a.baseLabel}）`, "") as HTMLButtonElement;
        leave.type = "button";
        leave.onclick = async () => { const ok = await command("airship_act", { act: "leave" }, leave); if (ok) { closePanelToShip(); notice("踏上了码头的石板路。"); } };
        row.append(leave);
      }
    }
    body.append(row);
  }

  function renderLookout(a: any) {
    const w = world() as any;
    const weather = w?.weather?.kind || "晴朗";
    const labels: Record<string, string> = { clear: "晴朗无云", rain: "落雨云团", snow: "风雪云层", thunder: "雷雨云团" };
    body.append(el("p", `从单筒望远镜里看出去：今天高空天气是「${labels[weather] || weather}」，脚下这条航线通畅。停靠港：${a?.baseLabel || "未知"}。`, "subtle"));
    const row = el("div", "", "airship-btn-grid");
    const b = el("button", "细看远处航标（心情+4，每天一次）", "primary") as HTMLButtonElement;
    b.type = "button";
    b.onclick = async () => { const ok = await command("airship_act", { act: "lookout" }, b); if (ok) openSpot("lookout"); };
    const mapBtn = el("button", "打开区域大地图看看航线", "") as HTMLButtonElement;
    mapBtn.type = "button";
    mapBtn.onclick = () => openRegion();
    row.append(b, mapBtn);
    body.append(row);
  }

  return {
    syncScene,
    openSpot,
  };
}
