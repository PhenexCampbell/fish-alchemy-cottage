// 面板通用布局：上半钉住、下半自己滚。
//
// 2026-11-10 用户 m02274「配方学习页，你真就一个页面都没改」之后定的做法：
//   之前每个面板都在顶栏上写 position:sticky，但 sticky 只能把内容钉住，
//   滚动条始终属于 #panelBody 那一整列 —— 于是从第一行到最底下都是同一根条。
//   要真的「上部不滚、下部滚」，必须把 #panelBody 变成 flex 列，拆成两个子块。
//
// 用法：面板画完之后调一次。headSelector 匹配的是【开头连续的一段】子元素
// （遇到第一个不匹配的就停），所以可以写成 ".gold-line, .market-line, p.subtle"
// 把金币行 + 行情行 + 那句说明一起钉住，后面的卡片列表自然留在滚动区。
//
// open() 每次都会 replaceChildren，所以这里不需要自己清理。

export function splitPanelScroll(body: HTMLElement, headSelector: string) {
  const host = body.closest("dialog")?.querySelector("#panelBody") as HTMLElement | null;
  if (!host) return;
  // 已经拆过就别再拆（同一帧里可能被调用两次）。
  if (body.children[0]?.classList.contains("stick-fixed")) return;

  const fixed = document.createElement("div");
  fixed.className = "stick-fixed";
  const scroll = document.createElement("div");
  scroll.className = "stick-scroll";

  const rest: Element[] = [];
  let stopped = false;
  for (const node of Array.from(body.children)) {
    if (!stopped && node.matches(headSelector)) fixed.append(node);
    else {
      stopped = true;
      rest.push(node);
    }
  }
  // 头部一个都没匹配上：说明这页不是这个套路，别硬拆。
  if (!fixed.children.length) return;

  for (const node of rest) scroll.append(node);
  body.append(fixed, scroll);
  host.classList.add("stick-mode");
}
