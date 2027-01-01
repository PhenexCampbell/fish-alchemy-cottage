// 21 城专属小剧情线（方案②）—— 生成 src/core/citystory-data.mjs
//
// 用法（在 game/ 目录下）：
//   node scripts/gen-city-stories.mjs           # 干跑：只做自检，不写文件
//   node scripts/gen-city-stories.mjs --write   # 写 src/core/citystory-data.mjs 并回读自检
//
// 只产独立的静态数据文件，不直接改 quests.mjs / alchemy.mjs / world.mjs —— 由主代理统一接入：
//   · CITY_STORY_CHAINS      → 并入 QUEST_CHAINS（id 前缀 citystory_，普通公会面板接取/交付）
//   · CITY_STORY_RECIPES     → 并入 RECIPES（effect 只写 { questOnly: true }）
//   · CITY_STORY_DESC        → 并入 RECIPE_DESC
//   · CITY_STORY_PASSIVE_EFFECT / CITY_STORY_EFFECT_TEXT → 主代理在 workshop.mjs effects() 里
//     把「w.workshop.goods 里已拥有的城市纪念摆件」的被动加成汇总进来
//   · CITY_STORY_QUEST_IDS   → 21 张专属图纸的 id 清单（来源隔离）
//   · CITY_STORY_MAT_DESC    → 无新增素材，空对象
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const WRITE = process.argv.includes("--write");
const OUT = path.join(ROOT, "src/core/citystory-data.mjs");

const AL = await import("../src/core/alchemy.mjs");
const CT = await import("../src/core/city.mjs");
const RG = await import("../src/core/region.mjs");
const PLS = await import("../src/core/places.mjs");
const Q = await import("../src/core/quests.mjs");
const TK = await import("../src/core/tasks.mjs");

const PLACE_BY_ID = new Map(PLS.PLACES.map((p) => [p.id, p]));
const LIM = new Set(AL.LIMITED_MATERIALS);

function fail(msg) {
  throw new Error("[gen-city-stories] " + msg);
}
function assert(cond, msg) {
  if (!cond) fail(msg);
}

// ── 文案/数值主数据 ────────────────────────────────────────────────
// 条件用紧凑元组描述：
//   ["visit", 设施id] / ["gained", 素材id, 数量] / ["kill", 采集点id, 次数] / ["crafted", 已有curio图纸id]
const STORIES = [
  // ───────── 第一批 6 座主城（4 环，精心打磨）─────────
  {
    cid: "salin",
    name: "盐潮里的求救信",
    hook: "港口捞起一只封了蜡的瓶子，信泡得只剩半张；落款是西边那座早该熄灯的老灯塔。守塔人说，他丢的不是灯，是一整个晚上来找他的人才。",
    lv: 10,
    unlock: null,
    stages: [
      {
        title: "泡了咸水的信",
        hint: "港口捞上来一只封了蜡的瓶子，里面的信泡得只剩半张。先去【港口】找常年在栈桥边补网的海雀婶，问问这封信该交到谁手里；再顺手在【星落滩】或【海岸灯塔】捡 2 份潮汐盐——老水手说，认信先认盐。",
        req: [["visit", "harbor"], ["gained", "salt1", 2]],
        gold: 180,
      },
      {
        title: "对岸的守灯人",
        hint: "信是西边【对岸小灯塔】的老守灯人阿岬写的。坐船过去看他一眼（去一趟对岸小灯塔），再到【海岸灯塔】把围在灯油罐边上的怪赶走 3 回——它们把灯塔当窝了，灯怎么点得着。",
        req: [["visit", "island"], ["kill", "lighthouse", 3]],
        gold: 220,
        recipe: "curio_seashell",
      },
      {
        title: "海螺做的灯罩",
        hint: "阿岬说旧时候没有玻璃灯罩，是把厚海螺壳掏空了罩在灯芯外头。去【图书馆】翻一页旧航海志（图书馆逛一次），再照刚拿到的图纸亲手做一只【海螺号角】——按终身制成记录结算，不会吞掉你的成品。",
        req: [["crafted", "curio_seashell"], ["visit", "library"]],
        gold: 260,
      },
      {
        title: "潮退之后",
        hint: "潮水退下去，礁石上露出一圈被盐腌黑的旧灯座。回【海岸灯塔】把盘踞的怪清够 6 回，再攒 4 份潮汐盐，替阿岬把这一夜的灯补上。他在信里留了一样东西给你当谢礼。",
        req: [["kill", "lighthouse", 6], ["gained", "salt1", 4]],
        gold: 480,
        story: true,
        battlePoints: 1,
      },
    ],
  },
  {
    cid: "frostgate",
    name: "哨塔的火种",
    hook: "入冬后山口那排垛灯一夜一夜地熄。守塔的老兵巴顿说，灯不是被风吹灭的，是山里有东西在吹。",
    lv: 10,
    unlock: null,
    stages: [
      {
        title: "灭了六次的灯",
        hint: "去【指挥所】找传令官问问垛灯的事：入冬以来熄了六次，守夜的兵冻伤了好几个。再到【附近丘陵】捡 2 份灰烬，巴顿说灯芯打底非它不可。",
        req: [["visit", "command"], ["gained", "ash1", 2]],
        gold: 200,
      },
      {
        title: "掺硫磺的灯油",
        hint: "老哨兵巴顿说山风太硬，灯油得掺硫磺才烧得久。去【霜脊山】或【碎石斜坡】采 2 份硫磺，再上【瞭望塔】看一眼风是从哪边灌进来的。",
        req: [["gained", "sulphur2", 2], ["visit", "school"]],
        gold: 240,
        recipe: "curio_lantern_mini",
      },
      {
        title: "把火种装进灯里",
        hint: "照着刚拿到的图纸做一件【提灯小灯】——开锅炼成就算数。做好后去【城门口】给换防的哨兵看一眼：他要照着这只灯，给垛口上的灯续火。",
        req: [["crafted", "curio_lantern_mini"], ["visit", "harbor"]],
        gold: 280,
      },
      {
        title: "守关铜火符",
        hint: "火种稳住了。可火光把山里的兽群引了过来——到【赤脊高地】击退它们 3 回，再在【关下松林】剥 2 份树皮回来当引火物。巴顿说，守关人的谢礼是一枚老铜符。",
        req: [["kill", "redridge", 3], ["gained", "bark2", 2]],
        gold: 500,
        story: true,
        battlePoints: 1,
      },
    ],
  },
  {
    cid: "mirror",
    name: "月亮上的裂缝",
    hook: "湖面倒映的月亮缺了一角。观星的老妇玛尔塔说是湖底有人把月亮弄碎了一块——可那裂缝，昨天下雨时还在移动。",
    lv: 10,
    unlock: null,
    stages: [
      {
        title: "水里的月亮缺了一角",
        hint: "去【柳树广场】找每晚在湖边看月亮的老星官玛尔塔，她说昨夜湖里的月亮裂了一道缝。再顺手在【湖畔芦荡】割 2 把芦苇——她要给观星镜扎个新框。",
        req: [["visit", "fountain"], ["gained", "reed1", 2]],
        gold: 200,
      },
      {
        title: "教堂彩窗下的星图",
        hint: "玛尔塔说上回看见裂缝的人，把星图抄在了【教堂】的彩窗底下。去教堂看一眼，再去【月亮森林】找 2 份月光苔——那东西只在月亮最圆的地方发亮。",
        req: [["visit", "church"], ["gained", "moon2", 2]],
        gold: 240,
        recipe: "curio_starmap_mini",
      },
      {
        title: "把缺的那角补上",
        hint: "照图纸做一只【袖珍星图】（终身制成即可）。做好后去【果园】找玛尔塔：她下午都在那儿晒太阳，正好对一对星位。",
        req: [["crafted", "curio_starmap_mini"], ["visit", "orchard"]],
        gold: 280,
      },
      {
        title: "镜湖重圆",
        hint: "哪有什么裂缝——是湖面浮渣映出来的。到【月镜湖】把搅浑水面的怪清掉 4 回，再带 2 条银鳞鱼回来喂给湖边的水鸟，月亮就又是圆的了。玛尔塔说，这幅月相琉璃盏送你。",
        req: [["kill", "mirrorlake", 4], ["gained", "fish2", 2]],
        gold: 520,
        story: true,
        battlePoints: 1,
      },
    ],
  },
  {
    cid: "deercreek",
    name: "会说话的树根",
    hook: "巨木城的孩子夜里都听见老树根在说话。护林人老柞说那不是风声，风不会一口气说三个晚上。",
    lv: 10,
    unlock: null,
    stages: [
      {
        title: "夜里有人在说话",
        hint: "去【林中学校】找蕨老师：孩子们说夜里听见老树根在说话。她说先别怕，去【蘑菇坡】采 2 朵圆蘑来——把圆蘑贴到树皮上，就能听见树底下的动静。",
        req: [["visit", "school"], ["gained", "cap1", 2]],
        gold: 200,
      },
      {
        title: "倒木上的年轮",
        hint: "到【倒木林】看看那棵被风刮倒的老树（先在倒木林击退围着树根的怪 3 回），再回【枝上公会】问护林人老柞：这棵树活了多少年。",
        req: [["kill", "deercreeklog", 3], ["visit", "guild"]],
        gold: 240,
        recipe: "curio_birdnest",
      },
      {
        title: "请一个听诊的",
        hint: "蕨老师说，把做好的【空鸟巢】挂在树洞口，风穿过时会有回响，像树在应声。照图纸做一件，再去【农肥堆场】找老柞——他每天在那儿翻堆肥。",
        req: [["crafted", "curio_birdnest"], ["visit", "roots"]],
        gold: 280,
      },
      {
        title: "它说的是谢谢",
        hint: "树根说的是「水」。到【巨树林】把堵住树根的怪清掉 4 回，再去【木桥溪口】采 3 份清泉水——把水浇在根上，老树就把压了百年的东西吐了出来。",
        req: [["kill", "deercreekgreatwood", 4], ["gained", "water1", 3]],
        gold: 520,
        story: true,
        battlePoints: 1,
      },
    ],
  },
  {
    cid: "manaliaacad",
    name: "失落的炼金笔记",
    hook: "尖顶图书馆里有一本没人认领的炼金笔记，借书卡上的名字早该毕业了。最后一页被人撕掉——撕口还很新。",
    lv: 12,
    unlock: null,
    stages: [
      {
        title: "夹错的借书卡",
        hint: "去【尖顶图书馆】找老馆员霍恩：有本炼金笔记的借书卡上写着一个几十年前的名字，人早该毕业了。再去【学院湖畔】采 2 把青苔，霍恩说给旧书补角正好。",
        req: [["visit", "library"], ["gained", "herb1", 2]],
        gold: 220,
      },
      {
        title: "书脊里的星砂",
        hint: "霍恩说笔记最后一页的符号，和【旧石回廊】石柱上的拓片对得上。到旧石回廊击退游荡的怪 3 回，再回【炼金实验室】找薇达助教确认。",
        req: [["kill", "acadstone", 3], ["visit", "alchemy"]],
        gold: 260,
        recipe: "curio_featherpen",
      },
      {
        title: "把笔记补完",
        hint: "薇达助教说，笔记缺的最后一页要配一支【羽毛笔】才好抄。照图纸做一支，再去【学院食堂】——她说笔记的主人当年最爱坐那张靠窗的桌子。",
        req: [["crafted", "curio_featherpen"], ["visit", "eatery"]],
        gold: 300,
      },
      {
        title: "门后的那一行",
        hint: "去【教学楼】的后门看看（教学楼逛一次），再回【学院湖畔】把搅水的怪清掉 4 回。笔记的最后一页，就压在那块被学生摸了四十年的门板上。",
        req: [["visit", "spot11"], ["kill", "acadlake", 4]],
        gold: 560,
        story: true,
        battlePoints: 1,
      },
    ],
  },
  {
    cid: "skyport",
    name: "失灵的罗盘",
    hook: "系泊塔挂了三块「请勿使用」的牌子：三艘飞艇的罗盘同时失灵，指针转得像抽了风。老领航员卡伦说，是云里有什么东西在拽它们。",
    lv: 12,
    unlock: null,
    stages: [
      {
        title: "针不指北",
        hint: "去【系泊塔】找老领航员卡伦：三艘飞艇的罗盘同时失灵，指针像被什么东西吸住了。再从【飞艇货场】捡 2 块破铜片给他当实验料。",
        req: [["visit", "tower"], ["gained", "scrap1", 2]],
        gold: 220,
      },
      {
        title: "云瀑上的磁石",
        hint: "卡伦说罗盘是被云瀑栈道的怪吸歪的。到【云瀑栈道】清掉 3 回怪，再去【货运仓库】翻一翻旧货单，看有没有别的飞艇也报过同样的事。",
        req: [["kill", "skyportcloudfall", 3], ["visit", "warehouse"]],
        gold: 260,
        recipe: "curio_orb",
      },
      {
        title: "重新校准",
        hint: "照图纸做一只【星象仪】来校罗盘（做出来就算数）。做好后去【空港公会】登个记——卡伦说这算空港的公共维修，得走个手续。",
        req: [["crafted", "curio_orb"], ["visit", "guild"]],
        gold: 300,
      },
      {
        title: "定住这阵风",
        hint: "到【旧缆索塔】把卡住风向标的怪清掉 4 回，再在【云港栈桥】拾 2 块海玻璃。卡伦会把它们磨成一只黄铜定风罗盘，送给把这阵风定下来的人。",
        req: [["kill", "skyportvault", 4], ["gained", "glass2", 2]],
        gold: 560,
        story: true,
        battlePoints: 1,
      },
    ],
  },

  // ───────── 其余 15 城（3 环轻量故事）─────────
  {
    cid: "hollow",
    name: "风车停转的那天",
    hook: "翠谷村的风车卡住了，水车还在转，磨坊的麦子却堆成了山。老麦蹲在风车脚下数叶片——少了一片。",
    lv: 8,
    unlock: null,
    stages: [
      {
        title: "风车不转了",
        hint: "去【风车磨坊】找老麦：风车叶片卡住了，全村的面粉都断在这几天。先去【翠谷】割 2 把长叶草，他要拿来编绑带。",
        req: [["visit", "windmill"], ["gained", "grass1", 2]],
        gold: 160,
      },
      {
        title: "谷仓里的动静",
        hint: "老麦说叶片是被田鼠咬烂的。到【打谷场】赶走偷谷子的怪 3 回，再去【公告板】看看谁家也丢了麦子。",
        req: [["kill", "barn", 3], ["visit", "notice"]],
        gold: 200,
        recipe: "curio_winchime",
      },
      {
        title: "麦浪又起了",
        hint: "照图纸做一只【三管风铃】挂在风车新叶上（终身制成即可），再去【翡翠森林】赶走 2 回林子里的怪，给绑带找回一点韧劲。老麦说，麦子熟了的谢礼有人送来了。",
        req: [["crafted", "curio_winchime"], ["kill", "jadeforest", 2]],
        gold: 320,
        story: true,
      },
    ],
  },
  {
    cid: "redcliff",
    name: "矿洞底下的一盏灯",
    hook: "赤崖港的废弃矿洞底下夜里总亮着一点光。下去看过的人一个都没回来——只在洞口留下一双沾了红土的鞋。",
    lv: 9,
    unlock: null,
    stages: [
      {
        title: "矿洞口的风声",
        hint: "去【矿洞口】听老矿工铁牙讲：废弃矿洞底下夜里总有一点光，上去看的人一个都没回来。先在【赤岩崖】捡 1 块赤火石，他说那石头一敲就亮。",
        req: [["visit", "harbor"], ["gained", "stonefire1", 1]],
        gold: 170,
      },
      {
        title: "废弃矿洞",
        hint: "到【废弃矿洞】把盘踞的怪赶走 3 回，再回【矿区公会】报备一声——铁牙说没有公会的话，下井不算数。",
        req: [["kill", "abandonmine", 3], ["visit", "guild"]],
        gold: 210,
        recipe: "curio_teacup",
      },
      {
        title: "矿灯重燃",
        hint: "照图纸做一只【缺口的茶杯】给下井的人装一口热汤（做成就算数），再去【渔船码头】找看船的老陈，把铁牙那盏灯的事说给他听。老陈听完，把一样东西塞给了你。",
        req: [["crafted", "curio_teacup"], ["visit", "fishdock"]],
        gold: 340,
        story: true,
      },
    ],
  },
  {
    cid: "mosstone",
    name: "石阶上的蓝漆",
    hook: "苔石镇的屋子都刷成蓝色，据说这样湖水涨上来时，房子会以为自己还浮在湖上。今年码头的蓝漆，却一块一块往下掉。",
    lv: 8,
    unlock: null,
    stages: [
      {
        title: "蓝漆泡花了",
        hint: "去【镇公所】问一声：石阶码头的蓝漆被湖水泡花了，镇里正为这事发愁。再到【魔导矿区】采 2 块河石——老船匠要用它当上岸的踩脚石。",
        req: [["visit", "school"], ["gained", "stone2", 2]],
        gold: 170,
      },
      {
        title: "湖口的老木桩",
        hint: "到【石阶码头】逛一次，看一眼泡在水里的老木桩；再去【魔导矿区】把被魔石吸来的怪清掉 3 回。",
        req: [["kill", "mosstonestone", 3], ["visit", "port"]],
        gold: 210,
        recipe: "curio_gomoku",
      },
      {
        title: "石阶又蓝了",
        hint: "照图纸做一副【石子弹子棋】给镇公所门口孩子们的棋摊（做成就算数），再去【碎石坑】看一眼新漆的石阶。老船匠把一块镇纸塞进你手里：蓝檐底下住过的人，都该有一块。",
        req: [["crafted", "curio_gomoku"], ["visit", "quarry"]],
        gold: 360,
        story: true,
      },
    ],
  },
  {
    cid: "amberhold2",
    name: "熔池里的回声",
    hook: "铁石城正中那口岩浆池，这几天有节奏地响。大锻炉的铸师赫姆说，那声音不像岩浆，像有人在池子底下敲铁。",
    lv: 10,
    unlock: null,
    stages: [
      {
        title: "岩浆池在响",
        hint: "去【熔池】边找大锻炉的铸师赫姆：这几天池子里有节奏地响，像有人在底下敲。再到【旧矿道口（西）】采 2 份硫磺，他要拿来试炉。",
        req: [["visit", "fountain"], ["gained", "sulphur2", 2]],
        gold: 190,
      },
      {
        title: "旧矿道里的声音",
        hint: "声音是从【旧矿道口（东）】传来的。到那儿清掉 3 回怪，再回【工匠学堂】查一查老矿道的图。",
        req: [["kill", "ambersnow", 3], ["visit", "school"]],
        gold: 240,
        recipe: "curio_clockwork_fish",
      },
      {
        title: "炉火不熄",
        hint: "照图纸做一件【发条鱼】——赫姆说，会自己动的铁，才是这座城的心跳。做好后去【环炉工坊】给他看。",
        req: [["crafted", "curio_clockwork_fish"], ["visit", "rails"]],
        gold: 380,
        story: true,
      },
    ],
  },
  {
    cid: "pinewind",
    name: "蘑菇洼的夜光",
    hook: "玛卡镇药剂店的橱窗空了一半，老板菇婆薇拉说是夜灯的货被劫了。蘑菇洼的发光菌今年照得格外亮，亮得不太对劲。",
    lv: 9,
    unlock: null,
    stages: [
      {
        title: "药剂的订单",
        hint: "去【药剂店】找菇婆薇拉：她订的发光菌一直送不到货，柜台上的夜灯全空了。到【蘑菇洼】采 2 份发光菌，顺手认认哪种亮得最久。",
        req: [["visit", "shop"], ["gained", "glow2", 2]],
        gold: 180,
      },
      {
        title: "古树洞里的蓝光",
        hint: "薇拉说，有批货被【古树洞穴】里的怪劫在半路。到古树洞清掉 3 回怪，再去【镇口拱门】问一问过路的冒险者。",
        req: [["kill", "pinewindgate", 3], ["visit", "gate"]],
        gold: 220,
        recipe: "curio_egg",
      },
      {
        title: "夜灯又亮了",
        hint: "照图纸做一件【彩蛋摆件】放进药店的橱窗（做成就算数），再到【幽暗森林】清掉 3 回怪，把剩下的货路打通。",
        req: [["crafted", "curio_egg"], ["kill", "pinewinddarkforest", 3]],
        gold: 360,
        story: true,
      },
    ],
  },
  {
    cid: "stonestep",
    name: "旧窑里的火候",
    hook: "法拉镇的老炼金窑烧出来的东西总差半拍火候。窑主杜兰说他闻得出来：差的是药香。",
    lv: 10,
    unlock: null,
    stages: [
      {
        title: "火候总差半拍",
        hint: "去【炼金工坊】找窑主杜兰：旧窑烧出来的东西总差半拍火候。到【药草谷】采 2 份药草，他说这火得用药香压一压。",
        req: [["visit", "alchemy"], ["gained", "herb2", 2]],
        gold: 180,
      },
      {
        title: "旧窑的余温",
        hint: "到【炼金旧窑】清掉 3 回怪，再去【药草田】看看今年的药草长得怎么样。杜兰说火候差的那半拍，就是从这里丢的。",
        req: [["kill", "stonestepkiln", 3], ["visit", "herbfield"]],
        gold: 230,
        recipe: "curio_sandglass",
      },
      {
        title: "一炉好火",
        hint: "照图纸做一只【双色沙漏】用来计时（做成就算数），再去【草药集市】告诉杜兰：火候找回来了。",
        req: [["crafted", "curio_sandglass"], ["visit", "market"]],
        gold: 400,
        story: true,
      },
    ],
  },
  {
    cid: "bluebay",
    name: "麦浪里的金穗",
    hook: "卡米希尔平原今年收上来的金穗麦一碰就瘪，磨出来的粉发苦。风车磨坊的大麦蹲在田埂上，捏着一把麦穗发了半天呆。",
    lv: 8,
    unlock: null,
    stages: [
      {
        title: "收不上来的金穗",
        hint: "去【风车磨坊】找大麦：今年的金穗麦一收就瘪，磨出来的粉发苦。到【麦浪田】收 3 份麦穗，先看看是他磨的问题还是田的问题。",
        req: [["visit", "windmill"], ["gained", "grain1", 3]],
        gold: 170,
      },
      {
        title: "风车坡的风向",
        hint: "到【风车坡】把啃麦秆的怪清掉 3 回，再去【麦田】看看新一茬的麦子。",
        req: [["kill", "bluebaymill", 3], ["visit", "thresh"]],
        gold: 210,
        recipe: "curio_pressedflower",
      },
      {
        title: "金穗满仓",
        hint: "照图纸做一本【压花册】送给大麦——他说收了这么多年麦子，从来没把花留下来过。做好后去【城外谷仓】把今年的新麦入库。",
        req: [["crafted", "curio_pressedflower"], ["visit", "port"]],
        gold: 340,
        story: true,
      },
    ],
  },
  {
    cid: "saltlake",
    name: "晶石洞的哭声",
    hook: "卡伦西亚山谷的晶石洞里，有孩子哭一样的声音，进过洞的人都说只是风。可风不会喊娘。",
    lv: 12,
    unlock: null,
    stages: [
      {
        title: "洞口的风声",
        hint: "去【矿洞入口】听老矿头格拉姆说：晶石洞里有孩子哭一样的声音，进去的人都说只是风。到【晶石洞】里采 1 块晶簇，看看那声音到底从哪儿来。",
        req: [["visit", "mine"], ["gained", "crystal1", 1]],
        gold: 220,
      },
      {
        title: "切面里的星",
        hint: "到【魔晶矿脉】把引着矿灯乱转的怪清掉 3 回，再去【宝石加工铺】找切石匠伊莎，问她为什么切开石头能看见星星。",
        req: [["kill", "saltlakevein", 3], ["visit", "shop"]],
        gold: 260,
        recipe: "curio_gembox",
      },
      {
        title: "山谷安静了",
        hint: "照图纸做一块【水晶镇纸】（做成就算数），再去【熔炉铁匠铺】把它放在炉边——伊莎说，晶石在热的地方会安静下来。",
        req: [["crafted", "curio_gembox"], ["visit", "smith"]],
        gold: 430,
        story: true,
      },
    ],
  },
  {
    cid: "greenstone",
    name: "关隘的暖灯",
    hook: "霜脊山谷的暖灯旅社门口挂着一排灯，是留给夜里翻雪山的过客的。今年灯油冻成了冰，老板娘温妮急得直搓手。",
    lv: 10,
    unlock: null,
    stages: [
      {
        title: "灯油冻住了",
        hint: "去【暖灯旅社】找老板娘温妮：给过路人的暖灯油全冻成了冰。到【雪松林】采 2 份霜苔，她说这地方的人拿它垫灯芯。",
        req: [["visit", "inn"], ["gained", "frostmoss2", 2]],
        gold: 180,
      },
      {
        title: "关隘上的雪",
        hint: "到【雪岭古道】清掉 3 回怪，再去【关隘大门】看看今年封了几天的路。",
        req: [["kill", "greenstonesnow", 3], ["visit", "gate"]],
        gold: 230,
        recipe: "curio_candle",
      },
      {
        title: "灯又亮了",
        hint: "照图纸做一支【香薰蜡烛】摆在灯台上（做成就算数），再去【城墙望楼】告诉守关的兵：路通了。",
        req: [["crafted", "curio_candle"], ["visit", "school"]],
        gold: 400,
        story: true,
      },
    ],
  },
  {
    cid: "goldwheat",
    name: "花田里的第一滴露",
    hook: "艾尔米西亚湖的守景人莱拉说，这湖最好看的时候是清晨，花田上的露珠会把整个天光盛进去。可今年的第一滴露，她还没收到。",
    lv: 11,
    unlock: null,
    stages: [
      {
        title: "第一滴露",
        hint: "去【观景台】找守景人莱拉：她想收今早花田上的第一滴露，做这湖的招牌。到【花田】采 2 份银露（花田一带早上露重）。",
        req: [["visit", "view"], ["gained", "dew2", 2]],
        gold: 190,
      },
      {
        title: "湖心栈桥的灯",
        hint: "到【湖心栈桥】清掉 3 回搅水的怪，再去【湖景饭馆】坐一坐——莱拉说这湖最好看的时候，是端着汤从窗边看出去。",
        req: [["kill", "goldwheatlake", 3], ["visit", "eatery"]],
        gold: 240,
        recipe: "curio_eggcup",
      },
      {
        title: "湖光依旧",
        hint: "照图纸做一盏【蛋壳小灯】摆在【湖滨栈桥】的灯柱上（做成就算数），让过路的人远远就知道：到艾尔米西亚湖了。",
        req: [["crafted", "curio_eggcup"], ["visit", "port"]],
        gold: 450,
        story: true,
      },
    ],
  },
  {
    cid: "anvil",
    name: "断桥上的星图",
    hook: "夜空遗迹的石门上刻着一张星图，缺了一角。老探长格雷说，缺的那块被搬到了断桥那头——可断桥已经断了十年。",
    lv: 14,
    unlock: null,
    stages: [
      {
        title: "石门上的星图",
        hint: "去【遗迹石门】找探险者公会的老探长格雷：石门上刻的星图缺了一块。到【石阶古道】采 1 份星砂回来——他说星砂会自己往缺的地方跑。",
        req: [["visit", "ruin"], ["gained", "star3", 1]],
        gold: 220,
      },
      {
        title: "断桥的那一半",
        hint: "到【断桥】清掉 3 回怪，再去【帐篷营地】找当晚的守夜人问话：星图缺的那一块，正是在断桥那头被人搬走的。",
        req: [["kill", "anvilbridge", 3], ["visit", "camp"]],
        gold: 270,
        recipe: "curio_orb2",
      },
      {
        title: "补全夜空",
        hint: "照图纸做一只【星辉仪】放到【篝火广场】的旧石座上（做成就算数），让迷路的冒险者抬头就能认出方向。",
        req: [["crafted", "curio_orb2"], ["visit", "fountain"]],
        gold: 520,
        story: true,
      },
    ],
  },
  {
    cid: "lampwick",
    name: "灯塔照不到的船",
    hook: "夜星湾的白色灯塔一年到头亮着，可到了大雾天，总有船在湾口转圈。守灯人老海说，灯塔照得到礁石，照不到雾。",
    lv: 12,
    unlock: null,
    stages: [
      {
        title: "雾里的汽笛",
        hint: "去【白色灯塔】找守灯人老海：大雾天里总有船找不到回港的路。到【夜星湾】捞 2 只珍珠贝，他说这湾子的贝壳能帮着辨潮。",
        req: [["visit", "lighthouse"], ["gained", "shell2", 2]],
        gold: 210,
      },
      {
        title: "旧航标塔的灯",
        hint: "到【旧航标塔】把挡着航标的怪清掉 3 回，再去【对岸山道】看看那边的路是不是还通着。",
        req: [["kill", "lampwicktower", 3], ["visit", "spot8"]],
        gold: 260,
        recipe: "curio_coral",
      },
      {
        title: "回港",
        hint: "照图纸做一件【珊瑚摆件】放进【船具补给】店的橱窗（做成就算数）——老海说，这是给每一只平安回港的船留的记号。",
        req: [["crafted", "curio_coral"], ["visit", "shop"]],
        gold: 450,
        story: true,
      },
    ],
  },
  {
    cid: "cloudtop",
    name: "云顶的温泉",
    hook: "云顶湖的水最近变温了。药材研究屋的雾姐舀了一瓢尝，说这湖水底下有东西在烧。",
    lv: 14,
    unlock: null,
    stages: [
      {
        title: "湖水是热的",
        hint: "去【药材研究屋】找草药师雾姐：云顶湖的水最近变温了，湖边的药草长得比往年疯。到【云顶湖】采 2 份银露，她说先化验化验。",
        req: [["visit", "herb"], ["gained", "dew2", 2]],
        gold: 230,
      },
      {
        title: "石洞里的泉眼",
        hint: "到【云顶石洞】清掉 3 回怪，再去【补给帐篷】翻一翻，看有没有人记过这眼泉的来处。",
        req: [["kill", "cloudtopcave", 3], ["visit", "tent"]],
        gold: 280,
        recipe: "curio_crystalball",
      },
      {
        title: "暖泉",
        hint: "照图纸做一颗【雾面水晶球】摆在【云顶湖畔】的石头上（做成就算数）。雾姐说，温泉水汽凝成的球，能照见明天有没有雪。",
        req: [["crafted", "curio_crystalball"], ["visit", "lake"]],
        gold: 470,
        story: true,
      },
    ],
  },
  {
    cid: "gullport",
    name: "重建中的第一根梁",
    hook: "卡拉米特浮岛和空岛分开那年，大半房子都塌了。木工坊的老柯说，重建不难，难的是找一根没被震断的旧梁。",
    lv: 12,
    unlock: null,
    stages: [
      {
        title: "断壁里的旧梁",
        hint: "去【木工坊】找老柯：重建浮岛要一根没被震断的旧梁。到【断岛废墟】扒 2 份香柏木回来，他说浮岛的木，还带着当年那口钟的松香味。",
        req: [["visit", "workshop"], ["gained", "wood2", 2]],
        gold: 220,
      },
      {
        title: "新栈桥的木料",
        hint: "到【新栈桥】清掉 3 回把栈桥当窝的怪，再去【脚手架】看看木料还够不够。",
        req: [["kill", "gullportdock", 3], ["visit", "scaffold"]],
        gold: 270,
        recipe: "curio_driftwood",
      },
      {
        title: "上梁",
        hint: "照图纸做一只【浮木小舟】挂到【断壁残垣】的旧钟架上（做成就算数）——老柯说，先有船，才算是又有一座能住的岛。",
        req: [["crafted", "curio_driftwood"], ["visit", "ruin"]],
        gold: 480,
        story: true,
      },
    ],
  },
  {
    cid: "duneport",
    name: "温室里不谢的花",
    hook: "希米尔德浮岛的玻璃温室里养着一批夜葵，花匠塞拉说它们本该开够一整季。可这夜之间，全谢了。",
    lv: 12,
    unlock: null,
    stages: [
      {
        title: "一夜之间谢了",
        hint: "去【玻璃温室】找花匠塞拉：一批夜葵在一夜之间全谢了。到【紫花海】采 2 朵红罂粟，她说这一带的花粉能认出是谁动的土。",
        req: [["visit", "greenhouse"], ["gained", "flower3", 2]],
        gold: 220,
      },
      {
        title: "藤蔓谷的花粉",
        hint: "到【藤蔓谷】清掉 3 回缠花藤的怪，再去【拱廊商铺】问一问：这两天有没有人买过专门吸花的药水。",
        req: [["kill", "duneportglen", 3], ["visit", "arcade"]],
        gold: 270,
        recipe: "curio_ribbon",
      },
      {
        title: "花开不败",
        hint: "照图纸做一条【褪色丝带】系在【魔法植物园】的花架上（做成就算数）。塞拉说，这岛上最早的一株花，就是用这条丝带绑起来的。",
        req: [["crafted", "curio_ribbon"], ["visit", "garden"]],
        gold: 490,
        story: true,
      },
    ],
  },
];

// ── 21 件城市纪念小物（终环奖励）────────────────────────────────
// 槽位只用非限量的常见标签；base 120~210 → recipeTier 落在 2 或 3；槽位标签最低非限量阶 ≤ 配方阶。
// effect 行里只放 { questOnly: true }（describeEffect 干净）；被动加成另放 CITY_STORY_PASSIVE_EFFECT。
const SOUVENIRS = {
  salin: {
    name: "防潮航海盒",
    slots: [["木", 1], ["海", 2]],
    base: 148,
    passive: { rare: 0.02 },
    desc: "阿岬托人从旧灯塔送来的航海盒，内衬是浸过盐水的厚木，合上时能听见远处潮水的声音。",
  },
  frostgate: {
    name: "守关铜火符",
    slots: [["矿", 1], ["火", 1]],
    base: 150,
    passive: { duration: -0.02 },
    desc: "巴顿亲手打的老铜符，面上刻着一簇火。霜脊关的哨兵相信，带着它的人能在风雪里少走几步冤枉路。",
  },
  mirror: {
    name: "月相琉璃盏",
    slots: [["石", 1], ["光", 1]],
    base: 150,
    passive: { extra: 0.01 },
    desc: "玛尔塔照湖里的月亮烧出来的小盏，盏壁的琉璃会随光线变出四种月色。",
  },
  deercreek: {
    name: "树脂木雕小妖",
    slots: [["木", 2], ["草", 1]],
    base: 148,
    passive: { bonus: 1 },
    desc: "老柞从倒木上刻下的树根小妖，眉眼用的是会说话的那道纹路。它守着工房里的锅，火候都比平时稳一分。",
  },
  manaliaacad: {
    name: "旧页书签夹",
    slots: [["木", 1], ["草", 1]],
    base: 150,
    passive: { bonus: 1 },
    desc: "从霍恩那本失落的炼金笔记上拆下的旧页，夹在木片里做成书签。页边的批注已经淡了，纸香还在。",
  },
  skyport: {
    name: "黄铜定风罗盘",
    slots: [["机", 1], ["矿", 1]],
    base: 152,
    passive: { duration: -0.02 },
    desc: "卡伦用云瀑里捡来的铜料磨出的罗盘，针不再乱转，稳稳停在一个不动的方向。",
  },
  hollow: {
    name: "麦浪风车叶",
    slots: [["谷", 2], ["木", 1]],
    base: 140,
    passive: { extra: 0.01 },
    desc: "老麦截下的一截旧风车叶，晒干后还带着整片麦田的香气。风一过，它就轻轻转起来。",
  },
  redcliff: {
    name: "不灭的矿灯坠",
    slots: [["石", 1], ["火", 1]],
    base: 146,
    passive: { rare: 0.01 },
    desc: "铁牙那只在废矿里亮了一夜的小灯，被看塔人缩成了坠子。底部那点余温，怎么也凉不下去。",
  },
  mosstone: {
    name: "蓝檐石阶镇纸",
    slots: [["石", 1], ["草", 1]],
    base: 142,
    passive: { rare: 0.01 },
    desc: "老船匠用码头石阶的碎石打磨的镇纸，一面涂着苔石镇屋檐那种蓝。压在信纸上，纸角都带着湖水的凉。",
  },
  amberhold2: {
    name: "熔心暖手炉",
    slots: [["矿", 1], ["火", 1]],
    base: 150,
    passive: { bonus: 1 },
    desc: "赫姆把熔池边的一小块余烬封进铜炉，揣在手里一直是温的。他说，这就是铁石城的心跳。",
  },
  pinewind: {
    name: "蘑菇洼夜光罐",
    slots: [["菌", 2], ["木", 1]],
    base: 144,
    passive: { extra: 0.01 },
    desc: "薇拉把蘑菇洼最亮的那种发光菌封进小木罐，夜里透出一点柔和的蓝绿。",
  },
  stonestep: {
    name: "旧窑火候签",
    slots: [["火", 1], ["草", 1]],
    base: 148,
    passive: { bonus: 1 },
    desc: "杜兰从旧窑里挑的一根火签，上面还留着药香熏过的痕。插在工房的炉灰里，火候就稳了。",
  },
  bluebay: {
    name: "满仓金穗环",
    slots: [["谷", 2], ["花", 1]],
    base: 146,
    passive: { extra: 0.01 },
    desc: "大麦用第一茬金穗编的小环，握在手里沉甸甸的。他说今年收了满仓的麦子，得留个念想。",
  },
  saltlake: {
    name: "晶洞回声铃",
    slots: [["晶", 1], ["矿", 1]],
    base: 150,
    passive: { rare: 0.01 },
    desc: "伊莎从晶石洞里切下的一块共生晶，摇起来里面有轻轻的嗡嗡声，像有人在很远的洞底唱歌。",
  },
  greenstone: {
    name: "雪岭暖灯坠",
    slots: [["冰", 1], ["木", 1]],
    base: 148,
    passive: { night: true, duration: -0.01 },
    desc: "温妮把一盏暖灯缩成坠子挂在门口。雪夜里带着它，连最暗的山道也能看清脚下的路。",
  },
  goldwheat: {
    name: "湖心露珠瓶",
    slots: [["水", 1], ["花", 1]],
    base: 150,
    passive: { extra: 0.02 },
    desc: "莱拉收来的第一滴露封在小瓶里，摇晃时像有一小片湖在晃。放在窗边，清晨会自己亮起来。",
  },
  anvil: {
    name: "断桥星空拓",
    slots: [["星", 1], ["石", 1]],
    base: 200,
    passive: { rare: 0.02 },
    desc: "从夜空遗迹石门上拓下的星图，缺的那一角被星砂补上了。挂起来看久了，会觉得自己也在星图里。",
  },
  lampwick: {
    name: "夜航归港灯",
    slots: [["海", 1], ["光", 1]],
    base: 190,
    passive: { night: true },
    desc: "老海从白色灯塔换下的旧灯芯改的小灯，雾夜里会自己亮着。他说，这是给平安回港的船留的记号。",
  },
  cloudtop: {
    name: "云顶暖泉石",
    slots: [["石", 1], ["水", 1]],
    base: 196,
    passive: { duration: -0.02 },
    desc: "雾姐从云顶温泉里捞起的一块暖石，永远带着一点体温。揣在怀里，云海里的路也没那么远了。",
  },
  gullport: {
    name: "复兴第一梁挂饰",
    slots: [["木", 2], ["石", 1]],
    base: 186,
    passive: { duration: -0.01 },
    desc: "老柯从第一根新梁上削下的一小块木料，还带着旧钟的松香味。挂起来，像能听见浮岛重新搭起来的声音。",
  },
  duneport: {
    name: "夜葵不谢瓶",
    slots: [["花", 2], ["晶", 1]],
    base: 200,
    passive: { rare: 0.01 },
    desc: "塞拉把一株夜葵封进晶瓶，不分昼夜地开着。她说这岛上最早的一株花，就是用这条丝带绑起来的。",
  },
};

// ── 奖励用中间环小道具（已有非树 curio，21 条线各不重复）─────────
// 形状：chain 的 stage[1].recipe；终环的 story:true 自动用 curio_story_<cid>。

// ── 组装 ─────────────────────────────────────────────────────────
const MAT = new Map(AL.MATERIALS.map((m) => [m[0], m]));
const matName = (id) => MAT.get(id)?.[1] || id;
const matTier = (id) => MAT.get(id)?.[2] || 1;
const placeLabel = (cid, pid) => CT.cityPlaceOf(cid, pid)?.label || pid;
const spotOf = (id) => RG.regionPlace(id) || null;

function buildPart(cid, spec) {
  const [kind, a, b] = spec;
  if (kind === "visit") {
    return {
      source: "task",
      need: { type: "visit", place: a },
      count: 1,
      label: `去${placeLabel(cid, a)}看看`,
    };
  }
  if (kind === "gained") {
    return {
      source: "task",
      need: { type: "gained", material: a },
      count: b,
      label: `累计采到${matName(a)}`,
    };
  }
  if (kind === "kill") {
    return {
      source: "task",
      need: { type: "kill", spot: a },
      count: b,
      label: `在${spotOf(a)?.label || a}击退怪物`,
    };
  }
  if (kind === "crafted") {
    const r = AL.recipe(a);
    assert(r, `crafted 引用了不存在的配方 ${a}`);
    const nm = r[1];
    const rid = a;
    const fn = new Function("g", `return g.recipeId === ${JSON.stringify(a)}`);
    fn.__src = `(g) => g.recipeId === ${JSON.stringify(a)}`;
    return {
      source: "crafted",
      // 生成成无闭包的箭头函数源码（序列化进 .mjs 后仍能独立运行，参数名固定用 g）
      test: fn,
      count: 1,
      distinct: false,
      label: `亲手制成${nm}`,
    };
  }
  fail(`未知条件类型 ${kind}`);
}

function buildRewardLabel(cid, reward) {
  const bits = [`${reward.gold} 金币`];
  if (reward.recipes?.length) {
    bits.push(
      reward.recipes
        .map((id) => {
          if (SOUVENIRS[cid] && id === `curio_story_${cid}`) return SOUVENIRS[cid].name;
          return AL.recipe(id)?.[1] || id;
        })
        .join("、") + "图纸",
    );
  }
  if (reward.alchemyPoints) bits.push(`炼金点 +${reward.alchemyPoints}`);
  if (reward.battlePoints) bits.push(`战斗点 +${reward.battlePoints}`);
  return bits.join(" · ");
}

function buildChains() {
  const chains = [];
  for (const st of STORIES) {
    const cid = st.cid;
    const stages = st.stages.map((sg, i) => {
      const idx = i + 1;
      const parts = sg.req.map((sp) => buildPart(cid, sp));
      // 终环才给纪念图纸与点数；中间环给的已有 curio 图纸是下一环"亲手制成"的前提
      let recipes = [];
      if (sg.recipe) recipes = [sg.recipe];
      const storyId = `curio_story_${cid}`;
      if (sg.story) recipes = [...recipes, storyId];
      const reward = { gold: sg.gold };
      if (recipes.length) reward.recipes = recipes;
      if (sg.story) reward.alchemyPoints = 1;
      if (sg.battlePoints) reward.battlePoints = sg.battlePoints;
      reward.label = buildRewardLabel(cid, reward);
      return {
        id: `citystory_${cid}_${idx}`,
        title: sg.title,
        hint: sg.hint,
        need: { source: "all", parts },
        reward,
      };
    });
    chains.push({
      id: `citystory_${cid}`,
      name: st.name,
      desc: st.hook,
      unlock: st.unlock || null,
      minAlchemyLevel: st.lv,
      needCity: cid,
      stages,
    });
  }
  return chains;
}

const PASSIVE_LABEL = {
  rare: (v) => `稀有素材 +${Math.round(v * 100)}%`,
  extra: (v) => `额外素材 +${Math.round(v * 100)}%`,
  duration: (v) => `出行时长 ${v < 0 ? "" : "+"}${Math.round(v * 100)}%`,
  energy: (v) => `精力消耗 ${v > 0 ? "-" : "+"}${Math.abs(Math.round(v * 100))}%`,
  bonus: (v) => `炼金品质 +${v}`,
  night: () => "夜里也看得清路",
};
const PASSIVE_ORDER = ["rare", "extra", "duration", "energy", "bonus", "night"];

function buildData() {
  const chains = buildChains();
  const recipes = [];
  const descMap = {};
  const passiveMap = {};
  const effectText = {};
  for (const st of STORIES) {
    const s = SOUVENIRS[st.cid];
    assert(s, `缺 ${st.cid} 的纪念小物`);
    const id = `curio_story_${st.cid}`;
    recipes.push([id, s.name, "curio", s.slots, s.base, { questOnly: true }]);
    descMap[id] = s.desc;
    passiveMap[id] = { ...s.passive };
    const bits = PASSIVE_ORDER.filter((k) => s.passive[k] !== undefined && s.passive[k] !== false && s.passive[k] !== 0)
      .map((k) => PASSIVE_LABEL[k](s.passive[k]));
    effectText[id] = `陈列在工房时：${bits.join("、")}（做出来放在工房就生效，不用穿戴）`;
  }
  const questIds = recipes.map((r) => r[0]);
  return { chains, recipes, descMap, passiveMap, effectText, questIds };
}

// ── 序列化 ───────────────────────────────────────────────────────
function js(v, ind = 0) {
  const pad = "  ".repeat(ind);
  const pad1 = "  ".repeat(ind + 1);
  if (typeof v === "function") return v.__src || v.toString();
  if (v === null) return "null";
  if (typeof v === "string") return JSON.stringify(v);
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) {
    if (v.length === 0) return "[]";
    const flat = v.every((x) => x === null || typeof x !== "object" || (Array.isArray(x) && x.every((y) => y === null || typeof y !== "object")));
    if (flat) return "[" + v.map((x) => js(x)).join(", ") + "]";
    return "[\n" + v.map((x) => pad1 + js(x, ind + 1)).join(",\n") + "\n" + pad + "]";
  }
  const keys = Object.keys(v);
  if (!keys.length) return "{}";
  return "{\n" + keys.map((k) => pad1 + (/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)) + ": " + js(v[k], ind + 1)).join(",\n") + "\n" + pad + "}";
}

function render(data) {
  const L = [];
  L.push("// 由 scripts/gen-city-stories.mjs --write 自动生成（方案②：21 城专属小剧情线 + 城市纪念小物）。");
  L.push("// 全部固定 id；改文案、数值、条件请改生成器再重跑，不要手改本文件。");
  L.push("//");
  L.push("// 导出与接入约定（主代理统一接进 quests.mjs / alchemy.mjs / workshop.mjs，本文件不 import 任何东西）：");
  L.push("//   CITY_STORY_CHAINS        → 并入 QUEST_CHAINS；id 前缀 citystory_<cityId>，普通公会面板接取/交付");
  L.push("//   CITY_STORY_RECIPES       → 并入 RECIPES；effect 只有 { questOnly: true }，要同步进 REC 快照");
  L.push("//   CITY_STORY_DESC          → 并入 RECIPE_DESC（说明文字；属性效果由 describeEffect 之外单独导出）");
  L.push("//   CITY_STORY_PASSIVE_EFFECT→ { recipeId: { rare?, extra?, duration?, energy?, bonus?, night? } }");
  L.push("//                              主代理在 workshop.mjs effects() 汇总「w.workshop.goods 里已拥有的纪念摆件」被动加成");
  L.push("//   CITY_STORY_EFFECT_TEXT   → 面板上展示用的人话属性串");
  L.push("//   CITY_STORY_QUEST_IDS     → 21 张专属图纸 id（来源隔离：不进树/不上架/不进盲盒）");
  L.push("//   CITY_STORY_MAT_DESC      → 无新增素材，空对象（占位，接口统一）");
  L.push("");
  L.push("export const CITY_STORY_RECIPES = " + js(data.recipes) + ";");
  L.push("");
  L.push("export const CITY_STORY_DESC = " + js(data.descMap) + ";");
  L.push("");
  L.push("export const CITY_STORY_PASSIVE_EFFECT = " + js(data.passiveMap) + ";");
  L.push("");
  L.push("export const CITY_STORY_EFFECT_TEXT = " + js(data.effectText) + ";");
  L.push("");
  L.push("export const CITY_STORY_QUEST_IDS = " + js(data.questIds) + ";");
  L.push("");
  L.push("export const CITY_STORY_MAT_DESC = {};");
  L.push("");
  L.push("export const CITY_STORY_CHAINS = " + js(data.chains) + ";");
  L.push("");
  return L.join("\n");
}

// ── 自检 ─────────────────────────────────────────────────────────
function cityLootWeight(cid) {
  const map = new Map();
  const spots = RG.REGION_PLACES.filter((p) => p.city === cid && p.kind === "wild" && RG.isLiveSpot(p.id));
  for (const s of spots) {
    const full = PLACE_BY_ID.get(s.id) || s;
    for (const [id, w] of AL.lootTableOf(full)) {
      if (LIM.has(id)) continue;
      map.set(id, (map.get(id) || 0) + w);
    }
  }
  return map;
}

function nonLimitTagFloor(tag) {
  const list = AL.MATERIALS.filter((m) => !LIM.has(m[0]) && (m[4] || []).includes(tag));
  return list.length ? Math.min(...list.map((m) => m[2])) : 99;
}
function nonLimitTagMax(tag) {
  const list = AL.MATERIALS.filter((m) => !LIM.has(m[0]) && (m[4] || []).includes(tag));
  return list.length ? Math.max(...list.map((m) => m[2])) : 0;
}

function selfCheck(mod) {
  const { CITY_STORY_CHAINS: CHAINS, CITY_STORY_RECIPES: RECIPES, CITY_STORY_DESC: DESC, CITY_STORY_PASSIVE_EFFECT: PASSIVE, CITY_STORY_EFFECT_TEXT: ETEXT, CITY_STORY_QUEST_IDS: QIDS, CITY_STORY_MAT_DESC: MATDESC } = mod;
  const report = [];
  const ok = (s) => report.push("  ✔ " + s);

  // 1) 链集合 = 21 城
  assert(Array.isArray(CHAINS) && CHAINS.length === 21, `链数量应为 21，实际 ${CHAINS?.length}`);
  const ids = new Set(CHAINS.map((c) => c.id));
  for (const cid of CT.CITY_IDS) assert(ids.has(`citystory_${cid}`), `缺城市剧情 chain: ${cid}`);
  ok(`21 条城市剧情链齐全（${CT.CITY_IDS.length} 城）`);

  // 2) 逐链逐阶段
  const existingRecipes = new Map(AL.RECIPES.map((r) => [r[0], r]));
  const usedNames = new Set(AL.RECIPES.filter((r) => !String(r[0]).startsWith("curio_story_")).map((r) => r[1]));
  const treeKeys = new Set(Object.keys(Q.QUEST_CHAINS.reduce((a, c) => a, {})));
  void treeKeys;
  const storyRecipeIds = new Set(RECIPES.map((r) => r[0]));
  let totalGold = 0;
  const chainReport = [];
  const visitsChecked = new Set();
  const gainedChecked = new Set();
  const killChecked = new Set();
  const craftedChecked = new Set();
  const stageConds = [];

  for (const chain of CHAINS) {
    const cid = chain.id.replace(/^citystory_/, "");
    assert(chain.needCity === cid, `${chain.id} needCity 应为 ${cid}`);
    assert(CT.CITY_IDS.includes(cid), `${chain.id} 不是真实城市`);
    assert(chain.minAlchemyLevel >= 6 && chain.minAlchemyLevel <= 20, `${chain.id} minAlchemyLevel 超出 6~20：${chain.minAlchemyLevel}`);
    const isMain = ["salin", "frostgate", "mirror", "deercreek", "manaliaacad", "skyport"].includes(cid);
    assert(chain.stages.length === (isMain ? 4 : 3), `${chain.id} 环数应为 ${isMain ? 4 : 3}，实际 ${chain.stages.length}`);
    if (chain.unlock) {
      const up = CHAINS.find((c) => c.id === chain.unlock.chain);
      assert(up, `${chain.id} unlock 指向不存在链 ${chain.unlock.chain}`);
      assert(up.stages.some((s) => s.id === chain.unlock.stage), `${chain.id} unlock.stage 不存在 ${chain.unlock.stage}`);
    }
    const lootW = cityLootWeight(cid);
    let gold = 0;
    chain.stages.forEach((st, i) => {
      assert(st.id === `${chain.id}_${i + 1}`, `${chain.id} 第 ${i + 1} 环 id 应为 ${chain.id}_${i + 1}`);
      assert(st.title && st.hint && st.hint.length > 20, `${st.id} 缺 title/hint`);
      assert(st.need?.source === "all" && Array.isArray(st.need.parts) && st.need.parts.length >= 2, `${st.id} need 应为 all 且至少 2 个条件`);
      for (const p of st.need.parts) {
        assert(p.label, `${st.id} 条件缺 label`);
        if (p.source === "task") {
          const n = p.need || {};
          if (n.type === "visit") {
            assert(CT.isCityPlaceOf(cid, n.place), `${st.id} visit place 不存在于 ${cid}: ${n.place}`);
            visitsChecked.add(`${cid}:${n.place}`);
          } else if (n.type === "gained") {
            const m = MAT.get(n.material);
            assert(m, `${st.id} gained 素材不存在: ${n.material}`);
            assert(!LIM.has(n.material), `${st.id} gained 素材是限量料: ${n.material}`);
            assert((lootW.get(n.material) || 0) > 0.5, `${st.id} gained 素材在本城周边采不到: ${n.material} (weight=${lootW.get(n.material)})`);
            assert(n.material !== "water1" || (lootW.get("water1") || 0) > 0.5, `${st.id} 水采不到`);
            gainedChecked.add(`${cid}:${n.material}`);
          } else if (n.type === "kill") {
            const spot = spotOf(n.spot);
            assert(spot && RG.isLiveSpot(n.spot) && spot.kind === "wild" && spot.city === cid, `${st.id} kill spot 非法/不属本城: ${n.spot}`);
            assert(p.count >= 2 && p.count <= 8, `${st.id} kill 次数应在 2~8: ${p.count}`);
            killChecked.add(`${cid}:${n.spot}`);
          } else {
            fail(`${st.id} 不允许的 task 条件类型 ${n.type}`);
          }
        } else if (p.source === "crafted") {
          assert(typeof p.test === "function", `${st.id} crafted 条件缺 test 函数`);
          // 找到它要的 recipe：把 test 打到一堆候选上
          const hit = [...existingRecipes.keys()].filter((rid) => p.test({ recipeId: rid }));
          assert(hit.length === 1, `${st.id} crafted test 命中 ${hit.length} 个配方（应恰好 1 个）`);
          const rid = hit[0];
          const r = existingRecipes.get(rid);
          assert(r[2] === "curio", `${st.id} crafted 只允许非树 curio（避免碰 ALCHEMY_TREE），实际 ${rid} 是 ${r[2]}`);
          craftedChecked.add(`${cid}:${rid}`);
        } else fail(`${st.id} 未知条件 source ${p.source}`);
      }
      // 奖励
      const rw = st.reward || {};
      assert(Number(rw.gold) > 0, `${st.id} 缺金币奖励`);
      gold += rw.gold;
      const last = i === chain.stages.length - 1;
      assert(!!rw.alchemyPoints === last, `${st.id} 只有终环应有 alchemyPoints:1`);
      if (last) assert(rw.alchemyPoints === 1, `${st.id} 终环 alchemyPoints 应为 1`);
      if (!last) assert(!rw.alchemyPoints && !rw.battlePoints, `${st.id} 非终环不应有点数`);
      for (const rid of rw.recipes || []) {
        assert(existingRecipes.has(rid) || storyRecipeIds.has(rid), `${st.id} 奖励图纸不存在: ${rid}`);
        if (existingRecipes.has(rid)) {
          const r = existingRecipes.get(rid);
          assert(r[2] === "curio", `${st.id} 奖励图纸 ${rid} 必须是 curio（不进 ALCHEMY_TREE），实际 ${r[2]}`);
        }
      }
      if (last) {
        assert((rw.recipes || []).includes(`curio_story_${cid}`), `${st.id} 终环应给城市纪念图纸`);
      }
      assert(rw.label && rw.label.includes(`${rw.gold} 金币`), `${st.id} reward.label 缺金币`);
      if (rw.alchemyPoints) assert(/炼金点 \+1/.test(rw.label), `${st.id} reward.label 缺「炼金点 +1」`);
      // 每一环的耗时/难度粗查
      stageConds.push({ st, chain, cid });
    });
    totalGold += gold;
    if (isMain) assert(gold >= 800 && gold <= 2000, `${chain.id} 主城总金 ${gold} 不在 800~2000`);
    else assert(gold >= 500 && gold <= 1200, `${chain.id} 总金 ${gold} 不在 500~1200`);
    chainReport.push({ id: chain.id, name: chain.name, stages: chain.stages.length, gold, lv: chain.minAlchemyLevel });
  }
  ok(`条件校验：visit ${visitsChecked.size} 处、gained ${gainedChecked.size} 种、kill ${killChecked.size} 个点、crafted ${craftedChecked.size} 张图纸 —— 全部真实存在且归属本城`);
  ok(`21 条链金币合计 ${totalGold}（主城 800~2000 / 其余 500~1200）`);

  // 3) 21 件纪念配方
  assert(RECIPES.length === 21, `CITY_STORY_RECIPES 应为 21，实际 ${RECIPES.length}`);
  assert(QIDS.length === 21, `CITY_STORY_QUEST_IDS 应为 21`);
  for (const r of RECIPES) {
    const [id, name, cat, slots, base, eff] = r;
    assert(/^curio_story_[a-z0-9]+$/.test(id), `纪念配方 id 格式不对: ${id}`);
    assert(cat === "curio", `${id} 类别应为 curio`);
    assert(!(existingRecipes.has(id) && !id.startsWith("curio_story_")), `${id} 与现有配方 id 冲突`);
    assert(!usedNames.has(name), `${name} 与现有配方名冲突`);
    usedNames.add(name);
    assert(QIDS.includes(id), `CITY_STORY_QUEST_IDS 缺 ${id}`);
    assert(DESC[id] && DESC[id].length >= 15, `${id} 缺 CITY_STORY_DESC`);
    assert(PASSIVE[id] && Object.keys(PASSIVE[id]).length >= 1, `${id} 缺 CITY_STORY_PASSIVE_EFFECT`);
    assert(ETEXT[id] && ETEXT[id].startsWith("陈列在工房时："), `${id} 缺/格式不对 CITY_STORY_EFFECT_TEXT`);
    assert(eff && Object.keys(eff).length === 1 && eff.questOnly === true, `${id} effect 只应写 { questOnly: true }`);
    for (const k of Object.keys(PASSIVE[id])) assert(PASSIVE_LABEL[k], `${id} 被动键 ${k} 不在白名单`);
    // 槽位 + 阶位
    let tier = AL.recipeBaseTier(base);
    for (const [want, n] of slots) {
      assert(Number.isFinite(n) && n > 0, `${id} 槽位数量非法`);
      if (MAT.has(want)) {
        assert(!LIM.has(want), `${id} 槽位用了限量料 ${want}`);
        tier = Math.max(tier, matTier(want));
      } else {
        const floor = nonLimitTagFloor(want);
        assert(floor < 99, `${id} 槽位标签「${want}」在非限量素材里不存在（死料）`);
        tier = Math.max(tier, floor);
      }
      if (!MAT.has(want)) {
        assert(nonLimitTagMax(want) >= 1, `${id} 标签「${want}」没有可用料`);
      }
      // 槽位标签的最低非限量阶必须 ≤ 配方最终阶
    }
    assert(tier === 2 || tier === 3, `${id} recipeTier 应落在 2 或 3，算出来 ${tier}（base=${base}）`);
    for (const [want] of slots) {
      if (!MAT.has(want)) assert(nonLimitTagFloor(want) <= tier, `${id} 槽位「${want}」最低非限量阶 ${nonLimitTagFloor(want)} > 配方阶 ${tier}`);
    }
    // 主料槽（数量最大的标签槽）要有 ≥ tier 阶的非限量料，否则 brew 的 pickTierProblem 会永远拦死
    let main = null;
    for (const [want, n] of slots) if (!MAT.has(want) && (!main || n > main[1])) main = [want, n];
    if (main && tier > 1) {
      assert(nonLimitTagMax(main[0]) >= tier, `${id} 主料「${main[0]}」在非限量素材里最高只有 ${nonLimitTagMax(main[0])} 阶，达不到配方阶 ${tier}`);
    }
    assert(base >= 120 && base <= 210, `${id} base ${base} 应在 120~210`);
  }
  ok(`21 件纪念 curio：id/名称不冲突、effect 只有 questOnly、槽位无死料、配方阶 2~3、主料可达阶`);
  assert(MATDESC && typeof MATDESC === "object" && Object.keys(MATDESC).length === 0, `CITY_STORY_MAT_DESC 应为空对象`);

  // 4) 用真实 stagePick 跑一遍：给足进度的假存档应逐环可交，空存档应不可交
  for (const { st, cid } of stageConds) {
    const w = {
      base: cid,
      levels: { alchemy: { level: 60 }, battle: { level: 60 } },
      visitedCities: { [cid]: true },
      city: { visits: {} },
      workshop: { gained: {}, crafted: {}, craftedAt: {}, goods: [], equipment: {}, quests: {} },
    };
    // 题面初始：肯定不满足（除非条件全是 visit 之类）—— 给空值应不 ok
    const basePick = Q.stagePick(st, w);
    assert(!basePick.ok, `${st.id} 空存档竟然已满足`);
    // 给足条件：kill 走 tasks.mjs 的 tasks.counters（counterOf → ensureTasks(w).counters）
    for (const p of st.need.parts) {
      if (p.source === "task") {
        if (p.need.type === "visit") w.city.visits[p.need.place] = p.count;
        else if (p.need.type === "gained") w.workshop.gained[p.need.material] = p.count;
        else if (p.need.type === "kill") {
          // 用真实入口写计数器（与原版跑结算的路径一致）
          const cur = TK.counterOf(w, `kill:${p.need.spot}`);
          if (cur < p.count) TK.bumpTaskCounter(w, `kill:${p.need.spot}`, p.count - cur);
        }
      } else if (p.source === "crafted") {
        // 反查 recipeId
        const rid = [...existingRecipes.keys()].find((x) => p.test({ recipeId: x }));
        w.workshop.crafted[rid] = p.count;
        w.workshop.craftedAt[rid] = { at: 1, count: p.count };
      }
    }
    const fullPick = Q.stagePick(st, w);
    assert(fullPick.ok, `${st.id} 给足进度后 stagePick 仍不通过: ${fullPick.why}`);
    for (const c of fullPick.conditions || []) assert(c.ok, `${st.id} 条件未通过: ${c.label} ${c.progress}/${c.need}`);
  }
  ok(`stagePick 实跑：21 链 ${stageConds.length} 环，空进度全不通过、给足进度（visit/gained/kill/crafted）全通过`);

  // 5) 闭环：每链里 crafted 要的那张中间 curio 图纸，必须是前面某一环奖励给过的（且是已有非树 curio）
  for (const chain of CHAINS) {
    const given = new Set();
    for (const st of chain.stages) {
      for (const p of st.need.parts) {
        if (p.source !== "crafted") continue;
        const rid = [...existingRecipes.keys()].find((x) => p.test({ recipeId: x }));
        assert(rid && given.has(rid), `${st.id} 要亲手做 ${rid}，但之前没有任何一环发过这张图纸`);
      }
      for (const rid of st.reward.recipes || []) if (rid.startsWith("curio_") && !rid.startsWith("curio_story_")) given.add(rid);
    }
  }
  ok(`每链闭环：中间环发图纸 → 后续环「亲手制成」它（不吞成品、不碰 ALCHEMY_TREE）`);
  // 6) 打印清单
  report.push("");
  report.push("  链（id｜名字｜环数｜总金｜起始炼金Lv）");
  for (const r of chainReport) report.push(`    ${r.id}｜${r.name}｜${r.stages}/环｜${r.gold}金｜Lv.${r.lv}`);
  report.push("");
  report.push("  纪念配方（id｜名称｜base｜算式阶｜被动）");
  for (const r of RECIPES) {
    const [id, name, , slots, base] = r;
    let tier = AL.recipeBaseTier(base);
    for (const [want] of slots) tier = Math.max(tier, MAT.has(want) ? matTier(want) : nonLimitTagFloor(want));
    report.push(`    ${id}｜${name}｜${base}｜T${tier}｜${JSON.stringify(PASSIVE[id])}｜${JSON.stringify(slots)}`);
  }
  return { report, chainReport, recipes: RECIPES };
}

// ── 主流程 ───────────────────────────────────────────────────────
const data = buildData();
selfCheck({ ...data, CITY_STORY_CHAINS: data.chains, CITY_STORY_RECIPES: data.recipes, CITY_STORY_DESC: data.descMap, CITY_STORY_PASSIVE_EFFECT: data.passiveMap, CITY_STORY_EFFECT_TEXT: data.effectText, CITY_STORY_QUEST_IDS: data.questIds, CITY_STORY_MAT_DESC: {} });

if (WRITE) {
  const src = render(data);
  fs.writeFileSync(OUT, src, "utf8");
  console.log(`[gen-city-stories] 已写出 ${path.relative(ROOT, OUT)} (${src.length} 字节)`);
  // 回读生成的文件再跑一遍（验证序列化后的函数/数据仍通过自检）
  const mod = await import("file://" + OUT.replace(/\\/g, "/") + "?t=" + Date.now());
  const res = selfCheck(mod);
  console.log("[gen-city-stories] 回读自检通过\n");
  console.log(res.report.join("\n"));
} else {
  console.log("[gen-city-stories] 干跑（未 --write）自检通过；加 --write 写出 src/core/citystory-data.mjs");
}
