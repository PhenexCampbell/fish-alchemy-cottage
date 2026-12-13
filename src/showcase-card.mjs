// 「发到群里」的卡片渲染（用户 m2841：群里发装备 / 地区图 / 技能说明）。
// 用 sharp 拼 SVG → PNG，图标单独叠上去，避免把 128×128 的 webp 转 base64 塞进 SVG。
// 只做「一件东西一张卡」；地区图/采集点那种直接发原图 + 文字，不走这里。
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";

const FONT = "Microsoft YaHei, Noto Sans SC, SimHei, sans-serif";

// 粗估宽度：全角按 1em、半角按 0.55em。够用来折行，不需要精确。
function textWidth(s, size) {
  let w = 0;
  for (const ch of s) w += /[\x00-\xff]/.test(ch) ? size * 0.55 : size;
  return w;
}

function wrap(text, size, maxW, maxLines) {
  const out = [];
  let line = "";
  for (const ch of String(text || "")) {
    if (ch === "\n") {
      out.push(line);
      line = "";
      continue;
    }
    if (textWidth(line + ch, size) > maxW) {
      out.push(line);
      line = ch;
    } else line += ch;
  }
  if (line) out.push(line);
  if (out.length > maxLines) {
    const cut = out.slice(0, maxLines);
    let last = cut[maxLines - 1];
    while (last && textWidth(last + "…", size) > maxW) last = last.slice(0, -1);
    cut[maxLines - 1] = last + "…";
    return cut;
  }
  return out;
}

const esc = (s) =>
  String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

/**
 * @param {{title:string,subtitle?:string,effect?:string,desc?:string,icon?:string}} item
 * @param {string} root 项目根（找 /assets 下的图标）
 * @returns {Promise<Buffer>} PNG
 */
export async function renderShowcaseCard(item, root) {
  const W = 760;
  const PAD = 40;
  const hasIcon = !!item.icon;
  const iconSize = 108;
  const textX = hasIcon ? PAD + iconSize + 26 : PAD;
  const textW = W - textX - PAD;

  const titleLines = wrap(item.title || "", 34, textW, 2);
  const subLines = wrap(item.subtitle || "", 19, textW, 2);
  const effLines = wrap(item.effect || "", 22, W - PAD * 2, 3);
  const descLines = wrap(item.desc || "", 18, W - PAD * 2, 4);

  let y = PAD + 30;
  const parts = [];
  for (const line of titleLines) {
    parts.push(
      `<text x="${textX}" y="${y}" font-family="${FONT}" font-size="34" font-weight="600" fill="#3b2f24">${esc(line)}</text>`,
    );
    y += 44;
  }
  y += 2;
  for (const line of subLines) {
    parts.push(
      `<text x="${textX}" y="${y}" font-family="${FONT}" font-size="19" fill="#8a7a64">${esc(line)}</text>`,
    );
    y += 28;
  }
  // 图标和标题顶端对齐；没有图标时这一块从标题下方接着排
  const iconTop = PAD + 6;
  const bodyTop = Math.max(y + 16, hasIcon ? iconTop + iconSize + 20 : y + 16);
  let by = bodyTop;
  for (const line of effLines) {
    parts.push(
      `<text x="${PAD}" y="${by}" font-family="${FONT}" font-size="22" fill="#4b6a3a">${esc(line)}</text>`,
    );
    by += 32;
  }
  if (effLines.length) by += 8;
  for (const line of descLines) {
    parts.push(
      `<text x="${PAD}" y="${by}" font-family="${FONT}" font-size="18" fill="#6a5c48">${esc(line)}</text>`,
    );
    by += 27;
  }
  const H = Math.max(220, by + PAD - 12);

  const svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <rect width="100%" height="100%" fill="#fbf6ee"/>
  <rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="18" fill="none" stroke="#d8c9b0" stroke-width="2"/>
  ${parts.join("\n  ")}
</svg>`;

  const base = sharp(Buffer.from(svg)).png();
  if (!hasIcon) return base.toBuffer();

  const iconPath = path.join(root, "public", String(item.icon).replace(/^\//, ""));
  if (!fs.existsSync(iconPath)) return base.toBuffer();
  try {
    const icon = await sharp(iconPath)
      .resize(iconSize, iconSize, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    return await base
      .composite([{ input: icon, left: PAD, top: iconTop }])
      .png()
      .toBuffer();
  } catch {
    return base.toBuffer();
  }
}
