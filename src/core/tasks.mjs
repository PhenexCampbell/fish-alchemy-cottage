// 任务系统（2026-11-24 用户排队消息 #e0b58f88）：
// 「委托就是委托，不要把任务放进去……这边需要又当前任务，已完成任务
//   ／目前可以做主线，比如炼金等级到达10级，战斗等级到达10级，各奖励技能点1
//   ／还有攻略（采集点1/采集点2/采集点3/采集点4）这种，必须全部战胜敌人，不用一起放出来
//   ／还有就是随机任务比如钓鱼钓到戒指归还／或者每天逛逛也会触发任务，比如走失的孩子
//   ／或者丢失的XXXX，去野外打怪随机掉（几率不能太低），然后回城交任务
//   ／这种任务不用每次必定触发……某个城镇固定有那10个随机任务做完就没了（额外加一个成就）
//   ／任务不能直接点完成，需要去某个地点，比如在铁匠铺触发任务可能是送货，你要到另外一个城镇交」
//
// 口径（写死在代码里的三条）：
//   ① 任务 ≠ 委托：委托是每日/每周刷新的活计（workshop.commissions），任务是一次性的故事线。
//   ② 任务不能直接点完成 —— 必须先到「触发点」把它接出来（task_trigger），
//      做完再回「交付点」交（task_claim）。触发点和交付点可以是不同城镇（送货）。
//   ③ 三个大类：主线（2 条）、攻略（按阶位分批放出的采集点清扫）、随机（每城固定 10 个）。
//
// 这个模块保持零 import（纯数据 + 纯函数），判定逻辑只读传进来的 w，
// 不反向依赖 world/workshop，避免循环 import。

// ── 三个大类 ──────────────────────────────────────────────
// 任务（2026-11-24 用户排队消息 #e0b58f88）：任务 ≠ 委托。
// 这里只有「数据 + 纯判定」，副作用（触发/计数/发奖）也都在本文件，
// 由 world.mjs 在出门、进城、打赢、交任务这几处调用。
// 只为把名字说人话而依赖 city / alchemy 两张表（它们都不 import 本文件，没有环）。
import { CITIES } from "./city.mjs";
import { RECIPES, MATERIALS } from "./alchemy.mjs";
import { PLACES } from "./places.mjs";
import { AREA_MAPS } from "./region.mjs";
// 成就计数器（计数型恶搞任务读它）：achievements.mjs 只依赖 alchemy/region/places/city/combat，
// 不回头 import tasks，没有环。
import { syncCounters } from "./achievements.mjs";
import { GENCONTENT } from "./alchemy.mjs";

export const TASK_KINDS = {
  main: { label: "主线", desc: "一路走下来必然要过的坎，过了给技能点。" },
  guide: { label: "攻略", desc: "把一片地方的敌人清干净。按阶位一批一批放，不一起堆给你。" },
  random: { label: "随机", desc: "走到哪儿都可能撞上的事。每座城固定 10 件，做完就没了。" },
  prank: { label: "恶搞", desc: "两片新区域流传的怪事，办的都不是正经事，换回来的也是些邪门玩意儿。" },
  local: { label: "地方", desc: "各城公会的地方请托，攒够本地物产或替城里出力，换本地厨子和小匠人的手抄方子。" },
};

// ── 需求类型的说明文本（前端只读这个，别自己拼） ──────────
const CITY_LABEL = Object.fromEntries(
  Object.entries(CITIES || {}).map(([id, c]) => [id, c?.name || id]),
);
const MAT_LABEL = Object.fromEntries((MATERIALS || []).map((m) => [m[0], m[1]]));
const RECIPE_LABEL = Object.fromEntries((RECIPES || []).map((r) => [r[0], r[1]]));

// ── 任务道具（用户原话：「丢失的XXXX，去野外打怪随机掉（几率不能太低），然后回城交任务」）──
// 不是素材，不进储物箱、不能卖，只活在 w.tasks.items 里，交任务时清掉。
export const TASK_ITEMS = {
  quest_salin_chain: "半截银链",
  quest_frostgate_whistle: "巡夜的铜哨",
  quest_mirror_watch: "祖传的怀表",
  quest_hollow_horse: "掉在田里的木马",
  quest_redcliff_charm: "矿工的护符",
  quest_mosstone_key: "渡口的铜钥匙",
  quest_amberhold_firesteel: "老火镰",
  quest_deercreek_glove: "木桥边的手套",
};
function itemLabel(id) {
  return TASK_ITEMS[id] || id;
}
// 给 world/前端用（同一个名字表，别各写一份）。
export function taskItemLabel(id) {
  return itemLabel(id);
}

export function needText(need, meta = {}) {
  const n = need || {};
  const where = meta.spotLabel || "";
  const what = meta.materialLabel || meta.recipeLabel || "";
  switch (n.type) {
    case "kill":
      return `在${where || "那片地方"}打倒 ${n.count} 只`;
    case "boss":
      return `在${where || "那片地方"}打倒头目`;
    case "clear":
      return `把${where || "这片"}的敌人全部打倒`;
    case "gather":
      return `采到 ${what || "那种素材"} ×${n.count}`;
    case "craft":
      return `做出 ${what || "那件东西"} ×${n.count}`;
    case "deliver":
      return `把东西送到${meta.cityLabel || "那座城"}`;
    case "visit":
      return `去${meta.placeLabel || "那个地方"}走一趟`;
    case "clearSpots":
      return `把这一批 ${(n.spots || []).length} 个采集点的敌人全部打倒`;
    case "drop":
      return `去野外打怪找回 ${itemLabel(n.item)} ×${n.count}`;
    case "level":
      return n.track === "battle" ? `战斗等级到 ${n.count} 级` : `炼金等级到 ${n.count} 级`;
    case "counter": {
      const c = PRANK_COUNTER_LABEL[n.key];
      return c ? `累计${c[0]} ×${n.count} ${c[1]}` : `累计 ${n.key} ×${n.count}`;
    }
    case "gained":
      return `累计获得 ${MAT_LABEL[n.material] || n.material} ×${n.count}`;
    default:
      return "把它办完";
  }
}

// ── 主线（用户点名两条：炼金 10 级、战斗 10 级，各奖励技能点 1） ──
// ⚠️ 用户 m02478 第 5 条铁律：奖励不能重复 —— 技能树上要花炼金点学的配方
// （potion_heal / scroll_gather 都是 tree 源）绝不能当任务奖励发，否则技能点白点。
// 故这两条改发「通用素材 + 金币 + 技能点」。
export const MAIN_TASKS = [
  {
    id: "main_alchemy10",
    kind: "main",
    title: "把炉子烧到第十级",
    desc: "商会的老账房说，能把炉子稳稳烧到十级的人，才算是真的入了行。",
    need: { type: "level", track: "alchemy", count: 10 },
    reward: { gold: 300, alchemyPoints: 1, materialId: "magic3", count: 3 },
  },
  {
    id: "main_battle10",
    kind: "main",
    title: "出门能自己回来",
    desc: "十级之前，别一个人往深处走。十级之后，路上那些东西就不太敢拦你了。",
    need: { type: "level", track: "battle", count: 10 },
    reward: { gold: 300, battlePoints: 1, materialId: "ore2", count: 5 },
  },
];

// ── 攻略：按阶位分批放出（一阶→六阶，共 6 批） ──────────────
// 「必须全部战胜敌人，不用一起放出来，比如先打A打完任务是B然后C」
// ⇒ 每一批要清的点用 spots 列出，打完这一批才轮到下一批（unlock 挂前一批）。
// spots 的 id 与区域地图一致（region.mjs 的 AREA_MAPS / places.mjs 的 PLACES）。
const GUIDE_BATCHES = [
  {
    id: "guide_t1",
    tier: 1,
    title: "近处这一圈",
    desc: "家门口这几片林子、滩头、麦田，先都走一遍。",
    spots: [
      "lakeshore", "oldwall", "fishspot", "meadow", "forest", "spring",
      "island", "lighthouse", "greenhollow", "barn", "cliffbeach",
      "silverbeach", "oldlight", "foothill", "deercreekbridge", "deercreekmush",
      "deercreekferry", "mosstonelake", "mosstonepier",
    ],
  },
  {
    id: "guide_t2",
    tier: 2,
    title: "再往里一点",
    desc: "路开始不好走了。哥布林洞穴和几处坡地都在这一档。",
    spots: [
      "moonforest", "moundmirror", "backhill", "ruins", "starshore",
      "pinefoot", "icespring", "redridge", "scree", "shallowbank",
      "jadeforest", "reedmarsh", "redcliff", "abandonmine", "highforest",
      "mosstonetrail", "mosstonestone", "mosstonebackwoods", "amberlumber",
      "amberbackhill", "deercreeklog", "deercreektrail", "deercreekcreek",
      "goblin",
    ],
  },
  {
    id: "guide_t3",
    tier: 3,
    title: "危险的那几处",
    desc: "矿洞、沼泽、雪山，还有城底下那件旧事。",
    spots: [
      "mirrorlake", "frostridge", "kassnow", "dungeon", "mysticmine",
      "mosstoneswamp", "ambermine", "ambersnow", "amberpeak",
      "deercreekgreatwood",
    ],
  },
  {
    id: "guide_t4",
    tier: 4,
    title: "更冷的山",
    desc: "龙眠雪山那边，风里带着一股焦味。",
    spots: ["dragonsleep"],
  },
  // 2026-12-09 用户 m110459「已经删除的采集点没删干净」：
  // t5/t6 这两批原先点的是底图上早撤掉的 17 个高阶层点（沉塔遗迹、世界树根…），
  // 地图上没有它们，clearSpots 永远清不完 —— 等于两条死任务。活着的 54 个点
  // 全在 1~4 阶，所以这两批先撤掉，等高阶点重新上地图再加回来。
];

export const GUIDE_TASKS = GUIDE_BATCHES.map((b, i) => ({
  id: b.id,
  kind: "guide",
  tier: b.tier,
  title: b.title,
  desc: b.desc,
  spots: b.spots,
  need: { type: "clearSpots", spots: b.spots },
  unlock: i > 0 ? { task: GUIDE_BATCHES[i - 1].id } : null,
  reward: {
    gold: 120 + b.tier * 180,
    alchemyPoints: b.tier >= 3 ? 1 : 0,
    battlePoints: b.tier >= 4 ? 1 : 0,
  },
}));

// ── 随机任务：每座城固定 10 个（共 80 个） ────────────────
// 写法：一城一行，10 条用「|」隔开，每条是 `标题~描述~触发~需求~奖励` 五段。
// 触发：`p:地点`（本城设施）/ `s:采集点`（本城附近）/ `a`（自动，逛到就接）。
// 需求：`kill:点:N` / `boss:点` / `gather:素材:N` / `craft:配方:N` / `deliver:城` / `visit:地点`
// 奖励：`g:金币` + 可选 `ap:炼金点` / `bp:战斗点` / `r:配方id` / `m:素材id`
//
// 「送货」用 `!城` 表示交付点在别的城（用户原话：在铁匠铺触发，要到另外一个城镇交）。
const RANDOM_RAW = {
  salin: [
    "钓鱼钓上来的戒指~湖底捞上来的东西，指头都不是你的尺寸。交给商会的失物柜吧。~s:starshore~kill:starshore:1~g:220",
    "走失的孩子~麦田边上有个小孩在看蚂蚁，家里已经找疯了。~s:meadow~visit:guild~g:180",
    "盐渍的账簿~小卖部的账本被海风吹进了港里一半，纸页上结满了盐霜（去星落滩或海边采点盐晶来核对账目）。~p:harbor~gather:salt1:4~g:200",
    "修不好的风铃~门廊上挂了十几年，绳子断了。~p:craft~craft:curio_bell:1~g:260",
    "灯塔的灯油~守塔人说灯要灭了，得有人送一桶上去。~s:lighthouse~deliver:frostgate~g:420",
    "丢了的银链~有人把孩子留下的半截银链弄丢了，说是掉在野地里。~p:guild~drop:quest_salin_chain:2~g:260",
    "空螺壳的传说~有人说把海螺号角吹响，能听见很久以前的声音。~p:market~craft:curio_seashell:1~g:240",
    "退潮后的东西~滩上留着一样不认得的东西。~s:starshore~gather:shell1:2~g:210",
    "渔网上的结~网眼全被一种黏糊糊的东西粘住了。~p:guild~gather:grass2:3~g:230",
    "对岸的灯火~小岛上有人整夜点灯，没人知道是谁。~s:island~kill:island:1~g:280",
  ],
  frostgate: [
    "关下的家书~一封没署名的信，得送到关上去。~p:guild~deliver:mirror~g:380",
    "冻住的井绳~冰泉那边的绳子冻成了棍子。~s:icespring~gather:ice2:3~g:240",
    "松林里的脚印~比人的脚大两圈。~s:pinefoot~kill:pinefoot:2~g:260",
    "军需官的清单~单子上写着几样关下不产的东西。~p:alchemy~gather:ore2:3~g:300",
    "炉子熄了~工坊的炉子半夜自己灭了，得有人重新点上。~p:alchemy~craft:ingot_iron:1~g:340",
    "雪线上的影子~听说过霜脊山上有个一直在走的东西。~s:frostridge~boss:frostridge~g:620",
    "给马掌钉~马夫说再不给钉，这马就废了。~p:market~craft:part_handle:1~g:220",
    "冻掉的指头~有人从山上下来时少了两根手指，什么也不肯说。~s:scree~kill:scree:2~g:280",
    "巡夜的铜哨~守夜的把哨子弄丢了，说那一晚风雪太大。~p:guild~drop:quest_frostgate_whistle:3~g:300",
    "雪里的钟~风雪大的时候，能听见山里有钟声。~s:kassnow~boss:kassnow~g:700",
  ],
  mirror: [
    "湖里的倒影多了一个人~他们说水里的那个不是自己。~s:mirrorlake~kill:mirrorlake:3~g:300",
    "旧城墙上的刻字~刻的是谁的名字，没人认得，拓下来得先拿点细砂填进刻痕里。~s:oldwall~gather:sand1:4~g:200",
    "月亮森林的灯~林子深处有盏灯，白天也亮着。~s:moonforest~kill:moonforest:2~g:280",
    "工坊的学徒~炉子边缺个能看火的人，一天也行。~p:alchemy~craft:ingot_steel:1~g:360",
    "灯会要用的小物~商会说今年灯会得多摆几样。~p:market~craft:curio_ink:1~g:290",
    "湖畔的旧书~泡了水，字都糊了。~p:fountain~gather:bark2:2~g:210",
    "祖传的怀表~有人把家里传下来的表丢了，最后一次见是在湖边。~p:guild~drop:quest_mirror_watch:2~g:320",
    "沙漏里的沙子不落~拿起来看是坏的，翻过来又能走。~p:market~craft:curio_sandglass:1~g:330",
    "丘陵下的洞~挖井挖到一半，挖出个空腔。~s:moundmirror~kill:moundmirror:2~g:240",
    "一封信没寄出去~收信人早就搬走了，信还在。~p:guild~deliver:deercreek~g:400",
  ],
  hollow: [
    "打谷场的怪声~晚上有东西在谷堆里翻。~s:barn~kill:barn:1~g:190",
    "麦子病了~叶子上一片一片的黄斑。~s:greenhollow~gather:herb1:4~g:180",
    "翡翠森林的雾~雾里头什么都看不清，走出来时方向是反的。~s:jadeforest~kill:jadeforest:2~g:270",
    "芦苇荡的绳子~有人把船系在里面，一直没回来。~s:reedmarsh~gather:reed1:2~g:200",
    "村口的风车~轴磨秃了，磨坊主要一截新的。~p:windmill~craft:part_handle:1~g:230",
    "河岸浅滩的网~网上挂满了不知道哪来的东西。~s:shallowbank~gather:fish1:3~g:220",
    "掉在田里的木马~孩子把木马带出去，回来时只剩一只手。~p:guild~drop:quest_hollow_horse:2~g:240",
    "铁匠的请求~他说这辈子没打过这么别扭的一件东西。~p:alchemy~craft:gear_woodaxe:1~g:260",
    "孩子画的图~画上是个没见过的眼睛。~p:stable~kill:greenhollow:1~g:190",
    "送一筐菜去关下~翠谷的菜在关下能卖好价钱。~p:market~deliver:frostgate~g:360",
  ],
  redcliff: [
    "矿井里的回声~下面的回声比说话的人慢半拍。~s:abandonmine~kill:abandonmine:2~g:280",
    "熔炼坊的订单~上头要的这批货，成色得压得住。~p:alchemy~craft:ingot_orichalcum:1~g:380",
    "崖下的东西~落潮的时候能捡到些奇怪的玩意儿。~s:cliffbeach~gather:shell1:2~g:200",
    "硫磺味~这几天味道特别重，守夜人说下面有东西醒了。~s:mysticmine~boss:mysticmine~g:640",
    "矿工的护符~有个矿工说护符落在矿道里了，他自己不敢回去找。~p:guild~drop:quest_redcliff_charm:3~g:320",
    "锈掉的镐头~矿工要一把新的，说旧的那把是自己断的。~p:market~craft:gear_pick:1~g:300",
    "灯塔的旧账~上一任守塔人留下了一本东西。~p:fountain~visit:oldlight~g:180",
    "赤岩崖上的篝火~有人在那儿点了火，也没见人。~s:redcliff~kill:redcliff:2~g:300",
    "一车矿要押到关下~路上不太平。~p:guild~deliver:frostgate~g:460",
    "高地森林的猎人~他说最近林子里的东西变多了。~s:highforest~kill:highforest:2~g:270",
  ],
  mosstone: [
    "湖口的木桩~桩子下面好像挂着什么，缠满了水底的芦苇和水草。~s:mosstonepier~gather:reed1:3~g:200",
    "发条鱼~有人说看见一条鱼自己在动，没有水也在动。~p:alchemy~craft:curio_clockwork_fish:1~g:400",
    "三脚小壶~商会要一件拿得出手的摆设。~p:market~craft:curio_teapot:1~g:380",
    "北岭的小径~路上多了很多新踩的脚印。~s:mosstonetrail~kill:mosstonetrail:2~g:260",
    "魔导矿区的灯~灯灭了一大片，矿工不敢下去，得先弄几块能引火的石头照路。~s:mosstonestone~gather:stonefire1:3~g:320",
    "落日沼泽的雾~雾是红的，闻起来像铁锈。~s:mosstoneswamp~boss:mosstoneswamp~g:660",
    "渡口的铜钥匙~船夫说钥匙掉进水里了，可那锁还等着开。~p:guild~drop:quest_mosstone_key:2~g:280",
    "后山森林的鸟~这几天一只都不叫。~s:mosstonebackwoods~kill:mosstonebackwoods:2~g:230",
    "浅滩上的罐子~底下压着个封了口的罐子。~s:mosstonelake~gather:clay1:3~g:210",
    "去赤崖港送一份图纸~路上不能弄湿。~p:guild~deliver:redcliff~g:420",
  ],
  amberhold2: [
    "旧矿道(西)的铃声~下面有铃铛在响，可谁会在下面摇铃。~s:ambermine~kill:ambermine:3~g:300",
    "门外料场的木料~说好昨天送到，一直没来，先去料场捡几根干燥的庭木枝救急。~s:amberlumber~gather:wood1:5~g:240",
    "大锻炉的火~炉子烧得太旺，铁水要溢出来了。~p:alchemy~craft:ingot_mithril:1~g:420",
    "旧矿道(东)的雪~雪从缝里灌进去，把路堵了。~s:ambersnow~kill:ambersnow:3~g:300",
    "后山雪林的猎人~他说林子深处有东西在跟着他。~s:amberbackhill~kill:amberbackhill:2~g:280",
    "顶峰上的旗~旗子换了三次，都被风扯了。~s:amberpeak~gather:silk2:2~g:250",
    "护卫的请求~他说这件东西自己扛不动。~p:market~craft:gear_ironsword:1~g:340",
    "老火镰~守矿的人把它忘在雪地里了，说是祖上传下来的。~p:guild~drop:quest_amberhold_firesteel:3~g:340",
    "石子弹子棋~商会说摆一副在柜上，好看来客。~p:market~craft:curio_gomoku:1~g:280",
    "送一车锭去月镜镇~这趟路有点远。~p:alchemy~deliver:mirror~g:480",
  ],
  deercreek: [
    "巨树林的光~林子里的光跟外面不一样，暗得早。~s:deercreekgreatwood~boss:deercreekgreatwood~g:680",
    "倒木林的蘑菇~长得太好了，好得有点不对劲。~s:deercreeklog~gather:cap2:3~g:220",
    "木桥的板子~断了两块，得换。~p:harbor~craft:part_handle:1~g:230",
    "蘑菇坡的怪~采蘑菇的人被什么吓跑了好几次。~s:deercreekmush~kill:deercreekmush:1~g:240",
    "阳光山坡的蜂~蜂群把整片坡占了，得先采几把蒲草做个熏烟把蜂熏走。~s:deercreektrail~gather:grass2:4~g:260",
    "溪水上游的网~有人在上游下了网，鱼都不下来了。~s:deercreekcreek~kill:deercreekcreek:2~g:230",
    "渡口的船~船底漏了，船夫说再修一次就不修了。~s:deercreekferry~gather:wood2:3~g:210",
    "木桥边的手套~木匠说他的一只手套掉在桥那头了，另一只还在手上。~p:guild~drop:quest_deercreek_glove:2~g:260",
    "树洞工房的订单~要一批趁手的家什。~p:alchemy~craft:gear_sickle:1~g:240",
    "送一篮药草去月镜镇~有人等着用。~p:guild~deliver:mirror~g:400",
  ],
};

function parseNeed(raw) {
  const [k, a, b] = raw.split(":");
  switch (k) {
    case "kill": return { type: "kill", spot: a, count: Number(b) || 1 };
    case "boss": return { type: "boss", spot: a };
    case "gather": return { type: "gather", material: a, count: Number(b) || 1 };
    case "craft": return { type: "craft", recipe: a, count: Number(b) || 1 };
    case "deliver": return { type: "deliver", city: a };
    case "visit": return { type: "visit", place: a };
    // drop:<道具id>:<数量> —— 打野怪随机掉的任务道具（见 TASK_ITEMS）。
    case "drop": return { type: "drop", item: a, count: Number(b) || 1 };
    // counter:<成就计数器键>:<数量> —— 恶搞任务的「奇怪条件」（累计击败/炸锅/炼成…）。
    case "counter": return { type: "counter", key: a, count: Number(b) || 1 };
    case "gained": return { type: "gained", material: a, count: Number(b) || 1 };
    default: return { type: "none" };
  }
}

function parseReward(raw) {
  const out = {};
  for (const seg of raw.split("+")) {
    const [k, v] = seg.split(":");
    if (k === "g") out.gold = Number(v) || 0;
    else if (k === "ap") out.alchemyPoints = Number(v) || 0;
    else if (k === "bp") out.battlePoints = Number(v) || 0;
    else if (k === "r") out.recipeId = v;
    else if (k === "m") out.materialId = v;
  }
  return out;
}

function parseTrigger(raw, city) {
  if (raw === "a" || !raw) return null;
  const [k, v] = raw.split(":");
  if (k === "p") return { kind: "place", city, place: v };
  if (k === "s") return { kind: "spot", city, spot: v };
  return null;
}

export const RANDOM_TASKS = Object.entries(RANDOM_RAW).flatMap(([city, rows]) =>
  rows.map((row, i) => {
    const [title, desc, triggerRaw, needRaw, rewardRaw] = row.split("~");
    const need = parseNeed(needRaw);
    const trigger = parseTrigger(triggerRaw, city);
    // 送货类：交付点默认在别的城（用户原话「要到另外一个城镇交」）。
    const turnIn =
      need.type === "deliver"
        ? { kind: "place", city: need.city, place: "market" }
        : trigger;
    return {
      id: `rand_${city}_${String(i + 1).padStart(2, "0")}`,
      kind: "random",
      city,
      title,
      desc: desc || "",
      trigger,
      turnIn,
      need,
      reward: parseReward(rewardRaw),
    };
  }),
);

// ── 恶搞任务（2026-12-27）：玛拉利亚 6 城 + 浮空群岛 7 城 各 1 条 ──
// 用户 12-23 定的「奇怪条件」：把 12-23 定下的条件做成新区域的奇怪委托，
// 办的都不是正经事，换回来的是 12 件恶搞饰品 + 1 张鲈鱼垂钓者图纸。
// 条件都走成就计数器（counter:键:数量）或累计获得（gained:素材:数量）——
// 和成就那边同一本账，不另开计数器。
// 「鲈鱼王认证」原话是上交 100 条鲈鱼：储物箱单素材上限 99，所以改成
// 「累计获得 鲈鱼 ×100」（gained 读 workshop.gained，不受 99 限制）。
const PRANK_COUNTER_LABEL = {
  killGoblin: ["击败地精", "只"],
  killConstruct: ["击败构造体", "只"],
  killDragon: ["击败龙族", "只"],
  killBeast: ["击败野兽", "只"],
  killUndead: ["击败死灵", "只"],
  killFish: ["击败鱼类", "只"],
  brewFail: ["炸锅", "次"],
  brew: ["炼成", "次"],
  gather: ["带回素材", "份"],
  trip: ["出门远征", "趟"],
  killBug: ["击败昆虫", "只"],
  killBird: ["击败飞鸟", "只"],
  killPlant: ["击败植物", "株"],
  killElement: ["击败元素与精怪", "只"],
};
const PRANK_CITIES = [
  {
    city: "pinewind", id: "prank_pinewind_fishking", title: "一百条鲈鱼",
    desc: "玛卡镇的公会门口贴着一张褪色的告示：谁能累计钓到一百条鲈鱼，老渔民就把压箱底的证书让出来。没人知道那证书是真是假。",
    need: { type: "gained", material: "fish_bass", count: 100 },
    reward: { gold: 260, recipeId: "gear_joke_fishking" },
  },
  {
    city: "manaliaacad", id: "prank_acad_goggles", title: "捡漏者的眼镜",
    desc: "学园城的一位老教授说：捡过一千样东西的人，才配得上他这副眼镜。",
    need: { type: "counter", key: "gather", count: 1000 },
    reward: { gold: 220, recipeId: "gear_joke_goggles" },
  },
  {
    city: "stonestep", id: "prank_stonestep_badluck", title: "炸锅十次",
    desc: "法拉镇以炼金术闻名。镇上的炼金师们说，连炸十锅还没放弃的人，才配得上那枚倒霉蛋护符。",
    need: { type: "counter", key: "brewFail", count: 10 },
    reward: { gold: 180, recipeId: "gear_joke_badluck" },
  },
  {
    city: "bluebay", id: "prank_bluebay_mala", title: "五百份收成",
    desc: "卡米希尔平原今年大丰收。田埂上的老农把一串磨得发亮的木念珠挂在稻草人身上：收够五百份东西，它就归你。",
    need: { type: "counter", key: "gather", count: 500 },
    reward: { gold: 180, recipeId: "gear_joke_mala" },
  },
  {
    city: "saltlake", id: "prank_saltlake_golem", title: "会动的铁疙瘩",
    desc: "卡伦西亚山谷的晶石洞里，那些铁疙瘩最近越来越多了。镇上的人说，打倒一千个，这枚齿轮就归你。",
    need: { type: "counter", key: "killConstruct", count: 1000 },
    reward: { gold: 320, recipeId: "gear_joke_golembreaker" },
  },
  {
    city: "greenstone", id: "prank_greenstone_dragon", title: "龙脊雪山上的屠户",
    desc: "霜脊山谷的猎人协会挂了块铜牌：在龙脊雪山的传说里，屠过五百条龙族的人才有资格拿走它。",
    need: { type: "counter", key: "killDragon", count: 500 },
    reward: { gold: 360, recipeId: "gear_joke_dragonslayer" },
  },
  {
    city: "goldwheat", id: "prank_goldwheat_bassrod", title: "鲈鱼垂钓者",
    desc: "艾尔米西亚湖的湖心栈桥上坐着个老头，只钓鲈鱼。他说只要你能攒下三十条鲈鱼，就把他那根鱼竿的图纸给你。",
    need: { type: "gather", material: "fish_bass", count: 30 },
    reward: { gold: 200, recipeId: "gear_joke_bass_rod" },
  },
  {
    city: "skyport", id: "prank_skyport_goblin", title: "云港的哥布林",
    desc: "飞艇货场的哥布林把搬运工折腾得够呛。云港的公会悬赏：谁能累计打倒五百只哥布林，就把这枚兽牙徽章别在他胸前。",
    need: { type: "counter", key: "killGoblin", count: 500 },
    reward: { gold: 300, recipeId: "gear_joke_goblinbadge" },
  },
  {
    city: "anvil", id: "prank_anvil_undead", title: "夜空遗迹的鬼火",
    desc: "夜空遗迹里游荡的鬼火一到夜里就格外精神。遗迹看守说，累计打倒五百个亡者之流，这截银十字就送给你。",
    need: { type: "counter", key: "killUndead", count: 500 },
    reward: { gold: 300, recipeId: "gear_joke_undeadfoe" },
  },
  {
    city: "lampwick", id: "prank_lampwick_cat", title: "猫的护符",
    desc: "夜星湾的渔夫们最近很头疼——海里的鱼都被一只猫盯上了。他说你只要累计打倒两百条鱼，这个小猫爪印就归你。",
    need: { type: "counter", key: "killFish", count: 200 },
    reward: { gold: 160, recipeId: "gear_joke_cat_charm" },
  },
  {
    city: "cloudtop", id: "prank_cloudtop_glass", title: "五百炉玻璃",
    desc: "云顶湖的玻璃匠说，连着开五百炉火的人，手稳得能捏住玻璃——所以这枚拳头大小的玻璃蛋只能给他。",
    need: { type: "counter", key: "brew", count: 500 },
    reward: { gold: 340, recipeId: "gear_joke_glasscannon" },
  },
  {
    city: "gullport", id: "prank_gullport_beast", title: "浮岛上的野兽",
    desc: "卡拉米特浮岛的羊毛被野兽叼走了一半。岛民们放话：累计打倒一千只野兽，这撮狼毛就归谁。",
    need: { type: "counter", key: "killBeast", count: 1000 },
    reward: { gold: 300, recipeId: "gear_joke_beastbane" },
  },
  {
    city: "duneport", id: "prank_duneport_floatstone", title: "飘起来的石头",
    desc: "希米尔德浮岛上的老人已经出门三百趟了。他说等你累计出门次数跟他一样多，就把这块不肯落地的石头送给你。",
    need: { type: "counter", key: "trip", count: 300 },
    reward: { gold: 260, recipeId: "gear_joke_floatstone" },
  },
];
export const PRANK_TASKS = PRANK_CITIES.map((t) => ({
  id: t.id,
  kind: "prank",
  city: t.city,
  title: t.title,
  desc: t.desc,
  trigger: { kind: "place", city: t.city, place: "guild" },
  turnIn: { kind: "place", city: t.city, place: "guild" },
  need: t.need,
  reward: t.reward,
}));

export const LOCAL_TASKS = (GENCONTENT.tasks || []).filter((t) => t.kind === "local");
export const GEN_PRANK_TASKS = (GENCONTENT.tasks || []).filter((t) => t.kind === "prank");
export const ALL_TASKS = [...MAIN_TASKS, ...GUIDE_TASKS, ...RANDOM_TASKS, ...PRANK_TASKS, ...LOCAL_TASKS, ...GEN_PRANK_TASKS];
const BY_ID = new Map(ALL_TASKS.map((t) => [t.id, t]));

export function taskById(id) {
  return BY_ID.get(id) || null;
}
export function tasksOfKind(kind) {
  return ALL_TASKS.filter((t) => t.kind === kind);
}
export function randomTasksOfCity(city) {
  return RANDOM_TASKS.filter((t) => t.city === city);
}

// ── 存档状态 ──────────────────────────────────────────────
// w.tasks = {
//   active: { taskId: { at } },      // 已经触发接下的
//   done:   { taskId: at },          // 已交付
//   counters: { "kill:<spot>": n, "boss:<spot>": n, ... },
//   cleared: { spotId: at },         // 采集点「全部敌人已战胜」
//   items:  { 道具id: n },           // 野外打怪掉的任务道具（见 TASK_ITEMS）
//   points: { battle, alchemy, talent } // 任务奖励的技能点（跟成就里程碑那本账分开记）
// }
export function blankTasks() {
  return { active: {}, done: {}, counters: {}, cleared: {}, items: {}, points: { battle: 0, alchemy: 0, talent: 0 } };
}

export function ensureTasks(w) {
  if (!w.tasks || typeof w.tasks !== "object") w.tasks = blankTasks();
  const t = w.tasks;
  for (const k of ["active", "done", "counters", "cleared", "items"]) {
    if (!t[k] || typeof t[k] !== "object") t[k] = {};
  }
  return t;
}

export function counterOf(w, key) {
  const t = ensureTasks(w);
  return Number(t.counters[key]) || 0;
}

export function bumpTaskCounter(w, key, n = 1) {
  const t = ensureTasks(w);
  t.counters[key] = (Number(t.counters[key]) || 0) + n;
  return t.counters[key];
}

export function markSpotCleared(w, spotId, at) {
  if (!spotId) return false;
  const t = ensureTasks(w);
  if (t.cleared[spotId]) return false;
  t.cleared[spotId] = at || Date.now();
  return true;
}

// ── 进度判定 ──────────────────────────────────────────────
export function taskProgress(w, task) {
  const n = task?.need || {};
  const ws = w?.workshop || {};
  switch (n.type) {
    case "kill":
      return counterOf(w, `kill:${n.spot}`);
    case "boss":
      return counterOf(w, `boss:${n.spot}`);
    case "clearSpots": {
      const t = ensureTasks(w);
      return (n.spots || []).filter((s) => !!t.cleared[s]).length;
    }
    case "gather": {
      const box = ws.materials || {};
      return Number(box[n.material]) || 0;
    }
    case "craft":
      return Number((ws.crafted || {})[n.recipe]) || 0;
    case "visit":
      return Number((w?.city?.visits || {})[n.place]) || 0;
    case "deliver":
      return 0; // 送货靠「到别的城交付」这一下判，不靠累积
    case "drop":
      return Number((ensureTasks(w).items || {})[n.item]) || 0;
    case "level": {
      const lv = w?.levels?.[n.track]?.level || 1;
      return lv;
    }
    case "commissions": {
      // 累计完成委托次数（2026-12-03 用户 m06122 第 3 条要的任务链条件之一）。
      // 只数「委托」，不含任务链自己的交付 —— 那批在 claimHistory 里带 quest 字段。
      const hist = Array.isArray(ws.claimHistory) ? ws.claimHistory : [];
      return hist.filter((h) => !h.quest).length;
    }
    case "counter": {
      // 恶搞任务：读成就计数器那本账（击杀分族 / 炸锅 / 炼成 / 带回素材 / 出门…）。
      // 先同步一次，老存档的 counters 才会从 enemiesBeaten / gained 这些总账回填。
      try { syncCounters(w); } catch {}
      return Number(w?.achievements?.counters?.[n.key]) || 0;
    }
    case "gained":
      return Number((ws.gained || {})[n.material]) || 0;
    case "creditsEarned":
      // 2026-12-28 v2（用户 m08156 F「就用现在的」）：学园学分「累计获得」，花掉也不减。
      return Number(ws.creditsEarned) || 0;
    case "dockTicketsEarned":
      // 2026-12-28 v2：船坞工票「累计获得」，花掉也不减。
      return Number(ws.dockTicketsEarned) || 0;
    default:
      return 0;
  }
}

export function taskProgressMax(task) {
  const n = task?.need || {};
  if (n.type === "clearSpots") return (n.spots || []).length;
  if (n.type === "boss") return 1;
  if (n.type === "deliver") return 1;
  if (n.type === "visit") return 1;
  return Number(n.count) || 1;
}

export function isTaskReady(w, task) {
  if (!task) return false;
  const n = task.need || {};
  if (n.type === "deliver") return true; // 走到交付点就算
  return taskProgress(w, task) >= taskProgressMax(task);
}

// 这条任务现在能不能被看见（主线一直可见；攻略要等前一批；随机要本城）。
export function isTaskUnlocked(w, task) {
  const t = ensureTasks(w);
  if (task.unlock?.task && !t.done[task.unlock.task]) return false;
  return true;
}

export function isTaskDone(w, task) {
  return !!ensureTasks(w).done[task.id];
}

export function isTaskActive(w, task) {
  return !!ensureTasks(w).active[task.id];
}

// 一条任务当前该显示成什么状态：
//   done        已交
//   ready       条件够了，去交付点交
//   active      已接下，还没做完
//   available   看得见但还没接（要先去触发点）
//   hidden      还看不见（前一批没打完）
export function taskStatus(w, task) {
  if (isTaskDone(w, task)) return "done";
  if (!isTaskUnlocked(w, task)) return "hidden";
  const t = ensureTasks(w);
  if (t.active[task.id]) return isTaskReady(w, task) ? "ready" : "active";
  // 没有触发点的任务（主线）自动算接下了
  if (!task.trigger) return isTaskReady(w, task) ? "ready" : "active";
  return "available";
}

// 记录「她此刻在哪」—— 交付只认「人在那个地方」，不认点按钮。
// 存进 w.tasks.here，两小时内有效（出了城/回了家就自然过期，不需要额外的清理逻辑）。
export const HERE_TTL_MS = 2 * 60 * 60 * 1000;

export function noteHere(w, where, now) {
  const t = ensureTasks(w);
  if (!where) return;
  t.here = { ...where, at: now || Date.now() };
}

export function hereNow(w, now) {
  const t = ensureTasks(w);
  const h = t.here;
  if (!h) return null;
  if ((now || Date.now()) - (Number(h.at) || 0) > HERE_TTL_MS) return null;
  return h;
}

// ── 触发 / 交付 ──────────────────────────────────────────

// 到了一个地方（城里的设施 place，或野外的采集点 spot），看看有没有任务在这儿触发。
// 返回被触发的任务数组。
export function triggerTasksAt(w, where, now) {
  const t = ensureTasks(w);
  const out = [];
  for (const task of ALL_TASKS) {
    if (!task.trigger) continue;
    if (t.active[task.id] || t.done[task.id]) continue;
    if (!isTaskUnlocked(w, task)) continue;
    const g = task.trigger;
    if (g.kind === "place" && where.kind === "place") {
      if (g.city !== where.city || g.place !== where.place) continue;
    } else if (g.kind === "spot" && where.kind === "spot") {
      if (g.spot !== where.spot) continue;
    } else continue;
    t.active[task.id] = { at: now || Date.now() };
    out.push(task);
  }
  return out;
}

// 这条任务是不是「要打怪捡东西」的那类（只有它才吃掉落）。
function dropNeedOf(task) {
  const n = task?.need || {};
  return n.type === "drop" ? n : null;
}

/**
 * 打赢一场野怪之后摇一次「有没有掉任务道具」。
 * 口径（用户原话「几率不能太低」）：基础 30%，头目 100%，同一趟里每场都摇。
 * 只给「已经接下、还没交」的 drop 型任务掉，且只掉它要的那件、最多掉到够数为止
 * —— 玩家不该被一堆用不上的任务道具塞满。
 * 返回 [{ task, item, count }] 方便 world.mjs 发事件。
 */
export const TASK_DROP_BASE = 0.3;
export function rollTaskDrop(w, spotId, isBoss, rand = Math.random) {
  const t = ensureTasks(w);
  if (!spotId) return [];
  const out = [];
  for (const task of ALL_TASKS) {
    const need = dropNeedOf(task);
    if (!need) continue;
    if (!t.active[task.id] || t.done[task.id]) continue;
    const g = task.trigger;
    // 触发点就是这片野外（trigger 是 spot 且对得上），或者这任务压根没指定野外（a: 自动触发）。
    if (g && g.kind === "spot" && g.spot !== spotId) continue;
    // 在公会/集市接的「找东西」，只在那座城这一带的野外掉 —— 别让玩家跑到隔壁省去找一枚铜钥匙。
    if (g && g.kind === "place" && g.city && spotCityOf(spotId) && spotCityOf(spotId) !== g.city) continue;
    const have = Number(t.items[need.item]) || 0;
    if (have >= need.count) continue;
    const p = isBoss ? 1 : TASK_DROP_BASE;
    if (rand() >= p) continue;
    const give = Math.min(need.count - have, 1);
    t.items[need.item] = have + give;
    out.push({ task, item: need.item, count: give });
  }
  return out;
}

// 交任务时把用掉的道具清掉（一次交清，不做部分扣减）。
export function consumeTaskItems(w, task) {
  const need = dropNeedOf(task);
  if (!need) return;
  const t = ensureTasks(w);
  const have = Number(t.items[need.item]) || 0;
  const use = Math.min(have, Number(need.count) || 1);
  const left = have - use;
  if (left > 0) t.items[need.item] = left;
  else delete t.items[need.item];
}

export function canClaimAt(w, task, where) {
  if (!task || !where) return false;
  if (isTaskDone(w, task)) return false;
  if (!ensureTasks(w).active[task.id]) return false;
  if (!isTaskReady(w, task)) return false;
  const g = task.turnIn;
  if (!g) return true; // 主线没有交付点，随时可交
  if (g.kind === "place" && where.kind === "place") {
    return g.city === where.city && (!g.place || g.place === where.place);
  }
  if (g.kind === "spot" && where.kind === "spot") return g.spot === where.spot;
  return false;
}

// ── 面板（给前端用；纯数据，不含判断以外的副作用） ─────────
// ── id → 中文（点位 / 地点 / 触发点说明） ──────────────────
const PLACE_LABELS = (() => {
  const out = {};
  try {
    for (const p of PLACES || []) out[p.id] = p.label || p.id;
  } catch {}
  return out;
})();

function spotLabelOf(id) {
  return PLACE_LABELS[id] || id;
}

// 这个采集点属于哪座城的野外（找不到返回 ""）。
const SPOT_CITY = (() => {
  const out = {};
  try {
    for (const [city, area] of Object.entries(AREA_MAPS || {})) {
      for (const sp of area?.spots || []) out[sp.id] = city;
    }
  } catch {}
  return out;
})();
function spotCityOf(id) {
  return SPOT_CITY[id] || "";
}
function spotMeta(task) {
  const need = task?.need || {};
  const spot = need.spot || need.spots?.[0] || task?.trigger?.spot || "";
  return {
    spotLabel: spot ? spotLabelOf(spot) : "",
    materialLabel: (need.material || need.materialId)
      ? MAT_LABEL[need.material || need.materialId] || (need.material || need.materialId)
      : "",
    recipeLabel: (need.recipe || need.recipeId)
      ? RECIPE_LABEL[need.recipe || need.recipeId] || (need.recipe || need.recipeId)
      : "",
    cityLabel: need.city ? CITY_LABEL[need.city] || need.city : "",
    placeLabel: (need.place || task?.trigger?.place) ? placeText(need.place || task?.trigger?.place, task?.trigger?.city || task?.city) : "",
  };
}
const PLACE_KIND_LABEL = {
  market: "集市", smith: "铁匠铺", guild: "冒险者工会", inn: "旅社",
  recipeshop: "配方小铺", port: "码头", harbor: "港口", fountain: "喷泉",
  school: "学校", alchemy: "炼金工房",
};
function placeText(place, city) {
  const label = PLACE_KIND_LABEL[place] || PLACE_LABELS[place] || place || "";
  const c = city ? CITY_LABEL[city] || city : "";
  return c ? `${c}的${label}` : label;
}
function whereText(g) {
  if (!g) return "";
  if (g.kind === "place") return placeText(g.place, g.city);
  if (g.kind === "spot") return spotLabelOf(g.spot);
  return "";
}

export function taskPanel(w, cityId = "") {
  const t = ensureTasks(w);
  const here = cityId || w?.base || "salin";
  const mk = (task) => {
    const status = taskStatus(w, task);
    const need = task.need || {};
    return {
      id: task.id,
      kind: task.kind,
      kindLabel: TASK_KINDS[task.kind]?.label || "",
      title: task.title,
      desc: task.desc || "",
      city: task.city || "",
      tier: task.tier || 0,
      status,
      need,
      needMax: taskProgressMax(task),
      progress: Math.min(taskProgress(w, task), taskProgressMax(task)),
      reward: task.reward || {},
      trigger: task.trigger || null,
      turnIn: task.turnIn || null,
      spots: need.type === "clearSpots" ? need.spots || [] : [],
      clearedSpots: need.type === "clearSpots" ? (need.spots || []).filter((s) => !!t.cleared[s]) : [],
      // 前端只读这几个现成文案，别自己拼 id → 中文（2026-11-25 任务页改版）。
      cityLabel: task.city ? CITY_LABEL[task.city] || task.city : "",
      needText: needText(need, spotMeta(task)),
      rewardText: taskRewardText(task.reward || {}),
      triggerText: whereText(task.trigger),
      turnInText: whereText(task.turnIn),
      spotItems: need.type === "clearSpots"
        ? (need.spots || []).map((s) => ({ id: s, label: spotLabelOf(s), done: !!t.cleared[s] }))
        : [],
    };
  };
  const all = ALL_TASKS.map(mk);
  // 用户 m02676 任务页：只能显示**已经接到**的任务，不是把 88 条任务库全铺出来。
  //   active = 已接但还没做完（走到一半换城也保留）
  //   ready  = 已满足交付条件（当然可以交付，也保留）
  //   done   = 已交付，只进 finished，不出现在 current
  // 没接的任务不出现：主线/攻略/随机都要先接，接的条件由 acceptTask / questAccept 管。
  const current = all.filter((x) => x.status === "active" || x.status === "ready");
  const finished = all.filter((x) => x.status === "done");
  return { current, finished, hiddenCount: all.filter((x) => x.status === "hidden").length };
}

// ── 奖励发放（账本在这里，判定在上面的纯函数里）──────────────
// 任务的「战斗点 / 炼金点」不能跟成就里程碑混在一起（那个是从 claimed 派生、
// 上限 510 是算死的），所以单独记一本 w.tasks.points，进度那边加进去。
export function taskBonusPoints(w) {
  const t = ensureTasks(w);
  const p = t.points || {};
  return {
    battle: Math.max(0, Number(p.battle) || 0),
    alchemy: Math.max(0, Number(p.alchemy) || 0),
    talent: Math.max(0, Number(p.talent) || 0),
  };
}

function addPoints(w, key, n) {
  const t = ensureTasks(w);
  if (!t.points || typeof t.points !== "object") t.points = { battle: 0, alchemy: 0, talent: 0 };
  t.points[key] = (Number(t.points[key]) || 0) + n;
}

/**
 * 交一条任务：**只负责「该不该给、给什么」里的「给」**。
 * 前置判定（人是否在交付点 / 条件是否够）由调用方先过一遍 canClaimAt。
 * 返回真正发出去的奖励（前端拿它弹一句）。
 */
export function grantTask(w, task, now) {
  const t = ensureTasks(w);
  if (t.done[task.id]) return null;
  const r = task.reward || {};
  const granted = { gold: 0 };
  // 金币直接进钱包（workshop.gold 是唯一钱包，wallet 字段从来没用过）。
  if (!w.workshop || typeof w.workshop !== "object") w.workshop = {};
  const ws = w.workshop;
  if (Number(r.gold) > 0) {
    ws.gold = (Number(ws.gold) || 0) + Number(r.gold);
    granted.gold = Number(r.gold);
  }
  // 素材：按 99 上限发，装不下的折金币（跟成就领奖同一套规矩，别把任务卡死）。
  if (r.materialId) {
    if (!ws.materials || typeof ws.materials !== "object") ws.materials = {};
    const has = Number(ws.materials[r.materialId]) || 0;
    const want = Number(r.count) || 1;
    const give = Math.min(Math.max(0, 99 - has), want);
    if (give > 0) {
      ws.materials[r.materialId] = has + give;
      // 2026-12-28 v2：任务奖励的素材也记入「累计到手」（任务链备料门槛认 gained）。
      if (!ws.gained || typeof ws.gained !== "object") ws.gained = {};
      ws.gained[r.materialId] = (Number(ws.gained[r.materialId]) || 0) + give;
      granted.materialId = r.materialId;
      granted.count = give;
    }
    const short = want - give;
    if (short > 0) {
      const gold = short * 12;
      ws.gold = (Number(ws.gold) || 0) + gold;
      granted.gold = (granted.gold || 0) + gold;
      granted.materialOverflowGold = gold;
    }
  }
  // 配方：没学过就学会，学过折 60 金（和成就奖励一致）。
  if (r.recipeId) {
    if (!Array.isArray(ws.known)) ws.known = [];
    if (!ws.learnedAt || typeof ws.learnedAt !== "object") ws.learnedAt = {};
    if (!ws.known.includes(r.recipeId)) {
      ws.known.push(r.recipeId);
      ws.learnedAt[r.recipeId] = now;
      granted.recipeId = r.recipeId;
    } else {
      ws.gold = (Number(ws.gold) || 0) + 60;
      granted.gold = (granted.gold || 0) + 60;
      granted.duplicateRecipeGold = 60;
    }
  }
  if (Number(r.battlePoints) > 0) { addPoints(w, "battle", Number(r.battlePoints)); granted.battlePoints = Number(r.battlePoints); }
  if (Number(r.alchemyPoints) > 0) { addPoints(w, "alchemy", Number(r.alchemyPoints)); granted.alchemyPoints = Number(r.alchemyPoints); }
  if (Number(r.talentPoints) > 0) { addPoints(w, "talent", Number(r.talentPoints)); granted.talentPoints = Number(r.talentPoints); }
  // 打怪捡回来的东西交出去就没了（见 rollTaskDrop / consumeTaskItems）。
  consumeTaskItems(w, task);
  t.done[task.id] = now || Date.now();
  delete t.active[task.id];
  // 每城 10 条随机任务全做完 ⇒ 记一笔（成就那边读这个计数）。
  if (task.kind === "random" && task.city) {
    const left = randomTasksOfCity(task.city).filter((x) => !t.done[x.id]).length;
    if (left === 0) granted.cityRandomDone = task.city;
  }
  return granted;
}


// 和 canClaimAt 同一套判据，只是把「为什么不能交」也带上，给命令层/面板直接用。
export function claimCheck(w, task, where) {
  if (!task) return { ok: false, why: "没有这条任务" };
  if (isTaskDone(w, task)) return { ok: false, why: "这条已经交过了" };
  if (!task.trigger && !ensureTasks(w).active[task.id]) {
    // 主线没有触发点：一直挂着，随时可交（跟 taskStatus 里「自动算接下」同一口径）。
    if (!isTaskReady(w, task)) {
      const got = taskProgress(w, task);
      const max = taskProgressMax(task);
      return { ok: false, why: `还差 ${Math.max(0, max - got)} 份` };
    }
    return { ok: true };
  }
  if (!ensureTasks(w).active[task.id]) {
    return { ok: false, why: "还没在这条任务该触发的地方遇上它" };
  }
  if (!isTaskReady(w, task)) {
    const got = taskProgress(w, task);
    const max = taskProgressMax(task);
    return { ok: false, why: `还差 ${Math.max(0, max - got)} 份` };
  }
  const g = task.turnIn;
  if (!g) return { ok: true }; // 主线没有交付点
  if (!where) return { ok: false, why: "得先走到该去的地方" };
  if (g.kind === "place" && where.kind === "place") {
    if (g.city !== where.city) {
      return { ok: false, why: `这个要拿到${CITY_LABEL[g.city] || g.city}去交` };
    }
    if (g.place && g.place !== where.place) {
      return { ok: false, why: `要去${g.place === "market" ? "集市" : g.place === "smith" ? "铁匠铺" : g.place === "guild" ? "冒险者工会" : g.place}交` };
    }
    return { ok: true };
  }
  if (g.kind === "spot" && where.kind === "spot") {
    return g.spot === where.spot ? { ok: true } : { ok: false, why: "得回到那个地方交" };
  }
  return { ok: false, why: "得先走到该去的地方" };
}

// 奖励说人话（前端直接显示这一行，不用自己拼）。
export function taskRewardText(reward) {
  const r = reward || {};
  const bits = [];
  if (r.gold) bits.push(`${r.gold} 金币`);
  if (r.materialId) bits.push(`${MAT_LABEL[r.materialId] || r.materialId}×${r.count || 1}`);
  if (r.recipeId) bits.push(`图纸「${RECIPE_LABEL[r.recipeId] || r.recipeId}」`);
  if (r.battlePoints) bits.push(`战斗点 +${r.battlePoints}`);
  if (r.alchemyPoints) bits.push(`炼金点 +${r.alchemyPoints}`);
  if (r.talentPoints) bits.push(`天赋点 +${r.talentPoints}`);
  return bits.join(" · ");
}
