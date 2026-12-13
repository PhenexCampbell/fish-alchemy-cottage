import { createHash } from "node:crypto";
import { dayKey } from "./clock.mjs";

export const MENU = [
  ["tomato", "番茄炒蛋", 30],
  ["wings", "可乐鸡翅", 30],
  ["pork", "小酥肉", 30],
  ["soup", "紫菜蛋花汤", 10],
  ["milk_tea", "奶茶", 5],
  ["lemon", "柠檬水", 0],
  ["omelet_rice", "蛋包饭", 30],
  ["curry_rice", "咖喱鸡饭", 30],
  ["noodles", "番茄牛肉面", 30],
  ["buns", "鲜肉小笼包", 30],
  ["fried_rice", "扬州炒饭", 30],
  ["rice_ball", "海苔饭团", 30],
  ["corn_soup", "玉米浓汤", 10],
  ["hot_cocoa", "热可可", 5],
  ["orange_juice", "橙汁", 3],
  ["yogurt", "草莓酸奶", 5],
];
// 2026-11-17 用户 m03116 第 2 条：「取消工具栏，顶部加一个工具类型和装备按钮相互切换，
// 工具栏10格，把背包合并进去，只留炼金套装/露营套装/旅行干粮（加上配方）采集工具全部放这边」。
// ⇒ 原来十二件小物里只留这三件（其余九件按同一句回答「A 全删」整批删掉，
//   相机/雨伞/小地图/小毯子/小水壶/随手本/望远镜/小手电/鲸鱼挂件 都不再存在）。
export const GEAR = [
  // 2026-11-19 用户 m03631 图3：「另外帐篷那3个也要做成配方，一阶的就行了，不然没有边框」
  // ⇒ 第三位是阶位，只用于界面描边（一阶 C 绿），不参与配方/行情那套。
  //   真要把它们变成「可炼制的配方」会牵动存档结构：常备三件在背包里是按
  //   字符串 id（"tent"/"ration"/"portable_pot"）记的，而炼出来的成品是按 uid 记的，
  //   出门判定（world.mjs 的 `w.backpack.includes("tent")`）会全部失效，
  //   得另做一次存档迁移 —— 所以这里只补阶位，先让它们有边框。
  ["tent", "露营套装", 1],
  ["ration", "干粮", 1],
  // 便携式炼金套装（用户 m02471）：「背包额外加一个装备，可以途中搅大锅，
  // 不用等回来再炼成」。带着它就能在外面开锅，不再被「她还在外面」挡住。
  ["portable_pot", "便携式炼金套装", 1],
];
// 三件都常备 —— 远门要看三样，缺一样就走不成，靠当天运气等于没做这几个功能。
export const ALWAYS_SUPPLIED = ["tent", "ration", "portable_pot"];
export const PACK = GEAR.map(([id]) => id);
// 工具栏 12 格（2026-11-18 用户 m02531 图2：「工具这边也要和装备栏一样，变成
// 需要装备才能生效，然后也改成 12 格」）—— 原来是 10 格，跟装备栏的 12 格对齐。
// 露营套装、干粮、便携锅与采到的采集工具抢同一批格子，出门前得自己取舍。
export const PACK_MAX = 12;

// ── 旅社菜单（用户 m04420 第 4 条）─────────────────────────────
// 原话：「旅社加一个吃的，可以吃饭了，可以选别的食物……金额在 10-50 金之间吧，
// 每个城市特产不一样，你要多画一些食物图，这种西幻设定的食物图片」。
//
// 这套跟上面的 MENU（冰箱/厨房那 16 条中式家常菜）是**两套东西**，别合并：
//   · MENU 是「她自己在家做饭」的原料库，id 直接拼 /assets/food-<id>-v2.webp，
//     还被 dailySupply / 自动补货 / daily-assets.test.mjs 的帧数断言绑着；
//   · INN_MENU 是「城里酒馆卖的菜」，西幻设定、带价格（10~50 金）、每城不同。
// 混到一起会把那套测试和厨房逻辑一起拖下水，所以独立一张表。
//
// 字段：id / label / price(金) / hunger(饱食) / mood(心情) / desc / city（空 = 到处都有）
export const INN_MENU = [
  // ── 到处都有的家常（酒馆标配） ──
  {
    id: "inn_bread",
    label: "黑麦面包配浓汤",
    price: 10,
    hunger: 18,
    mood: 3,
    desc: "半块黑麦面包，一小碗煮得稠稠的豆子汤。便宜、管饱，赶路的人常点。",
    city: "",
  },
  {
    id: "inn_stew",
    label: "猎人炖锅",
    price: 22,
    hunger: 30,
    mood: 5,
    desc: "铁锅里炖着根茎和腌肉，撒一把野香菜。每个老板娘都说自己的方子最正。",
    city: "",
  },
  {
    id: "inn_ale",
    label: "蜂蜜麦酒",
    price: 12,
    hunger: 4,
    mood: 8,
    desc: "陶杯装的琥珀色麦酒，甜味压着酒气。喝一杯，肩膀就松下来了。",
    city: "",
  },
  {
    id: "inn_pie",
    label: "苹果挞",
    price: 16,
    hunger: 12,
    mood: 7,
    desc: "厚厚一层苹果片铺在酥皮上，出炉时刷了层蜂蜜。甜得正好。",
    city: "",
  },
  // ── 萨林（王都港口）：海货多，也讲究 ──
  {
    id: "salin_fish",
    city: "salin",
    label: "盐烤海鲈",
    price: 34,
    hunger: 34,
    mood: 7,
    desc: "整条海鲈抹粗盐架在炭上，皮脆得一碰就裂，配半颗柠檬。",
  },
  {
    id: "salin_chowder",
    city: "salin",
    label: "港口海鲜浓汤",
    price: 42,
    hunger: 38,
    mood: 9,
    desc: "虾、贝、白鱼肉一起熬到奶白，撒碎欧芹。王都的体面都在这一碗里。",
  },
  // ── 霜脊关（雪山隘口）：扛冻的厚味 ──
  {
    id: "frost_mutton",
    city: "frostgate",
    label: "雪线羊排",
    price: 38,
    hunger: 40,
    mood: 7,
    desc: "带骨的羊排煎到焦褐，浇一勺山里采的杜松子酱。守关的人靠它顶寒风。",
  },
  {
    id: "frost_potato",
    city: "frostgate",
    label: "奶焗雪山薯",
    price: 20,
    hunger: 28,
    mood: 6,
    desc: "整颗白薯烤软剖开，塞满融化的奶酪和烟熏碎肉。端上来还在冒泡。",
  },
  // ── 月镜镇（湖边渔村）：清淡、煮盐 ──
  {
    id: "mirror_trout",
    city: "mirror",
    label: "湖镜鳟鱼",
    price: 26,
    hunger: 30,
    mood: 6,
    desc: "湖里现捞的鳟鱼，只用盐和湖边的野蒜煎。鱼肉紧，带一点水汽的甜。",
  },
  {
    id: "mirror_soup",
    city: "mirror",
    label: "湖藻清汤",
    price: 14,
    hunger: 16,
    mood: 4,
    desc: "湖藻、白萝卜和几片干鱼熬的清汤，喝下去胃里暖暖的。",
  },
  // ── 翠谷村（草药谷）：药香重 ──
  {
    id: "hollow_chicken",
    city: "hollow",
    label: "草药炖鸡",
    price: 30,
    hunger: 36,
    mood: 9,
    desc: "整鸡和谷里的七种草一起慢炖，汤色微绿。村里人说是治百病的方子。",
  },
  {
    id: "hollow_salad",
    city: "hollow",
    label: "野莓冷盘",
    price: 18,
    hunger: 14,
    mood: 6,
    desc: "现摘的野莓压碎拌奶酪，撒炒过的坚果碎。酸甜解腻。",
  },
  // ── 赤崖港（渔港）：咸腥、粗粝 ──
  {
    id: "redcliff_squid",
    city: "redcliff",
    label: "炭烤海兽触须",
    price: 36,
    hunger: 38,
    mood: 7,
    desc: "整条触须在炭火上卷起来，刷粗盐和辣椒油。嚼起来又韧又鲜。",
  },
  {
    id: "redcliff_saltfish",
    city: "redcliff",
    label: "红崖咸鱼饭",
    price: 24,
    hunger: 32,
    mood: 5,
    desc: "咸鱼块铺在热饭上，油脂渗进米粒。渔港的家常味道。",
  },
  // ── 苔石镇（湖镇）：石锅、湖畔 ──
  {
    id: "mosstone_pot",
    city: "mosstone",
    label: "石锅湖鱼",
    price: 28,
    hunger: 34,
    mood: 6,
    desc: "烧烫的石锅里滚着湖鱼块和菌子，端上桌还在咕嘟。",
  },
  {
    id: "mosstone_eel",
    city: "mosstone",
    label: "酱烧湖鳗",
    price: 44,
    hunger: 36,
    mood: 9,
    desc: "湖鳗刷三层甜酱烤透，油亮亮的，铺一层白芝麻。镇上待客的硬菜。",
  },
  // ── 铁石城（矿工城、岩浆池）：重口、烟火气 ──
  {
    id: "amber_lava",
    city: "amberhold2",
    label: "熔岩炙牛排",
    price: 48,
    hunger: 42,
    mood: 10,
    desc: "把铁板烧到发红，牛排丢上去滋啦一声。矿工下工后最认这一口。",
  },
  {
    id: "amber_mushroom",
    city: "amberhold2",
    label: "地底菌菇汤",
    price: 15,
    hunger: 20,
    mood: 4,
    desc: "矿道深处长的白菌，切碎了熬汤，鲜得有点发甜。",
  },
  // ── 巨木城（树城）：果香、蜜甜 ──
  {
    id: "deer_honeybread",
    city: "deercreek",
    label: "树蜜烤面包",
    price: 18,
    hunger: 24,
    mood: 8,
    desc: "巨木上采的树蜜刷满整片面包，烤到边缘微焦。甜得干净。",
  },
  {
    id: "deer_berrywine",
    city: "deercreek",
    label: "树果酒",
    price: 26,
    hunger: 5,
    mood: 10,
    desc: "用树冠上结的小红果酿的，颜色像晚霞。一杯就有点上头。",
  },
];

/** 某座城今天卖什么（用户 m04420：「每个城市特产不一样」）——
 *  通用那几道 + 本城特产。城 id 对不上时只给通用（不至于端不出菜）。 */
export function innMenuFor(cityId) {
  const id = String(cityId || "");
  return INN_MENU.filter((x) => !x.city || x.city === id);
}

// 每天可选的小物按北京时间零点换（dayKey）。委托才用 8 点换日，
// 两者的区别见 clock.mjs 顶部注释 —— 别把这里也改成 8 点，老存档与老测试都按零点。
const beijingDay = (now) => dayKey(now);
const order = (list, salt) =>
  [...list].sort((a, b) =>
    createHash("sha256")
      .update(salt + a)
      .digest("hex")
      .localeCompare(
        createHash("sha256")
          .update(salt + b)
          .digest("hex"),
      ),
  );
function rotate(list, count, dayNumber, salt) {
  // 空池不能走下面的 gcd 循环 —— gcd(step, 0) 恒等于 step，只有 step===1 时才是 1，
  // 而 step 从 count 往上加，永远回不到 1，会死循环。
  // 2026-11-17 背包只剩三件且都常备，可选池是空的，这条就从「理论上」变成「每天都会踩」。
  if (!list.length) return [];
  const pool = order(list, salt);
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  let step = Math.min(count, pool.length);
  while (gcd(step, pool.length) !== 1) step++;
  const start =
    (((dayNumber * step) % pool.length) + pool.length) % pool.length;
  return Array.from(
    { length: Math.min(count, pool.length) },
    (_, i) => pool[(start + i) % pool.length],
  );
}
export function dailySupply(now) {
  const dayN = Math.floor((now + 8 * 3600000) / 86400000);
  return {
    day: beijingDay(now),
    food: [
      ...rotate(
        MENU.filter((x) => x[2] === 30).map((x) => x[0]),
        4,
        dayN,
        "mains-v2:",
      ),
      ...rotate(
        MENU.filter((x) => x[2] !== 30).map((x) => x[0]),
        2,
        dayN,
        "drinks-v2:",
      ),
    ],
    gear: [
      ...ALWAYS_SUPPLIED,
      ...rotate(
        PACK.filter((id) => !ALWAYS_SUPPLIED.includes(id)),
        3,
        dayN,
        "gear-v2:",
      ),
    ],
  };
}
