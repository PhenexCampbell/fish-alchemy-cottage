// 校长室（2026-12-26 用户 m02307）：「记得设计四叶草装备的任务，校长室需要特殊设计，
// 因为涉及到任务这些还有学分兑换(这个你设计一下，学校的委托额外学分报酬，可以到校长室兑换，
// 比如玛拉利亚的装备3.5阶大概40-50级)」。
//
// 这里只负责「点开之后看到什么」：学分余额 + 兑换单（3.5 阶学园制式装备）+ 校长室能接的三条线。
// 数据全部来自 world.workshop（creditShop / credits / questLines），前端不自己算。
import { splitPanelScroll } from "./panel-layout";

type Deps = {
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
function image(src: string, alt = "") {
  const img = el("img");
  img.src = src;
  img.alt = alt;
  img.loading = "lazy";
  img.draggable = false;
  return img;
}
// 2026-12-28 v2：多条件段（备料 / 积分门槛 / 开锅）逐项写成一行「月见草 1/3」。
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

export function createPrincipalUI(deps: Deps) {
  const { open, body, command, notice, world } = deps;

  function refresh() {
    const w = world();
    if (!w?.workshop) {
      notice("校长室还在整理文件，稍等一会儿。");
      return;
    }
    open("校长办公室 · 菲娜校长");
    body.append(
      el(
        "p",
        "桌上摊着待批的委托、学籍册和一小盒学分券。玛拉利亚一带的每日委托会多记一份学分，攒够了可以在这儿换成学园制式的装备。",
        "subtle",
      ),
    );

    // 学分余额
    const line = el("div", "", "gold-line");
    line.append(
      el("span", "学分"),
      el("strong", String(w.workshop.credits || 0)),
      el("small", `（累计获得 ${Number(w.workshop.creditsEarned) || 0}）`, "subtle"),
    );
    body.append(line);

    // 学校委托：列出学园公会今天的委托（每日 + 每周）
    const comms: any[] = (w.workshop.commissions || []).filter((c: any) => !c.claimed);
    const wk = w.workshop.weekly;
    body.append(el("h3", "学校的委托 · 额外学分", "principal-head"));
    body.append(
      el(
        "p",
        "玛拉利亚一带的委托多给学分：第一单 3 分、第二单 2 分、第三单 1 分，交了就在账上。周委托要到学园公会交，学分只在每日委托另算。",
        "subtle",
      ),
    );
    if (!comms.length) body.append(el("p", "今天的委托都交过了，明天再来。", "subtle"));
    for (const c of comms) {
      const row = el("div", "", "slot-row");
      const info = el("div", "", "slot-body");
      info.append(el("div", `第 ${Number(c.index) + 1} 单 · ${c.label || c.recipeId}`));
      const credit = [3, 2, 1][Number(c.index)] || 0;
      const bits = [`报酬 ${c.reward} 金币`, credit ? `另给 ${credit} 学分` : ""].filter(Boolean);
      info.append(el("small", bits.join(" · "), "subtle"));
      row.append(info);
      body.append(row);
    }

    // 四叶草 / 学园线（2026-12-26 用户 m02307）：校长室特殊设计的两条线 —— 接取 + 逐阶段交付 + 学分。
    // 复用服务端 questPanel() 算好的阶段（能不能交、还差几件都在 why 里），只呈现不重算。
    const chains: any[] = Array.isArray(w.workshop.principalChains) ? w.workshop.principalChains : [];
    if (chains.length) {
      body.append(el("h3", "校长室的任务 · 四叶草之路", "principal-head"));
      body.append(
        el(
          "p",
          "老师傅的活计由校长办公室转交：先打素坯，再赋色。按制成记录结算，不会吞你的装备。",
          "subtle",
        ),
      );
      for (const line of chains) {
        const box = el("div", "", "quest-line principal-quest");
        const head = el("div", "", "quest-line-head");
        head.append(el("strong", line.name));
        head.append(el("em", `${line.doneCount}/${line.totalCount}`, "quest-line-got"));
        if (line.allDone) head.append(el("em", "走完了", "market-tag cold"));
        box.append(head);
        if (line.desc) box.append(el("p", line.desc, "subtle"));
        if (!line.accepted) {
          if (!line.canAccept) {
            box.append(el("p", line.why || "还接不了。", "subtle quest-locked"));
          } else {
            const b = el("button", "向校长接下这条线", "primary") as HTMLButtonElement;
            b.type = "button";
            b.onclick = async () => {
              b.disabled = true;
              if (await command("quest_accept", { chainId: line.id }, b)) {
                notice(`接下了「${line.name}」。`);
                refresh();
              } else b.disabled = false;
            };
            box.append(b);
          }
        }
        for (const st of line.stages) {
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
          if (st.current && st.ready && line.accepted) {
            const b = el("button", st.consumesGoods ? "交货" : "记录并领奖", "primary") as HTMLButtonElement;
            b.type = "button";
            b.onclick = async () => {
              b.disabled = true;
              if (await command("quest_turnin", { chainId: line.id }, b)) {
                notice(`完成了「${st.title}」，拿到 ${st.reward?.gold || 0} 金币${st.reward?.credits ? ` · ${st.reward.credits} 学分` : ""}。`);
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

    // 学分兑换单
    body.append(el("h3", "学分兑换", "principal-head"));
    const shop: any[] = Array.isArray(w.workshop.creditShop) ? w.workshop.creditShop : [];
    if (!shop.length) body.append(el("p", "兑换单还是空的。", "subtle"));
    for (const it of shop) {
      const card = el("div", "", "slot-row principal-credit-row");
      const thumb = image(it.icon, it.label);
      thumb.className = "slot-thumb";
      const info = el("div", "", "slot-body");
      info.append(el("div", it.kind === "recipe" ? `${it.label} · 配方` : it.label));
      if (it.kind === "recipe") {
        info.append(el("small", `学一张配方（学会就永久会用） · ${it.limitText || ""} · 本周已兑 ${it.used || 0}/1`, "subtle"));
      } else {
        info.append(el("small", `Lv.40 可用 · 3.5 阶 · ${it.limitText || ""}${it.bought ? "（已兑过）" : ""}`, "subtle"));
      }
      if (it.effectText) info.append(el("small", it.effectText, "subtle"));
      const soldOut = it.soldOut || it.known;
      const b = el(
        "button",
        it.known ? "已学会" : soldOut ? "已兑完" : `${it.price} 学分`,
        it.canBuy ? "primary" : "",
      ) as HTMLButtonElement;
      b.type = "button";
      b.disabled = !it.canBuy;
      if (!it.affordable) b.title = "学分不够";
      b.onclick = async () => {
        b.disabled = true;
        if (await command("credit_redeem", { id: it.id }, b)) {
          notice(it.kind === "recipe" ? `用 ${it.price} 学分换到了「${it.label}」的配方，已经学会。` : `用 ${it.price} 学分换了「${it.label}」，已经放进储物箱。`);
          refresh();
        } else b.disabled = false;
      };
      card.append(thumb, info, b);
      body.append(card);
    }
    splitPanelScroll(body, ".gold-line");
  }

  return { show() { refresh(); }, refresh };
}
