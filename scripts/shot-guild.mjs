// 截图工具：打开本地 3203、进城区点「委托板」、滚到「日常」并整屏截图。
// 用法：先起无头 Edge（--headless=new --remote-debugging-port=9333），再 node scripts/shot-guild.mjs 出图到 _shots\。
import { writeFileSync, mkdirSync } from "node:fs";

const PORT = Number(process.env.CDP_PORT || 9333);
const OUT = process.argv[2] || "E:\\Other\\alchemy-cottage\\_shots\\日常委托-2026-12-21.png";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === "page");
if (!page) throw new Error("没有可用的页面 target");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => {
  ws.onopen = res;
  ws.onerror = rej;
});
let seq = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
};
const send = (method, params = {}) =>
  new Promise((res) => {
    const id = ++seq;
    pending.set(id, res);
    ws.send(JSON.stringify({ id, method, params }));
  });
const evalJs = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  return r.result?.result?.value ?? JSON.stringify(r.result?.exceptionDetails || null);
};

await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: "http://127.0.0.1:3203/" });
await sleep(7000);
await evalJs(`document.getElementById('sceneCity')?.click()`);
await sleep(1500);
const clicked = await evalJs(`(() => {
  const spot = [...document.querySelectorAll('button.hotspot')].find(e => /委托板/.test(e.textContent||''));
  if (!spot) return 'no-spot';
  spot.click();
  return 'ok';
})()`);
console.log("open:", clicked);
await sleep(2000);
const scrolled = await evalJs(`(() => {
  const h = [...document.querySelectorAll('#guild *')].find(e => e.children.length === 0 && (e.textContent||'').trim() === '日常');
  if (!h) return 'no-heading';
  h.scrollIntoView({ block: 'start' });
  return 'ok';
})()`);
console.log("scroll:", scrolled);
await sleep(700);
const shot = await send("Page.captureScreenshot", { format: "png" });
mkdirSync(OUT.replace(/[\\/][^\\/]+$/, ""), { recursive: true });
writeFileSync(OUT, Buffer.from(shot.result.data, "base64"));
console.log("saved:", OUT);
ws.close();
