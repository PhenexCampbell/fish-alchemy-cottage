// 「发到群里」的内容整理（用户 m2841：「加个在群里面发装备，地区图的功能比如采集点
// 技能说明等等」）。
//
// 这里只负责**从世界快照里挑出一件东西、整理成一段能发的文字 + 一张卡片的字段**，
// 不碰图片渲染（那是 src/showcase-card.mjs）也不碰发送（那是 bridge-adapter.mjs）。
// 放在 core 里是因为它只读快照、不依赖 sharp，能被探针单独 import 来验。

const no = (s) => String(s == null ? "" : s).trim();

// 卡片里每行别太长：微信/QQ 里一张图横过来看很累，三行以内最舒服。
function clip(s, n = 90) {
  const t = no(s).replace(/\s+/g, " ");
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
}

function findGood(w, id) {
  return (w?.workshop?.goods || []).find((g) => g.uid === id || g.recipeId === id) || null;
}
function findRecipe(w, id) {
  return (w?.workshop?.recipes || []).find((r) => r.id === id) || null;
}
function findSkill(w, id) {
  return (w?.workshop?.skills || []).find((s) => s.id === id) || null;
}
function findMaterial(w, id) {
  return (w?.workshop?.codex || []).find((m) => m.id === id) || null;
}
function findPlace(w, id) {
  return (w?.gather?.places || []).find((p) => p.id === id) || null;
}
function findFacility(w, id) {
  return (w?.city?.places || []).find((p) => p.id === id) || null;
}
function findArea(w, cityId) {
  for (const n of w?.region?.nations || [])
    for (const c of n.cities || []) if (c.id === cityId && c.area) return { city: c, area: c.area };
  return null;
}

// 返回 { title, subtitle, effect, desc, icon, image, caption }，
// 缺图片时只有文字（sendText 那条路径）。
export function showcaseFor(w, kind, id) {
  const k = no(kind);
  const key = no(id);

  if (k === "good") {
    const g = findGood(w, key);
    if (!g) return null;
    const r = findRecipe(w, g.recipeId);
    return {
      title: g.label,
      subtitle: [
        g.category === "gear" ? "装备" : "成品",
        g.qualityLabel,
        r?.tierLabel,
        `值 ${g.value}`,
      ]
        .filter(Boolean)
        .join(" · "),
      effect: clip(g.effectText || "", 80),
      desc: clip(g.desc, 110),
      icon: g.icon || "",
      image: "",
      caption: `${g.label}｜${g.qualityLabel || ""}${r?.tierLabel ? " · " + r.tierLabel : ""}${
        g.effectText ? "\n" + g.effectText : ""
      }`,
    };
  }

  if (k === "recipe") {
    const r = findRecipe(w, key);
    if (!r) return null;
    const slots = (r.slotInfo || [])
      .map((s) => `${s.want}×${s.need}`)
      .join(" + ");
    return {
      title: r.label,
      subtitle: ["配方", r.tierLabel, `值 ${r.base}`].filter(Boolean).join(" · "),
      effect: clip(r.effectText || "", 80),
      desc: clip(slots ? `材料：${slots}。${r.desc || ""}` : r.desc, 110),
      icon: r.icon || "",
      image: "",
      caption: `${r.label}｜配方 · ${r.tierLabel || ""}${
        r.effectText ? "\n" + r.effectText : ""
      }`,
    };
  }

  if (k === "skill") {
    const s = findSkill(w, key);
    if (!s) return null;
    // 2026-11-13 m00440 之后 workshop.skills 是全量表（带 owned），
    // 所以分享卡片要能区分「已学会 / 还没学会 / 靠装备临时有」。
    const state = s.owned
      ? "已学会"
      : s.source === "gear"
        ? "靠装备，卸下就没"
        : "还没学会";
    return {
      title: s.label,
      subtitle: [s.catLabel, s.tierLabel, state].filter(Boolean).join(" · "),
      effect: clip(s.effectText, 80),
      desc: clip(s.desc, 110),
      icon: s.icon || "",
      image: "",
      caption: `${s.label}｜${s.catLabel || "技能"} · ${state}\n${s.effectText || ""}`,
    };
  }

  if (k === "material") {
    const m = findMaterial(w, key);
    if (!m) return null;
    return {
      title: m.label,
      subtitle: [`${m.tier} 阶`, (m.tags || []).join(" · "), `值 ${m.value}`].filter(Boolean).join(" · "),
      effect: m.count ? `箱子里有 ${m.count} 个` : m.found ? "捡到过" : "还没捡到过",
      desc: clip(m.desc, 110),
      icon: m.icon || "",
      image: "",
      caption: `${m.label}｜${m.tier} 阶${(m.tags || []).length ? " · " + m.tags.join(" · ") : ""}`,
    };
  }

  if (k === "place") {
    const p = findPlace(w, key);
    if (!p) return null;
    const mats = (p.materials || []).slice(0, 10).map((m) => m.label).join("、");
    return {
      title: p.label,
      subtitle: [
        p.actionLabel || "采集",
        `${p.min}~${p.max} 分钟`,
        p.nightOnly ? "夜里才去得成" : "",
        (p.enemies || []).length ? `可能碰上 ${p.enemies.length} 种怪` : "没什么危险",
      ]
        .filter(Boolean)
        .join(" · "),
      effect: mats ? `能带回：${mats}` : "",
      desc: clip(p.desc, 110),
      icon: "",
      image: p.image || "",
      caption: `${p.label}｜${p.actionLabel || "采集"} · ${p.min}~${p.max} 分钟${
        mats ? "\n能带回：" + mats : ""
      }`,
    };
  }

  if (k === "facility") {
    const f = findFacility(w, key);
    if (!f) return null;
    const city = w?.city || {};
    return {
      title: f.label,
      subtitle: [city.name, city.kingdom].filter(Boolean).join(" · "),
      effect: f.enter ? "可以走进去" : "城里逛逛",
      desc: clip(f.desc, 140),
      icon: "",
      image: `/assets/${f.img || `city-${city.id || ""}-${f.id}.webp`}`,
      caption: `${f.label}｜${city.name || ""}${f.desc ? "\n" + f.desc : ""}`,
    };
  }

  if (k === "map") {
    // 地区图（用户 m2453「然后你把所有的城外区域图都发一下」→ m2841 要能发进群）：
    // id 传城 id（salin/frostgate …），发的是那张城的「城外这一带」大图。
    const hit = findArea(w, key);
    if (!hit) return null;
    return {
      title: hit.city.label + "周边",
      subtitle: (w?.region?.cape || "南方海角") + " · 这一带能去的地方",
      effect: (hit.area.spots || []).map((s) => s.label).join("、"),
      desc: clip(hit.city.desc, 110),
      icon: "",
      image: hit.area.image || "",
      caption: `${hit.city.label}周边｜${(hit.area.spots || []).map((s) => s.label).join("、")}`,
    };
  }

  return null;
}

// 允许的类别（服务器要拿它挡一下，别让人乱传）
export const SHOWCASE_KINDS = ["good", "recipe", "skill", "material", "place", "facility", "map"];
