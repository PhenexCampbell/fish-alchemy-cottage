// 播报设置（用户 m14499 第 6 条 A）：
// 「UI 加个配置可以选择发哪个群或者私聊」+ 23:00~08:00 不发（这条由 store.enqueue 管）。
// 数据存在 config.local.json 的 bulletin 段，后端 /api/room-bulletin 读写。
//
// 2026-11-09（用户 m00703 第 2 条「把播报的设置放到右上角设置里」）：
// 这套设置现在既能独立开一个面板（open()），也能整段挂进「小屋设置」里（mount()）。
// 挂进去以后保存不能再去 open("播报设置") —— 那会把设置面板顶掉，只重绘自己这一块。
type Deps = {
  open: (title: string) => number;
  body: HTMLElement;
  notice: (text: string) => void;
  world: () => any;
  // 保存后重新拉一次快照（否则「当前：」还是旧值）
  reload?: () => Promise<void>;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = "", cls = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

// 允许发的地方：**不写死任何群号/QQ 号**（2026-11-12 打包共享前整理）。
// id 直接写成 group:xxx / private:xxx；列表由两处拼出来：
//   ① 已经保存过的（config.local.json 的 bulletin.targets，从 world().bulletin 读回）
//   ② 用户自己在下面「加一个」里输入的新目标
// 这样别人拿到这份代码，打开看到的就是自己的配置，不会看到别人的群号。
type Target = { key: string; label: string; hint: string };

function labelOf(key: string): Target {
  const [kind, id = ""] = key.split(":");
  if (kind === "group") return { key, label: "群 " + id, hint: id };
  if (kind === "private") return { key, label: "私聊 " + id, hint: "私聊不带 @" };
  return { key, label: key, hint: "" };
}

// 已知目标 = 已保存的 + 本次临时加的，去重保序
function knownTargets(saved: string[], extra: Target[]): Target[] {
  const seen = new Set<string>();
  const out: Target[] = [];
  for (const t of [...extra, ...saved.filter(Boolean).map(labelOf)]) {
    if (seen.has(t.key)) continue;
    seen.add(t.key);
    const i = extra.findIndex((e) => e.key === t.key);
    out.push(i >= 0 ? extra[i] : t);
  }
  return out;
}

export function createBulletinUI(deps: Deps) {
  const { open, body, notice, world } = deps;
  // 本地编辑态，点「保存」才提交
  let picked: string[] = [];
  // 本次在界面上新加的目标（还没保存到 config.local.json 的）
  let extra: Target[] = [];
  let at = "";
  let muted = false;
  let hold = false;
  // 当前挂载在哪个容器里（独立面板 = deps.body；设置面板 = 调用方给的容器）
  let host: HTMLElement = body;

  const current = () => world()?.bulletin || { targets: [], at: "", muted: false, hold: false };

  async function save() {
    const r = await fetch("/api/room-bulletin", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targets: picked, at, muted, hold }),
    });
    const j = await r.json();
    if (!j.ok) {
      notice(j.error || "没保存上");
      return false;
    }
    notice(
      muted
        ? "已静音，暂时不往群里发播报了。"
        : hold
          ? "已改成「攒着不发」：平时不刷群，有人 @ 她问情况时一口气讲。"
          : `播报会发到 ${picked.length} 个地方${at ? "，并且 @" + at : ""}。`,
    );
    return true;
  }

  // 状态行的文案只写一处，open() 和 render() 都用它 ——
  // 早先两个地方各写一份，结果保存后重绘会多出一行重复的「当前：」。
  function nowText() {
    const cur = current();
    const where = `${(cur.targets || []).length} 个地方${cur.at ? "，" + cur.at : ""}`;
    if (cur.muted) return "当前：静音中，什么都不发";
    if (cur.hold) return `当前：攒着不发（${where}）—— 有人 @ 她问情况时一口气讲`;
    return `当前：照常发到 ${where}`;
  }

  // 画到指定容器；不给就画到上次那个容器
  function render(target: HTMLElement = host) {
    host = target;
    target.replaceChildren();
    const cur = current();
    void cur;

    target.append(el("p", nowText(), "subtle bulletin-now"));

    target.append(
      el(
        "p",
        "她每天做完事会往这里发消息。晚上 11 点到早上 8 点不发（攒到 8 点一起发）。",
        "subtle",
      ),
    );

    target.append(el("p", "发到哪儿（可以选多个）", "subtle"));
    const savedTargets = Array.isArray(cur.targets) ? cur.targets.filter(Boolean) : [];
    const list = knownTargets(savedTargets, extra);
    if (!list.length)
      target.append(
        el("p", "还没配过 —— 在下面填一个群号或 QQ 号加进来。", "subtle"),
      );
    for (const tg of list) {
      const row = el("label", "", "pack-item");
      const cb = el("input") as HTMLInputElement;
      cb.type = "checkbox";
      cb.checked = picked.includes(tg.key);
      cb.onchange = () => {
        picked = cb.checked
          ? [...new Set([...picked, tg.key])]
          : picked.filter((k) => k !== tg.key);
      };
      row.append(cb, el("span", tg.label), el("small", tg.hint, "subtle"));
      target.append(row);
    }
    if (!picked.length)
      target.append(el("p", "一个都没选 —— 那就哪儿也不发。", "subtle warn-line"));

    // 加一个：填群号 / QQ 号 + 选类型，点「加上」进列表（保存时才真正写文件）
    const addRow = el("div", "", "pack-item");
    const addInput = el("input") as HTMLInputElement;
    addInput.type = "text";
    addInput.placeholder = "群号或 QQ 号";
    addInput.inputMode = "numeric";
    addInput.style.maxWidth = "150px";
    const addKind = el("select") as HTMLSelectElement;
    for (const [v, t] of [
      ["group", "群"],
      ["private", "私聊"],
    ] as [string, string][]) {
      const o = el("option", t) as HTMLOptionElement;
      o.value = v;
      addKind.append(o);
    }
    const addBtn = el("button", "加上") as HTMLButtonElement;
    addBtn.type = "button";
    addBtn.onclick = () => {
      const id = addInput.value.replace(/\D/g, "");
      if (!id) {
        notice("群号/QQ 号只能是数字");
        return;
      }
      const key = addKind.value + ":" + id;
      if (!extra.some((e) => e.key === key) && !savedTargets.includes(key))
        extra = [...extra, labelOf(key)];
      picked = [...new Set([...picked, key])];
      addInput.value = "";
      render(host);
    };
    addRow.append(addKind, addInput, addBtn);
    target.append(addRow);

    target.append(el("p", "@ 谁", "subtle"));
    const atRow = el("div", "", "pack-item");
    const atInput = el("input") as HTMLInputElement;
    atInput.type = "text";
    atInput.value = at;
    atInput.placeholder = "QQ 号，留空就不 @";
    atInput.inputMode = "numeric";
    atInput.oninput = () => {
      at = atInput.value.replace(/\D/g, "");
      atInput.value = at;
    };
    atRow.append(el("span", "QQ"), atInput);
    target.append(atRow);
    target.append(el("p", "只有发到群才有效；私聊不需要 @。", "subtle"));

    // 静音：一键停掉，不用去改文件或杀进程
    target.append(el("p", "临时停一下", "subtle"));
    const muteRow = el("label", "", "pack-item");
    const muteCb = el("input") as HTMLInputElement;
    muteCb.type = "checkbox";
    muteCb.checked = muted;
    muteCb.onchange = () => {
      muted = muteCb.checked;
    };
    muteRow.append(muteCb, el("span", "先别发播报"), el("small", "入队但不发", "subtle"));
    target.append(muteRow);

    // 攒着不发（用户 m15077）：平时不刷群，被 @ 问到再一口气总结
    const holdRow = el("label", "", "pack-item");
    const holdCb = el("input") as HTMLInputElement;
    holdCb.type = "checkbox";
    holdCb.checked = hold;
    holdCb.onchange = () => {
      hold = holdCb.checked;
    };
    holdRow.append(
      holdCb,
      el("span", "攒着，等问再说"),
      el("small", "不主动刷群；有人 @ 她问情况时一口气讲", "subtle"),
    );
    target.append(holdRow);

    const row = el("div", "", "confirm-row");
    const btn = el("button", "", "primary") as HTMLButtonElement;
    btn.type = "button";
    btn.textContent = "保存播报设置";
    btn.onclick = async () => {
      btn.disabled = true;
      if (await save()) {
        // 保存成功后重新拉一遍世界快照再重绘，否则「当前：」显示的还是旧值。
        // 注意：不再 open() —— 嵌在设置面板里时那会把设置顶掉。
        await deps.reload?.();
        reset();
        render(host);
      }
      btn.disabled = false;
    };
    row.append(btn);
    target.append(row);
  }

  function reset() {
    const cur = current();
    picked = Array.isArray(cur.targets) ? [...cur.targets] : [];
    // 已经落盘的目标不用再当「临时加的」留着
    extra = extra.filter((e) => !picked.includes(e.key));
    at = String(cur.at || "");
    muted = cur.muted === true;
    hold = cur.hold === true;
  }

  return {
    // 独立面板（旧的「播报」按钮走这里）
    open() {
      reset();
      open("播报设置");
      // 状态行由 render() 画（nowText 是唯一出处），这里不再重复 append
      render(body);
    },
    // 整段挂进别的面板（设置里那一块）
    mount(target: HTMLElement) {
      reset();
      render(target);
    },
  };
}
