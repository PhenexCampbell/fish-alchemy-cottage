// 通用 2×2 豆包拼版切图工具：切 4 格（内缩 9% 去格缝），第 4 格（右下）额外裁底去水印（KEEP=0.897），
// 输出 128×128 webp 到 public/assets/ 与 dist/assets/。
// 用法：node scripts/slice-icon-batch.mjs <拼版png路径> file1.webp file2.webp file3.webp file4.webp
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";

const [src, ...files] = process.argv.slice(2).filter(Boolean);
if (!src || !fs.existsSync(src) || !files.length) {
  console.error("用法: node scripts/slice-icon-batch.mjs <png> <out1.webp> ... (最多4个)");
  process.exit(1);
}
const meta = await sharp(src).metadata();
const W = meta.width, H = meta.height;
const cw = W / 2, chh = H / 2;
const coords = [[0, 0], [1, 0], [0, 1], [1, 1]];
const out = [];
for (let k = 0; k < Math.min(4, files.length); k++) {
  const file = files[k];
  const [cx, cy] = coords[k];
  const IN = 0.09;
  // 第 4 格底部再多裁掉约 10%（2×2 拼版右下角水印）
  const bottomExtra = k === 3 ? 0.09 : 0;
  const left = Math.round(cx * cw + cw * IN);
  const top = Math.round(cy * chh + chh * IN);
  const width = Math.round(cw * (1 - IN * 2));
  const height = Math.round(chh * (1 - IN * 2 - bottomExtra));
  const buf = await sharp(src)
    .extract({ left, top, width, height })
    .resize(128, 128, { fit: "fill", kernel: "lanczos3" })
    .webp({ quality: 92 })
    .toBuffer();
  for (const dir of ["public/assets", "dist/assets"]) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, file), buf);
  }
  out.push(file);
}
console.log("written:", out.join(", "));
