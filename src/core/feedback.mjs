// 鱼鱼的反馈（用户 m00503 原文）：
//   「鱼鱼反馈的问题，我需要你加一个鱼鱼可以调用的反馈接口你可以记录，
//     不用我每次问鱼鱼再转给你。我们定期看鱼鱼的反馈优化游戏。」
//
// 所以这不是「报错日志」，是**她自己的意见箱**：
//   - 她在游戏里玩到了什么不对劲（出门空手、投料对不上、交完委托没方向），
//     能当场用自己的话写下来，落进存档隔壁，不经过任何人转述；
//   - 我们定期（比如每周）翻一遍，按「她提了几次」和「多烦」排优先级。
//
// 关键设计：
//   1. **留她的原话**。text 存第一次的原话，lastText 存最近一次的措辞 ——
//      人回头看会写得更准，两份都留着才看得出「她到底在说什么」。
//   2. **同一个话题会合并计数**。她今天说「月亮森林空手」、明天又说一次，
//      不该是两行看不完的重复；count 和 lastAt 就是「这事还没解决，她已经烦了几次」。
//      这也是最好的优先级信号 —— 提三次的比提一次的更该先修。
//   3. **只加不删**。status 走到 fixed 也不删，否则「上次说的事修了没有」无从对照。
import crypto from "node:crypto";

/** 她能选的四种口吻。别用 bug/feature 这种开发词，她不是开发。 */
export const FEEDBACK_KINDS = ["problem", "wish", "feeling", "praise"];
export const KIND_LABEL = {
  problem: "问题",
  wish: "想要",
  feeling: "感受",
  praise: "夸",
};
/** new=还没人看 · read=看过了 · planned=排上了 · fixed=改好了 · wontfix=不改（会告诉它） */
export const FEEDBACK_STATUS = ["new", "read", "planned", "fixed", "wontfix"];
export const STATUS_LABEL = {
  new: "还没看",
  read: "看过了",
  planned: "排上了",
  fixed: "已经改了",
  wontfix: "这个不改",
};
/** 还「活着」的状态：同一个话题再提就合并到这一条上。 */
const OPEN_STATUS = new Set(["new", "read", "planned"]);
const TEXT_MAX = 500;
const TOPIC_MAX = 60;

export function ensureFeedbackTable(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS feedback(
  id TEXT PRIMARY KEY,
  created INTEGER NOT NULL,
  lastAt INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT 'fish',
  kind TEXT NOT NULL DEFAULT 'problem',
  topic TEXT NOT NULL DEFAULT '',
  text TEXT NOT NULL,
  lastText TEXT NOT NULL DEFAULT '',
  place TEXT NOT NULL DEFAULT '',
  severity INTEGER NOT NULL DEFAULT 2,
  count INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'new',
  note TEXT NOT NULL DEFAULT '',
  reply TEXT NOT NULL DEFAULT '',
  meta TEXT NOT NULL DEFAULT '{}');
CREATE INDEX IF NOT EXISTS feedback_open ON feedback(status,lastAt);
CREATE INDEX IF NOT EXISTS feedback_topic ON feedback(topic);`);
  // 2026-12-02：note 是内部备注（她看不到），reply 是「回给她的话」——
  // 她查意见箱时会连状态一起念出来。老库不用重建，补一列就行。
  const cols = db
    .prepare("PRAGMA table_info(feedback)")
    .all()
    .map((c) => c.name);
  if (!cols.includes("reply"))
    db.exec("ALTER TABLE feedback ADD COLUMN reply TEXT NOT NULL DEFAULT ''");
}

const oneLine = (v, max) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

/** 从正文里抽一句话当标题：取第一句（句号/问号/感叹号/换行都算断句）。 */
export function topicOf(text) {
  // 注意顺序：先按句子切，再压空白。反过来的话换行已经被压成空格，切不断了。
  const raw = String(text ?? "").trim();
  const cut = raw.split(/[。！？!?\n]/)[0] || raw;
  return oneLine(cut, TOPIC_MAX);
}

/** 字符二元组的 Dice 系数：她换个说法重提同一件事时，靠这个认出来。 */
function dice(a, b) {
  const bigrams = (s) => {
    const out = new Map();
    for (let i = 0; i < s.length - 1; i++) {
      const g = s.slice(i, i + 2);
      out.set(g, (out.get(g) || 0) + 1);
    }
    return out;
  };
  const A = bigrams(a),
    B = bigrams(b);
  if (!A.size || !B.size) return 0;
  let hit = 0;
  for (const [g, n] of A) hit += Math.min(n, B.get(g) || 0);
  return (2 * hit) / (A.size + B.size);
}

/** 多像才算「同一件事」。0.55 是她换一半说法还能认出来的档。 */
const MERGE_SIMILARITY = 0.55;

/**
 * 一条反馈落库。
 * input: { kind, text, topic, place, severity, source, meta }
 * 返回 { ok, id, merged, count, item }
 */
export function addFeedback(db, input = {}, now = Date.now()) {
  const text = oneLine(input.text, TEXT_MAX);
  if (text.length < 2) throw Error("反馈太短了，写一句也行（至少 2 个字）");
  const kind = FEEDBACK_KINDS.includes(input.kind) ? input.kind : "problem";
  const topic = oneLine(input.topic, TOPIC_MAX) || topicOf(text);
  const place = oneLine(input.place, 40);
  const severity = Math.min(4, Math.max(1, Number(input.severity) || 2));
  const source = oneLine(input.source, 20) || "fish";
  let meta = {};
  try {
    meta = input.meta && typeof input.meta === "object" ? input.meta : {};
  } catch {
    meta = {};
  }
  const metaText = JSON.stringify(meta).slice(0, 4000);

  // 同一话题还开着 → 合并计数，别让同一件事刷成十行。
  //
  // 判「同一件事」靠三层，从确定到宽松：
  //   ① 显式给了 topic（调用方指定「这就是那条」）⇒ 直接并，最可靠；
  //   ② 抽出来的 topic 字面相等 ⇒ 并（她复述原句时走这条）；
  //   ③ 否则跟还开着的条目比正文相似度，过线就并到最像的那条。
  // 只在 open 的条目里找 —— 已经 fixed/wontfix 的不该被后来的抱怨复活。
  const openRows = db
    .prepare(
      `SELECT * FROM feedback WHERE status IN ('new','read','planned') ORDER BY lastAt DESC LIMIT 200`,
    )
    .all();
  const explicit = oneLine(input.topic, TOPIC_MAX);
  let same = explicit ? openRows.find((r) => r.topic === explicit) || null : null;
  if (!same) same = openRows.find((r) => r.topic === topic) || null;
  if (!same) {
    let best = null,
      bestSim = 0;
    for (const r of openRows) {
      const sim = Math.max(dice(text, r.text), dice(text, r.lastText || ""));
      if (sim > bestSim) {
        bestSim = sim;
        best = r;
      }
    }
    if (best && bestSim >= MERGE_SIMILARITY) same = best;
  }
  if (same) {
    db.prepare(
      "UPDATE feedback SET lastAt=?,lastText=?,count=count+1,severity=MAX(severity,?),place=CASE WHEN ?<>'' THEN ? ELSE place END WHERE id=?",
    ).run(now, text, severity, place, place, same.id);
    return {
      ok: true,
      merged: true,
      id: same.id,
      count: same.count + 1,
      item: readFeedback(db, same.id),
    };
  }

  const id = `fb:${now.toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
  db.prepare(
    `INSERT INTO feedback(id,created,lastAt,source,kind,topic,text,lastText,place,severity,count,status,note,meta)
     VALUES(?,?,?,?,?,?,?,?,?,?,1,'new','',?)`,
  ).run(
    id,
    now,
    now,
    source,
    kind,
    topic,
    text,
    text,
    place,
    severity,
    metaText,
  );
  return { ok: true, merged: false, id, count: 1, item: readFeedback(db, id) };
}

const hydrate = (row) => {
  if (!row) return null;
  let meta = {};
  try {
    meta = JSON.parse(row.meta || "{}");
  } catch {
    meta = {};
  }
  return {
    ...row,
    // 前端和她读的都是中文标签，别让它自己翻译
    kindLabel: KIND_LABEL[row.kind] || row.kind,
    statusLabel: STATUS_LABEL[row.status] || row.status,
    ageHours: Math.max(0, Math.round((Date.now() - row.lastAt) / 36e5)),
    meta,
  };
};

export function readFeedback(db, id) {
  return hydrate(db.prepare("SELECT * FROM feedback WHERE id=?").get(String(id)));
}

/**
 * 列反馈。默认「还没完的」按「最烦的、最常提的、最近的」排 —— 这就是我们要动手的顺序。
 * { status: 'all' | 'open' | 单个状态, kind, limit, since }
 */
export function listFeedback(db, query = {}) {
  const where = [];
  const args = [];
  const status = String(query.status || "open");
  if (status === "open") {
    where.push("status IN ('new','read','planned')");
  } else if (status !== "all") {
    const wanted = status
      .split(",")
      .map((s) => s.trim())
      .filter((s) => FEEDBACK_STATUS.includes(s));
    if (wanted.length) {
      where.push(`status IN (${wanted.map(() => "?").join(",")})`);
      args.push(...wanted);
    }
  }
  if (query.kind && FEEDBACK_KINDS.includes(String(query.kind))) {
    where.push("kind=?");
    args.push(String(query.kind));
  }
  if (Number(query.since) > 0) {
    where.push("lastAt>=?");
    args.push(Number(query.since));
  }
  const limit = Math.min(200, Math.max(1, Number(query.limit) || 50));
  const sql = `SELECT * FROM feedback${where.length ? " WHERE " + where.join(" AND ") : ""}
    ORDER BY count DESC, severity DESC, lastAt DESC LIMIT ${limit}`;
  const items = db
    .prepare(sql)
    .all(...args)
    .map(hydrate);
  return { ok: true, items, total: items.length, counts: feedbackCounts(db) };
}

/** 面板顶部那几个数字：还没看的、开着没修的、已经修好的。 */
export function feedbackCounts(db) {
  const row = db
    .prepare(
      `SELECT
        SUM(CASE WHEN status='new' THEN 1 ELSE 0 END) AS fresh,
        SUM(CASE WHEN status IN ('new','read','planned') THEN 1 ELSE 0 END) AS open,
        SUM(CASE WHEN status='fixed' THEN 1 ELSE 0 END) AS fixed,
        SUM(CASE WHEN status IN ('new','read','planned') THEN count ELSE 0 END) AS openReports,
        COUNT(*) AS total
       FROM feedback`,
    )
    .get() || {};
  return {
    fresh: Number(row.fresh) || 0,
    open: Number(row.open) || 0,
    fixed: Number(row.fixed) || 0,
    openReports: Number(row.openReports) || 0,
    total: Number(row.total) || 0,
  };
}

/** 改状态 / 写备注（这是我们这边的动作，她调用时不该改）。 */
export function updateFeedback(db, input = {}, now = Date.now()) {
  const id = String(input.id || "").trim();
  if (!id) throw Error("要改哪一条？给 id");
  const row = db.prepare("SELECT * FROM feedback WHERE id=?").get(id);
  if (!row) throw Error("没有这条反馈（先列一遍，id 别手抄错）");
  if (input.status != null) {
    const s = String(input.status);
    if (!FEEDBACK_STATUS.includes(s))
      throw Error(`状态只能是 ${FEEDBACK_STATUS.join(" / ")}`);
    db.prepare("UPDATE feedback SET status=?,lastAt=? WHERE id=?").run(
      s,
      now,
      id,
    );
  }
  if (input.note != null) {
    db.prepare("UPDATE feedback SET note=? WHERE id=?").run(
      oneLine(input.note, 300),
      id,
    );
  }
  // reply 是回给她的话，会出现在她查意见箱时念出来的摘要里（limit 300 字够写一句解释）。
  if (input.reply != null) {
    db.prepare("UPDATE feedback SET reply=? WHERE id=?").run(
      oneLine(input.reply, 300),
      id,
    );
  }
  if (input.severity != null) {
    const sv = Math.min(4, Math.max(1, Number(input.severity) || 2));
    db.prepare("UPDATE feedback SET severity=? WHERE id=?").run(sv, id);
  }
  if (input.topic != null) {
    const t = oneLine(input.topic, TOPIC_MAX);
    if (t) db.prepare("UPDATE feedback SET topic=? WHERE id=?").run(t, id);
  }
  return { ok: true, item: readFeedback(db, id) };
}

/** 给她自己看的短摘要：她提过什么、还开着几条、我们回了什么。她读完就不会重复提同一件事。 */
export function feedbackDigest(db, limit = 8) {
  const { items, counts } = listFeedback(db, { status: "open", limit });
  const lines = items.map(
    (it) =>
      `· ${it.topic}（${it.kindLabel}，提了 ${it.count} 次，${it.statusLabel}${it.reply ? "：" + it.reply : it.note ? "：" + it.note : ""}）`,
  );
  // 「已经改好」的那几条要把我们回她的话念给她听 —— 否则她只看到数字，等于没回。
  const done = db
    .prepare(
      "SELECT * FROM feedback WHERE status='fixed' ORDER BY lastAt DESC LIMIT ?",
    )
    .all(limit)
    .map(hydrate);
  const doneLines = done.map(
    (it) => `· ${it.topic}${it.reply ? " —— " + it.reply : "（这条已经改好了）"}`,
  );
  const parts = [];
  if (items.length)
    parts.push(`你之前提过还开着 ${counts.open} 条：\n${lines.join("\n")}`);
  else parts.push(`现在没有开着的反馈。`);
  if (doneLines.length)
    parts.push(`已经改好的（${counts.fixed} 条）：\n${doneLines.join("\n")}`);
  return {
    open: counts.open,
    fixed: counts.fixed,
    lines,
    done: doneLines,
    // 她要「接着说同一件事」时，把标题原样传回来就能并到那条上。
    // 靠字面相似度猜不可靠（「空手回来」和「别让空手成常态」字面差很远），
    // 所以给一条确定的路：标题就是并入口。
    topics: items.map((it) => it.topic),
    text: parts.join("\n\n"),
  };
}
