const fs = require("fs");
const R = JSON.parse(fs.readFileSync("../../_tmp_wm2/regions2.json", "utf8"));
const KEYS = {
  tristain: ["0", "2"],
  manalia: ["1"],
  ember: ["3", "12"],
  aure: ["5"],
  isles: ["15", "16", "17", "19", "22", "24"],
  skyisle: ["4", "6", "9", "10", "11", "13"],
};
const round2 = (v) => Math.round(v * 100) / 100;
const plates = [];
for (const [id, keys] of Object.entries(KEYS)) {
  const polys = [];
  for (const k of keys) {
    const r = R[k];
    if (!r) { console.log("MISSING", k); continue; }
    for (const p of r.polys || []) {
      if ((p.area || 0) < 2.0) continue;
      if (!p.pts || p.pts.length < 4) continue;
      polys.push({ area: round2(p.area), pts: p.pts.map(([x, y]) => [round2(x), round2(y)]) });
    }
  }
  polys.sort((a, b) => b.area - a.area);
  console.log(id, "polys", polys.length, "mainArea", polys[0] && polys[0].area, "pts", polys.reduce((s, p) => s + p.pts.length, 0));
  plates.push({ id, polys });
}

const nations = {
  tristain: { x: 23, y: 64 },
  manalia: { x: 57, y: 22 },
  ember: { x: 90, y: 49 },
  isles: { x: 84, y: 13 },
  aure: { x: 86, y: 80 },
  skyisle: { x: 42, y: 93 },
};
const cities = {
  salin: { x: 27.5, y: 31 },
  frostgate: { x: 38, y: 17 },
  mirror: { x: 16.5, y: 34 },
  hollow: { x: 13, y: 48 },
  redcliff: { x: 9, y: 59 },
  mosstone: { x: 50, y: 40 },
  amberhold2: { x: 31, y: 25 },
  deercreek: { x: 56, y: 28 },
  emberhold: { x: 84, y: 38 },
  violet: { x: 88, y: 45 },
  sunkentower: { x: 80, y: 74 },
  lamp: { x: 70, y: 27 },
  manaliaacad: { x: 46, y: 13 },
  skyport: { x: 50, y: 77 },
};

const out = { w: 1600, h: 900, image: "/assets/world-map.webp", nations, cities, plates };
fs.writeFileSync("scripts/catalog-world.json", JSON.stringify(out));
console.log("wrote scripts/catalog-world.json", fs.statSync("scripts/catalog-world.json").size, "bytes");
