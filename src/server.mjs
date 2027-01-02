import { albumCaption } from "./core/caption.mjs";
import { drawTravelPhoto } from "./photo-router.mjs";
import http from "node:http";
import zlib from "node:zlib";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { WebSocketServer } from "ws";
import { Store } from "./core/store.mjs";
import { PlayerStores } from "./core/player-stores.mjs";
import { dailyBulletinId } from "./core/bulletin-events.mjs";
import { planHomeWork } from "./core/autopilot.mjs";
import { commissionDayKey, QUIET_FROM, QUIET_TO } from "./core/clock.mjs";
import { config, ROOT } from "./config.mjs";
import { Weather } from "./weather.mjs";
import { PLACES } from "./core/world.mjs";
import { mapBaseline } from "./core/editor-baseline.mjs";
// 2027-01-01 方案④：地图编辑器「校验 → 应用」闭环（scripts/apply-map.mjs 子进程）
import { checkMapDraft, applyMapDraft } from "./map-apply.mjs";
import { evaluateSpot, TERRAIN_DEFAULTS } from "./core/spot-filter-eval.mjs";
import * as A from "./core/alchemy.mjs";
import { contentDefaults } from "./core/content-editor-data.mjs";
// 2026-11-19 用户 m01884：技能树编辑器（拖位置 / 定阶位 / 设前置）。
// 默认布局从 SKILL_TREE 现算，生效布局读 state/skilltree-layout.json。
import {
  skillTreeDefaults,
  layoutOf,
  validateLayout,
  describeReq,
  seriesOfGroup,
} from "./core/skilltree-data.mjs";
// 2026-11-20 用户 m03848：天赋树编辑器（改名 / 写说明 / 换图标 / 调顺序）。
// 用户原话「你加一个天赋树编辑器，我会写说明和改名字，你确定测试好后再补一个新图标」。
import {
  talentTreeDefaults,
  talentLayoutOf,
  validateTalentLayout,
} from "./core/talent-tree-data.mjs";
import { CITY_IDS, CITY, cityInfo, cityPlacesOf } from "./core/city.mjs";
import { liveAirshipPlaces } from "./core/airship.mjs";
import { salinEditorZones, salinOverviewRects } from "./core/salin-districts.mjs";
import { NATIONS } from "./core/region.mjs";
// 2026-11-19 用户 m00448 第 3 条：places 要吐 here（这一带是不是当前据点），
// 判据就是 regionPlace(id).city —— 与 world.mjs 的 depart() 据点门同一份数据。
import { regionPlace, isLiveSpot } from "./core/region.mjs";
import { tierOfLevel } from "./core/levels.mjs";
import {
  readEvents,
  journalDays,
  journalFor,
  journalBlocks,
} from "./core/journal.mjs";
import { safeDrawingFailure } from "./drawing.mjs";
// 「发到群里」（用户 m2841）：网页上点一下，把一件东西/一带地图发到播报群里。
// 这里只负责把任务塞进 outbox，真正的渲染和发送在 bridge-adapter.mjs。
import { SHOWCASE_KINDS, showcaseFor } from "./core/showcase.mjs";
// 鱼鱼的意见箱（用户 m00503）：她玩到不对劲的地方能自己写下来，落进存档旁边的
// feedback 表，我们定期翻。详见 core/feedback.mjs 开头的注释。
import {
  ensureFeedbackTable,
  addFeedback,
  listFeedback,
  updateFeedback,
  feedbackDigest,
} from "./core/feedback.mjs";
// 更新说明（2026-12-01 用户 m03682）：「你修正了 bug 之后鱼鱼能够查到你修了」。
// 这是「我 → 她」的通道，和上面 feedback（她 → 我）成对。
import {
  ensureDevLogTable,
  addDevLog,
  listDevLog,
  markDevLogSeen,
  devlogDigest,
} from "./core/devlog.mjs";

// 播报设置（用户 m14499 第 6 条 A）：网页上改，适配置层下一次读文件就生效。
// 存在 config.local.json 的 bulletin 段，和适配层共用同一份，不另建状态。
function publicBulletinSetting() {
  const live = config() || {};
  const b = live.bulletin || {};
  return {
    // 不写死任何群号（2026-11-12 打包共享前整理）：没配过就是空数组，
    // 前端会提示「还没配过 —— 在下面填一个群号或 QQ 号加进来」。
    targets: Array.isArray(b.targets) ? b.targets : [],
    at: String(b.at ?? live.ownerQQ ?? ""),
    muted: b.muted === true,
    // 攒着不发（用户 m15077）：等有人 @ 她问情况再一口气总结
    hold: b.hold === true,
  };
}

// 前端构建版本（用户 m00790 第 6 条 A：改完自动 reload，不用每次让人手动刷新）。
// 拿 dist/index.html 的 mtime+size 当版本号 —— 重新 build 一定会重写它，
// 而带哈希的 js/css 文件名本来就已经变了。客户端比对到不同就 location.reload()。
let buildCache = { key: "", at: 0, mtime: 0 };
function buildId() {
  const now = Date.now();
  if (now - buildCache.at < 2000) return buildCache.key;
  const file = path.join(ROOT, "dist", "index.html");
  let key = "";
  let mtime = 0;
  try {
    const st = fs.statSync(file);
    key = `${Math.round(st.mtimeMs)}-${st.size}`;
    mtime = Math.round(st.mtimeMs);
  } catch {
    key = "";
  }
  buildCache = { key, at: now, mtime };
  return key;
}

// 用户 m08490 选的 1A：页面右上角显示构建时间，一眼看出开的是不是最新那版。
// 复用 buildId() 的 statSync 结果（同一份 dist/index.html 的 mtime），不额外读文件。
function buildAt() {
  buildId();
  return buildCache.mtime || 0;
}

export function makeServer(c = config(), { store, fetcher = fetch } = {}) {
  fs.mkdirSync(path.join(ROOT, "state"), { recursive: true });
  store ??= new Store(path.resolve(ROOT, c.database || "state/world.db"));
  // 上游只认 c.bridge.enabled（旧桥接 3100 的 stage 补丁）来开复盘。
  // 本机用的是独立适配层（bridge-adapter.mjs，走 /internal/*），没有走 stage，
  // 所以额外允许 COTTAGE_ADAPTER=1 打开复盘 —— 不改上游默认行为。
  store.arcade.reviewAvailable =
    !!c.bridge?.enabled || process.env.COTTAGE_ADAPTER === "1";
  store.drawingFallback =
    (c.drawing?.provider || "gpt") === "gpt" &&
    c.drawing?.fallbackProvider === "doubao";
  // 主画师是谁：配置成 doubao 时，豆包自己的冷却/验证闸门才是有效闸门，
  // drawingState() 得按它算 waiting（2026-11-10 修，见 store.mjs drawingState）。
  store.drawingPrimary = c.drawing?.provider || "gpt";
  const limits = new Map();
  // Persist only token hashes; independent local players keep their records across restarts.
  store.db.exec(
    "CREATE TABLE IF NOT EXISTS game_guest_sessions(token_hash TEXT PRIMARY KEY,expires INTEGER NOT NULL)",
  );
  // QQ 身份验证（本机自带，不依赖旧桥接 3102 的 room-web）：
  // 网页生成一句「小屋验证 XXXXXXXX」→ 用户私聊鱼鱼发送 → 桥接收到就回调
  // `/internal/verify` 盖章 → 网页再查 identity 就变成已验证。
  // 只存哈希，明文验证码不落盘；claimed_qq 是「自己填的号」，不等于已证明。
  store.db.exec(
    "CREATE TABLE IF NOT EXISTS game_identities(token_hash TEXT PRIMARY KEY,claimed_qq TEXT NOT NULL DEFAULT '',verified_qq TEXT NOT NULL DEFAULT '',challenge_hash TEXT,challenge_until INTEGER NOT NULL DEFAULT 0,verified_at INTEGER NOT NULL DEFAULT 0,created INTEGER NOT NULL,last_seen INTEGER NOT NULL)",
  );
  // 鱼鱼的意见箱。和她自己的存档放在同一个 world.db 里（同一次备份、同一个文件），
  // 但**不参与 world 事务**：她写反馈失败绝不该回滚一次炼金。
  const players = new PlayerStores({ root: ROOT, primary: store, database: c.players?.database || "state/players", now: () => store.clock() });
  ensureFeedbackTable(store.db);
  ensureDevLogTable(store.db);
  const challengeLimits = new Map();
  const ownerQQ = String(c.ownerQQ || "");
  const identityOf = (row, extra = {}) => {
    const verifiedQQ = String(row?.verified_qq || "");
    return {
      ...extra,
      claimedQQ: String(row?.claimed_qq || ""),
      verified: !!verifiedQQ,
      qq: verifiedQQ,
      canReadDiary: extra.playerId ? extra.playerId === "host" && !!verifiedQQ && verifiedQQ === ownerQQ : !!verifiedQQ && !!ownerQQ && verifiedQQ === ownerQQ,
      hint: verifiedQQ
        ? "QQ身份已验证，私人对话关联本人记忆"
        : extra.hint || "访客模式；输入号码不等于身份验证",
    };
  };
  const maskQQ = (qq) =>
    /^\d{5,12}$/.test(qq) ? qq.slice(0, 3) + "****" + qq.slice(-3) : "";
  store.db
    .prepare("DELETE FROM game_guest_sessions WHERE expires<=?")
    .run(store.clock());
  const guestHash = (token) =>
    crypto.createHash("sha256").update(token).digest("hex");
  const allowed = new Set(c.allowedOrigins || []);
  const internal = (req) => {
    const a = Buffer.from(String(req.headers["x-game-adapter"] || "")),
      b = Buffer.from(c.adapterSecret || "");
    return (
      b.length >= 32 && a.length === b.length && crypto.timingSafeEqual(a, b)
    );
  };
  const originOK = (req) =>
    !req.headers.origin || allowed.has(req.headers.origin);
  const isLocalRequest = (req) => {
    const addr = String(req.socket?.remoteAddress || "");
    const host = String(req.headers.host || "").split(":")[0].toLowerCase();
    return ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(addr) && (host === "127.0.0.1" || host === "localhost");
  };
  async function legacy(req, route, body) {
    const r = await fetcher("http://127.0.0.1:3102/api/room-" + route, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: req.headers.cookie || "",
      },
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(route === "chat" ? 100000 : 10000),
    });
    return {
      status: r.status,
      body: await r.json(),
      cookie: r.headers.get("set-cookie"),
    };
  }
  const identityRow = (hash) =>
    store.db
      .prepare("SELECT * FROM game_identities WHERE token_hash=?")
      .get(hash) || null;
  const localSessionId = (req) =>
    String(req.headers.cookie || "").match(/game_guest=([a-f0-9]{64})/)?.[1] || "";
  async function actor(req) {
    const sid = localSessionId(req);
    const hash = sid && guestHash(sid);
    const localFound = hash ? players.actor(hash) : null;
    // 2027-01-02：以前只要 c.bridge.enabled 就直接问旧桥接(3102)要身份，
    // 导致「鱼鱼/测试/新访客」账号切换选完后又被旧桥接 cookie 覆盖回主存档。
    // 现在只要本服务有自己的有效会话（player_sessions），一律以本服务会话为准。
    if (localFound) {
      const row = identityRow(hash);
      if (row) {
        const verified = String(row.verified_qq || "");
        const isOwner = localFound.playerId === "host" && !!ownerQQ && verified === ownerQQ;
        return {
          ...localFound,
          id: hash,
          verifiedQQ: verified,
          identity: { ...localFound.identity, verified: !!verified && isOwner, qq: isOwner ? verified : "", canReadDiary: isOwner },
        };
      }
      return localFound;
    }
    if (c.bridge?.enabled) {
      let r;
      try {
        r = await legacy(req, "identity", {});
      } catch {
        return null;
      }
      if (!r.body.ok) return null;
      const identity = r.body.identity || {};
      return {
        id: crypto
          .createHash("sha256")
          .update(req.headers.cookie || "")
          .digest("hex"),
        playerId: "host",
        store,
        verifiedQQ: identity.verified ? identity.qq : "",
        identity,
      };
    }
    return null;
  }
  // connect-src 只放本机的话，局域网（192.168.x.x:3203）打开时 WebSocket 会被
  // CSP 拦掉，页面看着正常但永远不同步。把局域网来源也放进来（用户 m00476 第 1 条）。
  const connectSrc = ["'self'", "ws://127.0.0.1:*", "ws://localhost:*"]
    .concat(
      [...allowed]
        .map((o) => String(o).replace(/^http(s?):\/\//, "ws$1://"))
        .filter((o) => o.startsWith("ws://") || o.startsWith("wss://")),
    )
    .join(" ");
  const headers = {
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "content-security-policy":
      `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src ${connectSrc}; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`,
  };
  const server = http.createServer(async (req, res) => {
    const json = (v, status = 200, extra = {}) => {
      const body = Buffer.from(JSON.stringify(v), "utf8");
      const accept = String(req.headers["accept-encoding"] || "");
      // 2027-01-02 性能修复：大 JSON（如 3~4MB 的全量快照）原来裸发，内网/远程加载都很慢；
      // 超过 32KB 且客户端支持时用 gzip 快速压缩（level 1 只要 ~10ms，3MB 压到 ~120KB）。
      if (body.length > 32768 && accept.includes("gzip")) {
        const packed = zlib.gzipSync(body, { level: 1 });
        res.writeHead(status, {
          "content-type": "application/json; charset=utf-8",
          "content-encoding": "gzip",
          "content-length": packed.length,
          ...headers,
          ...extra,
        });
        res.end(packed);
        return;
      }
      res.writeHead(status, {
        "content-type": "application/json; charset=utf-8",
        "content-length": body.length,
        ...headers,
        ...extra,
      });
      res.end(body);
    };
    try {
      const url = new URL(req.url, "http://localhost");
      if (req.method === "GET" && url.pathname === "/health") {
        json({ ok: true, service: "fatfish-game", schema: 1 });
        return;
      }
      if (req.method === "GET" && url.pathname === "/favicon.ico") {
        res.writeHead(204);
        res.end();
        return;
      }
      if (req.method === "POST" && url.pathname.startsWith("/internal/")) {
        if (!internal(req)) {
          json({ ok: false, error: "拒绝访问" }, 403);
          return;
        }
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          if (raw.length > 65536) throw Error("请求过大");
        }
        const b = JSON.parse(raw || "{}");
        if (url.pathname === "/internal/snapshot") {
          const publicState = store.snapshot();
          json({
            ok: true,
            world: { ...store.raw(), drawing: store.drawingState() },
            public: publicState,
            arcade: store.arcade.personal(),
            // 更新说明（用户 m03682）：跟意见箱一起进 snapshot，这样她每次看状态时
            // 顺带就知道「最近改了什么、还有几条没看」，不用再单独多调一次工具。
            devlog: devlogDigest(store.db, Number(b.devlogLimit) || 6),
            // 地点的唯一真相在 world.mjs 的 PLACES；适配层按当前小时挑候选池，
            // 不要另抄一份名单，否则加地点时一定会漏。
            places: PLACES.filter((p) => isLiveSpot(p.id)).map((p) => ({
              id: p.id,
              label: p.label,
              min: p.min,
              max: p.max,
              local: p.local,
              nightOk: !!p.nightOk,
              action: p.action || "herb",
              actionLabel: p.actionLabel || "采集",
              // 2026-12-09 鱼鱼反馈 fb:mxfcae1k-fc16a0（用户 m110459「采集点的新等级看不到」）：
              // places.mjs 每个点都有 1~39 的真实等级，核心的 region/gather 两段都吐了，
              // 唯独这里（适配层真正用的那份候选池）一直没给 —— 于是桥接只能念「N 阶」，
              // 她也就看不出「这点 Lv25 我 Lv10 去打会死」。
              level: Number(p.level) || 0,
              boss: !!p.boss,
              // 拍板 9C（用户 m05397）：阶位准入 `max(炼金,战斗)+1`。
              // 适配层自己筛掉去不了的点，否则模型每次都挑到被核心拒掉的那些，
              // 从外面看就是「她不肯出门」。
              tier: p.tier || 1,
              // 2026-11-19 用户 m00448 第 3 条：`local` 只标了「出后门就到」的那一个点，
              // 不能拿它当「能不能去」。这里是 depart() 真正的两道门：
              // here = 这一带是不是当前据点；tierOk = 阶位够不够。
              // 老的 9 个点（meadow/forest/…）不在 REGION_PLACES 里，depart() 不管它们，
              // 这里也照办算 here。
              here:
                !regionPlace(p.id)?.city ||
                regionPlace(p.id)?.city === (store.raw().base || CITY.id),
              // 2026-12-09：原来这里自己按「10 级一档」推阶位（Math.ceil(l/10)），
              // 跟 levels.mjs 的 20 级一档（tierOfLevel）对不上 —— 于是同一个点，
              // 核心说进得去、适配层说进不去（或反过来）。一律走核心那套。
              tierOk:
                (p.tier || 1) <=
                (() => {
                  const lv = store.raw().levels || {};
                  const t = (k) => tierOfLevel(Number(lv[k]?.level) || 1);
                  return Math.max(t("alchemy"), t("battle")) + 1;
                })(),
            })),
          });
          return;
        }
        if (url.pathname === "/internal/command") {
          json(
            store.transact(
              b.command || b,
              b.actor
                ? {
                    id: String(b.actor.id),
                    verifiedQQ: b.actor.verifiedQQ || "",
                  }
                : { id: "adapter", system: true },
            ),
          );
          return;
        }
        if (url.pathname === "/internal/outbox/list") {
          json({
            ok: true,
            jobs: store.db
              .prepare(
                "SELECT id,kind,payload,due FROM outbox WHERE status='pending' AND due<=? ORDER BY kind='arcade-review',due LIMIT 30",
              )
              .all(Date.now())
              .map((x) => ({ ...x, payload: JSON.parse(x.payload) })),
          });
          return;
        }
        // 攒着的播报（用户 m15077）：hold 模式下这些被标记成 status='held'，
        // 鱼鱼被 @ 时调用它一口气把「今天都干了什么」说出来。
        if (url.pathname === "/internal/outbox/held") {
          const rows = store.db
            .prepare(
              "SELECT id,kind,payload,started FROM outbox WHERE status='held' AND kind='bulletin' ORDER BY started DESC LIMIT 40",
            )
            .all()
            .map((x) => ({ ...x, payload: JSON.parse(x.payload) }));
          json({ ok: true, jobs: rows });
          return;
        }
        // 说完就把攒的标记为已发，免得下次重复念
        if (url.pathname === "/internal/outbox/held-done") {
          const ids = Array.isArray(b.ids) ? b.ids : [];
          const stmt = store.db.prepare(
            "UPDATE outbox SET status='done', result='told' WHERE id=? AND status='held'",
          );
          let n = 0;
          for (const id of ids) n += stmt.run(String(id)).changes;
          json({ ok: true, cleared: n });
          return;
        }
        if (url.pathname === "/internal/outbox/enqueue") {
          const last = b.payload?.target
            ? store.db
                .prepare(
                  "SELECT max(started) at FROM outbox WHERE kind='share' AND json_extract(payload,'$.target')=?",
                )
                .get(b.payload.target).at
            : 0;
          store.enqueue(
            b.id,
            b.kind,
            b.payload,
            Math.max(b.due || Date.now(), last ? last + 45 * 60000 : 0),
          );
          json({ ok: true });
          return;
        }
        if (url.pathname === "/internal/outbox/claim") {
          if (
            ![
              "share",
              "decision",
              "photo",
              "arcade-review",
              "bulletin",
              "autowork",
              // 「发到群里」（用户 m2841）
              "showcase",
            ].includes(b.kind)
          )
            throw Error("类型错误");
          json({
            ok: true,
            job: b.id ? store.claimId(b.id) : store.claim(b.kind),
          });
          return;
        }
        if (url.pathname === "/internal/outbox/finish") {
          store.finish(b.id, b.status, b.result);
          json({ ok: true });
          return;
        }
        if (url.pathname === "/internal/arcade/review-job") {
          json({ ok: true, game: store.arcade.reviewJob(b.matchId) });
          return;
        }
        if (url.pathname === "/internal/arcade/review-finish") {
          store.arcade.finishReview(b.matchId, b.text);
          json({ ok: true });
          return;
        }
        // 她在家下一步干什么（炼金 / 交委托 / 卖存货）——由核心侧判定，
        // 适配层只负责把返回的命令原样发回 /internal/command。
        if (url.pathname === "/internal/autopilot/next") {
          const cmd = planHomeWork(store.raw(), Date.now());
          json({ ok: true, command: cmd });
          return;
        }
        // 桥接收到私聊「小屋验证 XXXXXXXX」后调这里盖章。
        // 只认「填了这个 QQ + 哈希对得上 + 没过期」的访客，一次成功即销毁验证码。
        if (url.pathname === "/internal/verify") {
          const qq = String(b.qq || "").trim();
          const code = String(b.code || "").trim().toUpperCase();
          if (!/^\d{5,12}$/.test(qq) || !/^[0-9A-F]{8}$/.test(code)) {
            json({ ok: false, error: "参数无效" }, 400);
            return;
          }
          const now = store.clock();
          const digest = crypto.createHash("sha256").update(code).digest("hex");
          const hit = store.db
            .prepare(
              "SELECT * FROM game_identities WHERE claimed_qq=? AND challenge_hash=? AND challenge_until>?",
            )
            .get(qq, digest, now);
          if (!hit) {
            json({ ok: false, error: "没有匹配的验证码（可能已过期或用过了）" });
            return;
          }
          store.db
            .prepare(
              "UPDATE game_identities SET verified_qq=?, verified_at=?, challenge_hash=NULL, challenge_until=0, last_seen=? WHERE token_hash=?",
            )
            .run(qq, now, now, hit.token_hash);
          json({ ok: true, qq, verified: true });
          return;
        }
        // ── 鱼鱼的意见箱（用户 m00503）──────────────────────────────────
        // 原话：「加一个鱼鱼可以调用的反馈接口你可以记录，不用我每次问鱼鱼再转给你，
        //        我们定期看鱼鱼的反馈优化游戏。」
        // 所以写入口只给她（桥接的 qq_cottage_feedback → 这里），读入口给我们。
        if (url.pathname === "/internal/feedback/add") {
          json(addFeedback(store.db, b, store.clock()));
          return;
        }
        if (url.pathname === "/internal/feedback/list") {
          json(listFeedback(store.db, b));
          return;
        }
        if (url.pathname === "/internal/feedback/update") {
          json(updateFeedback(store.db, b, store.clock()));
          return;
        }
        if (url.pathname === "/internal/feedback/digest") {
          json({ ok: true, ...feedbackDigest(store.db, Number(b.limit) || 8) });
          return;
        }
        // ── 更新说明（用户 m03682）：「你修正了 bug 之后鱼鱼能够查到你修了」──────
        if (url.pathname === "/internal/devlog/add") {
          json(addDevLog(store.db, b, store.clock()));
          return;
        }
        if (url.pathname === "/internal/devlog/list") {
          json(listDevLog(store.db, b));
          return;
        }
        if (url.pathname === "/internal/devlog/seen") {
          json(markDevLogSeen(store.db, b?.ids));
          return;
        }
        if (url.pathname === "/internal/devlog/digest") {
          json({ ok: true, ...devlogDigest(store.db, Number(b.limit) || 6) });
          return;
        }

        json({ ok: false }, 404);
        return;
      }
      // 反馈面板（用户 m00503「我们定期看鱼鱼的反馈」）：只给本机/局域网看，
      // 和编辑器草稿一样走 originOK，不校验登录 —— 它不是存档，改坏了也不伤世界。
      if (
        url.pathname === "/api/feedback-list" ||
        url.pathname === "/api/feedback-update"
      ) {
        if (!originOK(req)) {
          json({ ok: false, error: "来源无效" }, 403);
          return;
        }
        if (url.pathname === "/api/feedback-list") {
          const out = listFeedback(store.db, {
            status: url.searchParams.get("status") || "open",
            kind: url.searchParams.get("kind") || "",
            limit: Number(url.searchParams.get("limit")) || 200,
          });
          // 已经写过更新说明的那几条，顺手带上是哪一句、她看过没有 ——
          // 面板上就能看出「这条我告诉过她了」vs「改了但没跟她说」。
          if (Array.isArray(out.items)) {
            for (const it of out.items) {
              try {
                const hit = listDevLog(store.db, { feedback: it.id, limit: 1 }).items[0];
                if (hit) {
                  it.devlog = {
                    title: hit.title,
                    kindLabel: hit.kindLabel,
                    seenLabel: hit.seen ? "她看过了" : "她还没看",
                  };
                }
              } catch {
                /* 更新说明表还没建也不影响意见箱 */
              }
            }
          }
          json(out);
          return;
        }
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          if (raw.length > 65536) throw Error("请求过大");
        }
        const patch = JSON.parse(raw || "{}");
        const done = updateFeedback(store.db, patch, store.clock());
        // 2026-12-01 用户 m03682：把她的反馈标成「已经改了」时，顺手写一句她能看到的话——
        // 这一步不写，她只看到「已经改好的有 N 条」这个数字，不知道改了什么。
        // id 用 dl:fb:<反馈id>，同一条重复标 fixed 不会多出两条。
        if (
          patch.status === "fixed" &&
          done?.item?.id &&
          String(patch.devlogTitle || "").trim()
        ) {
          addDevLog(
            store.db,
            {
              id: `dl:fb:${done.item.id}`,
              kind: patch.devlogKind || "fix",
              title: patch.devlogTitle,
              text: patch.devlogText || "",
              feedback: done.item.id,
            },
            store.clock(),
          );
        }
        json(done);
        return;
      }
      // 更新说明面板（2026-12-01 用户 m03682「写更新说明的地方」）：
      // 跟意见箱一样只给本机/局域网看，走 originOK —— 它也不是存档。
      if (
        url.pathname === "/api/devlog-list" ||
        url.pathname === "/api/devlog-add"
      ) {
        if (!originOK(req)) {
          json({ ok: false, error: "来源无效" }, 403);
          return;
        }
        if (url.pathname === "/api/devlog-list") {
          json(
            listDevLog(store.db, {
              limit: Number(url.searchParams.get("limit")) || 100,
            }),
          );
          return;
        }
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          if (raw.length > 65536) throw Error("请求过大");
        }
        json(addDevLog(store.db, JSON.parse(raw || "{}"), store.clock()));
        return;
      }
      // 区域地图编辑器的草稿存取（用户 m00440 第三组）。
      // 之前的 map-editor / rect-editor 只把结果放 localStorage，用户得自己找文件发我，
      // 换浏览器就全丢 —— 这里直接落到 state/region-drafts.json，刷新/换机都还在。
      // 只允许本机与 allowedOrigins 访问（originOK），不校验登录；纯本地草稿，不动存档。
      if (url.pathname === "/api/nation-live" && req.method === "GET") {
        if (!originOK(req)) { json({ ok: false, error: "来源无效" }, 403); return; }
        json({ ok: true, nations: NATIONS.filter((n) => Array.isArray(n.cities)).map((n) => ({ id: n.id, label: n.label, map: n.map, cities: n.cities.map((c) => ({ id: c.id, label: c.label, nx: c.nx, ny: c.ny, x: c.nx, y: c.ny, desc: c.desc, airship: !!c.airship })) })) });
        return;
      }
      if (
        (url.pathname === "/api/editor-load" && req.method === "GET") ||
        (url.pathname === "/api/editor-save" && req.method === "POST")
      ) {
        if (!originOK(req)) {
          json({ ok: false, error: "来源无效" }, 403);
          return;
        }
        const file = path.join(ROOT, "state", "region-drafts.json");
        if (url.pathname === "/api/editor-load") {
          let drafts = { version: 1, cities: {}, places: [], updatedAt: 0 };
          try {
            drafts = { ...drafts, ...JSON.parse(fs.readFileSync(file, "utf8")) };
          } catch {
            /* 第一次打开没有文件，返回空草稿 */
          }
          // 已存在于游戏 NATIONS（有 nx/ny）的城镇以游戏当前 nx/ny 为准，草稿里未回写的旧坐标不再覆盖游戏点
          const liveById = new Map();
          for (const n of NATIONS) for (const c of (n.cities || [])) if (Number.isFinite(c.nx) && Number.isFinite(c.ny)) liveById.set(c.id, { x: c.nx, y: c.ny });
          drafts.places = (drafts.places || []).map((p) => {
            const live = liveById.get(p.id);
            return live ? { ...p, x: live.x, y: live.y } : p;
          });
          json({ ok: true, drafts });
          return;
        }
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          // 一整套区域草稿（含描述词）几百 KB，给到 1MB 足够；再大一定是误用。
          if (Buffer.byteLength(raw) > 1048576) throw Error("请求过大");
        }
        const body = JSON.parse(raw || "{}");
        if (!body || typeof body !== "object" || !body.drafts) {
          json({ ok: false, error: "缺少 drafts" }, 400);
          return;
        }
        const drafts = {
          version: 1,
          cities: body.drafts.cities || {},
          places: body.drafts.places || [],
          updatedAt: Date.now(),
        };
        fs.mkdirSync(path.join(ROOT, "state"), { recursive: true });
        fs.writeFileSync(file, JSON.stringify(drafts, null, 1), "utf8");
        json({ ok: true, saved: { cities: Object.keys(drafts.cities).length, places: drafts.places.length }, file: "state/region-drafts.json" });
        return;
      }
      // 采集点地图编辑器的草稿（用户 m02458：「加一个重新加载和保存到服务器」）。
      // 与区域草稿分开存 state/map-drafts.json，互不覆盖。
      //
      // 用户 m02603 / m00340「保存草稿 → 校验 → 才写回」：草稿只当意图，写回要靠
      // scripts/apply-map.mjs。它需要「保存那一刻源码长什么样」当基线，才能分清
      // 这处差异是用户改的、还是源码后来自己改的 —— 所以保存时把基线一起存进来。
      if (
        (url.pathname === "/api/map-baseline" && req.method === "GET") ||
        (url.pathname === "/api/map-legacy" && req.method === "GET") ||
        (url.pathname === "/api/map-load" && req.method === "GET") ||
        (url.pathname === "/api/map-save" && req.method === "POST") ||
        (url.pathname === "/api/map-preview" && req.method === "POST") ||
        (url.pathname === "/api/map-terrain-defaults" && req.method === "GET")
      ) {
        if (!originOK(req)) {
          json({ ok: false, error: "来源无效" }, 403);
          return;
        }
        const file = path.join(ROOT, "state", "map-drafts.json");
        if (url.pathname === "/api/map-preview" && req.method === "POST") {
          let raw = "";
          for await (const chunk of req) raw += chunk;
          const body = JSON.parse(raw || "{}");
          const place = body.place && typeof body.place === "object" ? body.place : {};
          const ev = evaluateSpot(place);
          const tier = Math.max(1, Math.min(6, Number(place.tier) || 1));
          // 附上按当前筛选建议写入 places.mjs 的 own 与 env（仅自定义池时有意义）
          let suggestedOwn = Array.isArray(place.own) ? place.own : [];
          if (ev.custom) {
            suggestedOwn = ev.own.map((x) => [x.id, 10]);
            if (!suggestedOwn.length && ev.lows) {
              for (const k of Object.keys(ev.lows)) for (const x of ev.lows[k]) if (!suggestedOwn.some((o) => o[0] === x.id)) suggestedOwn.push([x.id, 6]);
            }
          }
          const suggestedEnv = [];
          if (ev.custom) {
            const cnt = {};
            for (const x of ev.own) {
              const m = A.material(x.id);
              for (const t of (m && m[4]) || []) cnt[t] = (cnt[t] || 0) + 1;
            }
            const sorted = Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([k]) => k);
            for (const t of sorted) { if (suggestedEnv.length >= 6) break; suggestedEnv.push(t); }
            for (const el of ev.selection.wantElements) {
              const et = { 烈焰: "火", 奥术: "魔", 暗影: "魔", 海洋: "水", 神圣: "光", 星辰: "星", 风暴: "风", 空间: "晶", 灵魂: "灵", 冰霜: "冰", 巨龙: "龙" }[el];
              if (et && !suggestedEnv.includes(et) && suggestedEnv.length < 6) suggestedEnv.push(et);
            }
          }
          json({ ok: true, preview: ev, terrainDefaults: TERRAIN_DEFAULTS, suggestedOwn, suggestedEnv });
          return;
        }
        if (url.pathname === "/api/map-terrain-defaults" && req.method === "GET") {
          json({ ok: true, terrainDefaults: TERRAIN_DEFAULTS });
          return;
        }
        if (url.pathname === "/api/map-baseline") {
          json({ ok: true, baseline: mapBaseline(), takenAt: Date.now() });
          return;
        }
        // 2026-11-14 那份老草稿保存时源码的样子（scripts/make-legacy-baseline.mjs 生成）。
        // 编辑器拿它做三方比对，才能说清「这处差异是你改的、还是我后来改的」——
        // 否则「认领旧草稿」会把源码 11-16/11-17 的改动盖回旧值（实测误伤 20 多处）。
        if (url.pathname === "/api/map-legacy") {
          let legacy = null;
          try {
            legacy = JSON.parse(fs.readFileSync(path.join(ROOT, "state", "legacy-baseline.json"), "utf8"));
          } catch {
            /* 没生成过就老实说没有，编辑器会退化成「只列差异、标注不可判定」 */
          }
          json({ ok: true, legacy });
          return;
        }
        if (url.pathname === "/api/map-load") {
          let drafts = { version: 1, cities: {}, updatedAt: 0 };
          try {
            drafts = { ...drafts, ...JSON.parse(fs.readFileSync(file, "utf8")) };
          } catch {
            /* 第一次打开没有文件，返回空草稿 */
          }
          json({ ok: true, drafts });
          return;
        }
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          if (Buffer.byteLength(raw) > 1048576) throw Error("请求过大");
        }
        const body = JSON.parse(raw || "{}");
        if (!body || typeof body !== "object" || !body.drafts || !body.drafts.cities) {
          json({ ok: false, error: "缺少 drafts.cities" }, 400);
          return;
        }
        const drafts = {
          version: 1,
          cities: body.drafts.cities,
          // 基线 = 编辑器载入那一刻源码的真相（见 core/editor-baseline.mjs）。
          // 校验器拿「草稿 / 基线 / 现在源码」三方比，才能认出哪处是用户改的。
          // 这里只当数据存，不当权威 —— apply-map 会自己重新 import 源码，所以
          // 基线就算是旧的，最坏也只是报冲突，不会写坏东西。
          baseline: body.drafts.baseline && typeof body.drafts.baseline === "object" ? body.drafts.baseline : mapBaseline(),
          // touched：用户在编辑器里**真动过**哪些字段（{ "城/点": ["label","minutes"] }）。
          // 没有它就没法区分「你改的」和「保存时顺手带出去的快照」（实测误伤 20 多处）。
          touched: body.drafts.touched && typeof body.drafts.touched === "object" ? body.drafts.touched : null,
          baselineAt: Date.now(),
          updatedAt: Date.now(),
        };
        fs.mkdirSync(path.join(ROOT, "state"), { recursive: true });
        fs.writeFileSync(file, JSON.stringify(drafts, null, 1), "utf8");
        const spots = Object.values(drafts.cities).reduce((n, a) => n + (a || []).length, 0);
        json({ ok: true, saved: { cities: Object.keys(drafts.cities).length, spots }, file: "state/map-drafts.json" });
        return;
      }
      // 2027-01-01 方案④：地图编辑器「校验 → 应用」闭环。
      // 鉴权沿用上面这一组（originOK：本机 + allowedOrigins，不校验登录），不动存档。
      //   POST /api/map-apply-check  只校验（子进程干跑 apply-map.mjs，写 state/apply-map-report.json）
      //   POST /api/map-apply        校验 0 error/0 conflict → 备份 → --write → --verify
      // 写回的是源码（places/region/combat），不是 world.db；不自动重启 3203。
      if (
        (url.pathname === "/api/map-apply-check" && req.method === "POST") ||
        (url.pathname === "/api/map-apply" && req.method === "POST")
      ) {
        if (!originOK(req)) {
          json({ ok: false, error: "来源无效" }, 403);
          return;
        }
        // 这两个接口不带请求体；有 body 也只是忽略（和现状其它 POST 一致），但限一下大小。
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          if (raw.length > 65536) throw Error("请求过大");
        }
        if (url.pathname === "/api/map-apply-check") {
          const res = await checkMapDraft();
          json(res, res.ok ? 200 : 400);
          return;
        }
        const res = await applyMapDraft();
        json(res, res.ok || res.applied ? 200 : 409);
        return;
      }
      // 城区热区（设施方框）编辑器的草稿（用户 m03196：「城区也加个保存到服务器，
      // 加个重新载入，其他功能可以不要了」）。原来它只存 localStorage，用户得自己
      // 找文件发我 —— 这里落到 state/rect-drafts.json。
      //
      // 用户 m06030「这个公告板没有在编辑器上」：编辑器里那份坐标是**手工抄进 js 的
      // 副本**，city.mjs 后加的公告板（hollow 的 notice）和三座新城全都没抄进去，
      // 越改越对不上。改成从这里现读 CITY_PLACES，编辑器不再自带副本。
      if (url.pathname === "/api/rect-defaults" && req.method === "GET") {
        if (!originOK(req)) {
          json({ ok: false, error: "来源无效" }, 403);
          return;
        }
        json({
          ok: true,
          cities: CITY_IDS.map((cid) => {
            const info = cityInfo(cid) || CITY;
            // 2027-01-02 用户 m03419：萨林在编辑器里默认显示「主城总览图 + 5 个分区框」，不再显示旧 13 设施老图
            if (cid === "salin") {
              return { id: "salin", name: "萨林主城总览", kingdom: "托里斯汀王国", places: salinOverviewRects() };
            }
            return {
              id: cid,
              name: info.name,
              kingdom: info.kingdom || "",
              // 编辑器列表 = 正式游戏的 cityPlacesOf(cid)（同一份坐标与设施 id）合并草稿新增点，确保编辑器与游戏完全对齐
              places: cityPlacesOf(cid).map((p) => ({
                id: p.id,
                label: p.label,
                x: p.x,
                y: p.y,
                w: p.w,
                h: p.h,
              })),
            };
          }).concat([
            {
              id: "__airship__",
              name: "飞空艇总图",
              kingdom: "飞空艇",
              places: liveAirshipPlaces().map((p) => ({ id: p.id, label: p.label, x: p.x, y: p.y, w: p.w, h: p.h })),
            },
          ]).concat(salinEditorZones(cityPlacesOf("salin"))),
        });
        return;
      }
      if (
        (url.pathname === "/api/rect-load" && req.method === "GET") ||
        (url.pathname === "/api/rect-save" && req.method === "POST")
      ) {
        if (!originOK(req)) {
          json({ ok: false, error: "来源无效" }, 403);
          return;
        }
        const file = path.join(ROOT, "state", "rect-drafts.json");
        if (url.pathname === "/api/rect-load") {
          let drafts = { version: 1, cities: {}, updatedAt: 0 };
          try {
            drafts = { ...drafts, ...JSON.parse(fs.readFileSync(file, "utf8")) };
          } catch {
            /* 第一次打开没有文件，返回空草稿 */
          }
          json({ ok: true, drafts });
          return;
        }
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          if (Buffer.byteLength(raw) > 1048576) throw Error("请求过大");
        }
        const body = JSON.parse(raw || "{}");
        if (!body || typeof body !== "object" || !body.drafts || !body.drafts.cities) {
          json({ ok: false, error: "缺少 drafts.cities" }, 400);
          return;
        }
        const drafts = {
          version: 1,
          cities: body.drafts.cities,
          updatedAt: Date.now(),
        };
        fs.mkdirSync(path.join(ROOT, "state"), { recursive: true });
        fs.writeFileSync(file, JSON.stringify(drafts, null, 1), "utf8");
        const rects = Object.values(drafts.cities).reduce((n, a) => n + (a || []).length, 0);
        json({ ok: true, saved: { cities: Object.keys(drafts.cities).length, rects }, file: "state/rect-drafts.json" });
        return;
      }
      // 内容编辑器（素材 / 配方 / 装备 / 技能树）的默认值与草稿。
      //
      // 用户 m00305「我保存后，你要校验再应用，不直接保存」：这里**只落草稿**，
      // 一行源码都不碰。真写回是 scripts/apply-content.mjs 的事，且要过三道人闸。
      //
      // 用户 m00340 在地图编辑器上定的判据在这里继续沿用：草稿里带 touched
      // （{ "material:wood1": ["tier","value"] }），校验器只写 touched 里列出的字段。
      // 不这么做的话，草稿里那些「保存时顺手带出去的快照字段」会把源码后来的改动盖回去
      // （地图编辑器上实测误伤 20 多处）。
      if (url.pathname === "/api/content-defaults" && req.method === "GET") {
        if (!originOK(req)) {
          json({ ok: false, error: "来源无效" }, 403);
          return;
        }
        // 现读现算，编辑器不自带副本 —— rect-editor 当年手抄一份副本，core 加了
        // 公告板它不知道（用户 m06030）。
        json({ ok: true, defaults: contentDefaults() });
        return;
      }
      if (
        (url.pathname === "/api/content-load" && req.method === "GET") ||
        (url.pathname === "/api/content-save" && req.method === "POST")
      ) {
        if (!originOK(req)) {
          json({ ok: false, error: "来源无效" }, 403);
          return;
        }
        const file = path.join(ROOT, "state", "content-drafts.json");
        if (url.pathname === "/api/content-load") {
          let drafts = { version: 1, touched: null, rows: {}, updatedAt: 0 };
          try {
            drafts = { ...drafts, ...JSON.parse(fs.readFileSync(file, "utf8")) };
          } catch {
            /* 第一次打开没有文件，返回空草稿 */
          }
          json({ ok: true, drafts });
          return;
        }
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          // 只存用户动过的那些行（不是全量 365 条），几百 KB 顶天了。
          if (Buffer.byteLength(raw) > 2097152) throw Error("请求过大");
        }
        const body = JSON.parse(raw || "{}");
        if (!body || typeof body !== "object" || !body.drafts) {
          json({ ok: false, error: "缺少 drafts" }, 400);
          return;
        }
        const touched = body.drafts.touched && typeof body.drafts.touched === "object" ? body.drafts.touched : null;
        const rows = body.drafts.rows && typeof body.drafts.rows === "object" ? body.drafts.rows : {};
        const drafts = {
          version: 1,
          touched,
          rows,
          baseline: body.drafts.baseline && typeof body.drafts.baseline === "object" ? body.drafts.baseline : null,
          baselineAt: Date.now(),
          updatedAt: Date.now(),
        };
        fs.mkdirSync(path.join(ROOT, "state"), { recursive: true });
        fs.writeFileSync(file, JSON.stringify(drafts, null, 1), "utf8");
        const counts = {};
        for (const [kind, list] of Object.entries(rows)) counts[kind] = Array.isArray(list) ? list.length : 0;
        json({
          ok: true,
          saved: { touched: touched ? Object.keys(touched).length : 0, rows: counts },
          file: "state/content-drafts.json",
        });
        return;
      }
      // 技能树编辑器（2026-11-19 用户 m01884）。
      //
      // 和内容编辑器同一个路子，但数据分两层：
      //   defaults —— 从 SKILL_TREE 现算的默认布局（每次打开都重算，不自带抄本）
      //   layout   —— state/skilltree-layout.json，校验过、真在跑的那份
      //   drafts   —— 编辑器里改到一半的草稿，只落 state/skilltree-drafts.json
      // 草稿永远不会自己生效，写回要走 scripts/apply-skilltree.mjs（用户 m00305）。
      if (url.pathname === "/api/skilltree-defaults" && req.method === "GET") {
        if (!originOK(req)) {
          json({ ok: false, error: "来源无效" }, 403);
          return;
        }
        json({
          ok: true,
          defaults: skillTreeDefaults(),
          layout: layoutOf(),
          // 每个分类下有哪些系 —— 编辑器里「属性点数」那条要选系名
          seriesByGroup: Object.fromEntries(
            ["combat", "element", "life", "star", "alchemy"].map((g) => [g, seriesOfGroup(g)]),
          ),
        });
        return;
      }
      if (
        (url.pathname === "/api/skilltree-load" && req.method === "GET") ||
        (url.pathname === "/api/skilltree-save" && req.method === "POST") ||
        (url.pathname === "/api/skilltree-validate" && req.method === "POST")
      ) {
        if (!originOK(req)) {
          json({ ok: false, error: "来源无效" }, 403);
          return;
        }
        const file = path.join(ROOT, "state", "skilltree-drafts.json");
        if (url.pathname === "/api/skilltree-load") {
          let drafts = { version: 1, layout: null, touched: null, updatedAt: 0 };
          try {
            drafts = { ...drafts, ...JSON.parse(fs.readFileSync(file, "utf8")) };
          } catch {
            /* 第一次打开没有文件，返回空草稿 */
          }
          json({ ok: true, drafts });
          return;
        }
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          // 245 条节点 + 连边，几百 KB 顶天了；超过 2MB 一定是别的东西。
          if (Buffer.byteLength(raw) > 2097152) throw Error("请求过大");
        }
        const body = JSON.parse(raw || "{}");
        if (!body || typeof body !== "object" || !body.layout) {
          json({ ok: false, error: "缺少 layout" }, 400);
          return;
        }
        // 校验器跑一遍：有致命错误就不许存，把错误原样回给编辑器显示。
        const check = validateLayout(body.layout);
        if (url.pathname === "/api/skilltree-validate") {
          json({ ok: true, check });
          return;
        }
        if (!check.ok) {
          json({ ok: false, error: "校验没过，先改这些", check }, 400);
          return;
        }
        const nodes = body.layout.nodes && typeof body.layout.nodes === "object" ? body.layout.nodes : {};
        const drafts = {
          version: 1,
          layout: body.layout,
          // 只记动过哪几条（写回时只碰这些）
          touched:
            body.touched && typeof body.touched === "object"
              ? body.touched
              : Object.fromEntries(Object.keys(nodes).map((id) => [id, ["pos"]])),
          updatedAt: Date.now(),
        };
        fs.mkdirSync(path.join(ROOT, "state"), { recursive: true });
        fs.writeFileSync(file, JSON.stringify(drafts, null, 1), "utf8");
        json({
          ok: true,
          saved: { nodes: Object.keys(nodes).length, edges: (body.layout.edges || []).length },
          check,
          file: "state/skilltree-drafts.json",
        });
        return;
      }
      // 天赋树编辑器（2026-11-20 用户 m03848）。
      //
      // 与技能树编辑器同一套两层数据：
      //   defaults —— 从 TALENTS 现算（21 条有实现 + 11 条占位空槽 = 32 格）
      //   layout   —— state/talents-layout.json，校验过、真在跑的那份
      //   drafts   —— state/talents-drafts.json
      // 用户说「我会写说明和改名字」⇒ 编辑器只管 名字/说明/图标/行号/note，
      // 效果数值仍在 talents.mjs 里，改代码才生效。
      if (url.pathname === "/api/talent-tree-defaults" && req.method === "GET") {
        if (!originOK(req)) {
          json({ ok: false, error: "来源无效" }, 403);
          return;
        }
        json({
          ok: true,
          defaults: talentTreeDefaults(),
          layout: talentLayoutOf(),
        });
        return;
      }
      if (
        (url.pathname === "/api/talent-tree-load" && req.method === "GET") ||
        (url.pathname === "/api/talent-tree-save" && req.method === "POST") ||
        (url.pathname === "/api/talent-tree-validate" && req.method === "POST")
      ) {
        if (!originOK(req)) {
          json({ ok: false, error: "来源无效" }, 403);
          return;
        }
        const file = path.join(ROOT, "state", "talents-drafts.json");
        if (url.pathname === "/api/talent-tree-load") {
          let drafts = { version: 1, layout: null, touched: null, updatedAt: 0 };
          try {
            drafts = { ...drafts, ...JSON.parse(fs.readFileSync(file, "utf8")) };
          } catch {
            /* 第一次打开没有文件 */
          }
          json({ ok: true, drafts });
          return;
        }
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          if (Buffer.byteLength(raw) > 2097152) throw Error("请求过大");
        }
        const body = JSON.parse(raw || "{}");
        if (!body || typeof body !== "object" || !body.layout) {
          json({ ok: false, error: "缺少 layout" }, 400);
          return;
        }
        const check = validateTalentLayout(body.layout);
        if (url.pathname === "/api/talent-tree-validate") {
          json({ ok: true, check });
          return;
        }
        if (!check.ok) {
          json({ ok: false, error: "校验没过，先改这些", check }, 400);
          return;
        }
        const rows = [];
        for (const b of body.layout.branches || []) for (const r of b.rows || []) rows.push(r);
        const drafts = {
          version: 1,
          layout: body.layout,
          touched:
            body.touched && typeof body.touched === "object"
              ? body.touched
              : Object.fromEntries(rows.map((r) => [r.id, ["label", "desc", "icon", "row"]])),
          updatedAt: Date.now(),
        };
        fs.mkdirSync(path.join(ROOT, "state"), { recursive: true });
        fs.writeFileSync(file, JSON.stringify(drafts, null, 1), "utf8");
        json({
          ok: true,
          saved: { branches: (body.layout.branches || []).length, rows: rows.length },
          check,
          file: "state/talents-drafts.json",
        });
        return;
      }
      if (url.pathname.startsWith("/api/room-")) {
        if (req.method !== "POST" || !originOK(req)) {
          json({ ok: false, error: "来源或方法无效" }, 403);
          return;
        }
        if (
          !String(req.headers["content-type"]).startsWith("application/json")
        ) {
          json({ ok: false, error: "需要JSON" }, 415);
          return;
        }
        const key = crypto
            .createHash("sha256")
            .update(req.headers.cookie || req.socket.remoteAddress)
            .digest("hex"),
          limit = limits.get(key) || { at: Date.now(), n: 0 };
        if (Date.now() - limit.at > 60000) {
          limit.at = Date.now();
          limit.n = 0;
        }
        if (++limit.n > 240) {
          json({ ok: false, error: "请稍后" }, 429);
          return;
        }
        limits.set(key, limit);
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          if (Buffer.byteLength(raw) > 4096) throw Error("请求过大");
        }
        const body = JSON.parse(raw || "{}");
        const route = url.pathname.slice("/api/room-".length);
        if (["arcade", "arcade-view", "arcade-action"].includes(route)) {
          const a = await actor(req);
          if (!a) {
            json({ ok: false, error: "先进入小屋，再来玩。" }, 401);
            return;
          }
          json(
            route === "arcade"
              ? store.arcade.lobby(a, body)
              : route === "arcade-view"
                ? store.arcade.view(body.id, a)
                : store.arcade.act(body, a),
          );
          return;
        }
        if (
          [
            "enter",
            "accounts",
            "select-account",
            "identity",
            "challenge",
            "history",
            "chat",
            "logout",
          ].includes(route)
        ) {
          // 账号列表与切换永远是本服务的多玩家路由，绝不转发给旧桥接。
          // 其余路由只有在「本服务无会话且开了旧桥接」时才走 3102。
          const hasLocalSession = !!localSessionId(req) || route === "select-account" || route === "accounts";
          if (c.bridge?.enabled && !hasLocalSession) {
            if (
              ["history", "identity"].includes(route) &&
              !(await actor(req))
            ) {
              json({
                ok: true,
                entered: false,
                identity: { verified: false },
                messages: [],
              });
              return;
            }
            const r = await legacy(req, route, body);
            json(r.body, r.status, r.cookie ? { "set-cookie": r.cookie } : {});
            return;
          }
          if (route === "accounts") {
            json({ ok: true, accounts: [
              { id: "host", label: "鱼鱼账号", desc: "鱼鱼自己的真实存档与进度" },
              { id: "test", label: "测试账号", desc: "独立存档 · 可浏览全部地图与城区" },
              { id: "guest", label: "新的访客账号", desc: "新建独立存档，不影响其他玩家" },
            ] });
            return;
          }
          if (route === "select-account") {
            const account = String(body.account || "");
            if (!["host", "test", "guest"].includes(account)) throw Error("请选择有效账号");
            if (account === "host" && !isLocalRequest(req)) {
              const verified = identityRow(guestHash(String(req.headers.cookie || "").match(/game_guest=([a-f0-9]{64})/)?.[1] || ""))?.verified_qq || "";
              if (!ownerQQ || verified !== ownerQQ) {
                json({ ok: false, error: "鱼鱼账号只在本机或验证过主人 QQ 后开放" }, 403);
                return;
              }
            }
            const opened = account === "guest" ? players.openGuest() : players.open(account);
            const id = crypto.randomBytes(32).toString("hex");
            const hash = guestHash(id);
            players.remember(opened.playerId, hash, store.clock() + 30 * 86400000);
            json({ ok: true, identity: players.identity(opened.playerId) }, 200, { "set-cookie": `game_guest=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000` });
            return;
          }
          if (route === "enter") {
            const existing = await actor(req);
            if (existing) {
              // 已进过：只更新自己填的 QQ 号（已验证过的不动，避免一次手滑把验证抹掉）。
              // 老会话没有 game_identities 行时补一行（走主库记录 QQ 验证信息）。
              const claimed = String(body.qq ?? "").trim();
              const row = identityRow(existing.id);
              if (!row) {
                store.db
                  .prepare(
                    "INSERT OR REPLACE INTO game_identities(token_hash,claimed_qq,created,last_seen) VALUES(?,?,?,?)",
                  )
                  .run(
                    existing.id,
                    /^\d{5,12}$/.test(claimed) ? claimed : "",
                    store.clock(),
                    store.clock(),
                  );
              } else if (claimed && /^\d{5,12}$/.test(claimed)) {
                store.db
                  .prepare(
                    "UPDATE game_identities SET claimed_qq=?, last_seen=? WHERE token_hash=?",
                  )
                  .run(claimed, store.clock(), existing.id);
              }
              const merged = await actor(req);
              json({ ok: true, identity: merged.identity, account: merged.identity });
              return;
            }
            const id = crypto.randomBytes(32).toString("hex");
            const hash = guestHash(id);
            const claimed = String(body.qq ?? "").trim();
            if (claimed && !/^\d{5,12}$/.test(claimed)) {
              json({ ok: false, error: "请输入 5~12 位 QQ 号" }, 400);
              return;
            }
            store.db
              .prepare("INSERT INTO game_guest_sessions VALUES(?,?)")
              .run(hash, store.clock() + 30 * 86400000);
            players.remember("host", hash, store.clock() + 30 * 86400000);
            store.db
              .prepare(
                "INSERT OR REPLACE INTO game_identities(token_hash,claimed_qq,created,last_seen) VALUES(?,?,?,?)",
              )
              .run(hash, claimed, store.clock(), store.clock());
            json(
              {
                ok: true,
                identity: identityOf(identityRow(hash), players.identity("host")),
              },
              200,
              {
                "set-cookie": `game_guest=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000`,
              },
            );
            return;
          }
          if (route === "logout") {
            const m = String(req.headers.cookie || "").match(/game_guest=([a-f0-9]{64})/);
            if (m) players.revoke(guestHash(m[1]));
            json({ ok: true }, 200, {
              "set-cookie":
                "game_guest=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
            });
            return;
          }
          if (route === "identity") {
            const a = await actor(req);
            json({
              ok: true,
              entered: !!a,
              identity: a?.identity || { verified: false },
              account: a?.identity || null,
            });
            return;
          }
          if (route === "history") {
            const a = await actor(req);
            json({
              ok: true,
              entered: !!a,
              identity: a?.identity || null,
              messages: [],
            });
            return;
          }
          if (route === "challenge") {
            const a = await actor(req);
            if (!a) {
              json({ ok: false, error: "请先进入小屋" }, 401);
              return;
            }
            const row = identityRow(a.id);
            if (row?.verified_qq) {
              json({ ok: true, identity: identityOf(row, a.identity || {}) });
              return;
            }
            const claimed = String(row?.claimed_qq || "");
            if (!claimed) {
              json({ ok: false, error: "请先填写自己的 QQ 号" }, 400);
              return;
            }
            // 同一个 QQ 每 10 分钟最多试 3 次，防止有人拿验证码当靶子乱试。
            const now = store.clock();
            const prev = (challengeLimits.get(claimed) || []).filter(
              (t) => now - t < 10 * 60000,
            );
            if (prev.length >= 3) {
              json(
                { ok: false, error: "验证码申请频繁，请十分钟后再试" },
                429,
              );
              return;
            }
            challengeLimits.set(claimed, [...prev, now]);
            const code = crypto.randomBytes(4).toString("hex").toUpperCase();
            store.db
              .prepare(
                "UPDATE game_identities SET challenge_hash=?, challenge_until=? WHERE token_hash=?",
              )
              .run(
                crypto.createHash("sha256").update(code).digest("hex"),
                now + 10 * 60000,
                a.id,
              );
            json({
              ok: true,
              command: "小屋验证 " + code,
              botQQ: maskQQ(String(c.botQQ || ownerQQ)),
              expiresInSeconds: 600,
              hint: "用所填 QQ 私聊大锅的鱼鱼发送这句话，再回来点「我已发送，检查验证」。",
            });
            return;
          }
          json({ ok: false, error: "尚未连接QQ；当前可独立游玩" }, 503);
          return;
        }
        // 日记（用户 m07796）：「改成每天记录 去了哪些地方，赚了多少花了多少，
        // 打倒了哪些怪物，等等；左右可以翻页，可以选日期」。
        // 原来走老桥接 3102，桥接一关就只剩一句「尚未连接QQ」——现在直接读本机
        // events 表按天整理，不依赖 QQ。
        // 权限：内容已经全是游戏自己的流水（去过哪、赚了多少、打了谁），不再是
        // 和老桥接的私聊记录，所以只要求「进了小屋」，不再卡 canReadDiary ——
        // 否则换个浏览器 cookie 看不到自己写的日记，比看不见更烦人。
        if (route === "journal-days" || route === "journal-day") {
          const a = await actor(req);
          if (!a) {
            json({ ok: false, error: "先进入小屋" }, 401);
            return;
          }
          const canRead = a.playerId === "host";
          const events = readEvents((a.store || store).db);
          const days = journalDays(events);
          if (route === "journal-days") {
            json({ ok: true, canRead, days });
            return;
          }
          const want = String(body.day || "");
          const day = days.includes(want) ? want : days[0] || "";
          if (!day) {
            json({ ok: true, canRead, days, day: "", entry: null, blocks: [] });
            return;
          }
          const entry = journalFor(events, day);
          json({
            ok: true,
            canRead,
            days,
            day,
            entry,
            blocks: journalBlocks(entry),
          });
          return;
        }
        if (route === "state") {
          const a = await actor(req);
          json({
            ...(a?.store || store).snapshot(),
            build: buildId(),
            // 用户 m08490 第 1A 条：右上角显示的这个时间，就是他判断「是不是旧页面」的依据。
            buildAt: buildAt(),
            entered: !!a,
            identity: a?.identity || { verified: false },
            // 播报设置（用户 m14499 第 6 条 A）：界面要能选发哪个群/私聊。
            // 和适配层读的是同一个文件，改完适配层下一次就按新值发。
            bulletin: publicBulletinSetting(),
          });
          return;
        }
        if (route === "bulletin") {
          const a = await actor(req);
          if (!a || a.playerId !== "host") {
            json({ ok: false, error: "只有鱼鱼账号能改播报设置" }, 403);
            return;
          }
          if (!a) {
            json({ ok: false, error: "先进入小屋" }, 401);
            return;
          }
          const live = config();
          const cur = live.bulletin || {};
          const next = {
            targets: Array.isArray(body.targets)
              ? body.targets
                  .map((s) => String(s).trim())
                  .filter((s) => /^(group|private):\d+$/.test(s))
              : cur.targets || [],
            at: String(body.at ?? cur.at ?? live.ownerQQ ?? "").replace(/\D/g, ""),
            muted: body.muted === undefined ? cur.muted === true : body.muted === true,
            // 攒着不发（用户 m15077）：不主动刷群，等被 @ 问情况再总结
            hold: body.hold === undefined ? cur.hold === true : body.hold === true,
          };
          const file = path.join(ROOT, "config.local.json");
          const all = JSON.parse(fs.readFileSync(file, "utf8"));
          all.bulletin = next;
          fs.writeFileSync(file, JSON.stringify(all, null, 2) + "\n", "utf8");
          json({ ok: true, bulletin: next });
          return;
        }
        if (route === "showcase") {
          const a = await actor(req);
          if (!a || a.playerId !== "host") {
            json({ ok: false, error: "测试和其他玩家存档不能向群里发图" }, 403);
            return;
          }
          if (!a) {
            json({ ok: false, error: "先进入小屋" }, 401);
            return;
          }
          const kind = String(body.kind || "");
          const id = String(body.id || "");
          if (!SHOWCASE_KINDS.includes(kind)) {
            json({ ok: false, error: "发不了这类东西" }, 400);
            return;
          }
          // 先在本进程里试一下能不能取到内容 —— 取不到就别排队，免得群里收到半条。
          const item = showcaseFor(store.snapshot(), kind, id);
          if (!item) {
            json({ ok: false, error: "找不到这一件" }, 404);
            return;
          }
          const setting = publicBulletinSetting();
          const target = String(body.target || "").trim();
          const tgt = /^(group|private):\d+$/.test(target) ? target : setting.targets[0] || "";
          // 没配播报目标就别排队 —— 排进去也发不出去，只会留一条失败记录。
          if (!tgt) {
            json({ ok: false, error: "还没设置播报发到哪儿，先去设置里加一个群或私聊" }, 400);
            return;
          }
          const jobId = `show:${Date.now().toString(36)}:${crypto.randomUUID().slice(0, 8)}`;
          store.enqueue(jobId, "showcase", {
            kind,
            id,
            target: tgt,
            // 手动发的都 @ 主人一下，不然群里刷过去他自己也看不到（用户 m06987）。
            at: setting.at || "",
            queuedAt: Date.now(),
          });
          json({ ok: true, queued: jobId, target: tgt, title: item.title });
          return;
        }
        if (route === "action") {
          const a = await actor(req);
          if (!a) {
            json({ ok: false, error: "先进入小屋" }, 401);
            return;
          }
          let command = body.command;
          if (!command) {
            const name = body.name;
            command = {
              requestId: body.requestId || crypto.randomUUID(),
              type:
                name === "restock"
                  ? "restock"
                  : name === "backpack_set"
                    ? "backpack_set"
                    : name?.startsWith("curtain_")
                      ? "furniture"
                      : "activity",
              args:
                name === "restock"
                  ? { item: body.item }
                  : name === "backpack_set"
                    ? { items: body.items }
                    : name?.startsWith("curtain_")
                      ? {
                          key: "curtainClosed",
                          value: name === "curtain_close",
                        }
                      : { name },
            };
          }
          if (
            ![
              // 飞空艇船上操作（2026-12-30）：board / leave / sleep / stroll / inspect_engine / deck_rest / lookout
              "airship_act",
              "activity",
              "furniture",
              "restock",
              "auto_restock",
              "backpack_set",
              "pet_interact",
              "gather_go",
              // 扎营（用户 m02471）：两轮之间歇着 / 吃干粮 / 提前收帐篷。
              "camp",
              "city_visit",
              "city_npc_talk",
              "salin_event",
              // 旅社（用户 m03131）：过夜 / 歇会儿 / 吃饭 / 借锅。
              "inn",
              // 换据点（用户 m03131）：先到过那座城，才能去它周边的采集点。
              "travel_city",
              // 2026-12-26：唯一激活的家据点（萨林工房 / 学园宿舍）。
              "set_home",
              "alchemy_brew",
              "shelf_set",
              "shelf_sell",
              "equip",
              "learn_recipe",
              "learn_skill",
              // 炼金技法树（用户 m03974）：花炼金点解锁一个「品类 × 阶」节点，
              // 该节点下的配方一次性进配方书（免费，不花金币）。
              "unlock_alchemy_node",
              // 天赋四系（用户 m03193）：每 5 级 1 点，战斗/魔法/炼金/旅行各 5 个 × 3 级。
              "upgrade_talent",
              "respec_talents",
              // 2026-11-29 鱼鱼 fb:mx14ddlz：洗技能点（战斗点，价格 200/点）。
              "respec_skills",
              "claim_commission",
              "claim_weekly",
              // 学园学分兑换（2026-12-26）：校长办公室把学分换成 3.5 阶装备。
              "credit_redeem",
              // 船坞工票兑换（2026-12-28）：空港船坞用船坞工票换料包。
              "dock_redeem",
              // 日常委托（2026-12-21 用户 m02333）：接单 / 交付 / 送包裹 / 拆没鉴定的配方卷。
              "errand_accept",
              "errand_deliver",
              "errand_parcel",
              "errand_open",
              // 具名任务链（任务包 9）：接一条线 / 交当前阶段。
              "quest_accept",
              "quest_turnin",
              // 任务（2026-11-24 用户 #e0b58f88）：当前任务/已完成任务那套，
              // 交付要在交付点（铁匠铺/市场/别的城镇）按 task_claim 交。
              "task_claim",
              // 2026-11-25 用户 m15378「对了新的功能，记得给鱼鱼开接口，包括天赋，任务，成就那些」：
              // `achievement_claim` 在 world.mjs 里早就实现了，但**一直漏在这个白名单外**，
              // 桥接那边根本发不过来 —— 鱼鱼看得见成就却一个都领不了。
              "achievement_claim",
              // 2026-12-19 用户 m16637「都做」/ 鱼鱼 fb:mxiumsn7「手都酸了」：
              // 一次领一批（含累计成就点里程碑），桥接不传 id 时走这条。
              "achievement_claim_all",
              "sell_direct",
              "buy_item",
              // 配方小铺（用户 m12773）：湖畔工坊那类只卖配方的地方走这条。
              "buy_recipe",
              // 铁匠铺（用户 m05892）：熔炉工房那类「借别人炉子」的点，
              // 卖金属料 / 金属配方 / 铁质工具 / 非魔法金属武器。
              "smith_buy",
              // 集市（用户 m20910）：和工会小卖部两套货单，买卖分开算。
              "stall_buy",
              "stall_sell",
              "garden_plant",
              "garden_plant_all",
              "garden_harvest",
              "garden_harvest_all",
              "pond_stock",
              "pond_stock_all",
              "pond_harvest",
              "pond_harvest_all",
              "drink_potion",
              // 2026-11-23 用户 m11081「什么各种药剂卷，炼金物品什么的」：
              // 卷轴以前只是躺在仓库里的文案，现在能真撕（采集增益 / 立刻回家 / 封一手战术）。
              "use_scroll",
              "work",
            ].includes(command.type)
          )
            throw Error("操作无效");
          json({ ...(a.store || store).transact(command, a), identity: a.identity || null });
          return;
        }
        json({ ok: false, error: "未知接口" }, 404);
        return;
      }
      if (
        req.method === "GET" &&
        /^\/room-photo\/[a-f0-9-]{36}(\/thumb)?$/.test(url.pathname)
      ) {
        const parts = url.pathname.split("/"),
          id = parts[2];
        if (!store.raw().photos.some((x) => x.photoId === id)) {
          json({ ok: false }, 404);
          return;
        }
        const file = path.join(
          ROOT,
          "state/photos",
          id + (parts[3] ? ".thumb.webp" : ".img"),
        );
        if (!fs.existsSync(file)) {
          json({ ok: false }, 404);
          return;
        }
        const b = fs.readFileSync(file),
          type = parts[3]
            ? "image/webp"
            : b[0] === 137
              ? "image/png"
              : b[0] === 255
                ? "image/jpeg"
                : "image/webp";
        res.writeHead(200, {
          ...headers,
          "content-type": type,
          "cache-control": "public, max-age=86400",
        });
        res.end(b);
        return;
      }
      if (req.method === "GET") {
        const rel = ["/", "/room", "/game"].includes(url.pathname)
            ? "index.html"
            : decodeURIComponent(url.pathname).replace(/^\/+/, ""),
          base = path.join(ROOT, "dist"),
          file = path.resolve(base, rel);
        if (
          !file.startsWith(base + path.sep) ||
          !fs.existsSync(file) ||
          !fs.statSync(file).isFile()
        ) {
          json({ ok: false, error: "页面不存在" }, 404);
          return;
        }
        const mime =
          {
            ".js": "text/javascript; charset=utf-8",
            ".css": "text/css; charset=utf-8",
            // 2026-11-25 用户「乱码修」：原来只写 `text/html`，没有 charset。
            // 页面里虽有 <meta charset="UTF-8">，但当响应头缺 charset 且走 br/gzip 时，
            // 部分浏览器/工具会先按 latin-1 解码，中文就成了 `é±¼é±¼`。
            ".html": "text/html; charset=utf-8",
            ".json": "application/json; charset=utf-8",
            ".webp": "image/webp",
            ".svg": "image/svg+xml; charset=utf-8",
          }[path.extname(file)] || "application/octet-stream";
        const fst = fs.statSync(file);
        const etag = `W/"${fst.size}-${Math.round(fst.mtimeMs)}"`;
        const lastMod = fst.mtime.toUTCString();
        const cacheCtl =
          rel === "index.html"
            ? "no-store"
            : /-[A-Za-z0-9_-]{8}\.(js|css)$/.test(rel)
              ? "public, max-age=31536000, immutable"
              : /\.(webp|png|jpg|jpeg|woff2?)$/.test(rel)
                ? "public, max-age=604800"
                : "no-cache";
        // 2027-01-02 图片加载提速：带 ETag / Last-Modified + 304，强刷或重开页面时
        // 没改过的图片浏览器直接用本地缓存，不再重复下载几百 KB 的原图。
        if (
          rel !== "index.html" &&
          (req.headers["if-none-match"] === etag ||
            (req.headers["if-modified-since"] && Date.parse(String(req.headers["if-modified-since"])) >= Math.floor(fst.mtimeMs / 1000) * 1000))
        ) {
          res.writeHead(304, { etag, "last-modified": lastMod, "cache-control": cacheCtl });
          res.end();
          return;
        }
        const enc = String(req.headers["accept-encoding"] || ""),
          compressed =
            enc.includes("br") && fs.existsSync(file + ".br")
              ? "br"
              : enc.includes("gzip") && fs.existsSync(file + ".gz")
                ? "gzip"
                : null;
        res.writeHead(200, {
          ...headers,
          "content-type": mime,
          "cache-control": cacheCtl,
          etag,
          "last-modified": lastMod,
          vary: "Accept-Encoding",
          ...(compressed ? { "content-encoding": compressed } : {}),
        });
        // 上面 existsSync 之后、真正打开文件之前有个窗口期：重建前端时 vite 会先清空
        // dist/assets 再写新文件，这期间正好有人请求旧资源，createReadStream 就会抛
        // ENOENT。以前这个错误没人接，直接以 unhandled 'error' 把整个核心进程打死
        // （2026-11-10 14:19 就这么崩过一次）。这里接住，返回 404 让前端自己重试。
        const stream = fs.createReadStream(
          compressed ? file + (compressed === "br" ? ".br" : ".gz") : file,
        );
        stream.on("error", () => {
          if (!res.headersSent) {
            try {
              json({ ok: false, error: "文件不存在" }, 404);
            } catch {}
          } else {
            res.destroy();
          }
        });
        stream.pipe(res);
        return;
      }
      json({ ok: false }, 404);
    } catch (e) {
      json({ ok: false, error: String(e.message).slice(0, 100) }, 400);
    }
  });
  // 2026-12-31：keepAliveTimeout 默认 5s，本机快照稍慢（约 5~6s 一轮）时，
  // 客户端 undici 恰好复用正在关闭的空闲连接会偶发 read ECONNRESET（mood.test 稳定复现）。
  // 放宽到 60s，并在 headersTimeout 保持大于 keepAliveTimeout。
  server.keepAliveTimeout = 60 * 1000;
  server.headersTimeout = 65 * 1000;
  const ws = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  server.on("upgrade", (req, socket, head) => {
    if (
      req.url !== "/api/room-events" ||
      !req.headers.origin ||
      !originOK(req)
    ) {
      socket.destroy();
      return;
    }
    ws.handleUpgrade(req, socket, head, (s) => {
      const m = String(req.headers.cookie || "").match(/game_guest=([a-f0-9]{64})/);
      const found = m ? players.actor(guestHash(m[1])) : null;
      s._playerStore = found?.store || store;
      if (s._playerStore !== store) watchPlayerStore(s._playerStore);
      ws.emit("connection", s, req);
      s.send(
        JSON.stringify({
          type: "revision",
          revision: s._playerStore.raw().revision,
        }),
      );
    });
  });
  const changed = (e) => {
    for (const client of ws.clients)
      if (client.readyState === 1 && (client._playerStore || store) === store)
        client.send(JSON.stringify({ type: "revision", ...e }));
  };
  store.on("change", changed);
  const offPlayerChanges = new Map();
  const watchPlayerStore = (st) => {
    if (!st || st === store || offPlayerChanges.has(st)) return;
    const h = (e) => {
      for (const client of ws.clients) if (client.readyState === 1 && client._playerStore === st) client.send(JSON.stringify({ type: "revision", ...e }));
    };
    st.on("change", h);
    offPlayerChanges.set(st, () => st.off("change", h));
  };
  const tick = setInterval(() => {
    store.snapshot();
    const w = store.raw(),
      now = Date.now(),
      trip = w.travel.current;
    if (
      trip &&
      now >= trip.departedAt + (trip.returnAt - trip.departedAt) * 0.5 &&
      !trip.photoScene
    ) {
      store.transact({
        type: "photo_capture",
        requestId: "capture:" + trip.id,
        args: {},
      });
      store.enqueue("progress-plan:" + trip.id, "share", {
        tripId: trip.id,
        progress: true,
        plan: true,
      });
      // 到达地点的截图（用户 m06948）：走到一半就算「到了」，发一张地点图。
      store.enqueue("bulletin:arrive:" + trip.id, "bulletin", {
        stage: "arrive",
        tripId: trip.id,
      });
    }
    const h = new Date(now + 28800000).getUTCHours();
    // 每天第一张「今日委托」卡片（用户 m06948：接到任务就发消息，截图显示任务是什么）。
    // 用户 m14499 定稿：「每日委托改成 8 点发布，不要 0 点，鱼鱼看到就要做」
    // ⇒ 换日时刻（commissionDayKey 的 8 点）与播报时刻必须是同一刻：
    //   卡片入队时如果还在 23:00~08:00，store.enqueue 会自动顺延到早上 8 点，
    //   到点时委托也正好刚换成新的一批，她看到就该做了。
    const day = commissionDayKey(now);
    store.enqueue(dailyBulletinId(day), "bulletin", { stage: "daily", day }, now);
    if (!trip && h >= QUIET_TO && h < QUIET_FROM && now >= w.travel.nextDecisionAt)
      store.enqueue(
        "decision:" + Math.floor(now / 1800000),
        "decision",
        {},
        now,
      );
    // 回家炼金 → 交委托 → 卖存货：她在家闲着的时候自己往下走一步
    // （用户 m06948 要的全流程里，这一段原来只有我手动点才会发生）。
    // 夜里不做，免得半夜炸锅的动静和播报都堆到早上。
    if (!trip && h >= QUIET_TO && h < QUIET_FROM) {
      store.enqueue("autowork:" + Math.floor(now / 300000), "autowork", {}, now);
    }
    for (const t of w.travel.pending) {
      if (
        t.photo?.status === "ready" &&
        !store.db
          .prepare(
            "SELECT id FROM outbox WHERE kind='share' AND status='pending' AND json_extract(payload,'$.tripId')=?",
          )
          .get(t.id)
      )
        store.transact({
          type: "trip_archive",
          requestId: "archive:" + t.id,
          args: { tripId: t.id },
        });
    }
  }, 5000);
  tick.unref();
  const weather = new Weather(c.weather, store);
  const arcadeTimer = setInterval(() => {
    try {
      store.arcade.settleDue();
    } catch {
      console.warn("[arcade] 回合恢复稍后重试");
    }
  }, 250);
  arcadeTimer.unref();
  weather.start();
  let drawing = false;
  const photoTimer = setInterval(async () => {
    if (drawing || !c.drawing?.enabled) return;
    store.db
      .prepare(
        "UPDATE outbox SET status=CASE WHEN attempts<3 THEN 'pending' ELSE 'abandoned' END WHERE kind='photo' AND status='attempted' AND started<?",
      )
      .run(Date.now() - 15 * 60000);
    const job = store.claim("photo");
    if (!job) return;
    drawing = true;
    try {
      const t = store
        .raw()
        .travel.pending.find((t) => t.id === job.payload.tripId);
      if (!t) throw Error("旅程不存在");
      await drawTravelPhoto(
        t.photoScene,
        {
          ...c.drawing,
          referenceFile: path.resolve(ROOT, c.drawing.referenceFile),
        },
        path.join(ROOT, "state/photos"),
        store,
      );
      let assetVersion;
      try {
        assetVersion = JSON.parse(
          fs.readFileSync(
            path.join(ROOT, "state/photos", t.id + ".meta.json"),
            "utf8",
          ),
        ).assetVersion;
      } catch {}
      store.transact({
        type: "photo_ready",
        requestId: "photo-ready:" + t.id,
        args: {
          tripId: t.id,
          assetVersion,
          caption: albumCaption(t.photoScene, t.place.label, t.id),
        },
      });
      store.enqueue("share-plan:" + t.id, "share", {
        tripId: t.id,
        plan: true,
      });
      store.finish(job.id);
    } catch (error) {
      store.retryPhoto(job.id, safeDrawingFailure(error));
    } finally {
      drawing = false;
    }
  }, 10000);
  photoTimer.unref();
  server.on("close", () => {
    clearInterval(arcadeTimer);
    clearInterval(tick);
    clearInterval(photoTimer);
    weather.stop();
    store.off("change", changed);
    players.close();
    ws.close();
  });
  return { server, store };
}
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.join(ROOT, "src/server.mjs")
) {
  const c = config(),
    { server } = makeServer(c);
  server.listen(c.port, c.host, () =>
    console.log("小屋核心已启动：http://" + c.host + ":" + c.port + "/room"),
  );
}
