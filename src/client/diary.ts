// 日记（用户 m07796）：「改成每天记录 去了哪些地方，赚了多少花了多少，
// 打倒了哪些怪物，等等；左右可以翻页，可以选日期」。
//
// 数据源换成 /api/room-journal-days 与 /api/room-journal-day（见 core/journal.mjs），
// 一天一篇；页内按纸张高度分页，翻到本天头一页再往前会退到前一天，
// 日期下拉可以直接跳。排版仍走原来那套手写纸/横线，不换皮。
export async function openDiary({
  panel,
  body,
  api,
  canRead,
  isCurrent,
}: {
  panel: HTMLDialogElement;
  body: HTMLElement;
  api: (route: string, args?: any) => Promise<any>;
  canRead: boolean;
  isCurrent: () => boolean;
}) {
  panel.classList.add("diary-mode");
  const el = (tag: string, text = "", cls = "") => {
    const e = document.createElement(tag);
    e.textContent = text;
    e.className = cls;
    return e;
  };
  const paper = el("section", "", "diary-paper"),
    rings = el("span", "", "diary-rings");
  rings.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 6; i++) rings.append(el("i"));
  const meta = el("div", "", "diary-page-meta"),
    mood = el("span", "", "diary-mood");
  const picker = document.createElement("select");
  picker.className = "diary-picker";
  picker.setAttribute("aria-label", "选日期");
  // 日期本身就是下拉：一个 select 既显示今天是哪天，又能点开跳日期，
  // 不用左边一行字、右边一个重复的下拉（第一版就是这么撞的）。
  meta.append(picker, mood);
  const copy = el("article", "", "diary-copy"),
    nav = el("nav", "", "diary-navigation"),
    prev = el("button", "← 上一页") as HTMLButtonElement,
    next = el("button", "下一页 →") as HTMLButtonElement,
    count = el("span", "", "diary-count");
  nav.setAttribute("aria-label", "日记翻页");
  nav.append(prev, count, next);
  paper.append(rings, meta, copy, nav, el("div", "✧  ·  ✧", "diary-footer"));
  body.replaceChildren(paper);
  let days: string[] = [],
    dayIndex = 0,
    pages: string[] = [""],
    pageIndex = 0,
    busy = false,
    allText = "",
    lastSize = "";
  const cache = new Map<string, string>();

  const dayTitle = (day: string) => {
    const [, m, d] = String(day).split("-").map(Number);
    const week = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][
      new Date(day + "T00:00:00Z").getUTCDay()
    ];
    return m && d ? `${m} 月 ${d} 日 · ${week}` : day;
  };

  const update = () => {
    copy.textContent = pages[pageIndex] || "";
    count.textContent = days.length
      ? `第 ${dayIndex + 1} 天 / 共 ${days.length} 天 · 第 ${pageIndex + 1} / ${pages.length} 页`
      : "";
    count.setAttribute(
      "aria-label",
      "第" + (dayIndex + 1) + "篇，第" + (pageIndex + 1) + "页，共" + pages.length + "页",
    );
    prev.disabled = busy || (dayIndex === 0 && pageIndex === 0);
    next.disabled = busy || (dayIndex >= days.length - 1 && pageIndex >= pages.length - 1);
  };

  const paginate = (text: string) => {
    const chars = Array.from(text);
    if (!chars.length) return [""];
    const result: string[] = [];
    let from = 0;
    while (from < chars.length) {
      let lo = 1,
        hi = chars.length - from,
        best = 0;
      while (lo <= hi) {
        const n = (lo + hi) >> 1;
        copy.textContent = chars.slice(from, from + n).join("");
        if (copy.scrollHeight <= copy.clientHeight + 1) {
          best = n;
          lo = n + 1;
        } else hi = n - 1;
      }
      if (best === 0) best = 1;
      if (from + best < chars.length) {
        for (let i = best - 1; i >= Math.floor(best * 0.82); i--) {
          if (/[。！？\n]/.test(chars[from + i])) {
            best = i + 1;
            break;
          }
        }
      }
      result.push(chars.slice(from, from + best).join(""));
      from += best;
    }
    return result;
  };

  const loadDay = async (index: number, last = false) => {
    if (index < 0 || index >= days.length) return;
    busy = true;
    prev.disabled = next.disabled = true;
    const day = days[index];
    let text = cache.get(day);
    if (text === undefined) {
      copy.textContent = "翻一页…";
      try {
        const r = await api("journal-day", { day });
        if (!isCurrent()) return;
        const blocks: any[] = r.blocks || [];
        text = blocks.map((b) => `【${b.title}】${b.text}`).join("\n\n");
        if (!text) text = "这一天没有留下什么记录。";
        cache.set(day, text);
        if (Array.isArray(r.days) && r.days.length) {
          const same = r.days.join("|") === days.join("|");
          if (!same) {
            days = r.days;
            dayIndex = Math.max(0, days.indexOf(day));
            fillPicker();
          }
        }
      } catch (e) {
        if (!isCurrent()) return;
        text = (e as Error).message;
        cache.set(day, text);
      }
    }
    if (!isCurrent()) return;
    dayIndex = index;
    mood.textContent = "";
    mood.hidden = true;
    picker.value = day;
    allText = text;
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    if (!isCurrent()) return;
    pages = paginate(allText);
    pageIndex = last ? pages.length - 1 : 0;
    busy = false;
    update();
  };

  function fillPicker() {
    picker.replaceChildren();
    for (const day of days) {
      const opt = document.createElement("option");
      opt.value = day;
      opt.textContent = dayTitle(day);
      picker.append(opt);
    }
    picker.hidden = days.length <= 1;
  }
  picker.onchange = () => {
    const i = days.indexOf(picker.value);
    if (i >= 0 && i !== dayIndex) void loadDay(i);
  };

  const turn = async (direction: number) => {
    if (busy || !isCurrent() || !days.length) return;
    const n = pageIndex + direction;
    if (n >= 0 && n < pages.length) {
      pageIndex = n;
      update();
      return;
    }
    const target = dayIndex + direction;
    if (target >= 0 && target < days.length) await loadDay(target, direction < 0);
  };
  prev.onclick = () => void turn(-1);
  next.onclick = () => void turn(1);

  const keys = (e: KeyboardEvent) => {
    if (!isCurrent()) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      void turn(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      void turn(1);
    }
  };
  panel.addEventListener("keydown", keys);

  let resizeTimer = 0;
  const observer = new ResizeObserver(() => {
    if (!isCurrent()) {
      observer.disconnect();
      return;
    }
    const size = copy.clientWidth + ":" + copy.clientHeight;
    if (size === lastSize || busy || !allText) return;
    lastSize = size;
    const offset = pages.slice(0, pageIndex).reduce((n, x) => n + x.length, 0);
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      if (!isCurrent() || busy || !allText) return;
      pages = paginate(allText);
      let at = 0;
      pageIndex = 0;
      for (let i = 0; i < pages.length; i++) {
        if (at + pages[i].length > offset) {
          pageIndex = i;
          break;
        }
        at += pages[i].length;
      }
      update();
    }, 120);
  });
  observer.observe(copy);

  panel.addEventListener(
    "close",
    () => {
      observer.disconnect();
      window.clearTimeout(resizeTimer);
      panel.removeEventListener("keydown", keys);
      cache.clear();
    },
    { once: true },
  );

  copy.textContent = "翻开日记…";
  prev.disabled = next.disabled = true;
  picker.hidden = true;
  try {
    const r = await api("journal-days");
    if (!isCurrent()) return;
    days = r.days || [];
    if (!days.length) {
      copy.textContent = "还没有可翻看的日记，等她过完今天。";
      return;
    }
    fillPicker();
    await document.fonts.ready;
    await loadDay(0);
  } catch (e) {
    if (isCurrent()) copy.textContent = (e as Error).message;
  }
}
