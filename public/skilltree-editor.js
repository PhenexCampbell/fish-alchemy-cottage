/**
 * 技能树编辑器（2026-11-19 用户 m01884）。
 *
 * 用户原话：
 *   「技能树我要你能显示这样的UI效果，给我做一个技能树编辑器，我要可以指定技能图标位置，
 *     等级，前置条件。
 *     前置条件一个是箭头指定的，上一级学会才能学；还有一个就是指定学会某个技能才能学习
 *     （一般是元素战技，比如学会火球才能学习）（可能是多个技能）；还有就是某一个属性
 *     点了多少点，比如烈焰，或者整个元素系。
 *     这几种情况会同时出现（条件写到明细说明就行了，技能树上只显示 图标+名字）」
 *
 * 铁律（跟 content-editor / map-editor 一样）：
 *   · 数据现读现算（/api/skilltree-defaults），编辑器不自带抄本；
 *   · 只存草稿（/api/skilltree-save），真写回走 scripts/apply-skilltree.mjs + 人工点头（用户 m00305）；
 *   · 逐条记 touched，写回只碰动过的节点（用户 m00340）；
 *   · 脚本外置 —— 服务端 CSP 是 script-src 'self'，内联 <script> 和 onclick= 都不执行。
 */
(function () {
  "use strict";

  // ── 版面常量（和 CSS 里的 --gapx/--gapy/--cell 对齐）──
  var LEFT = 30; // 左边距
  var TOP = 46; // 顶边距（给系名用）
  // 2026-11-20 用户 m04611「我要加一个半列的效果这样可以交替排版」：
  // 半格要能真放得下一个格子，所以格距从 118 拉到 150（半格 75 ≥ 格子 74）。
  var GAPX = 150;
  var GAPY = 96;
  var CELL = 74;
  var HALF = 0.5; // 半列

  // ── 状态 ──
  var S = {
    defaults: null, // 现算的默认布局
    layout: null, // 正在编辑的这份（初值取 drafts.layout || layout || defaults）
    base: null, // 打开时的原始值（判断 changed 用）
    enums: null,
    seriesByGroup: {},
    group: "combat",
    sel: null, // 选中的节点 id
    multi: {}, // 多选：{ id: true }（用户 m04663「能不能加一个多选一起拖拽」）
    arrowTo: null, // 正在给谁挑「上一级」来源（点一个格子就记进去）
    // 三块前置里「点名技能 / 属性点数」的勾选状态。
    // 不能只看数组空不空：勾上却还没选东西时，数组是空的，renderInspector 会按空数组
    // 把它又算回「没勾」⇒ 看着像点了没反应（用户 m04611「这2个选项不能编辑」）。
    ruleOn: {}, // { "<节点id>:skills" | ":attrs": true }
    touched: {}, // { id: ["pos"...] }
    busy: false,
  };

  // ── 小工具 ──
  function $(id) {
    return document.getElementById(id);
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function clear(n) {
    while (n.firstChild) n.removeChild(n.firstChild);
    return n;
  }
  function toast(msg, bad) {
    var t = $("toast");
    t.textContent = msg;
    t.className = bad ? "bad" : "";
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () {
      t.hidden = true;
    }, bad ? 4200 : 2200);
  }
  function iconUrl(name) {
    return "/assets/el-" + (name || "physical") + ".webp";
  }
  // 图标：技能用 el-*.webp，配方节点用它自己的成品图 good-<recipeId>.webp
  // （跟游戏里技能树那 127 个配方格同一张图，不然编辑器里全是同一个方块）。
  function nodeIcon(n) {
    return (n && n.iconImg) || iconUrl(n && n.icon);
  }
  function nodeList(group, withHidden) {
    return Object.keys(S.layout.nodes)
      .map(function (k) {
        return S.layout.nodes[k];
      })
      .filter(function (n) {
        if (!withHidden && n.hidden) return false;
        return !group || n.group === group;
      });
  }
  function groupCols(g) {
    var gd = S.layout.groups && S.layout.groups[g];
    return (gd && gd.cols) || [];
  }
  function groupLabel(g) {
    var gd = S.layout.groups && S.layout.groups[g];
    return (gd && gd.label) || g;
  }
  // 列（= 这一页里的一个系）是用户在编辑器里自己增删改的，存在 layout.groups[g].cols。
  // touched 里用 "group:<key>" 这个专用 id 记一笔，写回脚本据此只覆盖 groups.cols，
  // 不会顺手动到别的页（用户 m00340「只写动过的字段」）。
  function markGroupCols(g) {
    var key = "group:" + (g || S.group);
    S.touched[key] = ["cols"];
  }
  function isGroupChanged(g) {
    return !!S.touched["group:" + (g || S.group)];
  }

  /** 列头：单击改名 · 拖动换列（整列跟着走）· 悬停出 × 删列 */
  function colHeadEl(name, index, cols) {
    var hd = el("div", "colhead", name);
    hd.style.left = LEFT + index * GAPX + (GAPX - CELL) / 2 + "px";
    hd.style.top = "20px";
    if (isGroupChanged(S.group)) hd.classList.add("changed");
    hd.title = "点一下改名 · 左右拖可以整列换位置";

    hd.addEventListener("dblclick", function () {
      var v = prompt("这一列叫什么？", name);
      if (v == null) return;
      v = String(v).trim();
      if (!v || v === name) return;
      var cols2 = groupCols(S.group);
      if (cols2.indexOf(v) >= 0 && v !== name) {
        toast("已经有一列叫「" + v + "」了。", true);
        return;
      }
      cols2[index] = v;
      markGroupCols();
      render();
      renderTabs();
    });

    // 右键删列：空列直接删，有技能的列要确认（技能会跟着从树上消失）
    hd.addEventListener("contextmenu", function (ev) {
      ev.preventDefault();
      var cols2 = groupCols(S.group);
      if (cols2.length <= 1) {
        toast("至少得留一列。", true);
        return;
      }
      var inCol = nodeList(S.group).filter(function (n) {
        return !n.hidden && n.col === index;
      });
      if (inCol.length) {
        if (!confirm("「" + name + "」里还有 " + inCol.length + " 个技能。\n删掉这一列的话，它们会跟着从树上消失（源码不动，能撤销）。\n确定删？")) return;
        inCol.forEach(function (n) {
          n.hidden = true;
          mark(n.id, "hidden");
        });
      }
      // 删完把后面的列号整体左移一位
      nodeList(S.group).forEach(function (n) {
        if (n.hidden && inCol.indexOf(n) >= 0) return;
        if (n.col > index) {
          n.col -= 1;
          mark(n.id, "pos");
        }
      });
      cols2.splice(index, 1);
      markGroupCols();
      S.sel = null;
      render();
      renderTabs();
      renderInspector();
      toast("删掉了「" + name + "」这一列。");
    });

    // 整列换位置：拖列头时把它这一列的所有节点一起挪
    hd.addEventListener("pointerdown", function (ev) {
      if (ev.button !== 0) return;
      ev.preventDefault();
      var startX = ev.clientX;
      var moved = false;
      var mark1 = null;
      var board = $("board");
      function onMove(e) {
        var dx = e.clientX - startX;
        if (!moved && Math.abs(dx) < 5) return;
        moved = true;
        hd.classList.add("dragging");
        var to = clamp(Math.round((index * GAPX + dx) / GAPX), 0, Math.max(0, groupCols(S.group).length - 1));
        if (!mark1) {
          mark1 = el("div", "dropmark col");
          mark1.style.width = CELL + "px";
          mark1.style.height = "40px";
          board.appendChild(mark1);
        }
        var inner = $("boardInner");
        var ir = inner.getBoundingClientRect();
        var br = board.getBoundingClientRect();
        mark1.style.position = "absolute";
        mark1.style.left = ir.left - br.left + board.scrollLeft + LEFT + to * GAPX + (GAPX - CELL) / 2 + "px";
        mark1.style.top = ir.top - br.top + board.scrollTop + 18 + "px";
        mark1.dataset.to = String(to);
      }
      function onUp() {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        hd.classList.remove("dragging");
        if (mark1 && mark1.parentNode) mark1.parentNode.removeChild(mark1);
        if (!moved) return;
        var to = Number(mark1 && mark1.dataset.to);
        if (!isFinite(to) || to === index) return;
        moveColumn(index, to);
      }
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    });

    return hd;
  }

  /**
   * 整列搬家：把第 from 列的所有节点平移到 to 列，被挤开的那几列依次让位。
   * 用户 m04215「我要可以自由移动列」—— 挪的是列，不是单个格子，
   * 这样「战技→元素→生命」这种大顺序一拖就整块换。
   */
  function moveColumn(from, to) {
    var cols = groupCols(S.group);
    if (from === to || from < 0 || to < 0 || from >= cols.length) return;
    var order = cols.slice();
    var name = order.splice(from, 1)[0];
    order.splice(to, 0, name);
    // 旧列号 → 新列号
    var remap = {};
    cols.forEach(function (nm, i) {
      var ni = order.indexOf(nm);
      if (nm === name) ni = to;
      if (ni >= 0) remap[i] = ni;
    });
    nodeList(S.group).forEach(function (n) {
      if (n.hidden) return;
      var ni = remap[n.col];
      if (ni == null || ni === n.col) return;
      n.col = ni;
      mark(n.id, "pos");
    });
    S.layout.groups[S.group].cols = order;
    markGroupCols();
    render();
    renderTabs();
    toast("「" + name + "」整列挪到第 " + (to + 1) + " 列。");
  }
  function tierLabel(t) {
    var m = S.enums && S.enums.tierLabel;
    return (m && m[t]) || t + " 阶";
  }
  function tierKey(t) {
    var m = S.enums && S.enums.tierKey;
    return (m && m[t]) || String(t);
  }
  function tierMinLevel(t) {
    var m = S.enums && S.enums.tierMinLevel;
    return (m && m[t]) || 1;
  }
  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }
  /**
   * 把列号吸附到半格（用户 m04611「我要加一个半列的效果这样可以交替排版」）。
   * col 允许 0.5 步长：0、0.5、1、1.5 ……
   */
  function snapCol(c) {
    return Math.round(Number(c) / HALF) * HALF;
  }
  /** 某一列最多到哪（半格列也算在内） */
  function maxColOf(group) {
    return Math.max(0, groupCols(group).length - 1);
  }
  function nodeAt(group, col, row) {
    var hit = null;
    nodeList(group).forEach(function (n) {
      // 拿掉的（hidden）不占位置：别让它挡住别人挪过来
      if (n.hidden) return;
      // 半列：用容差比较，否则 0.5 永远命不中
      if (Math.abs(n.col - col) < 0.26 && n.row === row) hit = n;
    });
    return hit;
  }

  // ── 改动标记 ──
  function mark(id, what) {
    var arr = S.touched[id] || (S.touched[id] = []);
    if (arr.indexOf(what) < 0) arr.push(what);
  }
  function isChanged(id) {
    return !!S.touched[id];
  }
  function resetTouchedByCompare() {
    // 只有真的和打开时不一样才算动过（防止点一下没改也标黄）
    var out = {};
    Object.keys(S.touched).forEach(function (id) {
      // 整页列定义那种改动（group:<key>）不是节点，单独比
      if (id.indexOf("group:") === 0) {
        var g = id.slice(6);
        var ca = (S.layout.groups && S.layout.groups[g] && S.layout.groups[g].cols) || [];
        var cb0 = (S.base.groups && S.base.groups[g] && S.base.groups[g].cols) || [];
        if (JSON.stringify(ca) !== JSON.stringify(cb0)) out[id] = ["cols"];
        return;
      }
      var a = S.layout.nodes[id];
      var b = S.base.nodes[id];
      if (!a || !b) {
        out[id] = S.touched[id];
        return;
      }
      if (a.col !== b.col || a.row !== b.row) out[id] = merge(out[id], ["pos"]);
      // 换树（搬到另一个分类）也算位置改动 —— 列/行/分类/所属系一起走 "pos" 这一包，
      // 否则写回时 group 没被 touched 覆盖，搬过去的技能下次加载又回原来的树。
      if (a.group !== b.group || a.series !== b.series) out[id] = merge(out[id], ["pos"]);
      if (a.tier !== b.tier) out[id] = merge(out[id], ["tier"]);
      if (a.icon !== b.icon) out[id] = merge(out[id], ["icon"]);
      if ((a.note || "") !== (b.note || "")) out[id] = merge(out[id], ["note"]);
      if (a.cost !== b.cost) out[id] = merge(out[id], ["cost"]);
      if (a.pool !== b.pool) out[id] = merge(out[id], ["pool"]);
      if (!!a.hidden !== !!b.hidden) out[id] = merge(out[id], ["hidden"]);
      if (JSON.stringify(a.req) !== JSON.stringify(b.req)) out[id] = merge(out[id], ["req"]);
    });
    S.touched = out;
    function merge(x, y) {
      var r = (x || []).slice();
      y.forEach(function (k) {
        if (r.indexOf(k) < 0) r.push(k);
      });
      return r;
    }
  }
  function changedCount() {
    return Object.keys(S.touched).length;
  }

  // ── 拉数据 ──
  function load() {
    setStatus("正在载入…");
    return Promise.all([
      fetch("/api/skilltree-defaults").then(function (r) {
        return r.json();
      }),
      fetch("/api/skilltree-load").then(function (r) {
        return r.json();
      }),
    ])
      .then(function (res) {
        var d = res[0] || {};
        var dr = res[1] || {};
        if (!d.ok) throw new Error(d.error || "拿不到默认布局");
        S.defaults = d.defaults;
        S.enums = d.defaults.enums;
        S.seriesByGroup = d.seriesByGroup || {};
        // 正在生效的那份（state/skilltree-layout.json）优先于现算的默认值
        S.base = d.layout || d.defaults;
        var draft = dr.ok && dr.drafts && dr.drafts.layout;
        // 必须深拷贝：没有草稿时 S.layout 和 S.base 若指向同一个对象，
        // 改任何字段都会把 S.base 一起改掉 → resetTouchedByCompare 比不出差异 → touched 永远是空，
        // 保存下来就是个空改动（2026-11-19 实测踩到：勾掉「上一级学会」保存后 drafts.touched = {}）。
        S.layout = JSON.parse(JSON.stringify(draft || S.base));
        // 补齐（草稿可能是旧版本存的）
        S.layout.groups = S.layout.groups || S.base.groups;
        S.layout.nodes = S.layout.nodes || S.base.nodes;
        S.layout.edges = S.layout.edges || [];
        S.touched = {};
        if (draft && dr.drafts.touched) S.touched = dr.drafts.touched;
        S.sel = null;
        S.group = (S.enums.groups[0] || {}).key || "combat";
        renderTabs();
        render();
        setStatus(
          draft ? "载入了草稿" : "载入了生效布局",
          Object.keys(S.layout.nodes).length + " 条 · " + (S.layout.edges || []).length + " 条箭头",
        );
      })
      .catch(function (e) {
        setStatus("载入失败：" + e.message, null, true);
      });
  }

  function setStatus(main, extra, bad) {
    var a = $("statusText");
    a.textContent = main || "";
    a.className = bad ? "err" : "";
    $("statusExtra").textContent = extra || "";
  }

  // ── 顶栏分类页签 ──
  function renderTabs() {
    var host = clear($("gtabs"));
    // 分类页签按布局走（2026-11-20 用户 m04908「再加个新增树分类的按钮和删除分类的按钮」）：
    // 以前读 S.enums.groups 是服务端写死的五类，新加的分类根本显示不出来。
    var keys = Object.keys(S.layout.groups || {});
    keys.forEach(function (k) {
      var gd = S.layout.groups[k] || {};
      var b = el("button", k === S.group ? "on" : "", gd.label || k);
      var n = nodeList(k).length;
      b.appendChild(el("span", "n", String(n)));
      b.type = "button";
      b.addEventListener("click", function () {
        S.group = k;
        S.sel = null;
        renderTabs();
        render();
        renderInspector();
      });
      host.appendChild(b);
    });
    if (keys.indexOf(S.group) < 0 && keys.length) S.group = keys[0];
  }

  // ── 画树 ──
  function render() {
    resetTouchedByCompare();
    var host = clear($("boardInner"));
    var nodes = nodeList(S.group);
    var cols = groupCols(S.group);
    var maxRow = 0;
    var maxCol = 0;
    nodes.forEach(function (n) {
      if (n.row > maxRow) maxRow = n.row;
      if (n.col > maxCol) maxCol = n.col;
    });
    // 网格要比节点多留两行/一列，方便把东西拖到空白处
    var gridRows = maxRow + 3;
    // 半列也算宽度：格子可以落在 0.5 的位置上，网格要多留半格
    var gridCols = Math.max(1, cols.length, Math.ceil(maxCol) + 1);
    var w = LEFT + gridCols * GAPX + 40;
    var h = TOP + gridRows * GAPY + 30;
    host.style.width = w + "px";
    host.style.height = h + "px";

    // ── 网格（2026-11-20 用户 m04215「我可以指定一列类似这样的网格移动」）──
    // 以前只有背景那层 24px 的装饰细格，跟真实格子（118×96）对不上，看不出哪一格是空的。
    // 现在按真实格距画横竖线 + 左侧行号，空行一眼可见。
    var grid = el("div", "gridlayer");
    for (var r = 0; r < gridRows; r++) {
      var hl = el("div", "gridline h");
      hl.style.top = TOP + r * GAPY - 10 + "px";
      hl.style.left = LEFT - 14 + "px";
      hl.style.width = gridCols * GAPX + "px";
      grid.appendChild(hl);
      var rn = el("div", "rownum", String(r));
      rn.style.top = TOP + r * GAPY - 4 + "px";
      grid.appendChild(rn);
    }
    for (var c = 0; c < gridCols; c++) {
      var vl = el("div", "gridline v");
      vl.style.left = LEFT + c * GAPX - 10 + "px";
      vl.style.top = TOP - 14 + "px";
      vl.style.height = gridRows * GAPY + "px";
      grid.appendChild(vl);
      // 半格虚线（用户 m04611「我要加一个半列的效果这样可以交替排版」）：
      // 画得比整列浅一点，拖格子时能看出半格落点在哪。
      if (c < gridCols - 1) {
        var vh = el("div", "gridline v half");
        vh.style.left = LEFT + (c + HALF) * GAPX - 10 + "px";
        vh.style.top = TOP - 14 + "px";
        vh.style.height = gridRows * GAPY + "px";
        grid.appendChild(vh);
      }
    }
    host.appendChild(grid);

    // 系名（列头）：单击改名、拖动换列、悬停出现 × 删列
    cols.forEach(function (name, i) {
      host.appendChild(colHeadEl(name, i, cols));
    });
    // 末尾加一列
    var addBtn = el("button", "addcol", "＋");
    addBtn.type = "button";
    addBtn.title = "在最右边加一列（空列，往里拖技能就行）";
    addBtn.style.left = LEFT + cols.length * GAPX + (GAPX - CELL) / 2 + "px";
    addBtn.style.top = "16px";
    addBtn.addEventListener("click", function () {
      var cols2 = groupCols(S.group);
      cols2.push("新列 " + (cols2.length + 1));
      markGroupCols();
      render();
      toast("加了一列。点列名可以改名，把技能拖进去就行。");
    });
    host.appendChild(addBtn);

    // 阶位分隔线：同一列里 tier 发生变化的那一行上方画一条
    var byCol = {};
    nodes.forEach(function (n) {
      (byCol[n.col] = byCol[n.col] || []).push(n);
    });
    Object.keys(byCol).forEach(function (c) {
      var list = byCol[c].slice().sort(function (a, b) {
        return a.row - b.row;
      });
      for (var i = 1; i < list.length; i++) {
        if (list[i].tier !== list[i - 1].tier) {
          var y = TOP + list[i].row * GAPY - 16;
          var ln = el("div", "tierline");
          ln.style.left = LEFT + Number(c) * GAPX + (GAPX - CELL) / 2 - 8 + "px";
          ln.style.top = y + "px";
          ln.style.width = CELL + 16 + "px";
          ln.appendChild(el("span", "", tierLabel(list[i].tier)));
          host.appendChild(ln);
        }
      }
    });

    // 连边（先画，压在最底下）
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("id", "edges");
    svg.setAttribute("width", String(w));
    svg.setAttribute("height", String(h));
    host.appendChild(svg);
    drawEdges(svg);

    // 格子
    nodes.forEach(function (n) {
      host.appendChild(cellEl(n));
    });
    // 右栏仓库区跟着重画（2026-11-20 用户 m04955：移出树的技能放这边）
    renderWarehouse();
    renderSelBar();
  }

  function centerOf(n) {
    return {
      id: n.id,
      x: LEFT + n.col * GAPX + (GAPX - CELL) / 2 + CELL / 2,
      y: TOP + n.row * GAPY + 38,
    };
  }

  // 一格在画布上的矩形（跟 .cell 的实际高度对齐：padding 上下 9 + 图标 40 +
  // gap 6 + 名字约 14 ≈ 69，取 68 留一点余量）。
  function cellRect(n) {
    var left = LEFT + n.col * GAPX + (GAPX - CELL) / 2;
    var top = TOP + n.row * GAPY;
    return { x0: left, x1: left + CELL, y0: top, y1: top + 68 };
  }

  // 用户 m07032「这边 线条应该在下面再拐弯」：折线的横向那一段原来固定走
  // 两格的中点，正好压在中间那一行的格子上（实战例子：旋风斩击 → 神圣风暴
  // 会横穿「圣刃」那格，看着像连错了）。改成先算中点，被格子挡就往下让到
  // 挡路格子的下面；下面没地方再往上让，两边都不行才回退到中点。
  function elbowY(a, b, nodes) {
    var mid = (a.y + b.y) / 2;
    var x0 = Math.min(a.x, b.x) - 2;
    var x1 = Math.max(a.x, b.x) + 2;
    var below = 0;
    var above = Infinity;
    Object.keys(nodes).forEach(function (id) {
      var n = nodes[id];
      if (n.group !== S.group || n.hidden) return;
      if (id === a.id || id === b.id) return;
      var r = cellRect(n);
      if (r.x1 < x0 || r.x0 > x1) return; // 横向不重叠，不算挡路
      if (mid <= r.y0 - 6 || mid >= r.y1 + 6) return; // 纵向也不重叠
      if (r.y1 + 14 > below) below = r.y1 + 14;
      if (r.y0 - 14 < above) above = r.y0 - 14;
    });
    if (below && below < b.y - 34) return below;
    if (above < Infinity && above > a.y + 34) return above;
    return mid;
  }

  function drawEdges(svg) {
    var nodes = S.layout.nodes;
    var sel = S.sel;

    /** 从 a 画一条带箭头的折线到 b（绕开中间的格子） */
    function prevArrow(a, b, cls) {
      var p = document.createElementNS("http://www.w3.org/2000/svg", "path");
      var mid = elbowY(a, b, nodes);
      p.setAttribute(
        "d",
        "M" + a.x + " " + (a.y + 30) + " L" + a.x + " " + mid + " L" + b.x + " " + mid + " L" + b.x + " " + (b.y - 30),
      );
      p.setAttribute("marker-end", "url(#arrow)");
      if (cls) p.setAttribute("class", cls);
      svg.appendChild(p);
    }

    // 上一级箭头
    Object.keys(nodes).forEach(function (id) {
      var n = nodes[id];
      if (n.group !== S.group) return;
      if (n.hidden) return;
      if (!n.req) return;
      // ① 显式拖出来的箭头（用户 m04611「最好可以有个箭头我去拖住，有时候上一级在
      //   左边或者右边或者上面几行」）—— 指到谁就是谁，可以跨列跨行
      var from = Array.isArray(n.req.prevFrom) ? n.req.prevFrom.filter(Boolean) : [];
      if (from.length) {
        from.forEach(function (srcId) {
          var up = nodes[srcId];
          if (!up || up.group !== S.group || up.hidden) return;
          prevArrow(centerOf(up), centerOf(n), sel && (id === sel || srcId === sel) ? "hi" : "");
        });
        return;
      }
      // ② 老口径：同列上一行 N 格
      if (!n.req.prev) return;
      var up2 = nodeAt(n.group, n.col, n.row - 1);
      if (!up2) return;
      prevArrow(centerOf(up2), centerOf(n), sel && (id === sel || up2.id === sel) ? "hi" : "");
    });
    // 点名要求：从被要求的技能画虚箭到它（允许跨列）
    Object.keys(nodes).forEach(function (id) {
      var n = nodes[id];
      if (n.group !== S.group) return;
      (n.req && n.req.skills ? n.req.skills : []).forEach(function (srcId) {
        var src = nodes[srcId];
        if (!src || src.group !== S.group) return;
        var a = centerOf(src);
        var b = centerOf(n);
        var p = document.createElementNS("http://www.w3.org/2000/svg", "path");
        p.setAttribute(
          "d",
          "M" + a.x + " " + a.y + " C" + a.x + " " + (a.y + 60) + " " + b.x + " " + (b.y - 60) + " " + b.x + " " + b.y,
        );
        p.setAttribute("stroke-dasharray", "5 4");
        p.setAttribute("marker-end", "url(#arrow)");
        if (sel && (id === sel || srcId === sel)) p.setAttribute("class", "hi");
        else p.setAttribute("class", "dim");
        svg.appendChild(p);
      });
    });
    // 箭头定义
    var defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    var mk = document.createElementNS("http://www.w3.org/2000/svg", "marker");
    mk.setAttribute("id", "arrow");
    mk.setAttribute("viewBox", "0 0 10 10");
    mk.setAttribute("refX", "8");
    mk.setAttribute("refY", "5");
    mk.setAttribute("markerWidth", "6");
    mk.setAttribute("markerHeight", "6");
    mk.setAttribute("orient", "auto-start-reverse");
    var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M 0 0 L 10 5 L 0 10 z");
    path.setAttribute("fill", "#b9ac94");
    mk.appendChild(path);
    defs.appendChild(mk);
    svg.appendChild(defs);
  }

  function cellEl(n) {
    var wrap = el("div", "cellwrap");
    wrap.style.left = LEFT + n.col * GAPX + (GAPX - CELL) / 2 + "px";
    wrap.style.top = TOP + n.row * GAPY + "px";
    var c = el(
      "div",
      "cell" +
        (S.sel === n.id ? " on" : "") +
        (S.multi[n.id] ? " multi" : "") +
        (isChanged(n.id) ? " changed" : "") +
        (n.hidden ? " off" : ""),
    );
    c.dataset.id = n.id;
    c.dataset.tier = String(n.tier || 1);
    c.title = descReqOf(n) + "\n（拖我换位置；Shift 点可以多选，选中的一起拖）";
    var img = el("img");
    img.src = nodeIcon(n);
    img.alt = n.label;
    img.draggable = false;
    c.appendChild(img);
    c.appendChild(el("div", "nm", n.label));
    c.appendChild(el("span", "tierkey", tierKey(n.tier || 1)));
    // 条件角标：有几条非默认前置就挂个点
    var extra = extraReqOf(n);
    if (extra > 0) c.appendChild(el("span", "flag", "●" + extra));
    wrap.appendChild(c);

    c.addEventListener("pointerdown", function (ev) {
      startDrag(ev, n, c, wrap);
    });
    return wrap;
  }

  /** 除「等级 + 上一级」之外，还有几条额外要求（点名技能 / 属性点）。 */
  function extraReqOf(n) {
    var r = n.req || {};
    var k = (r.skills || []).length + (r.attrs || []).length;
    return k;
  }

  /**
   * 把前置翻成一句明细（跟服务端 describeReq 同一套口径）。
   * 必须在改完条件后现算 —— 加载时存下的 reqText 是旧的，改完还显示老文案会自相矛盾。
   */
  function descReqOf(n) {
    var r = n.req || {};
    var out = [];
    var lv = r.level > 0 ? r.level : tierMinLevel(n.tier);
    if (lv > 0) out.push("等级 " + lv + " 级");
    // 显式箭头（用户 m04611）优先于老的「上一级学会 N 条」
    var from = Array.isArray(r.prevFrom) ? r.prevFrom.filter(Boolean) : [];
    if (from.length) {
      var names = from.map(function (id) {
        var t0 = S.layout.nodes[id];
        return "「" + (t0 ? t0.label : id) + "」";
      });
      out.push("接在" + names.join(" + ") + "后面");
    } else if (r.prev > 0) {
      // 用户 m05300：不再拼「（或本系点满 N 点）」—— 那条豁免整个去掉了
      out.push("上一级学会 " + r.prev + " 条");
    }
    (r.skills || []).forEach(function (id) {
      var t = S.layout.nodes[id];
      out.push("先学会「" + (t ? t.label : id) + "」");
    });
    (r.attrs || []).forEach(function (a) {
      var nm = a.kind === "group" ? groupLabel(a.name) : a.name;
      out.push((nm || a.name) + " 点了 " + a.n + " 点");
    });
    if (n.note) out.push(n.note);
    return out.length ? out.join(" · ") : "没有前置";
  }

  // ── 拖拽 ──
  /**
   * 拖动换位置。
   * 2026-11-20 用户 m04663「能不能加一个多选一起拖拽」：
   * Shift/Ctrl + 点 = 多选，拖其中任意一个，选中的一起搬（保持相对位置）。
   */
  function selectedIds(n) {
    var ids = Object.keys(S.multi).filter(function (k) {
      return S.multi[k] && S.layout.nodes[k] && S.layout.nodes[k].group === S.group;
    });
    if (ids.indexOf(n.id) >= 0) return ids;
    return [n.id];
  }

  function startDrag(ev, n, cell, wrap) {
    if (ev.button !== 0) return;
    ev.preventDefault();
    // 「挑上一级」模式（用户 m04611「最好可以有个箭头我去拖住」）：
    // 这时候点哪个格子，就是把那个格子记成这一条的上一级。
    if (S.arrowTo) {
      var target = S.layout.nodes[S.arrowTo];
      if (!target) {
        S.arrowTo = null;
        render();
        renderInspector();
        return;
      }
      if (n.id === S.arrowTo) {
        toast("不能把自己当上一级。", true);
        return;
      }
      var list = Array.isArray(target.req.prevFrom) ? target.req.prevFrom : (target.req.prevFrom = []);
      var at = list.indexOf(n.id);
      if (at >= 0) list.splice(at, 1);
      else list.push(n.id);
      target.req.prev = 0; // 用了显式箭头就不走「同列上一行」那套
      mark(target.id, "req");
      S.arrowTo = null;
      render();
      renderInspector();
      toast(at >= 0 ? "去掉了「" + n.label + "」这条箭头。" : "「" + target.label + "」要接在「" + n.label + "」后面了。");
      return;
    }
    // Shift / Ctrl 点在格子上 = 加选或取消选
    if (ev.shiftKey || ev.ctrlKey || ev.metaKey) {
      S.multi[n.id] = !S.multi[n.id];
      S.sel = n.id;
      render();
      renderInspector();
      return;
    }
    S.sel = n.id;
    var moveSet = selectedIds(n);
    // 拖的那格如果不在多选里，就只拖它自己（并把多选清掉，避免"以为拖一整个"）
    if (moveSet.length === 1) S.multi = {};
    var startX = ev.clientX;
    var startY = ev.clientY;
    var moved = false;
    var mark1 = null;
    var board = $("board");

    function onMove(e) {
      var dx = e.clientX - startX;
      var dy = e.clientY - startY;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 5) return;
      moved = true;
      cell.classList.add("dragging");
      // 目标格：按原点位移折算成 (col,row)，列吸附到半格
      var cols = groupCols(S.group);
      var targetCol = clamp(snapCol((n.col * GAPX + dx) / GAPX), 0, Math.max(0, cols.length - 1));
      var targetRow = clamp(Math.round((n.row * GAPY + dy) / GAPY), 0, 999);
      var dCol = targetCol - n.col;
      var dRow = targetRow - n.row;
      if (!mark1) {
        mark1 = el("div", "dropmark");
        mark1.style.width = CELL + "px";
        mark1.style.height = cell.offsetHeight + "px";
        board.appendChild(mark1);
      }
      // dropmark 是 fixed 到 board 坐标系里的，用 boardInner 的偏移 + 滚动
      var inner = $("boardInner");
      var ir = inner.getBoundingClientRect();
      var br = board.getBoundingClientRect();
      mark1.style.position = "absolute";
      mark1.style.left = ir.left - br.left + board.scrollLeft + LEFT + n.col * GAPX + dCol * GAPX + (GAPX - CELL) / 2 + "px";
      mark1.style.top = ir.top - br.top + board.scrollTop + TOP + n.row * GAPY + dRow * GAPY + "px";
      mark1.dataset.dcol = String(dCol);
      mark1.dataset.drow = String(dRow);
      // 多选时给整批画出落点预览
      var old = document.querySelectorAll(".dropmark.ghost");
      for (var i = 0; i < old.length; i++) old[i].parentNode.removeChild(old[i]);
      if (moveSet.length > 1) {
        moveSet.forEach(function (id) {
          var m = S.layout.nodes[id];
          if (!m) return;
          var gmark = el("div", "dropmark ghost");
          gmark.style.position = "absolute";
          gmark.style.width = CELL + "px";
          gmark.style.height = cell.offsetHeight + "px";
          gmark.style.left = ir.left - br.left + board.scrollLeft + LEFT + (m.col + dCol) * GAPX + (GAPX - CELL) / 2 + "px";
          gmark.style.top = ir.top - br.top + board.scrollTop + TOP + (m.row + dRow) * GAPY + "px";
          board.appendChild(gmark);
        });
      }
    }

    function clearGhost() {
      var old = document.querySelectorAll(".dropmark.ghost");
      for (var i = 0; i < old.length; i++) old[i].parentNode.removeChild(old[i]);
    }

    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      cell.classList.remove("dragging");
      if (!moved) {
        if (mark1 && mark1.parentNode) mark1.parentNode.removeChild(mark1);
        render();
        renderInspector();
        return;
      }
      var dCol = Number(mark1.dataset.dcol);
      var dRow = Number(mark1.dataset.drow);
      if (mark1 && mark1.parentNode) mark1.parentNode.removeChild(mark1);
      clearGhost();
      if (dCol === 0 && dRow === 0) {
        render();
        renderInspector();
        return;
      }
      // 先整批查冲突：任何一格被占就整批不动（避免搬一半）
      var moving = {};
      moveSet.forEach(function (id) {
        moving[id] = true;
      });
      var colsLen = groupCols(S.group).length;
      var bad = null;
      for (var k = 0; k < moveSet.length; k++) {
        var m = S.layout.nodes[moveSet[k]];
        if (!m) continue;
        var tc = m.col + dCol;
        var tr = m.row + dRow;
        if (tc < 0 || tc > Math.max(0, colsLen - 1) || tr < 0) {
          bad = "这一批里有格子会被推到外面去，换个方向试试。";
          break;
        }
        var occ = nodeAt(S.group, tc, tr);
        if (occ && !moving[occ.id]) {
          bad = "第 " + tr + " 行第 " + tc + " 列已经有「" + occ.label + "」了。";
          break;
        }
      }
      if (bad) {
        toast(bad, true);
        render();
        renderInspector();
        return;
      }
      moveSet.forEach(function (id) {
        var m = S.layout.nodes[id];
        if (!m) return;
        m.col = snapCol(m.col + dCol);
        m.row = m.row + dRow;
        mark(id, "pos");
      });
      render();
      renderInspector();
      if (moveSet.length > 1) toast("一起搬了 " + moveSet.length + " 个。");
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  // ── 右栏 ──
  function renderInspector() {
    var host = clear($("inspector"));
    if (!S.sel || !S.layout.nodes[S.sel]) {
      host.appendChild(el("p", "empty", "点左边任意一个技能格，这里改它的前置。"));
      return;
    }
    var n = S.layout.nodes[S.sel];

    // 头
    var head = el("div", "fhead");
    var img = el("img");
    img.src = nodeIcon(n);
    head.appendChild(img);
    var box = el("div");
    box.appendChild(el("h2", "", n.label));
    box.appendChild(el("div", "id", n.id));
    head.appendChild(box);
    head.appendChild(el("span", "spacer"));
    var del = el("button", "mini bad", n.hidden ? "放回树" : "移出树");
    del.type = "button";
    del.title = n.hidden
      ? "把它放回树里（位置还在原处）"
      : "从这棵树上拿掉 —— 游戏里就不显示它了，但源码里的定义不动，随时能放回来";
    del.addEventListener("click", function () {
      // 不能真 delete：layoutOf() 会把生效布局和默认布局合起来（base.nodes 里还有它），
      // 删掉的节点下次加载就自己回来了。改成打 hidden 标记，由服务端过滤。
      n.hidden = !n.hidden;
      mark(n.id, "hidden");
      render();
      renderInspector();
      toast(n.hidden ? "已从树上拿掉「" + n.label + "」（源码没动，随时能放回）" : "已放回「" + n.label + "」");
    });
    head.appendChild(del);
    host.appendChild(head);

    // 摘要（树上只显示图标+名字，条件全在这句里）
    var sum = el("div", "summary");
    sum.appendChild(el("b", "", "树上看到的是："));
    sum.appendChild(document.createTextNode("图标 + 名字"));
    sum.appendChild(el("br"));
    sum.appendChild(el("b", "", "明细说明："));
    sum.appendChild(document.createTextNode(descReqOf(n)));
    host.appendChild(sum);

    // ① 位置 / 阶位 / 图标
    var fs1 = el("fieldset");
    fs1.appendChild(el("legend", "", "这条在树上的样子"));
    var g1 = el("div", "grid");
    g1.appendChild(
      numField("列", n.col, 0, groupCols(S.group).length - 1, function (v) {
        var occ = nodeAt(S.group, v, n.row);
        if (occ && occ.id !== n.id) {
          toast("这格已经有「" + occ.label + "」了。", true);
          renderInspector();
          return;
        }
        n.col = v;
        mark(n.id, "pos");
        render();
        renderInspector();
      }),
    );
    g1.appendChild(
      numField("行", n.row, 0, 999, function (v) {
        var occ = nodeAt(S.group, n.col, v);
        if (occ && occ.id !== n.id) {
          toast("这格已经有「" + occ.label + "」了。", true);
          renderInspector();
          return;
        }
        n.row = v;
        mark(n.id, "pos");
        render();
        renderInspector();
      }),
    );
    var lvLbl = el("label", "fld");
    lvLbl.appendChild(el("span", "", "阶位（决定等级门槛）"));
    var sel1 = el("select");
    for (var t = 1; t <= (S.enums.maxTier || 6); t++) {
      var o = el("option", "", tierLabel(t) + "（需 " + ((S.enums.tierMinLevel || {})[t] || 1) + " 级）");
      o.value = String(t);
      if (n.tier === t) o.selected = true;
      sel1.appendChild(o);
    }
    sel1.addEventListener("change", function () {
      n.tier = Number(sel1.value);
      mark(n.id, "tier");
      render();
      renderInspector();
    });
    lvLbl.appendChild(sel1);
    g1.appendChild(lvLbl);
    g1.appendChild(
      numField("花费点数", n.cost == null ? 1 : n.cost, 0, 99, function (v) {
        n.cost = v;
        mark(n.id, "cost");
      }),
    );
    var poolLbl = el("label", "fld");
    poolLbl.appendChild(el("span", "", "吃哪种点"));
    var sel2 = el("select");
    (S.enums.pools || []).forEach(function (p) {
      var o2 = el("option", "", p.label);
      o2.value = p.key;
      if (n.pool === p.key) o2.selected = true;
      sel2.appendChild(o2);
    });
    sel2.addEventListener("change", function () {
      n.pool = sel2.value;
      mark(n.id, "pool");
    });
    poolLbl.appendChild(sel2);
    g1.appendChild(poolLbl);
    fs1.appendChild(g1);

    // 配方节点的图就是它自己的成品图，没有 43 张 el-* 可选，别给个换不了的下拉。
    if (n.kind === "recipe") {
      var icNote = el("div", "hint");
      icNote.style.marginTop = "8px";
      icNote.textContent = "配方节点的图标用它自己的成品图（/assets/good-" + n.id.slice(2) + ".webp），不在这里换。";
      fs1.appendChild(icNote);
    } else {
      var icLab = el("label", "fld");
      icLab.style.marginTop = "8px";
      icLab.appendChild(el("span", "", "图标（点一张就换）"));
      var icGrid = el("div", "");
      icGrid.id = "iconGrid";
      (S.enums.icons || []).forEach(function (nm) {
        var ii = el("img");
        ii.src = iconUrl(nm);
        ii.title = nm;
        if (n.icon === nm) ii.className = "on";
        ii.addEventListener("click", function () {
          n.icon = nm;
          mark(n.id, "icon");
          render();
          renderInspector();
        });
        icGrid.appendChild(ii);
      });
      icLab.appendChild(icGrid);
      fs1.appendChild(icLab);
    }
    host.appendChild(fs1);

    // ② 前置条件
    var fs2 = el("fieldset");
    fs2.appendChild(el("legend", "", "前置条件（可以同时出现，全都要满足）"));
    if (!n.req) n.req = { prev: 0, prevFrom: [], skills: [], attrs: [], level: 0 };

    // 2a 上一级
    var fromList = Array.isArray(n.req.prevFrom) ? n.req.prevFrom : [];
    n.req.prevFrom = fromList;
    var r1 = ruleBlock(
      "上一级学会",
      "拖一根箭头指定它的上一级：先按「挑上一级」，再点树上的那个格子。上一级可以在左边、右边，也可以在上面几行。",
      fromList.length > 0 || !!n.req.prev,
    );
    // 已经拖出来的箭头来源
    var fromBox = el("div", "picks");
    function redrawFrom() {
      clear(fromBox);
      fromList.forEach(function (srcId, i) {
        var src = S.layout.nodes[srcId];
        var chip = el("span", "pick on", (src ? src.label : srcId) + " ×");
        chip.title = srcId;
        chip.style.cursor = "pointer";
        chip.addEventListener("click", function () {
          fromList.splice(i, 1);
          mark(n.id, "req");
          render();
          renderInspector();
        });
        fromBox.appendChild(chip);
      });
      if (!fromList.length) fromBox.appendChild(el("span", "hint", "（还没指定上一级）"));
    }
    redrawFrom();
    r1.body.appendChild(fromBox);

    var pickBtn = el("button", "mini" + (S.arrowTo === n.id ? " on" : ""), S.arrowTo === n.id ? "点树上的格子…（点这里取消）" : "＋ 挑上一级");
    pickBtn.type = "button";
    pickBtn.style.marginTop = "6px";
    pickBtn.addEventListener("click", function () {
      S.arrowTo = S.arrowTo === n.id ? null : n.id;
      render();
      renderInspector();
    });
    r1.body.appendChild(pickBtn);

    // 老口径（同列上一行 N 格）留着，但默认是 0、不再默认挂
    r1.body.appendChild(
      numField(
        "或者：同列往上数几行（0 = 不用这个）",
        n.req.prev || 0,
        0,
        9,
        function (v) {
          n.req.prev = v;
          mark(n.id, "req");
          render();
          renderInspector();
        },
        "2026-11-20 用户 m04611「上一级学会不要默认」：默认 0，要就用箭头指。",
      ),
    );
    // 2026-11-20 用户 m05300「本系多少点跳过不需要这设置」：
    // 原来这里有个「或者本系点满这么多点可跳过」的输入框，整条豁免删掉了。
    r1.check.addEventListener("change", function () {
      // 勾上但还没指定来源时，先给个 1 行占位；取消勾选就把两种都清掉
      if (this.checked) {
        if (!fromList.length && !n.req.prev) n.req.prev = 1;
      } else {
        n.req.prev = 0;
        fromList.length = 0;
      }
      mark(n.id, "req");
      render();
      renderInspector();
    });
    fs2.appendChild(r1.wrap);

    // 2b 指定技能
    var picked = n.req.skills || [];
    var r2 = ruleBlock(
      "先学会指定的技能",
      "比如「学会火球才能学冰锥」；可以选多个，选的都得学会",
      picked.length > 0 || !!S.ruleOn[n.id + ":skills"],
    );
    var pbox = el("div", "picks");
    var q = el("input");
    q.type = "search";
    q.placeholder = "搜技能名 / id…";
    var listWrap = el("div");
    listWrap.style.maxHeight = "190px";
    listWrap.style.overflowY = "auto";
    listWrap.style.border = "1px dashed var(--line)";
    listWrap.style.borderRadius = "8px";
    listWrap.style.padding = "5px";
    listWrap.style.background = "#fff";

    function redrawPicks() {
      clear(pbox);
      picked.forEach(function (id) {
        var src = S.layout.nodes[id];
        var chip = el("span", "pick on", (src ? src.label : id) + " ×");
        chip.title = id;
        chip.style.cursor = "pointer";
        chip.addEventListener("click", function () {
          picked.splice(picked.indexOf(id), 1);
          n.req.skills = picked;
          mark(n.id, "req");
          render();
          renderInspector();
        });
        pbox.appendChild(chip);
      });
      if (!picked.length) pbox.appendChild(el("span", "hint", "（还没点名任何技能）"));
    }
    function redrawList() {
      clear(listWrap);
      var kw = (q.value || "").trim().toLowerCase();
      Object.keys(S.layout.nodes)
        .map(function (k) {
          return S.layout.nodes[k];
        })
        .filter(function (x) {
          if (x.id === n.id) return false;
          if (!kw) return true;
          return (x.label + " " + x.id).toLowerCase().indexOf(kw) >= 0;
        })
        .sort(function (a, b) {
          return String(a.label).localeCompare(String(b.label), "zh");
        })
        .forEach(function (x) {
          var on = picked.indexOf(x.id) >= 0;
          var chip = el("span", "pick" + (on ? " on" : ""), x.label);
          chip.title = x.id + " · " + groupLabel(x.group) + " · " + tierLabel(x.tier);
          chip.addEventListener("click", function () {
            var i = picked.indexOf(x.id);
            if (i >= 0) picked.splice(i, 1);
            else picked.push(x.id);
            n.req.skills = picked;
            mark(n.id, "req");
            render();
            renderInspector();
          });
          listWrap.appendChild(chip);
        });
      if (!listWrap.firstChild) listWrap.appendChild(el("span", "hint", "没有匹配的技能。"));
    }
    redrawPicks();
    redrawList();
    q.addEventListener("input", redrawList);
    r2.body.appendChild(pbox);
    r2.body.appendChild(q);
    r2.body.appendChild(listWrap);
    r2.check.addEventListener("change", function () {
      // 勾选状态单独记（见 S.ruleOn 的注释）：不然勾上但还没选技能时，重画会打回没勾
      S.ruleOn[n.id + ":skills"] = this.checked;
      if (!this.checked) {
        picked.length = 0;
        n.req.skills = [];
        mark(n.id, "req");
      }
      render();
      renderInspector();
    });
    r2.body.classList.toggle("hide", !r2.check.checked);
    fs2.appendChild(r2.wrap);

    // 2c 属性点数
    var attrs = n.req.attrs || [];
    var r3 = ruleBlock(
      "某一个属性点了多少点",
      "按系（烈焰 / 奥术…）或者按整类（元素 / 战技…）算已投点数",
      attrs.length > 0 || !!S.ruleOn[n.id + ":attrs"],
    );
    var alist = el("div");
    function redrawAttrs() {
      clear(alist);
      attrs.forEach(function (a, idx) {
        var row = el("div", "rowline");
        row.style.marginBottom = "5px";
        var ksel = el("select");
        (S.enums.attrKinds || []).forEach(function (k) {
          var o3 = el("option", "", k.label);
          o3.value = k.key;
          if (a.kind === k.key) o3.selected = true;
          ksel.appendChild(o3);
        });
        var nsel = el("select");
        var names =
          a.kind === "group"
            ? (S.enums.groups || []).map(function (g) {
                return g.key;
              })
            : S.seriesByGroup[n.group] || groupCols(n.group);
        if (a.kind === "group") {
          (S.enums.groups || []).forEach(function (g) {
            var o4 = el("option", "", g.label);
            o4.value = g.key;
            if (a.name === g.key) o4.selected = true;
            nsel.appendChild(o4);
          });
        } else {
          names.forEach(function (nm2) {
            var o5 = el("option", "", nm2);
            o5.value = nm2;
            if (a.name === nm2) o5.selected = true;
            nsel.appendChild(o5);
          });
        }
        var nIn = el("input");
        nIn.type = "number";
        nIn.min = "1";
        nIn.value = String(a.n || 1);
        nIn.style.width = "70px";
        nIn.style.flex = "0 0 70px";
        var rm = el("button", "mini bad", "×");
        rm.type = "button";
        ksel.addEventListener("change", function () {
          a.kind = ksel.value;
          a.name = a.kind === "group" ? (S.enums.groups[0] || {}).key : (S.seriesByGroup[n.group] || [""])[0];
          mark(n.id, "req");
          redrawAttrs();
          renderInspector();
        });
        nsel.addEventListener("change", function () {
          a.name = nsel.value;
          mark(n.id, "req");
          renderInspector();
        });
        nIn.addEventListener("change", function () {
          a.n = Number(nIn.value) || 1;
          mark(n.id, "req");
          renderInspector();
        });
        rm.addEventListener("click", function () {
          attrs.splice(idx, 1);
          n.req.attrs = attrs;
          mark(n.id, "req");
          renderInspector();
        });
        row.appendChild(ksel);
        row.appendChild(nsel);
        row.appendChild(nIn);
        row.appendChild(rm);
        alist.appendChild(row);
      });
      if (!attrs.length) alist.appendChild(el("span", "hint", "（没有属性门槛）"));
    }
    redrawAttrs();
    var addAttr = el("button", "mini", "＋ 加一条属性门槛");
    addAttr.type = "button";
    addAttr.addEventListener("click", function () {
      attrs.push({ kind: "series", name: (S.seriesByGroup[n.group] || ["战技"])[0], n: 5 });
      n.req.attrs = attrs;
      mark(n.id, "req");
      redrawAttrs();
      renderInspector();
    });
    r3.body.appendChild(alist);
    r3.body.appendChild(addAttr);
    r3.check.addEventListener("change", function () {
      S.ruleOn[n.id + ":attrs"] = this.checked;
      if (!this.checked) {
        attrs.length = 0;
        n.req.attrs = [];
        mark(n.id, "req");
      }
      renderInspector();
    });
    r3.body.classList.toggle("hide", !r3.check.checked);
    fs2.appendChild(r3.wrap);

    // 2d 等级
    var fs3 = el("fieldset");
    fs3.appendChild(el("legend", "", "其它"));
    var g3 = el("div", "grid");
    g3.appendChild(
      numField("最低等级（0 = 跟着阶位走）", n.req.level || 0, 0, 999, function (v) {
        n.req.level = v;
        mark(n.id, "req");
        render();
        renderInspector();
      }),
    );
    fs3.appendChild(g3);
    var noteLbl = el("label", "fld");
    noteLbl.style.marginTop = "8px";
    noteLbl.appendChild(el("span", "", "补充说明（会接在明细后面）"));
    var ta = el("textarea");
    ta.value = n.note || "";
    ta.placeholder = "比如「要先把炼金练到三阶」这种一句话";
    ta.addEventListener("change", function () {
      n.note = ta.value;
      mark(n.id, "note");
      renderInspector();
    });
    noteLbl.appendChild(ta);
    fs3.appendChild(noteLbl);
    host.appendChild(fs2);
    host.appendChild(fs3);
  }

  function numField(labelText, value, min, max, onChange, hint) {
    var l = el("label", "fld");
    l.appendChild(el("span", "", labelText));
    var i = el("input");
    i.type = "number";
    i.min = String(min);
    i.max = String(max);
    i.value = String(value);
    i.addEventListener("change", function () {
      var v = Number(i.value);
      if (!isFinite(v)) v = min;
      onChange(Math.max(min, Math.min(max, Math.round(v))));
    });
    l.appendChild(i);
    if (hint) l.appendChild(el("span", "hint", hint));
    return l;
  }

  function ruleBlock(title, sub, on) {
    var wrap = el("div", "rule" + (on ? " on" : ""));
    // 整行是 <label>：点标题、点空白都能勾上。
    // 原来是个 <div>，只有那 13px 的小方块能点，实测「点了没反应」
    // （用户 m04611「这2个选项不能编辑」就是这么来的）。
    var rh = el("label", "rh");
    var cb = el("input");
    cb.type = "checkbox";
    cb.checked = !!on;
    rh.appendChild(cb);
    rh.appendChild(el("b", "", title));
    wrap.appendChild(rh);
    wrap.appendChild(el("div", "hint", sub));
    var body = el("div", "rb");
    wrap.appendChild(body);
    return { wrap: wrap, check: cb, body: body };
  }

  // ── 保存 / 校验 / 导出 ──
  function payload() {
    return { layout: S.layout, touched: S.touched };
  }

  function check() {
    if (S.busy) return;
    S.busy = true;
    fetch("/api/skilltree-validate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload()),
    })
      .then(function (r) {
        return r.json();
      })
      .then(function (res) {
        var c = (res && res.check) || { ok: false, errors: ["没拿到校验结果"], warnings: [] };
        if (c.ok && !c.warnings.length) setStatus("校验通过：0 错误 0 警告", null);
        else if (c.ok) setStatus("校验通过：" + c.warnings.length + " 条警告", c.warnings[0]);
        else setStatus("校验没过：" + c.errors.length + " 条错误", c.errors[0], true);
        if (!c.ok) toast(c.errors.slice(0, 3).join(" / "), true);
        else if (c.warnings.length) toast("警告：" + c.warnings.slice(0, 2).join(" / "));
        else toast("校验通过");
      })
      .catch(function (e) {
        setStatus("校验失败：" + e.message, null, true);
      })
      .finally(function () {
        S.busy = false;
      });
  }

  function save() {
    if (S.busy) return;
    S.busy = true;
    fetch("/api/skilltree-save", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload()),
    })
      .then(function (r) {
        return r.json().then(function (j) {
          return { status: r.status, j: j };
        });
      })
      .then(function (o) {
        var j = o.j || {};
        if (o.status === 200 && j.ok) {
          S.base = JSON.parse(JSON.stringify(S.layout));
          S.touched = {};
          render();
          renderInspector();
          setStatus("草稿已保存到 " + j.file, j.saved.nodes + " 条节点 · " + j.saved.edges + " 条箭头");
          toast("草稿已保存。要真生效还得跑 apply-skilltree.mjs。");
        } else {
          var c = j.check || {};
          var msg = (c.errors && c.errors.length ? c.errors.slice(0, 3).join(" / ") : j.error) || "保存失败";
          setStatus("保存被挡下：" + msg, null, true);
          toast(msg, true);
        }
      })
      .catch(function (e) {
        setStatus("保存失败：" + e.message, null, true);
      })
      .finally(function () {
        S.busy = false;
      });
  }

  function exportJson() {
    var blob = new Blob([JSON.stringify(payload(), null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "skilltree-drafts.json";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1000);
  }

  // ── 仓库区（2026-11-20 用户 m04955）──
  // 用户原话：「这边加个仓库区，移出树的技能放这边，切换树类型后，又可以拖出来，
  //           这样就完成了换树的功能」
  // ⇒ hidden 的节点不再只是"透明摆着"，而是真的挪进右栏仓库；换一个分类页后，
  //    从仓库里把它拖到画布上，就等于把它装进那棵树（group 也跟着换）。
  function warehouseList() {
    return Object.keys(S.layout.nodes)
      .map(function (k) {
        return S.layout.nodes[k];
      })
      .filter(function (n) {
        return n.hidden;
      });
  }

  function renderWarehouse() {
    var host = $("whList");
    if (!host) return;
    clear(host);
    var list = warehouseList();
    var cnt = $("whCount");
    if (cnt) cnt.textContent = list.length ? list.length + "" : "空";
    if (!list.length) {
      host.appendChild(el("p", "wh-empty", "还没有移出树的技能。"));
      return;
    }
    list
      .slice()
      .sort(function (a, b) {
        return String(a.label).localeCompare(String(b.label), "zh");
      })
      .forEach(function (n) {
        // 用户 m05209：只用图标，名字/分类/阶位都放悬停提示，省位置。
        var card = el("div", "wh-item");
        card.dataset.id = n.id;
        card.title = (n.label || n.id) + "\n" + groupLabel(n.group) + " · " + tierLabel(n.tier) + "\n拖到画布上装回去，双击直接放回原分类。";
        var img = el("img");
        img.src = nodeIcon(n);
        img.alt = n.label || n.id;
        img.draggable = false;
        card.appendChild(img);
        card.addEventListener("pointerdown", function (ev) {
          warehouseDrag(ev, n, card);
        });
        card.addEventListener("dblclick", function () {
          // 双击直接放回它原来的分类（顺手放到第一个空位）
          restoreToTree(n);
        });
        host.appendChild(card);
      });
  }

  /** 找一个空格子（同 group 内） */
  function freeSpot(group) {
    var cols = groupCols(group).length || 1;
    for (var r = 0; r < 400; r++) {
      for (var c = 0; c < cols; c++) {
        if (!nodeAt(group, c, r)) return { col: c, row: r };
      }
    }
    return { col: 0, row: 400 };
  }

  /** 把仓库里的节点放回某棵树（默认它原来的 group） */
  function restoreToTree(n, group) {
    var g = group || n.group || S.group;
    if (!S.layout.groups[g]) {
      toast("没有「" + g + "」这个分类。", true);
      return;
    }
    var spot = freeSpot(g);
    n.group = g;
    n.col = spot.col;
    n.row = spot.row;
    n.hidden = false;
    n.series = groupCols(g)[spot.col] || n.series;
    mark(n.id, "pos");
    mark(n.id, "hidden");
    markGroupCols(g);
    S.group = g;
    S.sel = n.id;
    renderTabs();
    render();
    renderInspector();
    renderWarehouse();
    toast("「" + n.label + "」放回「" + groupLabel(g) + "」了（第 " + (spot.col + 1) + " 列第 " + spot.row + " 行）。");
  }

  /** 仓库卡片往外拖：松手落在画布上就装进当前页 */
  function warehouseDrag(ev, n, card) {
    if (ev.button !== 0) return;
    ev.preventDefault();
    var startX = ev.clientX;
    var startY = ev.clientY;
    var moved = false;
    var ghost = null;
    var board = $("board");
    var inner = $("boardInner");

    function onMove(e) {
      if (!moved && Math.abs(e.clientX - startX) + Math.abs(e.clientY - startY) < 5) return;
      moved = true;
      if (!ghost) {
        ghost = el("div", "dropmark ghost");
        ghost.style.width = CELL + "px";
        ghost.style.height = "66px";
        ghost.style.position = "absolute";
        board.appendChild(ghost);
      }
      var ir = inner.getBoundingClientRect();
      var br = board.getBoundingClientRect();
      var rx = e.clientX - ir.left - (GAPX - CELL) / 2;
      var ry = e.clientY - ir.top;
      var col = clamp(snapCol(rx / GAPX), 0, Math.max(0, groupCols(S.group).length - 1));
      var row = clamp(Math.round(ry / GAPY), 0, 999);
      ghost.style.left = ir.left - br.left + board.scrollLeft + LEFT + col * GAPX + (GAPX - CELL) / 2 + "px";
      ghost.style.top = ir.top - br.top + board.scrollTop + TOP + row * GAPY + "px";
      ghost.dataset.col = String(col);
      ghost.dataset.row = String(row);
    }

    function onUp(e) {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      var col = ghost ? Number(ghost.dataset.col) : 0;
      var row = ghost ? Number(ghost.dataset.row) : 0;
      if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
      if (!moved) return;
      var ir = inner.getBoundingClientRect();
      var inside =
        e.clientX >= ir.left && e.clientX <= ir.right && e.clientY >= ir.top && e.clientY <= ir.bottom;
      if (!inside) {
        toast("拖到左边画布上才装得进去。", true);
        return;
      }
      var occ = nodeAt(S.group, col, row);
      if (occ) {
        toast("这格已经有「" + occ.label + "」了。", true);
        return;
      }
      n.group = S.group;
      n.col = col;
      n.row = row;
      n.hidden = false;
      n.series = groupCols(S.group)[col] || n.series;
      mark(n.id, "pos");
      mark(n.id, "hidden");
      markGroupCols(S.group);
      S.sel = n.id;
      renderTabs();
      render();
      renderInspector();
      renderWarehouse();
      toast("「" + n.label + "」装进「" + groupLabel(S.group) + "」了。");
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  // ── 新增技能 / 新增分类 / 删除分类（2026-11-20 用户 m04908）──
  function addSkill() {
    var label = prompt("新技能叫什么名字？", "");
    if (label == null) return;
    label = String(label).trim();
    if (!label) {
      toast("名字不能空着。", true);
      return;
    }
    var cols = groupCols(S.group);
    var spot = freeSpot(S.group);
    var id = "new_" + Date.now().toString(36);
    S.layout.nodes[id] = {
      id: id,
      label: label,
      kind: "skill",
      // custom：源码里没有这个技能，写回时只落在布局文件里 ——
      // 编辑器先把它摆好，真接效果要有对应的服务端技能定义（这个标记留给写回脚本甄别）。
      custom: true,
      group: S.group,
      series: cols[spot.col] || cols[0] || "新列",
      tier: 1,
      col: spot.col,
      row: spot.row,
      icon: "physical",
      iconImg: "",
      cost: 1,
      pool: S.group === "alchemy" ? "alchemy" : "battle",
      req: { prev: 0, prevFrom: [], skills: [], attrs: [], level: 0 },
      note: "",
      hidden: false,
    };
    mark(id, "pos");
    S.sel = id;
    renderTabs();
    render();
    renderInspector();
    toast("加了「" + label + "」，在右栏改它的说明和前置。");
  }

  function addGroup() {
    var label = prompt("新分类叫什么？（比如「火焰」「炼金·配方」）", "");
    if (label == null) return;
    label = String(label).trim();
    if (!label) {
      toast("名字不能空着。", true);
      return;
    }
    var key = "g_" + Date.now().toString(36);
    S.layout.groups[key] = { label: label, cols: ["新列 1"] };
    S.touched["group:" + key] = ["cols"];
    S.touched["groups+"] = S.touched["groups+"] || [];
    if (S.touched["groups+"].indexOf(key) < 0) S.touched["groups+"].push(key);
    S.group = key;
    S.sel = null;
    renderTabs();
    render();
    renderWarehouse();
    toast("加了分类「" + label + "」。往里面拖技能，或者点「＋ 新增技能」。");
  }

  function delGroup() {
    var g = S.group;
    var gd = S.layout.groups[g];
    if (!gd) return;
    if (Object.keys(S.layout.groups).length <= 1) {
      toast("至少得留一个分类。", true);
      return;
    }
    var inside = Object.keys(S.layout.nodes).filter(function (k) {
      var n = S.layout.nodes[k];
      return n.group === g && !n.hidden;
    });
    if (inside.length) {
      toast("「" + gd.label + "」里还有 " + inside.length + " 个技能，先全部移出树才能删这个分类。", true);
      return;
    }
    if (!confirm("删掉分类「" + gd.label + "」？\n（里面已经空了，删了不影响任何技能。）")) return;
    delete S.layout.groups[g];
    // 已经被 hidden 关在这个分类里的节点，group 得改到别的页，否则它们没归属
    var other = Object.keys(S.layout.groups)[0];
    Object.keys(S.layout.nodes).forEach(function (k) {
      var n = S.layout.nodes[k];
      if (n.group !== g) return;
      n.group = other;
      n.hidden = true;
      mark(n.id, "hidden");
    });
    S.touched["groups-"] = S.touched["groups-"] || [];
    if (S.touched["groups-"].indexOf(g) < 0) S.touched["groups-"].push(g);
    // 删掉的分类记进 layout.groupsOff（写回脚本会落到文件里，layoutOf() 照着摘）：
    // 不能只从 S.layout.groups 里 delete —— 加载时 layoutOf() 会用 base.groups 补回来。
    S.layout.groupsOff = (S.layout.groupsOff || []).filter(function (k) {
      return k !== g;
    });
    S.layout.groupsOff.push(g);
    S.group = other;
    S.sel = null;
    renderTabs();
    render();
    renderInspector();
    renderWarehouse();
    toast("删掉分类「" + gd.label + "」了。");
  }

  /** 把选中的（多选优先，否则当前那一个）搬到另一个分类树 */
  function moveSelectedToGroup(g) {
    var ids = Object.keys(S.multi).filter(function (k) {
      return S.multi[k] && S.layout.nodes[k];
    });
    if (!ids.length && S.sel) ids = [S.sel];
    if (!ids.length) {
      toast("先点一个技能格子（Shift 点多选），再选要移到哪。", true);
      return;
    }
    if (!S.layout.groups[g]) {
      toast("没有这个分类。", true);
      return;
    }
    var moved = 0;
    ids.forEach(function (id) {
      var n = S.layout.nodes[id];
      if (!n || n.group === g) return;
      var spot = freeSpot(g);
      n.group = g;
      n.col = spot.col;
      n.row = spot.row;
      n.series = groupCols(g)[spot.col] || n.series;
      mark(id, "pos");
      mark(id, "hidden");
      moved++;
    });
    markGroupCols(g);
    S.multi = {};
    S.group = g;
    renderTabs();
    render();
    renderInspector();
    renderWarehouse();
    toast(moved ? "搬了 " + moved + " 个到「" + groupLabel(g) + "」。" : "这些本来就在「" + groupLabel(g) + "」里。");
  }

  function renderSelBar() {
    var bar = $("selBar");
    if (!bar) return;
    var ids = Object.keys(S.multi).filter(function (k) {
      return S.multi[k] && S.layout.nodes[k];
    });
    if (!ids.length && S.sel && S.layout.nodes[S.sel]) ids = [S.sel];
    if (!ids.length) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    $("selCount").textContent = String(ids.length);
    var sel = $("selGroup");
    var cur = sel.value;
    clear(sel);
    Object.keys(S.layout.groups).forEach(function (k) {
      var o = el("option", "", S.layout.groups[k].label || k);
      o.value = k;
      if (k === (cur || S.group)) o.selected = true;
      sel.appendChild(o);
    });
  }

  // ── 启动 ──
  // 脚本挂在 <head> 里（跟其他编辑器一致），所以 DOM 还没建好，必须等它。
  function boot() {
    $("btnReload").addEventListener("click", load);
    $("btnCheck").addEventListener("click", check);
    $("btnSave").addEventListener("click", save);
    $("btnExport").addEventListener("click", exportJson);
    $("btnAddSkill").addEventListener("click", addSkill);
    $("btnAddGroup").addEventListener("click", addGroup);
    $("btnDelGroup").addEventListener("click", delGroup);
    $("btnMoveGroup").addEventListener("click", function () {
      moveSelectedToGroup($("selGroup").value);
    });
    $("btnSelClear").addEventListener("click", function () {
      S.multi = {};
      S.sel = null;
      render();
      renderInspector();
    });
    load();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
