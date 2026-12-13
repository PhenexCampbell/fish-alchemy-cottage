import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
export const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
export function config() {
  let c = {};
  try {
    // 记事本/写字板在 Windows 上保存 JSON 会带 UTF-8 BOM，JSON.parse 会直接
    // 报「Unexpected token」。别人拿到共享包第一件事就是改配置文件，
    // 这里先把 BOM 去掉，别让一个看不见的字符把服务卡死。
    const raw = fs.readFileSync(path.join(ROOT, "config.local.json"), "utf8");
    c = JSON.parse(raw.replace(/^\uFEFF/, ""));
  } catch (e) {
    if (e.code !== "ENOENT") throw Error("本机配置格式错误");
  }
  // 默认值要和 config.example.json / `npm run setup` 生成的端口一致（3103）。
  // 以前这里写 3203，导致「没跑 setup 直接 npm run core」起在 3203，
  // 而启动脚本按配置去等 3103 —— 端口对不上。生产实例仍由 config.local.json 覆盖。
  return {
    port: 3103,
    host: "127.0.0.1",
    allowedOrigins: [
      "http://127.0.0.1:3103",
      "http://127.0.0.1:3102",
      "http://localhost:3102",
      "http://127.0.0.1:5174",
    ],
    ...c,
  };
}
