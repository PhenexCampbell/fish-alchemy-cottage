// 空港船坞（2026-12-28 用户拍板 1A/2A/3A/4A/5A/6A/7B/8A）：浮空群岛的主线「云海造船」。
//
// 这里只负责「点开之后看到什么」：船坞工票余额 + 船坞线（接取 / 逐阶段交付）+ 工票兑换（料包）+ 港里的委托。
// 数据全部来自 world.workshop（shipyardChains / dockShop / dockTickets / commissions），前端不自己算。
import { splitPanelScroll } from "./panel-layout";

type Deps = {
  open: (title: string) => void;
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
function image(src: string, alt = "") {
  const img = el("img");
  img.src = src;
  img.alt = alt;
  img.loading = "lazy";
  img.draggable = false;
  return img;
}
// 2026-12-28 v2：多条件段（备料 / 积分门槛 / 开锅）逐项写成一行。
function stageConditions(st: any): string[] {
  const cs: any[] = Array.isArray(st?.conditions) ? st.conditions : [];
  return cs.map((c: any) => {
    const mark = c.ok ? " ✓" : "";
    if (c.kind === "crafted") {
      return c.label ? `开锅：${c.label} ${c.progress}/${c.need}${mark}` : `制成 ${c.progress}/${c.need} 件（保留成品）${mark}`;
    }
    return `${c.label || "进度"} ${c.progress}/${c.need}${mark}`;
  });
}

export function createShipyardUI(deps: Deps) {
  const { open, body, command, notice, world } = deps;

  function refresh() {
    const w = world();
    if (!w?.workshop) {
      notice("船坞还在上工，稍等一会儿。");
      return;
    }
    open("空港船坞 · 老匠");
    body.append(
      el(
        "p",
        "系泊塔下那间老木屋，墙上钉着八张画了一半的图纸。浮空群岛各城的每日委托会多记一份「船坞工票」，「云海造船」每做完一件也另给几张——攒够了，在这儿换成浮空群岛采不到的料。",
        "subtle",
      ),
    );

    // 船坞工票余额
    const line = el("div", "", "gold-line");
    line.append(
      el("span", "船坞工票"),
      el("strong", String(w.workshop.dockTickets || 0)),
      el("small", `（累计获得 ${Number(w.workshop.dockTicketsEarned) || 0}）`, "subtle"),
    );
    body.append(line);

    // 港里的委托：今天还没交的每日委托（浮空七城每单多给 3/2/1 张工票）
    const comms: any[] = (w.workshop.commissions || []).filter(
      (c: any) => !c.claimed && Number(c.dockTickets) > 0,
    );
    if (comms.length) {
      body.append(el("h3", "港里的委托 · 额外船坞工票", "principal-head"));
      body.append(
        el(
          "p",
          "浮空群岛各城的每日委托多给船坞工票：第一单 3 张、第二单 2 张、第三单 1 张，交了就在账上。周委托不另算。",
          "subtle",
        ),
      );
      for (const c of comms) {
        const row = el("div", "", "slot-row");
        const info = el("div", "", "slot-body");
        info.append(el("div", `第 ${Number(c.index) + 1} 单 · ${c.label || c.recipeId}`));
        const bits = [`报酬 ${c.reward} 金币`, `另给 ${c.dockTickets} 张工票`].filter(Boolean);
        info.append(el("small", bits.join(" · "), "subtle"));
        row.append(info);
        body.append(row);
      }
    }

    // 船坞线：云海造船（复用服务端 questPanel() 算好的阶段，只呈现不重算）
    const chains: any[] = Array.isArray(w.workshop.shipyardChains) ? w.workshop.shipyardChains : [];
    if (chains.length) {
      body.append(el("h3", "船坞的任务 · 云海造船", "principal-head"));
      body.append(
        el(
          "p",
          "八张图纸，每一张对应船上的一个部位。炼一件，老匠就把下一张给你；按制成记录结算，不会吞你的成品。",
          "subtle",
        ),
      );
      for (const line2 of chains) {
        const box = el("div", "", "quest-line principal-quest");
        const head = el("div", "", "quest-line-head");
        head.append(el("strong", line2.name));
        head.append(el("em", `${line2.doneCount}/${line2.totalCount}`, "quest-line-got"));
        if (line2.allDone) head.append(el("em", "走完了", "market-tag cold"));
        box.append(head);
        if (line2.desc) box.append(el("p", line2.desc, "subtle"));
        if (!line2.accepted) {
          if (!line2.canAccept) {
            box.append(el("p", line2.why || "还接不了。", "subtle quest-locked"));
          } else {
            const b = el("button", "向老匠接下这条线", "primary") as HTMLButtonElement;
            b.type = "button";
            b.onclick = async () => {
              b.disabled = true;
              if (await command("quest_accept", { chainId: line2.id }, b)) {
                notice(`接下了「${line2.name}」。`);
                refresh();
              } else b.disabled = false;
            };
            box.append(b);
          }
        }
        for (const st of line2.stages) {
          const row = el("div", "", "quest-stage" + (st.done ? " is-done" : st.current ? " is-current" : ""));
          const info = el("div", "", "slot-body");
          info.append(el("div", st.done ? `✓ ${st.title}` : st.title));
          const conds = stageConditions(st);
          if (conds.length) {
            for (const t of conds) info.append(el("small", t, "subtle"));
            if (st.minAlchemyLevel) info.append(el("small", `炼金等级 ≥ Lv.${st.minAlchemyLevel} 才开这一段（你现在 Lv.${Number(w.levels?.alchemy?.level) || 0}）`, "subtle"));
          } else {
            const bits: string[] = [];
            const prev: any[] = Array.isArray(st.previewConditions) ? st.previewConditions : [];
            if (st.minAlchemyLevel) bits.push(`炼金等级 ≥ Lv.${st.minAlchemyLevel}`);
            for (const pc of prev) {
              if (pc.kindTag === "goods") bits.push(pc.label ? `${pc.label} ${pc.need} 件` : `交 ${pc.need} 件`);
              else if (pc.kindTag === "crafted") bits.push(pc.label ? `炼成 ${pc.label} ×${pc.need}（保留成品）` : `制成 ${pc.need} 件`);
              else if (pc.label) bits.push(`${pc.label} ×${pc.need}`);
            }
            if (!prev.length) {
              if (st.consumesGoods) bits.push(st.needDistinct ? `交 ${st.needCount || 1} 件不重样` : `交 ${st.needCount || 1} 件`);
              else if (st.needLabel) bits.push(`${st.needLabel} 0/${st.needCount || 1}`);
              else if (!bits.length) bits.push(`制成 ${st.progress || 0}/${st.needCount || 1} 件（保留成品）`);
            }
            info.append(el("small", bits.join(" · "), "subtle"));
          }
          if (st.reward?.label) info.append(el("small", `奖励 ${st.reward.label}`, "subtle"));
          else if (st.reward?.gold) info.append(el("small", `奖励 ${st.reward.gold} 金币`, "subtle"));
          if (st.current && st.hint) info.append(el("small", st.hint, "subtle"));
          if (st.current && !st.ready && st.why) info.append(el("small", st.why, "subtle"));
          row.append(info);
          if (st.current && st.ready && line2.accepted) {
            const b = el("button", st.consumesGoods ? "交货" : "记录并领奖", "primary") as HTMLButtonElement;
            b.type = "button";
            b.onclick = async () => {
              b.disabled = true;
              if (await command("quest_turnin", { chainId: line2.id }, b)) {
                notice(
                  `完成了「${st.title}」，拿到 ${st.reward?.gold || 0} 金币${st.reward?.dockTickets ? ` · ${st.reward.dockTickets} 张船坞工票` : ""}。`,
                );
                refresh();
              } else b.disabled = false;
            };
            row.append(b);
          }
          box.append(row);
        }
        body.append(box);
      }
    }

    // 船坞工票兑换
    body.append(el("h3", "船坞工票兑换", "principal-head"));
    body.append(
      el(
        "p",
        "四样料包（浮空群岛采不到、八件飞艇部件又离不开的料）不限兑次数；另有三张云海药水配方，每张每天限兑一张。",
        "subtle",
      ),
    );
    const shop: any[] = Array.isArray(w.workshop.dockShop) ? w.workshop.dockShop : [];
    if (!shop.length) body.append(el("p", "兑换单还是空的。", "subtle"));
    for (const it of shop) {
      const card = el("div", "", "slot-row principal-credit-row");
      const thumb = image(it.icon, it.label);
      thumb.className = "slot-thumb";
      const info = el("div", "", "slot-body");
      info.append(el("div", it.kind === "recipe" ? `${it.label}` : it.label));
      if (it.kind === "recipe") {
        info.append(el("small", `学一张配方（学会就永久会用） · ${it.limitText || ""} · 今天已兑 ${it.used || 0}/1`, "subtle"));
      } else {
        const give = (it.contents || []).map((c: any) => `${c.label} ×${c.count}`).join("、");
        info.append(el("small", `内含：${give} · 已兑 ${it.bought || 0} 包`, "subtle"));
      }
      if (it.desc) info.append(el("small", it.desc, "subtle"));
      if (it.effectText) info.append(el("small", it.effectText, "subtle"));
      const soldOut = it.soldOut || it.known;
      const b = el(
        "button",
        it.known ? "已学会" : soldOut ? "已兑完" : `${it.price} 工票`,
        it.canBuy ? "primary" : "",
      ) as HTMLButtonElement;
      b.type = "button";
      b.disabled = !it.canBuy;
      if (!it.affordable) b.title = "船坞工票不够";
      b.onclick = async () => {
        b.disabled = true;
        if (await command("dock_redeem", { id: it.id }, b)) {
          notice(it.kind === "recipe" ? `用 ${it.price} 张工票换到了「${it.label}」的配方，已经学会。` : `用 ${it.price} 张船坞工票换了「${it.label}」，已经放进储物箱。`);
          refresh();
        } else b.disabled = false;
      };
      card.append(thumb, info, b);
      body.append(card);
    }
    // 上半（简介 + 工票余额）钉住，下面（委托 / 任务阶段 / 兑换单）自己滚。
    splitPanelScroll(body, "p.subtle, .gold-line");
  }

  return { show() { refresh(); }, refresh };
}
