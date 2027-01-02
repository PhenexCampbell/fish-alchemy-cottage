// 萨林居民立绘组件：供设施详情页、室内面板（公会/集市/铁匠铺）与居民对话页共用。
export type NpcDeps = {
  open: (title: string) => number;
  body: HTMLElement;
  command: (type: string, args: any, button?: HTMLButtonElement) => Promise<boolean>;
  notice: (text: string) => void;
  world: () => any;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = "", cls = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

export function portraitSrcOf(npc: any): string {
  return npc?.portrait || `/assets/npc-${String(npc?.id || "").replace(/^npc_/, "")}.webp`;
}

export function npcPortraitImg(npc: any, cls = ""): HTMLImageElement {
  const img = el("img", "", ("npc-portrait " + cls).trim()) as HTMLImageElement;
  img.alt = npc?.name || "居民";
  img.loading = "eager";
  img.decoding = "sync";
  img.draggable = false;
  img.src = portraitSrcOf(npc);
  img.onerror = () => {
    img.onerror = null;
    const span = el("span", (npc?.name || "邻").slice(0, 1), ("npc-portrait-fallback " + cls).trim());
    img.replaceWith(span);
  };
  return img;
}

function latestTalkOf(world: any, npcId: string, npcName: string): any {
  const talks = Object.values(world()?.city?.districts?.npcTalks || {}).filter((t: any) => t?.npcId ? t.npcId === npcId : t?.name === npcName) as any[];
  return talks.sort((a, b) => (b.at || 0) - (a.at || 0))[0] || null;
}

export function showNpcDialog(npcId: string, deps: NpcDeps, onBack?: () => void) {
  const { open, body, command, world, notice } = deps;
  open("正在打招呼…");
  body.append(el("p", "…", "subtle"));
  void (async () => {
    let text = "";
    try {
      const r = await (await fetch("/api/room-action", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ command: { type: "city_npc_talk", args: { npcId }, requestId: "npcd-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7) } }),
      })).json();
      if (r.ok && Array.isArray(r.appliedEvents)) {
        const talkEv = [...r.appliedEvents].reverse().find((e: any) => e.type === "city_npc_talk");
        if (talkEv?.data?.text) text = String(talkEv.data.text);
      }
    } catch {}
    if (!text) await command("city_npc_talk", { npcId });
    const allNpcs = (world()?.city?.districts?.zones || []).flatMap((z: any) => z.npcs || []);
    const npc = allNpcs.find((n: any) => n.id === npcId) || { id: npcId, name: "萨林居民", role: "街坊" };
    const recent = latestTalkOf(world, npc.id, npc.name);
    void notice;
    open(`${npc.name} · ${npc.role || "萨林居民"}`);
    (body.closest("dialog") as HTMLDialogElement | null)?.classList.add("place-detail-mode");
    const wrap = el("div", "", "npc-dialog");
    const left = el("div", "", "npc-dialog-left");
    left.append(npcPortraitImg(npc, "npc-portrait-xl"), el("strong", npc.name, "npc-dialog-name"), el("small", npc.alias ? `${npc.alias} · ${npc.role || ""}` : (npc.role || ""), "subtle"));
    const right = el("div", "", "npc-dialog-right");
    right.append(el("p", npc.desc || "", "place-desc"), el("blockquote", text || recent?.text || "她朝你点了点头。", "npc-line"));
    const row = el("div", "", "confirm-row");
    const again = el("button", "再聊聊", "primary") as HTMLButtonElement;
    again.onclick = () => showNpcDialog(npcId, deps, onBack);
    const back = el("button", "返回") as HTMLButtonElement;
    back.onclick = () => { if (onBack) onBack(); else (body.closest("dialog") as HTMLDialogElement | null)?.close(); };
    row.append(again, back);
    right.append(row);
    wrap.append(left, right);
    body.append(wrap);
  })();
}

/** 紧凑横向立绘条（适合嵌在室内面板顶部：头像 + 名字 + 气泡 + 聊天按钮） */
export function mountNpcStrip(
  host: HTMLElement,
  opts: { placeIds?: string[]; npcIds?: string[]; title?: string },
  deps: NpcDeps,
) {
  const { command, world } = deps;
  const dd = world()?.city?.districts;
  if (!dd?.zones || (world()?.city?.id !== "salin")) return null;
  const all = dd.zones.flatMap((z: any) => z.npcs || []);
  const list = all.filter((n: any) =>
    (opts.npcIds && opts.npcIds.includes(n.id)) || (opts.placeIds && opts.placeIds.includes(n.placeId)),
  );
  if (!list.length) return null;
  const sec = el("section", "", "npc-strip");
  sec.append(el("h3", opts.title || `这里的街坊（${list.length}）`, "npc-strip-title"));
  const row = el("div", "", "npc-strip-row");
  for (const npc of list) {
    const card = el("div", "", "npc-strip-card");
    card.dataset.npc = npc.id;
    const av = el("div", "", "npc-strip-avatar");
    av.append(npcPortraitImg(npc, "npc-strip-img"));
    const col = el("div", "", "npc-strip-info");
    col.append(el("strong", `${npc.focus ? "✦ " : ""}${npc.name}`), el("small", npc.alias ? `${npc.alias} · ${npc.role || ""}` : (npc.role || ""), "npc-role"));
    const bubble = el("p", "想找谁聊聊就点他。", "npc-bubble");
    const btns = el("div", "", "npc-strip-btns");
    const chat = el("button", "聊聊") as HTMLButtonElement;
    chat.type = "button";
    chat.onclick = async () => {
      chat.disabled = true;
      let text = "";
      try {
        const r = await (await fetch("/api/room-action", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ command: { type: "city_npc_talk", args: { npcId: npc.id }, requestId: "npcs-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7) } }),
        })).json();
        if (r.ok && Array.isArray(r.appliedEvents)) {
          const talkEv = [...r.appliedEvents].reverse().find((e: any) => e.type === "city_npc_talk");
          if (talkEv?.data?.text) text = String(talkEv.data.text);
        }
      } catch {}
      if (!text) await command("city_npc_talk", { npcId: npc.id }, chat);
      chat.disabled = false;
      const recent = latestTalkOf(world, npc.id, npc.name);
      bubble.textContent = text || recent?.text ? `「${text || recent?.text}」` : "她朝你笑了笑。";
    };
    const look = el("button", "细看") as HTMLButtonElement;
    look.type = "button";
    look.onclick = () => showNpcDialog(npc.id, deps);
    btns.append(chat, look);
    col.append(bubble, btns);
    card.append(av, col);
    row.append(card);
  }
  sec.append(row);
  host.prepend(sec);
  return sec;
}
