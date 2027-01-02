import { DatabaseSync } from "node:sqlite";
import { EventEmitter } from "node:events";
import zlib from "node:zlib";
import { initial, settle, apply, publicWorld } from "./world.mjs";
import { bulletinFor } from "./bulletin-events.mjs";
import { isQuiet, nextQuietEnd } from "./clock.mjs";
import { Arcade } from "./arcade.mjs";
export class Store extends EventEmitter {
  constructor(file = ":memory:", clock = Date.now) {
    super();
    this.clock = clock;
    this.db = new DatabaseSync(file);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS world(id INTEGER PRIMARY KEY CHECK(id=1),json TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,revision INTEGER NOT NULL,json TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS requests(actor TEXT NOT NULL,id TEXT NOT NULL,result TEXT NOT NULL,PRIMARY KEY(actor,id));
 CREATE TABLE IF NOT EXISTS outbox(id TEXT PRIMARY KEY,kind TEXT NOT NULL,payload TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',attempts INTEGER NOT NULL DEFAULT 0,due INTEGER NOT NULL,started INTEGER,result TEXT);
 CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);`);
    this.db
      .prepare("INSERT OR IGNORE INTO world VALUES(1,?)")
      .run(JSON.stringify(initial(clock())));
    if (this.raw().schema !== 1) throw Error("不支持的存档版本，禁止自动重建");
    // 2026-12-30 审计：requests 以前只存整份 publicWorld 的 result、没有时间、也不清理，
    // 线上一个月涨到 8.6GB（全是每命令 ~2MB 的整份结果）。这里做两件事：
    //   ① 加 at 列（毫秒时间戳；老行留 NULL，按 rowid 兜底），用于按龄清理；
    //   ② 新请求的 result 改成 gzip+base64 存（2MB 的 publicWorld 压到 ~100KB），
    //      幂等重放时解压还原，调用方拿到的还是同一份结果。老行（明文 JSON）照旧可读。
    // 加列要幂等：ALTER TABLE 重复跑会报错，所以先用 table_info 看一眼。
    this.hasReqAt = false;
    try {
      const cols = this.db.prepare("PRAGMA table_info(requests)").all().map((c) => c.name);
      if (!cols.includes("at")) this.db.exec("ALTER TABLE requests ADD COLUMN at INTEGER");
      this.db.exec("CREATE INDEX IF NOT EXISTS requests_at ON requests(at)");
      this.hasReqAt = true;
    } catch (e) {
      this.hasReqAt = false;
    }
    this.arcade = new Arcade(this);
    // 启动时清一次过期请求（默认只留最近 7 天；老库里 at 为 NULL 的行按 rowid 前 500 保留）
    try { this.pruneRequests(); } catch { /* 只读库等场景忽略 */ }
    // 老库里已经排着的、落在夜里的消息任务，统一挪到早上 7 点（用户 m11068）。
    for (const row of this.db
      .prepare(
        "SELECT id,due FROM outbox WHERE status='pending' AND kind IN ('bulletin','share')",
      )
      .all()) {
      if (isQuiet(row.due))
        this.db
          .prepare("UPDATE outbox SET due=? WHERE id=?")
          .run(nextQuietEnd(row.due), row.id);
    }
  }
  raw() {
    return JSON.parse(
      this.db.prepare("SELECT json FROM world WHERE id=1").get().json,
    );
  }
  transact(command, actor = { id: "clock", system: true }) {
    const now = this.clock();
    // 2027-01-02 性能修复：网页有 WebSocket revision 推送，5 秒轮询只是兜底；
    // 原来每次无命令轮询也跑 BEGIN IMMEDIATE + 两次全量 JSON.stringify + publicWorld（~500ms CPU），
    // 多个标签页或并发触发时把 Node 事件循环彻底堵死，图片自然加载极慢。
    // 现在无命令读取若距上次快照 <1000ms 且 revision 未变，直接复用上次 publicWorld 缓存（只刷新 serverTime）。
    if (!command) {
      const c = this._snapCache;
      if (c && now - c.at < 1000) {
        const w = this.raw();
        if (w.revision === c.revision) {
          return { ...c.result, serverTime: now };
        }
      }
    }
    const events = [];
    let result;
    this.db.exec("BEGIN IMMEDIATE");
    try {
      if (command) {
        if (!/^[a-zA-Z0-9:_-]{10,120}$/.test(command.requestId || ""))
          throw Error("请求编号无效");
        const found = this.db
          .prepare("SELECT result FROM requests WHERE actor=? AND id=?")
          .get(actor.id, command.requestId);
        if (found) {
          this.db.exec("COMMIT");
          const raw = String(found.result);
          if (raw.startsWith("gz:")) return JSON.parse(zlib.gunzipSync(Buffer.from(raw.slice(3), "base64")).toString());
          return JSON.parse(raw);
        }
      }
      const w = this.raw(),
        before = JSON.stringify(w);
      if (command || now - w.settledAt >= 1000) settle(w, now, events);
      if (command) apply(w, command, actor, now, events);
      if (JSON.stringify(w) !== before) {
        w.revision++;
        w.updatedAt = now;
        this.db
          .prepare("UPDATE world SET json=? WHERE id=1")
          .run(JSON.stringify(w));
        for (const e of events) {
          this.db
            .prepare("INSERT INTO events VALUES(?,?,?)")
            .run(e.id, w.revision, JSON.stringify(e));
          if (e.type === "returned") {
            const trip = w.travel.pending.find((t) => t.id === e.data.tripId);
            this.enqueue("photo:" + trip.id, "photo", { tripId: trip.id }, now);
          }
          // 全流程播报（用户 m06948）：每个关键节点排一条 bulletin 任务，由适配层
          // 生成「一句话 + 一张图」发到群里。这里只管排队，发不发由适配层决定。
          const bulletin = bulletinFor(e, w);
          if (bulletin)
            this.enqueue(bulletin.id, "bulletin", bulletin.payload, now);
        }
      }
      result = {
        ok: true,
        ...publicWorld(w, now),
        drawing: this.drawingState(),
        arcade: this.arcade.summary(),
        // 本次指令实际产生的事件列表（2027-01-02）：前端可能先收到 WS 更高 revision 的广播，
        // 导致 action 响应被 revision 过滤丢弃；带上本次事件数据后，界面直接从它读本次结果，不受时序影响。
        appliedEvents: command ? events : [],
      };
      if (command) {
        // 2026-12-30：pressure 压缩存（老行是明文，读时两种都认）
        const packed = "gz:" + zlib.gzipSync(Buffer.from(JSON.stringify(result))).toString("base64");
        this.db
          .prepare("INSERT INTO requests VALUES(?,?,?,?)")
          .run(actor.id, command.requestId, packed, now);
      }
      this.db.exec("COMMIT");
      if (w.revision !== JSON.parse(before).revision)
        this.emit("change", { revision: w.revision });
      if (!command) this._snapCache = { at: now, revision: w.revision, result };
      else this._snapCache = null;
      return result;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  snapshot() {
    return this.transact();
  }
  enqueue(id, kind, payload, due = this.clock()) {
    // 别半夜发消息（用户 m11068；m14499 定稿「11点之后到早上8点不发」）：
    // 23:00~08:00 之间要发的东西压到早上 8 点，早上一次性补上。
    // 消息类（bulletin / share）才这样，生图任务照常跑。
    if ((kind === "bulletin" || kind === "share") && isQuiet(due))
      due = nextQuietEnd(due);
    this.db
      .prepare(
        "INSERT OR IGNORE INTO outbox(id,kind,payload,due) VALUES(?,?,?,?)",
      )
      .run(id, kind, JSON.stringify(payload), due);
  }
  // Claim before external effects. A crash or ambiguous send is never retried automatically.
  claim(kind) {
    if (kind === "photo" && this.drawingState().waiting) return null;
    const now = this.clock();
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const row = this.db
        .prepare(
          "SELECT * FROM outbox WHERE kind=? AND status='pending' AND due<=? ORDER BY due LIMIT 1",
        )
        .get(kind, now);
      if (row)
        this.db
          .prepare(
            "UPDATE outbox SET status='attempted',attempts=attempts+1,started=? WHERE id=?",
          )
          .run(now, row.id);
      this.db.exec("COMMIT");
      return row ? { ...row, payload: JSON.parse(row.payload) } : null;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  claimId(id) {
    const row = this.db
      .prepare(
        "SELECT * FROM outbox WHERE id=? AND status='pending' AND due<=?",
      )
      .get(id, this.clock());
    if (!row || (row.kind === "photo" && this.drawingState().waiting))
      return null;
    const r = this.db
      .prepare(
        "UPDATE outbox SET status='attempted',attempts=attempts+1,started=? WHERE id=? AND status='pending'",
      )
      .run(this.clock(), id);
    return r.changes ? { ...row, payload: JSON.parse(row.payload) } : null;
  }
  finish(id, status = "done", result = "") {
    this.db
      .prepare("UPDATE outbox SET status=?,result=? WHERE id=?")
      .run(status, String(result).slice(0, 300), id);
  }
  pauseDrawingProvider(provider, retryAfterMs, verificationRequired = false) {
    const key =
      provider === "doubao" ? "drawingFallbackCooldown" : "drawingCooldown";
    const delay = Math.min(
      48 * 3600000 + 300000,
      Math.max(
        60000,
        Number.isFinite(retryAfterMs) ? retryAfterMs : 24 * 3600000,
      ),
    );
    this.db
      .prepare(
        "INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      )
      .run(
        key,
        JSON.stringify({ retryAt: this.clock() + delay, verificationRequired }),
      );
  }
  drawingState() {
    const read = (key) => {
      const row = this.db
        .prepare("SELECT value FROM meta WHERE key=?")
        .get(key);
      return row ? JSON.parse(row.value) : null;
    };
    const gpt = read("drawingCooldown"),
      backup = read("drawingFallbackCooldown");
    const limited = gpt?.retryAt > this.clock(),
      blocked = backup?.verificationRequired || backup?.retryAt > this.clock();
    // 主画师就是豆包时（config.drawing.provider = "doubao"），豆包自己的闸门才是
    // 真闸门 —— 以前这里只看 gpt 有没有被限流，gpt 没被限就直接 return waiting:false，
    // 于是豆包的「需要网页验证」永远不算数，photoTimer 照常 claim、照常被风控打回、
    // 又把闸门写回去，卡了三天（2026-11-10 修，用户 m00790 选 A）。
    if (this.drawingPrimary === "doubao") {
      if (blocked)
        return {
          waiting: true,
          provider: "doubao",
          retryAt: backup?.retryAt || this.clock(),
          verificationRequired: !!backup?.verificationRequired,
          reason: backup?.verificationRequired
            ? "豆包需要完成网页验证"
            : "豆包生图额度等待恢复",
        };
      return { waiting: false, provider: "doubao" };
    }
    if (!limited) return { waiting: false, provider: "gpt" };
    if (this.drawingFallback && !blocked)
      return {
        waiting: false,
        gptLimited: true,
        gptRetryAt: gpt.retryAt,
        fallbackProvider: "doubao",
        reason: "GPT额度等待恢复，使用豆包保底",
      };
    return {
      waiting: true,
      gptLimited: true,
      gptRetryAt: gpt.retryAt,
      retryAt: Math.min(
        gpt.retryAt,
        backup?.verificationRequired
          ? gpt.retryAt
          : backup?.retryAt || gpt.retryAt,
      ),
      verificationRequired: !!(
        this.drawingFallback && backup?.verificationRequired
      ),
      reason:
        this.drawingFallback && backup?.verificationRequired
          ? "GPT额度等待恢复，豆包需要网页验证"
          : "GPT生图额度已用完，等待重置",
    };
  }
  retryPhoto(
    id,
    {
      reason = "绘图任务未完成",
      retryAfterMs = 2 * 3600000,
      rateLimited = false,
      provider = "gpt",
      verificationRequired = false,
    } = {},
  ) {
    let due =
      this.clock() +
      Math.min(
        48 * 3600000 + 300000,
        Math.max(
          60000,
          Number.isFinite(retryAfterMs) ? retryAfterMs : 2 * 3600000,
        ),
      );
    if (provider === "doubao" && this.drawingState().gptLimited)
      due = Math.min(
        this.drawingState().gptRetryAt,
        verificationRequired ? this.drawingState().gptRetryAt : due,
      );
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db
        .prepare(
          "UPDATE outbox SET status=CASE WHEN ? OR attempts<3 THEN 'pending' ELSE 'abandoned' END,due=?,result=? WHERE id=? AND kind='photo'",
        )
        .run(rateLimited || verificationRequired ? 1 : 0, due, reason, id);
      if (rateLimited || verificationRequired)
        this.pauseDrawingProvider(provider, retryAfterMs, verificationRequired);
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
  /** 清理 requests 老行。days=保留天数（默认 7）；keep=至少保留最近多少行（默认 500）。 */
  pruneRequests(days = 7, keep = 500) {
    if (!this.hasReqAt) return 0;
    const cutoff = this.clock() - days * 86400000;
    // 保留最近 keep 行（按 rowid），其余按 at（没有 at 的老行视为最旧）清理。
    const mc = this.db.prepare("SELECT rowid AS r FROM requests ORDER BY rowid DESC LIMIT 1").get();
    if (!mc) return 0;
    const minRow = this.db
      .prepare("SELECT rowid AS r FROM requests ORDER BY rowid DESC LIMIT 1 OFFSET ?")
      .get(keep - 1);
    let deleted = 0;
    if (minRow) {
      const r = this.db
        .prepare("DELETE FROM requests WHERE rowid < ? AND (at IS NULL OR at < ?)")
        .run(minRow.r, cutoff);
      deleted = Number(r.changes) || 0;
    }
    return deleted;
  }
  close() {
    this.db.close();
  }
}
