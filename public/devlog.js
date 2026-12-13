/* 更新说明面板（2026-12-01 用户 m03682：给鱼鱼看的「我们改了什么」）。
   复用 feedback.css 的配色与卡片，这里只补顶部那条写入口。 */
(function () {
  "use strict";

  var S = { items: [], busy: false, loaded: false };

  function $(id) {
    return document.getElementById(id);
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function toast(msg) {
    var t = $("toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () {
      t.hidden = true;
    }, 2200);
  }
  function ago(hours) {
    var h = Number(hours) || 0;
    if (h < 1) return "刚刚";
    if (h < 24) return Math.round(h) + " 小时前";
    var d = Math.round(h / 24);
    return d + " 天前";
  }
  function stamp(at) {
    var d = new Date(Number(at) || 0);
    function p(n) {
      return (n < 10 ? "0" : "") + n;
    }
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }

  function show(items) {
    var box = $("boardInner");
    box.innerHTML = "";
    if (!items.length) {
      box.appendChild(el("p", "empty", "还没有更新说明。上面写一条，她下次玩就能查到。"));
      return;
    }
    items.forEach(function (it) {
      var card = el("div", "card k-" + (it.kind === "fix" ? "problem" : it.kind === "add" ? "praise" : "wish"));
      if (it.seen) card.className += " done";
      card.appendChild(el("span", "badge", it.kindLabel || it.kind));
      var body = el("div", "body");
      body.appendChild(el("div", "topic", it.title || "(没标题)"));
      if (it.text) body.appendChild(el("div", "snippet", it.text));
      var tags = el("div", "tags");
      tags.appendChild(el("span", "tag", it.seen ? "她看过了" : "她还没看"));
      // 2026-12-01 用户 m04241：以前把 `fb:xxx` 原样印出来，一列表全是 id，
      // 又乱又没用 —— 只留「她提过的」这个事实，具体是哪条去意见箱对。
      if (it.feedback) tags.appendChild(el("span", "tag", "她提过的"));
      tags.appendChild(el("span", "tag", ago(it.ageHours)));
      body.appendChild(tags);
      card.appendChild(body);
      box.appendChild(card);
    });
  }

  function load() {
    S.busy = true;
    $("statusText").textContent = "正在载入…";
    fetch("/api/devlog-list?limit=100")
      .then(function (r) {
        return r.json();
      })
      .then(function (d) {
        S.busy = false;
        S.loaded = true;
        if (!d || d.ok === false) throw Error((d && d.error) || "载入失败");
        S.items = d.items || [];
        show(S.items);
        var unread = S.items.filter(function (x) {
          return !x.seen;
        }).length;
        $("statusText").textContent = "共 " + S.items.length + " 条，其中 " + unread + " 条她还没看过";
        $("statusExtra").textContent = "写完会自动出现在她的 qq_cottage_devlog 和状态摘要里";
      })
      .catch(function (e) {
        S.busy = false;
        $("statusText").textContent = "载入失败：" + e.message;
      });
  }

  function submit(e) {
    if (e) e.preventDefault();
    if (S.busy) return;
    var title = String($("fTitle").value || "").trim();
    var text = String($("fText").value || "").trim();
    if (title.length < 2) {
      toast("标题至少两个字，她得看得懂改了什么");
      $("fTitle").focus();
      return;
    }
    var body = {
      kind: $("fKind").value,
      title: title,
      text: text,
    };
    var fb = String($("fFeedback").value || "").trim();
    if (fb) body.feedback = fb;
    S.busy = true;
    fetch("/api/devlog-add", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
      .then(function (r) {
        return r.json();
      })
      .then(function (d) {
        S.busy = false;
        if (!d || d.ok === false) throw Error((d && d.error) || "没写进去");
        toast(d.created ? "写进去了，她能查到了。" : "这条已经有了，没重复写。");
        $("fTitle").value = "";
        $("fText").value = "";
        $("fFeedback").value = "";
        load();
      })
      .catch(function (err) {
        S.busy = false;
        toast("没写进去：" + err.message);
      });
  }

  var booted = false;
  function boot() {
    if (booted) return;
    booted = true;
    $("btnReload").onclick = load;
    $("composer").onsubmit = submit;
    load();
  }
  document.addEventListener("DOMContentLoaded", boot);
  if (document.readyState !== "loading") boot();
})();
