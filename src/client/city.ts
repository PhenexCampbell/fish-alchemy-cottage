// 萨林城：点城池 → 弹说明 → 炼金工房/冒险者公会可直接进，其他地点触发当天随机事件。
import { sendShowcase } from "./showcase";
import { npcPortraitImg, showNpcDialog, type NpcDeps } from "./npc-cards";
// 本次指令结果（防 WS 更高 revision 包抢先后界面拿不到刚执行的对话）
let lastTalkText = "";
type Deps = {
  open: (title: string) => number;
  body: HTMLElement;
  command: (type: string, args: any, button?: HTMLButtonElement) => Promise<boolean>;
  notice: (text: string) => void;
  world: () => any;
  enter: (
    room:
      | "living"
      | "workshop"
      | "guild"
      | "inn"
      | "market"
      | "recipeshop"
      | "smith"
      | "harbor"
      | "principal"
      | "shipyard",
    placeId?: string,
  ) => void;
  // 旅社借锅炼金（用户 m03131「旅社可以炼金（需要带炼金套装）」）：
  // 直接跳到工房的炼金大锅，并让开火走「旅社的锅」那条限定。
  cookInn: () => void;
  // 回大地图（用户 m08051「加一个回大地图的按钮（回到城市附近那个图）」）：
  // 城内图的上一级就是这座城的「城外这一带」。要把城 id 一起传过去，
  // 否则会落回上一次翻到的那页（比如停在南方海角全境）。
  openRegion: (id?: string) => void;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = "", cls = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

// 真正有屋子可以进的 enter 值（用户 m16948「目前没有生效的地区就显示此区域尚未开放」）。
// 空港/码头这类 `enter` 还挂在设施数据上、但场景根本不存在的能力，以前点「进去」
// 会被 main.ts 的兜底分支吞成「去工房」，看着像按钮坏了。
// recipeshop（用户 m12773）：湖畔工坊只是间卖配方的店，不进工房场景，
// 但它是能点的，别被下面那条「尚未开放」拦掉。
// harbor（用户 m04420 第 3 条）：八座城各有一个 `kind:"port"` 的设施（萨林是
// 「飞空艇空港」，别的城是缆车/湖码头/水车磨房/海边绞盘/石阶码头/地底通道/吊篮渡口），
// 它们都是「出城去别处」的门。以前这些点一律灰掉，换城只能翻区域页的页签；
// 现在点它能进飞空艇面板，所以 harbor 得算「能进」。
// smith（用户 m05892）：熔炉工房/军需工坊那类「借别人炉子」的 craft 点，
// 现在是一间卖金属货的铺子。它和 recipeshop 一样是能点的店面，
// 但和 recipeshop 不同的是：自己城的那个也能进（用户就是住在月镜镇、
// 点月镜镇熔炉工房时发现进去变成自家大锅的）。
const READY_ENTER = new Set([
  // 2026-12-26：校长办公室（学园学分兑换 + 四叶草任务链接取）。
  "principal",
  // 2026-12-28：空港船坞（浮空群岛主线「云海造船」接/交 + 船坞工票兑料包）。
  "shipyard",
  "workshop",
  "guild",
  "inn",
  "market",
  "recipeshop",
  "smith",
  "harbor",
]);

// 领完事件后弹的那一句（用户 m02132）：看热闹不再是「看了一会儿热闹」，
// 要把那次的见闻和收获一起说出来；老存档没有 tale 时退回旧文案。
// 注意：要读**领完之后**的快照（world().city.events），一开始渲染时拿到的 ev 里还没有 tale。
function visitNotice(readWorld: () => any, placeId: string, fallback: any) {
  const all = ((readWorld()?.city as any)?.events || []) as any[];
  const now = all.find((x) => x.placeId === placeId) || fallback || {};
  if (now.kind === "item") return `${now.title}——东西拿到了。`;
  const tale = now.tale;
  if (tale?.text) {
    return tale.effectText ? `${tale.text}（收获：${tale.effectText}）` : tale.text;
  }
  return `${now.title}，看了一会儿热闹。`;
}

export function createCityUI(deps: Deps) {
  const { open, body, command, notice, world, enter, cookInn, openRegion } = deps;
  let picked: string | null = null;
  let district = "central";
  // 2027-01-02 用户 m02900：进萨林先看「主城总览大图」，点区域或下方卡片进入五个分区。
  let overviewMode = true;
  // 当前总览图上 5 个分区的热区（百分比 x/y/w/h，对着 overview 底图量过）
  const OVERVIEW_ZONES: Record<string, { x: number; y: number; w: number; h: number }> = {
    royal: { x: 5, y: 2, w: 43, h: 32 },
    central: { x: 44, y: 26, w: 24, h: 31 },
    market: { x: 27, y: 51, w: 40, h: 36 },
    harbor: { x: 66, y: 42, w: 27, h: 51 },
    island: { x: 80, y: 7, w: 19, h: 25 },
  };

  // 当前正在看哪座城的街区图（用户 m08323）：不传就是据点那座城。
  // 传了就是城外图上点进来的那座城 —— 原来不管点哪座城都拿 world.city，
  // 所以五座村镇看到的全是萨林的图。
  let viewing: string | null = null;
  // 用户 m04249 新加的三城（苔石镇 / 铁石城 / 巨木城）名字本身就带「城/镇」，
// 再统一拼一个「城」会变成「铁石城城」—— 带后缀的直接用，不带才补。
function cityTitle(name: string) {
  const n = name || "萨林";
  return /[城村镇港]$/.test(n) ? n : n + "城";
}

const resolve = (id?: string) => {
    const w = world();
    if (id && w?.cities?.[id]) {
      // 「是不是自家据点」只能问快照的 mine（= cid === base），不能因为
      // 「传了 id」就当成别城 —— 从城外图点进自家那座城也会带 id，
      // 那样连自己的工房和旅社都会变成灰按钮「得先搬到这儿」。
      const c = w.cities[id];
      const mine = !!c.mine || !!c.sandbox;
      // 用户 m19856：一天 2~3 桩事，快照里是 events 数组（event 保留为第一桩）。
      const evs = (w.city?.events || (w.city?.event ? [w.city.event] : [])) as any[];
      return { city: mine ? { ...c, event: evs[0] || null, events: evs } : c, home: mine };
    }
    return { city: w?.city, home: true };
  };

  // 地图本体：底图 + 每个地点一个小圆点（带名字），点圆点看说明。
  function map(cityId?: string) {
    const { city, home } = resolve(cityId);
    viewing = cityId || null;
    if (!city) {
      body.append(el("p", "地图暂时打不开。", "subtle"));
      return;
    }
    body.append(
      el(
        "p",
        `${city.name} · ${city.kingdom}。${city.desc}`,
        "subtle",
      ),
    );
    const districtData = home && city.id === "salin" ? (world()?.city?.districts || null) : null;
    if (districtData && overviewMode) {
      const wrap = el("div", "", "city-map is-overview");
      wrap.style.aspectRatio = "16 / 8.4";
      const art = el("img", "", "city-art") as HTMLImageElement;
      art.src = "/assets/city-salin-overview-small.webp";
      art.alt = "萨林城全景总览地图";
      Object.assign(art.style, { position: "absolute", inset: "0", width: "100%", height: "100%", objectFit: "cover" });
      art.draggable = false;
      wrap.append(art);
      for (const z of districtData.zones) {
        const r = OVERVIEW_ZONES[z.id] || { x: 30, y: 30, w: 20, h: 20 };
        const pin = el("button", "", "city-pin is-zone") as HTMLButtonElement;
        pin.type = "button";
        Object.assign(pin.style, { position: "absolute", border: "1px dashed rgba(255,255,255,0.55)", background: "rgba(70,50,25,0.06)", zIndex: "3", left: r.x + "%", top: r.y + "%", width: r.w + "%", height: r.h + "%" });
        pin.dataset.zone = z.id;
        pin.title = `${z.name}：${z.desc}`;
        const label = el("span", z.name, "city-pin-label zone-pin-label");
        if ((z.npcs || []).length) label.append(el("small", ` ${z.npcs.length}人在`, "zone-npc-count"));
        pin.append(label);
        pin.onclick = () => { overviewMode = false; district = z.id; open(`${city.name} · ${z.name}`); map(cityId); };
        wrap.append(pin);
      }
      body.append(wrap);
      // 下方五张紧凑分区小卡，方便一眼知道每个区是干嘛的、今天有多少人在
      const cards = el("div", "", "overview-zone-cards");
      for (const z of districtData.zones) {
        const c = el("button", "", "overview-zone-card") as HTMLButtonElement;
        c.type = "button";
        c.dataset.zone = z.id;
        c.append(el("strong", z.name), el("small", `今天 ${z.npcs?.length || 0} 位居民在 · ${(z.places || []).length} 处地点`, "subtle"));
        c.onclick = () => { overviewMode = false; district = z.id; open(`${city.name} · ${z.name}`); map(cityId); };
        cards.append(c);
      }
      body.append(cards);
      const foot0 = el("div", "", "region-foot city-foot");
      const row0 = el("div", "", "confirm-row region-row");
      const back0 = el("button", "回大地图", "") as HTMLButtonElement;
      back0.type = "button";
      back0.onclick = () => openRegion(city.id);
      row0.append(back0);
      foot0.append(row0);
      body.append(foot0);
      return;
    }
    const zone = districtData?.zones?.find((z: any) => z.id === district) || districtData?.zones?.[0] || null;
    if (zone) district = zone.id;
    if (districtData && zone) {
      const tabs = el("div", "", "district-tabs");
      const homeTab = el("button", "全城总览", "district-tab district-tab-overview") as HTMLButtonElement;
      homeTab.type = "button";
      homeTab.onclick = () => { overviewMode = true; open(cityTitle(city.name)); map(cityId); };
      tabs.append(homeTab);
      for (const z of districtData.zones) {
        const b = el("button", z.name, "district-tab") as HTMLButtonElement;
        b.type = "button";
        b.classList.toggle("is-on", z.id === zone.id);
        b.onclick = () => { overviewMode = false; district = z.id; open(`${city.name} · ${z.name}`); map(cityId); };
        tabs.append(b);
      }
      body.append(tabs, el("p", zone.desc, "district-desc subtle"));
    }
    // 不是自家据点：图能看，但在这儿办不了事（过夜/逛/进工房都得先搬过来）。
    if (!home)
      body.append(
        el("p", `这是${city.name}的街区图。要在这座城里活动，得先搬到这儿落脚。`, "subtle"),
      );

    const wrap = el("div", "", "city-map");
    const art = el("img", "", "city-art") as HTMLImageElement;
    // 城内的图（用户 m1346）：「你需要 2 个地图 1 是城内的图，工会，旅馆，酒吧，
    // 港口，集市工匠区，市政厅等等这些 2 是城镇和周围的地图作为设置采集点的」。
    // 这张就是「1」——五座城各画了一张 1600×900 的街景全图，热区坐标按各自那张量。
    // 原来写死 city-salin-small.webp（只有萨林一张竖图），别的城进来还看到萨林。
    art.src = (zone?.image || `/assets/city-${city.id}-inside-small.webp`) + "?v=232";
    art.alt = zone ? `${city.name}${zone.name}的地图` : `${city.name}城的地图`;
    art.style.position = "absolute";
    art.style.inset = "0";
    art.style.width = "100%";
    art.style.height = "100%";
    art.style.objectFit = "cover";
    art.onerror = () => { art.onerror = null; art.src = `/assets/city-${city.id}-inside-small.webp`; };
    art.draggable = false;
    wrap.append(art);

    // 建筑热区（用户 m00476 第 12 条）：直接盖在建筑本体上，不是一个飘着的圆点。
    // 位置/大小都来自后端 city.mjs 的 x/y/w/h（百分比矩形）。
    for (const p of (zone?.places || city.places)) {
      const pin = el("button", "", "city-pin") as HTMLButtonElement;
      pin.style.border = "1px solid rgba(255,255,255,0.45)";
      pin.style.background = "rgba(50,35,20,0.10)";
      pin.style.zIndex = "2";
      pin.style.position = "absolute";
      pin.type = "button";
      pin.style.left = p.x + "%";
      pin.style.top = p.y + "%";
      pin.style.width = (p.w ?? 16) + "%";
      pin.style.height = (p.h ?? 14) + "%";
      pin.dataset.place = p.id;
      pin.title = p.label;
      if (p.enter) pin.classList.add("is-enter");
      if (p.visited) pin.classList.add("is-visited");
      // 名字挂在热区下沿，不挡住建筑本身
      const label = el("span", p.label, "city-pin-label");
      pin.append(label);
      // 今天这儿有热闹、还没看过的话，右上角顶一个感叹号角标
      // （用户 m04604：「随机事件可以加上一个感叹号的角标」）。
      // 用户 m01779：角标要挂在**标签**右上角，不能挂在热区右上角 —— 热区是一大块
      // 透明矩形，徽章跑到建筑甚至空地上，看着像飘在画面里。所以塞进 label 里面，
      // 由 label 自己的定位（absolute + translateX）当参照。
      const myEvs = ((city as any).events || []).filter((e: any) => e.placeId === p.id && !e.done);
      if (myEvs.length) {
        pin.classList.add("has-event");
        label.append(el("span", "!", "city-pin-badge"));
      }
      pin.onclick = () => show(p.id);
      wrap.append(pin);
    }
    // 2027-01-02 用户 m02180：「街坊邻居这种可以放到对应的设施内部加上人像」
    // 街区地图上完全不放居民名签和头像，画面干干净净只有建筑本身；想找人点进建筑，里面坐着谁就直接立绘聊谁。
    body.append(wrap);
    if (zone) {
      const quick = el("div", "", "district-quick");
      const random = el("button", "在这附近逛逛", "district-explore") as HTMLButtonElement;
      random.type = "button";
      random.onclick = async () => {
        random.disabled = true;
        const ok = await command("salin_event", { eventId: `zone:${zone.id}` });
        if (ok) showDistrictEvent(zone.id);
        random.disabled = false;
      };
      quick.append(random);
      body.append(quick);
      const activeChains = (districtDataOf()?.chainList || []).filter((c: any) => c.done > 0);
      if (activeChains.length) {
        const box = el("div", "", "district-chains");
        for (const c of activeChains) {
          const line = el("div", `${c.done >= c.total ? "✓" : "…"} ${c.name}（${c.done}/${c.total}）${c.done >= c.total ? " 已完成" : c.next ? `  下一步：去【${c.next.whereText}】找 ${c.next.npcName}` : ""}`, c.done >= c.total ? "chain-done" : "subtle");
          if (c.done < c.total && c.next) {
            const goBtn = el("button", "带我过去", "chain-go-btn") as HTMLButtonElement;
            goBtn.type = "button";
            goBtn.onclick = () => {
              district = c.next.zoneId || district;
              show(c.next.placeId);
            };
            line.append(" ", goBtn);
          }
          box.append(line);
        }
        body.append(box);
      }
    }

    // 今日事件：只提示“在哪一带”，不剧透内容（走过去才看见）。
    const evs = (zone ? (city as any).districts?.events || [] : ((city as any).events || [])) as any[];
    const openEvs = evs.filter((e) => !e.done);
    if (openEvs.length) {
      const names = openEvs.map((e) => e.placeLabel).join("、");
      body.append(
        el("p", `今天${names}那边好像有点动静（${openEvs.length} 处）。`, "subtle city-hint"),
      );
    } else if (evs.length) {
      body.append(el("p", "今天城里那几桩热闹都已经看过了。", "subtle"));
    }

    // 回大地图（用户 m08051）：城内图上面还有一层「城外这一带」，
    // 也就是从「出城」进去默认停的那张（region.ts 的 areaView）。
    // 用 region-foot 那套紧凑按钮尺寸 —— 这里不能撑高，一撑高整页就出滚动条。
    const foot = el("div", "", "region-foot city-foot");
    const row = el("div", "", "confirm-row region-row");
    const back = el("button", "回大地图", "") as HTMLButtonElement;
    back.type = "button";
    back.onclick = () => openRegion(city.id);
    row.append(back);
    foot.append(row);
    body.append(foot);
  }

  function districtDataOf() { return (world()?.city?.districts || null); }
  async function talkAndGetText(npcId: string, fallbackText: string): Promise<string> {
    try {
      const r = await (await fetch("/api/room-action", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ command: { type: "city_npc_talk", args: { npcId }, requestId: "npc-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7) } }),
      })).json();
      if (r.ok) {
        const evs = Array.isArray(r.appliedEvents) ? r.appliedEvents : [];
        const talkEv = [...evs].reverse().find((e: any) => e.type === "city_npc_talk" && e.data?.npcId === npcId);
        if (talkEv?.data?.text) return String(talkEv.data.text);
      }
    } catch {}
    // 兜底退回 command()（走主 store 同步），再从 npcTalks 拿
    await command("city_npc_talk", { npcId });
    const dd = districtDataOf();
    const talks = Object.values(dd?.npcTalks || {}).filter((t: any) => t?.npcId === npcId) as any[];
    return talks.sort((a, b) => (b.at || 0) - (a.at || 0))[0]?.text || fallbackText;
  }
  void lastTalkText;
  const npcDeps = (): NpcDeps => ({ open, body, command, notice, world });

  const latestByNpc = (npc: any) => {
    const talks = Object.values(districtDataOf()?.npcTalks || {}).filter((t: any) => t?.npcId ? t.npcId === npc.id : t?.name === npc.name) as any[];
    return talks.sort((a, b) => (b.at || 0) - (a.at || 0))[0];
  };

  async function talkInline(npc: any, card: HTMLElement, btn: HTMLButtonElement) {
    btn.disabled = true;
    const bubble = card.querySelector(".npc-bubble") as HTMLElement | null;
    if (bubble) bubble.textContent = "「（正在说话…）」";
    const text = await talkAndGetText(npc.id, "她朝你点了点头。");
    btn.disabled = false;
    if (bubble) bubble.textContent = "「" + text + "」";
  }

  function renderPlaceNpcs(placeId: string, container: HTMLElement) {
    const zone = (districtDataOf()?.zones || []).find((z: any) => z.id === district);
    const npcs = (zone?.npcs || []).filter((n: any) => n.placeId === placeId);
    if (!npcs.length) return;
    const sec = el("section", "", "place-residents");
    sec.append(el("h3", `在这里能碰到的人（${npcs.length}）`, "place-residents-title"));
    const grid = el("div", "", "place-residents-grid");
    for (const npc of npcs) {
      const card = el("div", "", "npc-card");
      card.dataset.npc = npc.id;
      const avatarWrap = el("div", "", "npc-avatar-wrap");
      avatarWrap.append(npcPortraitImg(npc, "npc-avatar-lg"));
      const meta = el("div", "", "npc-card-main");
      const head = el("div", "", "npc-card-head");
      head.append(el("strong", `${npc.focus ? "✦ " : ""}${npc.name}`), el("small", npc.alias ? `${npc.alias} · ${npc.role || ""}` : (npc.role || ""), "npc-role"));
      const bubble = el("p", "「想找谁聊聊就点TA」", "npc-bubble");
      const foot = el("div", "", "npc-card-foot");
      const chat = el("button", "和TA聊聊", "npc-chat-btn") as HTMLButtonElement;
      chat.type = "button";
      chat.onclick = () => void talkInline(npc, card, chat);
      const detail = el("button", "细看", "npc-detail-btn") as HTMLButtonElement;
      detail.type = "button";
      detail.onclick = () => {
        const plLabel = (world()?.city?.places || []).find((x: any) => x.id === placeId)?.label || (districtDataOf()?.zones || []).flatMap((z: any) => z.places || []).find((x: any) => x.id === placeId)?.label || "设施";
        showNpcDialog(npc.id, npcDeps(), () => { open(plLabel); show(placeId); });
      };
      foot.append(chat, detail);
      meta.append(head, bubble, foot);
      card.append(avatarWrap, meta);
      grid.append(card);
    }
    sec.append(grid);
    container.append(sec);
  }
  function showDistrictEvent(zoneId: string) {
    const tales = Object.values(districtDataOf()?.tales || {}) as any[];
    const latest = tales[tales.length - 1];
    open("城里的一点小事");
    body.append(el("p", latest?.text || "今天这一带安安静静，没有新的小事。", "tale-text"));
    const back = el("button", "回这一带") as HTMLButtonElement;
    back.onclick = () => { district = zoneId; open("萨林"); map(); };
    body.append(back);
  }

  function panelDetailMode() {
    (body.closest("dialog") as HTMLDialogElement | null)?.classList.add("place-detail-mode");
  }

  // 单个地点：说明 + （工房/公会）进去 + （其他）逛一逛。
  function show(id: string) {
    const { city, home } = resolve(viewing || undefined);
    const zonePlaces = home && city?.id === "salin" ? (districtDataOf()?.zones || []).find((z: any) => z.id === district)?.places || [] : [];
    const p = city?.places?.find((x: any) => x.id === id) || zonePlaces.find((x: any) => x.id === id);
    if (!p) {
      map(viewing || undefined);
      return;
    }
    picked = id;
    open(p.label);
    panelDetailMode();

    // 左图右文（用户 m04164 + m04466）：左图右文固定等高，下面接着本设施的居民立绘卡。
    // 插画优先级（修 2027-01-02 炼金工房显示整张街区图）：
    //   1. city-<城id>-<设施id>.webp —— 该城该设施的专属插画（萨林 13 个主设施都有）
    //   2. p.img 显式指定的图
    //   3. 新增街角/景点（无专属插画）：从当前街区大图里按热区坐标精确裁出那一块建筑，不用整张街区图
    //   4. 非 point 类通用图 city-<id>.webp 兜底
    const isPoint = zonePlaces.some((x: any) => x.id === id) && p.kind === "point";
    const generic = `/assets/city-${id}.webp`;
    const split = el("div", "", "place-split");
    let scene: HTMLImageElement;
    {
      const img = el("img", "", "place-photo") as HTMLImageElement;
      img.alt = p.label;
      img.loading = "eager";
      img.draggable = false;
      const chain = [
        `/assets/city-${city.id}-${id}.webp`,
        ...(p.img ? [`/assets/${p.img}`] : []),
        generic,
        `/assets/city-${city.id}-inside-small.webp`,
      ].filter((v, i, a) => a.indexOf(v) === i);
      let step = 0;
      img.onerror = () => {
        step += 1;
        if (step < chain.length) img.src = chain[step];
      };
      img.src = chain[0];
      scene = img;
    }
    split.append(scene);

    const info = el("div", "", "place-info");
    info.append(el("p", `${city.name} · ${city.kingdom}`, "subtle"));

    const head = el("div", "", "place-head");
    head.append(el("strong", p.label));
    // 「来过/还没去过」只对据点那座城有意义（别城的到访记录不在这份快照里）。
    if (home) head.append(el("small", p.visited ? "来过" : "还没去过"));
    info.append(head);
    info.append(el("p", p.desc || "", "place-desc"));

    // 今天是这儿的热闹吗？（用户 m19856：同一地点一天可能挂一桩，按地点取）
    const myEvents = (((city as any).events || []) as any[]).filter((e) => e.placeId === id);
    const ev = myEvents.find((e) => !e.done) || myEvents[0] || null;
    const isHere = !!ev;
    if (isHere && !ev.done) {
      const box = el("div", "", "city-event");
      box.append(
        el("strong", ev.title),
        el("p", ev.text, "subtle"),
        el(
          "small",
          ev.kind === "item" ? "过去看看，说不定能拿到点什么。" : "过去看看，说不定会撞见点什么。",
          "subtle",
        ),
      );
      info.append(box);
    } else if (isHere && ev.done) {
      // 用户 m02132：看热闹不再是「看过了」三个字就完 —— 把那次的见闻和收获写出来。
      // 老存档（这一版之前领过的）没有 tale，退回原来那句。
      if (ev.tale) {
        const box = el("div", "", "city-event is-done");
        box.append(
          el("strong", ev.title),
          el("p", ev.tale.text, "tale-text"),
          ev.tale.effectText ? el("small", `收获：${ev.tale.effectText}`, "tale-gain") : el("small", "", ""),
        );
        info.append(box);
      } else if (ev.kind === "item") {
        info.append(el("p", "今天这儿的东西已经拿过了。", "subtle"));
      } else {
        info.append(el("p", "今天这儿的热闹已经看过了。", "subtle"));
      }
    }

    // 右下角两个按钮（用户 m04332 + m04436「按钮太大了，右边宽度 1/4 就行了」）
    const row = el("div", "", "confirm-row place-actions");
    const back = el("button", "", "") as HTMLButtonElement;
    back.type = "button";
    back.textContent = "回地图";
    back.onclick = () => {
      open(cityTitle(city.name));
      map(viewing || undefined);
    };
    row.append(back);

    // 2026-11-18 用户 m03043：「发到群里面按钮不需要（全部地方的按钮都取消）
    // 只要给鱼鱼留接口就行了」⇒ 界面上的入口撤掉，后端 showcase 通道留着。

    // 用户 m19856：能进的建筑（军营/旅社/公会…）以前直接跳过 city_visit，
    // 于是事件正好落在这类建筑上时永远领不到。现在「进去」前先把这一步补上
    // （后端已放行，不再 throw「这里要直接进去，不是逛」），再切房间。
    const enterWithEvent = async (target: any, placeId?: string) => {
      if (isHere && !ev?.done) {
        const ok = await command("city_visit", { place: id });
        if (ok) notice(visitNotice(world, id, ev));
      }
      enter(target, placeId);
    };

    // 旅社（用户 m15791）：「相当于房间+炼金工房，但是不用那么多功能也不用立绘，
    // 可以睡觉、炼金就行了，还有就是作为传送点」。
    // 以前四件事（过夜/吃饭/歇着/借锅）全摊在这张详情页上，现在旅社是一间和工房
    // 同级的屋子（#inn 场景），详情页只留一颗「进旅社」——两处都给按钮会重复。
    // 用户 m12773「湖畔工坊不是炼金工坊，你就当成一个小店，有炼金配方可以买」。
    // 用户 m00188 任务包 4（城市分店）：八座城的炼金/工坊点 id 全都叫 "alchemy"
    // （萨林炼金工房 / 霜脊关军需工坊 / 月镜镇熔炉工房 / 翠谷村铁匠铺 /
    //  赤崖港熔炼坊 / 苔石镇湖畔工坊 / 铁石城大锻炉 / 巨木城树洞工房），
    // 所以原来那句 `id === "alchemy"` 恒为真、isShop 恒为假 —— 跨城小店这条路
    // 从来没走通过（2026-11-19 修）。真正的判据是「不是自己据点那座城的 craft 点」：
    // 自己城的工房仍走下面正常的「进去」，只有别城的才当小店。
    const isShop = !home && (p.enter === "recipeshop" || p.enter === "workshop");
    // 铁匠铺（用户 m05892）：熔炉工房/军需工坊/熔炼坊/大锻炉/树洞工房这几处
    // 「借别人的炉子」的地方，进去是一间卖金属货的铺子，不是她自己的锅。
    // 和小店的区别：自己城的也能进（用户在月镜镇点熔炉工房才发现的这个 bug），
    // 所以这里不判断 home。
    const isSmith = p.enter === "smith";

    if (p.enter === "inn" && !home) {
      const far = el("button", "得先搬到这儿", "") as HTMLButtonElement;
      far.type = "button";
      far.disabled = true;
      row.append(far);
    } else if (p.enter === "inn") {
      const go = el("button", "", "primary") as HTMLButtonElement;
      go.type = "button";
      // 2026-12-27：学园宿舍设成家之后，这颗按钮就是「回家」（进整套家场景）。
      go.textContent = (world()?.region?.home || "salin") === city.id ? "回家" : "进旅社";
      go.onclick = () => void enterWithEvent("inn");
      row.append(go);
    }

    if (isSmith) {
      // 铁匠铺：自己城也能进（它就是别人家开的铺子，不是「她的房间」）。
      // 这一支必须排在 `!home` 之前，否则外地城的铁匠铺会被「得先搬到这儿」吞掉。
      const go = el("button", "进铁匠铺", "primary") as HTMLButtonElement;
      go.type = "button";
      go.onclick = () => enter("smith", id);
      row.append(go);
    } else if (isShop) {
      // 别城的小店（用户 m12773 / m00188）：只卖配方，不用先搬家就能进。
      // 这一支必须排在下面 `!home` 之前，否则「得先搬到这儿」会把跨城进店一起吞掉。
      const go = el("button", "进店看看", "primary") as HTMLButtonElement;
      go.type = "button";
      go.onclick = () => enter("recipeshop", id);
      row.append(go);
    } else if (!home) {
      // 不是据点这座城（用户 m08323）：图能看，但人不在那儿 —— 工房/公会/逛街
      // 都得先搬过去，按钮就直接说明白，不要点了才报错。
      const far = el("button", "得先搬到这儿", "") as HTMLButtonElement;
      far.type = "button";
      far.disabled = true;
      row.append(far);
    } else if (p.enter === "inn") {
      // 已经在上面出过「进旅社」了，这里不再重复。
    } else if (p.enter === "harbor") {
      // 飞空艇码头（用户 m04420 第 3 条「切换区域可以放到飞空艇那去」）：
      // 每座城都有这么一个「出城」的门，点了弹飞空艇面板（main.ts 的 openPort()），
      // 里面是能飞的城 + 「看全境」—— 原来换城靠区域页那两排页签，页签已经删了。
      // 这里不套 enterWithEvent：那个会先跑一次 city_visit 逛点事件，而码头不是逛的地方。
      const go = el("button", "", "primary") as HTMLButtonElement;
      go.type = "button";
      // 2026-12-27 用户 m03483：飞空艇码头只在区域主城和浮空群岛各城。
      // 别城的这个出城口还在（能看全境、看有哪些城），但按钮不再写「搭飞空艇」。
      const hasDock = !!world()?.inn?.airship?.here;
      go.textContent = hasDock ? "搭飞空艇" : "出城看看";
      if (!hasDock) go.title = "这座城市没有飞空艇码头——只有主城才有；可以走陆路去同区域的城";
      go.onclick = () => enter("harbor", id);
      row.append(go);
    } else if (p.enter === "principal") {
      // 校长办公室（2026-12-26）：点进去开校长室面板（学分兑换 + 四叶草线）。
      // 不是场景房间，进一次 city_visit 让这里的随机事件照旧可领。
      const go = el("button", "进校长办公室", "primary") as HTMLButtonElement;
      go.type = "button";
      go.onclick = () => void enterWithEvent("principal", id);
      row.append(go);
    } else if (p.enter === "shipyard") {
      // 空港船坞（2026-12-28）：点进去开船坞面板（云海造船线 + 船坞工票兑换）。
      const go = el("button", "进空港船坞", "primary") as HTMLButtonElement;
      go.type = "button";
      go.onclick = () => void enterWithEvent("shipyard", id);
      row.append(go);
    } else if (p.enter && !READY_ENTER.has(p.enter)) {
      // 用户 m16948：空港/码头这类还没做的屋子，别再给一颗点了会掉进工房的
      // 「进去」，直接写明白还没开放。
      const soon = el("button", "此区域尚未开放", "") as HTMLButtonElement;
      soon.type = "button";
      soon.disabled = true;
      row.append(soon);
    } else if (p.enter) {
      const go = el("button", "", "primary") as HTMLButtonElement;
      go.type = "button";
      // 用户 m12773：湖畔工坊是一间卖配方的小店，不是自己的炼金工房 ——
      // 按钮也跟着改口径，别让人以为点进去是自己的锅。
      go.textContent = p.enter === "recipeshop" ? "进店看看" : "进去";
      go.onclick = () => void enterWithEvent(p.enter, id);
      row.append(go);
    } else {
      const go = el("button", "", "primary") as HTMLButtonElement;
      go.type = "button";
      go.textContent = "去逛逛";
      go.disabled = !!ev?.done && isHere;
      if (go.disabled) go.textContent = "今天看过了";
      go.onclick = async () => {
        go.disabled = true;
        const ok = await command("city_visit", { place: id }, go);
        if (ok) {
          notice(visitNotice(world, id, ev));
          open(p.label);
          show(id);
        } else go.disabled = false;
      };
      row.append(go);
    }
    info.append(row);

    split.append(info);
    body.append(split);
    // 2027-01-02 用户 m02180：「街坊邻居这种可以放到对应的设施内部加上人像」
    // 详情页下半部放「在这里能碰到的人」立绘卡，直接在这里聊，不用跑回地图找人。
    if (home && city?.id === "salin") renderPlaceNpcs(id, body);
  }

  return {
    open(cityId?: string) {
      const { city, home } = resolve(cityId);
      overviewMode = !!(home && city?.id === "salin");
      const name = city?.name || "萨林";
      open(cityTitle(name));
      map(cityId);
    },
    show,
    get picked() {
      return picked;
    },
  };
}
