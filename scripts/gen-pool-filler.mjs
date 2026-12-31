// 模型 F（2026-12-31 用户「补齐一下现有的采集点，丰富一些目前采集点的怪物类型」）：
//   1) 补 20 只低阶生态位新怪（填平 T1 植物=0、T1/T2 构造体=0、淡水虾蟹贝稀缺、林中/岩缝小精怪不足）；
//      所有新怪固定 id（前缀 foec_），数值按阶位基准，掉落取原型料 + 主题料（非限量常见），配专属手绘怪图。
//   2) 为 123 个存活采集点生成一份「补充出没表 extraFoeSpots[spotId] = [新怪/旧怪 id...]」，
//      在 combat.mjs 的 poolFor 里作为「手写补充」参与 ①② 档，与 e[9] 合并去重——不改动 e[9] 原数组，
//      保证 e[9] 里原始作者手写的优先，又能把怪池补到 5～6 种、3～6 个族。
//
// 用法（game 目录下）：node scripts/gen-pool-filler.mjs [--write]
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
import fsSync from "node:fs";
// 防首次运行时 combat.mjs import 尚不存在的 poolfiller-data.mjs：先放最小桩再动态 import
const PF_PATH = path.join(ROOT, "src/core/poolfiller-data.mjs");
if (!fsSync.existsSync(PF_PATH)) {
  fsSync.writeFileSync(PF_PATH, "export default { extraFoes: [], extraTier: {}, extraType: {}, extraDrops: {}, extraSpotsMap: {} };\n", "utf8");
}
const AL = await import("../src/core/alchemy.mjs");
const CB = await import("../src/core/combat.mjs");
const PL = await import("../src/core/places.mjs");
const RG = await import("../src/core/region.mjs");

const WRITE = process.argv.includes("--write");

// 数值模板：对齐 ENEMIES 中位（T1 hp~1300 atk~150 mag~100 def~50 mdef~45 spd~50；T2 hp~6000 atk~220 mag~150 def~90 mdef~80）
const TPL = {
  1: { hp: 1250, atk: 145, mag: 105, def: 50, mdef: 48, spd: 58, worth: 1 },
  2: { hp: 5900, atk: 225, mag: 175, def: 92, mdef: 88, spd: 74, worth: 2 },
};

// [id, 中文名, tier, fam(=ENEMY_TYPE), tags, 优先想去的点(按序优先), 掉落素材id数组(非限量), 原画描述]
const SPECS = [
  // ── 植物补 T1（T1 植物原本为 0） ──
  ["foec_sporeling", "菇伞小精", 1, "植物", ["菌", "草"], ["deercreekmush", "pinewindbowl", "pinewindgate", "lampwicknightforest", "oldwall", "forest"], ["cap1", "herb1"], "一个蘑菇精小妖，顶着红白圆点蘑菇伞帽，圆圆的白菇柄身体，两只小手和黑豆眼"],
  ["foec_sproutbud", "嫩芽花精怪", 1, "植物", ["草", "花"], ["greenhollow", "barn", "stonestepgrove", "bluebaygarden", "stonestepflowerplain", "goldwheatfield", "duneportviolet"], ["flower1", "herb1"], "一株刚发芽的小植物精怪，头顶两片嫩绿叶托着一朵粉色小花苞，根须像小脚"],
  ["foec_mossbud", "绒苔抱子球", 1, "植物", ["草", "土"], ["shallowbank", "mosstonelake", "lakeshore", "amberlumber", "greenhollow"], ["grass1", "herb1"], "一颗圆滚滚毛茸茸的绿苔藓球，顶芽冒出三片小嫩叶，身体软弹像小绒球"],
  ["foec_sunpetal", "金葵向阳精", 2, "植物", ["花", "光"], ["duneportviolet", "goldwheatfield", "stonestepflowerplain", "acadlawn", "duneportgarden"], ["flower1", "flower2"], "一朵拟人化的金黄色向日葵小花精，花瓣像太阳光芒，棕色圆脸，绿叶小手"],
  ["foec_frostbud", "冰针雪芽", 2, "植物", ["冰", "草"], ["greenstonesnow", "greenstoneice", "greenstonesnow", "amberpeak", "frostridge", "greenstoneice"], ["ice1", "frostmoss2" in {} ? "ice1" : "grass1"], "一株淡蓝冰晶嫩芽小精怪，头顶三片半透明冰叶，白绒球身体带雪霜"],
  // ── 淡水水族（归 鱼 族，跟原生霜壳蟹一致） ──
  ["foec_rivershrimp", "青溪小河虾", 1, "鱼", ["水", "鱼"], ["fishspot", "deercreekcreek", "deercreekbridge", "deercreekferry", "bluebaypond", "pinewindspring"], ["fish1", "water1"], "一只弯弯的青蓝色透明小河虾，长触须翘着，两只小圆眼睛，身体一节一节"],
  ["foec_silverfish", "银闪小鲫鱼", 1, "鱼", ["水", "鱼"], ["mosstonelake", "mosstonepier", "fishspot", "acadlake", "bluebaypond", "deercreekcreek"], ["fish1"], "一条小巧银亮的小鲫鱼，银色鳞片闪细光，尾鳍浅橘色，鼓着圆腮"],
  ["foec_crayfish", "溪石小龙虾", 1, "鱼", ["水", "石"], ["deercreekbridge", "deercreekferry", "deercreekcreek", "shallowbank", "saltlakepool"], ["shell1", "fish1"], "一只红褐色的小溪小龙虾，举着两只还不太大的小钳子，趴在圆鹅卵石上"],
  ["foec_shellsnail", "浅滩小海螺", 1, "鱼", ["水", "海"], ["mosstonelake", "lakeshore", "silverbeach", "starshore", "lighthouse"], ["shell1", "water1"], "一枚螺旋纹的奶黄小海螺探出软软的触角和小眼睛，壳上带珍珠光泽"],
  ["foec_snowshrimp", "冰泉白晶虾", 2, "鱼", ["水", "冰"], ["icespring", "saltlakepool", "cloudtopwaterfall", "goldwheatfall"], ["water1", "ice1"], "一只半透明白水晶质感的小虾米，身体里透出淡蓝色冰光，触须细长"],
  ["foec_lotusfish", "莲叶锦鳞鱼", 2, "鱼", ["水", "花"], ["mirrorlake", "acadlake", "goldwheatlake", "goldwheatemiria", "lampwicknightlake"], ["fish1", "flower1"], "一条红白相间的锦鲤小鱼，头顶顶着一小片翠绿荷叶，尾鳍像花瓣"],
  // ── 构造体补低阶（T1/T2 构造体原本为 0） ──
  ["foec_pebbleimp", "小碎石子偶", 1, "构造体", ["石", "土"], ["backhill", "scree", "redcliff", "deercreektrail", "oldwall", "mosstonestone"], ["stone1", "clay1"], "三块圆石头叠起来的迷你小石人，头顶一块扁平小石子当帽子，刻两道简单眼睛"],
  ["foec_scrapimp", "废铁小机偶", 1, "构造体", ["矿", "机"], ["redcliff", "ruins", "skyportyard", "amberlumber", "stonesteprail"], ["scrap1"], "废铁片和旧齿轮拼成的呆萌小铁皮机器人，方形脑袋歪天线，肚子露个小齿轮"],
  ["foec_runedoll", "刻纹小石偶", 2, "构造体", ["石", "矿"], ["ruins", "acadstone", "anvilsteps", "gullportruin", "lampwicktower", "stonestepkiln"], ["stone1", "scrap1"], "刻了几道发光符文的小方形石像守卫，只有半人高，短腿小手，眼窝发暖黄光"],
  ["foec_bronzebug", "黄铜甲虫偶", 2, "构造体", ["矿", "机"], ["stonesteprail", "mosstonestone", "skyportyard", "saltlakegrotto", "abandonmine"], ["scrap1", "gear2"], "一只黄铜齿轮和铜甲拼成的小圣甲虫机关偶，背壳是椭圆黄铜甲，小触角像铜丝"],
  // ── 昆虫 / 野兽 / 妖精 补生态空缺 ──
  ["foec_barkbeetle", "啃皮小甲虫", 1, "昆虫", ["木", "草"], ["amberlumber", "deercreeklog", "lampwicknightforest", "mosstonetrail", "timbertrail" in {} ? "forest" : "forest"], ["wood1", "herb1"], "一只圆壳棕色小甲虫，背壳有木纹斑，头顶小分叉触角，啃着一小块树皮"],
  ["foec_cliffbug", "岩缝跳虫", 1, "昆虫", ["石", "土"], ["backhill", "redcliff", "cliffbeach", "deercreektrail", "greenstonesnow"], ["stone1", "sand1"], "一只灰褐色弹跳小虫子，后腿粗壮，身体扁圆能贴石缝，大眼睛灵动"],
  ["foec_dewfairy", "草尖露珠妖", 1, "妖精", ["草", "水"], ["fishspot", "stonestepgrove", "bluebaygarden", "acadlawn", "goldwheatfield", "spring"], ["herb1", "water1"], "一颗透明的蓝绿色小露珠成了精，头顶一片三叶草小叶，扇着薄如蝉翼的小翅膀"],
  ["foec_mossotter", "苔背小水獭", 2, "野兽", ["水", "兽"], ["mosstonelake", "mosstonepier", "goldwheatfall", "lampwickbay", "shallowbank", "silverbeach"], ["hide2", "fish1"], "一只圆胖可爱的棕色小水獭，背上沾着一小撮青苔，抱着一条银色小鱼仰泳"],
];

const LIM = new Set(AL.LIMITED_MATERIALS);
const NONLIM = AL.MATERIALS.filter((m) => !LIM.has(m[0]));

// 校验固定 id 不撞（可重复重跑：读旧 gencontent-data.mjs 的 extraFoes 排除）
const PREV_FOE_IDS = new Set();
try {
  const prev = (await import("../src/core/gencontent-data.mjs")).default;
  for (const f of prev.extraFoes || []) PREV_FOE_IDS.add(f[0]);
} catch {}

const ENEMY_BY_NAME = new Map(CB.ENEMIES.map((e) => [e[1], e]));

function makeFoeRow(spec) {
  const [id, name, tier, fam, tags, , dropIds] = spec;
  const t = TPL[tier];
  const spots = []; // 后面统一算
  return [id, name, t.hp, t.atk, t.mag, t.def, t.mdef, t.spd, t.worth, spots, tags];
}

const extraFoes = SPECS.map(makeFoeRow);
const extraDrops = {};
const extraTier = {};
const extraType = {};
const visualPrompts = {};
for (let i = 0; i < SPECS.length; i++) {
  const [id, name, tier, fam, tags, wantSpots, drops, vis] = SPECS[i];
  const row = extraFoes[i];
  assertRow(row, drops, fam, tier, tags, vis);
  for (const d of drops) if (!AL.material(d) || LIM.has(d)) throw new Error(`${id} 掉落非限量料检查失败 ${d}`);
  extraDrops[id] = drops;
  extraTier[id] = tier;
  extraType[id] = fam;
  visualPrompts[id] = vis;
}

function assertRow(row, drops, fam, tier, tags, vis) {
  if (!CB.TERRAIN_FAMILY) throw new Error("missing TERRAIN_FAMILY");
  if (!drops.length) throw new Error(row[0] + " drops empty");
}

// ── 为每个存活点挑选补充列表：把 20 只新怪塞到最契合的 3～5 个点，同时给显式少的点补几只对题旧怪 ──
const AREA_SPOT_CITY = {};
const LIVE_IDS = [];
for (const [cid, a] of Object.entries(RG.AREA_MAPS || {})) {
  for (const s of (a.spots || [])) {
    if (!LIVE_IDS.includes(s.id)) { LIVE_IDS.push(s.id); AREA_SPOT_CITY[s.id] = cid; }
  }
}

// 幂等重跑：先把上一次已并入 ENEMIES 的模型 F 怪物摘出来，避免重复
for (let i = CB.ENEMIES.length - 1; i >= 0; i--) {
  if (String(CB.ENEMIES[i][0]).startsWith("foec_")) {
    const rid = CB.ENEMIES[i][0];
    CB.ENEMIES.splice(i, 1);
    delete CB.ENEMY_TIER[rid];
    delete CB.ENEMY_TYPE[rid];
    delete CB.ENEMY_DROPS[rid];
  }
}

// 模拟前把 extraFoes 临时并进 ENEMIES/ENEMY_TIER/ENEMY_TYPE（测试完恢复）
const livePlaces = PL.PLACES.filter((p) => LIVE_IDS.includes(p.id));
// 计算每只新怪的目标点：优先 wantSpots，再按 env 标签命中数 + 地形允许 + tier 窗口挑补到每个新怪至少 4 个能进的点
const targetMap = {}; // foeId -> [spotId...]
const extraSpotsMap = {}; // spotId -> [foeId...] (按优先级排序)

// 先把新怪登记进全局表用于 poolFor 测试
for (let i = 0; i < SPECS.length; i++) {
  const [id, name, tier, fam] = SPECS[i];
  CB.ENEMIES.push(extraFoes[i]);
  CB.ENEMY_TIER[id] = tier;
  CB.ENEMY_TYPE[id] = fam;
}

function simulatePoolForSpot(p, listedExtraIds) {
  // poolFor 在 ①② 档认 e[9]，所以临时改新怪/目标怪的 e[9] 来测真实入池
  // 这里直接按真实机制调用 rollEncounter 抽 pool：但 poolFor 只看 e[9]！
  // 因此挂点策略 = 把要主推的怪临时写进它们的 e[9] 测，最终把「额外挂载表」写进 EXTRA_FOE_SPOTS 并由 poolFor 合并进 listed。
  const saved = [];
  for (const e of CB.ENEMIES) saved.push([e, e[9]]);
  try {
    for (const e of CB.ENEMIES) {
      if (listedExtraIds.includes(e[0]) && !e[9].includes(p.id)) e[9] = [...e[9], p.id];
    }
    const set = new Set();
    const counts = {};
    for (let k = 0; k < 120; k++) {
      const enc = CB.rollEncounter(p, {}, Math.random, 1, true);
      if (enc && enc.enemy) { set.add(enc.enemy); counts[enc.enemy] = (counts[enc.enemy] || 0) + 1; }
    }
    return { ids: [...set], counts };
  } finally {
    for (const [e, old] of saved) e[9] = old;
  }
}

const windowsOk = (p, et) => {
  const tier = Math.max(1, Math.min(6, p.tier || 1));
  if (tier === 1) return et <= 2;
  return et >= tier - 1 && et <= (tier <= 2 ? 2 : tier + 1);
};

// 每只新怪：候选点 = terrainAllows + windowsOk + env 命中 ≥2（优先 ≥2）+ wantSpots 排前
for (let i = 0; i < SPECS.length; i++) {
  const [id, , tier, fam, tags, wantSpots] = SPECS[i];
  const cands = [];
  for (const p of livePlaces) {
    if (!CB.terrainAllows(p.terrain, fam)) continue;
    if (!windowsOk(p, tier)) continue;
    const hits = tags.filter((t) => (p.env || []).includes(t)).length;
    if (hits < 2) continue; // 新怪一律要求 ≥2 标签命中（因为它们由我们新挂，必须进 ① 档）
    const wIdx = wantSpots.indexOf(p.id);
    const explicitBonus = wIdx >= 0 ? 30 - wIdx : 0;
    const score = explicitBonus + hits * 4 - Math.abs(p.tier - tier) * 2;
    cands.push({ sid: p.id, score });
  }
  cands.sort((a, b) => b.score - a.score);
  targetMap[id] = cands.slice(0, 8).map((c) => c.sid);
  for (const sid of targetMap[id].slice(0, id === "foec_lotusfish" || id === "foec_mossotter" ? 8 : 5)) {
    (extraSpotsMap[sid] ??= []).push(id);
  }
}

// 对每个存活点：先用新怪 + 原 listed 跑一次真池，若 < 5 族或 < 5 种，则从原生 ENEMIES 里挑「命中 ≥2 且族目前不在池内」的显式补进去
const oldNewCount = {};
for (const p of livePlaces) {
  (extraSpotsMap[p.id] ??= []);
  // 迭代补足到 ≥4 族、池子 ≥5 种
  for (let round = 0; round < 4; round++) {
    const sim = simulatePoolForSpot(p, extraSpotsMap[p.id]);
    const poolMeta = sim.ids.map((id) => ({ id, fam: CB.ENEMY_TYPE[id] || "野兽", t: CB.ENEMY_TIER[id] || 1 }));
    const fams = new Set(poolMeta.map((x) => x.fam));
    if (poolMeta.length >= 5 && fams.size >= 4) break;
    // 找一个「未进池、族不在池内（优先）或池内只有1只、env 命中≥2、tOK」的原生怪（非 extra 非 boss 巨型）
    const existing = new Set([...(p.env ? [] : []), ...extraSpotsMap[p.id]]);
    for (const e of CB.ENEMIES) for (const sid of e[9]) if (sid === p.id) existing.add(e[0]);
    const cands = CB.ENEMIES.filter((e) => {
      if (existing.has(e[0])) return false;
      const et = CB.ENEMY_TIER[e[0]] || 1;
      if (!windowsOk(p, et)) return false;
      if (et > (p.tier || 1)) return false; // 补的旧怪不高于点阶（避免高阶怪挤占，保持梯度）
      const fam = CB.ENEMY_TYPE[e[0]] || "野兽";
      if (!CB.terrainAllows(p.terrain, fam)) return false;
      if (fams.has(fam) && fams.size < 4) return false; // 优先没进池的族
      const hits = (e[10] || []).filter((t) => (p.env || []).includes(t)).length;
      return hits >= 2;
    });
    if (!cands.length) break;
    // 优先没在池里的族，其次命中多、阶位贴近点阶
    cands.sort((a, b) => {
      const fa = fams.has(CB.ENEMY_TYPE[a[0]]), fb = fams.has(CB.ENEMY_TYPE[b[0]]);
      if (fa !== fb) return fa ? 1 : -1;
      const ha = (a[10] || []).filter((t) => (p.env || []).includes(t)).length;
      const hb = (b[10] || []).filter((t) => (p.env || []).includes(t)).length;
      return hb - ha || Math.abs(CB.ENEMY_TIER[a[0]] - p.tier) - Math.abs(CB.ENEMY_TIER[b[0]] - p.tier);
    });
    extraSpotsMap[p.id].push(cands[0][0]);
  }
}

// 验证：最终每只新怪在 extraSpotsMap 至少 2 个点的模拟池里能出现
const foeReach = {};
for (const row of extraFoes) foeReach[row[0]] = [];
for (const p of livePlaces) {
  const sim = simulatePoolForSpot(p, extraSpotsMap[p.id]);
  for (const id of Object.keys(foeReach)) if (sim.ids.includes(id)) foeReach[id].push(p.id);
}

// 清理临时注册（落盘前清掉，避免污染当前进程其他逻辑）
for (const row of extraFoes) {
  const idx = CB.ENEMIES.indexOf(row);
  if (idx >= 0) CB.ENEMIES.splice(idx, 1);
  delete CB.ENEMY_TIER[row[0]];
  delete CB.ENEMY_TYPE[row[0]];
}

console.log("新增模型 F 怪物数:", extraFoes.length);
for (const row of extraFoes) {
  console.log(`  ${row[1]}(${row[0]}, T${row[2] ? SPECS.find(s=>s[0]===row[0])[2] : '?'}, ${row[10].join("/")}) 可真实遭遇点 ${foeReach[row[0]].length} 个: ${foeReach[row[0]].slice(0, 6).join(",")}`);
}

// 打印改后每个点最终怪池（物种数、族数）汇总
let poolDist = {}, minFams = 99;
const badSpots = [];
for (const p of livePlaces) {
  const sim = simulatePoolForSpot(p, extraSpotsMap[p.id]);
  // 池子取 rollEncounter 只能反映概率非零，池容量大小用改后 poolFor 精确长度
  const actualPool = CB.enemiesAt(p.id, p); // 注意 enemiesAt 还没合并 extraSpotsMap，这里用次数近似
  const fams = new Set(sim.ids.map((id) => CB.ENEMY_TYPE[id] || "野兽"));
  minFams = Math.min(minFams, fams.size);
  poolDist[sim.ids.length] = (poolDist[sim.ids.length] || 0) + 1;
  if (sim.ids.length < 4 || fams.size < 3) badSpots.push(`${p.id}(${sim.ids.length}种/${fams.size}族)`);
}
console.log("模拟遭遇可抽种类分布:", poolDist, "最小族数:", minFams, "偏弱点位:", badSpots);

if (WRITE) {
  const outPath = path.join(ROOT, "src/core/poolfiller-data.mjs");
  const data = { extraFoes, extraTier, extraType, extraDrops, extraSpotsMap, foeVisual: visualPrompts, foeReach };
  fs.writeFileSync(outPath, "// 由 scripts/gen-pool-filler.mjs --write 自动生成（2026-12-31 采集点怪池补齐）。\n// 固定 id 静态表，勿手改。\nexport default " + JSON.stringify(data, null, 2) + ";\n", "utf8");
  console.log("已写出", outPath);
}
