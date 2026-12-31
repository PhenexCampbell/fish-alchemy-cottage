// 炼金工房的面板层。房间切换和热区绑定在 main.ts，这里只负责"点开之后看到什么"。
// 数据全部来自 world.workshop（服务端 publicWorkshop 的快照），前端不自己算数值。
import { splitPanelScroll } from "./panel-layout";
// 用户 m01163：卡片按阶位 C/B/A/M/S/EX 描边（绿/蓝/紫/金/橙/红）。
import { paintTier } from "./tier-paint";
// 「发到群里」（用户 m2841）：简介条上多一颗按钮，点了排进播报队列。
import { sendShowcase } from "./showcase";

type Deps = {
  open: (title: string) => number;
  body: HTMLElement;
  /** 右侧详情栏（用户 m00476 第 9 条 B）。没传就退回正文顶部。 */
  aside?: HTMLElement;
  command: (
    type: string,
    args: any,
    button?: HTMLButtonElement,
  ) => Promise<boolean>;
  notice: (text: string) => void;
  world: () => any;
};

const CATEGORY: Record<string, string> = {
  potion: "药水",
  // 2026-11-23 用户 m09958「类型改成食物」+ 追问后拍板：
  // 菜/汤/糕点/饮品标「食物」，回复药水这类还叫「药水」，三种墨水标「材料」。
  // 服务端 _catOf() 在 catOf 里做这个拆分（potion → food / ink），这里只补译名。
  food: "食物",
  ink: "材料",
  scroll: "卷轴",
  gear: "装备",
  // 2026-11-19 用户 m02553 第 1 条「图1装备和工具类型分开」：
  // 采集工具（矿工灯/镐/鱼竿/背篓…）在配方表里 category 是 "gear"，
  // 于是配方架和炼金大锅里它跟刀剑护甲挤在同一个「装备」页签。
  // 服务端 _catOf() 会把 effect.slot === "tool" 的那些改标成 "tool"，
  // 这里补上译名，页签就多出一档「工具」。行情仍旧按 gear 算（CATEGORIES 里没有 tool）。
  tool: "工具",
  // 2026-12-27 用户拍板：中间产物分显示两档 —— 金属锭归「素材」，共享部件 / 飞艇件归「特殊物品」。
  material: "素材",
  special: "特殊物品",
  curio: "小物",
  // 技能卷轴那一类 category 是 "skill"，原来没译名，配方架页签上直接写英文
  // 「skill」—— 用户 m2853 让这一排能分组之后它更显眼了，补上中文。
  skill: "技能",
};
// 界面分类：服务端给了 `cat` 就用它（工具已从装备拆出来），没给就退回 category。
// 行情/结算一律走 category —— 那个才是 marketPrice 认的键。
const catOf = (x: any): string => (x && (x.cat || x.category)) || "";
// 服务端 workshop.mjs 的 BATCH_MAX 是 5，这里跟着改
const BATCH_MAX = 5;
// 十二个装备位（2026-11-18 用户 m06394 在 m03116 的十格上加了「头部」「腰部」）：
// 原话「装备栏再加 头部 腰部这样一共12个栏，你现在部分装备是头冠腰带
// 但是没有对应的装备栏装备在护甲就很奇怪」⇒ 顺序按「上半身 → 下半身 → 饰品 → 炼金」，
// 两列各六行正好落一屏：左列 主手/副手/头部/护甲/手部/脚部，右列 腰部/饰品一/饰品二/炼金一/炼金二/炼金三。
// 工具不占装备格 —— 采集工具在「工具」页签的工具栏里。
// 2026-11-19 用户 m01250 第 3 条：「这边分类错了，主手和手部混淆了」——
// 手套那格原名叫「手部」，跟「主手」只差一个字，筛选条上并排看着像同一样东西。
// 改叫「手套」，跟成品的叫法一致（皮革护手那种）。
const SLOTS: [string, string][] = [
  ["hand", "主手"],
  ["offhand", "副手"],
  ["head", "头部"],
  ["charm", "护甲"],
  ["gloves", "手套"],
  ["waist", "腰部"],
  ["foot", "脚部"],
  ["trinket1", "饰品一"],
  ["trinket2", "饰品二"],
  ["alchemy1", "炼金一"],
  ["alchemy2", "炼金二"],
  ["alchemy3", "炼金三"],
];
// 品类 → 可用的格子。配方里写的是品类（trinket 两格、alchemy 三格）。
const KIND_SLOTS: Record<string, string[]> = {
  hand: ["hand"],
  offhand: ["offhand"],
  head: ["head"],
  charm: ["charm"],
  gloves: ["gloves"],
  foot: ["foot"],
  waist: ["waist"],
  trinket: ["trinket1", "trinket2"],
  alchemy: ["alchemy1", "alchemy2", "alchemy3"],
};
// 握持方式（用户 m07430）：法杖/双手剑是双手的，占住副手；
// 单手武器能配盾，想「副手也拿武器」得点「双持」天赋。
const GRIP_LABEL: Record<string, string> = {
  two: "双手 · 占住副手",
  one: "单手",
  shield: "盾",
};
const KIND_LABEL: Record<string, string> = {
  hand: "主手",
  offhand: "副手",
  head: "头部",
  gloves: "手套",
  charm: "护甲",
  waist: "腰部",
  foot: "脚部",
  tool: "采集工具",
  trinket: "饰品",
  alchemy: "炼金装备",
};
// 2026-11-19 用户 m01637：「未解锁这边描述改成 需要近战武器 / 需要魔法武器 /
// 需要远程武器，已经满足条件的就显示可以使用」。
// 数据面（workshop.mjs:2117）的 requires 只有三种值：melee(兵器) / staff(法杖) /
// hybrid(魔导器)。这里翻成玩家看得懂的武器大类 —— 「兵器/法杖」是设定集里的叫法，
// 界面上一律说「近战武器 / 魔法武器」。
// ⚠️ ranged（远程武器）目前没有对应的兵种：弓箭在 WEAPON_KIND 里登记成 melee，
//    以后要是把弓拆成独立兵种，这里加一条就行，不用改卡片结构。
const SKILL_NEED_LABEL: Record<string, string> = {
  melee: "近战武器",
  staff: "魔法武器",
  ranged: "远程武器",
  hybrid: "近战或魔法武器",
};
/** 这个技能现在缺什么武器；不占手的返回空串。 */
function skillNeedLabel(sk: any): string {
  if (!sk?.requires) return "";
  return SKILL_NEED_LABEL[sk.requires] || sk.requiresLabel || "";
}
// 格子 → 品类。同一品类占多格时（饰品两格、炼金三格）都能放。
const SLOT_KIND: Record<string, string> = {  hand: "hand",
  offhand: "offhand",
  head: "head",
  gloves: "gloves",
  charm: "charm",
  waist: "waist",
  foot: "foot",
  trinket1: "trinket",
  trinket2: "trinket",
  alchemy1: "alchemy",
  alchemy2: "alchemy",
  alchemy3: "alchemy",
};
// 换装备时要比对的几个数（用户 m03116 第 5 条「要显示当前装备属性和更换装备的属性，
// 要可以对比」）。百分比类的单独一组，其余按绝对值比。
const CMP_PCT: [string, string][] = [
  ["rare", "稀有"],
  ["duration", "时长"],
  ["energy", "精力"],
  ["extra", "多带"],
];
const CMP_FLAT: [string, string][] = [
  ["atk", "物攻"],
  ["mag", "魔攻"],
  ["def", "物防"],
  ["mdef", "魔防"],
  ["spd", "速度"],
  ["hp", "血量"],
];

// 2026-11-19 用户 m02553 第 3 条「四叶草系列修改，只有一个原版的配方，然后根据丢入
// 材料的属性数量决定生成的是什么颜色」：
// 88 张四叶草配方合并成 11 张素坯，颜色由锅里投的属性料现算（服务端 alchemy.mjs 的
// cloverTintOf）。这张表、这里的顺序、2 件门槛必须跟服务端一模一样 —— 它只用来在开火前
// 说一句「这么投会出哪个颜色」，真结果仍以服务端算的为准。
const CLOVER_TINT: [string, string][] = [
  ["晶", "fluor"],
  ["木", "jade"],
  ["水", "aqua"],
  ["火", "agate"],
  ["土", "amber"],
  ["光", "diamond"],
  ["酸", "obsidian"],
];
const CLOVER_TINT_LABEL: Record<string, string> = {
  fluor: "萤石 · 雷电",
  jade: "翡翠 · 自然",
  aqua: "海蓝 · 海洋",
  agate: "玛瑙 · 烈焰",
  amber: "琥珀 · 大地",
  diamond: "钻石 · 神圣",
  obsidian: "黑耀 · 暗影",
};
const CLOVER_TINT_MIN = 2;
function cloverTintOf(pickedIds: string[], mats: any[]) {
  const tally: Record<string, number> = {};
  for (const id of pickedIds) {
    const m = mats.find((x) => x.id === id);
    const tags: string[] = m?.tags || [];
    for (const [tag] of CLOVER_TINT) if (tags.includes(tag)) tally[tag] = (tally[tag] || 0) + 1;
  }
  for (const [tag, color] of CLOVER_TINT) {
    const n = tally[tag] || 0;
    if (n >= CLOVER_TINT_MIN && n === Math.max(...CLOVER_TINT.map(([t]) => tally[t] || 0))) {
      return { color, tag, n };
    }
  }
  return null;
}

// 工具栏 12 格（2026-11-18 用户 m02531 图2：和装备栏一样改成 12 格）。
// 和服务端 catalog.mjs 的 PACK_MAX 是同一个数，改一处要两处一起改。
const PACK_MAX_CLIENT = 12;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = "",
  cls = "",
) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

function image(src: string, alt = "") {
  const img = el("img");
  img.src = src;
  img.alt = alt;
  img.loading = "lazy";
  img.draggable = false;
  return img;
}

// 用户 m08379/m08545：配方架先按 1/2/3 阶分组，素材图鉴要跟着一起改，
// 所以这套分组/标签做成共用的，别在两个面板里各写一份、以后慢慢长歪。
const TIER_HEAD: Record<number, string> = {
  1: "一阶",
  2: "二阶",
  3: "三阶",
  4: "四阶",
  5: "五阶",
  6: "六阶",
};
// 用户 m05875（2026-11-17）选 C：阶位保持六档 C~EX 不加第七档，
// 但「装备 / 技能 / 炼金物品」的卡片上要真的显示字母，不能只有技法树里那几处有。
// 一阶=C … 六阶=EX，跟 levels.mjs 的 TIER_KEY 同一套，改那边记得同步这里。
const TIER_KEY: Record<number, string> = {
  1: "C",
  2: "B",
  3: "A",
  4: "M",
  5: "S",
  6: "EX",
};
// 2026-11-16 用户 m01157：阶位从 4 档扩到 6 档，所有按阶切组的地方统一走这个，
// 别再各写一份 [1,2,3,4]（上次就是这样漏掉两档）。
const TIER_ORDER = [1, 2, 3, 4, 5, 6];

/** 某阶从几级开始（跟 levels.mjs 的 tierMinLevel 同一套：一阶 1 级，其余 (t-1)×20）。 */
function tierMinOf(tier: number): number {
  return tier <= 1 ? 1 : (tier - 1) * 20;
}

/** 按阶排序（同阶按名字），拿不到 tier 的当作一阶。 */
function byTierSort(list: any[]): any[] {
  return [...list].sort(
    (a, b) =>
      (a.tier || 1) - (b.tier || 1) ||
      String(a.label || "").localeCompare(String(b.label || ""), "zh"),
  );
}

/** 按 1/2/3/4 阶切组，返回 [组标题, 该组]；空组丢掉。
 *  order 默认由浅入深；传 [3,2,1] 就是高阶往低阶排（配方架还在用倒序）。 */
function tierGroups(
  list: any[],
  unit: string,
  cmp = byTierSort,
  order: number[] = TIER_ORDER,
): Array<[string, any[]]> {
  return order
    .map((t) => {
      const items = cmp(list.filter((x) => (x.tier || 1) === t));
      // 用户 m05875：分组标题也带字母（「二阶 B · 12 件」），
      // 这样整列扫下去就能对上装备表里的 C/B/A/M/S/EX。
      const key = TIER_KEY[t] ? TIER_KEY[t] + " " : "";
      return [`${key}${TIER_HEAD[t]} · ${items.length} ${unit}`, items] as [string, any[]];
    })
    .filter(([, items]) => items.length);
}

/**
 * 图鉴专用排序（用户 m01973）：已经带回来过的排前面，灰着的排后面。
 * 阶位分组在外层已经做了，这里只决定同阶里谁先谁后 —— 先按 found，
 * 再按名字，免得 unlocked 内部又乱跳。
 */
function codexSort(list: any[]): any[] {
  return [...list].sort(
    (a, b) =>
      Number(!!b.found) - Number(!!a.found) ||
      String(a.label || "").localeCompare(String(b.label || ""), "zh"),
  );
}

/**
 * 卡片底部的等级提示。needLevel 传了才出一行「需要 Lv.X」——
 * 素材是捡来的、没有等级门槛，所以返回 null，调用方 append 时要判空。
 *
 * 2026-11-18 用户 m03043 第 1 条：「因为已经有了边框就可以知道等级了，
 * c-阶就可以省掉，节省 UI」⇒ 阶位标签（C 一阶 / B 二阶…）整条撤掉，
 * 阶位只由卡片边框的颜色表达（见 style.css 的 .item-card[data-tier]）。
 */
function tierLine(tier: number, needLevel?: number | null) {
  // 只留「等级不够」这一条提示；阶位本身不写文字了。
  if (!needLevel) return null;
  const box = el("div", "", "tier-line");
  box.append(el("em", `需要 Lv.${needLevel}`, "tier-need"));
  return box;
}

/**
 * 往卡片里追加等级提示。tierLine 可能返回 null（阶位标签已撤），
 * 直接 append(null) 会在 DOM 里留一个字符串「null」，所以统一走这里。
 */
function appendTier(card: HTMLElement, tier: number, needLevel?: number | null) {
  const line = tierLine(tier, needLevel);
  if (line) card.append(line);
}

/**
 * 卡片第三行的「类型标签」（用户 m03043 第 3 条：第一行图标、第二行名称、
 * 第三行类型用颜色标签区分）。类别取自配方/素材的 category，颜色落在 CSS。
 */
function kindTag(category: string, label?: string) {
  const raw = String(category || "").trim();
  const key = raw === "skill" ? "scroll" : raw;
  const text = label || CATEGORY[raw] || raw || "杂物";
  if (!key) return el("em", text, "kind-tag");
  return el("em", text, "kind-tag k-" + key);
}

/**
 * 用户 m03043 第②条「获取方式放到右边的说明就行了」+ 第④条
 * 「既然是小卖部/炼金工房买，那么就这边就不能直接售卖，你要去店里面买，
 *   你要标注哪个店会刷新」。
 * ⇒ 卡上不再占一行写来源；来源统一在右侧简介条里说清「这张怎么来的」。
 * 三种来源（见 core/progress.mjs 的 RECIPE_SOURCE）：
 *   tree  = 炼金技能树，花炼金点
 *   shop  = 配方小铺买，每天换货
 *   quest = 任务／委托给，学不了也买不到
 *
 * 用户 m00188 任务包 4（城市分店）：原来这两句写死「湖畔工坊」，但配方小铺
 * 是**每座城各摆一份**（后端 recipeShopFor 的货单按 day+city 摇，八城的
 * 炼金/工坊点都能进去当小店），写死一个城名会把人指到苔石镇去。
 * 改成不带城名的说法，哪座城的工坊点进去都对。
 */
function sourceHintOf(r: any): string {
  const src = String(r?.source || "");
  // 用户 m04863：配方小铺的池子放开到 shop+tree（原来只有装饰配方能买），
  // 所以技能树里的药剂/卷轴/装备现在也能在店里花金币学到 —— 两条路都通，得说出来。
  if (src === "tree")
    return "怎么来的：炼金技能树里学（花炼金点）；城里的配方小铺也可能摆着同一张，花金币能直接学。";
  if (src === "shop") return r?.effect?.localShop ? "怎么来的：本城公会小卖部的地方小物柜台买。每座城两样本地特色，每天换着摆。" : "怎么来的：配方小铺买。每座城卖的品类不一样，每天换着摆，同一张一天只卖一回。";
  if (src === "quest") return "怎么来的：任务链给。这张学不了，也买不到。";
  if (src === "talent") return "怎么来的：炼金天赋「等价」点出来，洗点会跟着失效。";
  // 2026-11-23 用户 m11771：金属锭只走铁匠铺，六城的柜上不一样。
  // 不能笼统说「城里买」—— 配方小铺是没有的，得往铁匠铺跑。
  if (src === "smith") return "怎么来的：铁匠铺的柜上买。六座城的铁匠卖的不是同一批，要哪块就得到哪座城去。";
  // 用户 m04863：成就专属（鲸鱼八件）以前落进「还不清楚」，卡面很冤 —— 补一支。
  if (src === "achievement") return "怎么来的：成就奖励。集齐地区成就才会给，店里买不到。";
  // 2026-12-01 用户 m04241「不存在的不要显示出来」：真没写明的，返回空串，
  // 详情卡那边 `if (detail.source)` 会整行不印 —— 不再印「怎么来的：还不清楚」。
  return "";
}

/**
 * 配方架上那颗按钮的文案。按用户 m03217「配方架不需要金币，因为这边已经不能购买」，
 * 这里只负责指路，点了不花一分钱（run 恒返回 false，见调用处）。
 */
function sourceActionText(r: any): string {
  const src = String(r?.source || "");
  if (src === "tree") return "去技能树点，或去配方小铺买";
  if (src === "shop") return r?.effect?.localShop ? "去本城公会小卖部买" : "去城里的配方小铺买";
  if (src === "quest") return "任务链给，买不到";
  if (src === "talent") return "去天赋点「等价」";
  if (src === "smith") return "去铁匠铺买";
  if (src === "achievement") return "做地区成就才会给";
  // 2026-12-01 用户 m04241：没处去拿的也不编一句「暂时没处去拿」。
  return "";
}


export function createWorkshopUI(deps: Deps) {
  const { open, body, aside, command, notice, world } = deps;
  let spot = "chest";
  let recipeId: string | null = null;
  let picked: string[] = [];
  let batch = 1;
  // 分步合成（任务包 10）：赋色类配方要先投一件已炼好的素坯。
  // 这里记的是储物箱里那件的 uid（不是配方 id）—— 后端按 uid 找、按 uid 扣。
  let precPicked: string[] = [];
  let componentPicked: Record<string, string[]> = {};
  // 分类标签当前选中项（用户 m00476 第 6 条）：空串 = 全部
  let recipeTab = "";
  let skillTab = "";
  // 进度页的三个页签（2026-11-17 m02472 之后）：技能树 / 全部技能 / 天赋。
  // 「炼金技法」页签删掉了 —— 配方已经进了技能树的炼金页，留着那一页只是重复。
  // 塞进「技能」这颗按钮里而不是往 #menuBar 加新按钮 —— 那排是用户亲手
  // 排的两行网格（m16538「这个5个一行UI变形了」），多一颗就再变形一次。
  let progressTab = "skills";
  // 技能树里当前看的是哪一类（m02472 第 2 条：一个分类一页，没有「全部」）
  let treeGroup = "combat";
  // 储物箱分类（用户 m08750「再加个分类 素材 装备 卷轴 其他」）：空串 = 全部
  let chestTab = "";
  // 2026-12-24 鱼鱼 fb:mx5k9bx8：「柜里素材一多，想找带某个标签的（比如「水」）
  // 得从头翻到尾」⇒ 素材页签下面再加一排标签筛选，空串 = 全部。
  let chestTag = "";
  // 装备页的两个筛选（用户 m00692 第 1 条）：可以穿的按品类筛、技能栏按六系筛
  let gearTab = "";
  // 用户 m01048：「装备」按钮弹出的选择层是否打开。
  let equipPicker = false;
  // 2026-11-17 用户 m03116 第 3 条：「在空装备这边显示装备按钮，点击直接显示对应的
  // 可以装备的装备」⇒ 点空格的按钮时，先记住是哪一格，弹层只列这个品类的。
  let pickSlot = "";
  // 装备页顶上那颗切换：gear = 装备 / tool = 工具栏（m03116 第 2 条）。
  let gearMode = "gear";
  // 2026-11-18 用户 m02531 图2：工具栏改成 12 格以后，点空格要弹「能装的」清单
  // ⇒ 记住正在装第几格（-1 = 没在装），弹层关掉就复位。
  let packSlot = -1;
  // 用户 m02040：炼金大锅改成两段式 —— 主页只挑配方，点「开始炼制」才弹投料层。
  let cauldronTab = "";
  let brewOpen = false;
  // 旅社借锅（用户 m03131「旅社可以炼金（需要带炼金套装）」）：
  // 从旅社详情页点「借锅炼金」进来，炼金大锅照旧用，只是开火时多带一个
  // atInn:true —— 后端据此限定「只烧这趟路上采的料」。
  let innMode = false;
  // 点过的那件东西：面板顶部会显示它的简介，切面板时保留，换一件就换。
  let detail: {
    label: string;
    icon: string;
    meta: string;
    desc: string;
    effect: string;
    // 2026-11-20 用户 m09555（附两张截图，红框圈在技能详情卡上）：
    // 「参考怪物的说明，把装备，技能，素材等等这种详情信息按照类似的格式排列，
    //   不要把说明挤在一起，换行显示更加清晰」
    // ⇒ 简介条除了 meta/effect/desc 那三段自由文本，再加一组**键值行**：
    //   一条一行（阶位 / 效果 / 点池 / 前置 …），跟怪物图鉴那张属性表一个观感。
    rows?: { k: string; v: string }[];
    // 用户 m05744 第 4 条「配方明细要显示获取方式」：简介栏底下多一行来源说明。
    source?: string;
    action?: { text: string; run: () => void };
    // 「发到群里」（用户 m2841）：这件东西能不能发、发的时候用什么 id。
    // 材料图鉴里没捡到过的、冰箱里的食物这种就不带它，也就不出那颗按钮。
    share?: { kind: "good" | "recipe" | "skill" | "material"; id: string };
  } | null = null;

  const satisfies = (m: any, want: string) =>
    m.id === want || (m.tags || []).includes(want);

  const title = (name: string) => {
    if (spot === name) return;
    spot = name;
    picked = [];
    precPicked = [];
    recipeId = null;
    refresh();
  };

  function goldLine(w: any) {
    const line = el("div", "", "gold-line");
    line.append(el("span", "金币"), el("strong", String(w.workshop.gold)));
    return line;
  }

  // 2026-11-25 用户 m15574：「装备的描述也统一一下 这部分 位置 : 手部 / 效果 : XXXXX（参考技能）」
  // ⇒ 装备卡的 `describeEffect` 输出是「装备在主手 · 物攻 +30 物防 +3」一整串，
  //   位置和效果混在一起。这里拆成两段给详情卡用：
  //     place  = 「手部 / 主手 / 护甲…」
  //     effect = 剩下的所有（物攻 +30 物防 +3 / 穿着能用「火球」…）
  // ⚠️ 位置名以 describeEffect 里那句「装备在X」为准（它用的就是 GEAR_KIND_LABEL），
  //    没有那句时退回 配方 slot 反查。
  const GEAR_SLOT_LABEL: Record<string, string> = {
    hand: "主手", offhand: "副手", head: "头部", gloves: "手部", charm: "护甲",
    waist: "腰部", foot: "脚部", tool: "采集工具", trinket: "饰品", alchemy: "炼金装备",
  };
  function splitGearEffect(effectText: string, slot?: string) {
    const text = String(effectText || "").trim();
    const bits = text.split(/\s+·\s+/).map((s) => s.trim()).filter(Boolean);
    let place = "";
    const rest: string[] = [];
    for (const b of bits) {
      const m = b.match(/^装备在(.+)$/);
      if (m && !place) place = m[1].trim();
      else rest.push(b);
    }
    if (!place && slot) place = GEAR_SLOT_LABEL[slot] || slot;
    return { place, effect: rest.join(" · ") };
  }

  // 物品简介：挂在弹窗右侧那一列（用户 m00476 第 9 条 B），正文和它各自滚。
  // 没传 aside 时退回老做法：贴在正文顶部。
  function detailBar() {
    if (!detail) return null;
    const box = el("div", "", "item-detail");
    // 怪物图鉴没有插画（用户 m04313 只要求对得上炼金图鉴的信息量），
    // 空 src 会画出破图标，所以没图就不放 img。
    if (detail.icon) box.append(image(detail.icon, detail.label));
    const text = el("div", "", "item-detail-text");
    const head = el("div", "", "item-detail-head");
    head.append(el("strong", detail.label));
    if (detail.meta) head.append(el("small", detail.meta, "subtle"));
    text.append(head);
    // 2026-11-20 用户 m09555：键值行放在标题下面、自由文本上面 ——
    // 一开头就是「阶位 / 点池 / 效果 / 前置」这种结构化的几条，
    // 下面的 effect / desc 留给人话说明，两边分得开。
    if (detail.rows && detail.rows.length) {
      const dl = el("dl", "", "item-detail-rows");
      for (const row of detail.rows) {
        if (!row || !row.v) continue;
        // 2026-11-20 用户 m09721 的截图里，「效果」那格仍然是「物攻 ×1.02 + 魔攻 ×0.68 ·
        // 无视防御 · 消耗 体力 20 + 魔力 20 · （战技·虚空）」一整串，在窄栏里被硬折成三行。
        // ⇒ 值里用 ` · ` 分隔的每一项都单独占一行（标签只在第一行出现，后面留空对齐）。
        //   只按「空格·空格」拆，`战技·虚空` 这种夹在词里的圆点不会被拆坏。
        const parts = String(row.v)
          .split(/\s+·\s+/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (parts.length <= 1) {
          dl.append(el("dt", row.k), el("dd", row.v));
        } else {
          dl.append(el("dt", row.k), el("dd", parts[0]));
          for (const part of parts.slice(1)) dl.append(el("dt", "", ""), el("dd", part));
        }
      }
      text.append(dl);
    }
    // 2026-11-20 用户 m09555「不要把说明挤在一起，换行显示更加清晰」：
    // effect 那一块原来是「装备在主手 · 物攻 +3 魔攻 +7 速度 +1 · 穿着能用「火球」」
    // 一整行，窄栏里被硬折。这里把 ` · ` 也换成真换行（`\n`，靠 pre-line 生效），
    // 但不动本来就带 `\n` 的（怪物图鉴那几段）。`战技·虚空` 这种词内圆点不拆。
    if (detail.effect) {
      const effText = String(detail.effect)
        .split("\n")
        .map((line) => line.split(/\s+·\s+/).map((s) => s.trim()).filter(Boolean).join("\n"))
        .join("\n");
      text.append(el("div", effText, "item-detail-effect"));
    }
    // 用户 m05744 第 4 条：配方来源单独一行，跟在效果下面。
    if (detail.source) text.append(el("div", detail.source, "subtle item-detail-source"));
    if (detail.desc) text.append(el("p", detail.desc, "item-detail-desc"));
    // 用户 m07519：「还有这2个按钮贴在一起了」—— 原来「点亮/喝掉」和「发到群里」
    // 两颗都是块级 margin-top:8px 直接挂在 text 上，上下贴死、看不出是两颗。
    // 现在包一层横排容器，前者是主按钮、后者是次级描边样式。
    // 用户 m03043：「发到群里面按钮不需要（全部地方的按钮都取消）只要给鱼鱼留接口就行了」。
    // 简介条这颗是最后一处 —— 连同detail.share 的赋值一起留着不用，
    // 后端 /api/room-showcase 与 showcase.ts 的 sendShowcase 都原样保留给鱼鱼调。
    if (detail.action) {
      const acts = el("div", "", "item-detail-actions");
      const act = el("button", detail.action.text, "item-detail-action") as HTMLButtonElement;
      act.type = "button";
      act.onclick = () => detail?.action?.run();
      acts.append(act);
      text.append(acts);
    }
    box.append(text);
    const close = el("button", "×", "item-detail-close") as HTMLButtonElement;
    close.type = "button";
    close.setAttribute("aria-label", "收起简介");
    close.onclick = () => {
      detail = null;
      refresh();
    };
    box.append(close);
    return box;
  }

  // 点卡片时调它。已经点过同一件就不再重画，省得手一直抖。
  // 滚动位置记在 #panelBody 上 —— 弹窗头固定之后滚的是正文那一块，不是 dialog。
  function scrollHost(): HTMLElement | null {
    const dialog = body.closest("dialog") as HTMLDialogElement | null;
    const host = dialog?.querySelector("#panelBody") as HTMLElement | null;
    if (!host) return null;
    // 装备页把正文拆成「上半钉住 + 下半自己滚」两段（用户 m00692 / m00790），
    // 真正带滚动条的是 .gear-scroll，滚位要记它，记 #panelBody 会一直是 0。
    // 2026-11-20 用户 m09296「点击查看详情现在有bug，点之后会滚动条跳到最上头」
    // + m09347「不只技能其他页面都一样」：凡是走过 splitPanelScroll 的页面
    // （技能树 / 商店 / 素材图鉴 / 料理…）正文都被拆成 .stick-fixed + .stick-scroll，
    // 而 #panelBody 在 stick-mode 下是 overflow:hidden —— 它的 scrollTop 恒为 0。
    // 原来这里没列 .stick-scroll，于是「记住滚位」记的是 0，重建后自然弹回顶部。
    const inner = host.querySelector(
      ".stick-scroll, .gear-scroll, .cauldron-scroll, .shelf-scroll, .list-scroll",
    ) as HTMLElement | null;
    return inner || host;
  }
  function showDetail(next: typeof detail) {
    if (!next) return;
    if (
      detail &&
      detail.label === next.label &&
      detail.meta === next.meta &&
      detail.desc === next.desc &&
      // 2026-11-20 用户 m09555：加了 rows 之后，同一件东西在不同页签下可能
      // 只差这几行（比如技能在「技能仓库」与「技能树」里的点池/前置写法不同），
      // 不把它算进「是不是同一件」会导致点了没反应。
      JSON.stringify(detail.rows || null) === JSON.stringify(next.rows || null)
    )
      return;
    detail = next;
    const scroller = scrollHost();
    const top = scroller ? scroller.scrollTop : 0;
    refresh();
    // 同 refresh() 里那条：旧节点已脱离文档，必须重新查一次才设得进去。
    const nowScroller = scrollHost();
    if (nowScroller) nowScroller.scrollTop = top;
  }

  const matDetail = (m: any) => {
    // 用户 m00668「记得素材说明加上获取方式」：把「去哪儿采」那一行换成
    // 「获取方式」——采集 / 打怪 / 后院 / 鱼池 / 商店各占一行。
    // 一行一条，不挤成一句（同 m09555 的换行口径）。
    const acquire: string[] = Array.isArray(m.acquire) ? m.acquire.filter(Boolean) : [];
    const oldWhere =
      m.reachable === false
        ? `去哪儿采：这一带采不到${Number(m.farCount) > 0 ? `，${m.farCount} 处都在别的城，得先换据点` : "，小卖部和委托里才有"}`
        : Array.isArray(m.nearSources) && m.nearSources.length
          ? `去哪儿采：${m.nearSources.slice(0, 3).join("、")}${m.nearSources.length > 3 ? `（这一带还有 ${m.nearSources.length - 3} 处）` : ""}${Number(m.farCount) > 0 ? `；另 ${m.farCount} 处在别的城` : ""}`
          : Array.isArray(m.sourcesTop) && m.sourcesTop.length
            ? `去哪儿采：${m.sourcesTop.join("、")}${Number(m.sourcesMore) > 0 ? `（另有 ${m.sourcesMore} 处）` : ""}`
            : Array.isArray(m.sources) && m.sources.length
              ? `去哪儿采：${m.sources.join("、")}`
              : "";
    // 2026-12-01 用户 m04241「不存在的不要显示出来」：没标签就不摆「属性 —」这一行，
    // 空值不再拿破折号占位。
    const tagsText = (m.tags || []).filter(Boolean).join(" / ");
    return {
      label: m.label,
      icon: m.icon,
      // 2026-11-20 用户 m09555：原来 meta 是「${tier} 阶 · 木 · 草 · 值 4」一串，
      // 换行显示后拆成三行键值（阶位 / 属性 / 值）。
      meta: "",
      rows: [
        { k: "阶位", v: `${m.tier} 阶` },
        ...(tagsText ? [{ k: "属性", v: tagsText }] : []),
        { k: "价值", v: `${m.value} 枚金币` },
        { k: "箱里", v: m.count ? `${m.count} 个` : "没有了" },
        ...(m.gained ? [{ k: "累计到手", v: `${m.gained} 个` }] : []),
        // 渠道之间用 ` · ` 连，detailBar 会自动拆成一行一条。
        ...(acquire.length ? [{ k: "获取方式", v: acquire.join(" · ") }] : []),
      ],
      desc: m.desc || "",
      effect: acquire.length ? "" : oldWhere,
      share: { kind: "material" as const, id: m.id },
    };
  };

  // 炼成播报（用户 m21539）：「炼成之后没有任何提示是否成功，练出了什么，
  // 可以使用之前成功失败的立绘+成品的图标+属性说明」。
  // 成功与失败各一张立绘（brew-ok-v1 / boom-fish-v1），右下角浮一张结果卡：
  // 成品图标 + 名字 + 品质 + 属性说明。两张都在 2.6 秒后自己淡出，不拦点击。
  function brewResult(list: any[], blew: number) {
    const host = document.getElementById("workshop");
    if (!host) return;
    const failed = blew > 0;
    // 炸锅时取失败的那件当主角，否则拿最后一炉（批量时最后一份通常是玩家最想看的）
    const hero =
      (failed && list.find((g) => g && g.quality === "fail")) ||
      list[list.length - 1] ||
      null;
    const art = el("img", "", failed ? "brew-art brew-art-fail" : "brew-art");
    art.src = failed ? "/assets/boom-fish-v1.webp" : "/assets/brew-ok-v1.webp";
    art.alt = failed ? "锅底炸了一下，鱼鱼抱头蹲在旁边" : "鱼鱼捧着刚炼出来的小瓶";
    art.setAttribute("aria-hidden", "true");
    host.append(art);

    const card = el("div", "", failed ? "brew-card brew-card-fail" : "brew-card");
    card.setAttribute("role", "status");
    const head = el("p", "", "brew-card-head");
    head.append(
      el(
        "strong",
        failed
          ? blew > 1
            ? `连炸了 ${blew} 锅`
            : "锅底炸了一下"
          : list.length > 1
            ? `炼成了 ${list.length} 件`
            : "炼成了",
      ),
    );
    card.append(head);

    if (hero) {
      const row = el("div", "", "brew-card-item");
      const pic = image(hero.icon || "/assets/good-fail.webp", hero.label || "");
      pic.className = "brew-card-icon";
      const info = el("div", "", "brew-card-info");
      info.append(el("span", hero.label || "不明产物", "brew-card-name"));
      if (hero.qualityLabel) {
        info.append(
          el(
            "em",
            hero.qualityLabel,
            "quality-tag q-" + String(hero.quality || "plain"),
          ),
        );
      }
      if (hero.effectText) info.append(el("small", hero.effectText));
      row.append(pic, info);
      card.append(row);
    }

    // 批量时把其余几件也列一行，只写名字和品质，不铺满
    const rest = list.filter((g) => g && g !== hero);
    if (rest.length) {
      const more = el("p", "", "brew-card-more");
      more.textContent =
        "还有 " +
        rest
          .map((g) => (g.qualityLabel ? `${g.label}（${g.qualityLabel}）` : g.label))
          .join("、");
      card.append(more);
    }

    if (failed) {
      card.append(
        el("p", "炸出来的东西进了「失败品收藏」，能卖但没什么用。", "brew-card-note"),
      );
    }
    host.append(card);

    setTimeout(() => {
      art.remove();
      card.remove();
    }, 2600);
  }

  // 炸锅动效：锅口冒一团火星 + 鱼鱼抱头蹲防 + 整间工房轻震一下，不拦点击，一秒多就自己没了。
  function explode() {
    const host = document.getElementById("workshop");
    if (!host) return;
    const scared = el("img", "", "boom-fish");
    scared.src = "/assets/boom-fish-v1.webp";
    scared.alt = "";
    scared.setAttribute("aria-hidden", "true");
    host.append(scared);
    setTimeout(() => scared.remove(), 1600);
    const burst = el("div", "", "brew-burst");
    burst.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 9; i++) {
      const puff = el("i", "");
      puff.style.setProperty("--i", String(i));
      // 大小、水平偏移都打散一点，别排成一串规整的珠子
      const size = 16 + Math.random() * 20;
      puff.style.width = size.toFixed(0) + "px";
      puff.style.height = size.toFixed(0) + "px";
      puff.style.margin = `-${(size / 2).toFixed(0)}px 0 0 -${(size / 2).toFixed(0)}px`;
      puff.style.setProperty("--dx", (Math.random() * 190 - 95).toFixed(0) + "px");
      puff.style.setProperty("--dy", (-70 - Math.random() * 60).toFixed(0) + "px");
      puff.style.setProperty("--s", (1.6 + Math.random() * 1.4).toFixed(2));
      burst.append(puff);
    }
    host.append(burst);
    const frame = host.querySelector(".workshop-frame");
    if (frame) {
      frame.classList.remove("shake");
      // 强制回流，让同一个 class 能重复触发
      void (frame as HTMLElement).offsetWidth;
      frame.classList.add("shake");
      setTimeout(() => frame.classList.remove("shake"), 500);
    }
    setTimeout(() => burst.remove(), 1500);
  }

  function section(text: string) {
    return el("h3", text, "panel-section");
  }

  // 今日行情一行：谁抢手、谁滞销。没有这两个类目就不显示。
  function marketLine(w: any) {
    const m = w.workshop.market;
    if (!m || (!m.hot && !m.cold)) return null;
    const rate = (c: string) => {
      const row = (m.rows || []).find((r: any) => r.category === c);
      return row ? row.rate : 0;
    };
    const line = el("p", "", "market-line");
    if (m.hot)
      line.append(
        document.createTextNode("今天 "),
        el("strong", CATEGORY[m.hot] || m.hot),
        document.createTextNode(" 抢手 "),
        el("em", "+" + rate(m.hot) + "%", "market-tag"),
      );
    if (m.cold)
      line.append(
        document.createTextNode("　" + (CATEGORY[m.cold] || m.cold) + " 滞销 "),
        el("em", rate(m.cold) + "%", "market-tag cold"),
      );
    return line;
  }

  function refresh() {
    const w = world();
    if (!w?.workshop) {
      notice("工房还在收拾，稍等一会儿。");
      return;
    }
    const scroller = scrollHost();
    const top = scroller ? scroller.scrollTop : 0;
    const headings: Record<string, string> = {
      chest: "储物箱",
      codex: "素材图鉴",
      bestiary: "怪物图鉴",
      cauldron: "炼金大锅",
      drugshelf: "配方架",
      display: "展示架",
      gear: "装备配置",
      counter: "料理台",
      train: "技能",
      talent: "天赋",
      pack: "随身背包",
    };
    // 技能页与天赋页共用 spot="train"（用户 m03848：两套点池互不相干，
    // 标题跟着 progressTab 走，否则点「天赋」弹出来还写着「技能」）。
    const title = spot === "train" && progressTab === "talents" ? "天赋" : headings[spot] || "工房";
    open(title);    // 选择层挂在 dialog 上（不在 #panelBody 里），重建前必须自己清，否则会越挂越多。
    body.closest("dialog")?.querySelectorAll(".equip-picker").forEach((n) => n.remove());
    // 投料层挂在 #panelBody 里（要留出右边简介栏），open() 会清掉 body，
    // 但同一轮 refresh 里可能又被重建，所以这里再兜一次。
    body.querySelectorAll(".brew-picker").forEach((n) => n.remove());
    if (spot === "chest") chest(w);
    else if (spot === "codex") codex(w);
    else if (spot === "bestiary") bestiary(w);
    else if (spot === "cauldron") cauldron(w);
    else if (spot === "drugshelf") drugshelf(w);
    else if (spot === "display") display(w);
    else if (spot === "gear") gearKit(w);
    else if (spot === "pack") packPanel(w);
    else if (spot === "train") train(w);
    else counter(w);
    // 简介条：优先放右侧那一列（用户 m00476 第 9 条 B）。
    // 放 aside 时整列由它撑开，正文那列不受影响；没 aside 就还是贴正文顶部。
    // 用户 m00692 第 1 条「右边的简介栏固定出现」：
    // 没点东西时也留着这一列，放一句提示，别整个消失让正文突然变宽。
    const bar = detailBar();
    if (aside) {
      aside.replaceChildren();
      if (bar) aside.append(bar);
      else aside.append(el("p", "点左边任意一件东西，这里显示它的简介。", "aside-hint"));
      aside.hidden = false;
    } else if (bar) {
      body.prepend(bar);
    }
    // 装备页专用：给正文挂 gear-mode，让「金币+九格+属性条」不参与滚动、
    // 「可以穿的+技能栏」自己带滚动条（用户 m00790「简介和滚动条问题依然没有解决」）。
    // 其它页面必须摘掉，否则正文会变成 overflow:hidden 的 flex 列。
    const host = body.closest("dialog")?.querySelector("#panelBody") as HTMLElement | null;
    if (host) {
      host.classList.toggle("gear-mode", spot === "gear");
      // 炼金大锅同理（用户 m02040「不要做缩放」）：金币/行情/分类钉住，配方卡自己滚。
      host.classList.toggle("cauldron-mode", spot === "cauldron");
      host.classList.toggle("shelf-mode", spot === "drugshelf");
      host.classList.toggle("list-mode", spot === "chest" || spot === "codex" || spot === "bestiary");
    }
    // 还原滚位必须重新查一次滚动容器：open() 会把 body 整个换掉，
    // 上面那个 scroller 已经是脱离文档的旧节点，往它身上设 scrollTop 等于没设
    // （配方架滚到一半点卡片会被弹回顶部，就是这么来的）。
    const nowScroller = scrollHost();
    if (nowScroller) nowScroller.scrollTop = top;
  }

  // ── 储物箱：素材与容量 ────────────────────────────────
  function chest(w: any) {
    const cap = w.workshop.capacity;
    const allGoods: any[] = w.workshop.goods || [];
    const goods = allGoods.filter((g: any) => !g.equipped);
    const wornCount = allGoods.length - goods.length;
    const fails = goods.filter((g: any) => g.quality === "fail");
    const mats = w.workshop.materials;

    // 用户 m08750「这边也一样」：顶上的金币/容量/图鉴/分类钉住不动，
    // 只有下面这一堆东西滚 —— 和配方架一边滚一边右栏不动是同一个意思。
    // 用户 m08750「这边也一样」+ 2026-11-10 m02274 配方架那套：
    // sticky 只能钉内容、滚动条还是 #panelBody 整列的，所以这里也拆成
    // fixed / scroll 两段，上半不滚、下半自己滚。
    const fixed = el("div", "", "list-fixed");
    const scroll = el("div", "", "list-scroll");
    const head = el("div", "", "chest-head");
    head.append(
      goldLine(w),
      el("p", `储物箱 ${cap.used} 格`, "subtle"),
    );
    const codexBtn = el(
      "button",
      `素材图鉴 ${w.workshop.codexFound} / ${w.workshop.codexTotal}`,
    ) as HTMLButtonElement;
    codexBtn.type = "button";
    codexBtn.className = "codex-link";
    codexBtn.onclick = () => title("codex");
    head.append(codexBtn);
    // 用户 m08750：再加个分类 —— 素材 / 装备 / 卷轴 / 其他。
    // 箱子里攒到几十件以后，素材和成品混在一起根本找不到东西。
    // 2026-12-27 用户拍板：多一档「特殊物品」（共享部件 / 飞艇件）；金属锭归「素材」。
    head.append(
      tabs(
        ["", "mat", "gear", "tool", "special", "scroll", "other"],
        (k) =>
          ({
            "": "全部",
            mat: "素材",
            gear: "装备",
            // 2026-12-23 鱼鱼反馈 fb:mxzux3en：原来分类里没有「工具」，
            // 采集工具（cat=tool）在「装备」页签里一件都查不到，看着像消失了。
            tool: "工具",
            special: "特殊物品",
            scroll: "卷轴",
            other: "其他",
          })[k] || k,
        chestTab,
        (k) => {
          chestTab = k;
          // 换分类等于换了一屏东西，滚动位置要回到顶上，不能停在旧位置。
          const s = scrollHost();
          if (s) s.scrollTop = 0;
          refresh();
        },
      ),
    );
    fixed.append(head);

    const showMats = !chestTab || chestTab === "mat";
    // 2026-12-27：素材页签里除了采回来的素材，也列炼好的金属锭（显示分类 material）。
    const showGoods = true;

    if (showMats) {
      // 标签筛选（鱼鱼 fb:mx5k9bx8）：把 93 种素材身上出现过的标签都收上来，
      // 按出现次数排，点一下只看带这个标签的。
      const tagCount = new Map<string, number>();
      for (const m of mats) for (const t of m.tags || []) tagCount.set(t, (tagCount.get(t) || 0) + 1);
      const tagList = [...tagCount.keys()].sort(
        (a, b) => (tagCount.get(b) || 0) - (tagCount.get(a) || 0) || a.localeCompare(b, "zh"),
      );
      if (chestTag && !tagCount.has(chestTag)) chestTag = "";
      if (tagList.length) {
        scroll.append(
          tabs(
            ["", ...tagList],
            (k) => (k ? `${k} ${tagCount.get(k) || 0}` : "全部"),
            chestTag,
            (k) => {
              chestTag = k;
              const s2 = scrollHost();
              if (s2) s2.scrollTop = 0;
              refresh();
            },
          ),
        );
      }
      const shownMats = chestTag ? mats.filter((m: any) => (m.tags || []).includes(chestTag)) : mats;
      scroll.append(section(`素材 · ${shownMats.length} 种${chestTag ? `（带「${chestTag}」）` : ""}`));
      if (!mats.length) {
        scroll.append(el("p", "还没有素材。让她出门采集一趟吧。", "subtle"));
      } else if (!shownMats.length) {
        scroll.append(el("p", `柜里没有带「${chestTag}」标签的素材。`, "subtle"));
      } else {
        // 用户 m08545「素材这边和图纸一样改下」：箱子里的素材也按 1/2/3 阶分组 + 统一标签。
        // 用户 m04039「图鉴素材 123 阶排序」之后，箱子和图鉴一起改成由浅入深（1234），
        // 两个地方的顺序不能再各走一套。
        for (const [head2, list] of tierGroups(shownMats, "种", byTierSort, TIER_ORDER)) {
          scroll.append(el("p", head2, "subtle"));
          const grid = el("div", "", "item-grid");
          for (const m of list) {
            const card = el("div", "", "item-card");
            paintTier(card, m.tier);
            card.append(
              image(m.icon, m.label),
              el("span", m.label),
              kindTag("material", "素材"),
              el("span", String(m.count), "badge"),
            );
            appendTier(card, m.tier);
            card.onclick = () => showDetail(matDetail(m));
            grid.append(card);
          }
          scroll.append(grid);
        }
      }
    }

    // 成品也放箱子里（用户 m05424）：做出来的药水、装备、失败品都在这儿，
    // 不再单独占展示架一块「失败品收藏」。
    // 2026-11-09 用户 m02865：「已经装备的不要出现在物品栏」——箱子里是在库的，穿着的另算。
    // 拆成 fixed/scroll 两段之后，这里不能直接 return ——
    // 那样两段都没挂上去，切到「素材」分类会得到一个空面板。
    if (!showGoods) {
      body.append(fixed, scroll);
      return;
    }
    // 分类过滤：优先用服务端算好的显示分类 g.cat（工具 tool / 金属锭 material / 特殊物品 special），
    // 老数据没有 cat 时退回 category。卷轴/技能卷都归 scroll。
    const catOf = (g: any) => {
      const c = g.cat || g.category || "";
      if (c === "tool" || c === "special" || c === "material" || c === "gear") return c;
      if (c === "scroll" || c === "skill") return "scroll";
      return "other";
    };
    // 「素材」页签 = 采回来的素材 + 炼好的金属锭（显示分类 material 都在这一档）。
    const shownGoods = chestTab
      ? goods.filter((g: any) =>
          chestTab === "mat" ? catOf(g) === "material" : catOf(g) === chestTab,
        )
      : goods;
    scroll.append(
      section(
        chestTab === "mat" ? `金属锭 · ${shownGoods.length} 件` : `成品 · ${shownGoods.length} 件`,
      ),
    );
    if (wornCount)
      scroll.append(el("p", `另有 ${wornCount} 件正穿着，去装备配置里换。`, "subtle"));
    if (!shownGoods.length) {
      scroll.append(
        el(
          "p",
          chestTab ? "这一类里还没有东西。" : "还没有成品。去炼金锅做一件。",
          "subtle",
        ),
      );
    } else {
      const ggrid = el("div", "", "item-grid");
      for (const g of shownGoods) {
        const card = el("div", "", "item-card" + (g.quality === "fail" ? " fail-card" : ""));
        paintTier(card, g.tier);
        // 用户 m03043 第③条「卡片三行制」：图标 / 名称 / 类型彩色标签。
        // 这里原来第三行是「优良 · 值 120」这种灰小字，和其它货架卡片不一致
        // （用户 m00188 任务包 1）。品质和分数点开简介条里照样有，卡上统一用类型胶囊。
        card.append(
          image(g.icon, g.label),
          el("span", g.label),
          g.quality === "fail"
            ? kindTag("fail", "不明产物")
            : kindTag(catOf(g), CATEGORY[catOf(g)] || "成品"),
        );
        // 穿着的已经不在这个列表里了，只剩「已上架」要标。
        if (g.price != null) card.append(el("em", "已上架 ¥" + g.price, "market-tag"));
        // 2026-12-27 用户拍板：中间产物（特殊物品 / 金属锭）不能售卖，卡上直接标出来。
        else if (g.noSell) card.append(el("em", "不可出售", "market-tag"));
        // 2026-12-23 鱼鱼反馈 fb:mxzux3en：装进工具栏的成品在成品库里要能看出「装着中」。
        if ((w.backpack || []).includes(g.uid))
          card.append(el("em", "已在工具栏", "market-tag"));
        // 药水能喝（用户 m14499 第 4 条 A）：点开简介条上出「喝掉」。
        // 只有 potion 才给这个动作，装备/商品没有。
        const drinkable = g.category === "potion" && g.quality !== "fail";
        // 2026-11-23 用户 m11081「什么各种药剂卷，炼金物品什么的」：
        // 卷轴以前只是一张躺在仓库里的纸，现在能真撕（use_scroll）——
        // 采集增益卷轴挂 buff、归途类直接到家、法术卷轴封进下一场战斗。
        const usable = g.category === "scroll" && g.quality !== "fail";
        card.onclick = () =>
          showDetail({
            label: g.label,
            icon: g.icon,
            // 2026-11-20 用户 m09555：逐行显示，不挤成一条。
            meta: "",
            rows:
              g.quality === "fail"
                ? [
                    { k: "品质", v: "不明产物" },
                    { k: "分数", v: String(g.score) },
                  ]
                : [
                    { k: "品质", v: g.qualityLabel || "" },
                    { k: "分数", v: String(g.score) },
                    { k: "价值", v: "值 " + g.value },
                    { k: "品类", v: CATEGORY[catOf(g)] || g.categoryLabel || g.category || "" },
                    ...(g.noSell ? [{ k: "出售", v: `不可出售（${g.noSell}）` }] : []),
                  ],
            effect: g.effectText || "",
            desc: g.desc || "",
            // 不明产物发出去没意义，能喝的才给「喝掉」，成品都带「发到群里」。
            share:
              g.quality === "fail" ? undefined : { kind: "good" as const, id: g.uid },
            action: drinkable
              ? {
                  text: "喝掉",
                  run: async () => {
                    if (await command("drink_potion", { uid: g.uid }, card as any)) {
                      notice(`把「${g.label}」喝掉了。`);
                      detail = null;
                      refresh();
                    }
                  },
                }
              : usable
                ? {
                    text: "撕开",
                    run: async () => {
                      if (await command("use_scroll", { uid: g.uid }, card as any)) {
                        notice(`把「${g.label}」撕开了。`);
                        detail = null;
                        refresh();
                      }
                    },
                  }
                : undefined,
          });
        ggrid.append(card);
      }
      scroll.append(ggrid);
      if (fails.length) {
        scroll.append(
          el(
            "p",
            `其中 ${fails.length} 件是炸锅出来的不明产物，卖得掉，但别指望它有什么用。`,
            "subtle",
          ),
        );
      }
    }
    body.append(fixed, scroll);
  }

  // ── 素材图鉴：捡到过的亮着，没捡到的灰着 ───────────────
  // 图鉴的两页（用户 m05744 第 4 条「图鉴（素材和成品图鉴）」）：素材 / 成品。
  let codexTab = "mat";
  function codex(w: any) {
    const fixed = el("div", "", "list-fixed");
    const scroll = el("div", "", "list-scroll");
    // 顶部三颗页签：素材图鉴 / 成品图鉴（用户 m05744 第 4 条）/ DIY（用户 m05249、m09080）。
    // 用户 m05249：「DLC那个是非技能学的配方只是列出来，不需要在技能栏显示」
    // 用户 m09080：「把小物还有没有放到技能树的配方全部丢到DIY里面，至少我知道有哪些」
    // ⇒ 这一页 = 技能树里看不见的全部配方（小玩具、魔女武装、四叶草，加上被 hidden 掉的普通配方）。
    const tabs = el("div", "", "tab-bar");
    for (const [key, label] of [
      ["mat", "素材"],
      ["good", "成品"],
      ["dlc", "DIY"],
    ] as [string, string][]) {
      const b = el("button", label, "tab-chip") as HTMLButtonElement;
      b.type = "button";
      b.setAttribute("aria-pressed", String(codexTab === key));
      b.onclick = () => {
        codexTab = key;
        refresh();
      };
      tabs.append(b);
    }
    const head = el("div", "", "codex-head");
    if (codexTab === "dlc") {
      // ── DIY（2026-11-22 用户 m05249 + 2026-11-23 用户 m09080）──
      // 全量列出来、不掺在技能树里，也不给「去学」的入口：这些只能靠任务/工坊拿。
      // 口径是「技能树里看不见的都算」，含小玩具、魔女武装、四叶草，
      // 以及被编辑器 hidden 掉的普通配方（木杖/铜短剑/龙皮系列…）。
      const all: any[] = w.workshop.goodCodex || [];
      const list = all.filter((g: any) => g.dlc);
      const madeN = list.filter((g: any) => g.found).length;
      head.append(
        el("p", `DIY 配方 ${list.length} 张，炼成过 ${madeN} 种。`, "subtle"),
        el(
          "p",
          "这些不在技能树里，学不了 —— 小玩具靠工坊/商店，魔女武装和四叶草靠任务拿，贤者之石靠炼金天赋「等价」，剩下的是树里没摆位置的。灰着的是还没炼成的。",
          "subtle",
        ),
      );
      fixed.append(tabs);
      fixed.append(head);
      body.append(fixed);
      body.append(scroll);
      for (const [head2, group] of tierGroups(list, "张", codexSort, TIER_ORDER)) {
        scroll.append(el("p", head2, "subtle"));
        const grid = el("div", "", "item-grid");
        for (const g of group) {
          const card = el("div", "", "item-card codex-card");
          paintTier(card, g.tier);
          // 用户 m09080「至少我知道有哪些」⇒ DIY 页连没炼过的也写名字。
          // 成品页那边仍然是「？」—— 那是收集成就，藏着才有意思；这一页是清单，藏着就没用了。
          if (!g.found) card.classList.add("codex-unknown", "codex-named");
          card.append(
            image(g.icon, g.label),
            el("span", g.label, "codex-name"),
            kindTag(catOf(g), g.categoryLabel || CATEGORY[catOf(g)] || "成品"),
          );
          appendTier(card, g.tier);
          if (g.made > 0) card.append(el("span", "×" + g.made, "badge"));
          card.onclick = () =>
            showDetail({
              label: g.label,
              icon: g.icon,
              meta: "",
              rows: g.found
                ? [
                    { k: "阶位", v: g.tierLabel || g.tier + " 阶" },
                    { k: "品类", v: g.categoryLabel || g.category },
                    { k: "累计炼成", v: g.made + " 件" },
                    ...(g.inStock ? [{ k: "库里", v: "还放着 " + g.inStock + " 件" }] : []),
                  ]
                : [{ k: "阶位", v: TIER_HEAD[g.tier] || g.tier + " 阶" }],
              desc: g.desc || "",
              effect: g.effectText || "",
              share: { kind: "good" as any, id: g.id },
            });
          grid.append(card);
        }
        scroll.append(grid);
      }
      return;
    }
    if (codexTab === "good") {
      // ── 成品图鉴（用户 m05744：「成品要显示炼成数量，以后做成就用」）──
      // 用户 m05249 之后 DLC 那三批从这里挪到上面的 DLC 页，免得 148 张挤在一页里。
      const list: any[] = (w.workshop.goodCodex || []).filter((g: any) => !g.dlc);
      head.append(
        el(
          "p",
          // 计数要在过滤之后再数 —— goodCodexFound/Total 是含 DLC 的全量，
          // 直接拿来配 list 会出现「炼成过 30 / 300 种成品」但这一页只有 200 张。
          `炼成过 ${list.filter((g: any) => g.found).length} / ${list.length} 种成品。`,
          "subtle",
        ),
        el("p", "灰着的是还没炼成的。炼过一次就亮，卡上记着累计炼成几件。", "subtle"),
      );
      fixed.append(tabs);
      fixed.append(head);
      body.append(fixed);
      body.append(scroll);
      for (const [head2, group] of tierGroups(list, "种", codexSort, TIER_ORDER)) {
        scroll.append(el("p", head2, "subtle"));
        const grid = el("div", "", "item-grid");
        for (const g of group) {
          const card = el("div", "", "item-card codex-card");
          paintTier(card, g.tier);
          if (!g.found) card.classList.add("codex-unknown");
          card.append(
            image(g.icon, g.label),
            el("span", g.found ? g.label : "？"),
            kindTag(catOf(g), g.categoryLabel || CATEGORY[catOf(g)] || "成品"),
          );
          appendTier(card, g.tier);
          if (g.made > 0) card.append(el("span", "×" + g.made, "badge"));
          card.onclick = () =>
            showDetail({
              label: g.found ? g.label : "？",
              icon: g.icon,
              // 2026-11-20 用户 m09555：逐行显示。
              meta: "",
              rows: g.found
                ? [
                    { k: "阶位", v: g.tierLabel || g.tier + " 阶" },
                    { k: "品类", v: g.categoryLabel || g.category },
                    { k: "累计炼成", v: g.made + " 件" },
                    ...(g.inStock ? [{ k: "库里", v: "还放着 " + g.inStock + " 件" }] : []),
                  ]
                : [{ k: "阶位", v: TIER_HEAD[g.tier] || g.tier + " 阶" }],
              desc: g.found
                ? g.desc || ""
                : "还没炼成过。配方架上有这张图纸的话，凑齐料就能试一锅。",
              effect: g.found ? g.effectText || "" : "",
              share: { kind: "good" as any, id: g.id },
            });
          grid.append(card);
        }
        scroll.append(grid);
      }
      return;
    }
    // ── 素材图鉴（原样，只多两行「累计到手」与「去哪儿采」）──
    const found = w.workshop.codexFound;
    const total = w.workshop.codexTotal;
    head.append(
      el("p", `${found} / ${total} 种素材见过面。`, "subtle"),
      el(
        "p",
        // 原来写「换个地方走走，或者等天黑去星落滩」—— 只对夜里现身的素材成立，
        // 对矿和鱼完全是错的。现在每张灰卡点开都有「获取方式」，这行就指路。
        "灰着的是还没带回来的。点开看看在哪儿能弄到。",
        "subtle",
      ),
    );
    fixed.append(tabs);
    fixed.append(head);
    body.append(fixed);
    body.append(scroll);
    // 用户 m08545「素材这边和图纸一样改下」：图鉴也按 1/2/3 阶分组，
    // 卡片的阶位标跟配方架用同一套（tier-line + tier-tag），不再写成
    // 「1 阶 · 木」那种一串小字。
    // 用户 m04039「图鉴素材 123 阶排序」：素材图鉴改成一二三四阶由浅入深。
    // 之前是 3/2/1 倒序（m04313「素材按照阶级分组 按照 321 倒序排」），现在按新的口径走，
    // 两个图鉴就都统一成 123 了。
    for (const [head, list] of tierGroups(w.workshop.codex, "种", codexSort, TIER_ORDER)) {
      scroll.append(el("p", head, "subtle"));
      const grid = el("div", "", "item-grid");
      for (const m of list) {
        const card = el("div", "", "item-card codex-card");
        paintTier(card, m.tier);
        if (!m.found) card.classList.add("codex-unknown");
        card.append(
          image(m.icon, m.label),
          el("span", m.found ? m.label : "？"),
          kindTag("material", m.tags.slice(0, 2).join(" · ") || "素材"),
        );
        appendTier(card, m.tier);
        // 用户 m05744：角标改成「累计到手」的件数（原来的 count 是箱里余量，
        // 炼一锅就少几个，做成就时会越做越少）。
        if (m.found && (m.gained || m.count) > 0)
          card.append(el("span", String(m.gained || m.count), "badge"));
        card.onclick = () =>
          showDetail(
            m.found
              ? matDetail(m)
              : {
                  label: "？",
                  icon: m.icon,
                  meta: `${TIER_HEAD[m.tier] || m.tier + " 阶"}`,
                  // 用户 m00668：没见过的素材也给获取方式 —— 原来一律写
                  // 「换个地方走走，或者等天黑去星落滩」，对矿和鱼完全不对。
                  rows: Array.isArray(m.acquire) && m.acquire.length
                    ? [{ k: "获取方式", v: m.acquire.join(" · ") }]
                    : [],
                  desc: "还没带回来过。",
                  effect: Array.isArray(m.acquire) && m.acquire.length ? "" : "四处走走，或者问问城里的人。",
                },
          );
        grid.append(card);
      }
      scroll.append(grid);
    }
  }

  // ── 怪物图鉴（用户 m04313）────────────────────────────
  // 「在战斗经验条这边加一个怪物的图鉴，类似炼金图鉴」：
  // 跟素材图鉴一个套路 —— 全部列出来、没碰过的是灰的，撞上过才露名字和数值。
  // 按阶位 1/2/3 由浅入深（用户 m14848「图鉴从123阶排序」，m04039 之后素材图鉴也统一成 123）。
  function bestiary(w: any) {
    const book = w.enemies || { seen: 0, total: 0, list: [], beatenKinds: 0, beatenTotal: 0 };
    const fixed = el("div", "", "list-fixed");
    const scroll = el("div", "", "list-scroll");
    const head = el("div", "", "codex-head");
    // 用户 m05744 第 4 条：除了「照过面」，还把「打赢过几种 / 一共打赢几场」摆出来
    // （以后做成就直接拿这两个数）。
    head.append(
      el(
        "p",
        `${book.seen} / ${book.total} 种怪物照过面，打赢过 ${book.beatenKinds || 0} 种、共 ${book.beatenTotal || 0} 场。`,
        "subtle",
      ),
      el("p", "灰着的是还没撞上的。往深处走、或者等精力足一点再出门。", "subtle"),
    );
    fixed.append(head);
    body.append(fixed);
    body.append(scroll);

    // 用户 m14848「图鉴从123阶排序」：怪物图鉴由浅入深（一二三四阶），
    // 素材图鉴在 m04039 之后也统一成 123 了，两个图鉴顺序一致。
    for (const [head2, list] of tierGroups(book.list, "种", byTierSort, TIER_ORDER)) {
      scroll.append(el("p", head2, "subtle"));
      // 每阶固定 8 列，一阶正好一行 —— 24 种怪物 = 三行三阶，一眼看出
      // 「从弱到强」的顺序（用户 m14848「图鉴从123阶排序」）。
      const grid = el("div", "", "item-grid enemy-grid");
      for (const e of list) {
        const card = el("div", "", "item-card codex-card enemy-card");
        if (!e.seen) card.classList.add("codex-unknown");
        card.dataset.tier = String(e.tier);        // 用户 m14848「你图没画加上去」：怪物也配插画，跟素材图鉴一样走
        // /assets/foe-<id>.webp；没见过的照样显示（灰掉），只是名字藏着。
        // 用户 m03237「怪物这边参考配方的UI … 物品。配方，技能。怪物一起改一下」：
        // 跟配方/素材一样走三行制 —— 图标 / 名字 / 类型彩色标签。
        // 血攻防速这些数值不改，只是从卡片挪进右侧简介条（一行一条，见下面的 detail）。
        card.append(
          image(`/assets/foe-${e.id}.webp`, e.label),
          el("span", e.seen ? e.label : "？"),
        );
        // 2026-12-01 用户 m04241「不存在的不要显示出来」：没见过的怪以前会在
        // 卡片右下挂一个「未知」类型标签 —— 那是拿占位词凑数，直接不挂。
        if (e.seen && e.type) card.append(kindTag("foe", e.type));
        appendTier(card, e.tier);
        // 用户 m05744：击败次数直接挂卡上（做成就用），打赢过才显示。
        // 不能往 append 里塞 null —— 那会在 DOM 里多出一个文本节点「null」。
        if (e.seen && e.beaten > 0) card.append(el("small", `打赢 ${e.beaten} 次`, "enemy-beat"));
        card.onclick = () =>
          showDetail(
            e.seen
              ? {
                  label: e.label,
                  icon: `/assets/foe-${e.id}.webp`,
                  meta: `${TIER_HEAD[e.tier] || e.tier + " 阶"}${e.type ? " · " + e.type : ""}`,
                  // 用户 m03237「右边说明不要挤在一行，每个属性或者说明放一行，
                  // 用英文的属性名称，类似图二这样，排版整齐」⇒ 一条一行，
                  // 用英文缩写（和装备页的 ATK/MAG/DEF/MDEF/SPD 保持同一套）。
                  // `.item-detail-effect` 带 white-space:pre-line，所以 \n 直接生效。
                  desc: [
                    `HP: ${e.hp}`,
                    `ATK: ${e.atk}`,
                    `MAG: ${e.mag}`,
                    `DEF: ${e.def}`,
                    `MDEF: ${e.mdef}`,
                    `SPD: ${e.spd}`,
                  ].join("\n"),
                  // 用户 m05744「要显示遇到过的地方，还有击败次数」：
                  // 「在哪儿真撞上过」跟「它可能在哪儿」是两回事，分开写成两段。
                  // 2026-12-01 用户 m04241「不存在的不要显示出来」：不知道出没地就
                  // 不写这一行，不再印「出没地点：还不清楚」；没撞见过的也不印
                  // 「还没在哪儿撞见过」—— 空的整条不出现。
                  effect: [
                    e.places?.length ? `出没地点：${e.places.join("、")}` : "",
                    e.metPlaces?.length ? `遇见过：${e.metPlaces.join("、")}` : "",
                    e.beaten ? `击败：${e.beaten} 次` : "",
                    e.worth ? `掉落价值：约 ${e.worth} 枚金币` : "",
                  ]
                    .filter(Boolean)
                    .join("\n"),
                }
              : {
                  label: "？",
                  icon: `/assets/foe-${e.id}.webp`,
                  meta: `${TIER_HEAD[e.tier] || e.tier + " 阶"}${e.type ? " · " + e.type : ""}`,
                  desc: "还没撞上过。往深处走，或者等她精力足一点再出门。",
                  effect: "",
                },
          );
        grid.append(card);
      }
      scroll.append(grid);
    }
  }

  // ── 炼金锅：选配方 → 投料 → 炼制 ──────────────────────
  // 用户 m02040：这一页只负责「挑配方」，投料改到弹出的层里做。
  // 以前投料区塞在同一页，配方一多就把「会做的配方」挤出屏幕；
  // 金币/行情/分类也跟配方一起滚，翻到三阶就不知道自己在哪个分类了。
  function cauldron(w: any) {
    const known: any[] = w.workshop.recipes.filter((r: any) => r.known);

    // 钉住区：金币 + 「开始炼制」+ 行情 + 分类标签 + 张数
    const fixed = el("div", "", "cauldron-fixed");
    const top = el("div", "", "cauldron-top");
    top.append(goldLine(w));
    const startBtn = el(
      "button",
      recipeId ? "开始炼制" : "先选配方",
      "gear-pick-btn",
    ) as HTMLButtonElement;
    startBtn.type = "button";
    startBtn.disabled = !recipeId;
    startBtn.title = recipeId ? "挑素材，开火" : "先在下面点一张配方";
    startBtn.onclick = () => {
      if (!recipeId) return;
      picked = [];
      precPicked = [];
      componentPicked = {};
      batch = 1;
      brewOpen = true;
      refresh();
    };
    top.append(startBtn);
    fixed.append(top);
    const mline = marketLine(w);
    if (mline) fixed.append(mline);
    fixed.append(section("会做的配方"));

    // 旅社的锅（用户 m03131「旅社可以炼金」「只能练成当前旅途中的材料」）：
    // 把这条规矩写在锅上，不然她会以为箱子里的存货也能烧。
    if (innMode) {
      fixed.append(
        el(
          "p",
          "这是旅社的锅 —— 只烧这趟路上采回来的料，箱子里的存货不动。",
          "subtle inn-pot-hint",
        ),
      );
    }

    // 分类筛选（用户 m02040「按照类型，等级排序和筛选，类似配方那种」）
    // 2026-11-19 用户 m02553 第 1 条：页签按 `cat` 分（工具已从装备拆出来），
    // 行情系数仍按 `category` 查 —— 两者不是一回事。
    const cats: string[] = [];
    for (const r of known) {
      const c = catOf(r);
      if (c && !cats.includes(c)) cats.push(c);
    }
    // 固定顺序：药水 → 食物 → 材料 → 卷轴 → 装备 → 工具 → 小物，别的塞后面
    // （服务端 catOf 会把 potion 再拆成 food / ink，见 workshop.mjs 的 FOOD_RECIPES）
    cats.sort((a, b) => {
      const order = ["potion", "food", "ink", "scroll", "gear", "tool", "curio", "skill"];
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    if (cats.length) {
      // 和配方架同一条：页签 disappear 了就别停在空页上
      if (cauldronTab && !cats.includes(cauldronTab)) cauldronTab = "";
      fixed.append(
        tabs(
          ["", ...cats],
          (c) => (c ? CATEGORY[c] || c : "全部"),
          cauldronTab,
          (c) => {
            cauldronTab = c;
            const host = scrollHost();
            if (host) host.scrollTop = 0;
            refresh();
          },
        ),
      );
    }
    const shown = cauldronTab
      ? known.filter((r: any) => catOf(r) === cauldronTab)
      : known;
    fixed.append(el("p", `这一类 ${shown.length} 张。`, "subtle"));
    body.append(fixed);

    // 滚动区：配方卡，按 1/2/3 阶分组
    const scroll = el("div", "", "cauldron-scroll");
    const rateOf = (category: string) => {
      const row = (w.workshop.market?.rows || []).find(
        (r: any) => r.category === category,
      );
      return row ? row.rate : 0;
    };
    // 大锅这边也照着配方架的「阶 × 品类」分组来（用户 m10611 说的是配方架，
    // 但两页长得一样，只改一边会显得一边乱一边整齐）。大锅本来就只列已学会的。
    const CAULDRON_CAT_ORDER = ["potion", "food", "ink", "scroll", "gear", "tool", "material", "special", "curio", "skill"];
    const catRankC = (c: string) => {
      const i = CAULDRON_CAT_ORDER.indexOf(c);
      return i < 0 ? 99 : i;
    };
    const groups: Array<[string, any[]]> = [];
    for (const t of TIER_ORDER) {
      const atTier = shown.filter((r: any) => (r.tier || 1) === t);
      if (!atTier.length) continue;
      const byCat = new Map<string, any[]>();
      for (const r of atTier) {
        const c = catOf(r) || "potion";
        if (!byCat.has(c)) byCat.set(c, []);
        byCat.get(c)!.push(r);
      }
      const keys = Array.from(byCat.keys()).sort((a, b) => catRankC(a) - catRankC(b));
      for (const c of keys) {
        groups.push([`${TIER_HEAD[t]} · ${CATEGORY[c] || c}`, byTierSort(byCat.get(c)!)]);
      }
    }
    if (!groups.length) {
      scroll.append(el("p", "这一类还没有会做的配方。", "subtle"));
    }
    for (const [head, list] of groups) {
      scroll.append(el("p", `${head} · ${list.length} 张`, "subtle"));
      const grid = el("div", "", "item-grid");
      for (const r of list) {
        const card = el("button", "", "item-card") as HTMLButtonElement;
        card.type = "button";
        card.setAttribute("aria-pressed", String(r.id === recipeId));
        paintTier(card, r.tier);
        card.append(
          image(r.icon, r.label),
          el("span", r.label),
          kindTag(catOf(r), CATEGORY[catOf(r)] || "配方"),
        );
        appendTier(card, r.tier);
        // 分步合成（任务包 10）：赋色版必须先用素坯，卡上先说明白，
        // 免得点进投料层才发现「还差 1 件素坯」。
        if (r.precursor) {
          card.append(el("em", "需先炼素坯", "market-tag cold"));
        }
        const rate = rateOf(r.category);
        if (rate)
          card.append(
            el(
              "em",
              (rate > 0 ? "抢手 +" : "滞销 ") + rate + "%",
              "market-tag" + (rate > 0 ? "" : " cold"),
            ),
          );
        card.onclick = () => {
          recipeId = r.id;
          picked = [];
          precPicked = [];
      componentPicked = {};
          componentPicked = {};
          detail = {
            label: r.label,
            icon: r.icon,
            meta:
              (CATEGORY[catOf(r)] || "") +
              " · " +
              (TIER_HEAD[r.tier || 1] || "") +
              " · 值 " +
              r.base,
            effect: r.effectText || "",
            desc: r.desc || "",
          };
          refresh();
        };
        grid.append(card);
      }
      scroll.append(grid);
    }
    body.append(scroll);

    if (brewOpen) {
      const recipe = known.find((r: any) => r.id === recipeId);
      if (recipe) body.append(brewLayer(w, recipe));
    }
  }

  // 投料层（用户 m02040 第 3 条）：选好配方点「开始炼制」才弹这一层。
  // 层挂在 #panelBody 里而不是 dialog 上 —— 右边简介栏要一直露着，
  // 点素材时能立刻看到它的说明（用户 m02040「点击素材右边要能看到说明」）。
  function brewLayer(w: any, recipe: any) {
    const layer = el("div", "", "brew-picker");
    layer.onclick = (e) => {
      if (e.target === layer) {
        brewOpen = false;
        refresh();
      }
    };
    const panel = el("div", "", "brew-picker-panel");
    const head = el("div", "", "brew-picker-head");
    head.append(el("h3", `投料 · ${recipe.label}`));
    const close = el("button", "关闭") as HTMLButtonElement;
    close.type = "button";
    close.onclick = () => {
      brewOpen = false;
      refresh();
    };
    head.append(close);
    panel.append(head);

    const need = recipe.slots.reduce((a: number, [, n]: any) => a + n, 0);
    const counts = new Map<string, number>();
    for (const id of picked) counts.set(id, (counts.get(id) || 0) + 1);

    // 一次炼几份：投料还是按「一份」放，份数由这里乘上去
    const batchRow = el("div", "", "slot-row");
    batchRow.append(el("span", "一次做", "slot-name"));
    const batchBody = el("div", "", "slot-body batch-body");
    for (let n = 1; n <= BATCH_MAX; n++) {
      const chip = el("button", String(n), "batch-chip") as HTMLButtonElement;
      chip.type = "button";
      chip.setAttribute("aria-pressed", String(n === batch));
      const short = picked.some(
        (id) =>
          (w.workshop.materials.find((x: any) => x.id === id)?.count || 0) < n,
      );
      if (short) chip.disabled = true;
      chip.onclick = () => {
        batch = n;
        refresh();
      };
      batchBody.append(chip);
    }
    batchBody.append(el("small", batch > 1 ? `素材按 ${batch} 份扣` : "一份一份来"));
    batchRow.append(batchBody);
    panel.append(batchRow);

    // 按槽位统计：投料必须按槽位走，不能两个槽都塞同一样东西。
    const slots: { want: string; n: number; got: number; ids: string[] }[] =
      recipe.slots.map(([want, n]: any) => ({ want, n, got: 0, ids: [] }));
    for (const id of picked) {
      const m = w.workshop.materials.find((x: any) => x.id === id);
      if (!m) continue;
      const slot = slots.find((s) => s.got < s.n && satisfies(m, s.want));
      if (!slot) continue;
      slot.got++;
      slot.ids.push(id);
    }
    const openSlot = slots.find((s) => s.got < s.n) || null;

    const slotBox = el("div", "", "brew-slots");
    for (const slot of slots) {
      const row = el("div", "", "slot-row");
      // 2026-11-24：槽位写成具体素材 id 时（魔女武器要永冻之心/龙心石），
      // 直接念 `want` 会显示成「ice4」「dragon4」。后端给了 wantLabel，
      // 标签（草/水/矿）没有中文名，就用 want 本身。
      const rowInfo = (recipe.slotInfo || []).find(
        (x: any) => x.want === slot.want,
      );
      row.append(el("span", rowInfo?.wantLabel || slot.want, "slot-name"));
      const bodyEl = el("div", "", "slot-body");
      bodyEl.append(el("span", `${slot.got} / ${slot.n}`, "slot-count"));
      // 2026-11-19（鱼鱼抱怨「柜子里明明有兽奶5份、野苹果4个，它还显示缺」）：
      // 这个「0 / 1」是**这一锅已经选了几件**，不是箱里有没有 —— 但她和群友都读成了「缺」。
      // 后端 slotInfo 已经算了每槽实际能凑出几件（have），这里直接标出来，
      // 免得「箱里有货」和「还没选」混成同一句话。
      const info = (recipe.slotInfo || []).find(
        (x: any) => x.want === slot.want,
      );
      const stock = Number(info?.have) || 0;
      const need = Number(slot.n) || 1;
      if (stock >= need) {
        bodyEl.append(el("small", `箱里有 ${stock}`, "slot-stock"));
      } else if (stock > 0) {
        bodyEl.append(el("small", `箱里只够 ${stock}`, "slot-stock warn"));
      } else {
        bodyEl.append(el("small", "箱里没有", "slot-stock warn"));
      }
      // 用户 m02038：数量右边要放「已经选中的素材图」，不是可选素材。
      for (const id of slot.ids) {
        const m = w.workshop.materials.find((x: any) => x.id === id);
        const chip = el("button", "", "slot-pick filled") as HTMLButtonElement;
        chip.type = "button";
        chip.title = `${m?.label || id}｜点一下拿回来`;
        chip.append(image(m?.icon || "", m?.label || ""));
        chip.onclick = () => {
          const at = picked.indexOf(id);
          if (at >= 0) picked.splice(at, 1);
          refresh();
        };
        bodyEl.append(chip);
      }
      row.append(bodyEl);
      slotBox.append(row);
    }
    panel.append(slotBox);

    // ── 素坯前置（任务包 10）────────────────────────────
    // 77 条赋色版（四叶草·玛瑙/琥珀/…）以前可以直接凭空炼出来，素坯纯摆设。
    // 现在要先有一件炼好的素坯，且必须是她自己点选的那一件（后端按 uid 扣）。
    // 一次做 N 份就要 N 件，所以这里跟着 batch 一起校验。
    const prec = recipe.precursor as
      | { recipeId: string; label: string; need: number }
      | null;
    if (prec) {
      // 份数改小了以后，多选出来的素坯要跟着退掉，不然按钮算了 N 件实际只扣 1 件。
      if (precPicked.length > batch) precPicked = precPicked.slice(0, batch);
      const stock: any[] = recipe.precursorStock || [];
      const precRow = el("div", "", "slot-row");
      precRow.append(el("span", "先投素坯", "slot-name"));
      const precBody = el("div", "", "slot-body");
      const usable = stock.filter((g: any) => !g.equipped);
      precBody.append(
        el("span", `${precPicked.length} / ${batch}`, "slot-count"),
      );
      if (!usable.length) {
        precBody.append(
          el(
            "small",
            `箱子里没有「${prec.label}」了，先去炼一件再回来赋色。`,
            "subtle warn-line",
          ),
        );
      } else {
        const grid = el("div", "", "material-grid");
        for (const g of usable) {
          const on = precPicked.includes(g.uid);
          const chip = el(
            "button",
            "",
            on ? "material-chip is-on" : "material-chip",
          ) as HTMLButtonElement;
          chip.type = "button";
          chip.title = `${g.label}｜${g.qualityLabel} ${g.score} 分${
            on ? "｜点一下拿回来" : ""
          }`;
          chip.append(image(`/assets/good-${g.recipeId}.webp`, g.label));
          chip.append(el("small", g.qualityLabel || "素坯"));
          chip.append(el("span", String(g.score), "chip-count"));
          chip.onclick = () => {
            const at = precPicked.indexOf(g.uid);
            if (at >= 0) precPicked.splice(at, 1);
            else if (precPicked.length < batch) precPicked.push(g.uid);
            refresh();
          };
          grid.append(chip);
        }
        precBody.append(grid);
      }
      precRow.append(precBody);
      panel.append(precRow);
    }

    // 主体、握柄、宝石/墨水必须逐件选择；部件不再混作普通素材。
    const componentSlots: any[] = recipe.components || [];
    let componentShort = 0;
    for (const [index, slot] of componentSlots.entries()) {
      const key = `${index}:${slot.recipeId || slot.color}`;
      const selected = componentPicked[key] || (componentPicked[key] = []);
      const limit = Number(slot.count || 1) * batch;
      if (selected.length > limit) selected.splice(limit);
      componentShort += Math.max(0, limit - selected.length);
      const row = el("div", "", "slot-row component-slot");
      row.append(el("span", slot.label || "部件", "slot-name"));
      const box = el("div", "", "slot-body");
      box.append(el("span", `${selected.length} / ${limit}`, "slot-count"));
      const grid = el("div", "", "material-grid");
      for (const g of slot.stock || []) {
        const on = selected.includes(g.uid);
        const chip = el("button", "", on ? "material-chip is-on" : "material-chip") as HTMLButtonElement;
        chip.type = "button";
        chip.title = `${g.label}｜${g.qualityLabel || "部件"} ${g.score} 分`;
        chip.append(image(`/assets/good-${g.recipeId}.webp`, g.label));
        chip.append(el("small", g.label));
        chip.append(el("span", String(g.score), "chip-count"));
        chip.onclick = () => {
          const at = selected.indexOf(g.uid);
          if (at >= 0) selected.splice(at, 1);
          else if (selected.length < limit) selected.push(g.uid);
          refresh();
        };
        grid.append(chip);
      }
      box.append(grid);
      // 锭槽的提示单独写：它不是「买图纸」能解决的，得先去炼/买一块锭回来。
      if (slot.role === "ingot") {
        if (!(slot.stock || []).length)
          box.append(
            el("small", `没有${slot.label || "金属锭"}。先炼一块，或到铁匠铺的锭柜买 —— 锭不占素材栏，炼好就在箱子成品里。`, "subtle warn-line"),
          );
      } else if (!(slot.stock || []).length) {
        box.append(el("small", "没有对应部件，先按配方制作或到铁匠铺购买图纸。", "subtle warn-line"));
      }
      row.append(box);
      panel.append(row);
    }

    // 可选素材：按 1/2/3 阶分组（用户 m02038「可选素材还是按照原来的显示在下面，
    // 但是要加上 123阶的分组」）。点了先在右边看说明，同时直接放进槽位。
    const pickBox = el("div", "", "brew-picks");
    const usable = openSlot
      ? w.workshop.materials.filter(
          (m: any) =>
            (counts.get(m.id) || 0) < m.count &&
            m.count >= batch &&
            satisfies(m, openSlot.want),
        )
      : [];
    if (!openSlot) {
      pickBox.append(el("p", "素材放齐了，可以开火。", "subtle"));
    } else if (!usable.length) {
      const info = (recipe.slotInfo || []).find(
        (x: any) => x.want === openSlot.want,
      );
      const places: string[] = info?.sources || [];
      // 2026-11-19（用户 m03628 截图里鱼鱼念不完地名）：原来这里是全量 join，
      // 「水」有 61 处、「草」有 61 处，铺满一整段还是说不出「最近去哪儿」。
      // 后端现在给了 sourcesTop（本城附近优先、再按阶位由低到高）与 sourcesMore。
      const top: string[] = info?.sourcesTop || [];
      const more = Number(info?.sourcesMore) || 0;
      // 2026-11-19 再补一层（用户 m03628 里鱼鱼卡在苔石镇买不到谷）：
      // 这个据点这一带**根本采不到**某标签时，列多少地名都是白说 ——
      // 出门会被「这一带不归这里管」拦回来。所以分开说：
      //   本带能弄到 → 直说去哪几个点
      //   本带没有   → 直说「得换据点」，别让她满城跑
      const near: string[] = info?.nearSources || [];
      const farCount = Number(info?.farCount) || 0;
      const reachable = info?.reachable !== false;
      pickBox.append(
        el("p", `箱子里没有「${openSlot.want}」这类素材了。`, "subtle warn-line"),
      );
      let hintText: string;
      if (!places.length) {
        hintText = "小卖部偶尔会上架，委托奖励和城里的随机事件也能拿到。";
      } else if (!reachable) {
        const hint = top.slice(0, 2).join("、");
        hintText = farCount
          ? `这一带采不到「${openSlot.want}」—— 得先换据点（${
              hint ? `${hint}那一带有` : "别的城才有"
            }），或者等小卖部、委托、城里随机事件。`
          : `这一带采不到「${openSlot.want}」，也说不清哪块地能出 —— 先看看小卖部和委托。`;
      } else if (near.length) {
        // 2026-12-12 鱼鱼 fb（废弃城墙没有矿）：标签槽的 where 现在按**真实产出占比**排过，
        // 写成「这一带主要出在 旧矿道口(西)(约两成)…」。有这句就用它 ——
        // 否则又退回「去哪儿弄：A、B、C」那种只给地名、看不出哪处真出料的说法。
        const typed = String(info?.where || "");
        hintText = /主要出在|这一带没有/.test(typed)
          ? typed
          : `去哪儿弄：${near.slice(0, 3).join("、")}` +
            (near.length > 3 ? `（这一带还有 ${near.length - 3} 处）` : "") +
            (farCount ? `；另 ${farCount} 处在别的城` : "");
      } else {
        hintText = top.length
          ? `去哪儿弄：${top.join("、")}${more ? `（另有 ${more} 处，图鉴里能看全）` : ""}`
          : `去哪儿弄：${places.join("、")}`;
      }
      pickBox.append(el("p", hintText, "subtle"));
    } else {
      for (const [groupHead, list] of tierGroups(usable, "种")) {
        pickBox.append(el("p", groupHead, "subtle"));
        const grid = el("div", "", "material-grid");
        for (const m of list) {
          const chip = el("button", "", "material-chip") as HTMLButtonElement;
          chip.type = "button";
          // 2026-11-19 用户 m02553 第 2 条「材料没有显示等级边框」：
          // 投料候选卡原来只有一根米色描边，几阶全靠上面那行「C 一阶 · 5 种」的分组标题，
          // 翻起来就看不出哪张是三阶料。这里跟物品卡用同一套六色（paintTier 只写
          // data-tier，颜色在 style.css 的 .material-chip[data-tier] 里）。
          paintTier(chip, m.tier);
          // 用户 m03963：「炼金这边材料加一个角标显示数量」——
          // 以前只有在 title 里悬停才看得到「余 N」，触屏根本看不到。
          const left = (m.count || 0) - (counts.get(m.id) || 0);
          chip.title = `${m.label}｜余 ${left}`;
          chip.append(image(m.icon, m.label), el("small", m.label));
          chip.append(el("span", String(left), "chip-count"));
          chip.onclick = () => {
            if (picked.length >= need) return;
            detail = matDetail(m);
            picked.push(m.id);
            refresh();
          };
          grid.append(chip);
        }
        pickBox.append(grid);
      }
    }
    panel.append(pickBox);

    // 2026-11-19 用户 m02553 第 3 条：四叶草只剩素坯一张配方，颜色靠投料现算。
    // 不告诉她「这么投会出哪个颜色」，她会以为配方被砍了 77 张。
    if (/^clover_(staff|mace|wand|orb|sword|bow|scythe|axe|rapier|katana|shield)$/.test(recipe.id)) {
      const tint = cloverTintOf(picked, w.workshop.materials);
      const tip = tint
        ? `这么投会出「${CLOVER_TINT_LABEL[tint.color]}」那一版（${tint.tag}属性料 ${tint.n} 件）。`
        : `还没定色 —— 投进 2 件以上同属性的料（火/土/水/木/晶/光/酸）就出对应颜色的那一版，只投草料就还是素坯。`;
      panel.append(el("p", tip, "subtle brew-tint"));
    }

    const foot = el("div", "", "brew-foot");
    // 2026-12-28 v2：飞艇部件投料量拉到 50~65 份一锅，逐个点太费手 —— 给一颗「一键投满」：
    // 主料槽先用阶位最高的料（过阶位闸），其余槽从低阶往高处补，不动已经手动选好的部分。
    const autoFill = el("button", "一键投满", "") as HTMLButtonElement;
    autoFill.type = "button";
    autoFill.disabled = picked.length >= need;
    autoFill.onclick = () => {
      const matList: any[] = w.workshop.materials || [];
      const left = new Map<string, number>();
      for (const m of matList) left.set(m.id, Number(m.count) || 0);
      for (const id of picked) left.set(id, (left.get(id) || 0) - 1);
      const main = recipe.mainPick || null;
      const needTier = Number(recipe.mainNeedTier) || 1;
      for (const slot of slots) {
        while (slot.got < slot.n) {
          const cand = matList
            .filter((m: any) => (left.get(m.id) || 0) > 0 && satisfies(m, slot.want))
            .sort((a: any, b: any) => {
              const am = main && main.want === slot.want && needTier > 1;
              const at = Number(a.tier) || 1;
              const bt = Number(b.tier) || 1;
              return am ? bt - at : at - bt;
            });
          const pick = cand[0];
          if (!pick) break;
          picked.push(pick.id);
          left.set(pick.id, (left.get(pick.id) || 0) - 1);
          slot.got++;
        }
      }
      refresh();
    };
    foot.append(autoFill);
    // 素材齐了还不够：赋色版要有素坯（一次做 N 份就要 N 件），
    // 否则按钮点亮了后端还是会拒，玩家白高兴一场。
    const precShort = prec ? Math.max(0, batch - precPicked.length) : 0;
    // 2026-12-23 用户 m03367：主料阶位门槛 —— 主料（数量最多的标签槽）里至少要有一件
    // ≥ 配方阶的料。这个要跟服务端 pickTierProblem 同一口径，不然按钮点亮了开火才被拒。
    const mainPick = recipe.mainPick || null;
    let mainTierOk = true;
    if (mainPick && (recipe.mainNeedTier || 1) > 1) {
      mainTierOk = picked.some((id: string) => {
        const m = w.workshop.materials.find((x: any) => x.id === id);
        return (
          !!m &&
          Array.isArray(m.tags) &&
          m.tags.includes(mainPick.want) &&
          (Number(m.tier) || 1) >= recipe.mainNeedTier
        );
      });
    }
    const brew = el(
      "button",
      picked.length !== need
        ? `还差 ${need - picked.length} 份素材`
        : !mainTierOk
          ? `主料要 ${recipe.mainNeedTier} 阶以上`
        : precShort > 0
          ? `还差 ${precShort} 件素坯`
          : componentShort > 0
            ? `还差 ${componentShort} 件部件`
            : "开火炼制",
      "primary",
    ) as HTMLButtonElement;
    brew.type = "button";
    brew.disabled = picked.length !== need || !mainTierOk || precShort > 0 || componentShort > 0;
    brew.onclick = async () => {
      const asked = batch;
      const before = (world().workshop.fails || []).length;
      const beforeUids = new Set(
        (world().workshop.goods || []).map((g: any) => g.uid),
      );
      const ok = await command(
        "alchemy_brew",
        {
          recipeId: recipe.id,
          picked,
          count: batch,
          atInn: innMode,
          ...(prec ? { precursorUids: precPicked.slice(0, batch) } : {}),
          componentUids: componentSlots.flatMap((slot: any, index: number) => componentPicked[`${index}:${slot.recipeId || slot.color}`] || []),
        },
        brew,
      );
      if (!ok) return;
      const w2 = world();
      const after = (w2.workshop.fails || []).length;
      const blew = after - before;
      // 刚出炉的那几件：拿 uid 差集捞出来，带上 icon / qualityLabel / effectText
      const fresh = (w2.workshop.goods || []).filter(
        (g: any) => !beforeUids.has(g.uid),
      );
      picked = [];
      precPicked = [];
      componentPicked = {};
      batch = 1;
      brewOpen = false;
      refresh();
      // 面板是 modal，会把工房整个盖住 —— 不论成败都先收面板再播（用户 m21539）
      const dialog = document.getElementById("panel") as HTMLDialogElement | null;
      if (dialog?.open) dialog.close();
      if (!blew) {
        notice(
          asked > 1 ? `炼好 ${asked} 份，成品在展示架上。` : "炼好了，成品在展示架上。",
        );
        brewResult(fresh, 0);
        return;
      }
      notice(
        blew > 1
          ? `连炸了 ${blew} 锅，锅底灰都黑了。`
          : "锅底炸了一下，出来一件不明产物。",
      );
      explode();
      // 炸锅也要告诉她「出来的到底是什么」，别只留一句 toast
      brewResult(fresh, blew);
    };
    foot.append(brew);
    panel.append(foot);
    layer.append(panel);
    return layer;
  }

  // ── 配方架：学新配方 + 今日委托 ───────────────────────
  // 分类标签条：点哪个就只留那一类（用户 m00476 第 6 条）。
  // 传空字符串 = 全部。返回当前选中项，调用方自己过滤。
  function tabs<K extends string>(
    all: K[],
    labelOf: (key: K) => string,
    current: K,
    pick: (key: K) => void,
  ) {
    const bar = el("div", "", "tab-bar");
    for (const key of all) {
      const chip = el("button", labelOf(key), "tab-chip") as HTMLButtonElement;
      chip.type = "button";
      chip.setAttribute("aria-pressed", String(key === current));
      chip.onclick = () => pick(key);
      bar.append(chip);
    }
    return bar;
  }

  function drugshelf(w: any) {
    // 用户 m09659「右边简介栏固定，上部固定，下面物品页面滚动」：
    // 金币 / 「全部配方」/ 分类标签 / 「这一类 N 张」这几行钉在正文顶上，
    // 只有下面的卡片区跟着滚 —— 否则翻到三阶的时候连自己在哪个分类都看不见了。
    const head = el("div", "", "shelf-head");
    // 用户 m03217「配方架不需要金币，因为这边已经不能购买」+ m03232 红框
    // （圈住的就是「金币 / 今日委托还剩 N 单 / 学会的配方越多…」这一整块）：
    // 配方架不再是买东西的地方，金币和委托提醒都撤掉，只留「找配方」这一件事。
    // 委托本身还在，去冒险者公会看 —— 那边的委托面板没动。
    head.append(section("全部配方"));
    // 用户 m00476 第 6 条：配方按品类分标签，不用在几十张里翻。
    // 2026-11-19 用户 m02553 第 1 条「装备和工具类型分开」：页签按 `cat` 分
    // （工具从装备里拆出来单列一档），筛选也按 `cat`。
    const all = w.workshop.recipes as any[];
    // 2026-11-23 用户 m10611「没有学会的不要显示」：页签也只列「有已学会配方」的品类 ——
    // 否则会出现「材料」这种点进去 0 张的空页签（墨水一张都还没学会）。
    const knownList = all.filter((r) => r.known);
    const cats: string[] = [];
    for (const r of knownList) {
      const c = catOf(r);
      if (c && !cats.includes(c)) cats.push(c);
    }
    cats.sort((a, b) => {
      const order = ["potion", "food", "ink", "scroll", "gear", "tool", "material", "special", "curio", "skill"];
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    // 选中的页签可能因为「没学会」而整类消失（比如「材料」全是墨水）；
    // 这时退回「全部」，否则会停在 0 张的空页上找不着东西。
    // 必须在 tabs() 之前判 —— 它是照 recipeTab 画选中态的。
    if (recipeTab && !cats.includes(recipeTab)) recipeTab = "";
    head.append(
      tabs(
        ["", ...cats],
        (c) => (c ? CATEGORY[c] || c : "全部"),
        recipeTab,
        (c) => {
          recipeTab = c;
          refresh();
        },
      ),
    );
    // 2026-11-23 用户 m10611：「没有学会的不要显示」——
    // 配方架从「看看世上有什么配方」改成「我手上这些怎么做」，没学会的不再占格子。
    // （想查全量的去图鉴的成品页 / DIY 页，那两页本来就是清单。）
    const inTab = recipeTab ? all.filter((r) => catOf(r) === recipeTab) : all;
    const shown = inTab.filter((r) => r.known);
    head.append(el("p", `这一类 ${shown.length} 张。`, "subtle"));
    // 用户 m02274「右边简介栏固定显示，左边上部固定不滚动，下面内容滚动」：
    // 和装备页 / 炼金大锅同一套 —— sticky 只钉「贴在滚动容器顶上」，滚动条还是从
    // 顶栏底下开始；要让它真的不滚，得把 #panelBody 变成 flex 列（shelf-mode），
    // 上半 flex:none、下半 flex:1 + overflow-y:auto。
    const fixed = el("div", "", "shelf-fixed");
    fixed.append(head);
    body.append(fixed);
    // 2026-11-23 用户 m10611：「如果是全部，现在就一阶/二阶，改就 一阶·药水 一阶·装备，
    // 这样分一下不然很乱」。⇒ 组标题从「一阶」升级成「一阶 · 药水」这样的「阶 × 品类」，
    // 同一阶里先药水再装备，全选时不再把五花八门的东西混在一格网格里。
    // 选了某个品类页签的时候品类是唯一的，标题自然退化成「一阶 · 药水」，不用分支。
    // 同一阶内的品类顺序：药水 → 食物 → 材料 → 卷轴 → 装备 → 工具 → 小物。
    // 和上面那排页签的排序是同一个口径（那排是 cats.sort 里写死的 order 数组，
    // 这里不能复用 CAT_ORDER —— 那个常量是技能树的分类，不是配方品类）。
    const SHELF_CAT_ORDER = ["potion", "food", "ink", "scroll", "gear", "tool", "material", "special", "curio", "skill"];
    const catRank = (c: string) => {
      const i = SHELF_CAT_ORDER.indexOf(c);
      return i < 0 ? 99 : i;
    };
    const groups: Array<[string, any[]]> = [];
    for (const t of TIER_ORDER) {
      const atTier = shown.filter((r) => (r.tier || 1) === t);
      if (!atTier.length) continue;
      const byCat = new Map<string, any[]>();
      for (const r of atTier) {
        const c = catOf(r) || "potion";
        if (!byCat.has(c)) byCat.set(c, []);
        byCat.get(c)!.push(r);
      }
      const keys = Array.from(byCat.keys()).sort((a, b) => catRank(a) - catRank(b));
      for (const c of keys) {
        groups.push([`${TIER_HEAD[t]} · ${CATEGORY[c] || c}`, byTierSort(byCat.get(c)!)]);
      }
    }
    const gridHost: HTMLElement[] = [];
    for (const [head, list] of groups) {
      if (head) gridHost.push(el("p", `${head} · ${list.length} 张`, "subtle"));
      const grid = el("div", "", "item-grid");
      for (const r of list) {
        const card = el("button", "", "item-card") as HTMLButtonElement;
        card.type = "button";
        paintTier(card, r.tier);
        // 不能真 disabled —— disabled 的按钮收不到点击，就看不到简介了。
        // 改成「变淡但能点」，点下去先看简介，再决定要不要学。
        const affordable = r.known || w.workshop.gold >= r.cost;
        if (!affordable) card.classList.add("unaffordable");
        // 等级不够的整张压暗（用户 m02685：10 级以下只能学一阶）
        if (r.lockedTier && !r.known) card.classList.add("tier-locked");
        // 用户 m03043 第③条：卡片三行制 —— 图标 / 名称 / 类型彩色标签。
        // 原来第三行是「药水 · 已学会」这种灰小字，现在拆开：
        // 「已学会」交给图标明暗（.is-known 压暗），类型单独一颗彩色胶囊。
        card.append(
          image(r.icon, r.label),
          el("span", r.label),
          kindTag(catOf(r), CATEGORY[catOf(r)] || "配方"),
        );
        if (r.known) card.classList.add("is-known");
        // 用户 m03043 第①条：边框六色已经说明几阶了，「C 一阶」这行标签撤掉，
        // 只留「需要 Lv.X」——那个是门槛，边框说不了。
        appendTier(card, r.tier, r.lockedTier && !r.known ? r.tierMinLevel : null);
        const recipeDetail = {
          label: r.label,
          icon: r.icon,
          // 用户 m03043 第⑤条：「在说明标识已学会/未学会就行了」——
          // 卡上用图标明暗表达，简介条里再补一句明确的文字。
          // 2026-11-20 用户 m09555：「不要把说明挤在一起，换行显示更加清晰」
          // ⇒ 原来那一串「药水 · C 一阶 · 值 28 · 已学会」拆成逐行键值。
          meta: "",
          rows: [
            // 品类要读服务端算好的 `cat`（catOf 会把 potion 再拆成 food / ink），
            // 直接读 raw `category` 的话「肉羹」永远显示成「药水」。
            { k: "品类", v: CATEGORY[r.cat || r.category] || r.cat || r.category || "" },
            { k: "阶位", v: r.tierLabel || "" },
            { k: "价值", v: "值 " + r.base },
            { k: "状态", v: r.known ? "已学会" : "未学会" },
          ],
          effect: r.effectText || "",
          desc: r.desc || "",
          // 用户 m03043 第②条：获取方式挪到右侧简介条（卡上不再占一行）。
          // 用户 m03043 第④条：既然要「去店里买」，就不能在这边直接买 ——
          // 所以这里只写去哪儿拿，不摆价格、不摆「学这张」按钮。
          source: sourceHintOf(r),
          share: { kind: "recipe" as const, id: r.id },
        };
        if (!r.known) {
          // 用户 m03043 第④条 + m03217：「配方架不需要金币，因为这边已经不能购买」。
          // 原来点开是「学这张 · 464 金币」直接扣钱学，现在改成一句指路，
          // 按钮只负责把话说明白，点了不花一分钱。
          // 2026-12-01 用户 m04241：指路文案为空时干脆不摆那颗按钮
          // （以前会摆一颗写着「这张暂时没处去拿」的空话按钮）。
          const hintText = r.lockedTier && r.source !== "talent"
            ? `要${r.tierLabel}炼金等级才学得动`
            : sourceActionText(r);
          card.onclick = () =>
            showDetail(
              hintText
                ? {
                    ...recipeDetail,
                    action: { text: hintText, run: async () => false },
                  }
                : recipeDetail,
            );
        } else {
          card.onclick = () => showDetail(recipeDetail);
        }
        grid.append(card);
      }
      gridHost.push(grid);
    }
    const scroll = el("div", "", "shelf-scroll");
    scroll.append(...gridHost);
    body.append(scroll);
  }

  // ── 展示架：只摆着看 ────────────────────────────────
  // 卖东西搬到冒险者工会了（用户 m05818：上架功能移到工会、直接售卖），
  // 这里不再有定价/上架/卖出按钮，只把做出来的东西按品质摆一排。
  function display(w: any) {
    body.append(goldLine(w));
    const mline = marketLine(w);
    if (mline) body.append(mline);
    // 2026-11-09 用户 m02865：穿在身上的不摆出来（它们是「在用的」，不是「库存」）。
    const allGoods: any[] = w.workshop.goods || [];
    const goods = allGoods.filter((g: any) => !g.equipped);
    const wornCount = allGoods.length - goods.length;

    body.append(
      el("p", "架上摆着做出来的东西。要卖的话，去冒险者工会找前台。", "subtle"),
    );
    body.append(section(`成品库 · ${goods.length} 件`));
    if (wornCount)
      body.append(el("p", `另有 ${wornCount} 件正穿着，去装备配置里换。`, "subtle"));
    if (!goods.length) {
      body.append(el("p", "还没有成品。先去炼金锅做一件。", "subtle"));
    } else {
      const grid = el("div", "", "item-grid");
      for (const g of goods) {
        const card = el("div", "", "item-card" + (g.quality === "fail" ? " fail-card" : ""));
        paintTier(card, g.tier);
        card.append(image(g.icon, g.label), el("span", g.label));
        card.append(
          el(
            "small",
            g.quality === "fail"
              ? `分 ${g.score} · 不明产物`
              : `${g.qualityLabel} · 值 ${g.value}`,
          ),
        );
        if (g.price != null) {
          const tag = el("em", "已上架 ¥" + g.price, "market-tag");
          card.append(tag);
        } else if (g.noSell) {
          // 2026-12-03：任务/成就专属件，卡片上直接点明不能卖。
          card.append(el("em", "不可出售", "market-tag"));
        }
        card.onclick = () =>
          showDetail({
            label: g.label,
            icon: g.icon,
            // 2026-11-20 用户 m09555：逐行显示。
            meta: "",
            rows: [
              { k: "品质", v: g.qualityLabel || "" },
              { k: "分数", v: String(g.score) },
              { k: "价值", v: "值 " + g.value },
              // 2026-12-03：任务/成就专属件不能卖，直接写在这儿，别等玩家到柜台才发现。
              ...(g.noSell ? [{ k: "出售", v: `不可出售（${g.noSell}）` }] : []),
            ],
            effect: g.effectText || "",
            desc: g.desc || "",
            share: { kind: "good" as const, id: g.uid },
          });
        grid.append(card);
      }
      body.append(grid);
    }

    // 最近卖出记录（不管是货架卖的还是工会直接卖的，都记在这儿）
    const sales: any[] = w.workshop.sales || [];
    if (sales.length) {
      body.append(section("最近卖出"));
      for (const s of sales.slice(0, 8)) {
        const row = el("div", "", "sale-row");
        row.append(el("span", s.label), el("span", "+" + s.price + " 金币"));
        body.append(row);
      }
    }
    splitPanelScroll(body, ".gold-line, .market-line, p.subtle, .panel-section");
  }

  // 顶上那颗「装备 / 工具」切换（2026-11-17 m03116 第 2 条）。
  // 用 tab-chip 那套样式，跟别处的胶囊一致。
  function gearModeSwitch() {
    const bar = el("div", "", "tab-bar gear-mode-switch");
    const mk = (key: string, label: string) => {
      const b = el("button", label, "tab-chip") as HTMLButtonElement;
      b.type = "button";
      b.setAttribute("aria-pressed", String(gearMode === key));
      b.onclick = () => {
        gearMode = key;
        refresh();
      };
      return b;
    };
    // 2026-11-18 用户 m06394：「另外在工具栏外再加个技能页签切换，然后显示目前可以用的技能」
    // ⇒ 第三颗「技能」。装备页底下本来就有个技能栏，这里把它提成独立一页
    //   （底部那段还在，只是技能页能整屏看、带分类筛选和「现在放不放得出来」）。
    bar.append(mk("gear", "装备"), mk("tool", "工具"), mk("skill", "技能"));
    return bar;
  }

  // ── 技能页（用户 m06394）──────────────────────────────────────
  // 和装备页底下那段「技能栏」共用同一份数据（w.workshop.skills 里 owned 的那些），
  // 差别是这里整页给技能，能按五类筛、卡片大一号、缺装备的压暗。
  function skillKit(w: any) {
    const fixed = el("div", "", "gear-fixed");
    const top = el("div", "", "gear-top");
    top.append(goldLine(w));
    top.append(gearModeSwitch());
    fixed.append(top);
    body.append(fixed);
    const scroll = el("div", "", "gear-scroll");
    skillBlock(w, scroll, "已学会的技能");
    body.append(scroll);
    splitPanelScroll(body, ".gold-line, .tab-bar, .gear-sub-head, p.subtle");
  }

  // 技能清单本体。host 是要往里塞的容器，title 是标题行文案。
  function skillBlock(w: any, host: HTMLElement, title: string) {
    // 技能栏：装备自带的临时技能 + 永久学会的技能。
    // 2026-11-13 用户 m00440 之后 `workshop.skills` 变成了「全部 36 个 + owned 标记」，
    // 这一页只该列「现在真能用的」，所以先按 owned 过滤一遍。
    // 想看成套的已学/未学全表，去菜单的「技能」页。
    const all: any[] = w.workshop.skills || [];
    // 「现在能用的」= 花点点亮学到的（owned）+ 身上那件装备自带的（source === "gear"）。
    // 用户 m06394 要的就是「目前可以用的技能」，装备临时给的那几招也算能用，
    // 漏掉它们会出现「身上带着法杖、技能页却空着」这种看着像坏了的画面。
    const skills: any[] = all.filter(
      (s: any) => s.owned || s.source === "gear" || s.source === "set",
    );
    // 用户 m02001：分类口径统一成五类（战斗/元素/生命/星空/炼金），
    // 不再按 cat 的七个小类分 —— 那看起来就是「全部分类」。
    const CAT_ORDER = ["combat", "element", "life", "star", "alchemy"];
    const groups = new Map<string, any[]>();
    for (const s of skills) {
      const cat = s.group || "combat";
      if (!groups.has(cat)) groups.set(cat, []);
      groups.get(cat)!.push(s);
    }
    const skillHead = el("div", "", "gear-sub-head");
    // 「现在可以用的」= owned 且 usable !== false（手里有对应的兵器/法杖）。
    // 用户 m06394 要的是「显示目前可以用的技能」，所以标题直接报这个数，
    // 剩下放不出来的照样列在下面（压暗 + 角标），不然她会以为是 bug。
    const ready = skills.filter((s: any) => s.usable !== false).length;
    skillHead.append(
      section(
        `${title} · ${skills.length} 个（现在放得出来 ${ready} 个）`,
      ),
    );
    // 用户 m07096「不要全部分类」：这里原来挂着一颗「全部」页签。
    // 但这一页列的本来就是「现在能用的那几个」，数量很少（存档里就 1~2 个），
    // 分页反而会把它们拆到不同页里、默认只看得到第一个分类 —— 所以干脆不分页，
    // 一次全列出来、按五类各自分组。分类只作为分组小标题出现。
    host.append(skillHead);
    if (!skills.length) {
      host.append(
        el(
          "p",
          "还没学会技能。去「技能」菜单的技能树里花战斗点／炼金点点亮 —— 点亮就是永久会了；" +
            "工会小卖部也有技能书，周委托会送一个。",
          "subtle",
        ),
      );
      return;
    }
    for (const cat of CAT_ORDER) {
      const list = groups.get(cat);
      if (!list?.length) continue;
      host.append(el("p", list[0].groupLabel || cat, "subtle"));
      const sgrid = el("div", "", "item-grid");
      for (const sk of list) {
        const card = el("button", "", "item-card skill-card") as HTMLButtonElement;
        card.type = "button";
        // 用户 m13207：技能要和装备绑定 —— 手里没那件就放不出这类技能。
        // 这里不隐藏（隐藏了她会以为是 bug），只压暗 + 角标说清缺什么。
        if (sk.usable === false) card.classList.add("skill-unusable");
        // 副标题不再写 kind（铁壁这种战斗系 kind 是 life，会自相矛盾），
        // 直接说它干什么：减伤 60% / 多带一件 20%。
        if (sk.icon) card.append(image(sk.icon, sk.label));
        // 2026-11-19 用户 m01637：「技能只要显示名称，说明详情会有」——
        // 卡片上不再印效果那行（「攻击 ×1.1 ·（战技）」），效果在点开的简介条里。
        // 只留名称 + 一行「能不能用」：能满足条件的写「可以使用」，
        // 未解锁的写「需要近战武器 / 需要魔法武器」，不再说「手里没兵器」。
        // 2026-11-19 用户 m03631 图4「技能这边，加个等级颜色边框」——
        // 和装备/材料用同一套 paintTier → data-tier，六色由 CSS 给。
        paintTier(card, sk.tier);
        card.append(el("span", sk.label));
        const canUse = sk.usable !== false;
        const needLabel = skillNeedLabel(sk);
        card.append(
          el(
            "small",
            canUse ? "可以使用" : needLabel ? `需要${needLabel}` : "现在用不了",
            canUse ? "skill-ready" : "skill-need",
          ),
        );
        card.title = canUse
          ? sk.effectText || ""
          : needLabel
            ? `需要${needLabel}，手里现在没有`
            : "现在用不了";
        card.onclick = () =>
          showDetail({
            label: sk.label,
            icon: sk.icon || "",
            meta:
              `${sk.groupLabel || sk.catLabel || ""} · ${canUse ? "可以使用" : needLabel ? `需要${needLabel}` : "已学会"}`,
            effect: sk.effectText || "",
            desc: sk.desc || "",
            share: { kind: "skill" as const, id: sk.id },
          });
        sgrid.append(card);
      }
      host.append(sgrid);
    }
  }

  // ── 工具栏（用户 m03116 第 2、4 条）─────────────────────────────
  // 十格混放：露营套装 / 干粮 / 便携锅 + 采到的采集工具；
  // 下面显示「采集 / 生活 / 炼金 / 旅行」那些不出现在战斗面板上的加成，
  // 以及精力 / 心情 / 饱食度三条状态。
  function toolbarKit(w: any) {
    const fixed = el("div", "", "gear-fixed");
    const top = el("div", "", "gear-top");
    top.append(goldLine(w));
    top.append(gearModeSwitch());
    fixed.append(top);

    // 工具栏本体（用户 m02531 图2：「工具这边也要和装备栏一样，变成需要装备
    // 才能生效，然后也改成 12 格，下面的部分也不用了」）⇒ 12 个格子，装上去才算。
    fixed.append(packBlock(w));

    // 2026-11-18 用户 m02531 图4：「这边只要精力，饱食，心情」「状态加成放到
    // 属性下面」「把所有的加成都写上去，0 也加上，这样知道全部有什么属性」。
    // ⇒ 顺序改成「12 格 → 属性（全部加成，含 0）→ 状态（只有三条）」，
    //   底下那块「采集工具 · N 件」的清单整块不要了 —— 工具现在装在格子里。
    // 2026-11-19 用户 m01257：「状态放到属性上面，都放到属性，不用单独分类状态，
    //   这边显示最大值不是当前值，后面有技能或者装备可以加上限的」
    // ⇒ 取消「状态」这个独立小标题，三条并进「属性」里排最前面；
    //   并且印「当前 / 上限」而不是光印当前值 —— 以后上限能被装备撑大，这个格式才站得住。
    const eff = w.workshop.effects;
    const g = eff.gear || {};
    const signed = (v: number) => (v > 0 ? "+" : "") + v + "%";
    // 0 的时候别印成「-0%」「+0」—— 用户 m02531 只要「0 也列出来」，不是要负号。
    const cut = (v: number) => (v > 0 ? `-${v}%` : "0%");
    const plus = (v: number) => (v > 0 ? `+${v}` : "0");
    fixed.append(section("属性"));
    const bonusLine = el("div", "", "effect-list");
    // 三条身体状态（精力/饱食/心情）排最前，用「当前 / 上限」的格式。
    // 上限目前都是 100（world.mjs:107 的 clamp），写成 100 是为了以后有装备/技能
    // 能抬上限时这里不用再改结构。
    const moodNow = w.mood || {};
    const VITAL_MAX = 100;
    const statRows: [string, string][] = [
      ["精力", `${Math.round(w.energy ?? 0)} / ${VITAL_MAX}`],
      ["饱食", `${Math.round(w.hunger ?? 0)} / ${VITAL_MAX}`],
      ["心情", `${Math.round(typeof moodNow.value === "number" ? moodNow.value : 0)} / ${VITAL_MAX}`],
    ];
    for (const [k, v] of statRows) {
      const cell = el("span", "");
      cell.append(document.createTextNode(k + " : "));
      cell.append(el("strong", v));
      bonusLine.append(cell);
    }
    const tri: [string, string][] = [
      ["稀有素材", signed(eff.rare) + (g.rare ? `(${signed(g.rare)})` : "")],
      ["出行时长", signed(eff.duration) + (g.duration ? `(${signed(g.duration)})` : "")],
      ["精力消耗", cut(eff.energy) + (g.energy ? `(${cut(g.energy)})` : "")],
      ["多带一件", `${eff.extra}%` + (g.extra ? `(${g.extra}%)` : "")],
      ["炼金品质", plus(eff.bonus) + (g.bonus ? `(${plus(g.bonus)})` : "")],
      ["提灯", eff.night ? "夜里也能走" : "只能用白天"],
    ];
    for (const [k, v] of tri) {
      const cell = el("span", "");
      cell.append(document.createTextNode(k + " : "));
      cell.append(el("strong", v));
      bonusLine.append(cell);
    }
    fixed.append(bonusLine);
    fixed.classList.add("is-only");
    body.append(fixed);
    if (equipPicker) {
      const dlg = body.closest("dialog");
      const layer = equipPickerLayer(w, [], () => null);
      if (dlg) dlg.append(layer);
      else body.append(layer);
    }
  }


  // 用户 m04920：「背包功能放到装备这边 / 背包栏改成一行6列，图标重画，改成现在的风格」
  // ⇒ 原来客厅工具栏那个「背包」面板并进装备页，排成一行六格。
  // 六格正好对上「最多带六件」，一屏就能看全，不用再往下滚。
  // ── 装备配置 / 工具栏（2026-11-17 用户 m03116 第 2 条：「取消工具栏，顶部加一个
  // 工具类型和装备按钮相互切换，工具栏10格，把背包合并进去，只留炼金套装/露营套装/
  // 旅行干粮（加上配方）采集工具全部放这边」）
  // ⇒ 这两块现在是同一页的两副面孔，顶上那颗切换按钮决定看哪一副：
  //   装备：十格装备 + 战斗属性（总值 + 括号里的装备加成）+ 技能栏
  //   工具：十格工具栏（三件常备 + 采集工具成品）+ 采集/出行/炼金加成 + 精力/心情/饱食度
  function packBlock(w: any) {
    const box = el("div", "", "gear-pack");
    const packing = w.packing;
    const away = w.travel?.phase === "away" || w.travel?.phase === "camp";
    // 2026-11-18 用户 m02531 图2：「工具这边也要和装备栏一样，变成需要装备才能
    // 生效，然后也改成 12 格，下面的部分也不用了」⇒ 十二个固定格子，
    // 点空格弹「能装的」清单、点「取下」腾出来；装上去才算数（服务端还是
    // backpack_set，数据形状没变，只是界面上从「勾选」变成「占格」）。
    const cur: string[] = [...(w.backpack || [])];
    const head = el("div", "", "gear-sub-head");
    head.append(section(`工具栏 · ${cur.length} / ${PACK_MAX_CLIENT}`));
    box.append(head);
    if (away) {
      const when = new Date(w.travel.returnAt).toLocaleTimeString("zh-CN", {
        hour: "2-digit",
        minute: "2-digit",
      });
      box.append(
        el(
          "p",
          `她还在${w.travel?.destination || "外面"}，等 ${when} 回来再换。`,
          "subtle warn-line",
        ),
      );
    }

    // 能装的东西：三件常备（id 是字符串）+ 采集工具成品（按 uid）合一份。
    const recipes: any[] = w.workshop.recipes || [];
    const kindOfRecipe = (rid: string) =>
      recipes.find((r: any) => r.id === rid)?.effect?.slot;
    const goodsOf: any[] = w.workshop.goods || [];
    const catalog = new Map<string, any>();
    // 2026-11-19 用户 m01257 第 1 句「点击装备图标要能在右边显示详情」：
    // 三件常备原本 desc 是空串，点开右边只有个名字（看着像没做出来）。
    // 这三件没有配方可查，说明就写死在这里，跟「装它有什么用/什么时候需要」对齐。
    const GEAR_DESC: Record<string, string> = {
      tent: "走远路（来回 90 分钟以上那种）必须带上，不然到不了最远的那几个采集点。",
      ration: "路上吃的。单程 45 分钟往上的点会要一份干粮，没带就走不成。",
      portable_pot:
        "带着它就能在外面支锅炼金，不用等回来再炼 —— 锅只认这趟路上采到的料，储物箱里的存货它不认。",
    };
    for (const item of packing?.items || []) {
      if (!item.availableToday && !item.packed) continue;
      catalog.set(item.id, {
        id: item.id,
        label: item.label,
        icon: item.icon,
        // 2026-11-19 用户 m03631 图3「帐篷那 3 个也要做成配方，一阶的就行了，
        // 不然没有边框」⇒ 服务端 packing.items 现在带 tier（一阶），这里照抄；
        // 老存档没有 tier 字段时退回 0（不描边，仍能正常显示）。
        tier: item.tier || 0,
        desc: GEAR_DESC[item.id] || "",
        effectText: item.availableToday ? "" : "今天补给站没这份",
      });
    }
    for (const g of goodsOf) {
      if (kindOfRecipe(g.recipeId) !== "tool") continue;
      catalog.set(g.uid, {
        id: g.uid,
        label: g.label,
        icon: g.icon,
        tier: g.tier,
        desc: g.desc || "",
        effectText: g.effectText || "",
      });
    }

    const setPack = async (next: string[], btn: HTMLButtonElement) => {
      if (await command("backpack_set", { items: next, menuDay: packing?.day }, btn))
        notice("工具栏收好了。");
    };

    // 2026-11-19 用户 m01250 第 5、6 条：
    //   ⑤「工具这边，UI 和装备栏不一致格式对齐，装着才算数不要显示」
    //   ⑥「接上面的图4部分点击装备图标要能在右边显示详情」
    // ⇒ 和装备栏用同一套行结构：格子名 → 图标（点开右边详情）→ 名字 → 一律一颗「装备」按钮；
    //   删掉「装着才算数」那句，取下挪进选择层顶部。
    const grid = el("div", "", "pack-slots");
    box.append(grid);
    for (let i = 0; i < PACK_MAX_CLIENT; i += 1) {
      const uid = cur[i];
      const item = uid ? catalog.get(uid) : null;
      const row = el("div", "", "slot-row");
      row.append(el("span", `工具${i + 1}`, "slot-name"));
      if (uid) {
        const thumb = image(item?.icon || "", item?.label || "");
        thumb.className = "slot-thumb";
        paintTier(thumb, item?.tier);
        thumb.onclick = () =>
          showDetail({
            label: item?.label || "认不出来的东西",
            icon: item?.icon || "",
            meta: "",
            effect: item?.effectText || "",
            desc: item?.desc || "",
          });
        row.append(thumb);
        const info = el("div", "", "slot-body");
        info.append(el("div", item?.label || "认不出来的东西"));
        row.append(info);
      } else {
        row.append(el("span", "", "slot-thumb slot-thumb-empty"));
        const info = el("div", "", "slot-body");
        info.append(el("div", "空着"));
        row.append(info);
      }
      const avail = [...catalog.keys()].filter((k) => !cur.includes(k));
      const put = el("button", "装备") as HTMLButtonElement;
      put.type = "button";
      // 有人在外面时不能改背包（服务端也会拒），但按钮本身保留「装备」字样，
      // 免得工具栏和装备栏两处文案又不一样。
      put.disabled = away || (uid ? false : !avail.length);
      put.title = away
        ? "她还在外面，回来再换"
        : avail.length || uid
          ? ""
          : "没有能装的东西了";
      put.onclick = () => {
        packSlot = i;
        refresh();
      };
      row.append(put);
      grid.append(row);
    }

    if (packSlot >= 0 && packSlot < PACK_MAX_CLIENT) {
      const avail = [...catalog.values()].filter((x: any) => !cur.includes(x.id));
      const layer = el("div", "", "equip-picker");
      layer.onclick = (e) => {
        if (e.target === layer) {
          packSlot = -1;
          refresh();
        }
      };
      const panel = el("div", "", "equip-picker-panel");
      const ph = el("div", "", "equip-picker-head");
      ph.append(el("h3", `能装进工具${packSlot + 1}的 · ${avail.length} 件`));
      const close = el("button", "关闭") as HTMLButtonElement;
      close.type = "button";
      close.onclick = () => {
        packSlot = -1;
        refresh();
      };
      ph.append(close);
      panel.append(ph);
      // 2026-11-19 用户 m01250 第 3 条：格子里不再挂「取下」，挪到选择层顶部，
      // 跟装备页那一层保持同一副面孔（当前装着什么 + 右边取下）。
      const nowUid = cur[packSlot];
      const nowItem = nowUid ? catalog.get(nowUid) : null;
      if (nowItem) {
        const curBox = el("div", "", "equip-picker-now");
        const curThumb = image(nowItem.icon || "", nowItem.label);
        curThumb.className = "slot-thumb";
        paintTier(curThumb, nowItem.tier);
        curBox.append(curThumb);
        const curInfo = el("div", "", "equip-picker-now-body");
        curInfo.append(el("small", `工具${packSlot + 1}`, "subtle"));
        curInfo.append(el("div", nowItem.label));
        curBox.append(curInfo);
        const takeOff = el("button", "取下") as HTMLButtonElement;
        takeOff.type = "button";
        takeOff.onclick = async () => {
          packSlot = -1;
          await setPack(cur.filter((x) => x !== nowUid), takeOff);
          refresh();
        };
        curBox.append(takeOff);
        panel.append(curBox);
      }
      const list = el("div", "", "equip-picker-list");
      if (!avail.length) list.append(el("p", "没有能装的东西了。", "subtle"));
      for (const x of avail) {
        const row = el("div", "", "slot-row");
        const thumb = image(x.icon || "", x.label);
        thumb.className = "slot-thumb";
        paintTier(thumb, x.tier);
        // 用户 m01250 第 6 条：点图标右边出详情（和装备页一致）。
        thumb.onclick = () =>
          showDetail({
            label: x.label,
            icon: x.icon || "",
            meta: "",
            effect: x.effectText || "",
            desc: x.desc || "",
          });
        row.append(thumb);
        const info = el("div", "", "slot-body");
        info.append(el("div", x.label));
        if (x.effectText) info.append(el("small", x.effectText, "subtle"));
        row.append(info);
        const put = el("button", "装上") as HTMLButtonElement;
        put.type = "button";
        put.onclick = async () => {
          const at = packSlot;
          // 一格换一格：原位置先腾出来再插进去，不然 spliced 之后位置会挪。
          const next = [...cur].filter((k) => k !== x.id);
          next.splice(Math.max(0, Math.min(at, next.length)), 0, x.id);
          packSlot = -1;
          await setPack(next, put);
          refresh();
        };
        row.append(put);
        list.append(row);
      }
      panel.append(list);
      layer.append(panel);
      const dlg = body.closest("dialog");
      if (dlg) dlg.append(layer);
      else box.append(layer);
    }
    return box;
  }

  // 旅社里的「背包」（用户 m03811）：装备页在工房菜单里，人在旅社时想换包得绕一圈。
  // 复用 packBlock 那一套（同一份 packing 数据、同样六件上限），只是单独开一页。
  function packPanel(w: any) {
    body.append(
      el(
        "p",
        // 2026-11-19 用户 m01250 第 5 条：「装着才算数不要显示」——
        // 这句话在工具栏格子里删了，页头这句也一起改成不带那句的写法。
        `12 格。箱子里收好的东西点空格就能装，出门前记得看一眼。`,
        "subtle",
      ),
    );
    body.append(packBlock(w));
    splitPanelScroll(body, ".gold-line, p.subtle, .panel-section");
  }

  function gearKit(w: any) {
    // 2026-11-17 用户 m03116 第 2 条：「顶部加一个工具类型和装备按钮相互切换」
    // ⇒ 这一页顶上有两副面孔，切换按钮决定看哪一副。
    if (gearMode === "tool") {
      toolbarKit(w);
      return;
    }
    // 2026-11-18 用户 m06394：「另外在工具栏外再加个技能页签切换」
    if (gearMode === "skill") {
      skillKit(w);
      return;
    }
    // 用户 m01048：「这个UI还是太挤了，加一个装备按钮，点击弹出可以装备的物品选择，
    // 下面就不要物品栏显示了」⇒ 上半部分（金币 + 十格 + 属性条）钉住、不带物品列表；
    // 换装备点「装备」按钮弹选择层；下半部分只留技能栏（工具栏页签另说）。
    const fixed = el("div", "", "gear-fixed");
    const top = el("div", "", "gear-top");
    top.append(goldLine(w));
    top.append(gearModeSwitch());
    // 2026-11-23 用户 m11081「什么各种药剂卷，炼金物品什么的」：
    // 喝掉的增益药 / 撕开的增益卷轴挂在身上要看得见，否则「到底还在不在」只能靠猜。
    // 封着的那张法术卷轴也念出来 —— 那是一件已经算好、还没打出去的东西。
    const buffs: any[] = w.workshop.buffs || [];
    const sealed: any = w.workshop.scrollSpell;
    if (buffs.length || sealed) {
      const line = el("div", "", "buff-line");
      if (buffs.length) {
        line.append(el("span", "现在挂着：", "subtle"));
        for (const b of buffs) {
          const chip = el("span", b.label, "buff-chip");
          if (b.left) chip.append(el("small", b.left));
          line.append(chip);
        }
      }
      if (sealed) {
        line.append(el("span", "封着一张：", "subtle"));
        line.append(el("span", `${sealed.label}（进战斗先放它）`, "buff-chip sealed"));
      }
      top.append(line);
    }
    fixed.append(top);

    const goods: any[] = w.workshop.goods || [];
    const byUid = new Map(goods.map((g: any) => [g.uid, g]));
    const eff = w.workshop.effects;
    const recipeOf = (g: any) =>
      w.workshop.recipes.find((r: any) => r.id === g.recipeId);

    // 可以穿的东西：成品库里所有带 slot 的装备（已穿着的走上面九格，不在这里重复）。
    const wearable = goods.filter((g: any) => {
      if (g.equipped) return false;
      const kind = recipeOf(g)?.effect?.slot;
      return typeof kind === "string" && !!KIND_SLOTS[kind];
    });

    // 2026-11-17 用户 m03116 第 3 条把「装备」做成了每个空格上的一颗按钮，
    // 顶上这颗整页的「装备」按钮就重复了（截图里两颗并排，看着像坏了两份），
    // 所以这里不再挂 —— 想换哪一格就点哪一格。
    fixed.append(section("随身装备"));

    // 九格装备排两列（用户 m09275「装备弹窗，改成双列，下面上移」）：
    // 一列五格（主手/副手/手部/护甲/脚部），另一列四格（工具一/工具二/饰品一/饰品二）。
    const slotGrid = el("div", "", "slot-grid");
    // 2026-11-19 用户 m01250 第 2 条：「木杖显示 木杖 就行了，然后副手显示禁用，
    // 副手的装备按钮也禁用就行了」⇒ 主手是双手武器时，副手那格不写「空着」，
    // 直接写「禁用」并把按钮一起禁掉 —— 否则她会以为副手还能塞东西。
    const handIsTwo = w.workshop.grips?.hand === "two";
    for (const [slot, name] of SLOTS) {
      const uid = w.workshop.equipment[slot];
      const good = uid ? byUid.get(uid) : null;
      const locked = slot === "offhand" && handIsTwo && !good;
      const row = el("div", "", "slot-row");
      row.append(el("span", name, "slot-name"));
      const info = el("div", "", "slot-body");
      // 2026-11-19 用户 m01250 第 1 条：「装备显示名称就行了，不用显示品质，
      // 加上阶级的彩色框」⇒ 品质那行（优良/普通）整段去掉，阶位改由图标外框上色。
      if (good) {
        info.append(el("div", good.label));
        const eqThumb = image(good.icon, good.label);
        eqThumb.className = "slot-thumb";
        paintTier(eqThumb, good.tier);
        eqThumb.onclick = () =>
          showDetail({
            label: good.label,
            icon: good.icon,
            // 2026-11-20 用户 m09555：逐行显示。
            meta: "",
            rows: [
              { k: "品质", v: good.qualityLabel || "" },
              { k: "分数", v: String(good.score) },
              ...(good.noSell ? [{ k: "出售", v: `不可出售（${good.noSell}）` }] : []),
            ],
            effect: good.effectText || "",
            desc: good.desc || "",
            share: { kind: "good" as const, id: good.uid },
          });
        row.append(eqThumb);
      } else {
        info.append(el("div", locked ? "禁用" : "空着", locked ? "subtle slot-locked" : ""));
        // 空格也占一个缩略图位，两列才对得齐（不然有图的行比空行宽一截）。
        row.append(el("span", "", "slot-thumb slot-thumb-empty"));
      }
      // 主手/副手要标出「双手 · 单手 · 盾」（用户 m07430）——
      // 否则他换了把法杖还得自己去发现副手被腾空了。
      if (slot === "hand" || slot === "offhand") {
        const grip = slot === "hand" ? w.workshop.grips?.hand : w.workshop.grips?.offhand;
        const gripName = grip ? GRIP_LABEL[grip] || grip : "";
        if (gripName) info.append(el("small", gripName, "subtle"));
        else if (locked) info.append(el("small", "主手是双手武器", "subtle"));
      }
      row.append(info);
      // ── 每格统一一颗「装备」按钮（2026-11-19 用户 m01250 第 3 条）──
      // 「取下的按钮改成装备，点开后……最上面显示当前装备，右边显示取下按钮」
      // ⇒ 已穿着的格子不再挂「取下」，改成「装备」打开选择层；
      //   取下那颗挪进选择层顶部，跟「换上」分开摆，不会手滑点错。
      const kind = SLOT_KIND[slot] || slot;
      const mine = wearable.filter((x: any) => recipeOf(x)?.effect?.slot === kind);
      const put = el("button", "装备") as HTMLButtonElement;
      put.type = "button";
      // 已经穿着东西的格子永远能点开 —— 就算这一类再没有别的候选，
      // 也得让她进得去、在里面点「取下」（否则主手那把唯一的木杖就卸不掉了）。
      put.disabled = locked || (!mine.length && !good);
      put.title = locked
        ? "主手是双手武器，副手腾不出来"
        : mine.length || good
          ? ""
          : "这一类暂时没有能穿的";
      put.onclick = () => {
        pickSlot = slot;
        gearTab = kind;
        equipPicker = true;
        refresh();
      };
      row.append(put);
      slotGrid.append(row);
    }
    fixed.append(slotGrid);

    const effectLine = el("div", "", "effect-list");
    // 2026-11-19 用户 m01250 第 4 条：
    //   「下半部分的属性，装备加成这部分是采集的，放到工具那边显示；
    //     属性 HP MP SP 放最前面；下半部分战斗等级7级XXXXX的都不需要显示，
    //     而且这边计算 ATK是8 7级+2 那么6点是哪来的？」
    // ⇒ 三件事：
    //   ① 顺序改成 HP/MP/SP 打头，战斗五属性（ATK/MAG/DEF/MDEF/SPD）跟在后面；
    //   ② 那行「战斗等级 N 级，自带 ATK +2 …」整段删掉（见下面 effect-growth 的删除）；
    //   ③ 采集/出行类的加成（稀有率、出行时长、精力消耗、多带一件、炼金品质、提灯）
    //      本来就在工具栏那边有一份，装备页不再重复列出 —— 只留战斗侧那几条。
    // 至于「那 6 点哪来的」：是白板基础值 BASE_STATS.atk = 6（combat.mjs:848），
    // 和等级加成（floor(7/3)=2）、装备加成（+3）三者相加才是面板上那个 11。
    const g = eff.gear || {};
    const withGear = (total: number, fromGear: number) => {
      const t = total || 0,
        b = fromGear || 0;
      return b ? `${t} (+${b})` : String(t);
    };
    // 2026-11-18 用户 m02531 图3：「属性这边改成 HP : 430 (+100) 这样显示，
    // 攻击改成 ATK 还是什么的 用英文缩写」⇒ 从「值 在前、中文名在后」改成
    // 「英文缩写 : 值（括号里装备给的那一截）」，和 HUD 的 HP/MP/SP 一套缩写。
    const effects: [string, string][] = [
      // 三条战斗资源排最前（用户 m01250 第 4 条）。
      ["HP", withGear(eff.hp, g.hp)],
      ["MP", withGear(eff.mp, g.mp)],
      ["SP", withGear(eff.sp, g.sp)],
      ["ATK", withGear(eff.atk, g.atk)],
      ["MAG", withGear(eff.mag, g.mag)],
      ["DEF", withGear(eff.def, g.def)],
      ["MDEF", withGear(eff.mdef, g.mdef)],
      ["SPD", withGear(eff.spd, g.spd)],
    ];
    for (const [k, v] of effects) {
      const cell = el("span", "");
      cell.append(document.createTextNode(k + " : "));
      cell.append(el("strong", v));
      effectLine.append(cell);
    }

    // 用户 m00188 任务包 3（加成口径）：effectsOf 里还有一大票战斗侧字段，
    // 以前一个都没往面板上输出（mpRegen / mpCostRate / spCostRate / guard /
    // weaken / first / pierce / flee / heal / mood / night / attrBoost）。
    // 结果是「装备写了 +12% 减伤、破防 20%、火系 +20%」，面板上一个字也看不到。
    // 这里只列**真的不为零**的那几条 —— 列一堆 0 会把上面前八格淹掉。
    // 口径：百分比字段乘 100 后加 %，其余按原值；attrBoost 一条属性一行。
    const extraLines: string[] = [];
    // 两套口径，别混：
    //  raw  —— 快照里**已经是整数百分比**的字段（workshop.mjs:1822-1825 那种
    //          `Math.round((duration-1)*100)`），原值就是 -12，直接印。
    //  rate —— 还是原值比率的（mpRegen/guard/weaken/pierce/flee/first），乘 100。
    //  save —— 消耗倍率（1 表示不省），(1-v)*100 表示省了多少。
    // ⚠️ 首轮探针抓到的 bug：duration 已经 -12，前端又 (v-1)*100 算成 -1300%。
    const push = (label: string, r: number, suffix = "%") => {
      if (!r) return;
      extraLines.push(`${label} ${r > 0 ? "+" : ""}${r}${suffix}`);
    };
    const rate = (v: any, label: string) => push(label, Math.round((Number(v) || 0) * 100));
    const save = (v: any, label: string) => push(label, -Math.round((1 - (Number(v) ?? 1)) * 100));
    // 采集/出行那几条（稀有率 / 出行时长 / 精力消耗 / 多带一件 / 炼金品质 / 提灯）
    // 2026-11-19 用户 m01250 第 4 条之后统一放工具栏页，这里不再列。
    // 2026-12-07：这两条以前读的是 gear 那一份，而常驻的 9%（魔）/ 6%（体力）不在 gear 里，
    // 所以面板上这两行永远不出现。改成读**总**回复率，装备给的那一截放括号里（与上面 8 格同风格）。
    const rateGear = (total: any, fromGear: any, label: string) => {
      const t = Math.round((Number(total) || 0) * 100);
      if (!t) return;
      const b = Math.round((Number(fromGear) || 0) * 100);
      extraLines.push(`${label} +${t}%${b ? `（装备 +${b}%）` : ""}`);
    };
    rateGear((eff as any).mpRegen, g.mpRegen, "每回合回魔");
    rateGear((eff as any).spRegen, g.spRegen, "每回合回体力");
    save(g.mpCostRate, "魔力消耗");
    save(g.spCostRate, "体力消耗");
    rate(g.guard, "受到伤害减少");
    rate(g.weaken, "敌人攻击削弱");
    rate(g.pierce, "无视防御");
    rate(g.flee, "遭遇率降低");
    rate(g.first, "首回合伤害");
    // 2026-11-24：heal 结算的是**战斗后回血量**（combat.mjs 的 totalHeal 加到 HP），
    // 文案原来写「回精力」是错的 —— 精力是 SP，两回事。
    if (g.heal) extraLines.push(`打赢多回血量 +${g.heal}`);
    if (g.mood) extraLines.push(`心情 +${g.mood}`);
    for (const [attr, v] of Object.entries(g.attrBoost || {})) {
      const n = Number(v) || 0;
      if (n) extraLines.push(`${attr}属性伤害 ${n > 0 ? "+" : ""}${Math.round(n * 100)}%`);
    }
    if (extraLines.length) {
      // 这一行限高两行（见 style.css 的 .effect-extra），挂了 title 让悬停能看全。
      const line = el("p", "战斗加成：" + extraLines.join(" · "), "effect-extra");
      line.title = extraLines.join("\n");
      fixed.append(line);
    }

    fixed.append(effectLine);

    // 2026-11-19 用户 m01250 第 4 条：「下半部分战斗等级7级XXXXX的都不需要显示」
    // ⇒ 原来那行「战斗等级 7 级，自带 ATK +2 · MAG +2 …」整段删掉。
    // 等级带来的那部分仍然算在总值里（服务端 effects 里就有），只是不再单独列一行。

    // 2026-11-18 用户 m02531 图1：「因为已经有技能页签了，所以下面就不要再显示技能了」
    // ⇒ 装备页下半部分的技能栏整段删掉，这一页只剩「金币 + 12 格 + 属性」。
    // 下半段没了以后 fixed 是唯一子元素，加个 is-only 让它自己滚（见 style.css
    // 的 #panelBody.gear-mode > .gear-fixed.is-only），否则矮屏上属性条会被裁掉。
    fixed.classList.add("is-only");
    body.append(fixed);

    if (equipPicker) {
      const dlg = body.closest("dialog");
      const layer = equipPickerLayer(w, wearable, recipeOf);
      if (dlg) dlg.append(layer);
      else body.append(layer);
    }
  }

  // 用户 m01048：点「装备」弹出选择层 —— 只列能穿的东西，选完立刻穿、层自己关掉。
  // 2026-11-19 用户 m01250 第 3 条重排了这一层：
  //   「界面拉大点…然后最上面显示当前装备，右边显示取下按钮；然后是类型筛选；
  //     然后才是其他装备，需要显示和当前装备交换的属性加减（这部分才出滚动条）」
  // ⇒ 四段竖直排列：标题 / 当前装备（右边「取下」）/ 类型筛选 / 候选列表（唯一滚动区）。
  function equipPickerLayer(w: any, wearable: any[], recipeOf: (g: any) => any) {
    const layer = el("div", "", "equip-picker");
    layer.onclick = (e) => {
      if (e.target === layer) {
        equipPicker = false;
        refresh();
      }
    };
    const panel = el("div", "", "equip-picker-panel");
    const head = el("div", "", "equip-picker-head");
    head.append(el("h3", `可以穿的 · ${wearable.length} 件`));
    const close = el("button", "关闭") as HTMLButtonElement;
    close.type = "button";
    close.onclick = () => {
      equipPicker = false;
      refresh();
    };
    head.append(close);
    panel.append(head);

    const allGoods: any[] = w.workshop.goods || [];
    const equippedNow = (kind: string) => {
      const slots = KIND_SLOTS[kind] || [];
      for (const s of slots) {
        const uid = w.workshop.equipment[s];
        if (uid) {
          const g = allGoods.find((x: any) => x.uid === uid);
          if (g) return g;
        }
      }
      return null;
    };

    // ── 第二段：当前装备 + 取下 ──────────────────────────────
    // 从哪一格点进来的就以那格为准（pickSlot）；从别处进来时按当前筛选的品类找。
    const curKind = pickSlot ? SLOT_KIND[pickSlot] || pickSlot : gearTab;
    const curSlot = pickSlot || (curKind ? (KIND_SLOTS[curKind] || [])[0] : "");
    const nowWorn = curSlot ? allGoods.find((x: any) => x.uid === w.workshop.equipment[curSlot]) : null;
    if (curSlot) {
      const curBox = el("div", "", "equip-picker-now");
      const curInfo = el("div", "", "equip-picker-now-body");
      const slotName = SLOTS.find(([id]) => id === curSlot)?.[1] || "";
      curInfo.append(el("small", slotName, "subtle"));
      if (nowWorn) {
        const curThumb = image(nowWorn.icon, nowWorn.label);
        curThumb.className = "slot-thumb";
        paintTier(curThumb, nowWorn.tier);
        curBox.append(curThumb);
        curInfo.append(el("div", nowWorn.label));
        // 2026-11-19 用户 m03631 图1「当前装备属性你要写一下」——
        // 原来这一格只有名字，右边一大片空白，看不出它给了什么。
        // 属性按「物攻/魔攻/防御/魔防/速度/HP」逐条列（只列非零的），
        // 后面再跟一句效果原文（「穿着能用火球」这种）。
        // ⚠️ 这里不能用下面那个 `num` 帮助函数 —— `const num` 在函数后半段才声明，
        //    提前引用会撞暂时性死区、整层选择框都渲染不出来（第一版就栽在这儿）。
        const statNum = (k: string) => Number(nowWorn.stats?.[k]) || 0;
        const statBits = CMP_FLAT.filter(([k]: any) => statNum(k))
          .map(([k, n]: any) => `${n} +${statNum(k)}`)
          .concat(
            CMP_PCT.filter(([k]: any) => statNum(k)).map(
              ([k, n]: any) => `${n} +${Math.round(statNum(k) * 100)}%`,
            ),
          );
        if (statBits.length) curInfo.append(el("small", statBits.join(" · "), "subtle"));
        // effectText 里前半截是「装备在主手 · 物攻 +3 魔攻 +7 速度 +1」，跟上面刚算出来的
        // 那一行完全重复 ⇒ 只留「装备在X」和属性之外的尾巴（「穿着能用「火球」」这种）。
        const tail = String(nowWorn.effectText || "")
          .split("·")
          .map((s: string) => s.trim())
          .filter((s: string) => s && !/^装备在/.test(s) && !/[+＋]\s*\d/.test(s));
        if (tail.length) curInfo.append(el("small", tail.join(" · "), "subtle"));
      } else {
        curBox.append(el("span", "", "slot-thumb slot-thumb-empty"));
        curInfo.append(el("div", "空着"));
      }
      curBox.append(curInfo);
      if (nowWorn) {
        const takeOff = el("button", "取下") as HTMLButtonElement;
        takeOff.type = "button";
        takeOff.onclick = async () => {
          if (await command("equip", { slot: curSlot, uid: null }, takeOff)) refresh();
        };
        curBox.append(takeOff);
      }
      panel.append(curBox);
    }

    // 品类筛选的 chip 要按「所有装备类成品」来算，不能只看还没穿的那些 ——
    // 否则主手那件木杖正穿在身上时，「主手」这颗 chip 会整个消失，
    // 从主手格点进来就只能看到一片空白（还以为主手坏掉了）。
    const kinds: string[] = [];
    for (const g of allGoods) {
      const kind = recipeOf(g)?.effect?.slot as string;
      if (kind && KIND_SLOTS[kind] && !kinds.includes(kind)) kinds.push(kind);
    }
    // 2026-11-19 用户 m01250 第 3 条「把全部装备类型都再确认一下，防止有错误的类型」
    // ⇒ 品类顺序按 SLOT 的定义来（主手/副手/头部/护甲/手套/腰部/脚部/饰品/炼金），
    //   不按 OBJECT 的键序，免得「手套」跑到主手前面去。
    const KIND_ORDER = ["hand", "offhand", "head", "charm", "gloves", "waist", "foot", "trinket", "alchemy"];
    const kindOrder = KIND_ORDER.filter((k) => kinds.includes(k));
    // 从某一格点进来时，那颗 chip 一定在（就算这一类只剩身上这一件）。
    if (curKind && !kindOrder.includes(curKind)) {
      const at = KIND_ORDER.indexOf(curKind);
      kindOrder.splice(at < 0 ? kindOrder.length : at, 0, curKind);
    }
    // 候选里已经有这件就不要再列一次（正在穿的那件）。
    const shown = (gearTab
      ? wearable.filter((g: any) => recipeOf(g)?.effect?.slot === gearTab)
      : wearable
    ).filter((g: any) => g.uid !== nowWorn?.uid);
    if (kindOrder.length) {
      panel.append(
        tabs(
          ["", ...kindOrder],
          (k) => (k ? KIND_LABEL[k] || k : "全部"),
          gearTab,
          (k) => {
            gearTab = k;
            // 切品类时改的是「看哪一类」，格子本身跟着重挑一次。
            pickSlot = k ? (KIND_SLOTS[k] || [])[0] || "" : "";
            refresh();
          },
        ),
      );
    }

    const list = el("div", "", "equip-picker-list");
    // 标题里的件数跟当前筛选走（不然停在「可以穿的 · 1 件」但列表是空的，看着像出错）。
    if (head.firstElementChild) {
      head.firstElementChild.textContent = shown.length
        ? `可以穿的 · ${shown.length} 件`
        : "没有别的能换的";
    }
    if (!shown.length) {
      list.append(
        el("p", nowWorn ? "这一类没有别的能换的（正在穿的在上面）。" : "这一类暂时没有能穿的。", "subtle"),
      );
    }
    // 2026-11-17 用户 m03116 第 5 条：「更换装备的时候，要显示当前装备属性
    // 和更换装备的属性，要可以对比」⇒ 每一行都给一张对照表：
    // 左边是这格子现在穿着的那件、右边是候选这件，数字相减标 ↑↓。
    const num = (o: any, k: string) => Number(o?.[k]) || 0;
    const cmpTable = (cur: any, next: any) => {
      const box = el("div", "", "slot-cmp");
      // 2026-11-19 用户 m01250 第 3 条要的是「和当前装备交换的属性加减」，
      // 只留加减（+3 / -2），不印「0 → 3」那种中间过程 —— 她已经知道现在穿的是什么。
      const rows = el("div", "", "slot-cmp-rows");
      for (const [key, name] of CMP_FLAT) {
        const a = num(cur?.stats, key),
          b = num(next?.stats, key);
        if (!a && !b) continue;
        const delta = b - a;
        const cell = el("span", "", delta > 0 ? "cmp-up" : delta < 0 ? "cmp-down" : "");
        cell.append(document.createTextNode(`${name} `));
        cell.append(el("strong", delta > 0 ? `+${delta}` : String(delta)));
        rows.append(cell);
      }
      for (const [key, name] of CMP_PCT) {
        const a = Math.round(num(cur?.stats, key) * 100),
          b = Math.round(num(next?.stats, key) * 100);
        if (!a && !b) continue;
        const delta = b - a;
        const cell = el("span", "", delta > 0 ? "cmp-up" : delta < 0 ? "cmp-down" : "");
        cell.append(document.createTextNode(`${name} `));
        cell.append(el("strong", delta > 0 ? `+${delta}%` : `${delta}%`));
        rows.append(cell);
      }
      if (!rows.children.length)
        rows.append(el("span", "两件都没有战斗属性差别", "subtle"));
      box.append(rows);
      return box;
    };
    for (const g of shown) {
      const recipe = recipeOf(g);
      const kind = recipe.effect.slot as string;
      const slotsOfKind = KIND_SLOTS[kind] || [];
      const row = el("div", "", "slot-row");
      const thumb = image(g.icon, g.label);
      thumb.className = "slot-thumb";
      // 2026-11-19 用户 m01250 第 1 条：装备用阶位的彩色框区分，不写品质。
      paintTier(thumb, g.tier);
      const gripRaw = recipe.grip as string;
      const gripName = gripRaw ? GRIP_LABEL[gripRaw] || gripRaw : "";
      // 2026-11-25 用户 m15574：「装备的描述也统一一下 位置 : 手部 / 效果 : XXXXX（参考技能）」
      // ⇒ 和技能卡一个形状：位置单独一行、效果单独一行。
      const gearBits = splitGearEffect(g.effectText, kind);
      thumb.onclick = () =>
        showDetail({
          label: g.label,
          icon: g.icon,
          // 2026-11-20 用户 m09555：逐行显示。
          meta: "",
          rows: [
            { k: "位置", v: gearBits.place + (gripName ? ` · ${gripName}` : "") },
            ...(gearBits.effect ? [{ k: "效果", v: gearBits.effect }] : []),
            { k: "品质", v: g.qualityLabel || "" },
            { k: "分数", v: String(g.score) },
            { k: "价值", v: "值 " + g.value },
            ...(g.noSell ? [{ k: "出售", v: `不可出售（${g.noSell}）` }] : []),
          ],
          effect: "",
          desc: g.desc || "",
        });
      const mark = el("div", "", "slot-body");
      mark.append(el("div", g.label));
      if (g.effectText) mark.append(el("small", g.effectText, "subtle"));
      // 副手要说明「双手的放不进来」这类限制（用户 m01250 第 2 条）。
      if (gripName) mark.append(el("small", gripName, "subtle"));
      else if (slotsOfKind.length > 1)
        mark.append(el("small", `${KIND_LABEL[kind] || kind} · ${slotsOfKind.length} 个位置`, "subtle"));
      mark.append(cmpTable(nowWorn, g));
      const wear = el("button", "穿上") as HTMLButtonElement;
      wear.type = "button";
      wear.onclick = async () => {
        // 从某一格的「装备」按钮进来时知道是哪一格，就直接放那一格；
        // 否则不传 slot，服务端自己找空格（饰品两格、炼金三格），满了顶掉第一格。
        const args = pickSlot ? { uid: g.uid, slot: pickSlot } : { uid: g.uid };
        if (await command("equip", args, wear)) {
          equipPicker = false;
          refresh();
        }
      };
      row.append(thumb, mark, wear);
      list.append(row);
    }
    panel.append(list);
    layer.append(panel);
    return layer;
  }

  // ── 技能仓库：一屏列全部技能，标「已学会 / 未学会」──────────────
  // 2026-11-13 用户 m00440：「技能时买来就能学会，为什么还要练成？？？？
  // 把技能练成取消掉，直接改成售卖图纸或者任务给（周长才给）
  // 然后技能直接在技能那个仓库显示，直接显示已学会未学会，从配方中移除」
  // ⇒ 「炼成技能卷轴再吃掉」这条链路整个取消：
  //   已学会 → 工会小卖部买技能书当场学会；未学会 → 等周委托奖励。
  //   这里只做展示，不再有「学」按钮。
  // ── 进度：技能树 / 全部技能 / 天赋 / 炼金技法 ─────────────
  // 2026-11-17（用户 m05916「你等级/技能/天赋全部都做完了？」）：
  // 数据层早就齐了（progress.mjs 的 treeSnapshot、talents.mjs 的 talentSnapshot），
  // 但前端一颗按钮都没有 —— 这一页就是把它们画出来。
  // 用战斗点学技能、用炼金点解锁技法、每 5 级一点的天赋，三套点池互不相干。
  function train(w: any) {
    const snap = w.workshop.tree || { points: null, skills: [], nodes: [] };
    const tp = w.workshop.talents || null;
    const bp = snap.points?.battle || { total: 0, spent: 0, left: 0, level: 1 };
    const ap = snap.points?.alchemy || { total: 0, spent: 0, left: 0, level: 1 };

    // 2026-11-19 用户 m01782 图1（红框划掉的就是这一整块）：
    // 「技能和天赋已经分成 2 个入口了，所以上面部分全部不要了」
    // ⇒ 「战斗技能吃战斗等级的点…」那行说明、「技能树 / 全部技能 / 天赋」那排页签、
    //    「技能树 · 已点亮 N / M」标题、「选一个分类，从上往下一层层解锁…」提示，
    //    四样一起撤掉。入口本来就是 #menuBar 的「技能」「天赋」两颗按钮
    //    （`show()` 里已经把它们翻成 progressTab），页签是重复的第二套入口。
    //    只留最上面那行点池（战斗点 / 炼金点 / 等级），它是「还剩几点能花」的账。
    // 用户 m03848 天花页：顶上那行是「战斗点 / 炼金点」的账，
    // 天赋吃的是另一套点（每 5 级 1 点），摆在技能页头上会让人以为是同一批，
    // 所以天赋页不画这一行，点数由 talentPage 自己那块说。
    if (progressTab !== "talents") {
      const head = el("div", "", "progress-head");
      const line = el("p", "", "gold-line");
      line.append(
        el("strong", `战斗点 ${bp.left} / ${bp.total}`),
        document.createTextNode("　"),
        el("strong", `炼金点 ${ap.left} / ${ap.total}`),
        document.createTextNode("　"),
        el("small", `战斗 Lv${bp.level} · 炼金 Lv${ap.level}`, "subtle"),
      );
      head.append(line);
      body.append(head);
    }

    // 2026-12-24 鱼鱼 fb:mx14ddlz：前期点散了想全压元素系重来 —— 洗点入口摆在这页顶上。
    // 价格跟核心一致：已投/已学点数 × 200 金（见 workshop.mjs 的 respecTalents/respecSkills）。
    {
      const isTalent = progressTab === "talents";
      const spent = isTalent ? Number(tp?.points?.spent) || 0 : Number(bp.spent) || 0;
      const row2 = el("div", "", "respec-row");
      const btn = el("button", "", "respec-btn") as HTMLButtonElement;
      btn.type = "button";
      btn.disabled = !spent;
      const label = isTalent ? "洗天赋" : "洗技能点";
      const cost = spent * 200;
      btn.textContent = spent ? `${label} · ${cost} 金` : `${label}（还没点过）`;
      btn.title = spent
        ? `把身下 ${spent} 点全部收回，花 ${cost} 金币；收回后自己重新分配`
        : "还没点过，不用洗";
      let armed = false;
      btn.onclick = async () => {
        if (!spent) return;
        if (!armed) {
          armed = true;
          btn.textContent = `确认花 ${cost} 金洗掉 ${spent} 点？`;
          return;
        }
        const ok = await command(isTalent ? "respec_talents" : "respec_skills", {}, btn);
        if (ok) {
          notice(`${spent} 点已经全部收回，重新点吧`);
          refresh();
        } else {
          armed = false;
          btn.textContent = `${label} · ${cost} 金`;
        }
      };
      row2.append(btn);
      body.append(row2);
    }

    if (progressTab === "all") {
      skillList(w);
      return;
    }
    if (progressTab === "talents") {
      talentPage(tp);
      return;
    }
    skillTreePage(snap);
  }

  /** 技能树：一个分类一页（战斗 / 元素 / 生命 / 星空 / 炼金），上方固定、下方滚动。
   *
   *  2026-11-17 用户 m02001 原话：「把技能树改成魔兽世界这种样式 / 不要全部分类 /
   *  按照之前设置的 战斗/元素/生命/星空/炼金 分类」——所以不是按 cat 分七组。
   *  m02016 点明「炼金技能就是配方+炼金加成+采集加成」，所以炼金那一页里**同时**放：
   *    · 炼金加成技能（alchemy_mastery 这种 bonus/rare/extra）
   *    · 采集加成技能（miner_eye / angler / herbalist）
   *    · 配方节点（一条配方一个节点，m02472 第 4 条）
   *  m02472 第 1、2 条原话：「图一，上面固定下面滚动」「图二，上面筛选 战斗、元素、
   *  生命、星空、炼金 不要全部，一个分类一页，这样就能放的下了」
   *  ⇒ 五列并排改成顶上五个分类页签 + 底下只画当前那一列（列表也从 2 格/行放开到 10 格/行）。 */
  function skillTreePage(snap: any) {
    const ORDER: string[] = snap.groups?.length
      ? snap.groups
      : ["combat", "element", "life", "star", "alchemy"];
    const NAME: Record<string, string> =
      snap.groupLabel ||
      ({
        combat: "战斗",
        element: "元素",
        life: "生命",
        star: "星空",
        alchemy: "炼金",
      } as Record<string, string>);
    // 2026-11-20 用户 m07185：这页原来还有一条「战斗点 N」的列头，跟顶上重复，
    // 整块撤掉之后 POOL 这张表就没人用了（点池文案统一在 train() 的 progress-head 里）。
    // 配方节点的配图：每张配方都有自己的成品图 `good-<recipeId>.webp`，
    // 优先用它（否则炼金页上 127 个格子只有 3 张图，跟「技能图标全都一样」是同一类毛病）。
    // 少数几张配方确实没画（gear_bomb1/2、gear_acid1/2、gear_cannon1/2），
    // 那边走 onerror 退回到按品类的那三张兜底图。
    const NODE_ICON: Record<string, string> = {
      potion: "/assets/good-potion_heal.webp",
      scroll: "/assets/good-scroll_gather.webp",
      gear: "/assets/good-gear_staff.webp",
    };
    const nodeIconOf = (x: any) =>
      x.recipeId ? `/assets/good-${x.recipeId}.webp` : NODE_ICON[x.cat] || NODE_ICON.potion;

    // 技能和配方节点合成一张表：它们在同一页里，只是点池都是炼金点。
    const items: any[] = [
      ...(snap.skills || []).map((s: any) => ({ ...s, _kind: "skill" })),
      ...(snap.nodes || []).map((n: any) => ({
        ...n,
        _kind: "node",
        // 2026-11-22（用户 m05249）：配方节点原来一律硬写 group:"alchemy"，
        // 那是「所有配方都在精通页」时代的写法。编辑器现在把配方拆成了
        // 「配方」「药剂·卷轴」两个分类，硬写会让两页的节点全挤进精通页、
        // 而新页签始终是 0/0（实测：精通 0/159，药剂·卷轴整页空白）。
        // 布局里给了 group 就照它走，没有才退回 alchemy。
        group: n.group || "alchemy",
        pool: "alchemy",
        learned: !!n.unlocked,
      })),
    ];
    if (!items.length) {
      body.append(el("p", "技能树还没长出来。", "subtle"));
      return;
    }
    // 2026-11-19 用户 m01782 图1：「技能和天赋已经分成 2 个入口了，所以上面部分全部不要了」
    // ⇒ 原来这里的「技能树 · 已点亮 N / M」标题和「选一个分类，从上往下一层层解锁…」
    //    说明都撤掉了 —— 已经点亮多少，下面每个分类页签上就写着 `战斗 1/49`，
    //    再顶一行总数只是重复；那句解锁说明也早就在点格子弹出的简介条里说了。
    // 只有五个分类页签，没有「全部」。
    const avail = ORDER.filter((g) => items.some((x: any) => x.group === g));
    if (avail.indexOf(treeGroup) < 0) treeGroup = avail[0] || "combat";
    const groupBar = tabs(
      avail,
      (k) => {
        const mine = items.filter((x: any) => x.group === k);
        const got = mine.filter((x: any) => x.learned).length;
        return `${NAME[k] || k} ${got}/${mine.length}`;
      },
      treeGroup,
      (k) => {
        treeGroup = k;
        refresh();
      },
    );
    // 跟顶上那排「技能树 / 全部技能 / 天赋」区分开（两排都是 .tab-bar）
    groupBar.classList.add("tt-tabs");
    body.append(groupBar);

    const gk = treeGroup;
    const mine = items.filter((x: any) => x.group === gk);

    // 2026-11-20 用户 m07185（附截图红框圈在「战斗 1/47 …… 战斗点 6」那整行）：
    // 「这部分点数不用显示，上面已经有了」。
    // ⇒ 原来这里还有一条 .tt-col-head（分类名 + `已点亮/总数` + `战斗点 N`），
    //   和顶上 progress-head 的「战斗点 6 / 7」、页签上的 `战斗 1/47` 三重重复，
    //   整块撤掉。CSS 里 .tt-col-head 那几条规则留着（无害，且编辑器侧还在用类似名字）。

    // 造一个技能格（技能与配方节点共用）
    const makeCell = (x: any): HTMLButtonElement => {
      const cell = el("button", "", "tt-cell") as HTMLButtonElement;
      cell.type = "button";
      cell.dataset.id = x.id || `node:${x.key}`;
      // 用户 m01163：技能树格子也要按阶位描边。这里不能动 border-color ——
      // 「已点亮/能点/点不了」三种状态本来就用边框表达，改 CSS 用外圈 outline 上色。
      paintTier(cell, x.tier);
      // 炼金页里「职业精通加成」和「配方」共用同一个格子样式，
      // 光看图标分不出来 —— 给加成打一个 is-buff，由 CSS 加左上角「加成」签。
      // 只在炼金页打，别把生命/战斗那些 life 技能也标成加成。
      if (gk === "alchemy" && x._kind !== "node") {
        cell.classList.add("is-buff");
      }
      if (x.learned) cell.classList.add("is-learned");
      else if (!x.canLearn) cell.classList.add("is-locked");
      else cell.classList.add("is-avail");
      const src =
        x._kind === "node"
          ? nodeIconOf(x)
          : `/assets/el-${x.icon}.webp`;
      const pic = image(src, x.label);
      // 那 6 张没画图的配方：取不到就退回品类兜底图，别在技能树上留个破图方块。
      if (x._kind === "node") {
        const fallback = NODE_ICON[x.cat] || NODE_ICON.potion;
        pic.addEventListener("error", () => {
          if (!pic.src.endsWith(fallback)) pic.src = fallback;
        });
      }
      cell.append(pic);
      // 2026-11-21 用户 m10182：「或者你学编辑器加上个 CBAMS 的角标」。
      // 照编辑器 `public/skilltree-editor.js` 的 `el("span","tierkey",...)`
      // 与 `.cell[data-tier="N"] .tierkey` 那六条配色，在格子右上角放一枚字母角标。
      // 左栏那条竖带已删，所以这里必须给——否则阶位就完全看不出去了。
      const tk = Math.round(Number(x.tier) || 0);
      if (tk >= 1 && tk <= 6) {
        cell.append(el("span", TIER_KEY[tk] || String(tk), "tt-tier-key"));
      }
      cell.append(el("span", x.label, "tt-name"));
      // 2026-11-19 用户 m01782 图2（红框圈住 1/1 与 0/1）：「0/1 1/1 不需要，
      // 加点了就显示，没有就置灰就行了」⇒ 右下角那枚投入数小签整个撤掉。
      // 点亮 / 没点亮本来就靠 `.is-learned`（绿底绿边）与 `.is-locked`（压暗）区分，
      // 再挂一个「0/1」纯属重复。格子底部给徽标留的那 12px 内边距也一并收掉。
      cell.classList.add("tt-no-badge");
      cell.title =
        x._kind === "node"
          ? `${x.label} · 1 张配方`
          : `${x.label} · ${x.series || ""}${x.effectText ? " · " + x.effectText : ""}`;
      cell.onclick = () => openTreeDetail(x);
      return cell;
    };
    const byName = (a: any, b: any) =>
      String(a.label).localeCompare(String(b.label), "zh");

    // 用户 m04954 之后：分列 / 列头 / 按系分列这套全撤了（见下面那段注释）。
    // 原来这里的 ATTR_COLUMN / seriesKeyOf / ALCHEMY_ORDER 就是给「炼金页按
    // 采集/炼金/生活/战斗拆列」用的；现在一个画布 5 条轨道、不再有列名，
    // 这三个只服务列头与老排法，一并删掉，别留死代码误导下一个接手的人。

    // 外面还套一层 .tt-col：样式与探针都按它找「当前这一页」
    const col = el("section", "", "tt-col");
    col.dataset.group = gk;

    {
      const wrap = el("div", "", "tt-series tt-tree");

      // 用户 m04954：「技能树UI修改，不要分列全部合并成一个不要列标题，
      // 一个树放5列是够的（列间距稍微压一点）」。
      // ⇒ 原来「编辑器里一列 = 一个 .tt-scol + 一个列标题」，战斗页被编辑器加成
      //    8 条竖列（含 0.5 / 1.5 / 2.5 半列）、元素 8、生命 9、炼金 7，
      //    列头还得先读一遍才知道哪条是哪条。现在整页只有**一个**画布：
      //    固定最多 5 条轨道，轨道名不再显示，格子按 col/row 直接落进网格。
      // 列多的页（元素 8 / 生命 9 / 炼金 7）等比压到 5 条轨道 —— 压完同一格
      // 落两三个是常态（元素 27 处、生命 14 处、炼金 13 处），所以照旧用
      // `.tt-cells.multi` 那套横线并排，一个格子都不丢。
      const placed = mine.filter((x: any) => Number.isFinite(x.col));
      const loose = mine.filter((x: any) => !Number.isFinite(x.col));
      const maxInt = placed.length
        ? Math.max(...placed.map((x: any) => Math.floor(Number(x.col) || 0)))
        : 0;
      // 2026-11-20 用户 m10025（截图红框圈着战斗页 1.5 / 2.5 那几格）：
      // 「半列的布局没有体现」。
      // 编辑器里 GAPX=150、CELL=74，半列（0.5）正好落在两条整列中间的空隙里，
      // 排出来是错落的；游戏里原来 `trackOf` 直接 `Math.floor(col)` ——
      // 0.5 和 0 落进同一条轨道、居中显示，肉眼完全分不出，用户在编辑器里
      // 精心排的「交替排版」就白排了（战斗页现在有 18 个节点在 x.5 上）。
      // ⇒ 有半列的页把列按半格切成子轨道：`maxInt*2+1` 条（战斗页 9 条 =
      //   0 / 0.5 / 1 / 1.5 / … / 4），格子居中落在自己的子轨道上。
      //
      // 2026-11-21 用户 m01725（截图红框圈着「电光一闪」与「碎碑之拳」之间、
      // 以及「熔岩切割」与「冻结之刃」之间那两条横贯空档）：
      //   「可以再紧凑一点，半列可以交错一点，因为不会在同一行所以没事」。
      // 判据是他给的：半列格子与整列格子**永远不会落在同一行**，所以横向可以重叠。
      // ⇒ 子轨道仍然按 9 条算（`t` 保持唯一，slot 不会被并进同一个 multi），
      //   但**落到 DOM 上只占 5 列**：`gridColumn = floor(t/2)+1`，奇数的
      //   （即 x.5 那些）再挂一个 `.tt-half`，由 CSS 用 `translateX(50%)`
      //   推到两条整列正中间（slot 宽 = 轨道宽，50% 正好是半格）。
      //   1083x836 实测：minH 92 → 76.8、overlap 仍为 0，整棵树高度不变。
      const hasHalf = placed.some((x: any) => {
        const c = Number(x.col);
        return Number.isFinite(c) && Math.abs(c - Math.round(c)) > 0.01;
      });
      // 2026-11-22 用户 m06960：「以5列为准排序，我不会超过5列，编辑器不用管
      // 6.7列是为了好排版临时拖拽，最后只会显示5列」。
      // ⇒ 画布**恒定 5 列**，不再按这一页实际用到的最大 col 算列数。
      //   原来 `gridCols = maxInt + 1` 会让「可见节点只排到 3.5」的能量页
      //   变成 4 列（格子跟着变宽、和别的页不一致），而排到 4 的页才是 5 列。
      //   编辑器里拖到 5 / 6 / 7 列只是临时摆位（hidden 占位着），渲染时
      //   一律 clamp 进这 5 条轨道，多出来的节点并进最后一列的 multi。
      const GRID_COLS = 5;
      const trackCount = hasHalf ? GRID_COLS * 2 - 1 : GRID_COLS;
      const gridCols = GRID_COLS;
      const squeeze = !hasHalf && maxInt + 1 > GRID_COLS;
      const trackOf = (c: any): number => {
        const v = Number(c) || 0;
        if (hasHalf) return Math.max(0, Math.min(trackCount - 1, Math.round(v * 2)));
        const t = squeeze ? Math.round((v / maxInt) * (GRID_COLS - 1)) : Math.floor(v);
        return Math.max(0, Math.min(GRID_COLS - 1, t));
      };
      // 一行多高：格子 + 阶位签 + 间距。编辑器里「往下挪 5 行」要真的空出 5 行，
      // 所以行高写死，空行也占位（minmax 而不是 auto）。
      // 2026-11-20 用户 m06787「上下2层的间距拉大」：104 → 112。
      // 格子改成编辑器口径后高 69px（原 84），行距 112 ⇒ 上下两格之间空 29px
      // （原来只有 3px，挤成一坨）。编辑器自己 GAPY=96 空 28px，这里对齐到同一量级。
      // 2026-11-21 用户 m01251「左右还是有点挤了，UI在压缩一点」：112 → 90。
      // 格子同步缩到 56px 高（图标 40→32、名字 15→13），90-56 ⇒ 上下仍空 34px，
      // 比原来还松一点；整页高度 1578 → 约 1180，1083x836 下一屏能多看两行。
      // 2026-11-22 用户 m02099「上个版本挺好的，这个变扁了丑死了」：86 → 90。
      // 试过把格子拉宽到 96 再把行距压到 86，格子变成 96x63.5 的扁条 —— 退回来，
      // 格子仍 64x56、行距 90（就是用户说的「上个版本」）。
      // 2026-11-22 用户 m04529「元素页这里空了一整行」：90 → 66。
      // 空行的根因不是行距太大，而是**整数列全落偶数行、半列全落奇数行**，
      // 两种格子永远隔行出现。
      // ⚠️ 2026-11-22 用户 m05016「这个uI排版歪了，每层间距不对」：66 + 半列
      // translateY(-行距/2) 那版虽然把空行填上了，但同一排里整列和半列上下
      // 错开半格，看着就是歪的。撤回 Y 偏移，行距单独给足（66 → 78）——
      // 格子 57 高 ⇒ 上下留 21px，整列与半列靠横向半格位移自然错成菱形，
      // 每一层的间距都严格等于行距（实测五页 delta 全是单一值 78×N）。
      // 2026-11-22 用户 m07028「技能树行距拉高点，贴的太紧了」+ m07047「太紧了 UI都变形」：
      // 78 时格子 57 高 ⇒ 上下只留 21px，一屏塞 8 行看着糊成一片。
      // 拉回 96 ⇒ 上下留 39px，和编辑器 GAPY=96 的口径一致（编辑器一格占 96）。
      // 格子本身不动（64x57），只动行距 —— 格子变形是被用户连否两次的红线。
      const ROW_H = 96;

      const slots = new Map<string, any[]>();
      const put = (t: number, r: number, x: any) => {
        const k = `${t}:${r}`;
        if (!slots.has(k)) slots.set(k, []);
        slots.get(k)!.push(x);
      };
      for (const x of placed) put(trackOf(x.col), Number(x.row) || 0, x);
      // 编辑器没摆过的节点（现在五个页其实都摆过了）接在最后一行下面，
      // 仍然落进同一个画布 —— 不再另起一列、也不再造列头。
      let tailRow = 0;
      for (const list of slots.values()) {
        for (const x of list) tailRow = Math.max(tailRow, Number(x.row) || 0);
      }
      if (loose.length) {
        const ordered = [...loose].sort((a: any, b: any) => byName(a, b));
        // 兜底按每行 gridCols 个排。半列页的子轨道号是「整列 ×2」，所以摊开时
        // 要乘 2（0/2/4/6/8），否则 0~4 折半后会两三格并进同一列变成 multi。
        ordered.forEach((x: any, i: number) => {
          const col = i % gridCols;
          put(hasHalf ? col * 2 : col, tailRow + 1 + Math.floor(i / gridCols), x);
        });
      }
      const rowsUsed = [...slots.keys()].map((k) => Number(k.split(":")[1]));
      const rowCount = (rowsUsed.length ? Math.max(...rowsUsed) : 0) + 1;
      // 2026-11-21 用户 m01725：半列页虽然按 9 条子轨道算 `t`，但**渲染只用 5 列**
      // （`gridCols`），半列格子靠 `.tt-half` 的 translateX 挪到两列中间。
      wrap.style.setProperty("--tt-tracks", String(gridCols));
      // 半列页给格子加 `has-half`，让 CSS 把格子改成吃满轨道宽（74 → 64）。
      if (hasHalf) wrap.classList.add("has-half");
      wrap.style.setProperty("--tt-rows", String(rowCount));
      wrap.style.setProperty("--tt-row-h", `${ROW_H}px`);

      // 2026-11-21 用户 m10182（附截图红框圈着左栏 `A · 40 级` 和那两条虚线，
      // 外加一句「你现在框子都变形了」）：
      // 「你把等级分割线和等级标识删除，因为技能本身就有说明，或者你学编辑器
      //   加上个 CBAMS 的角标」。
      // ⇒ 左栏那条竖带 + 横贯虚线整块撤掉（它们把画布挤窄 64px，格子跟着被压
      //   变形，还得横着滚），等级改回**格子右上角一枚小角标**（编辑器
      //   `public/skilltree-editor.css` 的 `.cell .tierkey` 就是这么干的）。
      const prevRowOf = new Map<number, number>();
      const keys = [...slots.keys()].sort((a, b) => {
        const [ta, ra] = a.split(":").map(Number);
        const [tb, rb] = b.split(":").map(Number);
        return ta - tb || ra - rb;
      });
      // 有真连线数据的页（战斗页草稿里 27 条 prevFrom）就不画那条 1px 装饰竖线，
      // 否则同一条缝里会叠出两根。没数据的页（元素/生命/星空/炼金）仍旧保留它，
      // 至少还能看出「同一轨道上下是串下来的」。
      const hasReqEdges = placed.some((x: any) => {
        const r = x.req || {};
        return (
          (Array.isArray(r.prevFrom) && r.prevFrom.length > 0) ||
          (Array.isArray(r.skills) && r.skills.length > 0)
        );
      });
      for (const k of keys) {
        const [t, r] = k.split(":").map(Number);
        const list = slots
          .get(k)!
          .slice()
          .sort(
            (a: any, b: any) =>
              (Number(a.tier) || 1) - (Number(b.tier) || 1) || byName(a, b),
          );
        const slot = el("div", "", "tt-slot");
        // 2026-11-21 用户 m01725：半列页把 9 条子轨道折回 5 列 —— 整列 x.0 落
        // floor(t/2)+1，半列 x.5 落同一列再靠 `.tt-half` 右移半格（见 style.css）。
        // 非半列页 gridCols === trackCount，`Math.floor(t/2)+1` 就不成立了，
        // 所以分开写：只有 hasHalf 才折半。
        slot.style.gridColumn = String(hasHalf ? Math.floor(t / 2) + 1 : t + 1);
        if (hasHalf && t % 2 === 1) slot.classList.add("tt-half");
        slot.style.gridRow = String(r + 1);
        slot.dataset.col = String(t);
        slot.dataset.row = String(r);
        const prevRow = prevRowOf.get(t);
        if (!hasReqEdges && prevRow !== undefined && prevRow === r - 1)
          slot.classList.add("tt-slot-conn");
        prevRowOf.set(t, r);
        const cells = el("div", "", "tt-cells");
        if (list.length > 1) cells.classList.add("multi");
        for (const x of list) cells.append(makeCell(x));
        slot.append(cells);
        wrap.append(slot);
      }
      // 左侧阶位带 + 换阶虚线：2026-11-21 用户 m10182 要求整块删除
      // （「你把等级分割线和等级标识删除」）。阶位改为格子右上角的 `CBAMS` 角标，
      // 见下面 makeCell 里 append 的 `.tt-tier-key`。
      // ── 前置连接线（2026-11-20 用户 m07616 第 1 条）──────────────────
      // 原话「前置连接线不清晰，查考编辑器的UI」。原来是 `.tt-slot-conn::before`
      // 一条 1px × 10px 的竖短线，既接不上、也没有箭头，看着像掉了根头发。
      // 现在照编辑器（public/skilltree-editor.js 的 drawEdges/elbowY）重画：
      //   实线折线 + 箭头 = req.prevFrom（「接在谁后面」，可跨轨道）
      //   虚线贝塞尔    = req.skills  （「要先会某个魔法」）
      // 坐标从真实 DOM 量（offsetLeft/Top 相对画布），所以跟游戏里的格子永远对齐。
      if (placed.length) {
        const drawEdges = () => {
          const box = wrap.getBoundingClientRect();
          const pt = new Map<string, { cx: number; top: number; bottom: number; l: number; r: number }>();
          wrap.querySelectorAll<HTMLElement>(".tt-cell[data-id]").forEach((cell) => {
            const b = cell.getBoundingClientRect();
            if (!b.width || !b.height) return;
            pt.set(cell.dataset.id!, {
              cx: b.left - box.left + b.width / 2,
              top: b.top - box.top,
              bottom: b.top - box.top + b.height,
              l: b.left - box.left,
              r: b.left - box.left + b.width,
            });
          });
          const rects = [...pt.entries()];
          const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          svg.setAttribute("class", "tt-edges");
          svg.setAttribute("width", String(box.width));
          svg.setAttribute("height", String(box.height));
          const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
          defs.innerHTML =
            '<marker id="tt-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#b9ac94"/></marker>';
          svg.append(defs);
          // 编辑器同款：横向那一段默认走两格中点，被别的格子挡住就往下/往上让。
          const elbowY = (ax: number, bx: number, ay: number, by: number, skipA: string, skipB: string) => {
            const cands = [by - 26, (ay + by) / 2, ay + 26];
            const x0 = Math.min(ax, bx) - 2;
            const x1 = Math.max(ax, bx) + 2;
            for (const mid of cands) {
              let hit = false;
              for (const [id, p] of rects) {
                if (id === skipA || id === skipB) continue;
                if (p.r < x0 || p.l > x1) continue;
                if (mid <= p.top - 6 || mid >= p.bottom + 6) continue;
                hit = true;
                break;
              }
              if (!hit) return mid;
            }
            return by - 26;
          };
          const addPath = (d: string, cls: string, dashed = false) => {
            const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
            p.setAttribute("d", d);
            p.setAttribute("class", cls);
            if (dashed) p.setAttribute("stroke-dasharray", "5 4");
            else p.setAttribute("marker-end", "url(#tt-arrow)");
            svg.append(p);
          };
          for (const x of placed) {
            const id = String(x.id || "");
            const me = pt.get(id);
            if (!me) continue;
            const req = (x as any).req || {};
            const froms: string[] = Array.isArray(req.prevFrom) ? req.prevFrom : [];
            for (const fid of froms) {
              const src = pt.get(fid);
              if (!src) continue;
              const ay = src.bottom + 2;
              const by = me.top - 3;
              if (by <= ay) continue;
              const mid = Math.abs(src.cx - me.cx) < 2 ? 0 : elbowY(src.cx, me.cx, ay, by, fid, id);
              const d =
                mid === 0
                  ? `M${src.cx} ${ay} L${me.cx} ${by}`
                  : `M${src.cx} ${ay} L${src.cx} ${mid} L${me.cx} ${mid} L${me.cx} ${by}`;
              addPath(d, "tt-edge");
            }
            const sk: string[] = Array.isArray(req.skills) ? req.skills : [];
            for (const sid of sk) {
              const src = pt.get(sid);
              if (!src) continue;
              const ay = src.bottom + 2;
              const by = me.top - 3;
              if (by <= ay) continue;
              addPath(
                `M${src.cx} ${ay} C${src.cx} ${ay + 60} ${me.cx} ${by - 60} ${me.cx} ${by}`,
                "tt-edge dim",
                true,
              );
            }
          }
          wrap.querySelector("svg.tt-edges")?.remove();
          wrap.append(svg);
        };
        // 第一次要等布局稳定（图片还没 load 时格子高度会跳），再量一次保险。
        requestAnimationFrame(() => {
          drawEdges();
          setTimeout(drawEdges, 320);
        });
      }
      col.append(wrap);
    }
    body.append(col);
    // 顶栏（点池 / 说明 / 分类页签）+ 这一页的列头钉住，只有下面的层级列表滚。
    splitPanelScroll(body, ".progress-head, .panel-section, p.subtle, .tab-bar");
  }

  /** 点技能树里的一个格子：技能走 learn_skill、配方技法走 unlock_alchemy_node。 */
  function openTreeDetail(x: any) {
    const isNode = x._kind === "node";
    const iconSrc = isNode
      ? x.recipeId
        ? `/assets/good-${x.recipeId}.webp`
        : x.cat === "scroll"
          ? "/assets/good-scroll_gather.webp"
          : x.cat === "gear"
            ? "/assets/good-gear_staff.webp"
            : "/assets/good-potion_heal.webp"
      : `/assets/el-${x.icon}.webp`;
    // 2026-11-25 用户 m16179 模板原文是「需求：炼金点 x 1」，点数名词在前
    // （他写的是「炼金点 x 1」而不是「1 炼金点」）——照他的字面顺序。
    // 按钮文字仍用「点亮 · 1 战斗点」这种读法，所以另留一个 costShort。
    const cost = isNode ? "炼金点 x 1" : x.pool === "alchemy" ? "炼金点 x 1" : "战斗点 x 1";
    const costShort = isNode ? "1 炼金点" : x.pool === "alchemy" ? "1 炼金点" : "1 战斗点";
    // 2026-11-20 用户 m07185：他给战斗技能写的那批机制（首回合多打一下 / 每次攻击
    // 追加 40% 一击 / 附带随机元素伤害 / 无视防御 / 某系 +20% / 需同阶神术配合）原来
    // **只在辅助技（life）上显示**，攻击技那一支只印「攻击 ×1.7」就完了 —— 点开「奥义·
    // 虚空湮灭」完全看不出它无视防御。现在攻击技也走 effectText（describeSkill 生成的
    // 那一整串），它自带「攻击 ×P」和结尾的属性括号，所以不再单独补 power / series，
    // 否则会变成「战技 · 攻击 ×1.21 · 破防 6% · （战技）」这种重复。
    // 2026-11-20 用户 m09721：「物攻就是物攻，魔攻就是魔攻」—— 兜底文案也不能再写
    // 笼统的「攻击 ×N」，得跟 describeSkill 一个口径（复合技拆物攻+魔攻两段）。
    const attrParts = String(x.attr || "").split("·").map((s: string) => s.trim()).filter(Boolean);
    const composite = attrParts.includes("战技") && attrParts.some((s: string) => s !== "战技");
    // 2026-11-25 用户 m14743：复合技按真实结算拆两行写（伤害/魔伤各一段），
    // 不再写「基础 A~B + 物攻×c + 魔攻×d · 基础按物理60%/魔法40%分别过防」那一长串
    // —— 在窄栏里必折行。与服务端 describeSkill 同一个口径。
    const powerLine = x.damageMax > 0
      ? composite
        ? `伤害 ${Math.round(x.damageMin * 0.6)}~${Math.round(x.damageMax * 0.6)}${x.atkScale ? ` + 物攻×${x.atkScale}` : ""} · ` +
          `魔伤 ${Math.round(x.damageMin * 0.4)}~${Math.round(x.damageMax * 0.4)}${x.magScale ? ` + 魔攻×${x.magScale}` : ""}`
        : `伤害 ${x.damageMin}~${x.damageMax}${x.atkScale ? ` + 物攻×${x.atkScale}` : ""}${x.magScale ? ` + 魔攻×${x.magScale}` : ""}`
      : composite
        ? `物攻 ×${Math.round(x.power * 0.6 * 100) / 100} + 魔攻 ×${Math.round(x.power * 0.4 * 100) / 100}`
        : x.element === "magic"
          ? `魔攻 ×${x.power}`
          : `物攻 ×${x.power}`;
    const effectLine =
      x.effectText || (x.kind === "attack" && (x.damageMax > 0 || x.power) ? powerLine : "辅助");
    // 2026-11-22 用户 m08192：「不是流派 是属性 上面和下面重复了 直接上面显示属性
    // 战技·暗影 就行了」⇒ 详情卡原来有两处说属性：
    //   ① 上面一行写「流派：战技」（那其实是 series，不是属性）
    //   ② effectText 末尾又带一个「（战技·暗影）」（那才是真属性 attr）
    // 用户要的是：**上面那一行直接显示完整属性「战技·暗影」**，下面别再重复一个括号。
    // 所以这里取 attr 优先（职业精通那批 attr 是「采集/炼金」，显示出来也正确），
    // 并把 effectText 末尾那个与之相同的括号去掉。
    const attrLine = String(x.attr || x.series || "").trim();
    // 2026-11-25 用户 m15202：「属性那边，如果是被动技能就显示被动就行了」
    // ⇒ kind !== "attack" 的（辅助/被动技）属性列直接印「被动」，不印「战技·元素」。
    const passive = x.passive === true || x.kind !== "attack";
    const attrText = passive ? "被动" : attrLine;
    // 2026-11-25 用户 m15202：「消耗这边，不要放到效果里面，单独起一行 消耗 : SP 6 + MP 6」
    // ⇒ 服务端现在给 costText，这里把它从效果串里剔掉，改由单独一行显示。
    const costText = String(x.costText || "").trim();
    const effectNoAttr = String(
      attrLine
        ? String(effectLine).replace(new RegExp(`\\s*（${attrLine.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}）\\s*$`), "")
        : String(effectLine),
    )
      // 去掉括号后末尾会剩下一个「 · 」分隔符（如「消耗 体力 6 + 魔力 6 ·」），一并收掉
      .replace(/\s*·\s*$/, "")
      // 2026-11-25：消耗那一段从效果里摘掉（前端另有「消耗」一行）
      .replace(/\s*·\s*消耗[^·]*$/, "")
      .replace(/^消耗[^·]*·\s*/, "")
      .trim();
    // 2026-11-25 用户 m16301：「这个也不需要因为上面已经有Lv40的说明了」
    // ⇒ 原来这里拼的「三阶 / 战斗 Lv. 40 才学得动」既跟「前置」重复、
    //   又盖住了外层同名函数 tierLine，整段撤掉。
    // 2026-11-20 用户 m09589：「还有 技能前置技能没写」
    // ⇒ 前置那句服务端早就算好了（skilltree-data.mjs 的 describeReq → 布局里每节点的
    //   reqText，经 progress.mjs 的 place() 吐到快照里），前端一次都没读过。
    //   没有前置时 describeReq 返回「没有前置」，这里原样摆出来，不留空行。
    const reqLine = String(x.reqText || "").trim();

    // 2026-11-25 用户 m15307（配方节点）：四条一起改 ——
    //   ①「属性 改成 类型 : 装备/药水/....」
    //   ②「前置 改成和技能的说明一样」⇒ 走同一套 reqText（Lv. 20 / 学会「X」）
    //   ③「配方这行不要」
    //   ④「效果部分直接显示装备的属性，别人要知道你这个装备什么属性才看值不值得学习」
    // ⇒ 配方节点不再用「属性/效果=辅助」那套技能字段，单独铺一张行表。
    // 2026-11-25 用户 m16179 给了配方/技能卡的最终模板：
    //   需求：炼金点 x 1
    //   类型：装备·头部
    //   效果：魔攻+1 / 魔防+1 / 速度+6
    //   前置：炼金 Lv.20 / 学会「XXXX」（没有前置就显示「无」）
    //   说明：XXXXXX（介绍如果有）
    // 并说「不要这个描述 点一下就用 1 战斗点 把它点亮。」⇒ 底部那句点亮提示整段删掉。
    // 用户 m16301（奥术冲击截图）：「这个也不需要因为上面已经有Lv40的说明了」
    // ⇒ 卡片头上那行「三阶 / 战斗 Lv. 40 才学得动」跟「前置」重复，meta 置空。
    if (isNode) {
      const catLabel = String(x.catLabel || "配方").trim();
      const nodeEffect = String(x.effectText || "").trim();
      const nodeReq = String(x.reqText || "").trim();
      const nodeDesc = String(x.desc || "").trim();
      showDetail({
        label: x.label,
        icon: iconSrc,
        meta: "",
        rows: [
          // 2026-11-25 用户 m15224：「点池改成需求」
          { k: "需求", v: cost },
          { k: "类型", v: catLabel },
          ...(nodeEffect ? [{ k: "效果", v: nodeEffect }] : []),
          // 用户 m16179 模板里前置是无条件出现的（没有就写「无」），不留空。
          { k: "前置", v: nodeReq || "无" },
          ...(nodeDesc ? [{ k: "说明", v: nodeDesc }] : []),
        ],
        // 用户 m16179 否掉了「可以点亮」那句提示（按钮已经在下面了）。
        // 灰着的原因要留，但 `x.why` 里混着两种：一种是「二阶 / 炼金 Lv. 20 才学得动」
        // —— 跟上面的「前置：Lv. 20」一字不差，用户 m16301 明确说不要；
        // 另一种是「点池不够」这类前置里没有的信息，要留。按「才学得动」结尾过滤。
        effect:
          !(x.learned || x.unlocked) && !x.canLearn && !/才学得动\s*$/.test(String(x.why || ""))
            ? x.why || ""
            : "",
        desc: "",
        action: !(x.learned || x.unlocked) && x.canLearn
          ? {
              text: `点亮 · ${costShort}`,
              run: async () => {
                const ok = await command("unlock_alchemy_node", { nodeKey: x.key });
                if (ok) {
                  notice("点亮了「" + x.label + "」。");
                  refresh();
                }
              },
            }
          : undefined,
        share: undefined,
      });
      return;
    }

    showDetail({
      label: x.label,
      icon: iconSrc,
      // 用户 m16301：阶位和 Lv 已经在「前置」里了，头上不再重复一行。
      meta: "",
      rows: [
        // 2026-11-25 用户 m15224：「点池改成需求」
        { k: "需求", v: cost },
        ...(attrText ? [{ k: "属性", v: attrText }] : []),
        { k: "效果", v: effectNoAttr },
        ...(costText ? [{ k: "消耗", v: costText }] : []),
        { k: "前置", v: reqLine || "无" },
        // 用户 m16179 模板的最后一段：技能风味介绍（生成器写的那句）。
        ...(String(x.desc || "").trim() ? [{ k: "说明", v: String(x.desc).trim() }] : []),
      ],
      // 跟配方卡同一口径：点亮提示删了，「为什么灰着」留，但「才学得动」
      // 那句跟「前置」重复（m16301），过滤掉。
      effect:
        !x.learned && !x.canLearn && !/才学得动\s*$/.test(String(x.why || "")) ? x.why || "" : "",
      desc: "",
      action: !x.learned && x.canLearn
        ? {
            text: `点亮 · ${costShort}`,
            run: async () => {
              const ok = await command("learn_skill", { skillId: x.id });
              if (ok) {
                notice("点亮了「" + x.label + "」。");
                refresh();
              }
            },
          }
        : undefined,
      share: { kind: "skill" as const, id: x.id },
    });
  }

  /** 天赋：四系，每系 5 个，每个 3 级。 */
  // ── 天赋页（用户 m03848 全面改版）────────────────────────────
  // 原话：「这个是天赋，20个天赋，每个只加一点，不要3点或者4系
  //   每个系8个技能这样最多点出2系+1系一半就行了，除了等级之外，
  //   以后成就也可以加天赋点，这样就更灵活
  //   改成垂直排列加上占位图标，不用等级限制，反正每5级一个天赋点」
  // ⇒ 31 个格子竖着排（一系一列、每条一行），每个只 1 点；
  //   满格打勾、未满画空点、没接效果的画占位灰槽。
  function talentPage(tp: any) {
    if (!tp) {
      body.append(el("p", "天赋还没算出来。", "subtle"));
      return;
    }
    const p = tp.points || { total: 0, spent: 0, left: 0 };
    body.append(section(`天赋 · 已投 ${p.spent} / ${p.total} 点（剩 ${p.left}）`));
    body.append(
      el(
        "p",
        `每 5 级给 1 点，满级 100 级一共 20 点。四系各 ${8} 个，一个只占 1 点 —— 20 点够点满 2 系 + 第 3 系 4 个，所以得挑。`,
        "subtle",
      ),
    );
    const branches: any[] = tp.branches || [];
    const wrap = el("div", "", "talent-cols");
    for (const b of branches) {
      const col = el("div", "", "talent-col");
      col.append(el("h4", b.label, "talent-col-head"));
      if (b.desc) col.append(el("p", b.desc, "talent-col-desc"));
      const list = el("div", "", "talent-list");
      for (const t of b.talents || []) {
        const row = el("button", "", "talent-row") as HTMLButtonElement;
        row.type = "button";
        if (t.placeholder) row.classList.add("is-empty");
        else if (t.rank >= t.max) row.classList.add("is-taken");
        else if (!t.canRank) row.classList.add("is-locked");
        // 2026-11-29 用户 m03712「不点第一层第二层不允许点」：
        // 顺序没轮到的格子单独一个样式（比「点数不够」更明确——不是没点，是得先点上面那个）
        if (t.needLabel && t.rank < t.max) {
          row.classList.add("is-need");
          row.title = `要先点上一层的「${t.needLabel}」`;
        }
        // 占位图标（用户「加上占位图标」）：还没配图的就用 talent-placeholder
        const thumb = image(`/assets/${t.icon || "talent-placeholder"}.webp`, t.label || "空槽位");
        thumb.className = "talent-thumb";
        row.append(thumb);
        const info = el("div", "", "talent-row-info");
        info.append(el("span", t.label || "空槽位", "talent-row-name"));
        // 说明不进格子（跟技能树同一条规矩：树上只显示图标 + 名字，
        // 明细放右边那栏）。四列并排时一行只有 150px，塞两行小字名字就全被截断了。
        row.append(info);
        // 右边那颗点：点了填实，没点画个空圈
        if (!t.placeholder) {
          row.append(el("i", "", t.rank >= t.max ? "talent-dot on" : "talent-dot"));
        } else {
          row.append(el("i", "", "talent-dot ghost"));
        }
        if (!t.placeholder) {
          row.onclick = () => {
            showDetail({
              label: t.label,
              icon: `/assets/${t.icon || "talent-placeholder"}.webp`,
              // 2026-11-20 用户 m09555：逐行。
              meta: "",
              rows: [
                { k: "分类", v: b.label },
                { k: "状态", v: t.rank >= t.max ? "已点" : t.needLabel ? "没轮到" : "未点" },
                { k: "等级", v: `${t.rank} / ${t.max}` },
                ...(t.needLabel && t.rank < t.max ? [{ k: "前置", v: `先点「${t.needLabel}」` }] : []),
              ],
              effect: t.desc || "",
              desc:
                t.rank >= t.max
                  ? "已经点过了。"
                  : t.needLabel
                    ? `天赋要按顺序点：先点上一层的「${t.needLabel}」，这一格才开。`
                    : t.canRank
                      ? "点一下投 1 点。"
                      : "天赋点不够了，升级或者等成就给点。",
              action:
                t.rank < t.max && t.canRank
                  ? {
                      text: "投 1 点",
                      run: async () => {
                        if (await command("upgrade_talent", { talentId: t.id })) {
                          notice("「" + t.label + "」已点亮。");
                          refresh();
                        }
                      },
                    }
                  : undefined,
            });
          };
        }
        list.append(row);
      }
      col.append(list);
      wrap.append(col);
    }
    body.append(wrap);
    splitPanelScroll(body, "p.subtle, .panel-section");
  }

  /** 全部技能：老那一屏，按六系筛，只展示不给学（学靠技能树/小卖部/周委托）。 */
  function skillList(w: any) {
    const all: any[] = w.workshop.skills || [];
    const owned = all.filter((s: any) => s.owned);
    body.append(
      el(
        "p",
        "技能买来就会，不用再练。工会小卖部有技能书，周委托也会送一个。",
        "subtle",
      ),
    );

    // 按五类分标签（战斗/元素/生命/星空/炼金），点一下就筛。
    // 用户 m02001「不要全部分类」：原来是 combat/archery/magic/alchemy/life/music/tail 七类。
    const CAT_ORDER = ["combat", "element", "life", "star", "alchemy"];
    const groups = new Map<string, any[]>();
    for (const s of all) {
      const cat = s.group || "combat";
      if (!groups.has(cat)) groups.set(cat, []);
      groups.get(cat)!.push(s);
    }
    const cats = CAT_ORDER.filter((c) => groups.has(c));
    // 用户 m07096「不要全部分类」：这里原来还挂着一颗「全部」，
    // 和技能树页对齐 —— 只留真实分类，进去默认落在第一个分类上。
    if (!skillTab || !cats.includes(skillTab)) skillTab = cats[0] || "combat";
    body.append(
      tabs(
        cats,
        (c) => groups.get(c)?.[0]?.groupLabel || c,
        skillTab,
        (c) => {
          skillTab = c;
          refresh();
        },
      ),
    );

    body.append(
      section(`技能 · 已学会 ${owned.length} / 共 ${all.length} 个`),
    );
    for (const cat of cats) {
      if (skillTab && skillTab !== cat) continue;
      const list = groups.get(cat)!;
      const got = list.filter((s: any) => s.owned).length;
      body.append(el("p", `${list[0].groupLabel || cat} · ${got}/${list.length}`, "subtle"));
      const sgrid = el("div", "", "item-grid");
      for (const s of list) {
        const card = el("button", "", "item-card skill-card") as HTMLButtonElement;
        card.type = "button";
        paintTier(card, s.tier);
        // 没学会的压暗（复用配方架那套 .tier-locked 的视觉），一眼分出「有 / 没有」。
        if (!s.owned) card.classList.add("tier-locked");
        if (s.icon) card.append(image(s.icon, s.label));
        // 用户 m03043 第③条：三行制 —— 图标 / 名称 / 类型彩色标签。
        // 「已学会/未学会」不再写文字（第⑤条原文：「图标变亮或者置灰就已经体现了」），
        // 没学会的整张走 `.tier-locked` 压暗。
        // 用户 m00188 任务包 1（卡片三行收尾）：原来这里还多塞了「效果」和「需法杖」
        // 两行小字，和储物箱那边的品类/价值行一样，破坏了「图标/名称/类型」的统一。
        // 效果、武器要求都在简介条里（meta 与 effect 都写了），卡上只靠 hover 提示补齐。
        card.append(
          el("span", s.label),
          kindTag("skill", s.groupLabel || s.catLabel || "技能"),
        );
        // 用户 m03043 第①条：阶位文字标签撤掉，边框已表达；技能不设等级门槛，所以无第二行。
        appendTier(card, s.tier);
        // 技能仓库这一屏也要标出「这类技能要手里拿什么」，
        // 不然买了魔法书却没杖，进战斗才发现放不出来。
        // 现在不占卡片行数：用不了的压暗 + 悬停说明 + 简介条那句都还在。
        if (s.usable === false) card.classList.add("skill-unusable");
        // 2026-11-19 用户 m01637：「未解锁这边描述改成 需要近战武器 / 需要魔法武器 /
        // 需要远程武器，已经满足条件的就显示可以使用」—— 这一页卡片仍按 m00188
        // 的三行制（图标/名称/类型），不额外加行，只把悬停提示和简介条换成新说法。
        const need = skillNeedLabel(s);
        if (need) {
          card.title = s.usable === false ? `需要${need}，放了也用不出` : `可以使用（需要${need}）`;
        }
        card.onclick = () =>
          showDetail({
            label: s.label,
            icon: s.icon || "",
            // 2026-11-20 用户 m09555：原来全挤成一串，拆成逐行。
            meta: "",
            rows: [
              { k: "分类", v: s.groupLabel || s.catLabel || "" },
              { k: "状态", v: s.owned ? "已学会" : "还没学会" },
              ...(s.source === "gear" ? [{ k: "来源", v: "现在靠装备临时有" }] : []),
              ...(s.source === "set" ? [{ k: "来源", v: "集齐套装自带" }] : []),
              {
                k: "使用",
                v:
                  s.usable === false
                    ? `需要${need || "对应武器"}，放了也用不出`
                    : need
                      ? `可以使用（需要${need}）`
                      : "可以使用",
              },
              ...(s.owned ? [] : [{ k: "学处", v: `${s.tierLabel}技能，工会小卖部 / 周委托` }]),
            ],
            effect: s.effectText || "",
            desc: s.desc || "",
            share: { kind: "skill" as const, id: s.id },
          });
        sgrid.append(card);
      }
      body.append(sgrid);
    }
    splitPanelScroll(body, "p.subtle, .tab-bar");
  }

  // ── 料理台：今天冰箱里有什么 ──────────────────────────
  function counter(w: any) {
    body.append(goldLine(w));
    body.append(
      el(
        "p",
        "料理台上摊着今天的食材。药水和成品都在展示架上。",
        "subtle",
      ),
    );
    const items = (w.kitchen?.items || []).filter(
      (f: any) => f.availableToday !== false,
    );
    // 2026-12-01 用户 m04241「不存在的不要显示出来」：没有菜单日就不印那个「—」，
    // 只留「N / 12 份」。
    const menuHead = ["今日菜单", w.kitchen?.menuDay].filter(Boolean).join(" · ");
    body.append(section(`${menuHead} · ${w.kitchen?.total ?? 0} / 12 份`));
    if (!items.length) {
      body.append(el("p", "冰箱空了，先放点吃的。", "subtle"));
    } else {
      const grid = el("div", "", "item-grid");
      for (const f of items) {
        const card = el("div", "", "item-card");
        card.append(
          image(f.icon || "/assets/" + f.id + "-v1.svg", f.label),
          el("span", f.label),
          el("small", "剩 " + f.count + " 份"),
        );
        card.onclick = () =>
          showDetail({
            label: f.label,
            icon: f.icon || "/assets/" + f.id + "-v1.svg",
            // 2026-11-20 用户 m09555：逐行。
            meta: "",
            rows: [
              { k: "数量", v: "剩 " + f.count + " 份" },
              // 2026-12-01 用户 m04241：饱食未知就不印「+?」这一行。
              ...(f.gain != null ? [{ k: "饱食", v: "+" + f.gain }] : []),
            ],
            effect: "",
            desc: "冰箱里的存货，喂给她吃。",
          });
        grid.append(card);
      }
      body.append(grid);
    }
    const openFridge = el("button", "去冰箱放食物") as HTMLButtonElement;
    openFridge.type = "button";
    openFridge.onclick = () => {
      (document.getElementById("feed") as HTMLButtonElement | null)?.click();
    };
    body.append(openFridge);
    splitPanelScroll(body, ".gold-line, p.subtle, .panel-section");
  }

  return {
    show(name: string) {
      // 用户 m05744 第 4 条：常驻菜单扩成「装备 / 工具 / 技能 / 天赋 / 配方 / 图鉴 / 怪物」。
      // 「工具」和「天赋」不是独立的页，它们分别是装备页的工具栏模式、技能页的第三颗页签，
      // 所以这里把菜单名翻译成「哪一页 + 哪一副面孔」，免得在 #menuBar 里塞两套入口。
      if (name === "tool") {
        gearMode = "tool";
        spot = "gear";
      } else if (name === "talent") {
        progressTab = "talents";
        spot = "train";
      } else {
        if (name === "gear") gearMode = "gear";
        if (name === "train") progressTab = "skills";
        spot = name;
      }
      picked = [];
      recipeId = null;
      brewOpen = false;
      innMode = false;
      refresh();
    },
    // 旅社借锅（用户 m03131）：进炼金大锅，但开火走「旅社的锅」那条限定。
    cookInn() {
      spot = "cauldron";
      picked = [];
      recipeId = null;
      brewOpen = false;
      innMode = true;
      refresh();
    },
    // 弹窗关掉时由 main.ts 调（用户 m00476 第 7 条）：把简介和投料一起清掉，
    // 否则下一次开别的面板，右边还挂着上一条的简介。
    reset() {
      detail = null;
      equipPicker = false;
      pickSlot = "";
      cauldronTab = "";
      brewOpen = false;
      body.closest("dialog")?.querySelectorAll(".equip-picker").forEach((n) => n.remove());
      picked = [];
      precPicked = [];
      componentPicked = {};
      recipeId = null;
      batch = 1;
      // 分类也跟着回默认，否则下次开门还停在上次那个分类里，会让人以为东西丢了。
      recipeTab = "";
      cauldronTab = "";
      chestTab = "";
      gearTab = "";
      innMode = false;
    },
  };
}
