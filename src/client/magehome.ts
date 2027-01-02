// 云港「魔导工房」（原系泊塔，2027-01-02 用户 m03680）专属面板。
// 不是普通旅社、也不能直接设为家：要走完「魔导工房的产权」6 段任务链，
// 最后一段支付 10 万金币买下后，这里才开放「设为家」。
import { splitPanelScroll } from "./panel-layout";

type Deps = {
  open: (title: string) => void;
  body: HTMLElement;
  command: (type: string, args: any, button?: HTMLButtonElement) => Promise<boolean>;
  notice: (text: string) => void;
  world: () => any;
  setHome: () => void;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = "", cls = "") {
  const n = document.createElement(tag);
  n.textContent = text;
  if (cls) n.className = cls;
  return n;
}

export function createMageHomeUI(deps: Deps) {
  const { open, body, command, notice, world, setHome } = deps;

  function refresh() {
    const w = world();
    open("魔导工房 · 卡拉米尔云港");
    const lines: any[] = w?.workshop?.mageHomeChains || [];
    const line = lines.find((l) => l.id === "magehome") || null;
    const owned = !!(line?.allDone || (w?.workshop?.tasks?.done?.magehome));
    const homeCity = w?.region?.home || "salin";
    const isMyHome = owned && homeCity === "skyport";
    const alchemyLv = Number(w?.levels?.alchemy?.level || 1);

    // 顶部：插画 + 状态卡
    const hero = el("div", "", "mh-hero");
    const img = el("img", "", "mh-art") as HTMLImageElement;
    img.src = "/assets/city-skyport-magehome.webp";
    img.alt = "魔导工房（原系泊塔）";
    img.onerror = () => { img.onerror = null; img.src = "/assets/city-skyport-inside-small.webp"; };
    hero.append(img);
    const card = el("div", "", "mh-status");
    card.append(el("h3", owned ? "产权已在你名下 · 魔导工房" : "系泊塔旧工坊 · 待出售", "mh-title"));
    card.append(
      el("p", "最高那座系泊塔的底层原来是一间魔导工坊，后来空了下来，门楣上还挂着港务局的出售牌。要做成自己的家，得先替港务局把旧工坊的一摊事办妥，最后付清十万金币买下房契。", "subtle mh-desc"),
      el("p", `当前手头金币：${Number(w?.workshop?.gold || 0).toLocaleString()} · 炼金等级：Lv.${alchemyLv}`, "mh-meta"),
    );
    if (owned) {
      const b = el("button", isMyHome ? "这里就是当前激活的家" : "把魔导工房设为家（带房间 / 工房 / 后院）", "primary mh-home-btn") as HTMLButtonElement;
      b.type = "button";
      b.disabled = isMyHome;
      b.onclick = async () => {
        b.disabled = true;
        const ok = await command("set_home", { city: "skyport" }, b);
        if (ok) { notice("搬进了云港魔导工房！这里现在是你的家（含房间、工房和后院）。"); refresh(); }
        else b.disabled = false;
      };
      card.append(b);
    } else {
      card.append(el("p", "尚未取得房契，暂时不能设为家（与马纳利亚学园宿舍直接入住不同，这里必须做任务并购买）。", "mh-locked-tip"));
    }
    body.append(hero, card);

    body.append(el("h3", "前置任务：魔导工房的产权", "principal-head"));
    body.append(el("p", "在这条线里完成的每一阶段都会发金币奖励帮你攒房款；只有最后一段真正付掉 10 万金币。", "subtle"));

    if (!line) {
      body.append(el("p", "任务数据还没载入，稍等片刻再打开。", "subtle"));
      return;
    }

    if (!line.accepted) {
      if (!line.canAccept) {
        body.append(el("p", line.why || "暂时还不能接。", "subtle quest-locked"));
      } else {
        const b = el("button", "接下产权委托（开始筹备买下魔导工房）", "primary") as HTMLButtonElement;
        b.type = "button";
        b.onclick = async () => {
          b.disabled = true;
          if (await command("quest_accept", { chainId: line.id }, b)) {
            notice("接下了「魔导工房的产权」，按阶段一步步来吧。");
            refresh();
          } else b.disabled = false;
        };
        body.append(b);
      }
    }

    for (const st of line.stages || []) {
      const row = el("div", "", "quest-stage" + (st.done ? " is-done" : st.current ? " is-current" : ""));
      const info = el("div", "", "slot-body");
      info.append(el("div", st.done ? `✓ ${st.title}` : st.title));
      const prev: any[] = Array.isArray(st.previewConditions) ? st.previewConditions : [];
      const bits: string[] = [];
      if (st.minAlchemyLevel) bits.push(`炼金等级 ≥ Lv.${st.minAlchemyLevel}`);
      if (!st.current || !Array.isArray(st.conditions) || !st.conditions.length) {
        for (const pc of prev) {
          if (pc.kindTag === "crafted") bits.push(pc.label ? `炼成 ${pc.label} ×${pc.need}（保留成品）` : `制成 ${pc.need} 件`);
          else if (pc.label) bits.push(`${pc.label} ×${pc.need}`);
        }
      } else {
        for (const c of st.conditions) {
          bits.push(`${c.label || "进度"} ${Number(c.progress || 0).toLocaleString()}/${Number(c.need || 1).toLocaleString()}${c.ok ? " ✓" : ""}`);
        }
      }
      if (st.payGold) bits.push(`本段交时扣款 ¥${Number(st.payGold).toLocaleString()}`);
      if (bits.length) info.append(el("small", bits.join(" · "), "subtle"));
      if (st.reward?.label) info.append(el("small", `奖励 ${st.reward.label}`, "subtle"));
      if (st.current && st.hint) info.append(el("small", st.hint, "subtle"));
      if (st.current && !st.ready && st.why) info.append(el("small", st.why, "subtle"));
      row.append(info);
      if (st.current && st.ready && line.accepted) {
        const b = el("button", st.payGold ? `付 ${Number(st.payGold).toLocaleString()} 金币买下` : "交付这一段", "primary") as HTMLButtonElement;
        b.type = "button";
        b.onclick = async () => {
          b.disabled = true;
          if (await command("quest_turnin", { chainId: line.id }, b)) {
            notice(st.payGold ? "房款付清！魔导工房的房契到手了，现在可以点上方「设为家」。" : `完成了「${st.title}」。`);
            refresh();
          } else b.disabled = false;
        };
        row.append(b);
      }
      body.append(row);
    }
    void setHome;
    splitPanelScroll(body, ".mh-hero, .mh-status, .principal-head");
  }

  return { show: refresh };
}
