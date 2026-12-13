// ── 鱼鱼的意见箱（2026-11-21 用户 m00503）────────────────────────────
//
// 用户原话：「鱼鱼反馈的问题，我需要你加一个鱼鱼可以调用的反馈接口你可以记录，
//            不用我每次问鱼鱼再转给你。我们定期看鱼鱼的反馈优化游戏。」
//
// 这个页面是**我们这边看的地方**：她把话说进游戏，这里按「提了几次 / 多烦 / 多近」
// 排行，我们照着往下排。写入口在她那边（qq_cottage_feedback → /internal/feedback/add），
// 这里只有读和改状态。
//
// 铁律：
//   ① 她的原话一个字都不许动 —— text 是第一次的说法，lastText 是最近一次的说法，
//      两个都显示（人回头看会写得更准，两份摆一起才看得出她到底在说什么）；
//   ② 只改状态和备注，不改她的话；status 走到 fixed 也不删；
//   ③ 排序由服务端给（count DESC, severity DESC, lastAt DESC），前端不重排。
(function () {
  "use strict";

  var STATUS_LABEL = {
    new: "还没看",
    read: "看过了",
    planned: "排上了",
    fixed: "已经改了",
    wontfix: "这个不改",
  };
  var STATUS_ORDER = ["new", "read", "planned", "fixed", "wontfix"];
  var FILTERS = [
    ["open", "还开着的"],
    ["all", "全部"],
    ["new", "还没看"],
    ["fixed", "已改好"],
  ];

  var S = {
    items: [],
    counts: null,
    sel: null,
    status: "open",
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

  function ago(hours) {
    if (hours < 1) return "刚刚";
    if (hours < 24) return hours + " 小时前";
    var d = Math.round(hours / 24);
    if (d < 30) return d + " 天前";
    return Math.round(d / 30) + " 个月前";
  }

  // ── 载入 ────────────────────────────────────────────────
  function load() {
    status("正在载入…");
    fetch("/api/feedback-list?status=" + encodeURIComponent(S.status) + "&limit=200")
      .then(function (r) {
        return r.json();
      })
      .then(function (d) {
        if (!d.ok) throw Error(d.error || "载入失败");
        S.items = d.items || [];
        S.counts = d.counts || null;
        renderFilters();
        renderList();
        if (S.sel && byId(S.sel)) renderInspector(byId(S.sel));
        else if (S.items.length) select(S.items[0].id);
        else {
          S.sel = null;
          $("inspector").innerHTML =
            '<p class="empty">这会儿没有开着的反馈。她没抱怨，或者抱怨的都已经处理完了。</p>';
        }
        var c = S.counts;
        status(
          "共 " + S.items.length + " 条",
          c
            ? "开着的 " + c.open + " 条（其中 " + c.fresh + " 条还没看）· 她说过的总共 " + c.openReports + " 次 · 已改好 " + c.fixed + " 条"
            : "",
        );
      })
      .catch(function (e) {
        status("载入失败：" + e.message);
        toast("载入失败：" + e.message);
      });
  }

  function byId(id) {
    for (var i = 0; i < S.items.length; i++)
      if (S.items[i].id === id) return S.items[i];
    return null;
  }

  // ── 顶部筛选 ────────────────────────────────────────────
  function renderFilters() {
    var bar = $("headHint");
    bar.innerHTML = "";
    FILTERS.forEach(function (f) {
      var b = el("button", f[0] === S.status ? "on" : "", f[1]);
      b.type = "button";
      b.style.marginLeft = "6px";
      b.onclick = function () {
        if (S.status === f[0]) return;
        S.status = f[0];
        load();
      };
      bar.appendChild(b);
    });
  }

  // ── 列表 ────────────────────────────────────────────────
  function renderList() {
    var box = $("boardInner");
    box.innerHTML = "";
    if (!S.items.length) {
      box.appendChild(
        el("p", "empty", "这里空着 —— 她还没写过东西，或者你选的这个筛选下没有。"),
      );
      return;
    }
    S.items.forEach(function (it) {
      var card = el("div", "card k-" + it.kind);
      if (it.id === S.sel) card.classList.add("sel");
      if (it.status === "fixed" || it.status === "wontfix") card.classList.add("done");

      card.appendChild(el("span", "badge", it.kindLabel));

      var body = el("div", "body");
      body.appendChild(el("div", "topic", it.topic || "(没标题)"));
      body.appendChild(el("div", "snippet", it.lastText || it.text || ""));

      var tags = el("div", "tags");
      if (it.count > 1)
        tags.appendChild(el("span", "tag count", "提了 " + it.count + " 次"));
      if (it.severity >= 3)
        tags.appendChild(el("span", "tag sev", "她挺在意"));
      if (it.place) tags.appendChild(el("span", "tag", it.place));
      tags.appendChild(el("span", "tag", STATUS_LABEL[it.status] || it.status));
      tags.appendChild(el("span", "tag", ago(it.ageHours)));
      body.appendChild(tags);

      card.appendChild(body);
      card.onclick = function () {
        select(it.id);
      };
      box.appendChild(card);
    });
  }

  function select(id) {
    S.sel = id;
    renderList();
    renderInspector(byId(id));
  }

  // ── 右侧详情 ────────────────────────────────────────────
  function renderInspector(it) {
    var box = $("inspector");
    box.innerHTML = "";
    if (!it) {
      box.appendChild(el("p", "empty", "点左边任意一条，这里能看到她原话。"));
      return;
    }

    box.appendChild(el("h2", it.topic || "(没标题)"));

    var meta = el("div", "meta");
    meta.appendChild(el("span", "tag", it.kindLabel));
    if (it.count > 1) meta.appendChild(el("span", "tag", "提了 " + it.count + " 次"));
    if (it.place) meta.appendChild(el("span", "tag", it.place));
    if (it.severity >= 3) meta.appendChild(el("span", "tag", "她挺在意"));
    meta.appendChild(el("span", "tag", ago(it.ageHours)));
    box.appendChild(meta);

    box.appendChild(el("h3", null, "她第一次是这么说的"));
    box.appendChild(el("blockquote", null, it.text || ""));

    if (it.lastText && it.lastText !== it.text) {
      box.appendChild(el("h3", null, "最近一次是这么说的"));
      box.appendChild(el("blockquote", "last", it.lastText));
    }

    box.appendChild(el("h3", null, "状态"));
    var row = el("div", "row");
    STATUS_ORDER.forEach(function (s) {
      var b = el("button", s === it.status ? "on" : "", STATUS_LABEL[s]);
      b.type = "button";
      b.onclick = function () {
        save({ status: s });
      };
      row.appendChild(b);
    });
    box.appendChild(row);

    box.appendChild(el("h3", null, "回复她（她查意见箱时会看到这句）"));
    var rta = el("textarea");
    rta.id = "replyBox";
    rta.placeholder = "写给她看的话，比如「这条已经改了：现在被拒会逐条说原因」或「这条还没改，排在下周」";
    rta.value = it.reply || "";
    box.appendChild(rta);
    var rrow = el("div", "row");
    rrow.style.marginTop = "8px";
    var rBtn = el("button", "primary", "存这句回复");
    rBtn.type = "button";
    rBtn.onclick = function () {
      save({ reply: $("replyBox").value });
    };
    rrow.appendChild(rBtn);
    box.appendChild(rrow);

    box.appendChild(el("h3", null, "我们的备注（她看不到）"));
    var ta = el("textarea");
    ta.id = "noteBox";
    ta.placeholder = "怎么修、为什么先不修……";
    ta.value = it.note || "";
    box.appendChild(ta);

    var row2 = el("div", "row");
    row2.style.marginTop = "8px";
    var saveBtn = el("button", "primary", "存备注");
    saveBtn.type = "button";
    saveBtn.onclick = function () {
      save({ note: $("noteBox").value });
    };
    row2.appendChild(saveBtn);

    var sevBtn = el("button", null, it.severity >= 3 ? "标成「一般」" : "标成「她挺在意」");
    sevBtn.type = "button";
    sevBtn.onclick = function () {
      save({ severity: it.severity >= 3 ? 2 : 3 });
    };
    row2.appendChild(sevBtn);
    box.appendChild(row2);

    box.appendChild(el("h3", null, "告诉她改了什么（写进更新说明）"));
    var dHint = el(
      "p",
      "hint",
      "存下来她就查得到（qq_cottage_devlog，也会在状态摘要里露一条）。不写的话，她只看到「已经改好的有 N 条」这个数字，不知道改了什么。",
    );
    box.appendChild(dHint);
    var dta = el("textarea");
    dta.id = "devlogBox";
    dta.placeholder = "一句话说清她下次会感觉到什么，比如「二阶的点里不会再冒出三阶怪了」";
    dta.value = "";
    box.appendChild(dta);
    var row3 = el("div", "row");
    row3.style.marginTop = "8px";
    var dBtn = el("button", "primary", "标成已改好，并写进更新说明");
    dBtn.type = "button";
    dBtn.onclick = function () {
      var t = String($("devlogBox").value || "").trim();
      if (!t) {
        toast("先写一句她看得懂的话（她会照着这句去试）");
        $("devlogBox").focus();
        return;
      }
      save({ status: "fixed", devlogTitle: it.topic || t.slice(0, 20), devlogText: t });
    };
    row3.appendChild(dBtn);
    box.appendChild(row3);
    if (it.devlog) {
      box.appendChild(
        el("p", "hint", "已经写过更新说明：" + (it.devlog.title || "") + "（" + (it.devlog.seenLabel || "") + "）"),
      );
    }

    // 2026-12-01 用户 m04241「不存在的不要显示出来」：原来这行印「id: fb:xxxx」，
    // 一串内部编号对看内容的人没有意义 —— 去掉。要定位哪条，看列表里的标题就够。
  }

  function save(patch) {
    if (!S.sel) return;
    if (S.busy) return;
    S.busy = true;
    var body = { id: S.sel };
    for (var k in patch) if (Object.prototype.hasOwnProperty.call(patch, k)) body[k] = patch[k];
    fetch("/api/feedback-update", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
      .then(function (r) {
        return r.json();
      })
      .then(function (d) {
        S.busy = false;
        if (!d.ok) throw Error(d.error || "保存失败");
        toast(patch.status ? "状态改成「" + STATUS_LABEL[patch.status] + "」" : "存好了。");
        // 就地更新，不整页重载（免得列表滚动位置跳）
        for (var i = 0; i < S.items.length; i++)
          if (S.items[i].id === d.item.id) S.items[i] = d.item;
        renderList();
        renderInspector(d.item);
        if (S.status === "open" && (d.item.status === "fixed" || d.item.status === "wontfix")) {
          load();
        }
      })
      .catch(function (e) {
        S.busy = false;
        toast("保存失败：" + e.message);
      });
  }

  // ── 工具 ────────────────────────────────────────────────
  function exportJson() {
    var blob = new Blob([JSON.stringify(S.items, null, 1)], {
      type: "application/json",
    });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "fish-feedback.json";
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
    }, 2000);
  }

  var booted = false;
  function boot() {
    if (booted) return;
    booted = true;
    $("btnReload").onclick = load;
    $("btnExport").onclick = exportJson;
    load();
  }
  // 脚本在 head 里且没有 defer ⇒ 正常一定走 DOMContentLoaded。
  // 留一次 readyState 兜底，但用 booted 挡住重复初始化（否则会打两次接口）。
  document.addEventListener("DOMContentLoaded", boot);
  if (document.readyState !== "loading") boot();
})();
