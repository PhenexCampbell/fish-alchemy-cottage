import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync("E:/Other/alchemy-cottage/game/state/world.db", { readOnly: true });
const w = JSON.parse(db.prepare("select json from world where id = 1").get().json);
const now = Date.now();
const W = await import("../src/core/workshop.mjs");
W.publicWorkshop(w, now);
