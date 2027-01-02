import { openDiary } from "./diary";
import { createArcadeUI } from "./arcade";
import { createWorkshopUI } from "./workshop";
import { createGuildUI } from "./guild";
import { createPrincipalUI } from "./principal";
import { createShipyardUI } from "./shipyard";
import { createMageHomeUI } from "./magehome";
import { createCityUI } from "./city";
import { createGardenUI } from "./garden";
import { createPondUI } from "./pond";
import { createAirshipUI } from "./airship";
import { createBulletinUI } from "./bulletin";
import { createRegionUI } from "./region";
// 「发到群里」（用户 m2841）：采集点详情页也放一颗，跟工房/城市那边同一个入口。
import { sendShowcase } from "./showcase";
import { splitPanelScroll } from "./panel-layout";
// 用户 m01163：卡片按阶位 C/B/A/M/S/EX 描边（绿/蓝/紫/金/橙/红）。
import { paintTier } from "./tier-paint";
import { syncRoomPets } from "./pet";
import Phaser from "phaser";
import { Room, World } from "./room";
import "./style.css";
import "./arcade.css";
const newRequestId = () =>
  typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
        v.toString(16).padStart(2, "0"),
      ).join("");
const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
let world: World = null,
  identity: any = {},
  joined = false,
  syncing = false,
  ws: WebSocket | null = null,
  reconnect: ReturnType<typeof setTimeout>,
  generation = 0,
  entryPrompted = false,
  // 上次看到的构建号（用户 m00790 第 6 条 A）：服务端在 /state 里带 build，
  // 重新 vite build 后它会变，页面自己刷新，不用每次手动 F5。
  seenBuild: string | null = null;
// ── 称号解锁横幅基线：首次拿到快照只记基线，不把历史已解锁的一次性全弹 ──
let titleBaseline: Set<string> | null = null;
const titleBannerQueue: string[] = [];
let titleBannerCurrent = "";
let titleBannerEl: HTMLElement | null = null;
let titleBannerTimer: ReturnType<typeof setTimeout> | undefined;
const panel = $<HTMLDialogElement>("panel"),
  body = $("panelBody"),
  // 弹窗右侧的详情栏（用户 m00476 第 9 条 B）—— 没详情时整列隐藏
  aside = $("panelAside"),
  notice = (text: string) => {
    $("notice").textContent = text;
  };
// 怪物图例用的阶位名（用户 m04313「怪物也加上图例」）。
const TIER_LABEL: Record<number, string> = { 1: "一阶", 2: "二阶", 3: "三阶", 4: "四阶", 5: "五阶", 6: "六阶" };
// 用户 m05875 选 C：等级条上也带字母（「EX 六阶 · 137级」），
// 跟装备/技能/配方的阶位标签对得上。改 levels.mjs 的 TIER_KEY 要同步这里。
const TIER_KEY: Record<number, string> = { 1: "C", 2: "B", 3: "A", 4: "M", 5: "S", 6: "EX" };
// 2026-11-16 用户 m01157：阶位扩到 6 档，按阶遍历的地方统一走这个。
const TIER_ORDER = [1, 2, 3, 4, 5, 6];
function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = "",
  className = "",
) {
  const e = document.createElement(tag);
  e.textContent = text;
  e.className = className;
  return e;
}
function open(title: string) {
  panel.classList.remove("diary-mode", "arcade-mode", "place-detail-mode");
  generation++;
  $("panelTitle").textContent = title;
  body.replaceChildren();
  aside.replaceChildren();
  aside.classList.remove("album-info");
  aside.hidden = true;
  // 装备页会给 #panelBody 挂 gear-mode（上半不滚、下半自滚），
  // 换面板前摘掉，否则相册之类的页面会继承成 overflow:hidden 的 flex 列。
  body.classList.remove("gear-mode");
  // 炼金大锅也有一套（金币/行情/分类钉住 + 配方区自滚，用户 m02040），同样别带出去。
  body.classList.remove("cauldron-mode");
  body.classList.remove("shelf-mode"); // 配方架那套钉顶，别让别的面板继承
  body.classList.remove("list-mode"); // 储物箱/素材图鉴也是钉顶那套
  body.classList.remove("stick-mode"); // 后院/鱼池/工会用的通用钉顶布局
  body.classList.remove("place-mode"); // 采集点详情（上半钉住、下半滚动）
  if (!panel.open) panel.showModal();
  return generation;
}
// 弹窗关掉时要通知各个面板把内部状态清干净（用户 m00476 第 7 条：
// 点过物品后关弹窗、再开另一个面板，右上角还挂着上一条的简介）。
// 各 UI 模块自己往里注册，别在 open() 里清 —— refresh() 也走 open()，
// 在那里清会把「刷新时保留简介」这个正常行为一起干掉。
const panelResetters: (() => void)[] = [];
function onPanelClose(fn: () => void) {
  panelResetters.push(fn);
}
// 面板是 dialog.showModal()，::backdrop 会盖住整页，底部 #notice 在面板打开时
// 用户根本看不见 —— 「保存了没用」就是这么来的（用户 m09351）。所以面板内的
// 报错必须画在面板自己身上。
let panelNotice: HTMLElement | null = null;
function warn(text: string) {
  notice(text);
  if (!panel.open) return;
  if (!panelNotice || !panel.contains(panelNotice)) {
    panelNotice = element("p", "", "panel-notice");
    panel.append(panelNotice);
  }
  panelNotice.textContent = text;
  panelNotice.scrollIntoView({ block: "nearest" });
}
function clearWarn() {
  notice("");
  if (panelNotice) panelNotice.textContent = "";
}
$("closePanel").onclick = () => panel.close();
panel.addEventListener("close", () => {
  generation++;
  aside.replaceChildren();
  aside.classList.remove("album-info");
  aside.hidden = true;
  // 关掉弹窗也要摘掉钉顶那套类，否则下次 open 之前 body 一直是 overflow:hidden。
  body.classList.remove("gear-mode");
  body.classList.remove("cauldron-mode");
  body.classList.remove("shelf-mode");
  body.classList.remove("list-mode");
  body.classList.remove("stick-mode");
  body.classList.remove("place-mode");
  for (const reset of panelResetters) reset();
});
async function api(route: string, args: any = {}) {
  const r = await fetch("/api/room-" + route, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(route === "chat" ? 105000 : 16000),
  });
  let v;
  try {
    v = await r.json();
  } catch {
    throw Error("小屋暂时连不上，请稍后再试");
  }
  if (!r.ok || !v.ok) throw Error(v.error || "连接暂时断开");
  return v;
}
// ── 称号：主界面名牌前缀 + 解锁金边横幅 ──
// 名牌：在左上角「鱼鱼的炼金工房」标题下面那行（#place 的同一行）插一颗 #titleName。
// 有佩戴前缀时显示「称号前缀·鱼鱼」，没戴时清空不占地方。
function syncTitleName(w: World) {
  const T = (w as any).titles || {};
  const list: any[] = Array.isArray(T.list) ? T.list : [];
  const worn = list.find((x: any) => x && x.worn) || null;
  const baseName = String(T.baseName || "鱼鱼");
  const displayPrefix = String(T.displayPrefix || "");
  const el = document.getElementById("titleName") as HTMLElement | null;
  const fullName = worn ? String(worn.previewName || (displayPrefix + baseName)) : "";
  if (el) {
    el.textContent = fullName;
    el.title = worn ? `当前称号：${worn.title}` : "";
    el.hidden = !worn;
  }
  document.title = worn ? `${fullName} · 鱼鱼的炼金工房` : "鱼鱼的炼金工房";
}
function titleBannerHide() {
  titleBannerEl?.classList.remove("show");
  if (titleBannerTimer) clearTimeout(titleBannerTimer);
  titleBannerTimer = setTimeout(() => {
    titleBannerCurrent = "";
    if (titleBannerQueue.length) titleBannerShow(titleBannerQueue.shift()!);
  }, 320);
}
function titleBannerShow(id: string) {
  const w = world as any;
  const T = w?.titles || {};
  const list: any[] = Array.isArray(T.list) ? T.list : [];
  const item = list.find((x: any) => x && x.id === id);
  if (!item) return;
  if (!titleBannerEl) {
    titleBannerEl = document.createElement("div");
    titleBannerEl.id = "titleBanner";
    titleBannerEl.setAttribute("role", "button");
    titleBannerEl.tabIndex = 0;
    document.body.append(titleBannerEl);
  }
  titleBannerCurrent = id;
  titleBannerEl.replaceChildren();
  const close = document.createElement("button");
  close.className = "title-banner-close";
  close.type = "button";
  close.setAttribute("aria-label", "关闭");
  close.textContent = "×";
  close.onclick = (e) => {
    e.stopPropagation();
    titleBannerHide();
  };
  const main = document.createElement("div");
  main.textContent = `✨ 意外之喜：获得头衔「${item.title}」—— 点击佩戴`;
  const sub = document.createElement("span");
  sub.className = "title-banner-sub";
  sub.textContent = item.previewName ? `佩戴后：${item.previewName}` : "";
  titleBannerEl.append(close, main, sub);
  titleBannerEl.onclick = () => {
    const id = titleBannerCurrent;
    titleBannerHide();
    guildUI.showTitles(id);
  };
  titleBannerEl.onkeydown = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") titleBannerEl?.click();
  };
  requestAnimationFrame(() => titleBannerEl?.classList.add("show"));
  if (titleBannerTimer) clearTimeout(titleBannerTimer);
  titleBannerTimer = setTimeout(() => {
    if (titleBannerCurrent === id) titleBannerHide();
  }, 9000);
}
function syncTitleUnlocks(w: World) {
  const T = (w as any).titles;
  if (!T || !Array.isArray(T.list)) return; // 快照里还没有称号字段时不记基线
  const list: any[] = T.list;
  const now = new Set<string>();
  for (const it of list) if (it && it.unlocked) now.add(String(it.id));
  if (titleBaseline === null) {
    // 首次加载：只记基线，不弹历史已解锁的一堆
    titleBaseline = now;
    return;
  }
  const fresh: string[] = [];
  for (const id of now) if (!titleBaseline.has(id)) fresh.push(id);
  titleBaseline = now;
  if (!fresh.length) return;
  for (const id of fresh) titleBannerQueue.push(id);
  if (!titleBannerCurrent) titleBannerShow(titleBannerQueue.shift()!);
}
function render(w: World) {
  // 切换玩家账号后，新账号独立存档的 revision 可能小于旧账号，不能按主档 revision 过滤掉。
  const switchedPlayer =
    world && (w as any).identity?.playerId && (world as any).identity?.playerId &&
    (w as any).identity.playerId !== (world as any).identity.playerId;
  if (switchedPlayer) {
    world = null;
    try { if (ws) { ws.onclose = null; ws.close(); } ws = null; } catch {}
    if (reconnect) { clearTimeout(reconnect); reconnect = undefined as any; }
    connect();
  }
  if (world && w.revision < world.revision) return;
  world = w;
  room.sync(w);
  watchBattle(w);
  if (w.identity) identity = w.identity;
  // 三条资源 + 两条生活状态（用户 m14267）。HP/MP/SP 走 w.vitals（带上限），
  // EN/FD/MOOD 还是原来的 0~100。
  if (w.vitals) {
    const v = w.vitals;
    const pair: [string, number, number][] = [
      ["hp", v.hp, v.hpMax],
      ["mp", v.mp, v.mpMax],
      ["sp", v.sp, v.spMax],
    ];
    for (const [key, now, max] of pair) {
      const m = $<HTMLMeterElement>(key);
      m.max = max;
      m.value = now;
      $(key + "Value").textContent = `${now}/${max}`;
    }
  }
  for (const key of ["hunger", "energy", "mood"]) {
    const n = key === "mood" ? w.mood.value : w[key];
    $<HTMLMeterElement>(key).value = n;
    $(key + "Value").textContent = String(n);
  }
  $("place").textContent =
    (w as any).airship?.aboard || w.location === "airship"
      ? ((w as any).airship?.flying ? "在飞空艇上 · 航行中" : "在飞空艇上 · 停靠中")
      : w.travel.phase === "away" || w.travel.phase === "camp"
      ? (w.travel.phase === "camp" ? "在帐篷里 · " : "出门了 · ") +
        w.travel.destination
      : "在家 · " +
        ({
          sleep: "睡觉",
          walk: "走一走",
          rest: "歇一会儿",
          eat: "吃饭",
          tea: "喝奶茶",
          train: "训练",
        }[w.activity.name as string] || "发呆");
  $("weather").textContent = w.weather.available
    ? w.weather.city + " " + w.weather.label + " " + w.weather.temperature + "℃"
    : "天气暂不可用";
  $("identity").textContent = identity.accountLabel
    ? identity.accountLabel
    : identity.verified
    ? "已验证QQ"
    : joined
      ? "访客 · 验证QQ"
      : "选择账号";
  syncTitleName(w);
  syncTitleUnlocks(w);
  syncSceneBar();
  syncLevels(w);
  syncRoomPets(w);
  // 用户 m15041「游戏启动默认在工房，不要在房间」：首次拿到已进入的存档时落到「家」。
  // 只做一次（roomBooted 之后由玩家自己决定停在哪间）。
  // 用户 m16831：家在萨林是工房，在别的城是旅社。
  // 在飞空艇上（停泊 aboard 或飞行中 ownShip）自动留在飞空艇场景，同步顶部航程与舱室热区
  const onShip = !!(w as any).airship?.aboard || w.location === "airship";
  if (onShip) {
    if (currentRoom !== "airship" || !roomBooted) showRoom("airship");
    else airshipUI.syncScene();
  } else if (currentRoom === "airship") {
    showRoom(homeScene());
  } else {
    applyHomeScene(w);
  }
  if (!roomBooted && w.entered) showRoom(onShip ? "airship" : homeScene());
}
// 用户 m08490 第 1A 条：右上角那颗 `v 05:33` 角标。
// 服务端给的 buildAt 是 dist/index.html 的 mtime，也就是「这一版是什么时候 build 的」。
// 判据：跟浏览器自己拿到的脚本时间没关系 —— 它只是让用户能拿眼睛比对「我刚 build 的是 11:20，
// 页面上写着 05:33」⇒ 那就是旧页面，Ctrl+F5。
let shownBuildAt = 0;
function showBuildTag(at?: number) {
  const tag = $("buildTag");
  if (!at) {
    tag.textContent = "--:--";
    tag.title = "服务端没给出构建时间（可能是旧版服务端）。";
    return;
  }
  if (at === shownBuildAt) return;
  shownBuildAt = at;
  const d = new Date(at);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  tag.textContent = `${hh}:${mm} 这版`;
  // 超过 6 小时没重新 build 就标红一点 —— 不是在吓人，是提示「你手上这页可能旧了」，
  // 真按 Ctrl+F5 之后如果时间还是没变，那就确实是服务端没更新，不是缓存问题。
  tag.classList.toggle("is-stale", Date.now() - at > 6 * 3600 * 1000);
  tag.title = `页面构建于 ${d.toLocaleString("zh-CN")}（北京时间）。Ctrl+F5 强刷后这个时间应该跟着变。`;
}

let accountEpoch = 0;
async function sync() {
  if (syncing) return;
  syncing = true;
  const epoch = accountEpoch;
  try {
    const next = await api("state");
    if (epoch !== accountEpoch) return; // 切账号之前发出的旧 state，回来直接丢弃
    // 用户 m08490 第 1A 条：先把构建时间写进右上角角标 —— 放在「判断要不要 reload」之前，
    // 这样即使这一版还没触发现有自动 reload（比如改的是 index.html 以外的东西），
    // 用户也能自己一眼看出页面上跑的是哪一版。
    showBuildTag(next.buildAt);
    // 构建号变了就是前端有新版本：刷新一次，别让用户对着旧页面提「怎么没变」。
    // 只在已经拿到过一次之后比对，首次加载不刷。
    if (seenBuild && next.build && next.build !== seenBuild) {
      seenBuild = next.build;
      syncing = false;
      location.reload();
      return;
    }
    if (next.build) seenBuild = next.build;
    render(next);
    if (world && !entryPrompted) {
      entryPrompted = true;
      if (!world.entered) void identityPanel();
    }
    $("connection").textContent = ws?.readyState === 1 ? "已同步" : "定时同步";
  } catch {
    $("connection").textContent = "连接中断 · 正在重连";
  } finally {
    syncing = false;
  }
}
const pending = new WeakMap<
  HTMLButtonElement,
  { id: string; payload: string }
>();
async function command(type: string, args: any, button?: HTMLButtonElement) {
  if (!joined) {
    identityPanel();
    notice("先进入小屋，再来互动。");
    return false;
  }
  const payload = JSON.stringify({ type, args }),
    old = button && pending.get(button);
  const id = old?.payload === payload ? old.id : newRequestId();
  if (button) {
    pending.set(button, { id, payload });
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
  }
  try {
    const res = await api("action", { command: { type, args, requestId: id } });
    render(res);
    if (button) pending.delete(button);
    clearWarn();
    return true;
  } catch (e) {
    warn((e as Error).message + "，可以重试。");
    return false;
  } finally {
    if (button) {
      button.disabled = false;
      button.removeAttribute("aria-busy");
    }
  }
}
const sceneAction = (name: string) => {
  if (name === "pet_interact") {
    void command("pet_interact", {});
    return;
  }
  if (["walk", "sleep", "wake", "rest"].includes(name)) {
    void command("activity", { name });
    return;
  }
  $(name)?.click();
};
const room = new Room(sceneAction),
  mobile = matchMedia("(max-width:700px)").matches,
  savedPower = localStorage.getItem("powerSave"),
  power = savedPower === null ? mobile : savedPower === "true";
for (const b of document.querySelectorAll<HTMLButtonElement>(
  ".actions button",
)) {
  // 图标名优先取显式 data-icon，其次工房点位 data-spot、后院点位 data-yard，再次起居动作。
  // 之前工房那四个按钮既没有 data-activity 也没有 id，全拿到 action-tea，五个图标都裂了；
  // 工会那几颗只带 data-guild-spot，也得显式写 data-icon，否则同样落到 action-tea。
  // 后院「种植 / 养鱼」只带 data-yard，漏了这一环就又变回茶壶（2026-11-09 修复）。
  const name =
      b.dataset.icon ||
      b.dataset.spot ||
      b.dataset.yard ||
      b.dataset.activity ||
      (b.id === "feed" ? "eat" : "tea"),
    icon = element("img");
  icon.src = "/assets/action-" + name + "-v1.svg";
  icon.alt = "";
  icon.width = 26;
  icon.height = 26;
  icon.addEventListener("error", () => icon.remove());
  b.prepend(icon);
}
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  width: 600,
  height: 800,
  backgroundColor: "#eaddc9",
  scene: room,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  fps: { target: 60, limit: power ? 30 : 60, forceSetTimeOut: false },
  render: { antialias: true, pixelArt: false },
  audio: { noAudio: true },
});
const arcadeUI = createArcadeUI({
  panel,
  body,
  open,
  api,
  enter: () => {
    if (joined) return true;
    void identityPanel();
    notice("先进入小屋，再来玩。");
    return false;
  },
});
// 电视功能已取消（用户 m08895「取消电视功能」）：按钮撤掉，arcade 模块留着以便日后恢复。
void arcadeUI;
game.events.once("room-ready", () => {
  document.querySelector(".loading")?.remove();
  if (world) room.sync(world);
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    game.loop.sleep();
    ws?.close();
    clearTimeout(reconnect);
  } else {
    game.loop.wake();
    void sync();
    connect();
  }
});
function connect() {
  if (document.hidden || (ws && ws.readyState < 2)) return;
  ws = new WebSocket(
    (location.protocol === "https:" ? "wss://" : "ws://") +
      location.host +
      "/api/room-events",
  );
  ws.onmessage = (ev) => {
    // 只在本账号状态 revision 真变大时才全量拉取，服务端心跳/其它广播不重复拉
    try {
      const msg = JSON.parse(String(ev?.data || ""));
      if (msg?.type === "revision" && typeof msg.revision === "number" && world && msg.revision <= world.revision) return;
    } catch {}
    void sync();
    arcadeUI.changed();
  };
  ws.onclose = () => {
    reconnect = setTimeout(connect, 5000);
  };
  ws.onerror = () => ws?.close();
}
connect();
void sync().then(() => {
  if (world?.entered) {
    joined = true;
    void history().then(() => render(world));
  } else if (world && !entryPrompted) {
    entryPrompted = true;
    void identityPanel();
  }
});
setInterval(() => {
  // 有 WebSocket 在线时把兜底轮询放宽到 20 秒一次；WS 断开时才用 5 秒轮询兜底
  if (!document.hidden && ws?.readyState !== 1) void sync();
}, 5000);
setInterval(() => {
  if (!document.hidden && ws?.readyState === 1) void sync();
}, 20000);
const clockTick = () => {
  $("clock").textContent =
    new Intl.DateTimeFormat("zh-CN", {
      timeZone: "Asia/Shanghai",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(new Date(Date.now() + (world?.serverTime ? room.offset : 0))) +
    " 北京时间";
};
setInterval(clockTick, 1000);
clockTick();
document
  .querySelectorAll<HTMLButtonElement>("[data-activity]")
  .forEach(
    (b) =>
      (b.onclick = () =>
        void command("activity", { name: b.dataset.activity }, b)),
  );
$("tea").onclick = (e) =>
  void command(
    "activity",
    { name: "tea" },
    e.currentTarget as HTMLButtonElement,
  );
$("fridge").onclick = () => {
  room.toggleFridge();
  $("fridge").setAttribute("aria-expanded", String(room.fridgeOpen));
};
$("feed").onclick = () => {
  if (!world) return;
  open("给她放点吃的");
  const count = element(
      "p",
      "已放 " + world.kitchen.total + " / 12 份",
      "subtle",
    ),
    grid = element("div", "", "food-grid");
  body.append(count, grid);
  body.prepend(element("p", "今日菜单 · " + world.kitchen.menuDay, "subtle"));
  const feedingCount = element("p", "", "subtle");
  const updateFeedingCount = () => {
    feedingCount.textContent = `今天 ${world.feeding.visitors} 位访客放了 ${world.feeding.portions} 份`;
  };
  updateFeedingCount();
  for (const f of world.kitchen.items
    .filter((f: any) => f.availableToday !== false)
    .sort((a: any, b: any) => Number(b.gain === 30) - Number(a.gain === 30))) {
    const box = element("div", "", "food-slot"),
      img = element("img");
    img.src = f.icon || "/assets/" + f.id + "-v1.svg";
    img.alt = f.label;
    const n = element("small", "剩 " + f.count + " 份"),
      b = element("button", "放进去");
    b.disabled = world.kitchen.total >= 12;
    b.onclick = async () => {
      if (
        await command(
          "restock",
          { item: f.id, menuDay: world.kitchen.menuDay },
          b,
        )
      ) {
        n.textContent =
          "剩 " +
          world.kitchen.items.find((x: any) => x.id === f.id).count +
          " 份";
        count.textContent = "已放 " + world.kitchen.total + " / 12 份";
        updateFeedingCount();
        if (world.kitchen.total >= 12)
          grid.querySelectorAll("button").forEach((x) => (x.disabled = true));
      }
    };
    box.append(img, element("span", f.label), n, b);
    grid.append(box);
  }
  body.append(feedingCount);
};
// 用户 m04920「背包功能放到装备这边」：客厅工具栏那颗「背包」按钮撤了，
// 改由装备页里的「随身背包 · N / 6」一行六格承担。这里不再有独立入口。
$("souvenirs").onclick = () => {
  open("带回的小东西");
  if (!world?.souvenirs.length) {
    body.append(element("p", "还没有带回小东西。"));
    return;
  }
  // 用户 m09771 全量巡检：这一页会越攒越长，顶上钉一行件数，滚下去也知道有多少。
  // 2026-11-29 鱼鱼 fb:mx147o2l：「山坡上的一片花瓣」三份、「一小块旧蜂巢」两份 ——
  // 每次出门都可能带回同名小物，逐条铺开看起来像重复了。这里按名字合并成一行带数量，
  // 只保留最近一次的时间，件数写在名字后面。
  const grouped = new Map<string, { label: string; at: number; n: number }>();
  for (const s of world.souvenirs) {
    const g = grouped.get(s.label);
    if (g) {
      g.n += 1;
      if (s.at > g.at) g.at = s.at;
    } else grouped.set(s.label, { label: s.label, at: s.at, n: 1 });
  }
  const rows = [...grouped.values()].sort((a, b) => b.at - a.at);
  const head = element("div", "", "list-head");
  head.append(
    element(
      "p",
      `一共 ${world.souvenirs.length} 件 · ${grouped.size} 种。`,
      "subtle",
    ),
  );
  body.append(head);
  for (const s of rows)
    body.append(
      element(
        "p",
        s.label +
          (s.n > 1 ? ` ×${s.n}` : "") +
          " · " +
          new Date(s.at).toLocaleDateString("zh-CN", {
            timeZone: "Asia/Shanghai",
          }),
      ),
    );
  splitPanelScroll(body, ".list-head");
};
$("note")?.addEventListener("click", () => {});
const noteButton = element("button");
noteButton.id = "note";
noteButton.hidden = true;
document.body.append(noteButton);
noteButton.onclick = () => {
  open("桌上的便条");
  const paper = element("article", "", "travel-note-paper");
  paper.append(
    element("p", world?.travel.note || "她已经回家啦。", "travel-note-body"),
    element("div", "— 大肥鱼", "travel-note-sign"),
  );
  body.append(paper);
};
$("album").onclick = () => {
  open("旅行相册");
  // 用户 m09771 全量巡检：相册几十张、滚很长，顶上钉一行件数（还有额度提示也放这儿），
  // 滚下去也知道一共多少张。跟素材图鉴/配方架同一套 sticky 做法。
  const head = element("div", "", "list-head");
  if (world?.drawing?.verificationRequired)
    head.append(
      element(
        "p",
        "GPT额度等待恢复，豆包需要完成网页验证。照片记录已保留。",
        "subtle",
      ),
    );
  else if (world?.drawing?.fallbackProvider === "doubao")
    head.append(
      element("p", "GPT额度等待恢复，这段时间由豆包补拍照片。", "subtle"),
    );
  else if (world?.drawing?.waiting)
    head.append(
      element(
        "p",
        "照片还在等生图额度恢复，预计 " +
          new Date(world.drawing.retryAt).toLocaleString("zh-CN", {
            timeZone: "Asia/Shanghai",
            month: "numeric",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }) +
          " 后补试。旅行和拍照记录都已保留。",
        "subtle",
      ),
    );
  if (!world?.photos.length) {
    body.append(element("p", "还没有旅行照片。"));
    return;
  }
  head.append(
    element("p", `一共 ${world.photos.length} 张，按拍下来的先后从新到旧。`, "subtle"),
  );
  body.append(head);
  const grid = element("div", "", "album-grid");
  body.append(grid);
  for (const p of [...world.photos].reverse()) {
    const b = element("button"),
      img = element("img");
    img.src =
      "/room-photo/" +
      p.photoId +
      "/thumb?v=" +
      encodeURIComponent(p.assetVersion || "original");
    img.alt = p.place;
    img.loading = "lazy";
    b.append(img, element("small", p.place));
    b.onclick = () => {
      open(p.place);
      // 用户 m00692 第 2 条「图太大显示不全，改成左右分栏左边显示照片，
      // 右边显示说明和照片时间」：照片塞进左边可视区（contain 不裁切），
      // 说明走右侧那一列，跟工房的简介栏用同一套骨架。
      const large = element("img");
      large.src =
        "/room-photo/" +
        p.photoId +
        "?v=" +
        encodeURIComponent(p.assetVersion || "original");
      large.alt = p.place;
      const frame = element("div", "", "album-view");
      frame.append(large);
      body.append(frame);

      aside.classList.add("album-info");
      aside.append(
        element("p", p.place, "album-place"),
        element(
          "p",
          new Date(p.capturedAt).toLocaleString("zh-CN", {
            timeZone: "Asia/Shanghai",
            year: "numeric",
            month: "numeric",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }),
          "subtle",
        ),
        element("p", p.caption || "", "subtle"),
      );
      const back = element("button", "← 回相册") as HTMLButtonElement;
      back.type = "button";
      back.onclick = () => $("album").click();
      aside.append(back);
      aside.hidden = false;
    };
    grid.append(b);
  }
  splitPanelScroll(body, ".list-head");
};
$("diary").onclick = async () => {
  const g = open("鱼鱼的日记 ✿");
  await openDiary({
    panel,
    body,
    api,
    canRead: !!identity.canReadDiary,
    isCurrent: () => g === generation && panel.open,
  });
};
async function copyVerification(text: string) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
  } catch {}
  const area = element("textarea");
  area.value = text;
  area.className = "copy-fallback";
  body.append(area);
  area.focus();
  area.select();
  const copied = document.execCommand("copy");
  area.remove();
  if (!copied) throw Error("请长按验证语句复制");
}
async function identityPanel() {
  const g = open(identity.accountLabel ? `当前：${identity.accountLabel}` : identity.verified ? "已关联QQ" : "选择玩家账号");
  const accountBox = element("div", "", "account-choices");
  for (const [id, label, desc] of [["host", "鱼鱼账号", "鱼鱼的真实存档与进度"], ["test", "测试账号", "独立存档 · 可浏览全部地图"], ["guest", "新的访客账号", "新建独立玩家存档"]]) {
    const btn = element("button", label, id === identity.playerId ? "is-current" : "") as HTMLButtonElement;
    btn.type = "button";
    btn.dataset.account = id;
    btn.title = desc;
    btn.disabled = id === identity.playerId;
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        const r = await api("select-account", { account: id });
        accountEpoch++;
        syncing = false;
        identity = r.identity;
        joined = true;
        titleBaseline = null;
        roomBooted = false;
        panel.close();
        await sync();
        await history();
        notice(`${identity.accountLabel}已切换。`);
      } catch (e) { notice((e as Error).message); btn.disabled = false; }
    };
    accountBox.append(btn);
  }
  body.append(element("p", "每个账号都有独立世界与存档，切换不会覆盖其他人的进度。", "subtle"), accountBox, element("hr"));
  if (identity.verified) {
    body.append(element("p", "QQ记忆已关联。", "subtle"));
    const out = element("button", "退出当前身份");
    out.onclick = async () => {
      try {
        await api("logout");
        accountEpoch++;
        syncing = false;
        identity = {};
        joined = false;
        $("chatLog").replaceChildren();
        await sync();
        void identityPanel();
      } catch (e) {
        notice((e as Error).message);
      }
    };
    body.append(out);
    return;
  }
  const choices = element("div", "", "entry-choices"),
    verify = element("button", "QQ验证", "entry-primary"),
    guest = element("button", "访客进入");
  choices.append(verify, guest);
  body.append(
    element("p", "验证QQ，接上你们之前的聊天。也可以先来做客。", "subtle"),
    choices,
  );
  const form = element("form", "", "verify-form"),
    input = element("input");
  form.hidden = true;
  input.inputMode = "numeric";
  input.autocomplete = "off";
  input.placeholder = "输入你的 QQ 号";
  input.setAttribute("aria-label", "你的QQ号");
  input.pattern = "[1-9][0-9]{4,11}";
  input.required = true;
  const enter = element("button", "获取验证语句");
  enter.type = "submit";
  form.append(input, enter);
  const status = element("p", "", "subtle");
  status.setAttribute("role", "status");
  const instructions = element("div", "", "verification-result");
  instructions.hidden = true;
  body.append(form, instructions, status);
  verify.onclick = () => {
    form.hidden = false;
    verify.setAttribute("aria-pressed", "true");
    input.focus();
  };
  guest.onclick = async () => {
    guest.disabled = true;
    try {
      const r = await api("enter", { qq: "" });
      if (g !== generation) return;
      accountEpoch++;
      syncing = false;
      identity = r.identity;
      joined = true;
      panel.close();
      await sync();
      await history();
      render(world);
    } catch (e) {
      if (g === generation) status.textContent = (e as Error).message;
    } finally {
      guest.disabled = false;
    }
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    enter.disabled = true;
    status.textContent = "正在准备验证…";
    try {
      const r = await api("enter", { qq: input.value.trim() });
      if (g !== generation) return;
      identity = r.identity;
      joined = true;
      const challenge = await api("challenge");
      if (g !== generation) return;
      instructions.replaceChildren();
      instructions.hidden = false;
      const masked = String(challenge.botQQ || "").replace(
        /^(\d{3})\d+(\d{3})$/,
        "$1****$2",
      );
      const command = element("pre", challenge.command, "verification-command");
      const copy = element("button", "一键复制验证语句"),
        check = element("button", "我已发送，检查验证");
      copy.type = check.type = "button";
      copy.onclick = async () => {
        try {
          await copyVerification(challenge.command);
          copy.textContent = "已复制";
        } catch (e) {
          status.textContent = (e as Error).message;
        }
      };
      check.onclick = async () => {
        check.disabled = true;
        try {
          const result = await api("identity");
          if (g !== generation) return;
          identity = result.identity;
          if (identity.verified) {
            panel.close();
            await sync();
            await history();
            render(world);
            notice("QQ记忆已关联。");
          } else status.textContent = "还没有收到验证消息，请发送后再检查。";
        } catch (e) {
          if (g === generation) status.textContent = (e as Error).message;
        } finally {
          check.disabled = false;
        }
      };
      instructions.append(
        element(
          "p",
          "私聊大肥鱼" +
            (masked ? "（" + masked + "）" : "") +
            "，发送下面这句话：",
        ),
        command,
        copy,
        check,
      );
      status.textContent = "验证成功后，才会关联这个QQ号的记忆。";
    } catch (e) {
      if (g === generation) status.textContent = (e as Error).message;
    } finally {
      enter.disabled = false;
    }
  };
}
$("identity").onclick = () => void identityPanel();
function bubble(role: string, text: string) {
  $("chatLog").append(element("div", text, "bubble " + role));
  $("chatLog").scrollTop = $("chatLog").scrollHeight;
}
async function history() {
  try {
    const r = await api("history");
    // 只有明确带回了当前有效玩家身份才覆盖；旧桥接空壳 {verified:false} 不许把已切换的账号身份冲掉。
    if (r.identity && (r.identity.playerId || (!identity.playerId && r.identity.accountLabel))) {
      identity = r.identity;
    }
    joined = r.entered !== false;
    $("chatLog").replaceChildren();
    for (const m of r.messages) bubble(m.role, m.text);
  } catch {
    joined = false;
  }
}
let chatPending: { text: string; id: string } | null = null;
$<HTMLFormElement>("chatForm").onsubmit = async (e) => {
  e.preventDefault();
  if (!joined) {
    void identityPanel();
    return;
  }
  const input = $<HTMLInputElement>("chatInput"),
    text = input.value.trim();
  if (!text) return;
  const b = $<HTMLButtonElement>("chatSend");
  b.disabled = true;
  const id = chatPending?.text === text ? chatPending.id : newRequestId();
  if (!chatPending || chatPending.id !== id) bubble("user", text);
  chatPending = { text, id };
  try {
    const r = await api("chat", { text, requestId: id });
    bubble("assistant", r.message.text);
    input.value = "";
    chatPending = null;
  } catch (e) {
    notice((e as Error).message);
  } finally {
    b.disabled = false;
  }
};
$("settings").onclick = () => {
  open("小屋设置");
  const line = element("label", "", "settings-row"),
    input = element("input");
  input.type = "checkbox";
  input.checked =
    localStorage.getItem("powerSave") === null
      ? mobile
      : localStorage.getItem("powerSave") === "true";
  input.onchange = () => {
    localStorage.setItem("powerSave", String(input.checked));
    game.loop.setFPSLimit(input.checked ? 30 : 60);
  };
  line.append(input, element("span", "30 FPS 节能模式"));

  // 冰箱自动补货（2026-11-07 用户要求）。开关状态存在世界存档里，不是 localStorage
  // —— 因为真正补货的是服务端的 settle，浏览器关了它也得继续管。
  const autoLine = element("label", "", "settings-row"),
    autoInput = element("input");
  autoInput.type = "checkbox";
  autoInput.id = "autoRestockToggle";
  autoInput.checked = world?.kitchen?.autoRestock?.enabled === true;
  autoInput.onchange = async () => {
    const want = autoInput.checked;
    autoInput.disabled = true;
    const ok = await command("auto_restock", { enabled: want });
    autoInput.disabled = false;
    // 服务端没接受就还原勾选，别让界面撒谎
    if (!ok) autoInput.checked = !want;
  };
  const autoText = element("span", "冰箱自动补货");
  const autoHint = element(
    "div",
    "少于 4 份时自动按今日菜单补到 6 份，3 小时最多一次。",
    "meta",
  );
  autoHint.style.padding = "0 0 4px 28px";
  autoLine.append(autoInput, autoText);
  // 用户 m09771 全量巡检：设置页现在多了一块「播报」，两个开关跟着滚走就不好找了。
  // 把两个开关收进 sticky 顶栏（播报区在下面滚）。
  const head = element("div", "", "list-head");
  head.append(line, autoLine, autoHint);
  body.append(head);

  // ── 播报设置（用户 m00476 第 2 条）：原来在工具条上单开一颗按钮，
  // 现在并进「设置」，跟其它小屋开关放一起。渲染逻辑还在 bulletin.ts 里，
  // 这里只是给它一个容器。
  body.append(element("p", "播报", "subtle"));
  const bulletinHost = element("div", "", "bulletin-host");
  body.append(bulletinHost);
  bulletinUI.mount(bulletinHost);
  splitPanelScroll(body, ".list-head");
};

// ── 场景：客厅 / 炼金工房 / 后院 / 冒险者工会 ───────────────
// 工房、后院、工会都是静态底图 + 热区，Phaser 画布留在下面不动。切过去时把画布
// 和它的加载提示一起藏掉，切回来再放开 —— 不销毁场景，回来时状态和位置都还在。
//
// 用户 m00703：底部一条统一的场景条（工房 / 房间 / 后院 / 城区 / 出城），
//   · 当前所在的那个不显示；
//   · 在工会这类「外面」的地方只留「工房」一个口，回到工房才能切内部地图；
//   · 工会不再有直达按钮，得从城区地图走过去。
const workshopView = $("workshop");
const yardView = $("yard");
const guildView = $("guild");
// 旅社场景（用户 m15791）：和工房同级的一间屋子，只需睡觉 / 炼金 / 柜台传送。
const innView = $("inn");
// 集市场景（用户 m20910）：和公会一样是能进去的地方，只是菜单只留买卖。
const marketView = $("market");
const airshipView = $("airship");
const workshopUI = createWorkshopUI({
  open,
  body,
  aside,
  command,
  notice,
  world: () => world,
});
// 关掉弹窗就把工房面板的内部状态清干净（用户 m00476 第 7 条）：
// 不然点过一件东西、关掉、再开别的面板，右边的简介还挂着上一条。
onPanelClose(() => workshopUI.reset());
const guildUI = createGuildUI({
  open,
  body,
  command,
  notice,
  world: () => world,
});
// 校长办公室（2026-12-26 用户 m02307）：学分兑换 + 四叶草线。
let principalUIRef: { show: () => void } | null = null;
const principalUI = createPrincipalUI({ open, body, command, notice, world: () => world });
principalUIRef = principalUI;
// 空港船坞（2026-12-28）：浮空群岛主线「云海造船」接/交 + 船坞工票兑料包。
let shipyardUIRef: { show: () => void } | null = null;
const shipyardUI = createShipyardUI({ open, body, command, notice, world: () => world });
shipyardUIRef = shipyardUI;
const mageHomeUI = createMageHomeUI({
  open, body, command, notice, world: () => world,
  setHome: () => command("set_home", { city: "skyport" }),
});
// 萨林城（用户 m10638）：点地图上的地点看说明，工房/公会可以直接进。
const cityUI = createCityUI({
  open,
  body,
  command,
  notice,
  world: () => world,
  enter: (room, placeId) => {
    panel.close();
    // 用户 m12773「湖畔工坊不是炼金工房，你就当成一个小店，有炼金配方可以买」。
    // recipeshop 不进场景，直接开公会那套面板、只显示「配方小铺」那一段。
    if (room === "recipeshop") {
      guildUI.show("recipeshop");
      return;
    }
    // 铁匠铺（用户 m05892「熔炉工房进去怎么变成炼金工房了，这个是铁匠铺」）：
    // 和小店一样不进场景，直接开公会面板的「铁匠铺」那一段。
    if (room === "smith") {
      guildUI.show("smith");
      return;
    }
    // 飞空艇码头（用户 m04420 第 3 条）：换区域/换城原来靠区域页那两排页签，
    // 页签删了之后这条路只剩城里那个 port 设施 —— 点了弹码头面板（openPort）。
    // 注意不能走 showRoom("harbor")：index.html 里根本没有 #harbor 这个场景块。
    if (room === "harbor") {
      openPort(placeId);
      return;
    }
    // 上级城里能进的屋子：公会、旅社（用户 m15791），工房。其余（空港/码头）没有场景，
    // city.ts 那边已经换成灰按钮「此区域尚未开放」，这里不再兜底成工房 ——
    // 兜底会让用户以为点了码头却进了工房（用户 m16948）。
    if (room === "principal") {
      principalUIRef?.show();
      return;
    }
    if (room === "shipyard") {
      shipyardUIRef?.show();
      return;
    }
    if (room === "magehome") {
      mageHomeUI.show();
      return;
    }
    // 2026-12-27：学园宿舍已经设为家时，从城区点「回家」走的是和萨林一样的整套家场景
    // （房间/工房/后院），不要再落回旅社外壳 #inn。宿舍不是家时仍是旅社。
    if (room === "inn") {
      const reg = (world as any)?.region || {};
      const base = reg.base || (world as any)?.city?.id || "salin";
      if (["manaliaacad", "skyport"].includes(base) && base === (reg.home || "salin")) {
        showRoom("workshop");
        return;
      }
      showRoom("inn");
      return;
    }
    if (room === "guild" || room === "workshop" || room === "market") showRoom(room);
  },
  // 旅社借锅（用户 m03131）：直接在弹窗里换成炼金大锅，开火走「只烧这趟路上
  // 采的料」那条限定。不跳 3D 场景 —— 旅社是城里的设施，人还站在街上。
  cookInn: () => workshopUI.cookInn(),
  // 城内图 → 回大地图（用户 m08051）。regionUI 在下面才 const 出来，
  // 这里只能写成惰性箭头：真正被点到时它早就初始化好了，不会踩 TDZ。
  openRegion: (id?: string) => regionUI.openArea(id),
});
// 区域大地图（用户 m10638 第 8 条）：从「出城」进去先看整片大陆，
// 点萨林进城市地图，点野外点直接跳到那个地点的详情。
const regionUI = createRegionUI({
  open,
  body,
  command,
  notice,
  world: () => world,
  openCity: (id?: string) => cityUI.open(id),
  openPlace: (id: string) => openGather(id),
});
const airshipUI = createAirshipUI({
  open,
  body,
  command,
  notice,
  world: () => world,
  workshopUI,
  gardenOpen: () => gardenUI.open(),
  pondOpen: () => pondUI.open(),
  openRegion: () => regionUI.open(),
});
// 飞空艇入口（在码头面板顶部「上自己的飞空艇」），以及上船/下船按钮
async function enterOwnAirship() {
  const a = (world as any)?.airship;
  if (!a?.owned) { notice("八件飞空艇部件全部炼成后，就能拥有自己的飞空艇。"); return; }
  if (a?.aboard) { panel.close(); showRoom("airship"); return; }
  const ok = await command("airship_act", { act: "board" });
  if (ok) { panel.close(); showRoom("airship"); }
}
$("airshipLeaveBtn")?.addEventListener("click", async (e) => {
  const ok = await command("airship_act", { act: "leave" }, e.currentTarget as HTMLButtonElement);
  if (ok) { notice("下船回到了城里。"); showRoom(homeScene()); }
});
$("airshipBackCityBtn")?.addEventListener("click", () => {
  showRoom(homeScene());
});
// 后花园（用户 m13588）：自己种草药，到时间就熟。
const gardenUI = createGardenUI({
  open,
  body,
  command,
  notice,
  world: () => world,
});
// 鱼池（用户 m00703 第 11 条）：和草药园并列，2 个格子先养着。
const pondUI = createPondUI({
  open,
  body,
  command,
  notice,
  world: () => world,
});
// 播报设置（用户 m14499 第 6 条 A）：选发哪个群/私聊，或临时静音。
// 现在挂在「设置」面板里（用户 m00476 第 2 条），mount() 给哪儿就画到哪儿。
const bulletinUI = createBulletinUI({
  open,
  body,
  notice,
  world: () => world,
  reload: async () => {
    const next = await api("state");
    showBuildTag(next.buildAt);
    render(next);
  },
});

type Scene = "living" | "workshop" | "yard" | "guild" | "inn" | "market" | "airship";
// 场景条上的五颗按钮：内部三间 + 城区 + 出城
const SCENE_IDS: Record<string, Scene | null> = {
  sceneHome: "living",
  sceneWorkshop: "workshop",
  sceneYard: "yard",
};
let currentRoom: Scene = "living";
// 用户 m15041「游戏启动默认在工房，不要在房间」：进游戏第一次拿到 world 时直接切工房。
// 注意不能只在上面把初值改成 "workshop" —— showRoom() 开头有 `next === currentRoom`
// 的早退，初值一致时会把首次渲染整个跳过（DOM 里 #workshop 还带着 hidden，
// 画布还亮着），看起来就像「没生效」。
let roomBooted = false;
// 换据点后「家」会换人（萨林工房 ↔ 别城旅社）。此刻若正站在家里，就跟过去；
// 站在城区/公会/旅社对话框里则不动，免得手一抖把人从刚点开的面板里弹出去。
let homeSlotSeen: Scene | null = null;
let innBaseSeen = "";
function applyHomeScene(w: World) {
  const want = homeScene();
  const curBase = String((w as any)?.region?.base || (w as any)?.city?.id || "salin");
  // 换城了但家和当前场景都还是 inn：也要刷新 inn 里的城名/提示/设为家按钮
  if (innBaseSeen && innBaseSeen !== curBase && currentRoom === "inn") {
    innBaseSeen = curBase;
    homeSlotSeen = want;
    syncInnScene();
    return;
  }
  innBaseSeen = curBase;
  if (currentRoom === "inn" && want === "workshop") {
    showRoom("workshop");
    return;
  }
  if (homeSlotSeen === null) {
    homeSlotSeen = want;
    return;
  }
  if (homeSlotSeen === want) return;
  homeSlotSeen = want;
  if (!roomBooted) return;
  if (currentRoom === "living" || currentRoom === "workshop" || currentRoom === "yard" || currentRoom === "inn") {
    showRoom(want);
  }
}
function showRoom(next: Scene) {
  if (!workshopView || !yardView || !guildView || !innView || !marketView) return;
  if (next === currentRoom && roomBooted) return;
  currentRoom = next;
  roomBooted = true;
  const canvas = game.canvas;
  if (canvas) canvas.style.visibility = next === "living" ? "" : "hidden";
  workshopView.hidden = next !== "workshop";
  yardView.hidden = next !== "yard";
  guildView.hidden = next !== "guild";
  innView.hidden = next !== "inn";
  marketView.hidden = next !== "market";
  if (airshipView) airshipView.hidden = next !== "airship";
  // 动作条 / 工具条按场景切换：靠 body 上的 class，CSS 决定显示哪一组。
  document.body.classList.toggle("in-workshop", next === "workshop");
  document.body.classList.toggle("in-yard", next === "yard");
  document.body.classList.toggle("in-guild", next === "guild");
  document.body.classList.toggle("in-inn", next === "inn");
  document.body.classList.toggle("in-market", next === "market");
  if (next === "guild") syncGuildScene();
  if (next === "inn") syncInnScene();
  if (next === "market") syncMarketScene();
  if (next === "airship") airshipUI.syncScene();
  syncSceneBar();
}

// 集市场景（用户 m20910）：五城共用一张 600×800 集市街景，左上角写城名，
// 免得在赤崖港和在萨林看着一模一样。
function syncMarketScene() {
  const w = world as any;
  const name = w?.city?.name || "";
  const label = $("marketCity");
  if (label) label.textContent = name ? `${name} · 集市` : "集市";
  const hint = $("marketHint");
  if (hint) hint.textContent = "摊子上什么都有一点，跟公会小卖部不是同一批货。点摊子看今天卖什么。";
}

// 旅社场景按据点城换底图 + 三块热区（用户 m15791）。
// 图是 720x540 横构图，用 object-fit: contain（见 .workshop-frame 的原生规则），
// 城名浮在左上角，免得分不清自己住进了哪家。
function syncInnScene() {
  // 2026-12-27 用户：「房间炼金工房后院，仓库是全套的，和家一样」——
  // 学园宿舍设成家之后走的是和萨林一样的完整三间（房间/工房/后院），不会再落进 #inn。
  // 这里只剩「人在学园城、但家不在这儿」的学园宿舍 —— 此时它只是旅社。
  const w = world as any;
  const name = w?.city?.name || "";
  const atDorm = (w?.region?.base || w?.city?.id || "salin") === "manaliaacad";
  const baseIsSky = (w?.region?.base || w?.city?.id || "salin") === "skyport";
  const art = $("innArt") as HTMLImageElement | null;
  if (art) {
    // 学园宿舍：换成学园宿舍那张图；别的城仍是通用的旅社图。
    const want = atDorm ? "/assets/city-manaliaacad-inn.webp" : "/assets/city-inn.webp";
    if (art.getAttribute("src") !== want) art.setAttribute("src", want);
  }
  const label = $("innCity");
  if (label) label.textContent = atDorm ? `${name} · 学园宿舍` : baseIsSky ? `${name} · 船坞住所` : name ? `${name} · 旅社` : "旅社";
  const hint = $("innHint");
  // 云港安家改为「魔导工房」任务链购买（magehome.ts），旅社不再直接卖云港的家
  const atSkyHome = false;
  if (hint) hint.textContent = atDorm
    ? "学园宿舍 · 还不是你的家：床能睡觉，炼金锅能借（只烧这趟路上采的料）。点「设为家」就能住进来"
    : atSkyHome
      ? "船坞住所 · 云港可设为家的住处：点右侧「设为家」就能搬进来（带自己的工房和后院）"
      : "旅社 · 过路落脚的地方（普通旅社不能设为家）：床能睡觉，炼金锅能借（只烧这趟路上采的料）。";
  // 2027-01-02 用户 m03179：只有马纳利亚宿舍 / 云港船坞住所显示「设为家」，普通旅社直接藏掉这颗按钮
  const setHomeBtn = document.querySelector('[data-inn-spot="sethome"]') as HTMLElement | null;
  if (setHomeBtn) setHomeBtn.hidden = !(atDorm || atSkyHome);
}
// 公会场景（用户 m16831「所有的冒险者工会进入后都恢复原来的背景图，还有点击区域」）。
// 五座城共用同一张 600×800 竖图 + 四个图内热区（委托板 ×2 / 前台 / 小卖部），
// 不再按城换横图 —— 那套是我上一轮自己加的，他不要。
function syncGuildScene() {
  const w = world as any;
  const name = w?.city?.name || "";
  const art = $("guildArt") as HTMLImageElement | null;
  if (art) {
    // 只是切回旧图（万一被别的路径改过 src），热区百分比是按这张图的构图标的。
    if (!art.src.includes("guild-v2-small.webp")) {
      art.src = "/assets/guild-v2-small.webp";
      art.alt = "冒险者工会：千问娘在柜台后，墙上是任务布告栏，右侧是小卖部货架";
    }
    art.dataset.city = w?.city?.id || "";
  }
  // 城名胶囊已经随 markup 一起去掉；这里只在 <p id="guildCity"> 还在时才写，
  // 留个兼容分支免得老 bundle 缓存下报 null。
  const label = $("guildCity");
  if (label) label.textContent = name ? `${name} · 冒险者工会` : "冒险者工会";
}
// 场景条按「现在在哪儿」决定显哪几颗（用户 m00703）。
// 内部三间互相切换，自身那颗不显示；站在工会这种外面地方只给「工房 / 城区 / 出城」
// —— 房间和后院得先回工房才切得过去，但城区和出城是「去哪儿」不是「哪间屋」，
// 在工会里也该能直接走（用户 m07575「漏了城区和出城」）。
// 用户 m16831：「萨林的据点是工坊 / 其他城市的据点是旅社（另外记得不能切换到后院和房间）」
// ⇒ 「家」那一颗按钮随据点变：萨林是工房（#workshop），别的城是旅社（#inn）。
// 站在旅社据点时，房间和后院两颗直接藏掉 —— 那两间屋子只在萨林工房那套里存在。
// 2026-12-26：家看「激活的家据点」w.home（萨林工房 / 学园宿舍都是家，带后院）；
// 别处的旅社不是家。以前写成「萨林以外都是旅社」，学园宿舍要加后院就得改成这个。
function homeScene(): Scene {
  const w = world as any;
  const home = w?.region?.home || "salin";
  const base = w?.region?.base || w?.city?.id || "salin";
  if (base === "salin") return "workshop"; // 萨林的场景永远是工房（是不是「家」看 home）
  // 2026-12-27 用户：「房间炼金工房后院，仓库是全套的，和家一样」——
  // 学园宿舍 / 云港船坞住所设为家时也是完整三间（房间/工房/后院）。
  if (base === home && (home === "manaliaacad" || home === "skyport")) return "workshop";
  return "inn";
}
function syncSceneBar() {
  const bar = $("sceneBar");
  if (!bar) return;
  const w = world as any;
  const homeId = w?.region?.home || "salin";
  const base = w?.region?.base || w?.city?.id || "salin";
  const atHome = base === homeId;
  // 2026-12-27：家里那一颗直接问 homeScene()，和点下去会进哪间保持一致：
  // 萨林永远是工房；学园宿舍设成家之后也是工房；没设成家时才是旅社(#inn)。
  const home: Scene = homeScene();
  // 完整的「房间 / 工房 / 后院」三间只在自家（基地=已激活的家）才有；
  // 旅社和还没设为家的学园宿舍不能切到房间和后院。
  const fullHouse = atHome && home === "workshop";
  const interior =
    currentRoom === "living" ||
    currentRoom === "workshop" ||
    currentRoom === "yard" ||
    currentRoom === "inn" ||
    currentRoom === "airship";
  bar.hidden = false;
  for (const [id, scene] of Object.entries(SCENE_IDS)) {
    const btn = $(id) as HTMLButtonElement | null;
    if (!btn) continue;
    // 「工房」那颗按钮兼职当「家」：家是萨林工房 / 学园宿舍(后院) / 别处旅社。
    const target: Scene = id === "sceneWorkshop" ? home : (scene as Scene);
    if (id === "sceneWorkshop") btn.textContent = home === "workshop" ? "工房" : "旅社";
    // 旅社据点（或还没设为家的学园宿舍）没有房间/后院这两间屋子。
    if ((id === "sceneHome" || id === "sceneYard") && !fullHouse) {
      btn.hidden = true;
      continue;
    }
    const show = interior ? target !== currentRoom : target === home;
    btn.hidden = !show;
    btn.classList.toggle("is-current", target === currentRoom);
  }
  for (const id of ["sceneCity", "sceneOut"]) {
    const btn = $(id) as HTMLButtonElement | null;
    if (btn) btn.hidden = false;
  }
  const door = $("sceneWorkshop") as HTMLButtonElement | null;
  if (door) {
    const used = world?.workshop?.capacity?.used ?? 0;
    door.dataset.count = used ? String(used) : "";
    door.toggleAttribute("data-has-stuff", used > 0);
  }
}
const showWorkshop = (next: boolean) => showRoom(next ? "workshop" : "living");
const showGuild = () => showRoom("guild");

// 等级条（用户 m02685/m03197）：炼金与战斗两条线分开记。
// 一阶/二阶/三阶决定能炼什么配方、能学什么技能、能接什么委托，所以摆在状态条下面常驻。
function syncLevels(w: World) {
  const bar = $("levelBar");
  if (!bar) return;
  const lv = (w as any).levels;
  if (!lv) {
    bar.replaceChildren();
    return;
  }
  const rows: Array<[string, any, boolean]> = [
    ["战斗", lv.battle, true],
    ["炼金", lv.alchemy, false],
  ];
  const next: HTMLElement[] = [];
  for (const [name, track, isBattle] of rows) {
    if (!track) continue;
    const item = element("div", "", "level-item" + (isBattle ? " is-battle" : ""));
    item.append(
      element("strong", name, ""),
      // 用户 m05744 第 1 条「留C就行了 一阶不需要」：
      // 只写 C/B/A/M/S/EX 这个阶位字母 + 级数，「一阶」那三个字删掉。
      element("span", (TIER_KEY[track.tier] || "") + " · " + track.level + "级", ""),
    );
    const trackBox = element("span", "", "lv-track");
    const fill = element("i", "", "lv-fill");
    fill.style.width = (track.maxed ? 100 : Math.round((track.progress || 0) * 100)) + "%";
    trackBox.append(fill);
    item.append(trackBox);
    item.append(
      element("span", track.maxed ? "满了" : track.exp + "/" + track.need, "lv-cap"),
    );
    // 怪物图鉴（用户 m04313）原先挂在战斗那一行末尾的「怪物」胶囊上；
    // 用户 m13798「怪物按钮放到技能后面」把它挪进常驻菜单，这里不再重复渲染。
    item.title =
      name +
      " Lv" +
      track.level +
      "（" +
      track.tierLabel +
      "）" +
      (track.maxed ? " · 已满级" : " · 距下一级还差 " + (track.need - track.exp));
    next.push(item);
  }
  bar.replaceChildren(...next);
}
$("sceneHome")?.addEventListener("click", () => showRoom("living"));
$("sceneWorkshop")?.addEventListener("click", () => showRoom(homeScene()));
$("sceneYard")?.addEventListener("click", () => showRoom("yard"));
$("sceneCity")?.addEventListener("click", () => cityUI.open());
// 出城 = 区域大地图，从那儿挑地方；不再有「出门采集」那颗单独的工具按钮。
$("sceneOut")?.addEventListener("click", () => regionUI.openArea());
// 2026-12-26：把当前这座工房/宿舍设为唯一激活的家（带后院的那个）。
$("setHomeBtn")?.addEventListener("click", (e) => {
  const btn = e.currentTarget as HTMLButtonElement;
  const b = (world as any)?.region?.base || (world as any)?.city?.id || "salin";
  void command("set_home", { city: b }, btn);
});

for (const spot of document.querySelectorAll<HTMLButtonElement>(
  "#workshop .hotspot, [data-spot][data-room='workshop']",
)) {
  spot.onclick = () => {
    workshopUI.show(spot.dataset.spot || "chest");
  };
}
// ── 常驻菜单（用户 m02927）：配方 / 图鉴 / 技能 / 装备，四间房都能开 ──
// 原来「装备」「素材图鉴」在工具条里、「学习」「训练」在工房动作条里，
// 站在后院或工会就够不着；现在统一放到经验值右边，跟场景无关。
for (const b of document.querySelectorAll<HTMLButtonElement>(
  "#menuBar [data-menu]",
)) {
  b.onclick = () => {
    const menu = b.dataset.menu || "chest";
    // 用户 m05554「在这边加一个任务还有成就的入口」：这两颗开的是工会那套面板
    // （委托 / 成就的实现在 guild.ts 里），不走工房。
    if (menu === "task" || menu === "ach") {
      guildUI.show(menu);
      return;
    }
    workshopUI.show(menu);
  };
}
// ── 后院：两个热区（草药园 / 鱼池）分别开各自的面板 ──
for (const spot of document.querySelectorAll<HTMLButtonElement>(
  "#yard .hotspot, [data-yard][data-room='yard']",
)) {
  spot.onclick = () => {
    if (spot.dataset.yard === "fish") pondUI.open();
    else gardenUI.open();
  };
}
// ── 冒险者工会：三个热区（进这儿只能从城区地图走）──
// 用户 m15041 之后公会的底图按城换、图上不再挂百分比热区，
// 三件事固定成底下一排按钮（index.html 里的 .guild-spots），所以要连
// `#guild [data-guild]` 一起绑，否则新按钮点了没反应（旧 `.hotspot` 选择器只认老结构）。
for (const spot of document.querySelectorAll<HTMLButtonElement>(
  "#guild .hotspot, #guild [data-guild], [data-guild-spot]",
)) {
  spot.onclick = () => {
    guildUI.show(spot.dataset.guild || spot.dataset.guildSpot || "quest");
  };
}

// ── 旅社（用户 m15791）：睡觉 / 炼金 / 传送，三件事 ─────────────
// 用户原话：「相当于房间+炼金工房，但是不用那么多功能也不用立绘，可以睡觉，
// 炼金就行了，还有就是作为传送点」。所以这里只挂三颗，不复制工房那一整套。
function innSleep() {
  void command("inn", { action: "sleep" });
}
function innPot() {
  // 借锅走 workshopUI 的旅社模式：锅里只认「这趟路上采的料」（world.mjs 的 craft 会查 matAt）。
  workshopUI.cookInn();
}
// ── 旅社吃饭（用户 m04420 第 4 条）───────────────────────────
// 原话：「旅社加一个吃的，可以吃饭了，可以选别的食物……金额在 10-50 金之间吧，
// 每个城市特产不一样，你要多画一些食物图，这种西幻设定的食物图片」。
// 菜单来自快照 inn.menu（通用几道 + 当城特产），点哪道就把 id 作为 args.food 传下去。
function innMeal() {
  const inn = (world as any)?.inn || {};
  const menu: any[] = Array.isArray(inn.menu) ? inn.menu : [];
  const gold = Number(inn.gold) || 0;
  open("旅社 · 吃点什么");
  body.append(
    element(
      "p",
      `${inn.name || "这家旅社"}的灶台一直热着。手头 ${gold} 金，点几道菜勾上，最后按「买单」一起结。`,
      "subtle",
    ),
  );
  if (!menu.length) {
    body.append(element("p", "菜单还没挂出来，等会儿再来。", "subtle"));
    return;
  }
  // 用户 m01886：「吃饭界面点击了直接就结束，没有任何提示，改成可以点击中(多选)，
  // 右下角加一个买单按钮才正式结账」。
  // ⇒ 点一张卡只切换「勾中」，不再发命令；只有按「买单」才把勾中的 id 数组传给 inn 命令。
  const picked = new Map<string, any>();
  const grid = element("div", "", "dish-grid");
  const cards = new Map<string, HTMLButtonElement>();
  for (const d of menu) {
    const card = element("button", "", "dish-card") as HTMLButtonElement;
    card.type = "button";
    card.dataset.food = d.id;
    card.setAttribute("aria-pressed", "false");
    // 食物图（用户 m04420：「你要多画一些食物图，这种西幻设定的」）：
    // 图还没画出来的先退回一个纯文字卡，不拿破图糊弄。
    const shot = document.createElement("img");
    shot.src = d.icon;
    shot.alt = d.label + "的图";
    shot.loading = "lazy";
    shot.draggable = false;
    shot.onerror = () => shot.remove();
    card.append(shot);
    card.append(
      element("strong", d.label, ""),
      element("small", d.desc || "……", ""),
      element(
        "em",
        `${d.price} 金 · 饱食 +${d.hunger}`,
        "dish-price" + (d.affordable ? "" : " is-poor"),
      ),
    );
    if (d.local) card.append(element("span", "本地招牌", "dish-local"));
    if (!d.affordable) {
      // 单道都点不起的点不了，但仍留在菜单里让他看见（不藏）。
      card.disabled = true;
      card.classList.add("is-off");
      card.title = "还差 " + (d.price - gold) + " 金";
    } else {
      card.onclick = () => {
        if (picked.has(d.id)) {
          picked.delete(d.id);
          card.setAttribute("aria-pressed", "false");
          card.classList.remove("is-picked");
        } else {
          picked.set(d.id, d);
          card.setAttribute("aria-pressed", "true");
          card.classList.add("is-picked");
        }
        sync();
      };
    }
    cards.set(d.id, card);
    grid.append(card);
  }
  body.append(grid);

  // 右下角买单条：勾了几道、合计多少钱，实时更新；没勾时按钮禁用。
  const foot = element("div", "", "dish-bill");
  const sumText = element("span", "还没选菜", "dish-bill-sum");
  const clearBtn = element("button", "清空", "dish-bill-clear") as HTMLButtonElement;
  clearBtn.type = "button";
  clearBtn.disabled = true;
  clearBtn.onclick = () => {
    picked.clear();
    for (const card of cards.values()) {
      card.setAttribute("aria-pressed", "false");
      card.classList.remove("is-picked");
    }
    sync();
  };
  const payBtn = element("button", "买单", "dish-bill-pay") as HTMLButtonElement;
  payBtn.type = "button";
  payBtn.disabled = true;
  payBtn.onclick = async () => {
    const list = [...picked.values()];
    if (!list.length) return;
    const ids = list.map((d) => d.id);
    const labels = list.map((d) => d.label);
    const total = list.reduce((s2, d) => s2 + d.price, 0);
    payBtn.disabled = true;
    payBtn.setAttribute("aria-busy", "true");
    try {
      const ok = await command("inn", { action: "meal", foods: ids }, payBtn);
      if (ok) {
        panel.close();
        // 用户 m01886：「点击了直接就结束，没有任何提示」⇒ 结完明确告诉吃了什么、花了多少。
        notice(`吃了${labels.join("、")}，一共 ${total} 金。`);
      }
    } finally {
      payBtn.removeAttribute("aria-busy");
      sync();
    }
  };
  foot.append(sumText, clearBtn, payBtn);
  body.append(foot);

  function sync() {
    const list = [...picked.values()];
    const total = list.reduce((s2, d) => s2 + d.price, 0);
    const over = total > gold;
    sumText.textContent = list.length
      ? `已选 ${list.length} 道 · 合计 ${total} 金${over ? "（钱不够）" : ""}`
      : "还没选菜";
    sumText.classList.toggle("is-over", over);
    clearBtn.disabled = !list.length;
    payBtn.disabled = !list.length || over;
    payBtn.textContent = list.length ? `买单 ${total} 金` : "买单";
    payBtn.title = over ? `还差 ${total - gold} 金` : "";
  }
  sync();
}
// 用户 m18945：「传送按钮这边加一个图标，名字改成传送阵，打开后 UI 改成每个城镇的
// 简介图，你之前做了没用上的哪几个，点击后传送但是记得要有提示是否传送确定再走」。
// 用户 m03339 改口径：「你都传送了为啥还要钱？？你应该这边显示全部，没有去过的就必须
// 走过去或者马车，如果有去过就可以传送但是 2h 冷却」⇒ 名单列出**全部城镇**：
// 去过（住过一晚）的点一下免费传送、冷却 2 小时；没去过的只能走路 / 雇马车。
function innTeleport(button?: HTMLButtonElement) {
  const inn = (world as any)?.inn || {};
  const all: any[] = Array.isArray(inn.cities) ? inn.cities : [];
  if (!all.length) {
    notice("名单还没准备好，等会儿再看。");
    return;
  }
  const base = inn.city || "";
  const tp = inn.teleport || {};
  open("传送阵 · 去哪座城");
  // 2026-12-27 用户 m03483：浮空群岛各城只能搭飞空艇（走路、马车、传送阵都不行）。
  const hereSky = !!all.find((c: any) => c.mine)?.skyisle;
  const tip = element(
    "p",
    (tp.away
      ? "她还在外面，回来以后才能走传送阵。没去过的城本来也只能走路或雇马车。"
      : tp.ready
        ? "去过（住过一晚）的城可以直接传送，不要钱、不花路上时间；没去过的得自己走过去或者雇马车。"
        : "传送阵冷却中，还剩 " +
          (tp.leftLabel || "一会儿") +
          "。这期间去没去过的城照旧走路或雇马车。") +
      (hereSky
        ? "浮空群岛的城只能搭飞空艇——这里传送阵到不了，得去城里的码头搭飞空艇。"
        : "浮空群岛的城只能搭飞空艇，传送阵到不了。"),
    "subtle",
  );
  const grid = element("div", "", "city-travel-grid");
  // 飞空艇（用户 m01205）：「切换只有在飞空艇进行切换，限制必须在有飞空艇的城市才能
  // 使用…另外飞空艇也要有飞行时间」+「飞空艇暂时不开放」。接口先摆着，
  // 这里只把「还没开通 / 这座城有没有码头」说清，不给按钮。
  const air = inn.airship;
  if (air) {
    const ports: any[] = Array.isArray(air.ports) ? air.ports : [];
    body.append(
      element(
        "p",
        air.enabled
          ? air.here
            ? "飞空艇：这座城市有码头（只有各区域主城和浮空群岛各城有），可以飞往 " + ports.map((p: any) => p.label).join("、") + "。"
            : "飞空艇：这座城市没有码头——飞空艇只在各区域的主城（萨林、马纳利亚学园城）和浮空群岛各城；要飞得先回本区主城。"
          : air.note || "飞空艇还没开通。",
        "subtle city-travel-air",
      ),
    );
  }
  // 去过的排前面（能直接传），没去过的其次。用户 m05842：还没画城区的四座城
  // （焰心城/紫沙镇/沉塔城/灯港）先从名单里拿掉了，后端不再下发。
  const rank = (c: any) => (c.visited ? 0 : 1);
  for (const c of [...all].sort((a, b) => rank(a) - rank(b))) {
    const card = element("button", "", "city-travel-card") as HTMLButtonElement;
    card.type = "button";
    card.dataset.city = c.id;
    const shot = document.createElement("img");
    shot.src = "/assets/city-" + c.id + ".webp";
    shot.alt = c.label + "的城景";
    shot.loading = "lazy";
    shot.draggable = false;
    const name = element("strong", c.label, "");
    const note = element("small", c.desc || "……", "");
    card.append(shot, name, note);
    // 2026-12-26：别的国度去不了 —— 传送阵只连通同一大区域，跨区只能去码头搭飞空艇。
    const farNation = c.sameNation === false;
    // 2026-12-27 用户 m03483：浮空群岛各城只能搭飞空艇，连本区域之内的传送阵也不通。
    const bySky = c.skyisle === true;
    const tag = element(
      "em",
      c.mine
        ? "就是这儿"
        : bySky
          ? c.nationLabel + " · 只能搭飞空艇"
          : farNation
            ? c.nationLabel + " · 要搭飞空艇"
            : c.visited
            ? tp.ready
              ? "传送 · 免费"
              : "传送冷却中"
            : "没去过 · 走过去",
      "city-travel-tag" +
        (c.mine ? " is-here" : bySky || farNation ? " is-cool" : c.visited ? (tp.ready ? " is-tp" : " is-cool") : ""),
    );
    card.append(tag);
    if (c.mine) {
      card.disabled = true;
      card.classList.add("is-off");
    } else if (bySky) {
      card.disabled = true;
      card.classList.add("is-off");
      card.title = "浮空群岛的城只能搭飞空艇进出，传送阵通不了浮在云上的岛";
    } else if (farNation) {
      card.disabled = true;
      card.classList.add("is-off");
      card.title = "传送阵到不了别的国度，要飞的话去码头搭飞空艇";
    } else {
      card.onclick = () => confirmTeleport(c, button);
    }
    grid.append(card);
  }
  body.append(tip, grid);
}

/** 传送阵第二步：单独一段确认，避免点一下就上路。 */
function confirmTeleport(city: any, button?: HTMLButtonElement): void {
  // 2026-12-27 用户 m03483：浮空群岛的城只能搭飞空艇，传送阵到不了。
  if (city.skyisle) {
    notice("浮空群岛的城只能搭飞空艇，传送阵到不了。");
    return;
  }
  const inn = (world as any)?.inn || {};
  const tp = inn.teleport || {};
  const coachCost = Number(inn.coachCost) || 0;
  const coachMs = Number(inn.coachMs) || 0;
  const walkMs = Number(city.walkMs) || coachMs * 2 || 0;
  const gold = Number((world as any)?.workshop?.gold) || 0;
  // 去过的城走传送，没去过的只能走路 / 雇马车
  const byTeleport = Boolean(city.visited) && city.playable !== false;
  const canCoach = coachCost > 0 && gold >= coachCost;
  open("传送阵 · 确认");
  const shot = document.createElement("img");
  shot.src = "/assets/city-" + city.id + ".webp";
  shot.alt = city.label + "的城景";
  shot.className = "city-travel-hero";
  body.append(
    shot,
    element("p", city.label, "city-travel-name"),
    city.desc ? element("p", city.desc, "subtle") : element("p", "", ""),
  );
  const mins = (ms: number) => (ms ? Math.round(ms / 60000) + " 分钟" : "一会儿");
  body.append(
    element(
      "p",
      byTeleport
        ? tp.ready
          ? "去过这儿，走传送阵 —— 立刻就到，不要钱（用掉这次冷却，之后 2 小时不能再用）。"
          : "去过这儿，但传送阵还在冷却，还剩 " +
              (tp.leftLabel || "一会儿") +
              "；想现在走就雇马车，或者走过去。"
        : "没去过这儿，传送阵不认路 —— 只能走过去（约 " +
            mins(walkMs) +
            "）或雇马车（" +
            coachCost +
            " 金，约 " +
            mins(coachMs) +
            "）。",
      "subtle city-travel-timing",
    ),
  );
  const row = element("div", "", "confirm-row");
  const tpNow = byTeleport && tp.ready;
  if (byTeleport) {
    const go = element(
      "button",
      tpNow ? "传送过去 · 免费" : "传送 · 冷却中",
      tpNow ? "primary" : "",
    ) as HTMLButtonElement;
    go.type = "button";
    go.disabled = !tpNow;
    if (!tpNow) go.title = "还要等 " + (tp.leftLabel || "一会儿");
    go.onclick = () => {
      panel.close();
      void command("travel_city", { city: city.id, teleport: true }, button);
    };
    row.append(go);
  }
  // 能传送时就不再摆「走过去 / 雇马车」—— 那是白白多花时间和钱的选择，
  // 用户 m03339 问的就是「你都传送了为啥还要钱」。只有冷却中或没去过才给这两条。
  if (!tpNow) {
    const walk = element(
      "button",
      byTeleport ? "走过去（约 " + mins(walkMs) + "）" : "就这样走过去",
      byTeleport ? "" : "",
    ) as HTMLButtonElement;
    walk.type = "button";
    walk.onclick = () => {
      panel.close();
      void command("travel_city", { city: city.id }, button);
    };
    row.append(walk);
    if (coachCost > 0) {
      const coach = element(
        "button",
        "雇马车 · " + coachCost + " 金",
        canCoach && !tp.ready ? "primary" : "",
      ) as HTMLButtonElement;
      coach.type = "button";
      coach.disabled = !canCoach;
      if (!canCoach) coach.title = "金币不够，还差 " + (coachCost - gold) + " 金";
      coach.onclick = () => {
        panel.close();
        void command("travel_city", { city: city.id, coach: true }, button);
      };
      row.append(coach);
    }
  }
  const back = element("button", "再想想", "") as HTMLButtonElement;
  back.type = "button";
  back.onclick = () => innTeleport(button);
  row.append(back);
  body.append(row);
}

// ── 飞空艇码头（用户 m04420 第 3 条「切换区域可以放到飞空艇那去」）──
// 原来换城/换区域靠区域页那两排页签（国家一排、城一排），页签整排删掉之后，
// 换城这件事就落到城里那个 kind:"port" 的设施上 —— 萨林叫「飞空艇空港」，
// 别的城是缆车 / 湖码头 / 水车磨房 / 海边绞盘 / 石阶码头 / 地底通道 / 吊篮渡口，
// 文案本来就写着「要出城，这是最近的一条路」，语义对得上。
// 面板里两件事：①去别的城；②「看全境」翻到本国那张全境图（regionUI.openCape）。
// 这里**不给传送阵**：传送是旅社那颗法阵的事，码头上没有法阵，别把两条路混成一条。
function openPort(_placeId?: string) {
  const inn = (world as any)?.inn || {};
  const all: any[] = Array.isArray(inn.cities) ? inn.cities : [];
  const base = inn.city || "";
  const air = inn.airship || {};
  const ports = new Set(
    (Array.isArray(air.ports) ? air.ports : []).map((p: any) => p.id as string),
  );
  const airMs = Number(air.ms) || 0;
  // 2026-12-27 用户 m03483：飞空艇只在各区域主城 + 浮空群岛各城；浮空群岛只能搭飞空艇。
  const hereDock = ports.has(base);
  const hereSky = !!all.find((c: any) => c.mine)?.skyisle;
  open("码头 · 去哪座城");
  // 飞空艇入口（拍板 2A）：八件套齐 = 自有飞空艇，在有码头城市可上自己的船
  {
    const a = (world as any)?.airship;
    if (a?.owned) {
      const r = element("div", "", "confirm-row");
      const b = element("button", "上自己的飞空艇", "primary") as HTMLButtonElement;
      b.type = "button";
      b.id = "boardOwnAirshipBtn";
      b.onclick = () => void enterOwnAirship();
      r.append(b);
      body.append(r);
    } else {
      body.append(element("p", "自己的飞空艇尚未解锁：集齐云海造船线八件部件（全部炼成过）后，这里会出现「上自己的飞空艇」。", "subtle"));
    }
  }
  body.append(
    element(
      "p",
      air.enabled
        ? hereDock
          ? hereSky
            ? "浮空群岛各城之间只能搭飞空艇（浮在云上，没有路也没有马车）；这儿也有飞去萨林、马纳利亚学园城的班次，天上走 " +
              Math.round(airMs / 60000) +
              " 分钟。"
            : "飞空艇通着：两头都有码头的城能直飞（飞空艇只在各区域的主城和浮空群岛各城），天上走 " +
              Math.round(airMs / 60000) +
              " 分钟。"
          : "这座城市没有飞空艇码头——飞空艇只在各区域的主城（萨林、马纳利亚学园城）和浮空群岛各城。同区域的城可以走路或雇马车去；要飞去别的大区域，得先回本区主城的码头。"
        : "飞空艇还没开通，" + (air.note || "等云港那边把班次排出来。"),
      "subtle city-travel-air",
    ),
  );
  if (!all.length) {
    body.append(element("p", "名单还没准备好，等会儿再看。", "subtle"));
  } else {
    const grid = element("div", "", "city-travel-grid");
    const rank = (c: any) => (c.visited ? 0 : 1);
    for (const c of [...all].sort((a, b) => rank(a) - rank(b))) {
      const card = element("button", "", "city-travel-card") as HTMLButtonElement;
      card.type = "button";
      card.dataset.city = c.id;
      const shot = document.createElement("img");
      shot.src = "/assets/city-" + c.id + ".webp";
      shot.alt = c.label + "的城景";
      shot.loading = "lazy";
      shot.draggable = false;
      card.append(shot, element("strong", c.label, ""), element("small", c.desc || "……", ""));
      const flyable = !!air.enabled && ports.has(base) && ports.has(c.id);
      // 2026-12-26：跨大区域只能搭飞空艇 —— 别的国度只能「直飞」或者灰着。
      const farNation = c.sameNation === false;
      // 2026-12-27 用户 m03483：浮空群岛各城只能搭飞空艇，没有走路/马车。
      const sky = c.skyisle === true;
      // 陆路只存在于同一个大区域、且两头都不是浮空群岛的城市之间。
      const canLand = !farNation && !sky && !hereSky;
      const canGo = flyable || canLand;
      card.append(
        element(
          "em",
          c.mine
            ? "就是这儿"
            : flyable
              ? sky
                ? "飞空艇 · 浮空群岛"
                : "飞空艇 · 直飞"
              : canLand
                ? c.visited
                  ? "去过 · 走过去"
                  : "没去过 · 走过去"
                : c.nationLabel + " · 没有航班",
          "city-travel-tag" + (c.mine ? " is-here" : flyable ? " is-tp" : ""),
        ),
      );
      if (c.mine || !canGo) {
        card.disabled = true;
        card.classList.add("is-off");
        if (!c.mine) {
          card.title = sky || hereSky
            ? "浮空群岛的城只能搭飞空艇——只有主城和浮空群岛各城有飞空艇码头"
            : farNation
              ? hereDock
                ? "跨大区域只能搭飞空艇；飞空艇只到各区域主城和浮空群岛各城"
                : "跨大区域只能搭飞空艇；先回本区主城的码头再飞"
              : "";
        }
      } else {
        card.onclick = () => confirmPort(c, flyable, _placeId);
      }
      grid.append(card);
    }
    body.append(grid);
  }
  // 「看全境」：页签删掉之后，全境图只剩码头这一个入口 ——
  // 不然那张 1600×900 的南方海角就再也翻不到了。
  const row = element("div", "", "confirm-row region-row");
  const cape = element("button", "看全境", "primary") as HTMLButtonElement;
  cape.type = "button";
  cape.onclick = () => regionUI.openCape();
  row.append(cape);
  body.append(row);
}

/** 码头的第二步：说清走法，别点一下就上路。 */
function confirmPort(city: any, flyable: boolean, placeId?: string): void {
  const inn = (world as any)?.inn || {};
  const all: any[] = Array.isArray(inn.cities) ? inn.cities : [];
  // 2026-12-27 用户 m03483：浮空群岛只能搭飞空艇；陆路只在同区两座陆地城之间。
  const hereSky = !!all.find((c: any) => c.mine)?.skyisle;
  const sky = city.skyisle === true;
  const canLand = city.sameNation !== false && !sky && !hereSky;
  const coachCost = Number(inn.coachCost) || 0;
  const coachMs = Number(inn.coachMs) || 0;
  const walkMs = Number(city.walkMs) || coachMs * 2 || 0;
  const gold = Number((world as any)?.workshop?.gold) || 0;
  const canCoach = coachCost > 0 && gold >= coachCost;
  const mins = (ms: number) => (ms ? Math.round(ms / 60000) + " 分钟" : "一会儿");
  open("码头 · 确认");
  const shot = document.createElement("img");
  shot.src = "/assets/city-" + city.id + ".webp";
  shot.alt = city.label + "的城景";
  shot.className = "city-travel-hero";
  body.append(
    shot,
    element("p", city.label, "city-travel-name"),
    city.desc ? element("p", city.desc, "subtle") : element("p", "", ""),
    element(
      "p",
      sky || hereSky
        ? flyable
          ? "浮空群岛是浮在云上的岛——只能搭飞空艇过去，没有路，也雇不了马车。"
          : "这里只能搭飞空艇进出；这座城市没有飞空艇码头。"
        : city.sameNation === false
          ? flyable
            ? "这里是另一个大区域，只能搭飞空艇过去。"
            : "跨大区域只能搭飞空艇；这座城市没有飞空艇码头。"
          : (flyable ? "两头都有码头，能搭飞空艇直飞；" : "") +
            "也能走过去（约 " +
            mins(walkMs) +
            "）" +
            (coachCost > 0 ? "，或者雇马车（" + coachCost + " 金，约 " + mins(coachMs) + "）。" : "。"),
      "subtle city-travel-timing",
    ),
  );
  const row = element("div", "", "confirm-row");
  if (flyable) {
    const fly = element("button", "搭飞空艇", "primary") as HTMLButtonElement;
    fly.type = "button";
    fly.onclick = () => {
      panel.close();
      void command("travel_city", { city: city.id, airship: true }, undefined);
    };
    row.append(fly);
  }
  // 2026-12-27 用户 m03483：浮空群岛没有陆路（走路/马车都不行），只有同区陆地城之间才有。
  if (canLand) {
    const walk = element("button", "走过去（约 " + mins(walkMs) + "）", "") as HTMLButtonElement;
    walk.type = "button";
    walk.onclick = () => {
      panel.close();
      void command("travel_city", { city: city.id }, undefined);
    };
    row.append(walk);
  }
  if (coachCost > 0 && canLand) {
    const coach = element(
      "button",
      "雇马车 · " + coachCost + " 金",
      flyable ? "" : "primary",
    ) as HTMLButtonElement;
    coach.type = "button";
    coach.disabled = !canCoach;
    if (!canCoach) coach.title = "金币不够，还差 " + (coachCost - gold) + " 金";
    coach.onclick = () => {
      panel.close();
      void command("travel_city", { city: city.id, coach: true }, undefined);
    };
    row.append(coach);
  }
  const back = element("button", "再想想", "") as HTMLButtonElement;
  back.type = "button";
  back.onclick = () => openPort(placeId);
  row.append(back);
  body.append(row);
}

for (const spot of document.querySelectorAll<HTMLButtonElement>(
  "#inn .hotspot, [data-inn-spot]",
)) {
  spot.onclick = () => {
    const what = spot.dataset.inn || spot.dataset.innSpot || "sleep";
    if (what === "pot") innPot();
    // 用户 m04420 第 4 条：旅社加了「吃饭」，点开是当城的菜单浮层。
    else if (what === "meal") innMeal();
    else if (what === "teleport") innTeleport();
    // 用户 m05321：旅社这颗「背包」指的是素材箱（储物箱），不是随身背包。
    else if (what === "pack") workshopUI.show("chest");
    else if (what === "sethome") {
      const b = (world as any)?.region?.base || (world as any)?.city?.id || "salin";
      if (!["manaliaacad", "salin"].includes(b)) { notice("普通旅社不能设为家，只有马纳利亚宿舍和云港船坞住所可以。"); return; }
      void command("set_home", { city: b }, spot as HTMLButtonElement);
    }
    else innSleep();
  };
}

// 集市的热区和动作条（用户 m20910）：热区点「买」，动作条另有「摆摊卖东西」。
// 买卖两页都复用公会的面板（guildUI.show），只是数据源换成了集市那份。
for (const spot of document.querySelectorAll<HTMLButtonElement>(
  "#market .hotspot, [data-market-spot]",
)) {
  spot.onclick = () => {
    const what = spot.dataset.market || spot.dataset.marketSpot || "buy";
    guildUI.show(what === "sell" ? "market_sell" : "market");
  };
}

// ── 战斗结果：回家那一下播一次 ─────────────────────────────
// 打输要放战败 CG（用户 m04428：躺在地上眼睛转圈、头上一个大包、装备散落在周边）。
// 只在「刚回来」时播：battle.at 太旧的话（比如刷新页面翻到的老记录）只记下来不演。
let lastBattleAt = 0;
function watchBattle(w: World) {
  const b = (w.gather as any)?.battle;
  if (!b || !b.at || b.at <= lastBattleAt) return;
  lastBattleAt = b.at;
  if (w.travel?.phase === "away") return; // 人还在外面，等回来再播
  if (Date.now() - b.at > 3 * 60 * 1000) return; // 老记录，不演
  if (b.outcome === "lost") playDefeat(b);
  else notice("路上撞见" + (b.label || "一只野东西") + "，打赢了，还多带回来一点东西。");
}
// 战败 CG：整幅插画盖在房间上，点一下或 5 秒后自己淡出。
function playDefeat(b: any) {
  const host = $("game");
  if (!host) return;
  const box = document.createElement("div");
  box.className = "defeat-cg";
  const img = document.createElement("img");
  img.src = "/assets/defeat-v1.webp";
  img.alt = "她被" + (b.label || "什么东西") + "放倒了";
  const tip = document.createElement("p");
  tip.textContent = "被" + (b.label || "什么东西") + "放倒了…收获丢了一半。";
  box.append(img, tip);
  const close = () => {
    box.classList.add("gone");
    setTimeout(() => box.remove(), 400);
  };
  box.onclick = close;
  host.append(box);
  setTimeout(close, 5000);
  notice("这一趟被" + (b.label || "什么东西") + "打退了，带回来的东西少了一半。");
}

// ── 出门采集：让她自己去，回来带材料 ───────────────────────
// 出门这件事只有内部适配器原本能做（travel_decision 要 system 权限），
// 网页端走 gather_go —— 条件不满足时会抛出中文原因，直接显示在面板里。
// 入口已经是场景条上的「出城」（用户 m00703），这里不再挂工具按钮。
// 区域大地图点一个野外点，直接跳到那个地点的详情页（省得再翻一遍列表）。
function openGather(placeId?: string) {
  if (!world) return;
  open("让她出门采集");
  const g = world.gather;
  // 2026-12-13 补（鱼鱼反馈 fb:mxfcae1k-fc16a0 的第二半「还差多少级」）：
  // 光有 Lv 还不够用 —— 她看见「Lv.30」也不知道自己 Lv13 进去会不会被放倒。
  // 所以下面卡片/详情都再标一句高低差。她自己的级数取炼金、战斗里高的那条，
  // 跟核心 depart() 的准入判据同源（见 world.mjs 的区域准入那段）。
  const myLv = Math.max(
    Number(world.levels?.alchemy?.level) || 0,
    Number(world.levels?.battle?.level) || 0,
  );
  const gapOf = (lvRaw: any): string => {
    const lv = Math.round(Number(lvRaw) || 0);
    if (!lv || !myLv) return "";
    if (lv > myLv) return "比你高 " + (lv - myLv) + " 级";
    if (lv < myLv) return "比你低 " + (myLv - lv) + " 级";
    return "跟你同级";
  };
  // 帐篷续轮（用户 m02471）：扎营是「还在外面但停下来歇」，界面要单独说清。
  // 注意快照里 phase 会是 "camp"（不是 "away"），判据必须认它，
  // 否则会掉到「她还在外面」那一支，三颗扎营按钮永远出不来。
  const hhmm = (t: number) =>
    new Date(t).toLocaleTimeString("zh-CN", {
      timeZone: "Asia/Shanghai",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
  if (g.phase === "camp" && g.camp) {
    const roundLine = `第 ${g.round || 1} 轮${g.rounds ? " · 最多 " + g.rounds + " 轮" : ""}`;
    body.append(
      element(
        "p",
        `她在${g.destination || "外面"}支起帐篷歇着（${roundLine}）。`,
        "gold-line",
      ),
      element(
        "p",
        `这一轮等 ${hhmm(g.camp.until)} 过去就接着采，不用回家。`,
        "subtle",
      ),
    );
    // 2026-11-20 用户 m04568「随身携带不用显示」：
    // 这三处「随身带着：…」全撤掉。带什么在装备页/工具栏里看得到，
    // 出行面板再列一遍只是噪音 —— 而且列的是 id 映射，还容易看走眼。
    const err = element("p", "", "subtle");
    err.style.color = "#b4593f";
    err.hidden = true;
    const row = element("div", "", "confirm-row place-actions");
    const mk = (text: string, action: string, primary = false) => {
      const b = element(
        "button",
        "",
        primary ? "is-primary" : "",
      ) as HTMLButtonElement;
      b.type = "button";
      b.textContent = text;
      b.onclick = async () => {
        const ok = await command("camp", { action }, b);
        if (ok) openGather();
      };
      return b;
    };
    const rest = mk("多歇一会儿", "rest");
    const meal = mk("吃点干粮", "meal");
    const pack = mk("收起帐篷，接着采", "now", true);
    meal.disabled = !(g.bag || []).includes("ration");
    row.append(rest, meal, pack);
    const backRow = element("div", "", "confirm-row place-actions");
    const backBtn = element("button", "", "") as HTMLButtonElement;
    backBtn.type = "button";
    backBtn.textContent = "← 返回地图";
    backBtn.onclick = () => regionUI.open();
    backRow.append(backBtn);
    body.append(row, err, backRow);
    return;
  }
  if (g.phase === "away") {
    const back = g.estimateAt
      ? new Date(g.estimateAt).toLocaleTimeString("zh-CN", {
          timeZone: "Asia/Shanghai",
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        })
      : "过一会儿";
    body.append(
      element(
        "p",
        "她正在" + (g.destination || "外面") + (g.actionLabel ? " · " + g.actionLabel : "") + "。",
        "gold-line",
      ),
      element(
        "p",
        "预计 " + back + " 回来，回来时会把这一趟" + (g.actionLabel || "采集") + "的收获放进储物箱。",
        "subtle",
      ),
    );
    const backRow = element("div", "", "confirm-row place-actions");
    const backBtn = element("button", "", "") as HTMLButtonElement;
    backBtn.type = "button";
    backBtn.textContent = "← 返回地图";
    backBtn.onclick = () => regionUI.open();
    backRow.append(backBtn);
    body.append(backRow);
    // 从地图点进来的：仍然给她看那个地点的详情（用户 m03245），
    // 只是「出发」按钮会灰掉写明原因。
    if (!placeId) return;
  }
  const hint = element("p", "", "subtle");
  hint.textContent =
    "选一个地方，她去采药、采矿或者钓鱼，回来时把带回来的东西放进储物箱。";
  body.append(hint);
  // 上一趟带回来的东西：回家后 pending 里那趟还留着 gathered
  if (g.returnedAt && g.loot?.length) {
    const matLabels = new Map(
      (world.workshop?.materials || []).map((m: any) => [m.id, m.label]),
    );
    body.append(
      element(
        "p",
        "上一趟从" +
          (g.destination || "外面") +
          "带回了：" +
          g.loot.map((id: string) => matLabels.get(id) || id).join("、"),
        "gold-line",
      ),
    );
  }
  // 这一趟从怪身上掉的任务道具（「丢失的XXXX」那类）。
  // 跟素材分开说：它不进储物箱、不能卖，只等着拿回城交给委托人。
  if (g.taskDrops?.length) {
    body.append(
      element(
        "p",
        "路上捡到：" +
          g.taskDrops
            .map((d: any) => (d.label || d.id) + (d.count > 1 ? "×" + d.count : ""))
            .join("、") +
          "。回城交给委托人。",
        "gold-line",
      ),
    );
  }
  // 上一趟打没打架，也说一句
  if (g.battle?.label) {
    const won = g.battle.outcome !== "lost";
    const line = element(
      "p",
      (won ? "路上撞见" + g.battle.label + "，打赢了。" : "被" + g.battle.label + "放倒了，丢了一半收获。"),
      "subtle",
    );
    line.style.color = won ? "#5f7a94" : "#b4593f";
    body.append(line);
  }
  const grid = element("div", "", "item-grid");

  // 面板是 modal，底下的 #notice 会被遮住 —— 出不去的原因必须写在面板里。
  const err = element("p", "", "subtle");
  err.style.color = "#b4593f";
  err.hidden = true;

  // 点一个地方 → 换成详情页（地图预览 / 简介 / 能捡到什么 / 确认出发）。
  // 用户 m03184：点开一个地点先确认一次，别一点就走。
  // 用户 m04332 重排：左边图占一半、右上放说明；下面第一行怪物类型、第二行掉落素材；
  // 右下角放「再想想 / 出发」两个按钮。
  const detail = (p: any) => {
    // 用户 m03245：标题就是地区名；进来先看简介，再决定去不去。
    open(p.label);
    const away = g.phase === "away" || g.phase === "camp";
    const night = p.nightOnly && !g.nightNow;

    // 用户 m07677：顶部那颗「← 返回地图」和底部「再想想」是同一个动作，删掉顶部的。
    // 上半（图 + 简介 + 状态 + 三颗按钮）钉住不动，下半（掉落 / 怪物 / 小玩意儿）自己滚。
    body.classList.add("stick-mode", "place-mode");
    const fixed = element("div", "", "stick-fixed place-fixed");
    const scroll = element("div", "", "stick-scroll place-scroll");

    const split = element("div", "", "place-split");
    const art = element("img", "", "place-photo") as HTMLImageElement;
    art.src = p.image;
    art.alt = p.label + "的预览";
    // 用户 m07677「部分地点还没有图」：图其实都在（服务器 200、720×540），
    // 是浏览器把之前那次 404 缓存住了。加载失败就带时间戳重取一次，再不行才认输。
    art.onerror = () => {
      if (!art.dataset.retried) {
        art.dataset.retried = "1";
        art.src = p.image + "?r=" + Date.now();
      } else {
        art.classList.add("is-broken");
        art.alt = p.label + "的图暂时取不到";
      }
    };
    split.append(art);

    const info = element("div", "", "place-info");
    info.append(
      element("h3", "简介", "place-block-title"),
      element("p", p.desc || "", "place-desc"),
    );

    // 当前状态：人在外面就说人在哪儿，在家就说随时能走 + 上一趟的收获
    info.append(element("h3", "当前状态", "place-block-title"));
    const status = element("div", "", "place-status");
    if (away) {
      const back2 = g.estimateAt
        ? new Date(g.estimateAt).toLocaleTimeString("zh-CN", {
            timeZone: "Asia/Shanghai",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
          })
        : "过一会儿";
      status.append(
        element(
          "p",
          "她正在" + (g.destination || "外面") + (g.actionLabel ? " · " + g.actionLabel : "") + "。",
          "place-status-main",
        ),
        element(
          "p",
          "预计 " + back2 + " 回来，回来时会把这一趟" + (g.actionLabel || "采集") + "的收获放进储物箱。",
          "subtle",
        ),
      );
    } else {
      status.append(element("p", "她在家，收好包就能出发。", "place-status-main"));
      if (g.returnedAt && g.loot?.length) {
        const matLabels = new Map(
          (world.workshop?.materials || []).map((m: any) => [m.id, m.label]),
        );
        status.append(
          element(
            "p",
            "上一趟从" + (g.destination || "外面") + "带回了：" +
              g.loot.map((id: string) => matLabels.get(id) || id).join("、"),
            "subtle",
          ),
        );
      }
      if (g.battle?.label) {
        const won = g.battle.outcome !== "lost";
        status.append(
          element(
            "p",
            won
              ? "路上撞见" + g.battle.label + "，打赢了。"
              : "被" + g.battle.label + "放倒了，丢了一半收获。",
            "subtle",
          ),
        );
      }
    }
    const meta = element("p", "", "place-meta subtle");
    // 2026-12-01 用户 m02397 第①③条：地点详情改说「Lv.xx」并标出有没有头目，
    // 不再印「几阶」（阶位只留作边框颜色）。
    meta.textContent =
      (Number(p.level) > 0 ? "Lv." + Math.round(Number(p.level)) + " · " : "") +
      (gapOf(p.level) ? gapOf(p.level) + " · " : "") +
      (p.boss ? "⚑ 有头目 · " : "") +
      (p.actionLabel ? p.actionLabel + " · " : "") +
      (p.terrainLabel ? "地形 " + p.terrainLabel + " · " : "") +
      p.min + "–" + p.max + " 分钟" +
      (p.local ? " · 走两步就到" : "") +
      (p.nightOnly ? " · 晚上才开" : "");
    status.append(meta);
    info.append(status);

    const row = element("div", "", "confirm-row place-actions");
    const cancel = element("button", "", "") as HTMLButtonElement;
    cancel.type = "button";
    cancel.textContent = "再想想";
    cancel.onclick = () => regionUI.open();
    const go = element("button", "", "primary") as HTMLButtonElement;
    go.type = "button";
    go.textContent = night ? "天黑才能去" : away ? "她还在外面" : "就是这儿，出发";
    go.disabled = night || away;
    go.onclick = async () => {
      err.hidden = true;
      const ok = await command("gather_go", { destination: p.id }, go);
      if (ok) panel.close();
      else {
        err.textContent = $("notice").textContent || "这会儿出不去。";
        err.hidden = false;
      }
    };
    row.append(cancel);
    // 2026-11-18 用户 m03043：「发到群里面按钮不需要（全部地方的按钮都取消）
    // 只要给鱼鱼留接口就行了」⇒ 采集点详情页这颗撤掉，showcase 通道留着。
    row.append(go);
    info.append(row);
    split.append(info);
    // 上半钉住（图 + 简介 + 状态 + 按钮），下半（掉落/怪物/小玩意儿）自己滚（用户 m07677 第 3 条）。
    fixed.append(split);
    body.append(fixed, scroll);

    // 掉落素材（整宽一行，用户 m03245 图二）
    const matWrap = element("div", "", "place-row");
    const lootTitle =
      p.action === "mining"
        ? "掉落素材 · 能挖到"
        : p.action === "fishing"
          ? "掉落素材 · 能钓到"
          : "掉落素材 · 能采到";
    matWrap.append(element("span", lootTitle, "place-row-label"));
    // 2026-11-20 用户 m04568：「如果携带对应的工具就可以额外获取素材，比如钓鱼，采矿等等」。
    // 带对活计的工具（镐→采矿 / 镰→采药 / 鱼竿→钓鱼）那一份加成只在对应采集点生效，
    // 以前只活在结算里，面板上完全看不出来 —— 这里写清楚「这一趟带什么能多拿」。
    {
      const job = (p.job || p.action || "herb") as string;
      const b = (p.jobBonus || {}) as any;
      const JOB_LABEL: Record<string, string> = { mining: "采矿", herb: "采药", fishing: "钓鱼" };
      // 这一类地方对应的是什么家伙，别写成「钓鱼镐/镰/竿那类」—— 那读起来像三种都不是。
      const JOB_TOOL: Record<string, string> = {
        mining: "镐（鹤嘴锄、星陨镐那一类）",
        herb: "镰或背篓（采药镰、兽皮背篓那一类）",
        fishing: "鱼竿",
      };
      const jobName = JOB_LABEL[job] || "采集";
      const toolName = JOB_TOOL[job] || "对口的工具";
      const rare = Math.round((Number(b.rare) || 0) * 100);
      const extra = Math.round((Number(b.extra) || 0) * 100);
      const rareAll = Math.round((Number(b.rareAll) || 0) * 100);
      const extraAll = Math.round((Number(b.extraAll) || 0) * 100);
      const bits: string[] = [];
      if (rare) bits.push("稀有素材 +" + rare + "%");
      if (extra) bits.push(extra + "% 能多带一件");
      if (bits.length) {
        matWrap.append(
          element(
            "small",
            "手上已经有了" + jobName + "工具：" + bits.join("、") + "（只在这一类采集点生效）",
            "place-row-note job-note",
          ),
        );
      } else {
        matWrap.append(
          element(
            "small",
            "带" + toolName + "来" + jobName + "，这一趟能提高稀有素材率、或者多带一件走。",
            "place-row-note job-note",
          ),
        );
      }
      // 通用那一份（技能精通 + 矿工灯/罗盘/提灯这种不分活计的工具）——
      // 不能只写「工具」，里面混着技能加成，写清楚来源她自己能对上账。
      if (rareAll || extraAll) {
        const all: string[] = [];
        if (rareAll) all.push("稀有素材 +" + rareAll + "%");
        if (extraAll) all.push(extraAll + "% 能多带一件");
        matWrap.append(
          element("small", "不分活计的那份（技能精通 + 通用工具）：" + all.join("、"), "place-row-note job-note"),
        );
      }
    }
    // 用户 m04227 / 拍板 20C：不再铺 30 张卡片，改成按阶归并成两~三行
    // 「一阶素材掉落（12 种）· 草/木/果 89%」+「看看有哪些」展开具体素材。
    // 30 张平铺是这一页出滚动条的根因。
    const rows = (p.lootRows || []) as any[];
    const byTier = new Map<number, any[]>();
    for (const m of p.materials || []) {
      const t = Math.max(1, Math.min(4, Number(m.tier) || 1));
      if (!byTier.has(t)) byTier.set(t, []);
      byTier.get(t)!.push(m);
    }
    // 2026-12-01：按「掉落行的 ids」取素材，不能按素材自身阶位分组 ——
    // 1A 把三阶的魔石/星砂塞进了二阶掉落行，按 m.tier 分组它们会落进 byTier[3]，
    // 而行只看 tier 1/2，于是「10 种」却只显示 8 张卡。以 row.ids 为准。
    const matById = new Map<string, any>();
    for (const m of p.materials || []) matById.set(m.id, m);
    const lootRowsHost = element("div", "", "place-loot-rows");
    // 用户 m16426：「不用写指定随机，就写一阶素材掉落 二阶素材掉落 就行了」
    // 行首只报阶位，不再区分「指定 / 相似」—— 那是我自己加的语义，他不要。
    for (const row of rows) {
      const t = Math.max(1, Math.min(6, Number(row.tier) || 1));
      const line = element("div", "", "place-loot-row");
      const tags = (row.tags || []).slice(0, 4).join("/");
      const head = `${TIER_LABEL[t]}素材掉落`;
      line.append(
        element("span", head, "loot-row-tier"),
        element(
          "span",
          `（${row.count} 种）${tags ? " · " + tags : ""}`,
          "loot-row-extra",
        ),
        element("em", `${row.chance}%`, "loot-row-pct"),
      );
      if (row.count > 0) {
        const more = element("button", "看看有哪些", "link-btn loot-row-more");
        const grid = element("div", "", "item-grid place-loot place-loot-wide is-folded hidden");
        const fromRow = (row.ids || [])
          .map((id: string) => matById.get(id))
          .filter((m: any) => !!m);
        const list = fromRow.length
          ? fromRow
          : (byTier.get(t) || []).filter((m: any) => (row.ids || []).includes(m.id));
        const use = list.length ? list : byTier.get(t) || [];
        for (const m of use) {
          const have = (world?.workshop?.materials || []).find((x: any) => x.id === m.id);
          const card = element("div", "", "item-card");
          // 用户 m01163：地点掉落的素材卡也按阶位上色。
          paintTier(card, t);
          const img = element("img", "", "") as HTMLImageElement;
          img.src = "/assets/mat-" + m.id + ".webp";
          img.alt = m.label;
          card.append(
            img,
            element("span", m.label),
            element("small", TIER_LABEL[t] + (have ? " · 箱里 " + have.count : "")),
          );
          grid.append(card);
        }
        more.onclick = () => {
          const open = !grid.classList.contains("hidden");
          grid.classList.toggle("hidden", open);
          more.textContent = open ? "看看有哪些" : "收起来";
        };
        line.append(more);
        lootRowsHost.append(line, grid);
      } else {
        lootRowsHost.append(line);
      }
    }
    matWrap.append(lootRowsHost);
    scroll.append(matWrap);

    // 怪物类型（整宽一行）
    const foeWrap = element("div", "", "place-row");
    const foes = p.enemies || [];
    const foeChips = element("div", "", "foe-chips");
    if (foes.length) {
      for (const f of foes) {
        const chip = element("span", "", "foe-chip");
        chip.dataset.tier = String(f.tier);
        chip.dataset.foe = f.id;
        chip.title = f.label + "（" + f.tier + " 阶）";
        // 用户 m04313「怪物也加上图例」：光靠颜色分不出几阶，把阶位直接写在chip里。
        chip.append(
          element("span", f.label, "foe-name"),
          element("em", TIER_LABEL[f.tier] || f.tier + " 阶", "foe-tier t" + f.tier),
        );
        foeChips.append(chip);
      }
    } else {
      foeChips.append(element("span", "这地方不怎么会遇上东西", "subtle"));
    }
    // 用户 m16691「采集点介绍把怪物图鉴加上去」：把怪物图鉴的插画搬进来。
    // 见过的正常显示，没见过的照样给图但灰掉（跟图鉴里一个规矩）。
    const bookList = ((world?.enemies?.list || []) as { id: string; seen: boolean }[]);
    const seenMap = new Map<string, boolean>(bookList.map((e) => [e.id, !!e.seen]));
    const typeOf = new Map<string, string>(((world?.enemies?.list || []) as { id: string; type?: string }[]).map((e) => [e.id, e.type || ""]));
    for (const chip of Array.from(foeChips.querySelectorAll<HTMLElement>(".foe-chip"))) {
      const fid = chip.dataset.foe || "";
      if (!fid) continue;
      const pic = document.createElement("img");
      pic.src = "/assets/foe-" + fid + ".webp";
      pic.alt = "";
      pic.loading = "lazy";
      pic.draggable = false;
      const known = seenMap.get(fid) !== false;
      // 用户 m04886「还有怪物类型的补充」：桌面上这一带有哪几族，比一只只认名字好使。
      const tp = typeOf.get(fid) || "";
      if (tp) {
        chip.dataset.type = tp;
        chip.title = (chip.title || "") + " · " + tp;
      }
      if (!known) {
        chip.classList.add("is-unknown");
        chip.title = (chip.title || "") + " · 还没碰过";
      }
      chip.prepend(pic);
    }
    // 族类汇总：这一带会遇上哪几族（去重，按出现顺序）
    const fams: string[] = [];
    for (const f of foes as { type?: string }[]) {
      const t = f.type || "";
      if (t && fams.indexOf(t) < 0) fams.push(t);
    }
    foeWrap.append(element("span", "怪物种类", "place-row-label"), foeChips);
    if (fams.length) foeWrap.append(element("small", "这一带：" + fams.join("、"), "place-row-note"));
    if (p.battles > 1)
      foeWrap.append(element("small", "最多连着遇上 " + p.battles + " 场", "place-row-note"));
    // 图例（用户 m04313）：三种底色分别是一/二/三阶，没这行看不出颜色代表什么。
    const legend = element("div", "", "foe-legend");
    for (const t of TIER_ORDER) {
      legend.append(
        element("span", TIER_LABEL[t], "foe-chip is-legend"),
      );
      (legend.lastElementChild as HTMLElement).dataset.tier = String(t);
    }
    legend.append(element("small", "越红越硬，打不过就别硬上。", "subtle"));
    foeWrap.append(legend);
    scroll.append(foeWrap);

    if (p.souvenirs?.length) {
      const sw = element("p", "", "subtle place-souvenir");
      sw.textContent = "还能带回些小玩意儿：" + p.souvenirs.join("、");
      scroll.append(sw);
    }
    if (night) scroll.append(element("p", "这个点儿走不到，得等天黑。", "place-warn"));

    // 面板是 modal，底下的 #notice 会被遮住 —— 出不去的原因必须写在面板里。
    const err = element("p", "", "subtle");
    err.style.color = "#b4593f";
    err.hidden = true;

    scroll.append(err);
  };

  for (const p of g.places || []) {
    const night = p.nightOnly && !g.nightNow;
    const card = element("button", "", "item-card") as HTMLButtonElement;
    card.type = "button";
    card.disabled = night;
    // 2026-12-09 鱼鱼反馈：卡片上只有一个耗时，看不出「这点危险度多少」。
    // 区域图上的角标早就改成 Lv. 了（region.ts），列表这里一直漏着，
    // 于是「采集点的新等级看不到」在网页这边也成立。level 是 places.mjs 的真值。
    const lv = Math.round(Number((p as any).level) || 0);
    card.append(
      element("span", (lv > 0 ? "Lv." + lv + " " : "") + p.label),
      element("small", p.actionLabel ? p.actionLabel + " · " + p.min + "–" + p.max + " 分钟" : p.min + "–" + p.max + " 分钟"),
      element(
        "small",
        [
          gapOf(lv),
          p.nightOnly ? (g.nightNow ? "夜里才开" : "天黑才开") : p.local ? "走两步就到" : "",
          (p as any).boss ? "带头目" : "",
        ]
          .filter(Boolean)
          .join(" · "),
      ),
    );
    card.onclick = () => detail(p);
    grid.append(card);
  }
  body.append(grid, err);
  // 区域大地图点过来的：跳过列表，直接进那个地点的详情页。
  if (placeId) {
    const hit = (g.places || []).find((x: any) => x.id === placeId);
    if (hit) detail(hit);
  }
}
