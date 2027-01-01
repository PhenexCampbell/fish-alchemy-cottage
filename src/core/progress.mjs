/**
 * 进度 / 技能树 / 配方来源（2026-11-17）
 *
 * 用户 m03928：「天赋树 UI 技能图标，新加的素材，配方，任务设计，四叶草系列和魔女武装需要分步合成，
 *               新的地图配置器等等等 很多呢先做了」
 * 用户 m03974：「配方是 炼金技能树学一部分，然后特殊的任务，或者商店买，
 *               什么采集加成的都是技能点的，只有配方是可以买的，自己学的和可以买的比例你掌握好」
 *             「另外 炼金技能用的是炼金等级的技能点和战斗无关别搞混淆了」
 *
 * ⇒ 两条点池彻底分开：
 *     战斗点 = 战斗等级（每级 1 点，满级 100），只点战斗技能树（145 条）
 *     炼金点 = 炼金等级（每级 1 点，满级 100），只点炼金技法树（24 个技法节点）
 * ⇒ 配方三个来源：技法节点解锁（免费，花炼金点）/ 特殊任务 / 商店金币买。
 *     比例：技法节点 ~44%，商店 ~48%，任务 ~8%。
 *
 * 技能树前置规则（用户 m03118 第 1 条原话）：
 *   「你必须加了前置才能解锁下一个火系技能，如果不用前置的需要比如点满5点火系就能学，
 *     不点水系就不能解锁水系，星辰这种高阶才有的就到阶解锁，然后下一级才需要点满5点」
 *   + 「5级一层，除了前置点，等级必须也够才行」
 */
import {
  SKILLS,
  SKILL_TIER,
  SKILL_ICON,
  RECIPES,
  recipeTier,
  // 成就专属配方（2026-11-24 用户 m00360）要按 effect 判定，不能只看 id 前缀，
  // 所以这里得拿当初那个 map 查一遍。之前 progress.mjs 只用了 recipeTier。
  recipe,
  RECIPE_DESC,
  // 四叶草 77 条赋色变体只在 CLOVER_VARIANT_ROWS / CLOVER_MAP 里，不在 RECIPES 里；
  // QUEST_RECIPES 必须把它们一并算进任务专属，否则来源标签是空的（2026-11-24 修）。
  CLOVER_VARIANT_ROWS,
  // 用户 m07519：「辅助技能你都没给效果」—— 卡片上只写「辅助」看不出加了什么，
  // 得把 describeSkill() 那句「血量 +7 · 魔防 +2」挂到节点上给前端用。
  describeSkill,
  // 2026-11-25 用户 m15202：消耗单独一行，别塞在「效果」里。
  describeCost,
  // 2026-11-25 用户 m15307：配方节点的「效果」要直接写成品属性（才知道值不值得学）。
  describeEffect,
  // 2026-11-25 用户 m16179：卡片最后一行「说明：XXXXXX（介绍如果有）」读的就是这句。
  recipeDesc,
  // 2026-11-25 用户 m16179 模板「类型：装备·头部」：装备要带上部位名。
  GEAR_KIND_LABEL,
  // 2026-11-18 用户 m00516「B A档」：职业精通（炼金加成/采集加成）11 条的 id，
  // 数据在 alchemy.mjs 的 PROFICIENCY_SKILLS 里，这里只拿 id 认归属，别把表再抄一遍。
  PROFICIENCY_SKILL_IDS,
  // 套装技能（甩尾）不进战斗技能树 —— 集齐装备自动带，不是点出来的。
  isSetSkill,
} from "./alchemy.mjs";
import {
  tierOfLevel,
  tierMinLevel,
  TIER_LABEL,
  MAX_LEVEL,
} from "./levels.mjs";
// 技能树的「位置 / 阶位 / 前置」是编辑器摆的（2026-11-19 用户 m01884），
// 这里只读不移，布局文件不存在就一切照老规则走。
import { layoutNodeOf, layoutRaw, layoutTierOf } from "./skilltree-runtime.mjs";
// 布局的分组常量 / describeReq 下沉到 skilltree-layout-base.mjs（无环基础模块），
// 这样 progress ↔ skilltree-data 之间不再互相 import。
// 2026-11-20 用户 m09721：布局里的 reqText 用 describeReq 现算，别读上次保存的旧句。
import { TREE_GROUPS, GROUP_LABEL, describeReq } from "./skilltree-layout-base.mjs";
export { TREE_GROUPS, GROUP_LABEL, describeReq };
// 2026-11-24 用户 m04487：累计成就点里程碑额外发战斗点/炼金点，点池要把它算进去。
import { achievementBonusPoints } from "./achievements.mjs";
// 2026-11-24 用户 #e0b58f88：任务奖励也发战斗点/炼金点，记在 w.tasks.points 里，一并加进点池。
import { taskBonusPoints } from "./tasks.mjs";
// 2026-11-27 用户：「撤掉（任务链部件图纸在铁匠铺上架），另外加上规则以防以后再出现这种问题」。
// ⇒ 任务链实际发出的配方一律以 RECIPE_SOURCE 为准判成 quest，不再让各售卖点
//   靠 recipeId 前缀或手抄名单去猜。quests.mjs 没有任何 import，不会成环。
import { QUEST_CHAINS, QUEST_START_RECIPES } from "./quests.mjs";

// ── 一、技能分系（同一系里按阶排成链） ────────────────────
// 技能表只认设定集（用户 m03384 逐字贴了《技能精通.txt》全书、m03386「删掉之前版本的技能」），
// 所以每条技能都带 attr（括号里那个属性，如「烈焰」「战技·星辰」），分系直接读它。
// 「战技·X」算「战技」系，但 X 也会作为副系，让「点满5点星辰」这种跨系解锁成立。
// 设定集里有几处写成近义/错字，跟生成器 `_gen_skillbook.mjs` 用同一张别名表归一，
// 否则「斩击」「暴风」「治疗」「毒液」会各占一列，一列只剩一两个格子。
const SERIES_ALIAS = {
  斩击: "战技",
  暴风: "风暴",
  治疗: "神圣",
  毒液: "特殊",
};

function normSeries(s) {
  const t = String(s || "").trim();
  return SERIES_ALIAS[t] || t;
}

export function seriesOf(id) {
  const sk = SKILLS[id];
  if (!sk) return "combat";
  const attr = String(sk.attr || "").trim();
  if (attr) {
    const parts = attr.split("·").map((s) => s.trim()).filter(Boolean);
    // 「战技·星辰」→ 主系战技，副系星辰（副系由 seriesAliasesOf 给）
    if (parts.length) return normSeries(parts[0]);
  }
  return normSeries(sk.srcCat || sk.cat) || "combat";
}

// 一条技能可以同时属多个系（用于「点满 5 点某系」的判定）
export function seriesAliasesOf(id) {
  const sk = SKILLS[id];
  if (!sk) return [];
  const attr = String(sk.attr || "").trim();
  if (!attr) return [normSeries(sk.srcCat || sk.cat || "combat")];
  return attr
    .split("·")
    .map((s) => normSeries(s))
    .filter(Boolean);
}

// ── 二、技能树：五列（战斗 / 元素 / 生命 / 星空 / 炼金） ───────
// 用户 m02001：「把技能树改成魔兽世界这种样式 / 不要全部分类 /
//               按照之前设置的 战斗/元素/生命/星空/炼金 分类」
// 用户 m02016：「炼金技能就是配方+炼金加成+采集加成，你配方呢？？？」
// ⇒ 炼金那一列必须同时有三样东西：
//    ① 配方技法节点（ALCHEMY_TREE，一点解锁一批配方）
//    ② 炼金加成（炼金精通 / 锻造）
//    ③ 采集加成（矿工直觉 / 钓鱼老手 / 辨草）
//   加成类技能也在炼金列里，但花的是**炼金点**（不是战斗点）。
// 战斗点能点的四组（炼金单算，花炼金点）
const BATTLE_GROUPS = new Set(["combat", "element", "life", "star"]);

// 炼金列 = 配方节点（ALCHEMY_TREE，一条配方一个点）+ 职业精通技能。
// 2026-11-17 用户 m03386「删掉之前版本的技能」把旧版 10 条手写加成（炼金精通/锻造/
// 矿工直觉/钓鱼老手/辨草…）全删了，说技能表只认设定集《技能精通.txt》——
// 而设定集里真有这一类，只是**不在**「战技&魔法」段，而在上面的「职业精通&技能」段
// （第 12 行采集类 4 条、第 15 行炼金类 7 条）。
// 2026-11-18 用户 m00516 的 B 选「A档 = 11 类全做」，所以这 11 条现在补回来了，
// 「炼金 = 配方 + 炼金加成 + 采集加成」到这里才齐（用户 m02016 定的口径）。
// 数据表在 alchemy.mjs 的 PROFICIENCY_SKILLS，这里只认 id。
const ALCHEMY_SKILL_IDS = new Set(PROFICIENCY_SKILL_IDS);

function groupOf(id) {
  if (ALCHEMY_SKILL_IDS.has(id)) return "alchemy";
  const sk = SKILLS[id];
  if (!sk) return "combat";
  const g = sk.cat;
  if (BATTLE_GROUPS.has(g)) return g;
  // 旧技能才有 archery/magic/music/alchemy 这些 cat，新表只有上面的四组；
  // 留着是给老存档里学过的旧 id 兜个底，别让它们掉进「炼金」或空组。
  if (g === "alchemy") return "element";
  if (g === "archery") return "combat";
  if (g === "magic") return "element";
  if (g === "music" || g === "life") return "life";
  return "combat";
}

// 「全部技能」那一页也按同样的五类分组（用户 m02001「不要全部分类」）。
// 单独导出而不是让前端自己去推断 —— 前端推断就会和技能树的分法走偏
// （技能树那边炼金列还混着配方技法节点，这里只有技能）。
export function treeGroupOf(id) {
  return groupOf(id);
}

export const SKILL_TREE = (() => {
  const nodes = {};
  for (const id of Object.keys(SKILLS)) {
    const sk = SKILLS[id];
    // gather（采集加成）也要进树 —— 用户 m02016 明说「采集加成」属于炼金技能
    if (!sk || (sk.kind !== "attack" && sk.kind !== "life" && sk.kind !== "gather")) continue;
    // 套装技能（2026-11-24 用户 m00571 的甩尾）不进战斗技能树：
    // 它不是「点出来的」，是集齐鲸鱼八件自动带上的。塞进树里会多一个
    // 永远点不亮的节点，而且树的布局是用户在编辑器里排的，不能自己长格子。
    if (isSetSkill(id)) continue;
    const group = groupOf(id);
    if (TREE_GROUPS.indexOf(group) < 0) continue;
    // 技能阶位以编辑器布局为准（2026-12-13，延续 m12923「统一一下」）；
    // 布局里没这条才回落到技能表里的阶位。
    const tier = layoutTierOf(id) ?? (SKILL_TIER[id] || 1);
    const series = seriesOf(id);
    nodes[id] = {
      id,
      label: sk.label,
      group,
      series,
      tier,
      cost: 1,
      layer: Math.ceil(tierMinLevel(tier) / 5),
      icon: SKILL_ICON[id] || "physical",
      kind: sk.kind,
      // 2026-11-19 任务包 8：技能树里职业精通要看「采集/炼金/料理/文艺/实用/鉴定/制作/战斗」
      // 各自分列，前端 seriesKeyOf 读的就是这个字段。SKILLS 里战技/魔法那些没有 attr，
      // 给个空串，前端会回落到按 series 分。
      attr: sk.attr || "",
      power: sk.power || 0,
      // 用户 m07519：辅助技能要学会前就看得到「加了什么」（血量 +7 · 魔防 +2 这种）。
      effectText: describeSkill(id),
      // 2026-11-25 用户 m15202：「消耗这边，不要放到效果里面，单独起一行」⇒
      // 详情卡拿这个字段单独摆一行「消耗」，并从效果里剔掉那段。
      costText: describeCost(id),
      // 2026-11-25 用户 m15202：「属性那边，如果是被动技能就显示被动就行了」
      // ⇒ kind 是 life 的（辅助/被动）直接标「被动」，不印「战技·元素」这种属性。
      passive: sk.kind !== "attack",
      // 2026-11-25 用户 m16179 的新模板最后一行是「说明：XXXXXX（介绍如果有）」，
      // 但技能表里那句 desc 是**生成器按字段拼的机制句**（「元素系魔法，基础伤害 7～13
      // + 魔攻×0.75。」），跟上面「效果」那一行完全是同一件事，「说明」再印一遍就是重复；
      // 更要命的是 normalizeMagic() 归过一轮之后前半段数字还是旧的
      // （世界终结：效果 1256~2094，desc 1327~2212），会当场对不上。
      // ⇒ 只保留真正的风味句，这种「X系魔法/战技/的辅助招式」机制句一律不往「说明」里送。
      desc: /^.{0,6}系(魔法|战技|的辅助招式)/.test(String(sk.desc || "")) ? "" : sk.desc || "",
      // 炼金列里的技能花炼金点
      pool: group === "alchemy" ? "alchemy" : "battle",
    };
  }
  return nodes;
})();

// 系内链：同系按 (tier, 名字) 排序
export const SERIES_CHAIN = (() => {
  const m = {};
  for (const n of Object.values(SKILL_TREE)) {
    (m[n.series] = m[n.series] || []).push(n);
  }
  for (const k of Object.keys(m)) {
    m[k].sort((a, b) => a.tier - b.tier || a.id.localeCompare(b.id));
  }
  return m;
})();

// ── 三、炼金技法树（一条配方一个节点） ────────────────
// 2026-11-17 用户 m02472 第 4 条原话：
//   「把所有配方都拉出来，一个配方一个技能点
//     （四叶草和魔女武装不能学习，要用任务获取（后面再说））」
// ⇒ 从「品类 × 阶」的 16 个聚合节点（一点解锁一批）改成**每条配方一个节点**。
//   四叶草系列（88 条）与魔女武装（93 条）不进场，标 source:"quest"，
//   具体怎么用任务获取后面再说（现在只是不给学、也不给买）。
//   装饰摆件（curio 44 条）仍不进树 —— 用户 m07369 明确说过它们走湖畔工坊。
const CAT_LABEL = { potion: "药剂", scroll: "卷轴", gear: "装备", curio: "奇物" };

// 只做能喝 / 能打 / 能跑路的功能性配方（m07369）。
const CAT_TREE = ["potion", "scroll", "gear"];
const CAT_DECOR = ["curio"];

// 四叶草 / 魔女武装：设定集里是专属系列，必须靠任务拿，不能花炼金点学，也不上商店货架。
// 鲸鱼八件（2026-11-24 用户 m00360/m00571）同理，但走的是另一条路：只能由南方海角
// 城市成就发图纸，所以判据用 effect.achievementOnly（以后再有成就专属配方自动跟上）。
export function isQuestOnlyRecipe(id) {
  // 2026-12-03：`questOnly` 标记给「只由任务链发」的配方（玛拉利亚/浮空群岛那三件炼金装备），
  // 与四叶草/魔女同一档 —— 四处售卖闸与 learn() 拦截都自动生效。
  return /^clover_/.test(id) || /^witch[456]_/.test(id) || !!recipe(id)?.[5]?.questOnly;
}
export function isAchievementRecipe(id) {
  return !!recipe(id)?.[5]?.achievementOnly;
}

// 2026-11-23 用户 m11771：「另外在DIY加上 各种金属锭的配方 在铁匠铺售卖，
// 每个地方售卖的不一样」⇒ 金属锭不占炼金点、不进技能树，只在铁匠铺的柜上按城轮换。
// 判据是 effect.ingot（alchemy.mjs 每块锭都打了这个标记），不是 id 前缀 ——
// 以后再加锭只要带上那个字段，这里自动就跟上。
export function isIngotRecipe(id) {
  return !!(recipe(id)?.[5]?.ingot);
}

export const ALCHEMY_TREE = (() => {
  const nodes = {};
  for (const r of RECIPES) {
    const id = r[0];
    const cat = r[2];
    if (CAT_TREE.indexOf(cat) < 0) continue;
    if (isQuestOnlyRecipe(id)) continue;
    if (isAchievementRecipe(id)) continue;
    // 2026-12-03 用户 m05725「技能树外的各种小配方，还有独立的配方」：
    // shopOnly（配方小铺才卖）/ smithOnly（铁匠铺才卖）一律不进树，否则它们会占炼金点。
    if (r[5]?.shopOnly || r[5]?.smithOnly || r[5]?.shopShelfOnly) continue;
    // creditOnly（学园学分兑换专属）同样不进树。
    if (r[5]?.creditOnly) continue;
    if (r[5]?.ingot || r[5]?.component) continue;
    const tier = recipeTier(id);
    nodes[`r:${id}`] = {
      key: `r:${id}`,
      recipeId: id,
      cat,
      tier,
      label: r[1],
      cost: 1,
      layer: Math.ceil(tierMinLevel(tier) / 5),
      tree: [id],
      shop: [],
    };
  }
  return nodes;
})();

// 装饰类配方（curio）：不占炼金点，只能买或靠任务给。
export const DECOR_RECIPES = RECIPES.filter((r) => CAT_DECOR.indexOf(r[2]) >= 0).map((r) => r[0]);

// 任务专属：四叶草 + 魔女武装整批，加上「最贵的那一小撮装饰」给特殊任务。
export const QUEST_RECIPES = (() => {
  const out = RECIPES.filter((r) => isQuestOnlyRecipe(r[0])).map((r) => r[0]);
  // 2026-11-24 补：四叶草 77 条赋色变体住在 CLOVER_VARIANT_ROWS / CLOVER_MAP 里，
  // 不在 RECIPES 里 —— 上面那行 RECIPES.filter 只能捞到 11 条素坯。
  // 不补的话它们全都没有 RECIPE_SOURCE，前端来源标签显示「还不清楚怎么来的」，
  // 而且虽然侥幸被 QUEST_RECIPES 之外的判断挡在树外，语义也是错的（它们就是任务专属）。
  for (const r of CLOVER_VARIANT_ROWS) if (isQuestOnlyRecipe(r[0])) out.push(r[0]);
  // 再从装饰里挑最贵的 8% 挂到任务上（原本就这么分）
  // 2026-12-31：模型 B 的 localShop 地方小物归本城公会小卖部售卖，不占「最贵 8% 任务专属装饰」名额
  const decor = DECOR_RECIPES.filter((id) => !RECIPES.find((r) => r[0] === id)?.[5]?.localShop && !/^curio_exp[34]_/.test(id)).map((id) => ({
    id,
    value: RECIPES.find((r) => r[0] === id)?.[4] || 0,
  }));
  decor.sort((a, b) => b.value - a.value);
  const take = Math.max(6, Math.round(decor.length * 0.08));
  for (const x of decor.slice(0, take)) out.push(x.id);
  return out;
})();

export const RECIPE_SOURCE = (() => {
  const m = {};
  for (const n of Object.values(ALCHEMY_TREE)) {
    m[n.recipeId] = { source: "tree", node: n.key };
  }
  for (const id of DECOR_RECIPES) {
    if (!m[id]) m[id] = { source: "shop", node: "decor" };
  }
  for (const id of QUEST_RECIPES) m[id] = { source: "quest" };
  // 贤者之石（2026-11-23）：不在配方树上，也不是商店货 —— 只有炼金天赋
  // 「等价」点出来才学得到（workshop.mjs 的 upgradeTalent 会写进 known）。
  // 不给它一条来源，前端会按 ALCHEMY_TREE 的默认值说成「技能树里学」，点过去却是空的。
  m["sage_stone"] = { source: "talent", node: "talent" };
  // 金属锭（2026-11-23 用户 m11771）：只走铁匠铺，六城各卖各的产地货。
  // 不给来源的话 shopRecipes() 会把它们摆进配方小铺（按 8 倍价卖），
  // 那样玩家不必跑铁匠铺也能学，用户要的「每个地方卖的都不一样」就落空了。
  for (const r of RECIPES) {
    if (r[5]?.ingot || r[5]?.component) m[r[0]] = { source: "smith", node: "smith" };
  }
  // 2026-12-03（用户 m05725）：不进技能树的两种「独立配方」——
  // shopOnly 只上配方小铺、smithOnly 只上铁匠铺。放在 achievement 之前，让成就仍可覆盖。
  for (const r of RECIPES) {
    if (r[5]?.shopOnly || r[5]?.shopShelfOnly) m[r[0]] = { source: "shop", node: "shop" };
    else if (r[5]?.smithOnly) m[r[0]] = { source: "smith", node: "smith" };
  }
  // 学园学分兑换（2026-12-26 用户 m02307）：creditOnly 的 8 件只走校长室学分兑换，
  // 不进技能树、不上任何售卖货架（learn() / 小卖部 / 配方小铺 / 集市 / 铁匠铺 都不出）。
  for (const r of RECIPES) {
    if (r[5]?.creditOnly) m[r[0]] = { source: "credit", node: "credit" };
  }
  // 成就专属（2026-11-24 用户 m00360）：南方海角八城全足迹才发图纸的鲸鱼八件。
  // 放在最后一轮，压过上面按 ALCHEMY_TREE 推出来的 tree —— 否则它们既然被
  // 挡在树外，就会掉进 shopRecipes() 的「非树非任务」那一堆，被人花 8 倍价买走。
  for (const r of RECIPES) {
    if (r[5]?.achievementOnly) m[r[0]] = { source: "achievement", node: "achievement" };
  }
  // ⚠️ 2026-11-27 用户：「撤掉，另外加上规则以防以后再出现这种问题」。
  // 原来 14 张部件（武器把手、七色宝石、四~六阶刃部/法器核心）标的是 smith，
  // 但它们其实是四叶草/魔女任务链的奖励 ⇒ 铁匠铺也卖一遍，任务等于白给。
  // 规则：**任务链发放的配方，来源恒为 quest**，由此自动继承四处售卖闸
  // （小卖部 / 集市 / 铁匠铺 / 配方小铺）和 learn() 的拦截，不用再手抄名单。
  // 放在最后一轮覆盖，优先级高于 smith 的 ingot/component 归类。
  for (const chain of QUEST_CHAINS) {
    for (const stage of chain.stages || []) {
      for (const id of stage.reward?.recipes || []) {
        m[id] = { source: "quest", node: chain.id };
      }
    }
    // 「接取时就会的入门配方」也是任务发的 —— 不在 reward.recipes 里，
    // 不补这一轮的话它会被上面的 component/smith 归类接走，铁匠铺白卖一遍。
    for (const id of QUEST_START_RECIPES[chain.id] || []) {
      m[id] = { source: "quest", node: chain.id };
    }
  }
  return m;
})();


// ── 四、点池：战斗 / 炼金 彻底分开 ───────────────────────
// 用户 m02016：炼金技能 = 配方 + 炼金加成 + 采集加成 ⇒ 这三样都吃炼金点。
// 2026-11-24 用户 m04487「总成就的点数奖励…可以是额外的技能/炼金点数/还可以是天赋点数」
// ⇒ 已领的累计成就点里程碑会额外发战斗点 / 炼金点（天赋点在 workshop.talentBonus 里另存）。
//   这里把它们加到 total 上，spent 仍然只看学了几个节点，left 自动跟着变大。
export function pointsOf(w) {
  const battleLevel = w?.levels?.battle?.level || 1;
  const alchemyLevel = w?.levels?.alchemy?.level || 1;
  const s = w?.workshop || {};
  const learned = s.skills || [];
  const learnedBattle = learned.filter((id) => SKILL_TREE[id] && SKILL_TREE[id].pool === "battle");
  const learnedAlchemySkills = learned.filter((id) => SKILL_TREE[id] && SKILL_TREE[id].pool === "alchemy");
  const learnedNodes = s.alchemyNodes || [];
  const alchemySpent = learnedAlchemySkills.length + learnedNodes.length;
  const earned = achievementBonusPoints(w);
  const fromTask = taskBonusPoints(w);
  const bonus = {
    battle: earned.battle + fromTask.battle,
    alchemy: earned.alchemy + fromTask.alchemy,
    talent: earned.talent + fromTask.talent,
  };
  const battleTotal = Math.min(MAX_LEVEL, battleLevel) + bonus.battle;
  const alchemyTotal = Math.min(MAX_LEVEL, alchemyLevel) + bonus.alchemy;
  return {
    battle: {
      total: battleTotal,
      bonus: bonus.battle,
      spent: learnedBattle.length,
      left: Math.max(0, battleTotal - learnedBattle.length),
      level: battleLevel,
      tier: tierOfLevel(battleLevel),
    },
    alchemy: {
      total: alchemyTotal,
      bonus: bonus.alchemy,
      spent: alchemySpent,
      left: Math.max(0, alchemyTotal - alchemySpent),
      level: alchemyLevel,
      tier: tierOfLevel(alchemyLevel),
      skills: learnedAlchemySkills.length,
      nodes: learnedNodes.length,
    },
  };
}

// ── 五、能不能学（技能树任意一列） ─────────────────────────
/**
 * 技能树布局里的前置条件（2026-11-19 用户 m01884）。
 *
 * 编辑器（/skilltree-editor.html）把每条技能的前置写成 state/skilltree-layout.json，
 * 这里照它判。布局里没有这条 / 整个文件不存在 → 返回 null，调用方回落到老规则
 * （同系上一阶 / 点满 5 点豁免），保证「没摆过树也照常能玩」。
 *
 * 布局里的三类前置可以同时出现，全都要满足：
 *   prev     —— 箭头那条：上面那格（同列前一行）得先学会，req.prev 是「要几条」
 *   skills   —— 点名要求学会哪些技能（可多条）
 *   attrs    —— 某个系 / 某个分类已投了多少点
 *
 * 2026-11-20 用户 m05300「本系多少点跳过不需要这设置」⇒ 老的 prevSkipAt 豁免整条删掉，
 * 箭头指了谁就得先学会谁，没有「点满 N 点跳过」这回事。
 */
function layoutReqCheck(w, id, node) {
  const lay = layoutNodeOf(id);
  if (!lay || !lay.req) return null;
  const r = lay.req;
  const s = w?.workshop || {};
  const learned = new Set(s.skills || []);
  const lvNeed = r.level > 0 ? r.level : 0;
  const myLevel = (node.pool === "alchemy" ? w?.levels?.alchemy?.level : w?.levels?.battle?.level) || 1;
  const missing = [];

  // 等级（布局里显式写了才额外要求）
  if (lvNeed > 0 && myLevel < lvNeed) missing.push(`要等级 ${lvNeed} 级`);

  // 同系已投点数（属性门槛用）
  const poolLearned = (s.skills || [])
    .filter((x) => SKILL_TREE[x] && SKILL_TREE[x].pool === node.pool)
    .map((x) => x);
  const investedInSeries = (series) =>
    poolLearned.filter((x) => seriesAliasesOf(x).includes(series)).length;
  const investedInGroup = (g) => poolLearned.filter((x) => SKILL_TREE[x].group === g).length;

  // ① 箭头那条：上面那几格得学会
  // 用户 m04611：箭头可以拖到任意格子（左边 / 右边 / 上面几行都行），
  // 拖过就记在 req.prevFrom 里，以它为准；没拖过才回到「同列上一行」。
  const prevFrom = Array.isArray(r.prevFrom) ? r.prevFrom.filter(Boolean) : [];
  if (prevFrom.length) {
    const need = prevFrom.filter((sid) => !learned.has(sid));
    if (need.length) {
      const nm = need.map((sid) => `「${SKILL_TREE[sid]?.label || sid}」`).join("、");
      missing.push(`要先学会${nm}`);
    }
  } else if (r.prev > 0) {
    const lay2 = layoutNodeOf(id);
    const above = Object.values(SKILL_TREE)
      .filter((x) => x.series === node.series && x.group === SKILL_TREE[id]?.group)
      .filter((x) => {
        const lx = layoutNodeOf(x.id);
        return lx && lay2 && lx.col === lay2.col && lx.row < lay2.row;
      })
      .sort((a, b) => (layoutNodeOf(b.id)?.row || 0) - (layoutNodeOf(a.id)?.row || 0))
      .slice(0, r.prev);
    const need = above.filter((x) => !learned.has(x.id));
    if (need.length) {
      missing.push(`要先把上面那格「${need[0].label}」学会`);
    }
  }

  // ② 点名要求
  for (const sid of r.skills || []) {
    if (!learned.has(sid)) missing.push(`要先学会「${SKILL_TREE[sid]?.label || sid}」`);
  }

  // ③ 属性点数门槛
  for (const a of r.attrs || []) {
    const have = a.kind === "group" ? investedInGroup(a.name) : investedInSeries(a.name);
    if (have < a.n) {
      const nm = a.kind === "group" ? GROUP_LABEL[a.name] || a.name : a.name;
      missing.push(`要「${nm}」点满 ${a.n} 点（现在 ${have}）`);
    }
  }

  return missing.length ? { ok: false, why: missing.join("；") } : null;
}

export function canLearnSkill(w, id) {
  const n = SKILL_TREE[id];
  if (!n) return { ok: false, why: "这条不在技能树里" };
  const s = w?.workshop || {};
  if ((s.skills || []).includes(id)) return { ok: false, why: "已经学会了" };
  const p = pointsOf(w);
  const pool = n.pool === "alchemy" ? p.alchemy : p.battle;
  const poolName = n.pool === "alchemy" ? "炼金点" : "战斗点";
  if (pool.left < n.cost) return { ok: false, why: `${poolName}不够（还差 ${n.cost - pool.left} 点）` };
  // 技能阶位同样以编辑器布局为准（2026-12-13，延续 m12923「统一一下」）
  const tier = layoutTierOf(id) ?? n.tier;
  if (pool.level < tierMinLevel(tier))
    return {
      ok: false,
      // 2026-11-25 用户 m15254：和「前置」那一行统一成 `Lv. N` 写法，
      // 原来是「要二阶（战斗等级 20 级）」，跟新格式对不上。
      why: `${TIER_LABEL[tier]} · ${n.pool === "alchemy" ? "炼金" : "战斗"} Lv. ${tierMinLevel(tier)} 才学得动`,
    };
  // 布局里有这条 → 按编辑器摆的前置判（2026-11-19 用户 m01884）。
  // 编辑器摆过的节点由布局说了算：判过了就直接放行，不再叠老规则 ——
  // 否则在编辑器里把「上一级学会」勾掉，老规则还会拦一道，等于改了没用。
  const lay = layoutNodeOf(id);
  if (lay && lay.req) {
    const byLayout = layoutReqCheck(w, id, n);
    if (byLayout) return byLayout;
    return { ok: true };
  }
  // 系内投入点数（含副系别名）—— 只在同一列里算
  const invested = (s.skills || [])
    .filter((x) => SKILL_TREE[x] && SKILL_TREE[x].pool === n.pool)
    .filter((x) => seriesAliasesOf(x).includes(n.series)).length;
  if (invested >= 5) return { ok: true }; // 点满 5 点可以跳过前置
  // 前置只认「紧邻的上一阶」：要学 3 阶，必须同系 2 阶先点过一条。
  const chain = SERIES_CHAIN[n.series] || [];
  const prevTier = tierMinLevel(n.tier - 1) > 0 ? n.tier - 1 : 0;
  if (prevTier > 0) {
    const prev = chain.filter((x) => x.tier === prevTier && x.pool === n.pool);
    if (prev.length && !prev.some((x) => (s.skills || []).includes(x.id)))
      return {
        ok: false,
        why: `要先点出「${n.series}」${TIER_LABEL[prevTier]}的任一技能（或把「${n.series}」点满 5 点）`,
      };
  }
  return { ok: true };
}

// ── 六、能不能点炼金技法 ─────────────────────────────────
export function canUnlockNode(w, key) {
  const n = ALCHEMY_TREE[key];
  if (!n) return { ok: false, why: "没有这个技法" };
  const s = w?.workshop || {};
  if ((s.alchemyNodes || []).includes(key)) return { ok: false, why: "这个技法已经点过了" };
  // m02472 之后一个节点 = 一张配方：已经会做了就别再花点
  if (n.recipeId && (s.known || []).includes(n.recipeId))
    return { ok: false, why: "这张配方已经会了" };
  const p = pointsOf(w);
  if (p.alchemy.left < n.cost) return { ok: false, why: `炼金点不够（还差 ${n.cost - p.alchemy.left} 点）` };
  // 阶位以编辑器布局为准（2026-12-12 用户 m12537，见 skilltree-runtime.mjs: layoutTierOf）
  const tier = layoutTierOf(key) ?? n.tier;
  // 编辑器里单独写了 req.level 就以它为准（更细的配置压过阶位换算）
  const needLv = Number(layoutNodeOf(key)?.req?.level) > 0 ? Number(layoutNodeOf(key).req.level) : tierMinLevel(tier);
  if (p.alchemy.level < needLv)
    return {
      ok: false,
      why: `${TIER_LABEL[tier]} · 炼金 Lv. ${needLv} 才学得动`,
    };
  // 布局里有这条配方节点 → 按编辑器摆的前置判（2026-11-19 用户 m03332
  //「你还是先把编辑器做出来我再排」：炼金页那 127 个配方节点也要能在编辑器里排）。
  // 判过了就直接放行，不再叠别的规则。
  const byLayout = layoutRecipeReqCheck(w, key);
  if (byLayout) return byLayout;
  return { ok: true };
}

/** 布局节点 id → 它是不是「已经拿到了」（技能看已学，配方看已会做）。 */
function layoutNodeLearned(w, id) {
  const s = w?.workshop || {};
  if (String(id).startsWith("r:")) return (s.known || []).includes(String(id).slice(2));
  return (s.skills || []).includes(id);
}

function layoutNodeLabel(id) {
  const rid = String(id).slice(2);
  return ALCHEMY_TREE[id]?.label || RECIPES.find((r) => r[0] === rid)?.[1] || SKILL_TREE[id]?.label || id;
}

/**
 * 炼金页配方节点的前置判定（跟 layoutReqCheck 同一套三类条件，只是「学会」换成「会做」）。
 * 布局里没有这条 → 返回 null，调用方走老规则。
 */
function layoutRecipeReqCheck(w, key) {
  const lay = layoutNodeOf(key);
  if (!lay || !lay.req) return null;
  const r = lay.req;
  const missing = [];

  const lvNeed = r.level > 0 ? r.level : 0;
  const myLevel = w?.levels?.alchemy?.level || 1;
  if (lvNeed > 0 && myLevel < lvNeed) missing.push(`要等级 ${lvNeed} 级`);

  // ① 箭头那条：同列上面那几格得先拿到
  // 用户 m04611：箭头可以拖到任意格子，拖过就记在 req.prevFrom 里，以它为准。
  const prevFrom = Array.isArray(r.prevFrom) ? r.prevFrom.filter(Boolean) : [];
  if (prevFrom.length) {
    const need = prevFrom.filter((sid) => !layoutNodeLearned(w, sid));
    if (need.length) {
      const nm = need.map((sid) => `「${layoutNodeLabel(sid)}」`).join("、");
      missing.push(`要先拿到${nm}`);
    }
  } else if (r.prev > 0) {
    const all = layoutRaw()?.nodes || {};
    const same = Object.values(all)
      .filter((x) => x.group === lay.group && x.col === lay.col && x.row < lay.row)
      .sort((a, b) => b.row - a.row)
      .slice(0, r.prev);
    const need = same.filter((x) => !layoutNodeLearned(w, x.id));
    if (need.length) {
      // 用户 m05300：不再有「点满 N 点跳过」的豁免文案
      missing.push(`要先把上面那格「${layoutNodeLabel(need[0].id)}」学会`);
    }
  }

  // ② 点名要求
  for (const sid of r.skills || []) {
    if (!layoutNodeLearned(w, sid)) missing.push(`要先学会「${layoutNodeLabel(sid)}」`);
  }

  // ③ 属性点数门槛（炼金页一般按「炼金」这条线算）
  for (const a of r.attrs || []) {
    const have =
      a.kind === "group"
        ? (w?.workshop?.skills || []).filter((x) => SKILL_TREE[x]?.group === a.name).length
        : (w?.workshop?.skills || []).filter((x) => SKILL_TREE[x] && seriesAliasesOf(x).includes(a.name)).length;
    if (have < a.n) {
      const nm = a.kind === "group" ? GROUP_LABEL[a.name] || a.name : a.name;
      missing.push(`要「${nm}」点满 ${a.n} 点（现在 ${have}）`);
    }
  }

  return missing.length ? { ok: false, why: missing.join("；") } : null;
}

// ── 七、对外快照（给 UI 用） ─────────────────────────────
// 2027-01-01 性能：treeSnapshot 单次 ~950ms（600+ 节点逐个 canLearn/canUnlock，
// 内部反复重算 pointsOf → achievementBonusPoints / taskBonusPoints），导致 publicWorkshop
// 每次 1.2s+。按影响结果的输入字段做缓存（布局 mtime + 已学/已解锁/已知配方 + 等级 + 点数），
// 返回深拷贝防止调用方改坏缓存。
let _treeSnapCache = { key: "", val: null };
function _treeSnapKey(w) {
  const s = w?.workshop || {};
  const p = pointsOf(w);
  return JSON.stringify([
    layoutRaw()?.layoutAt || 0,
    p.battle.total, p.battle.spent, p.alchemy.total, p.alchemy.spent,
    w?.levels?.battle?.level || 1, w?.levels?.alchemy?.level || 1,
    s.skills || [], s.alchemyNodes || [], s.known || [],
    s.talents || {}, s.attrs || {}, s.quests || [],
  ]);
}

export function treeSnapshot(w) {
  const key = _treeSnapKey(w);
  if (_treeSnapCache.val && _treeSnapCache.key === key) {
    return structuredClone(_treeSnapCache.val);
  }
  const out = _treeSnapshotUncached(w);
  _treeSnapCache = { key, val: out };
  return structuredClone(out);
}

function _treeSnapshotUncached(w) {
  const s = w?.workshop || {};
  const learned = new Set(s.skills || []);
  const unlocked = new Set(s.alchemyNodes || []);
  const p = pointsOf(w);
  // 编辑器摆的位置（2026-11-19 用户 m01884）：有布局就带上 col/row/reqText，
  // 前端按它排版；没布局时这几个字段是 undefined，前端照老路子按阶位排。
  const lay = layoutRaw();
  // 与 lay 同源、但 reqText 是按当前 req 现算的那一份（见文件头 import 的说明）。
  // 前置说明直接按当前 req 现算（describeReq 来自无环基础模块
  // skilltree-layout-base.mjs），等价于 skilltree-data.mjs 的 layoutOf() 里
  // withReqText() 的重算结果，且不依赖 skilltree-data 的缓存与迁移逻辑。
  const freshNodes = lay?.nodes || null;
  const reqTextOf = (id) => {
    const n = freshNodes?.[id];
    if (!n) return "";
    return describeReq(n, freshNodes);
  };
  const place = (id) => {
    const l = lay && lay.nodes && lay.nodes[id];
    if (!l) return {};
    return {
      col: l.col,
      row: l.row,
      reqText: reqTextOf(id) || l.reqText || "",
      // 2026-11-20 用户 m07616「前置连接线不清晰，查考编辑器的UI」：
      // 前端要照编辑器那样画折线+箭头，就得知道「谁接在谁后面」。
      // 布局文件里每个节点都带 req（prev / prevFrom / skills），原来这里只吐 reqText
      // （一句中文），前端根本画不出线 —— 只能拿「同轨道相邻行」凑一条装饰竖线。
      // 只吐用得上的三个字段，req.attrs / req.level 前端不画。
      req: l.req
        ? {
            prev: Number(l.req.prev) || 0,
            prevFrom: Array.isArray(l.req.prevFrom) ? l.req.prevFrom.slice() : [],
            skills: Array.isArray(l.req.skills) ? l.req.skills.slice() : [],
          }
        : undefined,
      note: l.note || "",
      // 换树（2026-11-20 用户 m04908「移到其他树」）：节点可以在编辑器里被搬到
      // 别的分类，所以 group 也跟着布局走；没搬过的还是源码里那个 group。
      group: l.group || undefined,
      series: l.series || undefined,
    };
  };
  // 每一页的列名（编辑器里定的那几列）—— 前端照着排版才跟编辑器一致
  const cols = {};
  if (lay && lay.groups) {
    for (const [g, gd] of Object.entries(lay.groups)) cols[g] = Array.isArray(gd?.cols) ? gd.cols : [];
  }
  // 技能树（五列，炼金列里的技能花炼金点）
  // 编辑器里「移出树」的节点（layout.nodes[id].hidden = true）不吐给前端 ——
  // 用户 m03332「省料3%我们就没这个设定」这类「我不想要这条」的诉求，
  // 得让他在编辑器里真的能把它从树上拿掉，而不是只丢了个位置还在原地。
  const hiddenOf = (id) => !!(lay && lay.nodes && lay.nodes[id] && lay.nodes[id].hidden);
  // 已退役的分类（2026-11-23 用户 m08573/m10172「精通不要了，有点和天赋重复了」）。
  // 布局里 groupsOff 点名的页要整个不吐 —— 不只是页签不出现，落在那个页里的节点也不能漏出来。
  // 漏出来的典型：后加的配方（如「贤者之石」）没有布局节点，place() 空、hiddenOf 也 false，
  // 于是带着默认 group:"alchemy" 混进 nodes，前端又找不到那一页，节点就悬空了。
  const offGroups = Array.isArray(lay && lay.groupsOff) ? lay.groupsOff : [];
  const skills = Object.values(SKILL_TREE)
    .filter((n) => !hiddenOf(n.id))
    .map((n) => {
    const c = learned.has(n.id) ? { ok: false, why: "已经学会了" } : canLearnSkill(w, n.id);
    return { ...n, ...place(n.id), learned: learned.has(n.id), canLearn: c.ok, why: c.why || "" };
  }).filter((n) => !offGroups.includes(n.group));
  // 炼金技法节点：一条配方一个节点，塞进「炼金」那一列
  // （用户 m02016：配方是炼金技能的一部分；m02472 第 4 条：一条配方一个技能点）
  const nodes = Object.values(ALCHEMY_TREE)
    .filter((n) => !hiddenOf(n.key))
    .map((n) => {
    const c = unlocked.has(n.key) ? { ok: false, why: "已点过" } : canUnlockNode(w, n.key);
    const already = (s.known || []).includes(n.recipeId);
    // 阶位以编辑器布局为准（2026-12-12 用户 m12537）：图上印的字母、解锁门槛、分层都读这一个。
    const tier = layoutTierOf(n.key) ?? n.tier;
    return {
      key: n.key,
      id: `node:${n.key}`,
      recipeId: n.recipeId,
      label: n.label,
      // 编辑器给配方节点摆的位置（用户 m03332：炼金页也要能在编辑器里排）
      ...place(n.key),
      // 顺序要紧：place() 可能带着编辑器里改过的 group，写在后面会盖掉它
      group: (lay && lay.nodes && lay.nodes[n.key] && lay.nodes[n.key].group) || "alchemy",
      pool: "alchemy",
      cat: n.cat,
      tier,
      cost: n.cost,
      layer: Math.ceil(tierMinLevel(tier) / 5),
      kind: "node",
      icon: n.cat === "potion" ? "potion" : n.cat === "scroll" ? "scroll" : "gear",
      // 2026-11-25 用户 m15307：「属性 改成 类型 : 装备/药水/....」
      // ⇒ 配方节点没有 attr（那是技能才有的战斗属性），印品类名。
      // 2026-11-25 用户 m16179 的模板示例是「类型：装备·头部」⇒ 装备再挂上部位。
      catLabel: (() => {
        const base = CAT_LABEL[n.cat] || "配方";
        if (n.cat !== "gear") return base;
        const slot = recipe(n.recipeId)?.[5]?.slot;
        const where = slot ? GEAR_KIND_LABEL[slot] : "";
        return where ? `${base}·${where}` : base;
      })(),
      // 用户 m15307：「效果部分直接显示装备的属性，别人要知道你这个装备什么属性
      // 才看值不值得学习」⇒ 把成品的效果串（describeEffect，含物攻/魔攻/物防/
      // 魔防/减伤这些真实数值）挂上来，前端「效果」那行读它。
      effectText: (() => {
        try {
          const e = recipe(n.recipeId)?.[5];
          if (!e) return "";
          // 2026-11-25 用户 m16179 模板里「类型：装备·头部」已经说了装哪，
          // 效果那行再出现「装备在头部」就是重复。注意它不一定在最前面
          // （伤害类装备的「伤害 a~b」会被 unshift 到第一位），所以按 ` · ` 分段
          // 逐段过滤，不能只用 ^ 锚定的正则。
          return describeEffect(e, 60)
            .split(/\s+·\s+/)
            .filter((s) => !/^装备在/.test(s.trim()))
            .join(" · ")
            .trim();
        } catch {
          return "";
        }
      })(),
      // 2026-11-25 用户 m16179 的新模板最后一行是「说明：XXXXXX（介绍如果有）」，
      // 配方节点的介绍就是 recipeDesc 那一句风味（没有就空着，前端不印这一行）。
      desc: (() => {
        try {
          return recipeDesc(n.recipeId) || "";
        } catch {
          return "";
        }
      })(),
      unlocked: unlocked.has(n.key),
      canLearn: c.ok,
      why: c.why || "",
      // 一个节点只对应一张配方（老 UI 读 recipes 数组，留着不破）
      recipes: [
        {
          id: n.recipeId,
          label: RECIPES.find((r) => r[0] === n.recipeId)?.[1] || n.recipeId,
          learned: already,
        },
      ],
    };
  }).filter((n) => !offGroups.includes(n.group));
  // 分类页签（2026-11-20 用户 m04908 要能新增/删除分类）：
  // 布局里有分类就照它来（顺序和名字都可能是用户在编辑器里定过的），
  // 没有布局才回老的五类（TREE_GROUPS / GROUP_LABEL）。
  // 2026-11-23 用户 m08573「精通整个放弃，和天赋功能重复了」：
  // groupsOff 里点名的分类要连页签一起去掉，否则会出现「页签在、点进去空一片」
  // （layoutRaw() 读的是原始文件，groupsOff 的摘除只发生在 skilltree-data 的 layoutOf 里）。
  const off = Array.isArray(lay && lay.groupsOff) ? lay.groupsOff : [];
  let groups = TREE_GROUPS.slice();
  let groupLabel = { ...GROUP_LABEL };
  if (lay && lay.groups && Object.keys(lay.groups).length) {
    groups = Object.keys(lay.groups).filter((g) => !off.includes(g));
    groupLabel = {};
    for (const g of groups) groupLabel[g] = lay.groups[g]?.label || GROUP_LABEL[g] || g;
  }
  return {
    points: p,
    skills,
    nodes,
    groups,
    groupLabel,
    cols,
  };
}

// ── 八、配方来源清单（给商店 / 委托用） ─────────────────
// m02472 之后配方树里全是「一条配方一个节点」，没有 shop 那半边了；
// 商店/湖畔工坊卖的配方 = 不是树里的、也不是任务专属的那些（含全部装饰）。
export function shopRecipes(known = []) {
  const inTree = new Set(Object.values(ALCHEMY_TREE).map((n) => n.recipeId));
  const quest = new Set(QUEST_RECIPES);
  return RECIPES
    .filter((r) => !inTree.has(r[0]) && !quest.has(r[0]) && !known.includes(r[0]))
    // 天赋解锁的那几张（目前只有贤者之石）不能上货架 —— 不然花 6560 金币就能绕过
    // 「等价」天赋，那条天赋就白点了。用户 m09224 的空槽写的是「获取贤者之石配方」。
    .filter((r) => RECIPE_SOURCE[r[0]]?.source !== "talent")
    // 金属锭同理：只走铁匠铺（用户 m11771「在铁匠铺售卖，每个地方售卖的不一样」）。
    .filter((r) => RECIPE_SOURCE[r[0]]?.source !== "smith")
    // 2026-12-26：非 tree 源的独立配方（shopOnly 盲盒池/creditOnly/成就专属）不该进旧版 shopRecipes 货架。
    .filter((r) => RECIPE_SOURCE[r[0]]?.source === "shop")
    // 成就专属（2026-11-24）：南方海角的鲸鱼八件只能靠城市全足迹拿图纸，
    // 上货架就等于把「走遍八城」这件事买了。
    .filter((r) => RECIPE_SOURCE[r[0]]?.source !== "achievement")
    .map((r) => ({
      id: r[0],
      label: r[1] || r[0],
      tier: recipeTier(r[0]),
      base: r[4] || 0,
      price: Math.round((r[4] || 0) * 8),
      desc: RECIPE_DESC[r[0]] || "",
    }))
    .sort((a, b) => a.tier - b.tier || a.price - b.price);
}
