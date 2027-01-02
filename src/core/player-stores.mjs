import fs from "node:fs";
import path from "node:path";
import { Store } from "./store.mjs";
import { CITY_IDS, cityInfo } from "./city.mjs";
import { initial } from "./world.mjs";

/** Per-player worlds. The host world and its automation always stay separate. */
export class PlayerStores {
  constructor({ root, primary, database, now = () => Date.now() }) {
    this.root = root;
    this.primary = primary;
    this.dir = path.resolve(root, database || "state/players");
    this.now = now;
    this.stores = new Map([["host", primary]]);
    this.identities = new Map();
    this.sessions = new Map();
    this.primary.db.exec("CREATE TABLE IF NOT EXISTS player_sessions(token_hash TEXT PRIMARY KEY,player_id TEXT NOT NULL,expires INTEGER NOT NULL)");
    this.migrateLegacy();
    this.primary.db.prepare("DELETE FROM player_sessions WHERE expires<=?").run(this.now());
  }

  migrateLegacy() {
    const rows = this.primary.db.prepare("SELECT token_hash FROM game_guest_sessions WHERE expires>?").all(this.now());
    const stmt = this.primary.db.prepare("INSERT OR IGNORE INTO player_sessions(token_hash,player_id,expires) VALUES(?,?,?)");
    for (const row of rows) stmt.run(row.token_hash, "host", this.now() + 30 * 86400000);
  }

  createPlayerStore(playerId) {
    if (this.stores.has(playerId)) return this.stores.get(playerId);
    if (!/^[a-z][a-z0-9_-]{1,39}$/.test(playerId)) throw Error("玩家编号无效");
    const file = path.join(this.dir, playerId, "world.db");
    fs.mkdirSync(path.dirname(file), { recursive: true });
      const s = new Store(file, this.now);
    this.prepareTestIfNeeded(playerId, s);
    this.stores.set(playerId, s);
    return s;
  }

  configure(store) {
    store.drawingPrimary = this.primary.drawingPrimary;
    store.drawingFallback = false;
    store.drawingEnabled = false;
    store.arcade.reviewAvailable = false;
    return store;
  }

  openGuest() {
    let i = 1;
    while (this.stores.has(`guest-${String(i).padStart(4, "0")}`)) i++;
    const playerId = `guest-${String(i).padStart(4, "0")}`;
    const store = this.createPlayerStore(playerId);
    this.configure(store);
    this.identities.set(playerId, { claimedQQ: "", verifiedQQ: "", challenge: null });
    return { playerId, store, identity: this.identity(playerId) };
  }

  open(id) {
    if (id === "host") return { playerId: "host", store: this.primary, identity: this.identity("host") };
    if (id === "test") {
      const store = this.stores.get("test") || this.createPlayerStore("test");
      this.configure(store);
      this.prepareTest(store);
      return { playerId: "test", store, identity: this.identity("test") };
    }
    let store = this.stores.get(id);
    if (!store && fs.existsSync(path.join(this.dir, id, "world.db"))) store = this.createPlayerStore(id);
    if (!store) throw Error("没有这个玩家存档");
    this.configure(store);
    return { playerId: id, store, identity: this.identity(id) };
  }

  identity(playerId) {
    const rec = this.identities.get(playerId) || {};
    return {
      playerId,
      accountLabel: playerId === "host" ? "鱼鱼账号" : playerId === "test" ? "测试账号 · 全地图浏览" : `访客 ${playerId.slice(6)}`,
      sandbox: playerId === "test",
      canReadDiary: playerId === "host",
      verified: !!rec.verifiedQQ,
      qq: rec.verifiedQQ || "",
      claimedQQ: rec.claimedQQ || "",
      hint: playerId === "host" ? "鱼鱼的真实存档" : playerId === "test" ? "独立测试存档，可以看全部地图，不影响鱼鱼" : "独立访客存档",
    };
  }

  prepareTestIfNeeded(playerId, store) {
    if (playerId === "test") this.prepareTest(store);
  }

  prepareTest(store) {
    const w = store.raw();
    let changed = false;
    if (!w.testAccount || !w.sandbox?.allMaps) {
      w.testAccount = true;
      w.sandbox = { allMaps: true, createdAt: w.sandbox?.createdAt || this.now() };
      changed = true;
    }
    for (const id of CITY_IDS) {
      if (!w.visitedCities?.[id]) {
        w.visitedCities = { ...(w.visitedCities || {}), [id]: true };
        changed = true;
      }
    }
    // 测试账号瞬移换城时可能残留旧的出门/扎营行程，导致切回来一直显示「在帐篷里」出不了城；
    // 每次打开测试账号都把卡在外面的行程收掉，回到当前据点。
    if (w.travel?.current) {
      w.travel = { ...w.travel, current: null };
      w.location = "home";
      changed = true;
    }
    if (changed) {
      w.revision = (w.revision || 0) + 1;
      w.updatedAt = this.now();
      store.db.prepare("UPDATE world SET json=? WHERE id=1").run(JSON.stringify(w));
      store.emit("change", { revision: w.revision });
    }
  }

  remember(playerId, hash, expires) {
    const now = this.now();
    this.sessions.set(hash, { playerId, expires });
    this.identities.set(`${playerId}:${hash}`, this.identities.get(playerId) || { claimedQQ: "", verifiedQQ: "", challenge: null });
    this.primary.db.prepare("INSERT OR REPLACE INTO player_sessions(token_hash,player_id,expires) VALUES(?,?,?)").run(hash, playerId, expires);
  }

  actor(hash) {
    if (!hash) return null;
    const row = this.primary.db.prepare("SELECT player_id,expires FROM player_sessions WHERE token_hash=?").get(hash);
    const rec = row || this.sessions.get(hash);
    if (!rec || rec.expires <= this.now()) return null;
    const playerId = rec.playerId || rec.player_id;
    const opened = this.open(playerId);
    const identity = this.identity(playerId);
    return { id: hash, playerId, store: opened.store, identity, verifiedQQ: identity.qq || "" };
  }

  revoke(hash) {
    this.sessions.delete(hash);
    this.primary.db.prepare("DELETE FROM player_sessions WHERE token_hash=?").run(hash);
    this.primary.db.prepare("DELETE FROM game_guest_sessions WHERE token_hash=?").run(hash);
  }

  close() {
    for (const [id, s] of this.stores) if (id !== "host") s.close();
  }
}

export function publicPlayerCities(w, cities) {
  if (!w.sandbox?.allMaps) return cities;
  return Object.fromEntries(Object.entries(cities).map(([id, c]) => [id, { ...c, sandbox: true, mine: true, homeCity: c.id === (w.base || "salin") }]));
}

export function freshWorld(now = Date.now()) { return initial(now); }
