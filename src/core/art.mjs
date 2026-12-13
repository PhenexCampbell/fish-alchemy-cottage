// 采集点有没有画插画（用户 m04420 第 3 条）。
//
// 背景：2026-11-16 的一批五/六阶采集点（虚空织机、世界树根、龙脊峰……）只配了
// 坐标和掉落，`place-<id>.webp` 一张都没画。区域图上照样画着 pin，点进去详情页
// 左半边是破图 —— 用户原话「采集点不显示没配置的 Lv6 点，都没配置但是显示了」。
//
// 这里只管「有没有图」这一个事实，别把「没配 loot/nightScene」也混进来：
// 那些字段缺了掉落仍然算得出来（`lootTableOf` 会按 LOOT_PROFILE 摊平），
// 真正让人看着像坏掉的是插画。
//
// 结果缓存住：world 快照一次要问 70 多个 id，每次 statSync 没必要，
// 而图片是构建产物，跑着的进程里不会中途多出来（真加了图重启一下就好）。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ASSET_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "public",
  "assets",
);

const cache = new Map();

export function placeArtPath(id) {
  return path.join(ASSET_DIR, `place-${id}.webp`);
}

export function hasPlaceArt(id) {
  const key = String(id || "");
  if (!key) return false;
  if (cache.has(key)) return cache.get(key);
  let ok = false;
  try {
    ok = fs.statSync(placeArtPath(key)).size > 0;
  } catch {
    ok = false;
  }
  cache.set(key, ok);
  return ok;
}

// 测试/脚本换了 assets 目录时清一下（探针不重启进程也能看到新图）。
export function clearPlaceArtCache() {
  cache.clear();
}
