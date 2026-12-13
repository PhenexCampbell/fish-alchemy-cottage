/* 内容编辑器（素材 / 配方 / 装备 / 技能树）
 *
 * 三条铁律（都是这个项目里踩出来的）：
 *  1. 数据现读现算：/api/content-defaults，编辑器不自带副本（rect-editor 手抄副本那次
 *     公告板没跟上，用户 m06030）。
 *  2. 只存草稿：保存到 /api/content-save，一行源码都不碰。真写回是
 *     scripts/apply-content.mjs，要过校验 + 人工点头（用户 m00305）。
 *  3. 逐字段记录改动（PATCH + touched）：不这么记，"保存时顺手带出去的快照字段"会把
 *     源码后来的改动盖回去 —— 地图编辑器上实测误伤 20 多处（用户 m00340）。
 *
 * 所以这个文件里所有改值的地方都必须走 set()，它负责把「和源码一样」的值从 PATCH 里抹掉。
 */
"use strict";

var DEFAULTS = null; // /api/content-defaults 的原样
var DRAFT = null; // { touched, rows, ... }
var PATCH = Object.create(null); // "material:wood1" -> { id, kind, patch:{...} }
var TAB = "material";
var SEL = null; // 当前选中 id
var Q = "";
var TIER_FILTER = "0";
var GROUP_FILTER = "";

/* ---------- 小工具 ---------- */
function $(id) {
  return document.getElementById(id);
}
function el(tag, attrs, kids) {
  var n = document.createElement(tag);
  if (attrs)
    for (var k in attrs) {
      if (k === "class") n.className = attrs[k];
      else if (k === "text") n.textContent = attrs[k];
      else if (k === "html") n.innerHTML = attrs[k];
      else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined) n.setAttribute(k, attrs[k]);
    }
  if (kids)
    (Array.isArray(kids) ? kids : [kids]).forEach(function (c) {
      if (c === null || c === undefined) return;
      n.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
  return n;
}
function esc(s) {
  return String(s === null || s === undefined ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
function clone(o) {
  return JSON.parse(JSON.stringify(o));
}
function same(a, b) {
  return JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
}
function keyOf(kind, id) {
  return kind + ":" + id;
}
function status(msg, extra) {
  $("statusText").textContent = msg;
  $("statusExtra").textContent = extra || "";
}

/* ---------- 取数 ---------- */
function baseRow(kind, id) {
  var list = kind === "material" ? DEFAULTS.materials : kind === "recipe" ? DEFAULTS.recipes : kind === "skill" ? DEFAULTS.skills : DEFAULTS.recipes;
  for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
  return null;
}
/** 应用 PATCH 之后的行（显示用）。 */
function rowOf(kind, id) {
  var base = baseRow(kind, id);
  if (!base) return null;
  var p = PATCH[keyOf(kind, id)];
  if (!p) return base;
  var out = clone(base);
  for (var k in p.patch) out[k] = clone(p.patch[k]);
  return out;
}
/** 这个字段当前有没有被改过。 */
function isChg(kind, id, field) {
  var p = PATCH[keyOf(kind, id)];
  return !!(p && Object.prototype.hasOwnProperty.call(p.patch, field));
}
function touchedCount() {
  var n = 0;
  for (var k in PATCH) n += Object.keys(PATCH[k].patch).length;
  return n;
}
function changedKeys() {
  var s = Object.create(null);
  for (var k in PATCH) s[k] = true;
  return s;
}

/* ---------- 改值（唯一入口） ---------- */
function set(kind, id, field, value) {
  var base = baseRow(kind, id);
  if (!base) return;
  var k = keyOf(kind, id);
  var p = PATCH[k];
  if (!p) {
    p = PATCH[k] = { id: id, kind: kind, patch: Object.create(null) };
  }
  if (same(value, base[field])) {
    delete p.patch[field];
  } else {
    p.patch[field] = clone(value);
  }
  if (!Object.keys(p.patch).length) delete PATCH[k];
}

/* ---------- 渲染：外壳 ---------- */
function renderTabs() {
  var counts = {
    material: DEFAULTS.materials.length,
    recipe: DEFAULTS.recipes.filter(function (r) {
      return r.cat !== "gear";
    }).length,
    gear: DEFAULTS.recipes.filter(function (r) {
      return r.cat === "gear";
    }).length,
    skill: DEFAULTS.skills.length,
  };
  Array.prototype.forEach.call($("tabs").children, function (b) {
    var t = b.getAttribute("data-tab");
    b.className = t === TAB ? "on" : "";
    b.querySelector(".n").textContent = counts[t] || "";
  });
}

function listRows() {
  if (TAB === "material") return DEFAULTS.materials;
  if (TAB === "gear")
    return DEFAULTS.recipes.filter(function (r) {
      return r.cat === "gear";
    });
  if (TAB === "recipe")
    return DEFAULTS.recipes.filter(function (r) {
      return r.cat !== "gear";
    });
  return DEFAULTS.skills;
}

function matchFilter(row) {
  if (Q) {
    var hay = (row.id + " " + (row.name || row.label || "")).toLowerCase();
    if (hay.indexOf(Q) < 0) return false;
  }
  if (TIER_FILTER !== "0" && String(row.tier) !== TIER_FILTER) return false;
  if (GROUP_FILTER) {
    if (TAB === "skill") {
      if (row.group !== GROUP_FILTER) return false;
    } else if (TAB === "gear") {
      if ((row.effect.slot || "") !== GROUP_FILTER) return false;
    } else if (TAB === "material") {
      if ((row.tags || []).indexOf(GROUP_FILTER) < 0) return false;
    } else if (row.cat !== GROUP_FILTER) return false;
  }
  return true;
}

function renderFilters() {
  // 阶位
  var tf = $("fTierFilter");
  if (tf.getAttribute("data-built") !== "1") {
    var opts = [el("option", { value: "0", text: "全部阶位" })];
    for (var t = 1; t <= DEFAULTS.enums.maxTier; t++)
      opts.push(el("option", { value: String(t), text: DEFAULTS.enums.tierKey[t] + "  " + t + " 阶" }));
    opts.forEach(function (o) {
      tf.appendChild(o);
    });
    tf.setAttribute("data-built", "1");
  }
  tf.value = TIER_FILTER;
  // 分组
  var gf = $("fGroupFilter");
  var groups = [];
  if (TAB === "material") {
    gf.setAttribute("placeholder", "全部标签");
    groups = DEFAULTS.tagCatalog.map(function (t) {
      return { k: t, v: t };
    });
  } else if (TAB === "gear") {
    groups = DEFAULTS.enums.gearSlots.map(function (s) {
      return { k: s.key, v: s.label };
    });
  } else if (TAB === "recipe") {
    groups = [
      { k: "potion", v: "药水" },
      { k: "scroll", v: "卷轴" },
      { k: "curio", v: "杂物" },
    ];
  } else {
    groups = [
      { k: "combat", v: "战斗" },
      { k: "element", v: "元素" },
      { k: "life", v: "生命" },
      { k: "star", v: "星空" },
    ];
  }
  gf.innerHTML = "";
  gf.appendChild(el("option", { value: "", text: TAB === "material" ? "全部标签" : "全部分组" }));
  groups.forEach(function (g) {
    gf.appendChild(el("option", { value: g.k, text: g.k === g.v ? g.v : g.v + "（" + g.k + "）" }));
  });
  if (GROUP_FILTER && !groups.some(function (g) { return g.k === GROUP_FILTER; })) GROUP_FILTER = "";
  gf.value = GROUP_FILTER;
}

function renderList() {
  var box = $("list");
  box.innerHTML = "";
  var rows = listRows().filter(matchFilter);
  var changed = changedKeys();
  if (!rows.length) {
    box.appendChild(el("div", { class: "hint", text: "没有匹配的条目。", style: "padding:10px 6px" }));
  }
  rows.forEach(function (r) {
    var k = keyOf(TAB, r.id);
    var chg = !!changed[k];
    var row = el(
      "div",
      {
        class: "item" + (SEL === r.id ? " on" : "") + (chg ? " changed" : ""),
        onclick: function () {
          SEL = r.id;
          renderList();
          renderForm();
        },
        title: r.id,
      },
      [
        el("span", { class: "dot" + (chg ? "" : " hide") }),
        el("span", { class: "nm", text: r.name || r.label || r.id }),
        el("span", { class: "tier", text: "T" + r.tier }),
      ],
    );
    box.appendChild(row);
  });
}

/* ---------- 渲染：表单 ---------- */
function renderForm() {
  var box = $("form");
  box.innerHTML = "";
  if (!SEL) {
    box.appendChild(el("div", { id: "empty", text: "先点左边一条。" }));
    return;
  }
  if (TAB === "material") formMaterial(box);
  else if (TAB === "skill") formSkill(box);
  else formRecipe(box, TAB === "gear");
}

function fld(labelText, kind, id, field, opts) {
  opts = opts || {};
  var row = rowOf(kind, id);
  var v = row[field];
  var wrap = el("label", { class: "fld" + (isChg(kind, id, field) ? " chg" : "") }, [el("span", { text: labelText })]);
  var input;
  if (opts.type === "select") {
    input = el("select", {
      onchange: function () {
        var raw = this.value;
        var val = opts.numeric ? (raw === "" ? null : Number(raw)) : raw;
        set(kind, id, field, val);
        renderList();
        renderForm();
      },
    });
    opts.options.forEach(function (o) {
      input.appendChild(el("option", { value: o.k, text: o.v }));
    });
    input.value = v === null || v === undefined ? "" : String(v);
  } else if (opts.type === "textarea") {
    input = el("textarea", {
      oninput: function () {
        set(kind, id, field, this.value);
      },
    });
    input.value = v === null || v === undefined ? "" : String(v);
  } else if (opts.type === "number") {
    input = el("input", {
      type: "number",
      step: opts.step || "any",
      oninput: function () {
        if (this.value === "") return set(kind, id, field, null);
        var n = Number(this.value);
        if (!isNaN(n)) set(kind, id, field, n);
      },
    });
    input.value = v === null || v === undefined ? "" : String(v);
  } else {
    input = el("input", {
      type: "text",
      oninput: function () {
        set(kind, id, field, this.value);
      },
    });
    input.value = v === null || v === undefined ? "" : String(v);
  }
  wrap.appendChild(input);
  if (opts.hint) wrap.appendChild(el("span", { class: "hint", text: opts.hint }));
  return wrap;
}

/* ----- 素材 ----- */
function formMaterial(box) {
  var row = rowOf("material", SEL);
  var base = baseRow("material", SEL);
  box.appendChild(
    el("div", { class: "fhead" }, [
      el("h2", { text: row.name }),
      el("span", { class: "id", text: row.id }),
      el("span", { class: "spacer" }),
      row.limited ? el("span", { class: "tagline hint warn", text: "限量素材：采集采不到，只能小卖部 / 委托 / 随机事件拿" }) : null,
      (base.usedByRecipes === 0 ? el("span", { class: "tagline hint warn", text: "没有任何配方槽引用它" }) : null),
    ]),
  );

  var g = el("div", { class: "grid" });
  g.appendChild(fld("名称", "material", SEL, "name"));
  g.appendChild(
    fld("阶（1~6）", "material", SEL, "tier", {
      type: "select",
      numeric: true,
      options: (function () {
        var a = [];
        for (var t = 1; t <= DEFAULTS.enums.maxTier; t++) a.push({ k: String(t), v: DEFAULTS.enums.tierKey[t] + "  " + t + " 阶" });
        return a;
      })(),
    }),
  );
  g.appendChild(fld("基础价值", "material", SEL, "value", { type: "number", step: "1", hint: "配方阶位与定价的底子" }));
  box.appendChild(el("fieldset", null, [el("legend", { text: "基本" }), g]));

  // 标签胶囊
  var pills = el("div", { id: "tagPills" });
  var tags = (row.tags || []).slice();
  DEFAULTS.tagCatalog.forEach(function (t) {
    var on = tags.indexOf(t) >= 0;
    pills.appendChild(
      el("button", {
        type: "button",
        class: on ? "on" : "",
        text: t + " " + (DEFAULTS.tagMembers[t] || []).length,
        title: (DEFAULTS.tagMembers[t] || []).join("、"),
        onclick: function () {
          var cur = (rowOf("material", SEL).tags || []).slice();
          var i = cur.indexOf(t);
          if (i >= 0) cur.splice(i, 1);
          else cur.push(t);
          set("material", SEL, "tags", cur);
          renderList();
          renderForm();
        },
      }),
    );
  });
  box.appendChild(
    el("fieldset", null, [
      el("legend", { text: "标签（点一下加/减；右边小数字 = 这个标签下有多少种素材）" }),
      pills,
      el("div", { class: "hint", style: "margin-top:6px", text: "配方槽里写的是标签时，任何带这个标签的素材都能填进去 —— 所以改标签会连带改掉落池与一大批配方。" }),
    ]),
  );

  box.appendChild(
    el("fieldset", null, [
      el("legend", { text: "说明（MATERIAL_DESC）" }),
      fld("", "material", SEL, "desc", { type: "textarea" }),
      row.desc ? null : el("div", { class: "hint warn", text: "这条还没有说明。" }),
    ]),
  );

  // 来源采集点（= 掉落的地形）
  var srcTb = el("table", { class: "tb" });
  srcTb.appendChild(
    el("tr", null, [
      el("th", { text: "采集点" }),
      el("th", { text: "阶" }),
      el("th", { text: "占比" }),
      el("th", { text: "" }),
    ]),
  );
  var srcs = row.sources || [];
  srcs.forEach(function (s) {
    srcTb.appendChild(
      el("tr", null, [
        el("td", { text: s.label + "  " + s.place }),
        el("td", { text: "T" + s.tier }),
        el("td", { class: "num", text: s.pct + "%" }),
        el("td", { class: "hint", text: "" }),
      ]),
    );
  });
  if (!srcs.length)
    srcTb.appendChild(
      el("tr", null, [
        el("td", { colspan: "4", class: "hint warn", text: row.limited ? "限量素材，本来就没有采集点。" : "现在没有任何采集点能出它。" }),
      ]),
    );
  box.appendChild(
    el("fieldset", null, [
      el("legend", { text: "掉落来源（从 " + srcs.length + " 个采集点出）" }),
      srcTb,
      el("div", {
        class: "hint",
        style: "margin-top:8px",
        text:
          "这张表是 lootTableOf 现算的运行时真值（按阶位摊过低阶池），不是 places.mjs 里写死的 own。" +
          "要改「这个素材从哪出」，请到采集点编辑器里改那个点的 env / own —— 那才是可写的源头。",
      }),
    ]),
  );
}

/* ----- 配方 / 装备 ----- */
function formRecipe(box, isGear) {
  var kind = "recipe";
  var row = rowOf(kind, SEL);
  var base = baseRow(kind, SEL);
  box.appendChild(
    el("div", { class: "fhead" }, [
      el("h2", { text: row.name }),
      el("span", { class: "id", text: row.id }),
      el("span", { class: "spacer" }),
      el("span", { class: "tagline", text: "阶 " + row.tier + " · 来源 " + ({ tree: "配方树", shop: "商会", quest: "委托" }[row.source] || row.source) + (row.node ? " · " + row.node : "") }),
    ]),
  );

  var g = el("div", { class: "grid" });
  g.appendChild(fld("名称", kind, SEL, "name"));
  g.appendChild(fld("基础价值 base", kind, SEL, "base", { type: "number", step: "1", hint: "阶位由它算：≤85 一阶 … ≥610 六阶" }));
  if (!isGear)
    g.appendChild(
      fld("品类", kind, SEL, "cat", {
        type: "select",
        options: DEFAULTS.enums.categories.map(function (c) {
          return { k: c, v: ({ potion: "药水", gear: "装备", scroll: "卷轴", curio: "杂物" })[c] || c };
        }),
      }),
    );
  box.appendChild(el("fieldset", null, [el("legend", { text: "基本" }), g]));

  // 材料槽
  var slotsTb = el("table", { class: "tb" });
  slotsTb.appendChild(
    el("tr", null, [el("th", { text: "#" }), el("th", { text: "要什么（标签或具体素材）" }), el("th", { text: "数量" }), el("th", { text: "" })]),
  );
  var slots = clone(row.slots || []);
  slots.forEach(function (s, i) {
    var matIds = new Set(DEFAULTS.materials.map(function (m) { return m.id; }));
    var isTag = !matIds.has(s.want);
    var sel = el("select", {
      onchange: function () {
        var cur = clone(rowOf(kind, SEL).slots);
        cur[i].want = this.value;
        set(kind, SEL, "slots", cur);
        renderList();
        renderForm();
      },
    });
    sel.appendChild(el("option", { value: "", text: "— 选标签 —", disabled: "disabled" }));
    var og = el("optgroup", { label: "标签（任意带这个标签的素材都行）" });
    DEFAULTS.tagCatalog.forEach(function (t) {
      og.appendChild(el("option", { value: t, text: t + "（" + DEFAULTS.tagMembers[t].length + " 种）" }));
    });
    sel.appendChild(og);
    var og2 = el("optgroup", { label: "具体素材（点名，仓库里没它炼不了）" });
    DEFAULTS.materials.forEach(function (m) {
      og2.appendChild(el("option", { value: m.id, text: m.name + " · " + m.id }));
    });
    sel.appendChild(og2);
    sel.value = s.want;

    var num = el("input", {
      type: "number",
      step: "1",
      min: "1",
      class: "w-sm",
      oninput: function () {
        var cur = clone(rowOf(kind, SEL).slots);
        cur[i].n = Number(this.value) || 1;
        set(kind, SEL, "slots", cur);
        renderList();
      },
    });
    num.value = String(s.n);
    var tr = el("tr", { class: isChg(kind, SEL, "slots") ? "chg" : "" }, [
      el("td", { text: String(i + 1) }),
      el("td", null, [sel, isTag ? el("span", { class: "hint", style: "margin-left:6px", text: "标签" }) : null]),
      el("td", null, [num]),
      el("td", null, [
        el("button", {
          class: "mini bad",
          type: "button",
          text: "删",
          onclick: function () {
            var cur = clone(rowOf(kind, SEL).slots);
            cur.splice(i, 1);
            set(kind, SEL, "slots", cur);
            renderList();
            renderForm();
          },
        }),
      ]),
    ]);
    slotsTb.appendChild(tr);
  });
  box.appendChild(
    el("fieldset", null, [
      el("legend", { text: "材料槽（" + slots.length + " 个）" }),
      slotsTb,
      el("div", { style: "margin-top:8px" }, [
        el("button", {
          class: "mini",
          type: "button",
          text: "＋ 加一个槽",
          onclick: function () {
            var cur = clone(rowOf(kind, SEL).slots);
            cur.push({ want: DEFAULTS.tagCatalog[0] || "草", n: 1 });
            set(kind, SEL, "slots", cur);
            renderList();
            renderForm();
          },
        }),
      ]),
    ]),
  );

  // 效果对象
  if (isGear) {
    box.appendChild(
      el("fieldset", null, [
        el("legend", { text: "握持与品类" }),
        (function () {
          var gg = el("div", { class: "grid" });
          var gripVal = DEFAULTS.grips[SEL] || "";
          var kindVal = DEFAULTS.kinds[SEL] || "";
          gg.appendChild(
            el("label", { class: "fld" + (isChg(kind, SEL, "grip") ? " chg" : "") }, [
              el("span", { text: "握持（WEAPON_GRIP）" }),
              (function () {
                var s = el("select", {
                  onchange: function () {
                    set(kind, SEL, "grip", this.value);
                    renderList();
                  },
                });
                s.appendChild(el("option", { value: "", text: "（不是武器）" }));
                DEFAULTS.enums.grips.forEach(function (o) {
                  s.appendChild(el("option", { value: o.key, text: o.label + "（" + o.key + "）" }));
                });
                s.value = gripVal;
                return s;
              })(),
            ]),
          );
          var kindNames = {};
          (DEFAULTS.recipes || []).forEach(function () {});
          gg.appendChild(
            el("label", { class: "fld" + (isChg(kind, SEL, "kind") ? " chg" : "") }, [
              el("span", { text: "武器品类（WEAPON_KIND）" }),
              (function () {
                var s = el("select", {
                  onchange: function () {
                    set(kind, SEL, "kind", this.value);
                    renderList();
                  },
                });
                s.appendChild(el("option", { value: "", text: "（不是武器）" }));
                var seen = {};
                Object.keys(DEFAULTS.kinds).forEach(function (k) {
                  seen[DEFAULTS.kinds[k]] = true;
                });
                Object.keys(seen)
                  .sort()
                  .forEach(function (k) {
                    s.appendChild(el("option", { value: k, text: k }));
                  });
                s.value = kindVal;
                return s;
              })(),
            ]),
          );
          return gg;
        })(),
        el("div", { class: "hint", style: "margin-top:6px", text: "双手武器只能单独穿；单手可配副手；盾占副手。改这两个会改穿戴判定。" }),
      ]),
    );
  }

  var effTb = el("table", { class: "tb" });
  effTb.appendChild(el("tr", null, [el("th", { text: "字段" }), el("th", { text: "值" }), el("th", { text: "" })]));
  var eff = clone(row.effect || {});
  Object.keys(eff).forEach(function (k) {
    var v = eff[k];
    var valInput;
    if (typeof v === "boolean") {
      valInput = el("select", {
        onchange: function () {
          var cur = clone(rowOf(kind, SEL).effect);
          cur[k] = this.value === "true";
          set(kind, SEL, "effect", cur);
          renderList();
        },
      });
      valInput.appendChild(el("option", { value: "true", text: "true" }));
      valInput.appendChild(el("option", { value: "false", text: "false" }));
      valInput.value = v ? "true" : "false";
    } else if (typeof v === "number") {
      valInput = el("input", {
        type: "number",
        step: "any",
        class: "w-md",
        oninput: function () {
          var cur = clone(rowOf(kind, SEL).effect);
          if (this.value === "") delete cur[k];
          else cur[k] = Number(this.value);
          set(kind, SEL, "effect", cur);
          renderList();
        },
      });
      valInput.value = String(v);
    } else {
      valInput = el("input", {
        type: "text",
        class: "w-md",
        oninput: function () {
          var cur = clone(rowOf(kind, SEL).effect);
          cur[k] = this.value;
          set(kind, SEL, "effect", cur);
          renderList();
        },
      });
      valInput.value = v === null || v === undefined ? "" : String(v);
    }
    effTb.appendChild(
      el("tr", null, [
        el("td", { text: k }),
        el("td", null, [valInput]),
        el("td", null, [
          el("button", {
            class: "mini bad",
            type: "button",
            text: "删",
            onclick: function () {
              var cur = clone(rowOf(kind, SEL).effect);
              delete cur[k];
              set(kind, SEL, "effect", cur);
              renderList();
              renderForm();
            },
          }),
        ]),
      ]),
    );
  });
  var addWrap = el("div", { style: "margin-top:8px; display:flex; gap:6px; align-items:center" });
  var newKey = el("input", { type: "text", placeholder: "新字段名（如 atk / rare / skill）", class: "w-md" });
  var newVal = el("input", { type: "text", placeholder: "值（数字 / 文字 / true）", class: "w-md" });
  addWrap.appendChild(newKey);
  addWrap.appendChild(newVal);
  addWrap.appendChild(
    el("button", {
      class: "mini",
      type: "button",
      text: "＋ 加字段",
      onclick: function () {
        var k = newKey.value.trim();
        if (!k) return;
        var raw = newVal.value.trim();
        var v = raw === "" ? true : raw === "true" ? true : raw === "false" ? false : isNaN(Number(raw)) ? raw : Number(raw);
        var cur = clone(rowOf(kind, SEL).effect);
        cur[k] = v;
        set(kind, SEL, "effect", cur);
        renderList();
        renderForm();
      },
    }),
  );
  box.appendChild(
    el("fieldset", null, [
      el("legend", { text: "效果字段（" + Object.keys(eff).length + " 个）" }),
      effTb,
      addWrap,
      isGear
        ? el("div", { class: "hint", style: "margin-top:6px", text: "所有字段都会被 effectsOf 累加成面板数字；没用的字段删掉就行，不必留空值。" })
        : null,
    ]),
  );

  box.appendChild(
    el("fieldset", null, [el("legend", { text: "说明（RECIPE_DESC）" }), fld("", kind, SEL, "desc", { type: "textarea" }), row.desc ? null : el("div", { class: "hint warn", text: "这条还没有说明。" })]),
  );
}

/* ----- 技能树 ----- */
function formSkill(box) {
  var kind = "skill";
  var row = rowOf(kind, SEL);
  box.appendChild(
    el("div", { class: "fhead" }, [
      el("h2", { text: row.label }),
      el("span", { class: "id", text: row.id }),
      el("span", { class: "spacer" }),
      el("span", { class: "tagline", text: (row.inTree ? row.group + " · " + row.series + " · 第 " + row.layer + " 层" : "不在技能树里（生活技能/被动素材）") }),
    ]),
  );

  var g = el("div", { class: "grid" });
  g.appendChild(fld("名称", kind, SEL, "label"));
  g.appendChild(
    fld("阶（1~6，决定在技能树第几行）", kind, SEL, "tier", {
      type: "select",
      numeric: true,
      options: (function () {
        var a = [];
        for (var t = 1; t <= DEFAULTS.enums.maxTier; t++)
          a.push({ k: String(t), v: DEFAULTS.enums.tierKey[t] + " " + t + " 阶 · " + DEFAULTS.enums.tierMinLevel[t] + " 级可学" });
        return a;
      })(),
    }),
  );
  g.appendChild(
    fld("类型", kind, SEL, "kind", {
      type: "select",
      options: [
        { k: "attack", v: "攻击（进技能树）" },
        { k: "life", v: "辅助（进技能树）" },
      ],
    }),
  );
  g.appendChild(
    fld("分组 cat", kind, SEL, "cat", {
      type: "select",
      options: Object.keys(DEFAULTS.enums.skillCats).map(function (k) {
        return { k: k, v: DEFAULTS.enums.skillCats[k] + "（" + k + "）" };
      }),
    }),
  );
  g.appendChild(fld("元素 element", kind, SEL, "element"));
  g.appendChild(fld("威力 power", kind, SEL, "power", { type: "number" }));
  g.appendChild(fld("消耗 cost", kind, SEL, "cost", { type: "number", step: "1" }));
  box.appendChild(el("fieldset", null, [el("legend", { text: "基本" }), g]));

  box.appendChild(el("fieldset", null, [el("legend", { text: "说明" }), fld("", kind, SEL, "desc", { type: "textarea" })]));

  // 附加效果字段
  var ex = clone(row.extra || {});
  var tb = el("table", { class: "tb" });
  tb.appendChild(el("tr", null, [el("th", { text: "字段" }), el("th", { text: "值" }), el("th", { text: "" })]));
  Object.keys(ex).forEach(function (k) {
    var v = ex[k];
    var input = el("input", {
      type: "text",
      class: "w-md",
      oninput: function () {
        var cur = clone(rowOf(kind, SEL).extra);
        var raw = this.value.trim();
        cur[k] = raw === "" ? null : isNaN(Number(raw)) ? raw : Number(raw);
        set(kind, SEL, "extra", cur);
        renderList();
      },
    });
    input.value = v === null || v === undefined ? "" : String(v);
    tb.appendChild(
      el("tr", null, [
        el("td", { text: k }),
        el("td", null, [input]),
        el("td", null, [
          el("button", {
            class: "mini bad",
            type: "button",
            text: "删",
            onclick: function () {
              var cur = clone(rowOf(kind, SEL).extra);
              delete cur[k];
              set(kind, SEL, "extra", cur);
              renderList();
              renderForm();
            },
          }),
        ]),
      ]),
    );
  });
  var addRow = el("div", { style: "margin-top:8px; display:flex; gap:6px; align-items:center" });
  var nk = el("input", { type: "text", placeholder: "字段名（如 guard / pierce / crit）", class: "w-md" });
  var nv = el("input", { type: "text", placeholder: "值", class: "w-md" });
  addRow.appendChild(nk);
  addRow.appendChild(nv);
  addRow.appendChild(
    el("button", {
      class: "mini",
      type: "button",
      text: "＋ 加字段",
      onclick: function () {
        var k = nk.value.trim();
        if (!k) return;
        var cur = clone(rowOf(kind, SEL).extra);
        var raw = nv.value.trim();
        cur[k] = raw === "" ? null : isNaN(Number(raw)) ? raw : Number(raw);
        set(kind, SEL, "extra", cur);
        renderList();
        renderForm();
      },
    }),
  );
  box.appendChild(
    el("fieldset", null, [el("legend", { text: "附加效果（" + Object.keys(ex).length + " 个）" }), tb, addRow, el("div", { class: "hint", style: "margin-top:6px", text: "guard / pierce / crit / heal / weaken / first / flee / duration 都走这里；值可以是数字或 true。" })]),
  );

  // 技能树预览
  var tree = el("div", { id: "tree" });
  // 用户 m00188 任务包 7：这里原来只列四组，漏了「炼金」——
  // 而炼金那一列有 11 条职业精通（sb_g_* / sb_a_*，group 已经是 alchemy、inTree 也是 true），
  // 于是编辑器里根本看不到、也改不了它们。加上 alchemy 就补齐了五组。
  // （炼金的配方节点不走这里：它们是 recipe 不是 skill，见 progress.mjs 的 ALCHEMY_TREE。）
  var groups = ["combat", "element", "life", "star", "alchemy"];
  var gname = { combat: "战斗", element: "元素", life: "生命", star: "星空", alchemy: "炼金" };
  var byGroup = {};
  groups.forEach(function (g2) {
    byGroup[g2] = {};
  });
  DEFAULTS.skills.forEach(function (s) {
    if (!s.inTree) return;
    var t = rowOf("skill", s.id).tier;
    if (!byGroup[s.group]) return;
    if (!byGroup[s.group][t]) byGroup[s.group][t] = [];
    byGroup[s.group][t].push({ id: s.id, label: rowOf("skill", s.id).label, tier: t });
  });
  groups.forEach(function (g2) {
    var col = el("div", { class: "tgroup" }, [el("h4", { text: gname[g2] })]);
    var layers = Object.keys(byGroup[g2])
      .map(Number)
      .sort(function (a, b) {
        return a - b;
      });
    layers.forEach(function (t) {
      var cards = el("div", { class: "tcards" });
      byGroup[g2][t].forEach(function (s) {
        cards.appendChild(
          el("span", {
            class: "tcard" + (SEL === s.id ? " on" : "") + (isChg("skill", s.id, "tier") ? " changed" : ""),
            text: s.label,
            draggable: "true",
            ondragstart: function (e) {
              e.dataTransfer.setData("text/plain", s.id);
            },
            onclick: function () {
              SEL = s.id;
              renderList();
              renderForm();
            },
            title: s.id,
          }),
        );
      });
      var layer = el(
        "div",
        {
          class: "tlayer",
          ondragover: function (e) {
            e.preventDefault();
          },
          ondrop: function (e) {
            e.preventDefault();
            var id = e.dataTransfer.getData("text/plain");
            if (!id) return;
            set("skill", id, "tier", t);
            renderList();
            renderForm();
          },
        },
        [el("div", { class: "cap", text: "第 " + t + " 阶 · " + DEFAULTS.enums.tierMinLevel[t] + " 级" }), cards],
      );
      col.appendChild(layer);
    });
    tree.appendChild(col);
  });
  box.appendChild(
    el("fieldset", null, [
      el("legend", { text: "技能树布局（拖一张卡到别的层 = 改它的阶）" }),
      tree,
      el("div", {
        class: "hint warn",
        style: "margin-top:6px",
        text:
          "阶是按行分的（layer = ceil(阶最低等级/5)），所以改阶会同时改它在树里的位置。" +
          "前置链的规则是「只认紧邻上一阶」+「点满 5 点可跳前置」，改完请跑一次校验器，它会列出受影响的技能。",
      }),
    ]),
  );
}

/* ---------- 保存 / 载入 ---------- */
function buildPayload() {
  var rows = { material: [], recipe: [], skill: [] };
  var touched = {};
  for (var k in PATCH) {
    var p = PATCH[k];
    var kind = p.kind;
    if (!rows[kind]) rows[kind] = [];
    rows[kind].push({ id: p.id, patch: clone(p.patch) });
    touched[k] = Object.keys(p.patch);
  }
  return { rows: rows, touched: touched };
}

function loadDraftIntoPatch(drafts) {
  PATCH = Object.create(null);
  var rows = (drafts && drafts.rows) || {};
  Object.keys(rows).forEach(function (kind) {
    (rows[kind] || []).forEach(function (r) {
      if (!r || !r.id || !r.patch) return;
      PATCH[keyOf(kind, r.id)] = { id: r.id, kind: kind, patch: clone(r.patch) };
    });
  });
}

function refreshStatus() {
  var n = touchedCount();
  var keys = Object.keys(PATCH).length;
  status(
    n ? "草稿里有 " + n + " 处改动（" + keys + " 条）" : "还没有改动",
    "保存后请让 AI 跑 node scripts/apply-content.mjs 校验，再决定要不要写回",
  );
  var b = $("btnSave");
  b.textContent = n ? "保存草稿（" + n + " 处）" : "保存草稿";
}

function saveToServer() {
  var body = buildPayload();
  body.baseline = null;
  status("正在保存…");
  return fetch("/api/content-save", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ drafts: body }),
  })
    .then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    })
    .then(function (res) {
      if (!res.ok) throw new Error(res.error || "保存失败");
      var c = res.saved.rows || {};
      // 先刷按钮上的计数，再写保存成功的文案 —— 否则会被 refreshStatus 的「草稿里有 N 处改动」盖掉
      refreshStatus();
      status(
        "已保存到服务器（素材 " + (c.material || 0) + " / 配方 " + (c.recipe || 0) + " / 技能 " + (c.skill || 0) + " 条 · " + res.saved.touched + " 条有改动）",
        "源码一行没动，等我校验完再写回",
      );
      return res;
    })
    .catch(function (e) {
      status("保存失败：" + e.message);
      throw e;
    });
}

function reload() {
  status("正在重新载入…");
  return fetch("/api/content-load", { cache: "no-store" })
    .then(function (r) {
      return r.json();
    })
    .then(function (res) {
      DRAFT = res.drafts || {};
      loadDraftIntoPatch(DRAFT);
      SEL = null;
      renderFilters();
      renderList();
      renderForm();
      refreshStatus();
    });
}

function boot() {
  fetch("/api/content-defaults", { cache: "no-store" })
    .then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    })
    .then(function (res) {
      DEFAULTS = res.defaults;
      renderTabs();
      renderFilters();
      renderList();
      return fetch("/api/content-load", { cache: "no-store" }).then(function (r) {
        return r.json();
      });
    })
    .then(function (res) {
      DRAFT = res.drafts || {};
      loadDraftIntoPatch(DRAFT);
      renderList();
      renderForm();
      refreshStatus();
    })
    .catch(function (e) {
      status("载入失败：" + e.message);
    });

  Array.prototype.forEach.call($("tabs").children, function (b) {
    b.addEventListener("click", function () {
      TAB = b.getAttribute("data-tab");
      SEL = null;
      GROUP_FILTER = "";
      renderTabs();
      renderFilters();
      renderList();
      renderForm();
    });
  });
  $("q").addEventListener("input", function () {
    Q = this.value.trim().toLowerCase();
    renderList();
  });
  $("fTierFilter").addEventListener("change", function () {
    TIER_FILTER = this.value;
    renderList();
  });
  $("fGroupFilter").addEventListener("change", function () {
    GROUP_FILTER = this.value;
    renderList();
  });
  $("btnReload").addEventListener("click", function () {
    reload();
  });
  $("btnSave").addEventListener("click", function () {
    saveToServer();
  });
  $("btnExport").addEventListener("click", function () {
    var body = buildPayload();
    var blob = new Blob([JSON.stringify(body, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "content-drafts-" + new Date().toISOString().slice(0, 19).replace(/[:T]/g, "") + ".json";
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
    }, 4000);
  });
}

/* 探针钩子（headless CDP 验收用，别删） */
window.__stateForTest = function () {
  return { tab: TAB, sel: SEL, touched: touchedCount(), rows: Object.keys(PATCH).length, ready: !!DEFAULTS };
};
window.__patchForTest = function () {
  return JSON.parse(JSON.stringify(PATCH));
};
window.__setForTest = function (kind, id, field, value) {
  set(kind, id, field, value);
  renderList();
  renderForm();
  refreshStatus();
};
window.__pickForTest = function (tab, id) {
  TAB = tab;
  SEL = id;
  renderTabs();
  renderFilters();
  renderList();
  renderForm();
  refreshStatus();
};

document.addEventListener("DOMContentLoaded", boot);
