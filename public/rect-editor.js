// 城区热区对点工具（用户 m03196：「城区也加个保存到服务器，加个重新载入，
// 其他功能可以不要了」「对点改成城区」）
//
// 和上一版的差别：
//   · 草稿从 localStorage 挪到服务器（GET/POST /api/rect-*，落 game/state/rect-drafts.json）
//   · 顶栏只留「保存到服务器 / 重新载入 / 导出 JSON」，其余（载入我的草稿、
//     还原初始、复制 JSON）都删了
//   · 页面名从「城区热区对点」改成「城区」，入口那颗按钮也从「对点」改成「城区」
//
// 编辑器本身的能力没动：拖框新建/移动/改大小、方向键微调、Delete 删除、网格、放大。
// 坐标一律百分比，跟 city.mjs 里 CITY_PLACES 的 x/y/w/h 同一套口径。

const COLORS = ["#1f8fff", "#00b050", "#ff7a00", "#b000d0", "#00a0a0", "#d00060",
  "#8b5a00", "#0060c0", "#c0392b", "#2e8b57", "#8e44ad", "#d35400"];

// 城市名单与初始热区**不再自带副本**，开页面时从 /api/rect-defaults 现读
// （用户 m06030「这个公告板没有在编辑器上」：原先 js 里手抄了一份坐标，
//  city.mjs 后加的公告板和三座新城都没抄进去，编辑器越用越对不上）。
let CITIES = [];       // [[id, name], …]
let DEFAULTS = {};     // { cityId: [{id,label,x,y,w,h}] }
let KINGDOMS = {};     // { cityId: 区域名 } —— 2026-12-26：左栏「区域切换」分组用
let region = null;     // 当前选中的区域名；null = 跟随当前城所在区域

let city = "salin";
let rects = [];          // 当前城 [{id,label,x,y,w,h}]
let sel = -1;
let mode = null;          // null | {kind:"new"|"move"|"resize", i, ox, oy, x0,y0,w0,h0}
let dirty = false;
const saved = {};         // 服务器草稿（按城缓存）

const $ = (s) => document.querySelector(s);
const wrap = $("#mapwrap"), art = $("#art"), listEl = $("#list"), gridEl = $("#grid");

/* ---------------- 数据存取 ---------------- */
const r1 = (n) => Math.round(n * 10) / 10;
function clean(r) {
  return { id: r.id, label: r.label, x: r1(r.x), y: r1(r.y), w: r1(r.w), h: r1(r.h) };
}

// 现读 city.mjs 的真实坐标（服务端 /api/rect-defaults 直接从 CITY_PLACES 生成）
async function loadDefaults() {
  const res = await fetch("/api/rect-defaults", { credentials: "same-origin" });
  const j = await res.json();
  if (!j?.ok) throw Error(j?.error || "读不到城里的设施");
  CITIES = (j.cities || []).map((c) => [c.id, c.name]);
  DEFAULTS = {};
  KINGDOMS = {};
  for (const c of j.cities || []) {
    KINGDOMS[c.id] = c.kingdom || "其他";
    DEFAULTS[c.id] = (c.places || []).map((p) => ({
      id: p.id,
      label: p.label,
      x: p.x,
      y: p.y,
      w: p.w,
      h: p.h,
    }));
  }
}

async function loadDrafts() {
  try {
    const res = await fetch("/api/rect-load", { credentials: "same-origin" });
    const j = await res.json();
    if (!j?.ok) throw Error(j?.error || "读取失败");
    for (const k of Object.keys(saved)) delete saved[k];
    Object.assign(saved, j.drafts?.cities || {});
    // 迁移：服务器上没有、但浏览器里还留着旧 localStorage 草稿的城，先接过来，
    // 标成未保存，让他点一次「保存到服务器」就搬完（换浏览器/换机就不丢了）。
    let migrated = 0;
    for (const [id] of CITIES) {
      if (saved[id] && saved[id].length) continue;
      let local = null;
      try { local = JSON.parse(localStorage.getItem("rect-editor:" + id) || "null"); } catch (e) {}
      if (local && local.length) { saved[id] = local; migrated++; }
    }
    if (migrated) {
      dirty = true;
      toast("接住了 " + migrated + " 座城以前的浏览器草稿，点「保存到服务器」就存住");
    }
    return true;
  } catch (e) {
    toast("草稿载入失败：" + e.message);
    return false;
  }
}

async function saveDrafts() {
  const out = { ...(typeof saved !== "undefined" ? saved : {}) };
  for (const [id] of CITIES) {
    const key = storageKey(id);
    const list = id === city ? rects : (saved[key] || DEFAULTS[id] || []);
    out[key] = list.map(clean);
  }
  // 确保 __salin_overview__ 键存在（萨林总览分区框的存储键）
  out.__salin_overview__ = (city === "salin" ? rects : (saved.__salin_overview__ || DEFAULTS.salin || [])).map(clean);
  try {
    const res = await fetch("/api/rect-save", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ drafts: { cities: out } }),
    });
    const j = await res.json();
    if (!j?.ok) throw Error(j?.error || "保存失败");
    Object.assign(saved, out);
    dirty = false;
    updateState(); // 存完要让「有未保存的改动」立刻消失，别等下一次鼠标动作
    toast("已保存到 " + j.file + "（" + j.saved.cities + " 座城 / " + j.saved.rects + " 处）");
  } catch (e) {
    toast("保存失败：" + e.message);
  }
}

function storageKey(c) { return c === "salin" ? "__salin_overview__" : c; }
function loadCity(c) {
  if (city && rects.length && c !== city) saved[storageKey(city)] = rects.map(clean);
  city = c;
  const key = storageKey(c);
  // 服务端 DEFAULTS 与 saved 均已来自 rect-drafts 草稿叠加（游戏运行时同样读这份），两者一致；
  // 优先用服务端刚下发的 DEFAULTS（含新加的设施点），保存草稿或本地未保存改动在 persist 后写回 saved。
  const base = (dirty && Array.isArray(saved[key])) ? saved[key] : (DEFAULTS[c] || saved[key] || []);
  rects = JSON.parse(JSON.stringify(base));
  sel = -1;
  const salinZone = c.match(/^__salin_(royal|central|market|harbor|island)__$/)?.[1];
  art.src = (c === "__airship__")
    ? "/assets/airship-cutaway.webp?v=" + Date.now()
    : (c === "salin" || c === "__salin_overview__")
      ? "/assets/city-salin-overview.webp?v=" + Date.now()
      : salinZone
        ? "/assets/city-salin-" + salinZone + "-inside.webp?v=" + Date.now()
        : "/assets/city-" + c + "-inside.webp?v=" + Date.now();
  $("#cityName").textContent = (CITIES.find((x) => x[0] === c) || [c, c])[1];
  renderRegions(); renderCities(); render(); drawGrid(); applyZoom();
}

function persist() {
  dirty = true;
  saved[storageKey(city)] = rects.map(clean);
  render(); updateState();
}

/* ---------------- 左侧：城市 / 列表 / 选中面板 ---------------- */
function renderCities() {
  $("#cities").innerHTML = "";
  for (const [id, name] of citiesInRegion()) {
    const b = document.createElement("button");
    b.textContent = name;
    if (id === city) b.className = "on";
    b.onclick = () => { region = KINGDOMS[id] || "其他"; loadCity(id); };
    $("#cities").appendChild(b);
  }
}

/* 2026-12-26 用户：「编辑器这部分加一个区域切换不然城市太多了堆在一起，城区和城外编辑器都加上」
   21 座城挤在一个列表里 —— 左栏先按区域（王国）分组，点区域后只列这一国的城。 */
function regions() {
  const out = [];
  for (const [id] of CITIES) {
    const r = KINGDOMS[id] || "其他";
    if (!out.includes(r)) out.push(r);
  }
  return out;
}
function curRegion() {
  if (region && regions().includes(region)) return region;
  region = KINGDOMS[city] || regions()[0] || null;
  return region;
}
function citiesInRegion() {
  const r = curRegion();
  return CITIES.filter(([id]) => (KINGDOMS[id] || "其他") === r);
}
function renderRegions() {
  const box = $("#regions");
  if (!box) return;
  box.innerHTML = "";
  const cur = curRegion();
  for (const r of regions()) {
    const n = CITIES.filter(([id]) => (KINGDOMS[id] || "其他") === r).length;
    const b = document.createElement("button");
    b.textContent = r + " · " + n;
    b.title = "只看「" + r + "」的 " + n + " 座城";
    if (r === cur) b.className = "on";
    b.onclick = () => {
      if (r === curRegion()) return;
      region = r;
      const list = citiesInRegion();
      const keep = list.find(([id]) => id === city);
      loadCity((keep || list[0] || [city])[0]);
    };
    box.appendChild(b);
  }
}

function render() {
  wrap.querySelectorAll(".rect").forEach((n) => n.remove());
  rects.forEach((r, i) => {
    const c = COLORS[i % COLORS.length];
    const d = document.createElement("div");
    d.className = "rect" + (i === sel ? " on" : "");
    d.style.cssText = "left:" + r.x + "%;top:" + r.y + "%;width:" + r.w + "%;height:" + r.h + "%;border-color:" + c;
    d.dataset.i = i;
    const tag = document.createElement("span");
    tag.className = "tag"; tag.textContent = (i + 1) + "." + r.label;
    tag.style.background = c;
    const num = document.createElement("span");
    num.className = "num"; num.textContent = i + 1;
    const hnd = document.createElement("span");
    hnd.className = "hnd"; hnd.style.borderColor = c;
    d.append(tag, num, hnd);
    wrap.appendChild(d);
  });
  listEl.innerHTML = "";
  rects.forEach((r, i) => {
    const row = document.createElement("div");
    row.className = "row" + (i === sel ? " on" : "");
    row.onclick = () => { sel = i; render(); };
    const sw = document.createElement("span");
    sw.className = "sw"; sw.style.background = COLORS[i % COLORS.length];
    const idx = document.createElement("span");
    idx.className = "idx"; idx.textContent = i + 1;
    const nm = document.createElement("input");
    nm.className = "name"; nm.value = r.label; nm.spellcheck = false;
    nm.onclick = (e) => e.stopPropagation();
    nm.oninput = () => { r.label = nm.value; persist(); };
    const del = document.createElement("button");
    del.className = "del"; del.textContent = "×"; del.title = "删掉这一处";
    del.onclick = (e) => {
      e.stopPropagation();
      if (!confirm("删掉「" + r.label + "」？")) return;
      rects.splice(i, 1); if (sel >= i) sel = -1; persist();
    };
    row.append(sw, idx, nm, del);
    listEl.appendChild(row);
  });
  renderSel();
  updateState();
}

function renderSel() {
  const box = $("#selbox");
  if (sel < 0 || !rects[sel]) {
    box.innerHTML = '<div class="empty">没选中任何方框 · 在图上点一个框</div>';
    return;
  }
  const r = rects[sel];
  box.innerHTML = "";
  const t = document.createElement("div");
  t.className = "t"; t.textContent = "第 " + (sel + 1) + " 处";
  const grid = document.createElement("div");
  grid.className = "grid";
  const mk = (k, labelText, step) => {
    const f = document.createElement("div");
    const lb = document.createElement("label");
    lb.textContent = labelText;
    const inp = document.createElement("input");
    inp.type = "number"; inp.step = step; inp.value = r[k];
    inp.oninput = () => { r[k] = r1(+inp.value || 0); persist(); };
    f.append(lb, inp);
    return f;
  };
  const idf = document.createElement("div");
  idf.style.gridColumn = "1 / -1";
  const idl = document.createElement("label");
  idl.textContent = "id（决定用哪张设施图，别乱改）";
  const idi = document.createElement("input");
  idi.id = "idIn"; idi.value = r.id;
  idi.oninput = () => { r.id = idi.value.trim(); persist(); };
  idf.append(idl, idi);
  grid.append(idf, mk("x", "x %", "0.5"), mk("y", "y %", "0.5"),
    mk("w", "宽 %", "0.5"), mk("h", "高 %", "0.5"));
  box.append(t, grid);
}

function updateState() {
  const s = $("#state");
  s.className = "state" + (dirty ? " warn" : "");
  s.textContent = rects.length + " 处" + (dirty ? " · 有未保存的改动" : "");
  const bad = rects.filter((r) => r.x < 0 || r.y < 0 || r.x + r.w > 100.1 || r.y + r.h > 100.1);
  if (bad.length) {
    s.className = "state warn";
    s.textContent += " · " + bad.length + " 处出界";
  }
}

/* ---------------- 网格 ---------------- */
function drawGrid() {
  gridEl.querySelectorAll(".v,.h").forEach((n) => n.remove());
  for (let p = 5; p < 100; p += 5) {
    const maj = p % 10 === 0;
    const v = document.createElement("div");
    v.className = "v" + (maj ? " maj" : ""); v.style.left = p + "%";
    const h = document.createElement("div");
    h.className = "h" + (maj ? " maj" : ""); h.style.top = p + "%";
    gridEl.append(v, h);
  }
  gridEl.classList.toggle("on", gridOn);
}
let gridOn = true;
// 放大倍数：窄窗口底图只有 780 宽时，1% ≈ 7.8px，肉眼对不准，给 1/1.5/2/3 四档
let zoom = 1;
const ZOOMS = [1, 1.5, 2, 3];
function applyZoom() {
  wrap.style.width = zoom === 1 ? "100%" : (zoom * 100) + "%";
  wrap.style.maxWidth = zoom === 1 ? "1600px" : "none";
  const st = $("#stage");
  if (st) st.style.justifyContent = zoom === 1 ? "center" : "flex-start";
  const b = $("#btnZoom");
  if (b) b.textContent = "放大 " + zoom.toFixed(1) + "×";
}

/* ---------------- 鼠标交互 ---------------- */
function pct(ev) {
  const b = wrap.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(100, (ev.clientX - b.left) / b.width * 100)),
    y: Math.max(0, Math.min(100, (ev.clientY - b.top) / b.height * 100)),
  };
}

wrap.addEventListener("mousedown", (ev) => {
  if (ev.button !== 0) return;
  const p = pct(ev);
  const rectEl = ev.target.closest(".rect");

  if (rectEl) {
    const i = +rectEl.dataset.i;
    sel = i; render();
    const hitHandle = ev.target.classList.contains("hnd");
    const r = rects[i];
    mode = {
      kind: hitHandle ? "resize" : "move", i,
      ox: p.x, oy: p.y, x0: r.x, y0: r.y, w0: r.w, h0: r.h,
    };
  } else {
    // 空白处拖 = 新建
    const i = rects.length;
    rects.push({ id: "spot" + (i + 1), label: "新地点" + (i + 1), x: r1(p.x), y: r1(p.y), w: 10, h: 10 });
    sel = i;
    mode = { kind: "resize", i, ox: p.x, oy: p.y, x0: r1(p.x), y0: r1(p.y), w0: 0.1, h0: 0.1 };
    render();
  }
  ev.preventDefault();
});

window.addEventListener("mousemove", (ev) => {
  if (!mode) return;
  const p = pct(ev);
  const r = rects[mode.i];
  if (!r) return;
  if (mode.kind === "move") {
    r.x = r1(Math.max(0, Math.min(100 - r.w, mode.x0 + (p.x - mode.ox))));
    r.y = r1(Math.max(0, Math.min(100 - r.h, mode.y0 + (p.y - mode.oy))));
  } else {
    const ax = Math.min(mode.ox, p.x), ay = Math.min(mode.oy, p.y);
    const bx = Math.max(mode.ox, p.x), by = Math.max(mode.oy, p.y);
    r.x = r1(ax); r.y = r1(ay);
    r.w = r1(Math.max(0.5, bx - ax)); r.h = r1(Math.max(0.5, by - ay));
  }
  render();
});

window.addEventListener("mouseup", (ev) => {
  if (!mode) return;
  const m = mode; mode = null;
  if (m.kind === "resize" && rects[m.i] && rects[m.i].w < 1) {
    rects[m.i].w = 10; rects[m.i].h = 10;
  }
  persist();
  if (m.kind === "resize" && rects[m.i] && /^新地点/.test(rects[m.i].label)) {
    setTimeout(() => {
      const inp = listEl.querySelectorAll("input.name")[m.i];
      if (inp) { inp.focus(); inp.select(); }
    }, 30);
  }
});

// 方向键微调
window.addEventListener("keydown", (ev) => {
  if (sel < 0 || !rects[sel]) return;
  if (/input|textarea/i.test(ev.target.tagName)) return;
  const step = ev.shiftKey ? 1 : 0.2;
  const r = rects[sel];
  let used = true;
  switch (ev.key) {
    case "ArrowLeft": r.x = r1(r.x - step); break;
    case "ArrowRight": r.x = r1(r.x + step); break;
    case "ArrowUp": r.y = r1(r.y - step); break;
    case "ArrowDown": r.y = r1(r.y + step); break;
    case "Delete": case "Backspace":
      rects.splice(sel, 1); sel = -1; break;
    default: used = false;
  }
  if (used) { ev.preventDefault(); persist(); }
});

/* ---------------- 按钮 ---------------- */
$("#btnGrid").onclick = () => {
  gridOn = !gridOn;
  gridEl.classList.toggle("on", gridOn);
  $("#btnGrid").textContent = "网格 " + (gridOn ? "开" : "关");
};

$("#btnZoom").onclick = () => {
  const i = ZOOMS.indexOf(zoom);
  zoom = ZOOMS[(i + 1) % ZOOMS.length];
  applyZoom();
  toast("放大 " + zoom.toFixed(1) + "× · 拖滚动条看别处");
};

$("#btnSave").onclick = saveDrafts;

$("#btnReload").onclick = async () => {
  if (dirty && !confirm("草稿还没保存，重新载入会丢掉刚改的，继续？")) return;
  if (await loadDrafts()) {
    dirty = false;
    loadCity(city);
    toast("已重新载入");
  }
};

// 导出一份带得走的备份（服务器存了也不冲突，文件只当保险）
$("#btnExport").onclick = () => {
  const out = {};
  for (const [id] of CITIES) {
    const list = id === city ? rects : (saved[id] || DEFAULTS[id] || []);
    out[id] = list.map(clean);
  }
  const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "rects-all-" + new Date().toISOString().slice(0, 16).replace(/[:T]/g, "") + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  toast("已导出全部五城");
};

let toastT = null;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("on");
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove("on"), 2400);
}

/* ---------------- 启动 ---------------- */
(async () => {
  try {
    await loadDefaults();
  } catch (e) {
    toast("城里设施读不到：" + e.message);
  }
  await loadDrafts();
  loadCity("salin");
  const q = new URLSearchParams(location.search).get("city");
  if (q && DEFAULTS[q]) loadCity(q);
  // 无头探针用
  window.__dumpForTest = () => ({
    city,
    region: curRegion(),
    regions: regions(),
    visibleCities: citiesInRegion().map(([id]) => id),
    dirty,
    rects: rects.map(clean),
    savedCities: Object.keys(saved),
    cities: CITIES.map(([id]) => id),
    counts: Object.fromEntries(CITIES.map(([id]) => [id, (id === city ? rects : (saved[id] || [])).length])),
  });
})();
