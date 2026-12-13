// 「发到群里」的前端入口（用户 m2841：「加个在群里面发装备，地区图的功能
// 比如采集点技能说明等等」）。
//
// 单独一个模块是为了不用把它从 main.ts 一路串进每个面板的 deps ——
// 面板里只要 import { sendShowcase } 就能用，跟 api() 走同一条 /api/room-* 通道。
//
// 这里**只排队**：真正拼卡片/取原图/发到 QQ 的是 bridge-adapter 的 showcase 分支，
// 所以点击之后界面只说「已经排上了」，不假装已经发出去。
type Kind = "good" | "recipe" | "skill" | "material" | "place" | "facility" | "map";

export async function sendShowcase(
  kind: Kind,
  id: string,
  notice: (text: string) => void,
  button?: HTMLButtonElement,
): Promise<boolean> {
  if (!id) {
    notice("这一件还发不了。");
    return false;
  }
  if (button) {
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
  }
  try {
    const r = await fetch("/api/room-showcase", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind, id }),
      signal: AbortSignal.timeout(16000),
    });
    const v = await r.json().catch(() => ({}));
    if (!r.ok || !v.ok) throw Error(v.error || "没排上，稍后再试。");
    notice(`已经排到播报里了，过一会儿群里就能看到「${v.title || "它"}」。`);
    return true;
  } catch (e) {
    notice((e as Error).message);
    return false;
  } finally {
    if (button) {
      button.disabled = false;
      button.removeAttribute("aria-busy");
    }
  }
}
