// 区域地图编辑器（用户 m00440 第三组；m03035 收敛为「只做区域」）。
//
// 和之前的 map-editor / rect-editor 的差别只有一条，但很关键：
// **草稿直接存到服务器**（GET /api/editor-load、POST /api/editor-save，落在
// game/state/region-drafts.json），不再只躺 localStorage —— 换浏览器、换机器都在，
// 我这边也能直接读到你的草稿去画图、去回写 NATIONS / REGION_PLACES。
//
// 用户 m03035「区域只做区域 不用城市城市已经有了」+ m03053「采集点和城区都有了，
// 这边重复了」⇒ 这个编辑器**只剩全境这一层**：
//   · 采集点在各城城区图上的位置 → 用「采集点」那个编辑器（map-editor.html）
//   · 城区的底图/热区           → 用「对点」那个编辑器（rect-editor.html）
// 这里只干一件事：在南方海角那张全境图上摆**城镇**（名字、位置、印象描述、底图文件名），
// 好让我按描述把城画出来。
//
// 坐标一律是百分比（0~100），和 region.ts 里 pin.style.left/top = x+"%" 同一套口径。
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const state = {
    data: null, // region-editor-data.json
    drafts: { version: 1, cities: {}, places: [] }, // 服务器上的草稿
    sel: null, // 选中的城镇 {id}
    nation: "", // 当前在编哪一国（用户 m01205：马纳利亚 / 浮空群岛 也当一等国家）
    placing: false,
    dirty: false,
  };

  const STATUS = (msg, kind) => {
    const el = $("status");
    el.textContent = msg || "";
    el.className = kind === "warn" ? "warn" : "muted";
  };

  // ── 草稿读写 ──────────────────────────────────────────
  async function loadDrafts() {
    try {
      const r = await fetch("/api/editor-load", { credentials: "same-origin" });
      const j = await r.json();
      if (j?.ok && j.drafts) state.drafts = j.drafts;
      STATUS(`草稿已载入（${(state.drafts.places || []).length} 个区域点）`);
    } catch (e) {
      STATUS("草稿载入失败：" + e.message, "warn");
    }
  }
  async function saveDrafts() {
    try {
      const r = await fetch("/api/editor-save", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ drafts: state.drafts }),
      });
      const j = await r.json();
      if (!j?.ok) throw Error(j?.error || "保存失败");
      state.dirty = false;
      STATUS(`已保存到 ${j.file}（区域点 ${j.saved.places} 个）`);
    } catch (e) {
      STATUS("保存失败：" + e.message, "warn");
    }
  }
  function placesDraft() {
    if (!Array.isArray(state.drafts.places)) state.drafts.places = [];
    return state.drafts.places;
  }

  // ── 国家 / 城镇列表 ────────────────────────────────────
  // 用户 m01205：马纳利亚与浮空群岛也做成一等国家，「先把区域编辑加上有空我再编辑」。
  // ⇒ 左栏先选国家，再摆这一国的城镇；草稿里每个点都带 nation 字段。
  // 2026-11-18 用户 m04420 第 1 条「图1这几个都不需要如果需要我会加」：
  // 焰心帝国 / 奥瑞旧邦 / 孤灯群岛 三个国家还没有全境底图（mapExists=false），
  // 在编辑器里点了也只能看空白，所以左栏只列画了底图的国家。
  // 游戏内 region.ts 的 mappedNations() 早就是这么过滤的，这里对齐。
  function nations() {
    const all = state.data.nations || [];
    const withMap = all.filter((n) => n.mapExists);
    return withMap.length ? withMap : all;
  }
  function curNation() {
    const all = nations();
    return (
      all.find((n) => n.id === state.nation) ||
      all.find((n) => n.id === "tristain") ||
      all[0] ||
      null
    );
  }
  // 代码里已有的城（坐标从 NATIONS 的 nx/ny 来）+ 你在全境图上新加的城镇（按国家分开）。
  function regionPlaces() {
    const nid = curNation()?.id || "tristain";
    const draft = placesDraft();
    const hidden = new Set(draft.filter((d) => d.hidden).map((d) => d.id));
    const out = state.data.cities
      .filter((c) => (c.nation || "tristain") === nid && !hidden.has(c.id))
      .map((c) => {
        const d = draft.find((x) => x.id === c.id) || {};
        const nation = (state.data.nations || []).find((n) => (n.cities || []).some((x) => x.id === c.id));
        const nc = (nation?.cities || []).find((x) => x.id === c.id) || {};
        return {
          id: c.id,
          x: d.x ?? nc.nx ?? nc.x ?? c.cityPin?.x ?? 50,
          y: d.y ?? nc.ny ?? nc.y ?? c.cityPin?.y ?? 50,
          label: d.label ?? c.label ?? c.id,
          kind: "city",
          nation: nid,
          desc: d.desc ?? c.cityDesc ?? "",
          labelTop: d.labelTop ?? (c.id === "salin"),
          art: d.art ?? "",
          note: d.note ?? "",
          _isNew: false,
          _edited: Object.keys(d).length > 0,
        };
      });
    for (const d of draft) {
      if (state.data.cities.some((p) => p.id === d.id)) continue;
      if (d.hidden) continue;
      if ((d.nation || "tristain") !== nid) continue;
      out.push({
        id: d.id,
        x: d.x,
        y: d.y,
        label: d.label || d.id,
        kind: "city",
        nation: nid,
        desc: d.desc || "",
        labelTop: d.labelTop ?? false,
        art: d.art || "",
        note: d.note || "",
        _isNew: true,
        _edited: true,
      });
    }
    return out;
  }

  function currentImage() {
    const n = curNation();
    if (!n) return state.data.region.mapSmall || state.data.region.map;
    const src = n.mapSmall || n.map;
    if (src) return src;
    // 老数据（没有 nations[].mapSmall）退回区域默认图
    return n.id === "tristain" ? state.data.region.mapSmall || state.data.region.map : "";
  }

  function nationLabelOf(n) {
    if (!n) return "";
    // 托里斯汀那张全境图在游戏里叫「南方海角」（用户 m754）
    return n.id === "tristain" ? (state.data.region.cape || n.label) : n.label;
  }

  // ── 渲染 ──────────────────────────────────────────────
  function renderNations() {
    const box = $("nations");
    if (!box) return;
    box.textContent = "";
    const cur = curNation();
    for (const n of nations()) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = nationLabelOf(n);
      if (cur && cur.id === n.id) b.classList.add("on");
      if (!n.mapExists) b.classList.add("blank");
      b.onclick = () => {
        if (state.dirty && !confirm("草稿还没保存，换国家会丢掉刚改的，继续？")) return;
        state.nation = n.id;
        state.sel = null;
        renderAll();
      };
      box.append(b);
    }
    const head = $("listHeadText");
    if (head) head.textContent = `${nationLabelOf(cur)} · 城镇`;
  }

  function renderList() {
    const box = $("list");
    box.textContent = "";
    const rows = regionPlaces();
    for (const p of rows) {
      const row = document.createElement("div");
      row.className = "row";
      if (p._isNew) row.classList.add("new");
      else if (p._edited) row.classList.add("edited");
      if (state.sel && state.sel.id === p.id) row.classList.add("on");
      const dot = document.createElement("span");
      dot.className = "dot";
      const nm = document.createElement("span");
      nm.className = "nm";
      nm.textContent = p.label;
      const tier = document.createElement("span");
      tier.className = "tier";
      tier.textContent = p._isNew ? "新城镇" : "城镇";
      row.append(dot, nm, tier);
      row.onclick = () => select(p);
      box.append(row);
    }
    if (!rows.length) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = "还没有城镇，在图上空白处点一下就能加一个。";
      box.append(p);
    }
  }

  function renderMap() {
    const img = $("art");
    const src = currentImage();
    const wrap = $("mapwrap");
    const n = curNation();
    const nLabel = nationLabelOf(n);
    wrap.querySelectorAll(".pin").forEach((node) => node.remove());
    if (!src) {
      // 这一国还没有全境底图（比如刚建的马纳利亚 / 浮空群岛还没图）：
      // 换灰格子先摆点，坐标是百分比，图补上之后位置直接就对了。
      img.removeAttribute("src");
      img.style.display = "none";
      wrap.classList.add("blank");
      wrap.style.width = "min(880px, 100%)";
      wrap.style.height = "min(520px, 62vh)";
      $("mapNote").textContent = `${nLabel}的全境底图还没有 —— 先在格子上把城镇摆好，我按位置画图`;
      for (const p of regionPlaces()) {
        const pin = document.createElement("div");
        pin.className = "pin city";
        if (p.x > 74) pin.classList.add("flip");
        if (state.sel && state.sel.id === p.id) pin.classList.add("on");
        pin.style.left = p.x + "%";
        pin.style.top = p.y + "%";
        pin.dataset.id = p.id;
        const grip = document.createElement("i");
        const tag = document.createElement("span");
        tag.textContent = p.label;
        pin.append(grip, tag);
        pin.onmousedown = (ev) => startDrag(ev, pin, p);
        wrap.append(pin);
      }
      return;
    }
    wrap.classList.remove("blank");
    img.style.display = "";
    wrap.style.height = "";
    img.src = src;
    $("mapNote").textContent = `${nLabel}全境（${src}）—— 拖图上的点改位置，空白处点一下加一个城镇`;
    for (const p of regionPlaces()) {
      const pin = document.createElement("div");
      pin.className = "pin city";
      if (p.x > 74) pin.classList.add("flip");
      if (state.sel && state.sel.id === p.id) pin.classList.add("on");
      pin.style.left = p.x + "%";
      pin.style.top = p.y + "%";
      pin.dataset.id = p.id;
      const grip = document.createElement("i");
      const tag = document.createElement("span");
      tag.textContent = p.label;
      pin.append(grip, tag);
      pin.onmousedown = (ev) => startDrag(ev, pin, p);
      wrap.append(pin);
    }
    fitMap();
  }

  // 地图按「可用区域」铺满：宽高都算一遍取小的那个缩放比。
  // 不能用 max-width:100% —— 图会被容器宽度卡住，1280 宽下只剩一半大，
  // 而且高度方向永远铺不满，看着像图没加载完。
  function fitMap() {
    const img = $("art");
    if (!img.getAttribute("src") || !img.naturalWidth) {
      img.onload = () => fitMap();
      return;
    }
    const box = $("mapScroll");
    const availW = Math.max(120, box.clientWidth - 24);
    const availH = Math.max(120, box.clientHeight - 24);
    const scale = Math.min(availW / img.naturalWidth, availH / img.naturalHeight);
    const w = Math.round(img.naturalWidth * scale);
    const wrap = $("mapwrap");
    wrap.style.width = w + "px";
    img.style.width = "100%";
    img.style.height = "auto";
  }

  function renderAll() {
    $("hint").textContent =
      "左栏选国家 → 选城 → 图上点一下加点 → 右边填名字/印象描述 → 保存";
    renderNations();
    renderList();
    renderMap();
    renderPanel();
  }

  // ── 选点 / 表单 ───────────────────────────────────────
  function select(p) {
    state.sel = { id: p.id };
    renderList();
    renderMap();
    renderPanel();
  }

  function renderPanel() {
    const sel = state.sel;
    const rows = regionPlaces();
    const p = sel ? rows.find((x) => x.id === sel.id) : null;
    $("panelTitle").textContent = p ? p.label : "没选点";
    $("panelKind").textContent = p ? (p._isNew ? "新加的城镇" : p._edited ? "改过的城镇" : "已有城镇") : "";
    const on = !!p;
    for (const id of ["fLabel", "fId", "fX", "fY", "fLabelTop", "fDesc", "fArt", "fNote"]) {
      $(id).disabled = !on;
    }
    $("btnApply").disabled = !on;
    $("btnReset").disabled = !on || !sel;
    if (!p) {
      $("fLabel").value = "";
      $("fId").value = "";
      $("fX").value = "";
      $("fY").value = "";
      $("fDesc").value = "";
      $("fArt").value = "";
      $("fNote").value = "";
      $("fArtNote").textContent = "";
      return;
    }
    $("fLabel").value = p.label || "";
    $("fId").value = p.id || "";
    $("fId").readOnly = true; // 用户 m02845：id 不用人填，随机名和 id 是配好的一对
    $("fX").value = p.x;
    $("fY").value = p.y;
    $("fLabelTop").value = p.labelTop ? "1" : "";
    $("fDesc").value = p.desc || "";
    $("fArt").value = p.art || "";
    $("fNote").value = p.note || "";
    const city = state.data.cities.find((c) => c.id === p.id);
    $("fArtNote").textContent = p.art
      ? "当前底图：/assets/" + p.art
      : city && city.areaExists
        ? "当前城区底图：/assets/" + (city.areaImage || "").replace("/assets/", "")
        : "这座城还没有城区底图，等你写完印象描述我来画。";
  }

  // ── 拖动 ──────────────────────────────────────────────
  function startDrag(ev, pinEl, p) {
    ev.preventDefault();
    ev.stopPropagation();
    const wrap = $("mapwrap");
    const rect = wrap.getBoundingClientRect();
    const move = (e) => {
      const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
      const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
      p.x = Math.round(x * 10) / 10;
      p.y = Math.round(y * 10) / 10;
      pinEl.style.left = p.x + "%";
      pinEl.style.top = p.y + "%";
      if (state.sel && state.sel.id === p.id) {
        $("fX").value = p.x;
        $("fY").value = p.y;
      }
      state._dragTarget = p;
    };
    const up = () => {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      if (state._dragTarget) {
        writePoint(state._dragTarget);
        state._dragTarget = null;
      }
      renderList();
      renderPanel();
    };
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  }

  // ── 写回草稿 ──────────────────────────────────────────
  function writePoint(p) {
    const patch = {
      id: p.id,
      x: p.x,
      y: p.y,
      label: p.label,
      kind: "city",
      // 用户 m01205：草稿按国家分开存，回写时知道这个点归哪一国
      nation: p.nation || curNation()?.id || "tristain",
      desc: p.desc,
      labelTop: p.labelTop,
      art: p.art,
      note: p.note,
    };
    const draft = placesDraft();
    const i = draft.findIndex((d) => d.id === p.id);
    if (i >= 0) draft[i] = { ...draft[i], ...patch };
    else draft.push(patch);
    state.dirty = true;
  }

  function applyForm() {
    const sel = state.sel;
    if (!sel) return;
    const p = regionPlaces().find((x) => x.id === sel.id);
    if (!p) return;
    // id 不再由人填（用户 m02845）：新点的名字和 id 是随机配好的一对，这里只改名字。
    p.label = ($("fLabel").value || "").trim() || p.label || p.id;
    p.x = Math.max(0, Math.min(100, Number($("fX").value) || 0));
    p.y = Math.max(0, Math.min(100, Number($("fY").value) || 0));
    p.labelTop = $("fLabelTop").value === "1";
    p.desc = $("fDesc").value;
    p.art = ($("fArt").value || "").trim();
    p.note = $("fNote").value;
    writePoint(p);
    STATUS("已应用（记得点右上「保存到服务器」）");
    renderList();
    renderMap();
    renderPanel();
  }

  function resetPoint() {
    const sel = state.sel;
    if (!sel) return;
    const draft = placesDraft();
    const i = draft.findIndex((d) => d.id === sel.id);
    if (i >= 0) draft.splice(i, 1);
    state.dirty = true;
    STATUS("这个城镇的改动已撤销（回到代码里的原值）");
    state.sel = null;
    renderAll();
  }

  // 新城镇的名字随机生成（用户 m02845：「区域布置这个点随机生成名字，你保存之后
  // 根据城镇名字自己改id」）—— 名字和 id 是一对配好的，选中就同时定下来，
  // 用户不用手填 id；保存回来之后我按这套 id 回写 NATIONS / REGION_PLACES。
  const REGION_NAME_POOL = [
    { label: "湖光镇", id: "lakeglow" }, { label: "蓝湾港", id: "bluebay" },
    { label: "石阶村", id: "stonestep" }, { label: "云顶城", id: "cloudtop" },
    { label: "松风镇", id: "pinewind" }, { label: "沙丘港", id: "duneport" },
    { label: "盐湖镇", id: "saltlake" }, { label: "灯塔镇", id: "lampwick" },
    { label: "鹿溪村", id: "deercreek" }, { label: "铁砧镇", id: "anvil" },
    { label: "雨林镇", id: "rainwood" }, { label: "白鹭渡", id: "egret" },
    { label: "青石堡", id: "greenstone" }, { label: "雪瀑镇", id: "snowfall" },
    { label: "金穗村", id: "goldwheat" }, { label: "琥珀镇", id: "amberhold2" },
    { label: "鸥汀港", id: "gullport" }, { label: "林间镇", id: "woodbend" },
  ];

  function pickPair(rows) {
    const usedLabel = new Set(rows.map((r) => r.label));
    const usedId = new Set(rows.map((r) => r.id));
    const free = REGION_NAME_POOL.filter((n) => !usedLabel.has(n.label) && !usedId.has(n.id));
    const arr = free.length ? free : REGION_NAME_POOL;
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function newPoint(x, y) {
    const rows = regionPlaces();
    const pair = pickPair(rows);
    let id = pair.id;
    let k = 1;
    while (rows.some((r) => r.id === id)) id = pair.id + "_" + ++k;
    const p = {
      id,
      label: pair.label,
      kind: "city",
      nation: curNation()?.id || "tristain",
      x: x ?? 50,
      y: y ?? 50,
      desc: "",
      labelTop: false,
      art: "",
      note: "",
      _isNew: true,
    };
    writePoint(p);
    state.sel = { id: p.id };
    renderAll();
    // 名字选中，想改直接打字覆盖
    $("fLabel").focus();
    $("fLabel").select();
  }

  function deletePoint() {
    const sel = state.sel;
    if (!sel) return;
    if (!confirm(`删掉「${sel.id}」？这只删草稿里的记录，源码里的数据不动。`)) return;
    const p = regionPlaces().find((x) => x.id === sel.id);
    const draft = placesDraft();
    const i = draft.findIndex((d) => d.id === sel.id);
    if (p && p._isNew) {
      // 新加的：直接从草稿里抹掉
      if (i >= 0) draft.splice(i, 1);
    } else {
      // 原有的：标记成 hidden，回写时由我处理（不硬删，免得破坏地图）
      const rec = { id: sel.id, hidden: true };
      if (i >= 0) draft[i] = { ...draft[i], ...rec };
      else draft.push(rec);
    }
    state.sel = null;
    state.dirty = true;
    STATUS("已删掉（保存后生效）");
    renderAll();
  }

  // ── 事件绑定 ──────────────────────────────────────────
  function bind() {
    $("btnDel").onclick = deletePoint;
    $("btnApply").onclick = applyForm;
    $("btnReset").onclick = resetPoint;
    $("btnFit").onclick = fitMap;
    window.addEventListener("resize", () => {
      if (state.data) fitMap();
    });
    $("btnSave").onclick = saveDrafts;
    $("btnReload").onclick = async () => {
      if (state.dirty && !confirm("草稿还没保存，重新载入会丢掉刚改的，继续？")) return;
      await loadDrafts();
      state.sel = null;
      renderAll();
    };
    $("btnExport").onclick = () => {
      const blob = new Blob([JSON.stringify(state.drafts, null, 1)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "region-drafts.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    $("btnPlace").onclick = () => {
      state.placing = !state.placing;
      $("btnPlace").classList.toggle("on", state.placing);
      $("mapwrap").classList.toggle("placing", state.placing);
      STATUS(state.placing ? "在图上空白处点一下，就在那儿加一个城镇" : "");
    };
    $("mapwrap").onclick = (ev) => {
      if (!state.placing) return;
      if (ev.target && ev.target.classList && ev.target.classList.contains("pin")) return;
      const wrap = $("mapwrap");
      const rect = wrap.getBoundingClientRect();
      const x = Math.max(0, Math.min(100, ((ev.clientX - rect.left) / rect.width) * 100));
      const y = Math.max(0, Math.min(100, ((ev.clientY - rect.top) / rect.height) * 100));
      newPoint(Math.round(x * 10) / 10, Math.round(y * 10) / 10);
      state.placing = false;
      $("btnPlace").classList.remove("on");
      $("mapwrap").classList.remove("placing");
    };
    window.addEventListener("beforeunload", (e) => {
      if (!state.dirty) return;
      e.preventDefault();
      e.returnValue = "";
    });
  }

  // ── 启动 ──────────────────────────────────────────────
  async function boot() {
    const r = await fetch("/region-editor-data.json");
    state.data = await r.json();
    // 用线上 /api/rect-defaults 无关；国家全境图城市坐标直接拉一份当前 NATIONS 现值（通过新增的只读端点）
    try {
      const nr = await fetch("/api/nation-live", { credentials: "same-origin" });
      const nj = await nr.json();
      if (nj?.ok && Array.isArray(nj.nations)) {
        for (const ln of nj.nations) {
          const local = (state.data.nations || []).find((n) => n.id === ln.id);
          if (local) local.cities = ln.cities;
        }
      }
    } catch {}
    // 默认停在托里斯汀（老用户的据点就在这儿）；其余国家点上面那颗按钮切
    const all = state.data.nations || [];
    state.nation = (all.find((n) => n.id === "tristain") || all[0] || {}).id || "tristain";
    await loadDrafts();
    bind();
    renderAll();
    // 无头探针用：一次性把当前状态吐出来，方便断言
    window.__dumpForTest = () => ({
      sel: state.sel,
      nation: curNation()?.id || "",
      nationLabel: nationLabelOf(curNation()),
      nations: nations().map((n) => ({ id: n.id, label: n.label, mapExists: n.mapExists, cities: n.cities.length })),
      image: currentImage(),
      regionPlaces: regionPlaces().length,
      rows: regionPlaces().map((p) => ({ id: p.id, label: p.label, x: p.x, y: p.y, nation: p.nation, _isNew: !!p._isNew })),
      drafts: state.drafts,
      dirty: state.dirty,
    });
  }
  boot().catch((e) => {
    STATUS("启动失败：" + e.message, "warn");
    console.error(e);
  });
})();
