// 看 workshop 里 goods / materials 的结构，以及是否有现成的加物品函数
import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync("E:/Other/alchemy-cottage/game/state/world.db", { readOnly: true });
const w = JSON.parse(db.prepare("select json from world where id = 1").get().json);
const ws = w.workshop;
console.log("workshop keys:", Object.keys(ws).join(", "));
console.log("goods:", JSON.stringify(ws.goods));
console.log("materials sample:", JSON.stringify(Object.entries(ws.materials || {}).slice(0, 8)));
console.log("known len:", (ws.known || []).length);
console.log("talentBonus:", ws.talentBonus);
const W = await import("../src/core/workshop.mjs");
console.log("workshop exports:", Object.keys(W).join(", "));
