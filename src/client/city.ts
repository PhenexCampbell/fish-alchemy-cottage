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
      | "shipyard"
      | "magehome",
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
  "magehome",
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
  // 当前选中的建筑（仅选中/悬停时显示热区边框，默认完全透明）
  let selectedPlaceId: string | null = null;
  // 2027-01-02 用户 m03298：总览页与分区页合并为一个页面——左图右栏，分区卡放右侧不占高度。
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

  // 2027-01-02 用户 m03917：「这个城区UI怎么奇奇怪怪的一堆框，主地图点击进入区域地图界面，不是框子里面加一堆小框中」
  // 拆回干净的两层页面：
  //   第一层 主城总览大图：不画大方框、不叠小建筑框，只有轻巧的分区名签 + 右侧分区列表卡；点区名或卡片直接进入该区域地图。
  //   第二层 分区区域地图：这张图就是该区自己的街区插画与该区建筑点（只保留小点/标签，不画大方框），右侧该区详情/逛逛，顶部可切区或「回主城总览」。
  let zoneView = false; // true = 正在看某分区的区域地图页；false = 主城总览图页
  function map(cityId?: string) {
    const { city, home } = resolve(cityId);
    viewing = cityId || null;
    if (!city) {
      body.append(el("p", "地图暂时打不开。", "subtle"));
      return;
    }
    // 萨林无论是不是当前据点（例如人在霜脊关，从城外图点萨林进城）都走新的主城总览 + 分区图，不再回落旧单张全城图。
    const districtData = city.id === "salin" ? (city.districts || world()?.city?.districts || null) : null;
    if (!districtData) {
      // 非萨林（其它城）仍走原有的单张城内图 + 建筑热区
      body.append(el("p", `${city.name} · ${city.kingdom}。${city.desc}`, "subtle"));
      if (!home) body.append(el("p", `这是${city.name}的街区图。要在这座城里活动，得先搬到这儿落脚。`, "subtle"));
      const wrap = el("div", "", "city-map");
      const art = el("img", "", "city-art") as HTMLImageElement;
      art.src = `/assets/city-${city.id}-inside-small.webp`;
      art.alt = `${city.name}城的地图`;
      art.onerror = () => { art.onerror = null; art.src = `/assets/city-salin-inside-small.webp`; };
      art.draggable = false;
      wrap.append(art);
      for (const p of city.places || []) {
        mountCityPin(wrap, p, p.label, () => { selectedPlaceId = p.id; show(p.id); }, p.id === selectedPlaceId);
      }
      body.append(wrap);
      mountBackFoot();
      return;
    }

    const zone = districtData.zones.find((z: any) => z.id === district) || districtData.zones[0];
    district = zone.id;

    const layout = el("div", "", "city-unified");
    const mapWrap = el("div", "", "city-map is-unified");
    const art = el("img", "", "city-art") as HTMLImageElement;
    art.src = zoneView ? zone.image : "/assets/city-salin-overview-small.webp";
    art.alt = zoneView ? zone.name + "区域地图" : "萨林城全景总览地图";
    Object.assign(art.style, { position: "absolute", inset: "0", width: "100%", height: "100%", objectFit: "cover" });
    art.draggable = false;
    mapWrap.append(art);

    if (!zoneView) {
      // 第一层：主城总览图 —— 与普通城完全同一套 .city-pin 矩形热区（坐标读编辑器总览框），点片区进入区域地图
      for (const z of districtData.zones) {
        const r = (districtData.overview || []).find((o: any) => o.id === z.id) || OVERVIEW_ZONES[z.id] || { x: 30, y: 30, w: 20, h: 20 };
        mountCityPin(mapWrap, { id: z.id, x: r.x, y: r.y, w: r.w, h: r.h, desc: z.desc, zone: z.id }, z.name, () => {
          district = z.id; zoneView = true; renderDistrictPage(cityId);
        }, false);
      }
    } else {
      // 第二层：分区区域地图 —— 与普通城完全同一套 .city-pin 矩形热区，不再用单独的胶囊小标签样式
      for (const p of zone.places || []) {
        const hasEv = ((city as any).events || []).some((e: any) => e.placeId === p.id && !e.done);
        mountCityPin(mapWrap, p, p.label, () => { selectedPlaceId = p.id; show(p.id); }, p.id === selectedPlaceId, hasEv);
      }
    }
    layout.append(mapWrap);

    // ── 右侧：5 个分区导航卡（总览态只导航；区域态可切区）──
    const side = el("aside", "", "city-side");
    if (!zoneView) {
      // 只在主城总览页显示 5 张分区导航卡；进了某个分区的区域地图后不再重复摆一排分区框
      const zList = el("div", "", "side-zone-list");
      for (const z of districtData.zones) {
        const c = el("button", "", "overview-zone-card") as HTMLButtonElement;
        c.type = "button";
        c.dataset.zone = z.id;
        const titleRow = el("div", "", "ozc-title");
        titleRow.append(el("strong", z.name), el("span", `${z.npcs?.length || 0}人`, "ozc-count"));
        c.append(titleRow, el("small", `${(z.places || []).length} 处地点 ›`, "subtle"));
        c.onclick = () => { district = z.id; zoneView = true; open(cityTitle(city.name)); map(cityId); };
        zList.append(c);
      }
      side.append(zList);
    }

    if (zoneView) {
      const box = el("div", "", "side-zone-detail");
      box.title = zone.desc;
      box.append(el("h3", zone.name, "side-zone-title"), el("p", zone.desc, "side-zone-desc"));
      const bList = el("div", "", "side-building-list");
      for (const p of zone.places || []) {
        const b = el("button", "", "side-building-btn") as HTMLButtonElement;
        b.type = "button";
        b.dataset.place = p.id;
        const hasEv = ((city as any).events || []).some((e: any) => e.placeId === p.id && !e.done);
        b.append(el("span", p.label + (p.enter ? " ›" : ""), "sbb-label"));
        if (hasEv) b.append(el("em", "!", "sbb-badge"));
        b.title = p.desc || p.label;
        b.onclick = () => show(p.id);
        bList.append(b);
      }
      box.append(bList);
      side.append(box);
    } else {
      const hintBox = el("div", "", "side-zone-overview-note");
      hintBox.append(
        el("strong", "点击左侧地图上的区域大框或右侧分区卡"),
        el("p", "进入对应区域的街区地图，查看并点击里面的建筑、商铺和街坊。"),
      );
      side.append(hintBox);
    }

    const activeChains = (districtData.chainList || []).filter((c: any) => c.done > 0);
    if (activeChains.length) {
      const chainBox = el("div", "", "side-chains district-chains");
      for (const ch of activeChains) {
        const line = el("div", `${ch.done >= ch.total ? "✓" : "…"} ${ch.name}（${ch.done}/${ch.total}）${ch.done >= ch.total ? "" : ch.next ? " 下一步：" + ch.next.npcName : ""}`, ch.done >= ch.total ? "chain-done" : "subtle");
        line.title = ch.done < ch.total && ch.next ? ch.next.whereText : ch.name;
        if (ch.done < ch.total && ch.next) {
          const goBtn = el("button", "前往", "chain-go-btn") as HTMLButtonElement;
          goBtn.type = "button";
          goBtn.onclick = () => { district = ch.next.zoneId || district; zoneView = true; show(ch.next.placeId); };
          line.append(" ", goBtn);
        }
        chainBox.append(line);
      }
      side.append(chainBox);
    }

    if (zoneView) {
      const exBtn = el("button", "在这附近逛逛", "district-explore side-explore") as HTMLButtonElement;
      exBtn.type = "button";
      exBtn.onclick = async () => {
        exBtn.disabled = true;
        const ok = await command("salin_event", { eventId: `zone:${zone.id}` });
        if (ok) showDistrictEvent(zone.id);
        exBtn.disabled = false;
      };
      side.append(exBtn);
    }
    layout.append(side);
    body.append(layout);
    // 总览页左下角「回大地图」（回城外）；区域页该位置放「回主城总览」
    const foot = el("div", "", "region-foot city-foot is-floating");
    const row = el("div", "", "confirm-row region-row");
    const footBtn = el("button", zoneView ? "回主城总览" : "回大地图", "map-back-ghost") as HTMLButtonElement;
    footBtn.type = "button";
    footBtn.onclick = () => {
      if (zoneView) { zoneView = false; open(cityTitle(city.name)); map(cityId); }
      else openRegion(cityIdRef() || "salin");
    };
    row.append(footBtn);
    foot.append(row);
    mapWrap.append(foot);
    avoidOverlappingPins(mapWrap);
  }

  // 自动避让：热区底部标签若互相叠字、或撞上左下角浮动的「回主城总览/回大地图」按钮，
  // 自动把该标签抬到所在热区的上半部/顶部或避开按钮，确保没有任何标签被挡住。
  function avoidOverlappingPins(mapWrap: HTMLElement) {
    const run = () => {
      const pins = [...mapWrap.querySelectorAll<HTMLElement>(".city-pin")];
      const footBtn = mapWrap.querySelector<HTMLElement>(".city-foot .map-back-ghost");
      const placed: DOMRect[] = [];
      for (const pin of pins) {
        const label = pin.querySelector<HTMLElement>(".city-pin-label");
        if (!label) continue;
        const styles = [["bottom", "2px"], ["top", "auto"]] as const;
        label.style.top = "";
        label.style.bottom = "";
        let r = label.getBoundingClientRect();
        // 先检查与浮动按钮重叠：重叠则把标签改放到热区顶部居中
        if (footBtn) {
          const b = footBtn.getBoundingClientRect();
          if (r.left < b.right + 4 && r.right > b.left - 4 && r.top < b.bottom + 4 && r.bottom > b.top - 4) {
            label.style.bottom = "auto";
            label.style.top = "2px";
            r = label.getBoundingClientRect();
            // 若放到顶部仍压按钮，就往右错开
            if (r.left < b.right + 4 && r.right > b.left - 4 && r.top < b.bottom + 4 && r.bottom > b.top - 4) {
              label.style.transform = `translateX(calc(-50% + ${Math.ceil(b.right - r.left + 6)}px))`;
            }
          }
        }
        // 再检查与其它已放置标签重叠：重叠则上移一层（最多上移 4 层，步长 18px）
        for (let attempt = 0; attempt < 5; attempt++) {
          const clash = placed.some((pr) => r.left < pr.right + 3 && r.right > pr.left - 3 && r.top < pr.bottom + 2 && r.bottom > pr.top - 2);
          if (!clash) break;
          const curTop = parseFloat(label.style.top);
          label.style.bottom = "auto";
          label.style.top = (Number.isFinite(curTop) ? curTop - 18 : Math.max(0, (r.top - pin.getBoundingClientRect().top) - 18)) + "px";
          r = label.getBoundingClientRect();
        }
        placed.push(r);
      }
    };
    requestAnimationFrame(run);
    setTimeout(run, 120);
  }

  // 全地图统一的热区渲染：都用 .city-pin（矩形热区 x/y/w/h + 底部 .city-pin-label），各城/总览/分区不再有不同风格
  function mountCityPin(container: HTMLElement, p: any, labelText: string, onClick: () => void, selected = false, hasEvent = false) {
    const pin = el("button", "", "city-pin") as HTMLButtonElement;
    pin.type = "button";
    Object.assign(pin.style, {
      zIndex: "2",
      position: "absolute",
      left: Number(p.x || 0) + "%",
      top: Number(p.y || 0) + "%",
      width: Number(p.w ?? 16) + "%",
      height: Number(p.h ?? 14) + "%",
    });
    if (selected) pin.classList.add("is-selected");
    pin.dataset.place = p.id;
    if (p.zone) pin.dataset.zone = p.zone;
    pin.title = p.desc ? `${labelText}：${p.desc}` : labelText;
    const label = el("span", labelText, "city-pin-label");
    if (hasEvent) label.append(el("em", " !", "pin-ev-mark"));
    pin.append(label);
    pin.onclick = onClick;
    container.append(pin);
  }

  function zoneOfPlaceId(pid: string): string {
    const zs = districtDataOf()?.zones || [];
    const z = zs.find((zz: any) => (zz.places || []).some((pp: any) => pp.id === pid));
    return z?.id || "overview";
  }

  function renderDistrictPage(cityId?: string) {
    // open() 会清空 body，随后 map() 重新挂载当前模式（zoneView 决定是否进入分区图）
    open(cityTitle((resolve(cityId).city || {}).name || "萨林"));
    map(cityId);
  }

  function mountBackFoot(anchor?: HTMLElement) {
    const foot = el("div", "", anchor ? "region-foot city-foot is-floating" : "region-foot city-foot");
    const row = el("div", "", "confirm-row region-row");
    const back = el("button", "回大地图", "map-back-ghost") as HTMLButtonElement;
    back.type = "button";
    back.onclick = () => openRegion(cityIdRef() || "salin");
    row.append(back);
    foot.append(row);
    (anchor || body).append(foot);
  }
  function cityIdRef() { return viewing || (world()?.city?.id || "salin"); }

  function districtDataOf() { return (viewing && world()?.cities?.[viewing]?.districts) || world()?.city?.districts || null; }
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
    const zonePlaces = city?.id === "salin" ? (districtDataOf()?.zones || []).find((z: any) => z.id === district)?.places || [] : [];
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
        `/assets/city-${city.id}-${zoneOfPlaceId(id)}.webp`,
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
    if (city?.id === "salin") renderPlaceNpcs(id, body);
  }

  return {
    open(cityId?: string) {
      zoneView = false; // 每次从导航点「城区」进来，先落干净的主城总览图
      const { city, home } = resolve(cityId);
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
