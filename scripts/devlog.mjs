// 更新说明的小工具（2026-12-01 用户 m03682）：
//   「看看有没有你给鱼鱼的留言或者写更新说明的地方，比如你修正了 bug 之后鱼鱼能够查到你修了」
//
// 这是「我 → 她」那条通道的写入口。她那边用 qq_cottage_devlog 读。
//
// ⚠️ 走 HTTP 而不是直接开 world.db：服务在跑的时候直接 Store(DB) 会 "database is locked"。
//    这里用 /internal/devlog/* 那几个内部接口（和桥接同一条路，鉴权头 x-game-adapter）。
//
// 用法（在 game 目录下跑）：
//   node scripts/devlog.mjs list                 看最近 20 条
//   node scripts/devlog.mjs add --title "..." [--text "..."] [--kind fix|add|change|note] [--feedback fb:xxx] [--id dl:xxx]
//   node scripts/devlog.mjs seed                 把 docs/更新说明.json 里的多条一次性写进去（幂等，按 id）
//
// 为什么是 json 文件而不是一条条 add：一次改动常常是一串相关的说明，
// 分开敲 5 次命令容易漏；seed 走 id 幂等，重复跑不会多出条目。
import path from "node:path";
import fs from "node:fs";

const ROOT = path.resolve(import.meta.dirname, "..");
const SEED = path.join(ROOT, "docs", "更新说明.json");

const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "config.local.json"), "utf8"));
const BASE = `http://127.0.0.1:${cfg.port || 3203}`;
const SECRET = String(cfg.adapterSecret || "");

async function call(route, body = {}) {
  const r = await fetch(`${BASE}/internal/devlog/${route}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-game-adapter": SECRET },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const text = await r.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw Error(`${route} 返回的不是 JSON（HTTP ${r.status}）：${text.slice(0, 200)}`);
  }
  if (!data.ok) throw Error(data.error || `${route} 失败`);
  return data;
}

function arg(name, fallback = "") {
  const i = process.argv.indexOf("--" + name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const cmd = (process.argv[2] || "list").toLowerCase();

try {
  if (cmd === "list") {
    const d = await call("list", { limit: Number(arg("limit", "20")) });
    console.log(`共 ${d.items.length} 条，未读 ${d.unread} 条（未读是「她还没看过」）\n`);
    for (const it of d.items) {
      // 2026-12-02：原来用 toISOString 打的是 UTC，比北京时间少 8 小时，看着像「凌晨改的」。
  const when = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(new Date(it.at))
    .replace(/\//g, "-");
      console.log(`${it.seen ? " " : "●"} ${when} [${it.kindLabel}] ${it.title}`);
      if (it.text) console.log(`    ${it.text}`);
      if (it.feedback) console.log(`    ↳ 来自她提的 ${it.feedback}`);
      console.log(`    id: ${it.id}`);
    }
  } else if (cmd === "add") {
    const d = await call("add", {
      id: arg("id"),
      kind: arg("kind", "fix"),
      title: arg("title"),
      text: arg("text"),
      feedback: arg("feedback"),
    });
    console.log(d.created ? `写进去了：${d.item.title}（${d.item.id}）` : `已存在，没重复写：${d.item.title}（${d.item.id}）`);
  } else if (cmd === "seed") {
    if (!fs.existsSync(SEED)) throw Error(`没找到 ${SEED}`);
    const list = JSON.parse(fs.readFileSync(SEED, "utf8"));
    if (!Array.isArray(list)) throw Error("更新说明.json 应该是一个数组");
    let made = 0,
      kept = 0;
    for (const one of list) {
      const d = await call("add", one);
      if (d.created) made++;
      else kept++;
    }
    const after = await call("list", { limit: 1 });
    console.log(`新写 ${made} 条，已存在跳过 ${kept} 条，未读共 ${after.unread} 条`);
  } else if (cmd === "seen") {
    const ids = process.argv.includes("--all") ? null : [arg("id")];
    const d = await call("seen", { ids });
    console.log(`标了 ${d.marked} 条已读`);
  } else {
    console.log("用法: node scripts/devlog.mjs [list|add|seed|seen] …（详见文件头）");
  }
} catch (e) {
  console.error(`失败：${e.message}`);
  console.error("（服务没起来的话先起 3203；直接开 world.db 会 database is locked，所以这里走 HTTP）");
  process.exit(1);
}
