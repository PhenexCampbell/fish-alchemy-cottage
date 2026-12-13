// 更新说明（2026-12-01 用户 m03682 原话）：
//   「看看有没有你给鱼鱼的留言或者写更新说明的地方，比如你修正了bug之后鱼鱼能够查到你修了 / 她会反馈」
//
// 所以这是「我 → 她」的那条通道，和 feedback.mjs（她 → 我）成对：
//   - 修完一个 bug、加了一样东西，我在这里写一条**她看得懂**的说明；
//   - 她下次唤醒可以查「最近改了什么」、「哪几条她还没看过」；
//   - 每条能挂一个 feedback id —— 她提的那条被修了，她能直接看到「你提的这条，已经改好了」。
//
// 关键设计：
//   1. **写给她看，不是写 changelog**。不写文件名、不写函数名、不写「重构」这种词；
//      写「哪儿变了、你下次玩会感觉到什么」。
//   2. **id 是我给的稳定串**（不是自增），同一条改文案时 INSERT OR IGNORE 不会重复入库。
//   3. **seen 是她那边的已读标记**，不是我的。她查过之后置 1；这样「还有几条没看」是真的。
//   4. **不删**。她翻旧账时要能查到三个月前改过什么。
import crypto from "node:crypto";

/** 四种口吻：修好了 / 新加的 / 改了 / 说一句。别用 feat/fix 这种词，她不是开发。 */
export const DEVLOG_KINDS = ["fix", "add", "change", "note"];
export const DEVKIND_LABEL = {
  fix: "修好了",
  add: "新加的",
  change: "改了",
  note: "说一句",
};
const TITLE_MAX = 40;
const TEXT_MAX = 300;

export function ensureDevLogTable(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS dev_log(
  id TEXT PRIMARY KEY,
  at INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'fix',
  title TEXT NOT NULL,
  text TEXT NOT NULL DEFAULT '',
  feedback TEXT NOT NULL DEFAULT '',
  seen INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS dev_log_at ON dev_log(at);`);
}

const oneLine = (v, max) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

/**
 * 写一条更新说明。
 * input: { id?, kind, title, text, feedback?, at? }
 * id 给了就按 id 幂等（同一条重复写不会变成两条）。
 */
export function addDevLog(db, input = {}, now = Date.now()) {
  const title = oneLine(input.title, TITLE_MAX);
  if (title.length < 2) throw Error("标题太短了（至少 2 个字），她得看得懂改了什么");
  const kind = DEVLOG_KINDS.includes(input.kind) ? input.kind : "fix";
  const text = oneLine(input.text, TEXT_MAX);
  const feedback = oneLine(input.feedback, 80);
  const at = Number(input.at) || now;
  const id = oneLine(input.id, 60) || `dl:${at.toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
  const r = db
    .prepare(
      `INSERT OR IGNORE INTO dev_log(id,at,kind,title,text,feedback,seen) VALUES(?,?,?,?,?,?,0)`,
    )
    .run(id, at, kind, title, text, feedback);
  return { ok: true, created: r.changes > 0, item: readDevLog(db, id) };
}

const hydrate = (row) =>
  row
    ? {
        ...row,
        kindLabel: DEVKIND_LABEL[row.kind] || row.kind,
        seen: !!row.seen,
        ageHours: Math.max(0, Math.round((Date.now() - row.at) / 36e5)),
      }
    : null;

export function readDevLog(db, id) {
  return hydrate(db.prepare("SELECT * FROM dev_log WHERE id=?").get(String(id)));
}

/** 列更新说明。新的在前。{ limit, since, unseenOnly } */
export function listDevLog(db, query = {}) {
  const where = [];
  const args = [];
  if (Number(query.since) > 0) {
    where.push("at>=?");
    args.push(Number(query.since));
  }
  if (query.unseenOnly) where.push("seen=0");
  if (query.feedback) {
    where.push("feedback=?");
    args.push(String(query.feedback));
  }
  const limit = Math.min(200, Math.max(1, Number(query.limit) || 50));
  const items = db
    .prepare(
      `SELECT * FROM dev_log${where.length ? " WHERE " + where.join(" AND ") : ""}
       ORDER BY at DESC, id DESC LIMIT ${limit}`,
    )
    .all(...args)
    .map(hydrate);
  return { ok: true, items, total: items.length, unread: devlogUnread(db) };
}

export function devlogUnread(db) {
  const r = db.prepare("SELECT COUNT(*) AS n FROM dev_log WHERE seen=0").get() || {};
  return Number(r.n) || 0;
}

/** 她查过之后标记已读。ids 为空 = 全部标记。 */
export function markDevLogSeen(db, ids) {
  const list = Array.isArray(ids) ? ids.map((x) => String(x).trim()).filter(Boolean) : [];
  if (!list.length) {
    const r = db.prepare("UPDATE dev_log SET seen=1 WHERE seen=0").run();
    return { ok: true, marked: Number(r.changes) || 0 };
  }
  const stmt = db.prepare("UPDATE dev_log SET seen=1 WHERE id=?");
  let marked = 0;
  for (const id of list) marked += Number(stmt.run(id).changes) || 0;
  return { ok: true, marked };
}

/**
 * 给她看的摘要：最近改了什么、哪几条还没看。
 * 只给 title + 一句 text，不给她看 id 列表撑上下文 —— 她要全文可以再查。
 */
export function devlogDigest(db, limit = 6) {
  const items = listDevLog(db, { limit }).items;
  const unread = devlogUnread(db);
  const unreadHere = items.filter((it) => !it.seen).length;
  const lines = items.map(
    (it) => `· [${it.kindLabel}] ${it.title}${it.text ? "：" + it.text : ""}`,
  );
  return {
    unread,
    total: items.length,
    lines,
    items: items.map((it) => ({ id: it.id, kind: it.kind, title: it.title, text: it.text, seen: it.seen })),
    text: items.length
      ? `最近改了 ${items.length} 条${unreadHere ? `（这 ${items.length} 条里 ${unreadHere} 条你还没看过${unread > unreadHere ? `；全部加起来还有 ${unread} 条没看` : ""}）` : ""}：\n${lines.join("\n")}\n（想看更早的可以带 limit；这些是我这边的记录，你玩的时候感觉到不一样就是改了。）`
      : "暂时还没有更新说明。",
  };
}
