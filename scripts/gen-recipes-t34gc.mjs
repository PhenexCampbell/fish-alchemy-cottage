// 方案③ 子任务 B：T3「探索向装备」+ T4「储备装备与装饰小摆件」配方补齐。
// 用法（game 目录下）：node scripts/gen-recipes-t34gc.mjs [--write]
// 产出：src/core/recipes-t34gc-data.mjs（独立数据文件；不改 alchemy.mjs / gencontent-data.mjs）
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "src/core/recipes-t34gc-data.mjs");
const WRITE = process.argv.includes("--write");

// ── 配方表 ───────────────────────────────────────────────────────────────
// 行格式与 alchemy.mjs 的 RECIPES 完全一致：[id, 名称, "gear"|"curio", 槽位, baseValue, effect, 说明]
// 说明：T4 必须「不吃 4 阶地图独占料」。当前 1～3 阶存活采集点能产出的 4 阶非限量素材只有
//   star4（星/光，3 阶点 5 处）、ice4（冰/晶/光，3 阶点 1 处）、flower5（花/光，3 阶点 1 处）。
//   所以 T4 配方的主料（数量最大的非固定 id 标签槽）一律用「星 / 冰 / 花」且其中至少
//   投一件 tier 4 的料（运行时 pickTierProblem 才不报「材料阶不够」）；另配的辅料用低 floor 标签。
//   次要槽位用 floor<=1 的标签（矿/皮/草/木/火/石/骨/海/水/魔/晶(floor2, 3阶点有 gem2)）。
const T3 = [
  // ── waist（腰带）5 件：省精力 / 多带 / 稀有 / 品质 / 夜路 ──
  ["gear_exp3_belt_herb", "采药腰带", "gear", [["草", 2], ["皮", 1]], 172, { slot: "waist", energy: 0.05, extra: 0.08 },
    "腰侧缝了一排浅口的布袋，走两步就晃一下。她只要低头看一眼，就知道今天该往哪片草里钻。"],
  ["gear_exp3_belt_ore", "矿工腰包", "gear", [["矿", 2], ["皮", 1]], 186, { slot: "waist", energy: 0.05, extra: 0.08 },
    "粗帆布做的硬腰包，边角磨得发白。装过太多石头，拎起来还带着一股铁锈味。"],
  ["gear_exp3_belt_fish", "钓者腰绳", "gear", [["皮", 2], ["水", 1]], 168, { slot: "waist", rare: 0.1, extra: 0.06 },
    "细麻绳编的，末端拴着小铜扣。抛竿的时候它贴着腰，鱼线就不会缠成一团。"],
  ["gear_exp3_belt_bag", "行者杂物带", "gear", [["皮", 1], ["草", 1], ["矿", 1]], 240, { slot: "waist", extra: 0.1, spd: 10 },
    "一圈挂满小扣的皮带，什么都能往上别：草药、绣片、喝空的瓶子。"],
  ["gear_exp3_belt_lamp", "夜行束腰", "gear", [["皮", 1], ["火", 1], ["魔", 1]], 208, { slot: "waist", energy: 0.06, night: true },
    "内衬缝了一线会发淡光的细藤。夜里不必举灯，低头就能看清脚边的石阶。"],
  // ── foot（鞋子）5 件：缩短行程 / 省精力 / 稀有 ──
  ["gear_exp3_boots_wind", "逐风轻靴", "gear", [["皮", 2], ["风", 1]], 182, { slot: "foot", duration: -0.08, spd: 20 },
    "靴底薄得能觉出石板缝，可脚一抬，风就先替她把前面的路推开一截。"],
  ["gear_exp3_boots_moss", "苔行软履", "gear", [["草", 2], ["皮", 1]], 176, { slot: "foot", energy: 0.05, rare: 0.06 },
    "一层苔搓成底，软得踩在叶子上都不出声。走过湿草地回来，鞋面还是干的。"],
  ["gear_exp3_boots_iron", "掘矿厚底靴", "gear", [["矿", 2], ["皮", 1]], 216, { slot: "foot", extra: 0.08, spd: 10 },
    "鞋尖包了层薄铁片，踢开碎石毫不费力。走久了脚背会压出一道浅浅的印子。"],
  ["gear_exp3_boots_pier", "涉水短靴", "gear", [["水", 2], ["皮", 2]], 228, { slot: "foot", duration: -0.06, rare: 0.08 },
    "靴筒刚好到小腿肚，边口抹了防水的油脂。站在浅水里，她还能再往深处走半步。"],
  ["gear_exp3_boots_night", "夜路长靴", "gear", [["皮", 1], ["魔", 1], ["石", 1]], 198, { slot: "foot", night: true, energy: 0.04 },
    "鞋底纳了两层夜蓝色的线。天一暗，它走过的地方会留下一点褪得很慢的光。"],
  // ── head（帽子/头饰）5 件：稀有率 / 多带 / 夜路 / 品质 ──
  ["gear_exp3_hat_herb", "采药斗笠", "gear", [["草", 2], ["木", 1]], 166, { slot: "head", rare: 0.1 },
    "竹篾压得极薄，帽檐宽得能挡住整片山雾。帽顶插了根羽毛，她说那是风向标。"],
  ["gear_exp3_hat_ore", "矿灯头箍", "gear", [["矿", 2], ["光", 1]], 224, { slot: "head", night: true },
    "额前嵌着一粒会自己发亮的石，光刚好照到面前三步。进矿洞再也不用腾出手举灯。"],
  ["gear_exp3_hat_echo", "回响头巾", "gear", [["晶", 2], ["木", 1]], 236, { slot: "head", bonus: 6, mdef: 30 },
    "两指宽的素布缠在头上，凑近了能听见极轻的回声。她说那是脑子里在算下一锅的分量。"],
  ["gear_exp3_hat_sea", "海风头巾", "gear", [["皮", 2], ["海", 1]], 184, { slot: "head", rare: 0.08, energy: 0.04 },
    "被海风吹惯了的旧巾子，边上还沾着一点盐。扎上它，撒网就比平时准那么一点点。"],
  ["gear_exp3_hat_luck", "幸运发夹", "gear", [["木", 2], ["花", 1]], 170, { slot: "head", rare: 0.08, bonus: 4 },
    "两片薄木夹着一瓣晒干的小花，夹在鬓边几乎看不见。她说这样锅里的东西会听话些。"],
  // ── trinket/charm/offhand 5 件：探索向 ──
  ["gear_exp3_charm_compass", "踏野护符", "gear", [["草", 1], ["光", 1], ["石", 1]], 232, { slot: "trinket", duration: -0.06, rare: 0.06 },
    "一小块被水磨圆的石头的芯，磨成了能贴在掌心的形状。握着它，路好像总比平时短一点。"],
  ["gear_exp3_charm_moss", "苔心护符", "gear", [["草", 2], ["光", 1]], 196, { slot: "trinket", energy: 0.06, rare: 0.05 },
    "苔藓裹着一颗小石头，还带着林间的湿气。揣在怀里，走一天也不觉得那么累。"],
  ["gear_exp3_charm_fire", "余烬护符", "gear", [["火", 2], ["矿", 1]], 210, { slot: "charm", def: 60, mdef: 30, energy: 0.04 },
    "炉膛底拾来的一粒余烬，装在薄铜壳里。贴着胸口，一直有一点点暖。"],
  ["gear_exp3_shield_journey", "旅伴小盾", "gear", [["木", 2], ["矿", 1]], 228, { slot: "offhand", def: 180, mdef: 60, spd: 10 },
    "圆盾只有两只手掌大，背面系了根能套上手腕的带子。挡不了多少，可它从没离过手。"],
  ["gear_exp3_cloak_mist", "山雾披巾", "gear", [["木", 2], ["皮", 1]], 200, { slot: "charm", def: 50, mdef: 60, duration: -0.05 },
    "薄得像一层雾，披上以后连背影都淡下去几分。风一吹，它总先鼓起来。"],
];

const T4 = [
  // ── 10 件 T4 储备装备：主料标签 星 / 冰 / 花（3 阶点能出 4 阶料）──
  ["gear_exp4_belt_star", "星纹束带", "gear", [["星", 2], ["皮", 2]], 300, { slot: "waist", mdef: 260, hp: 340, energy: 0.07 },
    "带面嵌了七颗细小的星砂，走动时会顺着纹路一点点亮过去。收紧了腰，心也跟着静下来。"],
  ["gear_exp4_belt_frost", "霜心腰带", "gear", [["冰", 2], ["皮", 1]], 290, { slot: "waist", def: 260, mdef: 160, hp: 300, energy: 0.06 },
    "一整块寒髓剖开磨平的带扣，摸上去凉得发疼。可系上以后，走着走着反倒不怕冷了。"],
  ["gear_exp4_boots_star", "星行软靴", "gear", [["星", 2], ["皮", 2]], 320, { slot: "foot", spd: 90, duration: -0.12, mdef: 200 },
    "靴底铺了一层星核砂，走在夜路上像踩着一小片自己的星河。脚步轻得连草叶都不惊动。"],
  ["gear_exp4_boots_frost", "永冻靴", "gear", [["冰", 2], ["皮", 2]], 310, { slot: "foot", def: 220, spd: 80, duration: -0.1, mdef: 180 },
    "靴筒里衬着一层霜绒，外头寒气进不来，里头的暖气也散不掉。雪地里能走上一整天。"],
  ["gear_exp4_hat_star", "星轨头冠", "gear", [["星", 2], ["晶", 1]], 340, { slot: "head", mag: 260, mdef: 200, bonus: 10 },
    "细银圈上镶着几粒会自己转的星砂，仰头看像一小段被摘下的一段天。"],
  ["gear_exp4_hat_bloom", "幽兰头纱", "gear", [["花", 2], ["皮", 2]], 330, { slot: "head", mdef: 280, spd: 80, rare: 0.16 },
    "半透明的纱上绣着幽兰，夜里闻得到一丝若有若无的香。戴上它，她总能在草丛里先看见别人看不见的东西。"],
  ["gear_exp4_trinket_star", "星砂坠饰", "gear", [["星", 1], ["光", 2], ["晶", 1]], 350, { slot: "trinket", mag: 320, mdef: 220, crit: 0.05 },
    "一小罐星砂封在琉璃里，晃一下里面的光就往下沉。握久了，连手指缝里都亮起一点。"],
  ["gear_exp4_trinket_frost", "霜花胸针", "gear", [["冰", 1], ["花", 2], ["皮", 1]], 340, { slot: "trinket", mdef: 300, hp: 420, energy: 0.05 },
    "一朵开在霜里的花，别在衣襟上永远不会谢。她碰它一下，脑子就清亮一分。"],
  ["gear_exp4_charm_frost", "寒髓护甲", "gear", [["冰", 2], ["矿", 2]], 360, { slot: "charm", def: 420, mdef: 300, hp: 600 },
    "寒髓敲成薄片，一片片缀在皮甲上，像一件会呼吸的冰甲。再重的拳头落上来，也只留个白印。"],
  ["gear_exp4_offhand_star", "星辉小盾", "gear", [["星", 2], ["矿", 2]], 355, { slot: "offhand", def: 440, mdef: 260, hp: 560, energy: 0.04 },
    "盾心嵌着一颗星核砂，光一照就泛起一层薄薄的银。举在身前，像是把整片夜空挡在了外面。"],
];

const T3_CURIO = [
  ["curio_exp3_tinboat", "锡皮小帆船", "curio", [["矿", 2], ["木", 1]], 168, {}, "船身是从一块旧锡皮上剪下来的，桅杆歪歪的，帆却鼓得很满。放在水盆里能自己转半圈。"],
  ["curio_exp3_lantern", "纸罩小夜灯", "curio", [["木", 2], ["火", 1]], 176, {}, "细竹骨撑起一层薄纸，灯一点，纸上的花纹就透出来。光比蜡烛还软。"],
  ["curio_exp3_pressbook", "野花压本", "curio", [["草", 2], ["花", 1]], 182, {}, "一本用草绳订起来的小册子，页页夹着压平的野花。越翻越薄，好像能翻到春天去。"],
  ["curio_exp3_bellstrand", "风铃串", "curio", [["木", 2], ["海", 1]], 170, {}, "七八枚大小不一的贝壳串在麻线上，风一吹就挨个响过去，像谁在很远的地方说话。"],
  ["curio_exp3_stonehen", "溪石小摆件", "curio", [["石", 2], ["水", 1]], 192, {}, "一窝圆石头叠成的小塔，底下压着一张写着字的纸。她说是许愿用的，只是忘了自己许了什么。"],
  ["curio_exp3_honeyjar", "蜜罐灯", "curio", [["光", 2], ["甜", 1]], 186, {}, "空了的蜜罐里点了一粒灯芯，琥珀色的光晃着。凑近闻，还留着一点甜味。"],
  ["curio_exp3_geo", "磁石罗盘", "curio", [["矿", 1], ["石", 2]], 200, {}, "指针是一小截磨尖的磁石，总往一个方向偏。她说不准那是北，还是别处。"],
  ["curio_exp3_skull", "兽骨小架", "curio", [["骨", 2], ["木", 1]], 210, {}, "几节白骨拼成的小架子，托着一朵晒干的野花。冷的东西，偏偏在她桌上像活的。"],
  ["curio_exp3_inkset", "墨石小摆", "curio", [["魔", 2], ["水", 1]], 188, {}, "一块墨色的石头泡在浅碟里，水会慢慢染成一圈淡青。写字的时候蘸一下正好。"],
  ["curio_exp3_kiln", "小陶窑", "curio", [["火", 2], ["土", 1]], 164, {}, "巴掌大的陶窑，窑口还留着火烧过的黑。真往里点一小块炭，整座窑会暖起来。"],
  ["curio_exp3_snowglobe", "冰花玻璃球", "curio", [["冰", 2], ["晶", 1]], 250, {}, "玻璃球里冻着一朵冰花，晃一晃会有细屑落下来。放在窗边，夏天也不化。"],
  ["curio_exp3_beadframe", "贝珠小框", "curio", [["石", 2], ["海", 1]], 216, {}, "用贝壳珠串成的小相框，框里还是空的。她挑了半天，也没想好该放哪张画。"],
];

const T4_CURIO = [
  ["curio_exp4_starchime", "星砂风铃", "curio", [["星", 2], ["光", 1]], 292, {}, "细管里灌着星砂，风过时先有细响，再有一小片光洒下来。挂在门框上，连进门都像走进夜里。"],
  ["curio_exp4_frostglobe", "霜心水晶球", "curio", [["冰", 2], ["晶", 1]], 300, {}, "球心封着一粒永冻的寒髓，凑近看会起一层雾。她总把指尖贴上去，等那一小块化开。"],
  ["curio_exp4_bloomvase", "幽兰花瓶", "curio", [["花", 2], ["水", 1]], 284, {}, "薄胎瓷瓶里插着一枝幽兰，花开到一半就停住了。夜里满屋子都是那点冷香。"],
  ["curio_exp4_starclock", "星轨座钟", "curio", [["星", 2], ["机", 1]], 310, {}, "齿轮转一圈，钟上的星轨就挪一格。它不太准，可谁也没舍得去拆开重装。"],
  ["curio_exp4_icewood", "冰纹木盒", "curio", [["冰", 2], ["木", 1]], 276, {}, "木盒上结着一层不化的霜纹，摸上去是干的。她说里头装着的东西，不能被热着。"],
  ["curio_exp4_moonglass", "月光琉璃盏", "curio", [["花", 2], ["光", 1]], 296, {}, "盏里到了夜里会自己盛起一层银光，像把月亮捞了下来。没人喝，光看着就饱了。"],
  ["curio_exp4_deerhorn", "鹿角小灯", "curio", [["冰", 2], ["兽", 1], ["木", 1]], 286, {}, "一截短短的鹿角，角尖悬着一粒冷光。挂在门边，夜里回来的人远远就看得见。"],
  ["curio_exp4_starpen", "星屑羽毛笔", "curio", [["星", 2], ["羽", 1]], 304, {}, "笔尖沾一点水就会亮起细屑，写下的字过一会儿会自己淡下去，像只留给当晚看的。"],
  ["curio_exp4_snowyhorse", "雪原地藏", "curio", [["冰", 2], ["石", 1]], 308, {}, "小石像披着一层薄雪，眉眼被雪糊得模糊了。她每天出门都会替它拂一拂。"],
  ["curio_exp4_bellflower", "冰花风车", "curio", [["冰", 1], ["花", 2]], 282, {}, "六片薄如蝉翼的冰花拼成风车，转起来会掉一点点光。放在风口，能转一整个黄昏。"],
  ["curio_exp4_orb_snow", "落雪摆瓶", "curio", [["冰", 2], ["光", 1], ["晶", 1]], 314, {}, "圆肚玻璃瓶里装着永不下完的雪，轻轻一摇，整座小城就一起白了。"],
  ["curio_exp4_lantern_star", "星辉提灯摆件", "curio", [["星", 1], ["晶", 1], ["火", 1]], 328, {}, "缩小的提灯，灯罩是薄晶磨的。不用点，夜里它自己也会亮着一点点。"],
];

// 拼装：[id, label, cat, slots, base, effect, desc]
const all = [...T3, ...T4, ...T3_CURIO, ...T4_CURIO].map((r) => {
  const [id, label, cat, slots, base, effect, desc] = r;
  const eff = { ...effect };
  // 装备类一定要有 slot（上面都已写），curio 保持 {}
  return [id, label, cat, slots, base, eff, desc];
});

// ── 来源（RECIPE_T34GC_SOURCE）──
// 注意：实际落库的来源隔离由主代理并入 alchemy.mjs / progress.mjs 的 RECIPE_SOURCE 时执行。
// 这里按「tree / shop / randomShop / credit」标注。
const SOURCE = {};
// T3 装备：6 tree / 10 shop / 4 randomShop
const t3Tree = [
  "gear_exp3_belt_herb", "gear_exp3_belt_ore", "gear_exp3_boots_wind",
  "gear_exp3_hat_ore", "gear_exp3_charm_compass", "gear_exp3_charm_moss",
];
const t3Random = [
  "gear_exp3_belt_bag", "gear_exp3_boots_night", "gear_exp3_hat_luck", "gear_exp3_cloak_mist",
];
for (const r of all) {
  const id = r[0];
  if (id.startsWith("gear_exp3_")) {
    if (t3Tree.includes(id)) SOURCE[id] = "tree";
    else if (t3Random.includes(id)) SOURCE[id] = "randomShop";
    else SOURCE[id] = "shop";
  }
}
// T4 装备 / curio：少量 tree（≤4），其余 shop / randomShop / 普通 curio 来源
const t4Tree = ["gear_exp4_belt_star", "gear_exp4_boots_star", "gear_exp4_trinket_star"];
for (const r of all) {
  const id = r[0];
  if (id.startsWith("gear_exp4_")) {
    SOURCE[id] = "shop";
    if (t4Tree.includes(id)) SOURCE[id] = "tree";
  } else if (id.startsWith("curio_exp3_")) {
    SOURCE[id] = "shop";
  } else if (id.startsWith("curio_exp4_")) {
    SOURCE[id] = "shop";
  }
}

// ── 炼金树节点（仅 tree 源）──
const TREE = Object.entries(SOURCE)
  .filter(([, s]) => s === "tree")
  .filter(([id]) => !id.startsWith("curio_"))
  .map(([id]) => {
    const r = all.find((x) => x[0] === id);
    const e = r[5];
    const parts = [];
    if (e.energy) parts.push(`精力消耗 -${Math.round(e.energy * 100)}%`);
    if (e.duration) parts.push(`出行时长 ${Math.round(e.duration * 100)}%`);
    if (e.rare) parts.push(`稀有素材 +${Math.round(e.rare * 100)}%`);
    if (e.extra) parts.push(`额外素材 +${Math.round(e.extra * 100)}%`);
    if (e.night) parts.push("夜里看得清路");
    if (e.bonus) parts.push(`炼金品质 +${e.bonus}`);
    if (e.spd) parts.push(`速度 +${e.spd}`);
    if (e.def) parts.push(`物防 +${e.def}`);
    if (e.mdef) parts.push(`魔防 +${e.mdef}`);
    if (e.hp) parts.push(`血量 +${e.hp}`);
    if (e.mag) parts.push(`魔攻 +${e.mag}`);
    if (e.guard) parts.push(`减伤 +${Math.round(e.guard * 100)}%`);
    if (e.crit) parts.push(`暴击 +${Math.round(e.crit * 100)}%`);
    if (e.spRegen) parts.push(`每回合回体力 +${Math.round(e.spRegen * 100)}%`);
    if (e.mp) parts.push(`魔力 +${e.mp}`);
    return {
      nodeKey: "r:" + id,
      recipeId: id,
      label: r[1],
      tier: r[4] >= 260 ? 4 : 3,
      cat: "gear",
      cost: 1,
      slot: e.slot || "curio",
      effectText: parts.join(" · ") || "摆件",
    };
  });

// ── 描述 ──
const DESC = Object.fromEntries(all.map((r) => [r[0], r[6]]));

// ── 生成文件 ──
const banner = `// 由 scripts/gen-recipes-t34gc.mjs ${WRITE ? "" : "(dry-run) "}自动生成 —— 方案③ T3 探索向装备 + T4 储备装备/小摆件。
// 固定 id 静态表；改内容请改生成器再重跑，不要手改本文件。
// 不含来源生效逻辑：来源隔离由主代理并入 alchemy.mjs / progress.mjs 时按 RECIPE_T34GC_SOURCE 落地。
`;
const js = (v) => JSON.stringify(v);
const lines = [];
lines.push(banner);
lines.push(`export const RECIPES_T34GC = [`);
for (const r of all) {
  lines.push(`  ${js(r)},`);
}
lines.push(`];`);
lines.push(``);
lines.push(`export const RECIPE_T34GC_SOURCE = ${js(SOURCE)};`);
lines.push(``);
lines.push(`export const RECIPE_T34GC_TREE = ${JSON.stringify(TREE, null, 2)};`);
lines.push(``);
// 非 tree 的装备必须带 shopOnly（否则 ALCHEMY_TREE 会把它自动收成节点）；randomShop 另加 randomShop:true。
const FLAGS = {};
for (const r of all) {
  const id = r[0];
  const src = SOURCE[id];
  if (src === "randomShop") FLAGS[id] = { shopOnly: true, randomShop: true };
  else if (src === "shop" && r[2] === "gear") FLAGS[id] = { shopOnly: true };
}
lines.push(`export const RECIPE_T34GC_FLAGS = ${js(FLAGS)};`);
lines.push(``);
lines.push(`export const RECIPE_T34GC_DESC = ${js(DESC)};`);
lines.push(``);
const out = lines.join("\n");
if (WRITE) {
  fs.writeFileSync(OUT, out, "utf8");
  console.log("wrote", OUT, "recipes:", all.length, "tree:", TREE.length);
} else {
  console.log("dry-run: recipes:", all.length, "tree:", TREE.length);
  console.log("ids:", all.map((r) => r[0]).join(","));
}

