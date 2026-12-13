// 内容草稿 → 源码 的校验器 / 回写器（素材 · 配方 · 装备 · 技能）
//
// 用法：
//   node scripts/apply-content.mjs                 只校验，打印「改前 → 改后」表，写 state/apply-content-report.json
//   node scripts/apply-content.mjs --write         真写回（先备份，写完自动 --verify 复查）
//   node scripts/apply-content.mjs --verify        只比不写（写完自检用，0 差异才 exit 0）
//   node scripts/apply-content.mjs --only=material 只处理某一类（material / recipe / skill，可逗号并列）
//
// 为什么不能「保存即生效」：
//   content-editor 只记「你动过哪些字段」（touched），草稿里其它字段是**保存那一刻的快照**。
//   源码可能在那之后又被改过（AI 改的、或另一次会话改的）。拿整条草稿覆盖源码 = 把源码后来的
//   改动盖回旧值。所以判据只有 touched：**只写 touched 里列出的字段，且只在该字段与当前源码不同时才写**。
//
// 为什么按行 patch 而不是重新序列化整个文件：
//   这几个 .mjs 是手写的中文字面量，带分组注释、单行/跨行混排、对象键不带引号。整段重新生成会
//   丢掉注释、打乱排版、把中文写坏。所以只替换目标条目的目标字段，其余字节一个不动。
//
// 各段形态（实测，别想当然）：
//   MATERIALS    144 条，**全单行**  ["wood1", "庭木枝", 1, 4, ["木"]],
//   RECIPES      365 条，单行 312 / 跨行 53（跨行两种：效果对象换行；再多一行说明文字）
//   SKILLS        43 条，**全多行对象**  heavy_strike: {\n    label: "重击",\n    ...\n  },
//   skillbook.mjs 142 条，**全单行**  { id: "sb001", label: "恢复", ... },
//   MATERIAL_DESC / RECIPE_DESC / SKILL_TIER / WEAPON_GRIP / WEAPON_KIND 全单行 `  key: value,`
//
// 三个坑（踩过，别再踩）：
//   1. SKILLS 字面量只有 43 条；另外 137 条 sb* 在 skillbook.mjs 里，运行时才合并进 SKILLS。
//      写技能要按 id 分流：sb* → skillbook.mjs，其余 → alchemy.mjs 的 SKILLS 段。
//   2. 配方说明文字的真源是 RECIPE_DESC，**不是**数组第 7 元素（那 20 条 curio 里的文字是死数据，
//      没有任何代码读 r[6]）。写说明一律写 RECIPE_DESC。
//   3. 文件里的对象键不带引号（{ slot: "hand" }），是 JS 字面量不是 JSON ⇒ 自检不能用 JSON.parse，
//      要用 new Function("return " + txt) 或写完直接 import() 比对。

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DRAFT_FILE = path.join(ROOT, "state", "content-drafts.json");
const REPORT_FILE = path.join(ROOT, "state", "apply-content-report.json");
const SOURCES = {
  alchemy: path.join(ROOT, "src", "core", "alchemy.mjs"),
  skillbook: path.join(ROOT, "src", "core", "skillbook.mjs"),
};
const REPORT_MAX_AGE_MS = 30 * 60 * 1000;

const argv = process.argv.slice(2);
const WRITE = argv.includes("--write");
const VERIFY = argv.includes("--verify");
const onlyArg = (argv.find((a) => a.startsWith("--only=")) || "").slice("--only=".length);
const ONLY = onlyArg ? new Set(onlyArg.split(",").map((s) => s.trim()).filter(Boolean)) : null;
const want = (kind) => !ONLY || ONLY.has(kind);
const rel = (p) => path.relative(ROOT, p).replace(/\\/g, "/");

// ────────────────────────────────── 读源码 ──────────────────────────────────

const A = await import("../src/core/alchemy.mjs");
const SB = await import("../src/core/skillbook.mjs");
const PG = await import("../src/core/progress.mjs");
const LV = await import("../src/core/levels.mjs");

const {
  MATERIALS, MATERIAL_DESC, RECIPES, RECIPE_DESC,
  SKILLS, SKILL_TIER, WEAPON_GRIP, WEAPON_KIND, GRIP_LABEL,
} = A;
const { SKILL_BOOK } = SB;
const { SKILL_TREE, SERIES_CHAIN, seriesOf } = PG;
const { MAX_TIER, TIER_KEY, tierMinLevel } = LV;

const MAT = new Map(MATERIALS.map((m) => [m[0], m]));
const REC = new Map(RECIPES.map((r) => [r[0], r]));
const BOOK = new Map(SKILL_BOOK.map((b) => [b.id, b]));
// 职业精通那 11 条（sb_g_* / sb_a_*）不在 SKILL_BOOK 里，它们是 alchemy.mjs 的
// PROFICIENCY_SKILLS 多行对象、运行时才并进 SKILLS。写回要单独走一段（任务包 7）。
const PROF = new Map((A.PROFICIENCY_SKILLS || []).map((s) => [s.id, s]));
const PROF_SET = new Set(PROF.keys());
const TAG_SET = new Set(MATERIALS.flatMap((m) => m[4] || []));
const GRIP_SET = new Set(Object.keys(GRIP_LABEL));
const SLOT_SET = new Set(Object.keys(A.GEAR_KIND_LABEL));
const CAT_SET = new Set(A.CATEGORIES);
// 技能「核心字段」：除了这些，其余都算 extra（heal / guard / crit / weaken …）
const SKILL_CORE = new Set(["label", "kind", "cat", "element", "attr", "power", "cost", "desc"]);
// skillbook 里由 id 决定、编辑器改不了的
const BOOK_META = new Set(["id", "tierKey", "group", "srcCat", "icon"]);

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ────────────────────────────────── 读草稿 ──────────────────────────────────

if (!fs.existsSync(DRAFT_FILE)) {
  console.error(`读不到草稿：${rel(DRAFT_FILE)}`);
  console.error(`解决：打开 http://127.0.0.1:3203/content-editor.html 改点东西，点一次「保存草稿」。`);
  process.exit(1);
}
const draft = JSON.parse(fs.readFileSync(DRAFT_FILE, "utf8"));
const TOUCHED = draft.touched;
const ROWS = draft.rows || {};

if (!TOUCHED || typeof TOUCHED !== "object") {
  console.error(`这份草稿没有「你动过哪些字段」的记录：${rel(DRAFT_FILE)}`);
  console.error(`直接写回会把源码后来的改动盖回旧值。`);
  console.error(`解决：打开 /content-editor.html 点一次「保存草稿」，再回来跑这个校验。`);
  process.exit(1);
}

const touchedOf = (kind, id) => TOUCHED[`${kind}:${id}`] || [];
const patchOf = (kind, id) => {
  const list = ROWS[kind] || ROWS[`${kind}s`] || [];
  const row = list.find((x) => x.id === id);
  return row ? row.patch || {} : null;
};

// ────────────────────────────────── 结果容器 ──────────────────────────────────

const PLAN = [];        // {kind, id, field, from, to, target}
const MOVED = [];       // 源码在保存之后也动过这个字段（只提示）
const ERRORS = [];      // 有错就拒写
const NOTES = [];       // 无害提示
const GONE = [];        // 草稿里有、源码里没有的 id
const UNKNOWN_FIELD = [];

const push = (kind, id, field, from, to, target) => {
  if (eq(from, to)) return;
  PLAN.push({ kind, id, field, from, to, target });
};

// ────────────────────────────────── 素材 ──────────────────────────────────

function planMaterial() {
  if (!want("material")) return;
  const ids = Object.keys(TOUCHED).filter((k) => k.startsWith("material:")).map((k) => k.slice("material:".length));
  for (const id of ids) {
    const T = touchedOf("material", id);
    const P = patchOf("material", id);
    const M = MAT.get(id);
    if (!M) { GONE.push({ kind: "material", id }); continue; }
    if (!P) { ERRORS.push(`素材 ${id}：草稿里记着改过 ${JSON.stringify(T)}，但找不到它的值（rows 缺失）`); continue; }

    for (const f of T) {
      if (!["name", "tier", "value", "tags", "desc"].includes(f)) { UNKNOWN_FIELD.push(`material:${id}.${f}`); continue; }
    }

    if (T.includes("name") && P.name !== undefined) push("material", id, "name", M[1], P.name, "alchemy");
    if (T.includes("tier") && P.tier !== undefined) {
      const t = Number(P.tier);
      if (!Number.isInteger(t) || t < 1 || t > MAX_TIER) ERRORS.push(`素材 ${id}：阶位 ${P.tier} 不在 1–${MAX_TIER}`);
      push("material", id, "tier", M[2], t, "alchemy");
    }
    if (T.includes("value") && P.value !== undefined) {
      const v = Number(P.value);
      if (!Number.isFinite(v) || v < 0) ERRORS.push(`素材 ${id}：基础价值 ${P.value} 非法（要 ≥0 的数字）`);
      push("material", id, "value", M[3], v, "alchemy");
    }
    if (T.includes("tags") && Array.isArray(P.tags)) {
      const cur = M[4] || [];
      const next = P.tags.map(String).filter(Boolean);
      const added = next.filter((t) => !cur.includes(t));
      const removed = cur.filter((t) => !next.includes(t));
      if (!next.length) ERRORS.push(`素材 ${id}：标签不能全删（至少留一个，否则它不会出现在任何掉落池里）`);
      push("material", id, "tags", cur, next, "alchemy");
      if (added.length || removed.length) {
        NOTES.push(`素材 ${id} 标签变化：${added.length ? "+" + added.join("+") : ""}${removed.length ? " -" + removed.join("-") : ""}（掉落池按标签算，改完记得看配方槽还够不够）`);
      }
    }
    if (T.includes("desc") && typeof P.desc === "string") push("material", id, "desc", MATERIAL_DESC[id] || "", P.desc, "alchemy");
  }
}

// ────────────────────────────────── 配方 ──────────────────────────────────

function planRecipe() {
  if (!want("recipe")) return;
  const ids = Object.keys(TOUCHED).filter((k) => k.startsWith("recipe:")).map((k) => k.slice("recipe:".length));
  for (const id of ids) {
    const T = touchedOf("recipe", id);
    const P = patchOf("recipe", id);
    const R = REC.get(id);
    if (!R) { GONE.push({ kind: "recipe", id }); continue; }
    if (!P) { ERRORS.push(`配方 ${id}：草稿里记着改过 ${JSON.stringify(T)}，但找不到它的值（rows 缺失）`); continue; }

    for (const f of T) {
      if (!["name", "base", "cat", "slots", "grip", "kind", "effect", "desc"].includes(f)) { UNKNOWN_FIELD.push(`recipe:${id}.${f}`); continue; }
    }

    if (T.includes("name") && P.name !== undefined) push("recipe", id, "name", R[1], P.name, "alchemy");

    if (T.includes("cat") && P.cat !== undefined) {
      if (!CAT_SET.has(P.cat)) ERRORS.push(`配方 ${id}：品类 ${JSON.stringify(P.cat)} 不在 ${[...CAT_SET].join("/")}`);
      push("recipe", id, "cat", R[2], P.cat, "alchemy");
      if (P.cat !== "gear" && (T.includes("grip") || T.includes("kind"))) {
        NOTES.push(`配方 ${id}：品类改成 ${P.cat} 了，握持/装备部位这两项对非装备没有意义，本次跳过不写`);
      }
    }

    if (T.includes("base") && P.base !== undefined) {
      const b = Number(P.base);
      if (!Number.isFinite(b) || b < 0) ERRORS.push(`配方 ${id}：基础价值 ${P.base} 非法（要 ≥0 的数字）`);
      push("recipe", id, "base", R[4], b, "alchemy");
    }

    if (T.includes("slots") && Array.isArray(P.slots)) {
      const next = P.slots.map((s) => [String(s[0] ?? ""), Number(s[1] ?? 1)]);
      if (!next.length) ERRORS.push(`配方 ${id}：材料槽不能为空`);
      for (const [w, n] of next) {
        if (!w) ERRORS.push(`配方 ${id}：有空材料槽（want 是空字符串）`);
        if (!Number.isFinite(n) || n < 1) ERRORS.push(`配方 ${id}：材料槽「${w}」的数量 ${n} 非法（要 ≥1）`);
        if (w && !MAT.has(w) && !TAG_SET.has(w)) {
          // 历史遗留 17 处（月/暗/丝/陨铁/風/壳/砂石），minTierOfWant 会给 0
          NOTES.push(`配方 ${id}：材料槽「${w}」既不是素材 id 也不是已知标签（现有 17 处历史遗留这么写的，阶位按 0 算）`);
        }
      }
      push("recipe", id, "slots", R[3], next, "alchemy");
    }

    const isGearOf = (cat) => cat === "gear";
    const effCat = T.includes("cat") && P.cat !== undefined ? P.cat : R[2];

    // 握持 / 装备部位（WEAPON_KIND）只对「拿在手里的」装备有意义。
    // 实测 WEAPON_GRIP 104 条、WEAPON_KIND 83 条，全部是 slot 为 hand / offhand 的装备；
    // 给手套/护甲/饰品写这两项 = 往表里塞无意义的键，游戏里没人读它，但会误导后来看表的人。
    const weaponish = (slot) => slot === "hand" || slot === "offhand";
    if (T.includes("grip") && P.grip !== undefined && isGearOf(effCat)) {
      const effSlot = T.includes("kind") && P.kind !== undefined ? P.kind : WEAPON_KIND[id];
      if (!GRIP_SET.has(P.grip)) ERRORS.push(`配方 ${id}：握持 ${JSON.stringify(P.grip)} 不在 ${[...GRIP_SET].join("/")}`);
      if (!weaponish(effSlot)) {
        ERRORS.push(`配方 ${id}：装备部位是 ${effSlot || "(空)"}，不是 hand/offhand，没有「握持」这回事（只有武器才分双手/单手/盾）`);
      } else {
        push("recipe", id, "grip", WEAPON_GRIP[id], P.grip, "alchemy");
      }
    }
    if (T.includes("kind") && P.kind !== undefined && isGearOf(effCat)) {
      if (!SLOT_SET.has(P.kind)) ERRORS.push(`配方 ${id}：装备部位 ${JSON.stringify(P.kind)} 不在 ${[...SLOT_SET].join("/")}`);
      push("recipe", id, "kind", WEAPON_KIND[id], P.kind, "alchemy");
      // 从武器改成非武器，原来的握持就没意义了
      if (!weaponish(P.kind) && WEAPON_GRIP[id] !== undefined && !T.includes("grip")) {
        NOTES.push(`配方 ${id}：部位从 ${WEAPON_KIND[id] || "(武器)"} 改成 ${P.kind}，WEAPON_GRIP 里那条「${WEAPON_GRIP[id]}」现在没用了 —— 要删的话跟我说，回写器只改值不删键`);
      }
    }

    if (T.includes("effect") && P.effect && typeof P.effect === "object") {
      const next = { ...P.effect };
      // 值域检查
      for (const [k, v] of Object.entries(next)) {
        if (typeof v === "number" && !Number.isFinite(v)) ERRORS.push(`配方 ${id}：效果 ${k} 不是合法数字`);
        if (k === "slot" && !SLOT_SET.has(v)) ERRORS.push(`配方 ${id}：效果里的 slot ${JSON.stringify(v)} 不在 ${[...SLOT_SET].join("/")}`);
        if (k === "skill" && typeof v === "string" && v && !SKILLS[v]) ERRORS.push(`配方 ${id}：效果里的 skill ${JSON.stringify(v)} 不是已知技能 id`);
      }
      if (next.attr !== undefined && next.attrBoost === undefined && T.includes("effect")) {
        NOTES.push(`配方 ${id}：效果里设了 attr 但没有 attrBoost（attr 只是标注属性，attrBoost 才是加成数值）`);
      }
      push("recipe", id, "effect", R[5], next, "alchemy");
      // 效果里带了 slot，同时编辑器又单独改了 kind ⇒ 两者必须一致
      if (T.includes("kind") && P.kind !== undefined && next.slot !== undefined && next.slot !== P.kind) {
        ERRORS.push(`配方 ${id}：装备部位选的是 ${P.kind}，但效果对象里的 slot 是 ${next.slot}，两者对不上`);
      }
    }

    if (T.includes("desc") && typeof P.desc === "string") push("recipe", id, "desc", RECIPE_DESC[id] || "", P.desc, "alchemy");
  }
}

// ────────────────────────────────── 技能 ──────────────────────────────────

function skillExtraOf(sk, drop = ["label", "kind", "cat", "element", "attr", "power", "cost", "desc"]) {
  const out = {};
  for (const [k, v] of Object.entries(sk)) if (!drop.includes(k)) out[k] = v;
  return out;
}

function planSkill() {
  if (!want("skill")) return;
  const ids = Object.keys(TOUCHED).filter((k) => k.startsWith("skill:")).map((k) => k.slice("skill:".length));
  const tierMoved = [];

  for (const id of ids) {
    const T = touchedOf("skill", id);
    const P = patchOf("skill", id);
    const S = SKILLS[id];
    if (!S) { GONE.push({ kind: "skill", id }); continue; }
    if (!P) { ERRORS.push(`技能 ${id}：草稿里记着改过 ${JSON.stringify(T)}，但找不到它的值（rows 缺失）`); continue; }

    // 用户 m00188 任务包 7：这里原来只看 `id.startsWith("sb")` 就往 skillbook.mjs 里找，
    // 但 sb_g_* / sb_a_* 这 11 条「职业精通」是写在 alchemy.mjs 的 PROFICIENCY_SKILLS 里、
    // 运行时才并进 SKILLS 的（alchemy.mjs:2353），skillbook 里根本没有它们 ⇒
    // 编辑器一动这几条就报「id 以 sb 开头，但在 skillbook.mjs 里找不到」，等于改不了。
    // 现在分三路：
    //   skillbook    —— 真的在 SKILL_BOOK 里（210 条，单行对象）
    //   proficiency  —— 在 PROFICIENCY_SKILLS 里（11 条职业精通，多行对象）
    //   alchemy      —— 兜底（现行源码里已没有这种，保留兼容）
    const isBook = BOOK.has(id);
    const isProf = PROF_SET.has(id);
    const target = isBook ? "skillbook" : isProf ? "proficiency" : "alchemy";
    const B = isBook ? BOOK.get(id) : null;

    for (const f of T) {
      if (!["label", "tier", "kind", "cat", "element", "power", "cost", "desc", "extra"].includes(f)) { UNKNOWN_FIELD.push(`skill:${id}.${f}`); continue; }
    }

    if (T.includes("label") && P.label !== undefined) push("skill", id, "label", S.label, P.label, target);
    if (T.includes("kind") && P.kind !== undefined) {
      // gather 只出现在职业精通那 4 条采集类上（sb_g_*），编辑器能看见就得能改回去，
      // 所以一并放开；除此之外仍然只认 attack / life（用户 m00188 任务包 7）。
      if (!["attack", "life", "gather"].includes(P.kind)) ERRORS.push(`技能 ${id}：类型 ${JSON.stringify(P.kind)} 只能是 attack / life / gather`);
      push("skill", id, "kind", S.kind, P.kind, target);
    }
    if (T.includes("cat") && P.cat !== undefined) {
      if (!A.SKILL_CATS[P.cat]) ERRORS.push(`技能 ${id}：分类 ${JSON.stringify(P.cat)} 不在 ${Object.keys(A.SKILL_CATS).join("/")}`);
      push("skill", id, "cat", S.cat, P.cat, target);
    }
    if (T.includes("element") && P.element !== undefined) push("skill", id, "element", S.element, P.element, target);
    if (T.includes("power") && P.power !== undefined) {
      const v = Number(P.power);
      if (!Number.isFinite(v) || v < 0) ERRORS.push(`技能 ${id}：威力 ${P.power} 非法`);
      if (v > 9.99) ERRORS.push(`技能 ${id}：威力 ${P.power} 超过 9.99（现有最高 1.35，倍率口径，不是点数）`);
      push("skill", id, "power", S.power, v, target);
    }
    if (T.includes("cost") && P.cost !== undefined) {
      const v = Number(P.cost);
      if (!Number.isFinite(v) || v < 0) ERRORS.push(`技能 ${id}：消耗 ${P.cost} 非法`);
      push("skill", id, "cost", S.cost, v, target);
    }
    if (T.includes("desc") && typeof P.desc === "string") push("skill", id, "desc", S.desc || "", P.desc, target);

    if (T.includes("extra") && P.extra && typeof P.extra === "object") {
      const curExtra = skillExtraOf(S);
      const nextExtra = { ...P.extra };
      for (const [k, v] of Object.entries(nextExtra)) {
        if (typeof v === "number" && !Number.isFinite(v)) ERRORS.push(`技能 ${id}：附加效果 ${k} 不是合法数字`);
      }
      push("skill", id, "extra", curExtra, nextExtra, target);
    }

    // 阶位：skillbook 写 SKILL_BOOK 的 tier/tierKey；职业精通写 PROFICIENCY_SKILLS 的 tier；
    // 其余（现行源码里没有）写 alchemy.mjs 的 SKILL_TIER 段
    if (T.includes("tier") && P.tier !== undefined) {
      const t = Number(P.tier);
      if (!Number.isInteger(t) || t < 1 || t > MAX_TIER) ERRORS.push(`技能 ${id}：阶位 ${P.tier} 不在 1–${MAX_TIER}`);
      const cur = SKILL_TIER[id] || 1;
      if (isBook) {
        push("skill", id, "tier", B.tier, t, "skillbook");
        if (B.tierKey !== TIER_KEY[t]) push("skill", id, "tierKey", B.tierKey, TIER_KEY[t], "skillbook");
      } else if (isProf) {
        push("skill", id, "tier", PROF.get(id).tier, t, "proficiency");
      } else {
        push("skill", id, "tier", cur, t, "alchemy");
      }
      if (t !== cur) tierMoved.push(id);
    }
  }

  // 前置链：改 tier 会不会让别人的链断掉
  for (const id of tierMoved) {
    const node = SKILL_TREE[id];
    if (!node) { NOTES.push(`技能 ${id} 不在技能树里（不在四组之一），改阶位不影响前置链`); continue; }
    const series = node.series;
    const chain = SERIES_CHAIN[series] || [];
    const idx = chain.indexOf(id);
    const newTier = Number(patchOf("skill", id) && patchOf("skill", id).tier);
    if (idx > 0) {
      const prev = chain[idx - 1];
      const prevTier = SKILL_TIER[prev] || 1;
      const prevLayer = Math.ceil(tierMinLevel(prevTier) / 5);
      const newLayer = Math.ceil(tierMinLevel(newTier) / 5);
      if (newLayer <= prevLayer) {
        NOTES.push(`技能 ${id} 的阶位改成 ${newTier}（第 ${newLayer} 层），而它在「${series}」里的前置 ${prev} 是 ${prevTier} 阶（第 ${prevLayer} 层）—— 前置不再比它低一层。canLearnSkill 里「点满 5 点可跳前置」仍然兜底，但这条链的先后关系已经颠倒。`);
      }
    }
    for (let i = idx + 1; i >= 0 && i < chain.length && idx >= 0; i++) {
      const nxt = chain[i];
      if (!nxt) break;
      const nxtTier = SKILL_TIER[nxt] || 1;
      if (nxtTier <= newTier) {
        NOTES.push(`技能 ${id} 的阶位改到 ${newTier} 后，同系后续的 ${nxt}（${nxtTier} 阶）不再比它高，链上这两个会撞层。`);
        break;
      }
    }
  }
}

// ────────────────────────────────── 主流程 ──────────────────────────────────

planMaterial();
planRecipe();
planSkill();

// ── 交叉检查：改完素材标签后，配方槽里引用的标签还有没有人持有？ ──
// 这是最容易漏的一类：把「树脂」标签从最后一条带它的素材上删掉，所有用 ["树脂", n] 的配方
// 立刻变成死配方（minTierOfWant 返回 0，做出来也没阶）。编辑器里没人会主动去查这个。
{
  const tagsTouched = Object.keys(TOUCHED).filter((k) => k.startsWith("material:") && touchedOf("material", k.slice(9)).includes("tags"));
  if (tagsTouched.length && want("material")) {
    // 算出写回后的标签集合
    const after = new Set();
    for (const m of MATERIALS) {
      const T = touchedOf("material", m[0]);
      const P = patchOf("material", m[0]);
      const tagsNow = T.includes("tags") && P && Array.isArray(P.tags) ? P.tags : m[4] || [];
      for (const t of tagsNow) after.add(t);
      after.add("__has_" + m[0]);
    }
    const dying = [...TAG_SET].filter((t) => !after.has(t));
    if (dying.length) {
      for (const tag of dying) {
        const users = RECIPES.filter((r) => (r[3] || []).some((s) => s[0] === tag)).map((r) => r[0]);
        if (users.length) {
          ERRORS.push(`标签「${tag}」在写回后会没有任何素材持有，但还有 ${users.length} 个配方在用它：${users.slice(0, 6).join(" / ")}${users.length > 6 ? " …" : ""}`);
        } else {
          NOTES.push(`标签「${tag}」在写回后没有素材持有了，正好也没有配方用它 —— 不影响，但这个标签会从编辑器下拉里消失`);
        }
      }
    }
  }
  // 反向：素材 id 被槽直接引用时，不能被删（编辑器不支持删素材，但将来可能支持）
  for (const c of GONE) {
    if (c.kind !== "material") continue;
    const users = RECIPES.filter((r) => (r[3] || []).some((s) => s[0] === c.id)).map((r) => r[0]);
    if (users.length) ERRORS.push(`素材 ${c.id} 在草稿里没了，但有 ${users.length} 个配方按 id 在用它：${users.slice(0, 6).join(" / ")}`);
  }
}

// 草稿里出现、源码里没有的 kind
for (const key of Object.keys(TOUCHED)) {
  const [kind, id] = key.split(":");
  if (!["material", "recipe", "skill"].includes(kind)) ERRORS.push(`草稿里有未知类型 ${key}`);
  if (ONLY && !ONLY.has(kind)) continue;
  const exists = kind === "material" ? MAT.has(id) : kind === "recipe" ? REC.has(id) : kind === "skill" ? !!SKILLS[id] : true;
  if (!exists && !GONE.some((g) => g.kind === kind && g.id === id)) GONE.push({ kind, id });
}

// ────────────────────────────────── 打印 ──────────────────────────────────

const fmt = (v) => {
  if (v === undefined || v === null) return "—";
  if (Array.isArray(v)) {
    if (v.length === 2 && Array.isArray(v[0]) && !Array.isArray(v[1])) return v.map((x) => (Array.isArray(x) ? `${x[0]}×${x[1]}` : String(x))).join(" + ");
    if (v.every((x) => Array.isArray(x) && x.length === 2)) return v.map((x) => `${x[0]}×${x[1]}`).join(" + ");
    if (v.every((x) => typeof x === "string")) return v.join("/");
    return JSON.stringify(v);
  }
  if (typeof v === "object") {
    const s = Object.entries(v).map(([k, x]) => `${k}:${typeof x === "object" ? JSON.stringify(x) : x}`).join(" ");
    return s || "(空对象)";
  }
  const s = String(v);
  return s.length > 40 ? s.slice(0, 39) + "…" : s;
};

const fieldLabel = (c) => {
  if (c.kind === "material" && c.field === "desc") return "desc（说明）";
  if (c.kind === "recipe" && c.field === "desc") return "desc（在 RECIPE_DESC 里）";
  if (c.kind === "recipe" && c.field === "grip") return "grip（WEAPON_GRIP）";
  if (c.kind === "recipe" && c.field === "kind") return "kind（WEAPON_KIND）";
  if (c.kind === "skill" && c.field === "tier") {
    if (c.target === "skillbook") return "tier（skillbook）";
    if (c.target === "proficiency") return "tier（PROFICIENCY_SKILLS）";
    return "tier（SKILL_TIER）";
  }
  return c.field;
};

const KIND_LABEL = { material: "素材", recipe: "配方", skill: "技能" };

console.log("");
console.log(`apply-content　草稿 state/content-drafts.json　（保存于 ${draft.updatedAt ? new Date(draft.updatedAt).toLocaleString("zh-CN", { hour12: false }) : "未知"}）`);
console.log(`touched ${Object.keys(TOUCHED).length} 条　${ONLY ? "只处理 " + [...ONLY].join("/") : "全部类型"}`);
console.log("");

const bySpot = new Map();
for (const c of PLAN) {
  const k = `${KIND_LABEL[c.kind]} ${c.id}`;
  if (!bySpot.has(k)) bySpot.set(k, []);
  bySpot.get(k).push(c);
}

console.log(`一、要写回的改动：${PLAN.length} 处（涉及 ${bySpot.size} 条）`);
if (!PLAN.length) console.log("    （没有要写的 —— 草稿里记的改动和源码已经一致）");
for (const [k, list] of bySpot) {
  console.log(`  ${k}`);
  for (const c of list) {
    console.log(`      ${fieldLabel(c).padEnd(22)} ${fmt(c.from)}  →  ${fmt(c.to)}`);
  }
}
console.log("");

if (MOVED.length) {
  console.log(`二、源码在你保存之后也动过：${MOVED.length} 处（只是提示，仍然按你的值写）`);
  for (const c of MOVED) console.log(`  ${KIND_LABEL[c.kind]} ${c.id}.${c.field}　你保存时源码是「${fmt(c.base)}」，现在是「${fmt(c.from)}」`);
  console.log("");
}

console.log(`三、错误：${ERRORS.length} 条${ERRORS.length ? "（有错就拒绝 --write）" : ""}`);
for (const e of ERRORS) console.log(`  ✗ ${e}`);
if (!ERRORS.length) console.log("  （无）");
console.log("");

if (GONE.length) {
  console.log(`四、草稿里有、源码里没有：${GONE.length} 条`);
  for (const g of GONE) console.log(`  ${KIND_LABEL[g.kind]} ${g.id}`);
  console.log("");
}

if (NOTES.length) {
  console.log(`五、提示：${NOTES.length} 条`);
  for (const n of NOTES) console.log(`  · ${n}`);
  console.log("");
}

if (UNKNOWN_FIELD.length) {
  console.log(`六、编辑器改不了 / 我没见过的字段：${UNKNOWN_FIELD.length} 处（不写）`);
  for (const u of UNKNOWN_FIELD) console.log(`  — ${u}`);
  console.log("");
}

// ────────────────────────────────── 报告 ──────────────────────────────────
// 只在「预览」时写报告。
// 早先的写法是无条件写 —— 于是 --write 会先把自己刚写的报告读回来，generatedAt 永远新鲜，
// 「报告超过 30 分钟就拒写」这道闸等于不存在（探针 probe-content-gates.mjs 抓到的）。

const report = {
  generatedAt: Date.now(),
  generatedAtText: new Date().toLocaleString("zh-CN", { hour12: false }),
  draftUpdatedAt: draft.updatedAt || 0,
  only: ONLY ? [...ONLY] : null,
  counts: { plan: PLAN.length, moved: MOVED.length, errors: ERRORS.length, gone: GONE.length, notes: NOTES.length, unknownField: UNKNOWN_FIELD.length },
  plan: PLAN,
  moved: MOVED,
  errors: ERRORS,
  gone: GONE,
  notes: NOTES,
  unknownField: UNKNOWN_FIELD,
};
if (!WRITE && !VERIFY) {
  fs.mkdirSync(path.dirname(REPORT_FILE), { recursive: true });
  fs.writeFileSync(REPORT_FILE, JSON.stringify(report, null, 1), "utf8");
  console.log(`报告：${rel(REPORT_FILE)}`);
} else {
  console.log(`（${WRITE ? "--write" : "--verify"} 模式，不覆盖报告）`);
}

// ────────────────────────────────── 渲染工具 ──────────────────────────────────

const KEYS_RE = /^[A-Za-z_$][\w$]*$/;

function rv(v) {
  if (v === null) return "null";
  if (typeof v === "string") return JSON.stringify(v);
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "0";
  if (typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return "[" + v.map(rv).join(", ") + "]";
  if (typeof v === "object") {
    const parts = Object.entries(v).map(([k, x]) => `${KEYS_RE.test(k) ? k : JSON.stringify(k)}: ${rv(x)}`);
    return parts.length ? "{ " + parts.join(", ") + " }" : "{}";
  }
  return String(v);
}

function readLines(file) {
  return fs.readFileSync(file, "utf8").split(/\r?\n/);
}
function writeLines(file, lines) {
  fs.writeFileSync(file, lines.join("\n"), "utf8");
}

// 剥掉代码里的行注释（不碰字符串内的 //）
function stripLineComment(s) {
  let q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === "\\") { i++; continue; }
      if (c === q) q = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") { q = c; continue; }
    if (c === "/" && s[i + 1] === "/") return s.slice(0, i);
  }
  return s;
}

// 段范围：找 `export const NAME = [` 起、到缩进 0 的 `];` 止（1-based 行号返回）
function sectionRange(lines, name) {
  const head = new RegExp(`^export const ${name} = \\[`);
  let start = -1;
  for (let i = 0; i < lines.length; i++) if (head.test(lines[i])) { start = i; break; }
  if (start < 0) throw new Error(`找不到段 ${name}`);
  for (let i = start + 1; i < lines.length; i++) if (/^\];/.test(lines[i])) return { start, end: i };
  throw new Error(`段 ${name} 没闭合`);
}

// 按「逐字符计深度、跳字符串与注释」找条目范围。entry 从 startLine（含）到深度归零且该行以 , 结尾（含）。
function entryBlocks(lines, range, headRe) {
  const out = [];
  let i = range.start + 1;
  while (i < range.end) {
    const m = lines[i].match(headRe);
    if (!m) { i++; continue; }
    // 从这里开始累积到深度归零
    let depth = 0;
    let started = false;
    let j = i;
    let endLine = -1;
    for (; j < range.end; j++) {
      const code = stripLineComment(lines[j]);
      let q = null;
      for (let k = 0; k < code.length; k++) {
        const c = code[k];
        if (q) {
          if (c === "\\") { k++; continue; }
          if (c === q) q = null;
          continue;
        }
        if (c === '"' || c === "'" || c === "`") { q = c; continue; }
        if (c === "[" || c === "{") { depth++; started = true; }
        else if (c === "]" || c === "}") { depth--; started = true; }
      }
      if (started && depth === 0 && /,\s*$/.test(code)) { endLine = j; break; }
    }
    if (endLine < 0) throw new Error(`条目切不开，起始行 ${i + 1}：${lines[i]}`);
    out.push({ id: m[1] || m[2], start: i, end: endLine });
    i = endLine + 1;
  }
  return out;
}

// 小常量段（`  key: value,` 单行）
function kvBlocks(lines, range) {
  const out = [];
  for (let i = range.start + 1; i < range.end; i++) {
    const m = lines[i].match(/^(\s*)([A-Za-z_$][\w$]*):\s*(.+)$/);
    if (!m) continue;
    if (/^\s*\/\//.test(lines[i])) continue;
    out.push({ id: m[2], start: i, end: i });
  }
  return out;
}

// 把「条目文本」当 JS 表达式求值（文件里是 JS 字面量，不是 JSON）
function evalLiteral(txt) {
  const body = txt.replace(/,\s*$/, "");
  // eslint-disable-next-line no-new-func
  return new Function("return (" + body + ")")();
}

// ────────────────────────────────── 写回 ──────────────────────────────────

if (WRITE) {
  // 闸一：有错不写
  if (ERRORS.length) {
    console.error(`\n有 ${ERRORS.length} 条错误，拒绝写回。`);
    process.exit(1);
  }
  // 闸二：没有要写的就不动文件（放在报告年龄之前 —— 既然一个字节都不写，报告新不新鲜无所谓）
  if (!PLAN.length) {
    console.log(`\n没有要写回的改动，源文件一个字节都没动。`);
    process.exit(0);
  }
  // 闸三：报告必须存在且新鲜（防「看完表去泡茶，回来又写一遍」，中间草稿可能被改过）
  if (!fs.existsSync(REPORT_FILE)) {
    console.error(`\n找不到刚生成的报告，拒绝写回。先不带 --write 跑一次。`);
    process.exit(1);
  }
  const rp = JSON.parse(fs.readFileSync(REPORT_FILE, "utf8"));
  const age = Date.now() - (rp.generatedAt || 0);
  if (age > REPORT_MAX_AGE_MS) {
    console.error(`\n报告是 ${Math.round(age / 60000)} 分钟前的，太旧了，拒绝写回（可能是草稿已经改过）。先不带 --write 再跑一次。`);
    process.exit(1);
  }

  const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
  const bakDir = path.join(ROOT, "_backup", `apply-content-${stamp}`);
  fs.mkdirSync(bakDir, { recursive: true });
  for (const [k, f] of Object.entries(SOURCES)) {
    if (!fs.existsSync(f)) continue;
    fs.copyFileSync(f, path.join(bakDir, path.basename(f)));
    if (k === "skillbook") fs.copyFileSync(f, path.join(bakDir, "skillbook.mjs"));
  }
  console.log(`\n备份：${rel(bakDir)}`);

  // 按目标文件分组：alchemy.mjs 里再按段分组
  const byTarget = new Map();
  for (const c of PLAN) {
    if (!byTarget.has(c.target)) byTarget.set(c.target, []);
    byTarget.get(c.target).push(c);
  }

  const warnings = [];

  // ── alchemy.mjs ──
  if (byTarget.has("alchemy")) {
    const lines = readLines(SOURCES.alchemy);
    const list = byTarget.get("alchemy");
    const grp = (kind, field) => list.filter((c) => c.kind === kind && (!field || c.field === field));

    // 1) MATERIALS 单行条目
    const matCh = grp("material").filter((c) => c.field !== "desc");
    if (matCh.length) {
      const range = sectionRange(lines, "MATERIALS");
      const blocks = entryBlocks(lines, range, /^\s{2}\[["']([\w]+)["']/);
      const byId = new Map();
      for (const c of matCh) {
        if (!byId.has(c.id)) byId.set(c.id, []);
        byId.get(c.id).push(c);
      }
      for (const [id, changes] of byId) {
        const blk = blocks.find((b) => b.id === id);
        if (!blk) { warnings.push(`MATERIALS 段里找不到 ${id}（可能已经不在该段？）`); continue; }
        const txt = lines.slice(blk.start, blk.end + 1).join("\n");
        const indent = (lines[blk.start].match(/^\s*/) || [""])[0];
        const arr = evalLiteral(txt);
        for (const c of changes) {
          const idx = { name: 1, tier: 2, value: 3, tags: 4 }[c.field];
          arr[idx] = c.to;
        }
        // 保留行尾注释
        const tail = (lines[blk.end].match(/,\s*(\/\/.*)$/) || [])[1] || "";
        const out = `${indent}[${rv(arr[0])}, ${rv(arr[1])}, ${rv(arr[2])}, ${rv(arr[3])}, ${rv(arr[4])}],${tail ? " " + tail : ""}`;
        lines.splice(blk.start, blk.end - blk.start + 1, out);
      }
    }

    // 2) RECIPES 条目（单行 / 两行 / 三行）
    const gripCh = grp("recipe", "grip");
    const kindCh = grp("recipe", "kind");
    const recCh = grp("recipe").filter((c) => !["desc", "grip", "kind"].includes(c.field));
    if (recCh.length) {
      const range = sectionRange(lines, "RECIPES");
      const blocks = entryBlocks(lines, range, /^\s{2}\[\s*["']([\w]+)["']/);
      const byId = new Map();
      for (const c of recCh) {
        if (!byId.has(c.id)) byId.set(c.id, []);
        byId.get(c.id).push(c);
      }
      for (const [id, changes] of byId) {
        const blk = blocks.find((b) => b.id === id);
        if (!blk) { warnings.push(`RECIPES 段里找不到 ${id}`); continue; }
        const txt = lines.slice(blk.start, blk.end + 1).join("\n");
        const indent = (lines[blk.start].match(/^\s*/) || [""])[0];
        const arr = evalLiteral(txt);
        const shape = blk.end - blk.start + 1; // 1 / 2 / 3
        for (const c of changes) {
          const idx = { name: 1, cat: 2, slots: 3, base: 4, effect: 5 }[c.field];
          if (idx === undefined) continue;
          arr[idx] = c.to;
        }
        // 效果对象若带了 slot，和 WEAPON_KIND 保持一致（编辑器反正也会写 kind）
        if (kindCh.some((c) => c.id === id) && arr[5] && typeof arr[5] === "object") {
          const kc = kindCh.find((c) => c.id === id);
          if (arr[5].slot !== undefined && arr[5].slot !== kc.to) arr[5] = { ...arr[5], slot: kc.to };
        }
        const head = `${indent}[${rv(arr[0])}, ${rv(arr[1])}, ${rv(arr[2])}, [${(arr[3] || []).map((s) => `[${rv(s[0])}, ${rv(s[1])}]`).join(", ")}], ${rv(arr[4])},`;
        const effStr = rv(arr[5]);
        let outLines;
        if (shape === 1) {
          outLines = [`${head} ${effStr}],`];
        } else if (shape === 2) {
          outLines = [head, `${indent}  ${effStr}],`];
        } else {
          const desc = arr[6] !== undefined ? rv(arr[6]) : null;
          outLines = [head, `${indent}  ${effStr},`];
          outLines.push(desc !== null ? `${indent}  ${desc}],` : `${indent}  ],`);
        }
        lines.splice(blk.start, blk.end - blk.start + 1, ...outLines);
      }
    }

    // 3) WEAPON_GRIP / WEAPON_KIND 小常量段
    for (const [field, name, changeList] of [["grip", "WEAPON_GRIP", gripCh], ["kind", "WEAPON_KIND", kindCh]]) {
      if (!changeList.length) continue;
      const range = sectionRangeKV(lines, name);
      const blocks = kvBlocks(lines, range);
      for (const c of changeList) {
        const blk = blocks.find((b) => b.id === c.id);
        if (!blk) {
          // 原来没有这个键（比如给非装备加握持）⇒ 在段末插一行
          const indent = "  ";
          const line = `${indent}${KEYS_RE.test(c.id) ? c.id : JSON.stringify(c.id)}: ${rv(c.to)},`;
          lines.splice(range.end, 0, line);
          range.end++;
          warnings.push(`${name} 里原来没有 ${c.id}，已新增一行`);
          continue;
        }
        const ind = (lines[blk.start].match(/^\s*/) || [""])[0];
        lines[blk.start] = `${ind}${c.id}: ${rv(c.to)},`;
      }
    }

    // 4) MATERIAL_DESC / RECIPE_DESC / SKILL_TIER 小常量段
    const kvPlan = [
      ["MATERIAL_DESC", grp("material", "desc")],
      ["RECIPE_DESC", grp("recipe", "desc")],
      ["SKILL_TIER", grp("skill", "tier").filter((c) => c.target === "alchemy")],
    ];
    for (const [name, changeList] of kvPlan) {
      if (!changeList.length) continue;
      const range = sectionRangeKV(lines, name);
      const blocks = kvBlocks(lines, range);
      for (const c of changeList) {
        const blk = blocks.find((b) => b.id === c.id);
        if (!blk) {
          lines.splice(range.end, 0, `  ${c.id}: ${rv(c.to)},`);
          range.end++;
          warnings.push(`${name} 里原来没有 ${c.id}，已新增一行`);
          continue;
        }
        const ind = (lines[blk.start].match(/^\s*/) || [""])[0];
        lines[blk.start] = `${ind}${c.id}: ${rv(c.to)},`;
      }
    }

    // 5) SKILLS 多行对象（43 条非 sb）
    const skCh = grp("skill").filter((c) => c.target === "alchemy" && c.field !== "tier");
    if (skCh.length) {
      const range = sectionRangeKV(lines, "SKILLS");
      const blocks = entryBlocks(lines, range, /^\s{2}([A-Za-z_$][\w$]*):\s*\{/);
      const byId = new Map();
      for (const c of skCh) {
        if (!byId.has(c.id)) byId.set(c.id, []);
        byId.get(c.id).push(c);
      }
      for (const [id, changes] of byId) {
        const blk = blocks.find((b) => b.id === id);
        if (!blk) { warnings.push(`SKILLS 段里找不到 ${id}`); continue; }
        const txt = lines.slice(blk.start, blk.end + 1).join("\n");
        const indent = (lines[blk.start].match(/^\s*/) || [""])[0];
        const obj = evalLiteral(txt.replace(/^\s*[\w$]+:\s*/, ""));
        for (const c of changes) {
          if (c.field === "extra") {
            // 整块替换：先删掉所有非核心键，再灌新的
            for (const k of Object.keys(obj)) if (!SKILL_CORE.has(k)) delete obj[k];
            Object.assign(obj, c.to);
          } else {
            obj[c.field] = c.to;
          }
        }
        const out = [`${indent}${id}: {`];
        for (const [k, v] of Object.entries(obj)) out.push(`${indent}  ${KEYS_RE.test(k) ? k : JSON.stringify(k)}: ${rv(v)},`);
        out.push(`${indent}},`);
        lines.splice(blk.start, blk.end - blk.start + 1, ...out);
      }
    }

    writeLines(SOURCES.alchemy, lines);
    console.log(`已写 ${rel(SOURCES.alchemy)}`);
  }

  // ── skillbook.mjs（sb* 技能，单行对象）──
  if (byTarget.has("skillbook")) {
    const lines = readLines(SOURCES.skillbook);
    const list = byTarget.get("skillbook");
    const range = sectionRange(lines, "SKILL_BOOK");
    const blocks = entryBlocks(lines, range, /^\s*\{\s*id:\s*["']([\w]+)["']/);
    const byId = new Map();
    for (const c of list) {
      if (!byId.has(c.id)) byId.set(c.id, []);
      byId.get(c.id).push(c);
    }
    for (const [id, changes] of byId) {
      const blk = blocks.find((b) => b.id === id);
      if (!blk) { warnings.push(`SKILL_BOOK 段里找不到 ${id}`); continue; }
      const txt = lines.slice(blk.start, blk.end + 1).join("\n");
      const indent = (lines[blk.start].match(/^\s*/) || [""])[0];
      const obj = evalLiteral(txt);
      for (const c of changes) {
        if (c.field === "extra") {
          for (const k of Object.keys(obj)) if (!BOOK_META.has(k) && !SKILL_CORE.has(k)) delete obj[k];
          Object.assign(obj, c.to);
        } else {
          obj[c.field] = c.to;
        }
      }
      // cat 变了就顺手把 group 跟上（progress.mjs 的 groupOf 口径）
      if (changes.some((c) => c.field === "cat")) {
        const cat = obj.cat;
        obj.group = cat === "archery" ? "combat" : cat === "magic" ? "element" : cat === "tail" || cat === "music" ? "life" : ["combat", "element", "life", "star"].includes(cat) ? cat : "combat";
      }
      const order = ["id", "label", "tier", "tierKey", "group", "cat", "srcCat", "attr", "element", "kind", "power", "cost", "icon", "heal", "guard", "desc"];
      const keys = [...order.filter((k) => obj[k] !== undefined), ...Object.keys(obj).filter((k) => !order.includes(k))];
      const body = keys.map((k) => `${KEYS_RE.test(k) ? k : JSON.stringify(k)}: ${rv(obj[k])}`).join(", ");
      lines.splice(blk.start, blk.end - blk.start + 1, `${indent}{ ${body} },`);
    }
    writeLines(SOURCES.skillbook, lines);
    console.log(`已写 ${rel(SOURCES.skillbook)}`);
  }

  // ── alchemy.mjs 的 PROFICIENCY_SKILLS（职业精通 11 条，多行对象）──
  // 用户 m00188 任务包 7：这几条以前被 `id.startsWith("sb")` 误判成 skillbook，
  // 在编辑器里根本改不了。它们的条目形状和 SKILL_BOOK 不同（多行、无 id 前缀键），
  // 所以单独一段写回。
  if (byTarget.has("proficiency")) {
    const lines = readLines(SOURCES.alchemy);
    const list = byTarget.get("proficiency");
    const range = sectionRange(lines, "PROFICIENCY_SKILLS");
    // 条目头是孤零零的一行 `  {`，id 在下一行，所以先按花括号切块、再回填 id。
    const blocks = entryBlocks(lines, range, /^\s{2}\{\s*$/);
    for (const blk of blocks) {
      const scan = lines.slice(blk.start, blk.end + 1).join("\n").match(/id:\s*["']([\w]+)["']/);
      if (scan) blk.id = scan[1];
    }
    const byId = new Map();
    for (const c of list) {
      if (!byId.has(c.id)) byId.set(c.id, []);
      byId.get(c.id).push(c);
    }
    for (const [id, changes] of byId) {
      const blk = blocks.find((b) => b.id === id);
      if (!blk) { warnings.push(`PROFICIENCY_SKILLS 段里找不到 ${id}`); continue; }
      const txt = lines.slice(blk.start, blk.end + 1).join("\n");
      const indent = (lines[blk.start].match(/^\s*/) || [""])[0];
      const obj = evalLiteral(txt);
      for (const c of changes) {
        if (c.field === "extra") {
          // 整块替换：留下核心键 + id/tier/icon，其余效果键全部按草稿重灌
          for (const k of Object.keys(obj)) {
            if (!SKILL_CORE.has(k) && !["id", "tier", "icon"].includes(k)) delete obj[k];
          }
          Object.assign(obj, c.to);
        } else {
          obj[c.field] = c.to;
        }
      }
      const order = ["id", "label", "tier", "kind", "cat", "attr", "icon"];
      const keys = [...order.filter((k) => obj[k] !== undefined), ...Object.keys(obj).filter((k) => !order.includes(k))];
      const out = [`${indent}{`];
      for (const k of keys) out.push(`${indent}  ${KEYS_RE.test(k) ? k : JSON.stringify(k)}: ${rv(obj[k])},`);
      out.push(`${indent}},`);
      lines.splice(blk.start, blk.end - blk.start + 1, ...out);
    }
    writeLines(SOURCES.alchemy, lines);
    console.log(`已写 ${rel(SOURCES.alchemy)}（PROFICIENCY_SKILLS）`);
  }

  for (const w of warnings) console.log(`  ⚠ ${w}`);

  // 写完自检：spawn 自己跑 --verify
  console.log(`\n复查中…`);
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), "--verify"], { stdio: "inherit" });
  if (r.status !== 0) {
    console.error(`\n复查没通过（exit ${r.status}）。备份在 ${rel(bakDir)}，可以逐字节还原。`);
    process.exit(1);
  }
  console.log(`\n写回完成，复查 0 差异。`);
  console.log(`⚠️ 3203 要重启才生效（core 是启动时 import 的）。`);
  process.exit(0);
}

// 小常量段：`export const NAME = {` … `};`
function sectionRangeKV(lines, name) {
  const head = new RegExp(`^export const ${name} = \\{`);
  let start = -1;
  for (let i = 0; i < lines.length; i++) if (head.test(lines[i])) { start = i; break; }
  if (start < 0) throw new Error(`找不到段 ${name}`);
  for (let i = start + 1; i < lines.length; i++) if (/^\};/.test(lines[i])) return { start, end: i };
  throw new Error(`段 ${name} 没闭合`);
}

// ────────────────────────────────── --verify ──────────────────────────────────

if (VERIFY) {
  // 重新读一遍草稿与源码，确认 PLAN 应该为空（= 已经写进去了）
  const out = PLAN.length;
  if (out) {
    console.log(`\n复查：仍有 ${out} 处差异，写回没生效。`);
    for (const c of PLAN.slice(0, 20)) console.log(`  ✗ ${KIND_LABEL[c.kind]} ${c.id}.${c.field}: ${fmt(c.from)} → ${fmt(c.to)}`);
    process.exit(1);
  }
  console.log(`\n复查：0 差异。`);
  process.exit(0);
}

if (!WRITE && !VERIFY) {
  console.log(`\n以上是预览。确认没问题后跑：node scripts/apply-content.mjs --write`);
  process.exit(ERRORS.length ? 1 : 0);
}
