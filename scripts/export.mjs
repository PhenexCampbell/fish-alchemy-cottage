import fs from "node:fs/promises";
import path from "node:path";
import { ROOT } from "../src/config.mjs";

// 导出白名单（2026-11-12 打包共享给其他 DSH 时整理）
// files/dirs 相对 game/；parentFiles 是仓库根目录那一层（启动脚本 + 共享说明）。
const PARENT = path.dirname(ROOT);
const files = [
  "README.md",
  "CHANGELOG.md", // 版本更新说明，发版必须跟着走
  "DEPLOYMENT_AGENT.md",
  "LICENSE",
  "package.json",
  "package-lock.json",
  "config.example.json",
  "tsconfig.json",
  "vite.config.ts",
  "index.html",
  "wrangler.jsonc",
  "start-game.bat",
  ".gitignore",
  // 适配层与播报正文生成 —— 它们在 game/ 根目录，以前漏在名单外，
  // 照旧脚本打包会缺这两块，别人收到就跑不成 QQ 联动。
  "bridge-adapter.mjs",
  "bulletin.mjs",
];
const dirs = ["src", "scripts", "tests", "adapters", "deploy", "docs", "public"];

// state/ 整个不导出（存档/照片/日志），但这两份是**内容真值**不是存档：
// 天赋树和技能树的排版/名字/说明，是我一格一格摆出来的，没有它们别人拿到的
// 是代码里现算的默认排布，长得跟这边不一样（2026-12-01 打包验收实测：
// 缺这两个文件时 tests/talents-order.test.mjs 有 3 条红）。
// 只带 layout（已生效的），不带 *-drafts.json（编辑中间态，且很大）。
const stateFiles = ["skilltree-layout.json", "talents-layout.json"];

// scripts/ 里混着大量一次性排查脚本（_probe_* / _p_* / _mk_* / _q_* …）。
// 逐个黑名单容易漏，改成白名单 —— 新增脚本记得加进这里。
const SCRIPTS_KEEP = new Set([
  "_gen_skillbook.mjs", // 生成 src/core/skillbook.mjs，是构建链的一环
  "apply-content.mjs",
  "apply-map.mjs",
  "apply-skilltree.mjs",
  "apply-talents.mjs",
  "backup.mjs",
  "build-pages.mjs",
  "compress.mjs",
  "devlog.mjs", // 写「给鱼鱼看的更新说明」（2026-12-01 用户 m03682）
  "doctor.mjs",
  "ensure-running.ps1",
  "gen-content-models.mjs", // 模型 A/B/C/E 批量内容生成器（产出 src/core/gencontent-data.mjs）
  "gen-pool-filler.mjs", // 模型 F：采集点怪池补齐生成器（产出 src/core/poolfiller-data.mjs）
  "gen-city-stories.mjs", // v2.3.0：21 城专属剧情链与纪念摆件生成器
  "gen-recipes-t3ps.mjs", // v2.3.0：T3 药剂与卷轴生成器
  "gen-recipes-t34gc.mjs", // v2.3.0：T3/T4 装备与摆件生成器
  "slice-icon-batch.mjs", // v2.3.0：2x2 拼版切 128 图标工具
  "export-home-actions.mjs",
  "export-reading-contribution.mjs",
  "export.mjs",
  "make-legacy-baseline.mjs",
  "migrate.mjs",
  "patch-image-plugin.mjs",
  "prepare-assets.mjs",
  "prepare-click-reactions.mjs",
  "prepare-daily-assets.mjs",
  "prepare-home-actions.mjs",
  "resume-drawing.mjs",
  "setup.mjs",
  "sprite-sheet.mjs",
  "stage-bridge.mjs",
  "check-map-sync.mjs", // 只读核对各编辑器草稿 vs 游戏运行时热区是否一致
]);

// 历史备份（*.bak / *.bak5 / *-bak-20261110-1545 / *.broken-* / *.orig）一律不带。
const JUNK = /(\.bak($|[._\d-])|\.broken[-.]|\.orig$|-bak-\d|__pycache__|\/\.DS_Store$)/i;

// src/_oldcore/ 是拆分前的整份旧核心（43 个 .mjs + 30 个历史备份），
// 2026-12-13 设定集拆出去时顺手核对过：没有任何运行代码 import 它，
// 只有本地一次性探针脚本（_probe_*.mjs）会读。它不该跟着发布包走。
const SKIP_DIRS = [path.join("src", "_oldcore")];

const parentFiles = [
  "start-alchemy.ps1",
  "start-alchemy-adapter.ps1",
  "启动炼金工房.cmd",
  "共享说明.md",
];

// 运行数据/垃圾，一律不导出。命中就直接报错，避免"以为是干净包"。
const BANNED =
  /\.(db|db-wal|db-shm|img|log|7z|zip|pth|onnx|pt|safetensors)$|config\.local|cookie|token$|backup/i;

// 个人/环境信息扫描：谁的 QQ、谁的群、谁的机器路径，一个都不许进包。
// 号码本身用字符码拼出来 —— 否则这个脚本被打进包时，扫描目标就跟着泄露出去了。
const s = (...codes) => String.fromCharCode(...codes);
// 公开的 GitHub 账号名（仓库地址里那段），同样用字符码拼，避免自曝。
const GH_OWNER = s(80, 104, 101, 110, 101, 120, 67, 97, 109, 112, 98, 101, 108, 108);
const PERSONAL = [
  new RegExp(s(51, 53, 50, 53, 49, 49, 57, 56, 55, 57)), // 主人 QQ
  new RegExp(s(51, 57, 49, 54, 54, 57, 57, 55, 50, 55)), // 机器人 QQ
  new RegExp(s(53, 53, 49, 55, 51, 52, 57, 57, 48)), // 群号
  new RegExp(s(55, 56, 51, 48, 51, 48, 57, 54, 49)),
  new RegExp(s(54, 50, 53, 50, 57, 53, 53, 50, 49)),
  new RegExp(s(80, 104, 101, 110, 101, 120), "i"), // 本机用户名
  new RegExp(s(68, 101, 101, 112, 83, 101, 101, 107, 87, 111, 114, 107, 115, 112, 97, 99, 101)),
  new RegExp("[A-Z]:" + "[\\\\/]+" + "Us" + "ers" + "[\\\\/]", "i"), // 本机用户目录绝对路径
  /(?:sk-[A-Za-z0-9_-]{25,}|gh[pousr]_[A-Za-z0-9_]{30,}|ngrok-free\.dev)/,
];

const stamp = Date.now();
const dest = path.join(ROOT, "release", "alchemy-cottage-" + stamp);
await fs.mkdir(dest, { recursive: true });
const exported = [];

async function copy(source, relative) {
  relative = relative.replaceAll("\\", "/");
  if (path.basename(relative) === "XIAOHEIHE_POST.md") return;
  if (JUNK.test(relative)) return;
  // 整目录跳过（src/_oldcore 这类）
  for (const skip of SKIP_DIRS) {
    const s = skip.replaceAll("\\", "/");
    if (relative === s || relative.startsWith(s + "/")) return;
  }
  const s = await fs.stat(source);
  if (s.isDirectory()) {
    for (const e of await fs.readdir(source))
      await copy(path.join(source, e), path.join(relative, e));
    return;
  }
  // scripts/ 只放行白名单里的正式脚本；public/ 只剔除 junk（上面的 JUNK 已处理）。
  if (relative.startsWith("scripts/") && !SCRIPTS_KEEP.has(path.basename(relative)))
    return;
  // scripts/backup.mjs 名字里有 "backup" 但它是备份工具本身，必须带上。
  if (BANNED.test(relative) && relative !== "scripts/backup.mjs")
    throw Error("禁止导出运行数据：" + relative);
  const b = await fs.readFile(source);
  if (/\.(mjs|ts|json|jsonc|md|html|css|txt|ps1|bat|cmd)$/.test(relative)) {
    let text = b.toString("utf8");
    // package.json 里的仓库地址是公开的 GitHub 账号名，与本机用户名同前缀，扫描会误伤。
    // 只放行这一个公开 handle（字符码拼出来，免得本脚本自己又被打进包时泄露目标），其它照旧。
    if (relative === "package.json") text = text.replaceAll(GH_OWNER, "<github-owner>");
    for (const re of PERSONAL)
      if (re.test(text))
        throw Error("隐私扫描未通过（命中 " + re.source + "）：" + relative);
  }
  const target = path.join(dest, relative);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, b);
  exported.push(relative);
}

for (const file of files) await copy(path.join(ROOT, file), file);
for (const dir of dirs) await copy(path.join(ROOT, dir), dir);
for (const file of stateFiles) {
  try {
    await copy(path.join(ROOT, "state", file), path.join("state", file));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
    console.warn("跳过（state 里没有）：" + file);
  }
}
for (const file of parentFiles) {
  try {
    await copy(path.join(PARENT, file), file);
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
    console.warn("跳过（根目录没有）：" + file);
  }
}

await fs.writeFile(
  path.join(dest, "RELEASE-FILES.json"),
  JSON.stringify(exported.sort(), null, 2),
);
console.log(
  JSON.stringify(
    {
      exported: true,
      files: exported.length,
      directory: dest,
      excluded: [
        "state (存档/照片/日志)",
        "config.local.json (密钥与本人 QQ)",
        "node_modules",
        "dist",
        "shots / _backup / backups",
        "无头浏览器 profile (_edge-*)",
        "历史探针脚本 (probe-*.mjs / _p_*.mjs / _mk_*.mjs)",
        "对点调试截图 (_chk-*.png / _zz-*.png / ...)",
      ],
    },
    null,
    2,
  ),
);

