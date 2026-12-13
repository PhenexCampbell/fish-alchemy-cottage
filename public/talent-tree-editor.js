// ── 天赋树编辑器（2026-11-20 用户 m03848）──────────────────────────
//
// 用户原话：「你加一个天赋树编辑器，我会写说明和改名字，你确定测试好后再补一个新图标」
// ⇒ 编辑器负责 **名字 / 说明 / 图标 / 行号 / 备注**；
//   效果数值还在 src/core/talents.mjs 里，改代码才生效（编辑器不碰数值）。
//
// 铁律（跟 content-editor / map-editor / skilltree-editor 一样）：
//   ① 数据现读现算（/api/talent-tree-defaults），编辑器不自带抄本；
//   ② 只存草稿（state/talents-drafts.json），真写回走
//      node scripts/apply-talents.mjs --write，要本人点头（用户 m00305）；
//   ③ 逐字段记 touched，写回时只碰改过的字段（用户 m00340）。
(function () {
  "use strict";

  var S = {
    defaults: null,
    layout: null, // 正在改的那份（深拷贝！）
    base: null, // 载入时的基准（用来算 touched）
    enums: null,
    sel: null, // 当前选中的 row id
    touched: {},
    busy: false,
  };

  function $(id) {
    return document.getElementById(id);
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  var toastTimer = 0;
  function toast(msg) {
    var t = $("toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      t.hidden = true;
    }, 2600);
  }

  function status(text, extra) {
    $("statusText").textContent = text;
    if (extra !== undefined) $("statusExtra").textContent = extra;
  }

  // ── 数据 ─────────────────────────────────────────────────────
  function allRows() {
    var out = [];
    (S.layout.branches || []).forEach(function (b) {
      (b.rows || []).forEach(function (r) {
        out.push(r);
      });
    });
    return out;
  }

  function findRow(id) {
    var hit = null;
    (S.layout.branches || []).forEach(function (b) {
      (b.rows || []).forEach(function (r) {
        if (r.id === id) hit = r;
      });
    });
    return hit;
  }

  function baseRow(id) {
    var hit = null;
    (S.base.branches || []).forEach(function (b) {
      (b.rows || []).forEach(function (r) {
        if (r.id === id) hit = r;
      });
    });
    return hit;
  }

  function mark(id, field) {
    var cur = S.touched[id] || [];
    if (cur.indexOf(field) < 0) cur.push(field);
    S.touched[id] = cur;
  }

  /** 逐字段和载入时的基准比，只有真变了才记 —— 这样「保存草稿」不会整份覆盖。 */
  function resetTouchedByCompare() {
    var out = {};
    allRows().forEach(function (r) {
      var b = baseRow(r.id);
      if (!b) return;
      var fields = [];
      ["label", "desc", "note", "icon", "row"].forEach(function (k) {
        if (String(r[k] === undefined ? "" : r[k]) !== String(b[k] === undefined ? "" : b[k])) {
          fields.push(k);
        }
      });
      if (fields.length) out[r.id] = fields;
    });
    S.touched = out;
  }

  function iconUrl(name) {
    var n = name || (S.enums && S.enums.placeholder) || "talent-placeholder";
    return "/assets/" + n + ".webp";
  }

  // ── 渲染：左栏四列 ───────────────────────────────────────────
  function renderBoard() {
    var host = $("boardInner");
    host.replaceChildren();
    (S.layout.branches || []).forEach(function (b) {
      var col = el("div", "branch");

      var head = el("div", "branch-head");
      head.appendChild(el("span", "branch-name", b.label));
      head.appendChild(el("span", "branch-count", (b.rows || []).length + " 格"));
      col.appendChild(head);

      if (b.desc) col.appendChild(el("p", "branch-desc", b.desc));

      var list = el("div", "row-list");
      var rows = (b.rows || []).slice().sort(function (x, y) {
        return (Number(x.row) || 0) - (Number(y.row) || 0);
      });
      rows.forEach(function (r) {
        var cell = el("button", "cell" + (r.placeholder ? " placeholder" : ""));
        cell.type = "button";
        if (S.sel === r.id) cell.classList.add("sel");
        cell.dataset.id = r.id;

        var img = el("img", "thumb");
        img.src = iconUrl(r.icon);
        img.alt = "";
        cell.appendChild(img);

        var info = el("div", "info");
        var nm = el("span", "nm" + (r.label ? "" : " missing"), r.label || "（还没写名字）");
        info.appendChild(nm);
        if (r.desc) info.appendChild(el("span", "ds", r.desc));
        cell.appendChild(info);

        cell.appendChild(el("i", "wired"));
        cell.appendChild(el("span", "idx", String((Number(r.row) || 0) + 1)));

        cell.onclick = function () {
          S.sel = r.id;
          renderBoard();
          renderInspector();
        };
        list.appendChild(cell);
      });
      col.appendChild(list);
      host.appendChild(col);
    });
  }

  // ── 渲染：右栏检查器 ─────────────────────────────────────────
  function renderInspector() {
    var host = $("inspector");
    host.replaceChildren();
    var r = S.sel ? findRow(S.sel) : null;
    if (!r) {
      host.appendChild(
        el("p", "empty", "点左边任意一格，这里改名字、写说明、换图标。"),
      );
      return;
    }
    var branch = (S.layout.branches || []).filter(function (b) {
      return (b.rows || []).some(function (x) {
        return x.id === r.id;
      });
    })[0];

    // 头：图标 + 名字 + id
    var head = el("div", "insp-head");
    var thumb = el("img");
    thumb.src = iconUrl(r.icon);
    thumb.alt = "";
    head.appendChild(thumb);
    var t = el("div", "t");
    t.appendChild(el("strong", "", r.label || "（还没写名字）"));
    t.appendChild(el("code", "", r.id + (r.placeholder ? " · 占位槽（还没接效果）" : " · 已接效果")));
    head.appendChild(t);
    host.appendChild(head);

    host.appendChild(
      el(
        "p",
        "tip",
        r.placeholder
          ? "这一格现在还空着 —— 代码里没有对应的效果。你可以在编辑器里先写好名字和说明，效果我后面补。"
          : "这条已经在 talents.mjs 里接了效果；改名字/说明/图标会立刻影响游戏里显示，改数值要动代码。",
      ),
    );

    // ① 名字 / 说明 / 备注
    var basic = el("fieldset");
    basic.appendChild(el("legend", "", "① 名字与说明"));

    basic.appendChild(
      field("名字", function (input) {
        input.type = "text";
        input.value = r.label || "";
        input.placeholder = "比如：连击";
        input.oninput = function () {
          r.label = input.value;
          mark(r.id, "label");
          renderBoard();
          head.firstChild.nextSibling.querySelector("strong").textContent =
            r.label || "（还没写名字）";
        };
      }),
    );

    basic.appendChild(
      field("说明（右边详情里显示的那段）", function (input) {
        input.value = r.desc || "";
        input.placeholder = "一句话讲清它干什么，比如：同一场里越打越顺，每连续命中一次 +6% 伤害，最多叠 3 层。";
        input.oninput = function () {
          r.desc = input.value;
          mark(r.id, "desc");
          renderBoard();
        };
      }, "textarea"),
    );

    basic.appendChild(
      field("备注（只给编辑器看，不进游戏）", function (input) {
        input.type = "text";
        input.value = r.note || "";
        input.oninput = function () {
          r.note = input.value;
          mark(r.id, "note");
        };
      }),
    );
    host.appendChild(basic);

    // ② 位置
    var pos = el("fieldset");
    pos.appendChild(el("legend", "", "② 在第几行"));
    var inline = el("div", "inline");
    var num = el("input");
    num.type = "number";
    num.min = "1";
    num.max = String((branch && branch.rows ? branch.rows.length : 8));
    num.value = String((Number(r.row) || 0) + 1);
    num.onchange = function () {
      var v = Math.max(1, Math.min((branch.rows || []).length, Number(num.value) || 1)) - 1;
      var clash = (branch.rows || []).filter(function (x) {
        return x.id !== r.id && Number(x.row) === v;
      });
      if (clash.length) {
        toast("第 " + (v + 1) + " 行已经有「" + (clash[0].label || "空槽位") + "」了，先换一行。");
        num.value = String((Number(r.row) || 0) + 1);
        return;
      }
      r.row = v;
      mark(r.id, "row");
      renderBoard();
    };
    inline.appendChild(num);
    var up = el("button", "", "↑ 上移");
    up.type = "button";
    up.onclick = function () {
      swapRow(branch, r, -1);
    };
    var down = el("button", "", "↓ 下移");
    down.type = "button";
    down.onclick = function () {
      swapRow(branch, r, 1);
    };
    inline.appendChild(up);
    inline.appendChild(down);
    pos.appendChild(inline);
    pos.appendChild(el("p", "tip", "同一列里 8 格，行号越小越靠上。上下移会跟邻居换位。"));
    host.appendChild(pos);

    // ③ 图标
    var icons = el("fieldset");
    icons.appendChild(el("legend", "", "③ 图标"));
    var grid = el("div", "");
    grid.id = "iconGrid";
    var names = (S.enums && S.enums.icons) || [];
    names.forEach(function (name) {
      var btn = el("button", r.icon === name ? "on" : "");
      btn.type = "button";
      btn.title = name;
      var im = el("img");
      im.src = "/assets/" + name + ".webp";
      im.alt = name;
      btn.appendChild(im);
      btn.onclick = function () {
        r.icon = name;
        mark(r.id, "icon");
        renderBoard();
        renderInspector();
      };
      grid.appendChild(btn);
    });
    icons.appendChild(grid);
    if (!names.length) {
      icons.appendChild(
        el("p", "tip warn", "public/assets 下还没有 talent-*.webp，先都用占位图。"),
      );
    }
    host.appendChild(icons);
  }

  function field(labelText, build, tag) {
    var wrap = el("div", "field");
    wrap.appendChild(el("label", "", labelText));
    var input = document.createElement(tag || "input");
    build(input);
    wrap.appendChild(input);
    return wrap;
  }

  function swapRow(branch, r, delta) {
    var rows = (branch.rows || []).slice().sort(function (x, y) {
      return (Number(x.row) || 0) - (Number(y.row) || 0);
    });
    var i = rows.indexOf(r);
    var j = i + delta;
    if (i < 0 || j < 0 || j >= rows.length) return;
    var other = rows[j];
    var a = Number(r.row) || 0;
    var b = Number(other.row) || 0;
    r.row = b;
    other.row = a;
    mark(r.id, "row");
    mark(other.id, "row");
    renderBoard();
    renderInspector();
  }

  // ── 载入 ─────────────────────────────────────────────────────
  function load() {
    status("正在载入…", "");
    return Promise.all([
      fetch("/api/talent-tree-defaults").then(function (x) {
        return x.json();
      }),
      fetch("/api/talent-tree-load").then(function (x) {
        return x.json();
      }),
    ])
      .then(function (res) {
        var d = res[0];
        var dft = res[1];
        if (!d || !d.ok) throw new Error((d && d.error) || "默认值没拿到");
        S.defaults = d.defaults;
        S.enums = d.defaults.enums || {};
        S.base = d.layout || d.defaults;
        // 必须深拷贝：直接引用会让「改」和「基准」是同一个对象，touched 永远算不出来
        var draft = dft && dft.ok ? dft.drafts : null;
        S.layout = JSON.parse(JSON.stringify(draft && draft.layout ? draft.layout : S.base));
        S.sel = null;
        resetTouchedByCompare();
        renderBoard();
        renderInspector();
        var total = allRows().length;
        var wired = allRows().filter(function (x) {
          return !x.placeholder;
        }).length;
        status(
          (draft && draft.layout ? "载入了草稿" : "载入了生效布局") +
            " · " + total + " 格（已接效果 " + wired + "）",
          draft && draft.updatedAt ? "草稿时间 " + new Date(draft.updatedAt).toLocaleString() : "",
        );
      })
      .catch(function (e) {
        status("载入失败：" + e.message, "");
        toast("载入失败：" + e.message);
      });
  }

  // ── 校验 / 保存 / 导出 ───────────────────────────────────────
  function payload() {
    return { version: 1, layout: S.layout, touched: S.touched };
  }

  function check() {
    if (S.busy) return;
    S.busy = true;
    status("校验中…", "");
    fetch("/api/talent-tree-validate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload()),
    })
      .then(function (x) {
        return x.json();
      })
      .then(function (j) {
        var c = (j && j.check) || { errors: [], warnings: [] };
        if (c.errors && c.errors.length) {
          status("校验没过：" + c.errors.length + " 条错误", "");
          toast(c.errors.slice(0, 3).join(" / "));
        } else if (c.warnings && c.warnings.length) {
          status("校验通过，" + c.warnings.length + " 条提醒", "");
          toast(c.warnings.slice(0, 3).join(" / "));
        } else {
          status("校验通过：0 错误 0 提醒", "");
          toast("校验通过。");
        }
      })
      .catch(function (e) {
        status("校验请求失败：" + e.message, "");
      })
      .then(function () {
        S.busy = false;
      });
  }

  function save() {
    if (S.busy) return;
    S.busy = true;
    resetTouchedByCompare();
    status("保存中…", "");
    fetch("/api/talent-tree-save", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload()),
    })
      .then(function (x) {
        return x.json();
      })
      .then(function (j) {
        if (!j || !j.ok) {
          var msg = (j && j.error) || "保存失败";
          var errs = j && j.check && j.check.errors;
          status(msg, "");
          toast(errs && errs.length ? msg + "：" + errs[0] : msg);
          return;
        }
        S.base = JSON.parse(JSON.stringify(S.layout));
        resetTouchedByCompare();
        renderBoard();
        status(
          "草稿已保存 · " + j.saved.rows + " 格",
          "state/talents-drafts.json",
        );
        toast("草稿已保存。真写回要跑 apply-talents.mjs --write");
      })
      .catch(function (e) {
        status("保存请求失败：" + e.message, "");
      })
      .then(function () {
        S.busy = false;
      });
  }

  function exportJson() {
    var blob = new Blob([JSON.stringify(payload(), null, 1)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "talents-drafts.json";
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
    }, 4000);
  }

  // ── 启动 ─────────────────────────────────────────────────────
  function boot() {
    $("btnReload").onclick = function () {
      load();
    };
    $("btnCheck").onclick = check;
    $("btnSave").onclick = save;
    $("btnExport").onclick = exportJson;
    load();
  }

  // 脚本放在 <head> 里，DOM 还没解析完 —— 直接绑事件会拿到 null（踩过）。
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
