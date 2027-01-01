// 播报卡片：把游戏里的关键节点画成一张 720×960 的图，交给适配层发到群里。
//
// 用户 m06948（原话）：
//   「每天接到接到任务就发消息给我，截图显示任务是什么，然后出门到地点后显示到达的地点的截图，
//     如果发生战斗，要显示战斗结果，胜利是胜利CG，脚踩在怪物身上，高举法杖或者剑，失败就是失败CG，
//     然后显示掉落物品，和采集物品 / 回去后开始炼金，成功失败都发个CG，然后售卖和任务完成都给个提示」
//
// 所以这里只负责「把数据画成图 + 写一句人话」，发不发、发给谁由 bridge-adapter 决定。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
// 文案里要出现的中文名一律从静态表查，不能只看「当前箱子/货架里还有什么」——
// 素材炼掉了、成品卖掉了，那一刻快照里就查不到名字，播报会直接露出内部 id
// （实测漏出过 "grain1" 和「成品」这种）。
import { material, recipe, qualityOf } from "./src/core/alchemy.mjs";

const require = createRequire(import.meta.url);
const sharp = require("sharp");

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const ASSETS = path.join(ROOT, "public", "assets");
const OUT_DIR = path.join(ROOT, "state", "bulletin");

const W = 720;
const H = 960;
const PAD = 48;
const ROW_H = 96;
const ROWS_TOP = 262;
const MAX_ROWS = 7;

const CREAM = "#f4e6cf";
const INK = "#5a4632";
const ACCENT = "#8a5a34";
const SOFT = "#a08b74";

function asset(name) {
  const p = path.join(ASSETS, name);
  return fs.existsSync(p) ? p : null;
}

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// SVG 里没有自动换行，长句自己截一下（超了就省略号，别把版式撑破）
function cut(s, n) {
  const t = String(s ?? "");
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
}

function buildSvg({ title, subtitle, items, footer }) {
  const rows = items.slice(0, MAX_ROWS).map((it, i) => {
    const y = ROWS_TOP + i * ROW_H;
    const note = it.note
      ? `<text x="${PAD + 92}" y="${y + 66}" font-family="Microsoft YaHei, SimHei, sans-serif" font-size="22" fill="${SOFT}">${esc(cut(it.note, 26))}</text>`
      : "";
    return `<text x="${PAD + 92}" y="${y + 34}" font-family="Microsoft YaHei, SimHei, sans-serif" font-size="30" fill="${INK}">${esc(cut(it.label, 16))}</text>${note}`;
  });
  return `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${W}" height="${H}" fill="${CREAM}"/>
  <rect x="0" y="0" width="${W}" height="8" fill="${ACCENT}" opacity="0.5"/>
  <text x="${PAD}" y="104" font-family="Microsoft YaHei, SimHei, sans-serif" font-size="46" fill="${INK}">${esc(cut(title, 14))}</text>
  <text x="${PAD}" y="164" font-family="Microsoft YaHei, SimHei, sans-serif" font-size="26" fill="${SOFT}">${esc(cut(subtitle, 24))}</text>
  <line x1="${PAD}" y1="200" x2="${W - PAD}" y2="200" stroke="${ACCENT}" stroke-opacity="0.25" stroke-width="2"/>
  ${rows.join("\n  ")}
  <text x="${PAD}" y="${H - 48}" font-family="Microsoft YaHei, SimHei, sans-serif" font-size="24" fill="${SOFT}">${esc(cut(footer, 28))}</text>
</svg>`;
}

async function renderCard({ key, title, subtitle = "", items = [], footer = "" }) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const out = path.join(OUT_DIR, `${key}.png`);
  let img = sharp(Buffer.from(buildSvg({ title, subtitle, items, footer })));
  const comps = [];
  for (let i = 0; i < Math.min(items.length, MAX_ROWS); i++) {
    const icon = items[i].icon;
    if (!icon || !fs.existsSync(icon)) continue;
    const buf = await sharp(icon)
      .resize(72, 72, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    comps.push({ input: buf, left: PAD, top: ROWS_TOP + i * ROW_H });
  }
  if (comps.length) img = img.composite(comps);
  await img.png().toFile(out);
  return out;
}

const materialIcon = (id) => asset(`mat-${id}.webp`);
const goodIcon = (recipeId) => asset(`good-${recipeId}.webp`);
const placeIcon = (id) => asset(`place-${id}.webp`);

function findTrip(snap, tripId) {
  const w = snap?.world || {};
  return [
    w.travel?.current,
    ...(w.travel?.pending || []),
    ...(w.travel?.history || []),
  ].find((t) => t?.id === tripId) || null;
}

// 素材中文名：先看箱子里那份（带数量/图标），查不到再退回静态表 ——
// 采集回来的料可能当场就被炼掉了，那时箱子为空但名字仍然要知道。
function materialLabel(snap, id) {
  const m = (snap?.public?.workshop?.materials || []).find((x) => x.id === id);
  if (m?.label) return m.label;
  return material(id)?.[1] || id;
}
// 配方/成品中文名：同理，先快照后静态表。
function recipeLabel(snap, id) {
  const g = (snap?.public?.workshop?.goods || []).find((x) => x.recipeId === id);
  if (g?.label) return g.label;
  return recipe(id)?.[1] || id;
}

/**
 * 生成一条播报。
 * @returns {Promise<{text: string, image?: string, key: string}>}
 */
export async function buildBulletin(stage, data = {}, snap = {}) {
  const ws = snap?.public?.workshop || {};
  const w = snap?.world || {};

  if (stage === "daily") {
    const list = ws.commissions || [];
    const items = list.map((c) => ({
      icon: goodIcon(c.recipeId),
      label: c.label,
      note: c.claimed ? `报酬 ${c.reward} · 已交` : `报酬 ${c.reward}`,
    }));
    if (ws.weekly) {
      items.push({
        icon: goodIcon(ws.weekly.recipeId),
        label: `${ws.weekly.label}（周委托）`,
        note: `要 ${ws.weekly.need} 件 · 优良以上 · 报酬 ${ws.weekly.reward}`,
      });
    }
    const names = list.map((c) => `「${c.label}」`).join("、") || "没有";
    const text =
      `今天商会的委托下来了：${names}。` +
      (ws.weekly ? `\n周委托是「${ws.weekly.label}」，要交 ${ws.weekly.need} 件、品质得优良以上。` : "") +
      `\n我先去准备材料，做出来送到柜台结钱。`;
    const image = await renderCard({
      key: `daily-${data.day || ""}`,
      title: "今日委托",
      subtitle: `商会 ${list.length} 单${ws.weekly ? " · 冒险者公会 1 单" : ""}`,
      items,
      footer: "做出来递到柜台就能结钱",
    });
    return { text, image, key: "daily" };
  }

  if (stage === "depart") {
    const trip = findTrip(snap, data.tripId);
    const place = trip?.place || {};
    const intent = trip?.intent || data.intent || {};
    const mins = trip ? Math.round((trip.returnAt - trip.departedAt) / 60000) : 0;
    const text = `我出门了，去${place.label || "外面"}${intent.wish ? "，" + intent.wish : ""}。${mins ? `大概 ${mins} 分钟后回来。` : ""}`;
    return { text, key: "depart" };
  }

  // 到达地点：用户 m06948 要的「到达地点的截图」——用地点预览图，立刻能发，
  // 不用等画那张行程照片（那张是回来时配的）。
  if (stage === "arrive") {
    const trip = findTrip(snap, data.tripId);
    const place = trip?.place || {};
    const intent = trip?.intent || {};
    const text = `到${place.label || "地方"}了${intent.wish ? "，" + intent.wish : ""}。`;
    return {
      text,
      image: placeIcon(place.id),
      key: "arrive",
    };
  }

  if (stage === "battle") {
    const won = data.outcome !== "lost" && !/lost/i.test(String(data.outcome || ""));
    const trip = findTrip(snap, data.tripId);
    const where = trip?.place?.label || "外面";
    const foe = data.enemy || data.label || "怪物";
    const text = won
      ? `在${where}撞见${foe}，打赢了！多带了点东西回来。`
      : `在${where}被${foe}放倒了……带回来的丢了一半。`;
    return {
      text,
      image: asset(won ? "win-v1.webp" : "defeat-v1.webp"),
      key: "battle",
    };
  }

  if (stage === "loot") {
    const trip = findTrip(snap, data.tripId);
    const gathered = (trip?.gathered || data.gathered || []).filter(Boolean);
    const items = gathered.slice(0, MAX_ROWS).map((id) => ({
      icon: materialIcon(id),
      label: materialLabel(snap, id),
      note: "采集",
    }));
    const names = gathered.map((id) => materialLabel(snap, id));
    const text = names.length
      ? `从${trip?.place?.label || "外面"}回来了，带回来：${names.join("、")}。`
      : `从${trip?.place?.label || "外面"}回来了，这回没捡到什么。`;
    const image = await renderCard({
      key: `loot-${data.tripId || ""}`,
      title: "回来啦",
      subtitle: trip?.place?.label || "外面",
      items: items.length
        ? items
        : [{ icon: null, label: "什么都没捡到", note: "下次换个地方试试" }],
      footer: "收进储物箱了",
    });
    return { text, image, key: "loot" };
  }

  if (stage === "brew") {
    const ok = data.quality && data.quality !== "fail";
    const good = (ws.goods || []).find((g) => g.uid === data.uid);
    // 名字优先取快照里的成品，其次取静态配方表（成品会被卖掉，那时快照里就没有了）
    const trimmed = good?.label || data.label || recipeLabel(snap, data.recipeId);
    const label = trimmed || "成品";
    // 品质要中文（「普通」不是 "plain"）
    const qLabel =
      good?.qualityLabel ||
      qualityOf(Number(data.score ?? 0))?.label ||
      (ok ? "" : "不明产物");
    const text = ok
      ? `炼了一锅「${label}」，${qLabel}${data.score != null ? `（${data.score} 分）` : ""}，放展示架上了。`
      : `手滑了，锅炸了……这锅出来的是「${label}」，只能当不明产物处理。`;
    return {
      text,
      image: asset(ok ? "brew-ok-v1.webp" : "boom-fish-v1.webp"),
      key: "brew",
    };
  }

  if (stage === "claim") {
    const hist = (ws.claimHistory || [])[0] || {};
    const label = hist.label || data.label || "委托品";
    const weekly = hist.weekly || data.weekly;
    // 2026-11-09 m12050：委托会额外搭一份采集地拿不到的素材，播报里要说出来
    const bonus = data.bonusLabel || hist.bonusLabel || "";
    // 用户 m04863：第一单还搭一件成品（原来搭的是图纸）
    const good = data.bonusGoodLabel || hist.bonusGoodLabel || "";
    const tail = [bonus ? `另外搭了一份「${bonus}」` : "", good ? `还给了一件成品「${good}」` : ""]
      .filter(Boolean)
      .join("，");
    return {
      text: `把${weekly ? "周委托" : "今天的委托"}「${label}」交到柜台了，拿到 ${data.reward ?? hist.reward ?? 0} 金币${tail ? `，${tail}` : ""}。`,
      key: "claim",
    };
  }

  if (stage === "sell") {
    const label = data.label || "成品";
    const paid = data.price ?? 0;
    return {
      text: `「${label}」卖出去了，到手 ${paid} 金币。`,
      key: "sell",
    };
  }

  // 打工（用户 m14499 第 2 条 A）：配一张她在工匠街抱箱子干活的立绘。
  if (stage === "job") {
    const label = data.label || "城里";
    const pay = data.pay ?? 0;
    return {
      text: `在${label}干了两个钟头，手都酸了，拿到 ${pay} 金币。`,
      image: asset("job-v1.webp"),
      key: "job",
    };
  }

  if (stage === "title") {
    return {
      text: data.quote ? `✨ 获得新称号「${data.titleName}」——${data.quote}` : `✨ 意外之喜：我解锁了新称号「${data.titleName}」！`,
      image: null,
      key: "title",
    };
  }

  return { text: "", key: stage };
}
