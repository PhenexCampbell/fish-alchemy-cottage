// 城市：五座城各有一套城内设施 + 各自的每日事件。
//
// 用户 m03131：
//   「新城市加上新的功能旅社，可以直接在另一个城市过夜和休息，
//     每个城市的委托是独立的，每天也不一样（按照城市附近特产），
//     旅社可以炼金（需要带炼金套装），可以吃饭，住宿每天100块，
//     先要去城市才能去城市附近的采集点（就是换一个据点）」
//   「旅社需要画一个图，床，餐桌，炼金大锅（需要带炼金套装），背包（素材箱）
//     只能练成当前旅途中的材料」
//
// 这里的 x/y/w/h 是**百分比矩形**（左上角 + 宽高），按各城的
// game/public/assets/city-<id>-inside.webp（1600×900）标定 ——
// 用户 m2094「萨林地图重新画大一些拉宽点，点击区域记得从新画」。

import { material } from "./alchemy.mjs";
import { MAX_TIER } from "./levels.mjs";
import {
  NEW_CITIES,
  NEW_CITY_SHELF,
  NEW_CITY_RULES,
  NEW_EVENT_POOLS,
  NEW_EVENT_LOOT,
} from "./city-newdata.mjs";

// kind：square 广场 / shop 店 / guild 公会 / school 学校 / port 港口 / nature 自然 / craft 工房 / inn 旅社
const SALIN_PLACES = [
  {
    id: "alchemy",
    label: "炼金工房",
    kind: "craft",
    x: 16,
    y: 46.3,
    w: 18.4,
    h: 28.4,
    enter: "workshop",
    desc: "她的小屋。烟囱冒着一缕白烟，门口摆着花盆和一口用了很久的大锅。窗里透出暖黄的光，晚上回来时老远就能看见。",
  },
  {
    id: "guild",
    label: "冒险者公会",
    kind: "guild",
    x: 65.5,
    y: 12.4,
    w: 15.1,
    h: 36.7,
    enter: "guild",
    desc: "深木色的门面，门口立着一块贴满委托的告示板。里面总有几个人在低声谈价，柜台后的姑娘记性很好。",
  },
  {
    id: "library",
    label: "图书馆",
    kind: "school",
    x: 0,
    y: 36,
    w: 17,
    h: 31,
    desc: "圆顶的石头房子，两排拱窗。里面安静得能听见翻页声，据说地下一层收着些不太愿意被人翻的旧书。",
  },
  {
    id: "school",
    label: "魔法学校",
    kind: "school",
    x: 51.5,
    y: 2.5,
    w: 18.6,
    h: 39.1,
    desc: "三座蓝紫色的尖塔，墙上爬满了藤。学生们穿着长袍在院子里跑，偶尔会有没控制好的小火花从窗口飘出来。",
  },
  {
    id: "port",
    label: "飞空艇空港",
    kind: "port",
    x: 77.9,
    y: 0,
    w: 21.7,
    h: 26.3,
    enter: "harbor",
    desc: "建在高台上，一艘椭圆气囊的飞空艇正停着，锚绳绷得很紧。风大，站在边上说话得喊。往别的城市去，就在这儿买票。",
  },
  {
    id: "fountain",
    label: "中心喷泉",
    kind: "square",
    x: 47,
    y: 42,
    w: 12.5,
    h: 23.3,
    desc: "圆形石板广场正中，一圈石砌的池子。水花不大，常年响着。据说许愿要背对着扔硬币。",
  },
  {
    id: "craft",
    label: "工匠街",
    kind: "craft",
    x: 74.9,
    y: 33.8,
    w: 17.2,
    h: 35,
    desc: "三四间带烟囱的小作坊挨着，屋檐下挂着锤子和各种工具。打铁的声音一整天都不停，热烘烘的。",
  },
  {
    id: "market",
    label: "集市",
    kind: "shop",
    x: 55.7,
    y: 59.8,
    w: 24.2,
    h: 25.9,
    desc: "彩色条纹遮阳篷一顶挨一顶，水果、布匹、陶罐摊在一起。能砍价，但得会用他们的说法。",
    enter: "market",
  },
  {
    id: "eatery",
    label: "饭馆与咖啡厅",
    kind: "shop",
    x: 31,
    y: 65.7,
    w: 25,
    h: 28.3,
    desc: "两家挨着，一家飘着炖肉的味，一家飘着烘焙的甜味。门口撑着遮阳伞，摆着小圆桌。",
  },
  {
    id: "harbor",
    label: "港口",
    kind: "port",
    x: 0,
    y: 76,
    w: 21,
    h: 24,
    desc: "木栈桥一直伸进水里，停着几艘小帆船和渔船。岸边堆着木箱和缆绳，海鸥在头顶吵。",
  },
  {
    id: "island",
    label: "对岸小灯塔",
    kind: "port",
    x: 91,
    y: 68,
    w: 9,
    h: 30,
    desc: "一座绿色坡地上的小白灯塔。退潮时能蹚过去，涨潮就得等船。晚上塔顶会亮。",
  },
  {
    id: "castle",
    label: "王城",
    kind: "square",
    x: 7.9,
    y: 3,
    w: 42,
    h: 46.6,
    img: "city-salin-castle.webp",
    desc: "萨林城背后的那座王城。石墙高得看不到顶，城门外的卫兵不盘问，只看一眼就让过。里面是王庭和几座塔楼，老百姓很少进去。",
  },
];

// 霜脊关：边防要塞（用户 m1645「这是一座边防要塞，你认为需要有什么设施，不是乱花的」）
const FROSTGATE_PLACES = [
  {
    id: "inn",
    label: "关墙旅社",
    kind: "inn",
    x: 73.2,
    y: 65.7,
    w: 24.4,
    h: 31.6,
    enter: "inn",
    desc: "贴着城墙根开的一间石屋旅社，招牌是两块交叉的盾牌。大堂里永远烧着炭，过路兵和商队都在长凳上擦靴子。",
  },
  {
    id: "guild",
    label: "军营",
    kind: "guild",
    x: 54.5,
    y: 14.1,
    w: 29.8,
    h: 20.8,
    enter: "guild",
    img: "city-frostgate-guild.webp",
    desc: "兵营改的公会办事处，墙上钉着一张磨得发白的地形图。值班的军官收委托，也收军中的零活。",
  },
  {
    id: "alchemy",
    label: "军需工坊",
    kind: "craft",
    x: 14.6,
    y: 25.9,
    w: 19.7,
    h: 22.9,
    enter: "smith",
    desc: "原本给守军修器械的工坊，火炉一天都不熄。她借了半张工作台，说这里风大但安静。",
  },
  {
    id: "market",
    label: "关下市集",
    kind: "shop",
    x: 50.6,
    y: 57.3,
    w: 20.3,
    h: 15,
    desc: "城门内侧搭的一排棚子，卖皮货、盐和烈酒。物价随封关的消息上上下下。",
    enter: "market",
  },
  {
    id: "fountain",
    label: "中庭水井",
    kind: "square",
    x: 2.3,
    y: 68.7,
    w: 12,
    h: 20,
    desc: "要塞内院的老井，井沿被绳子磨出了深槽。打水的人排队时会互相打听山那边的事。",
  },
  {
    id: "school",
    label: "瞭望塔",
    kind: "school",
    x: 1.9,
    y: 15.5,
    w: 10.2,
    h: 46,
    img: "city-frostgate-school.webp",
    desc: "哨塔下层腾出来的两间屋子，教孩子们认字和看天。窗户很小，风从石缝里灌进来。",
  },
  {
    id: "port",
    label: "训练场",
    kind: "port",
    x: 60.8,
    y: 36.8,
    w: 27.6,
    h: 27,
    enter: "harbor",
    img: "city-frostgate-port.webp",
    desc: "沿崖壁往下运货的缆车，一天两班。要下山去别的城，这是最近的一条路。",
  },
  {
    id: "harbor",
    label: "城门口",
    kind: "port",
    x: 25.6,
    y: 64.1,
    w: 14.2,
    h: 32.1,
    desc: "铁包木的城门，白天开一半。守兵盘查得不严，只问一句「山上下来还是上去」。",
  },
  {
    id: "command",
    label: "指挥所",
    kind: "guild",
    x: 43.2,
    y: 28.5,
    w: 17.3,
    h: 24.4,
    img: "city-frostgate-command.webp",
    desc: "要塞中层的一间石屋，门口钉着作战图。传令兵进进出出，窗里能听见短促的口令声。",
  },
];

// 月镜镇：湖畔长街（用户 m1346 的城内图）
const MIRROR_PLACES = [
  {
    id: "inn",
    label: "镜湖旅社",
    kind: "inn",
    x: 3.7,
    y: 24,
    w: 16,
    h: 19.3,
    enter: "inn",
    desc: "长街最东头的老屋，二楼窗户正对着湖。夜里水光会从窗帘缝里漏进来，把天花板照得发亮。",
  },
  {
    id: "guild",
    label: "湖畔公会",
    kind: "guild",
    x: 40,
    y: 22.9,
    w: 13.9,
    h: 17.7,
    enter: "guild",
    desc: "由几间连排商铺打通的大屋，门口挂着渔网和铜牌。这里的委托大多跟水有关。",
  },
  {
    id: "alchemy",
    label: "熔炉工房",
    kind: "craft",
    x: 12.6,
    y: 36.6,
    w: 19.5,
    h: 31.9,
    // 用户 m05892：「熔炉工房进去怎么变成炼金工房了，这个是铁匠铺，
    // 可以买金属类的配方或者金属素材、铁质工具、金属武器（非魔法武器）」
    // ⇒ 别人的炉子不再是「进去用她的锅」，而是一间卖金属货的铺子。
    enter: "smith",
    desc: "半地下的一间熔炉房，热气从格栅里一直往外冒。她试过在这儿炼药，说火候比家里猛。",
  },
  {
    id: "school",
    label: "城镇中心",
    kind: "school",
    x: 21.9,
    y: 3.4,
    w: 19,
    h: 27,
    img: "city-mirror-school.webp",
    desc: "钟楼底下办的学堂，上课的钟声整条街都听得见。老师是个耳朵不太好的老头。",
  },
  {
    id: "fountain",
    label: "柳树广场",
    kind: "square",
    x: 33.1,
    y: 40.4,
    w: 18.7,
    h: 32.6,
    desc: "一棵垂柳占了半个广场，树下摆着长椅。傍晚有人在这儿拉琴，湖风把声音吹散。",
  },
  {
    id: "market",
    label: "长街商铺",
    kind: "shop",
    x: 53.7,
    y: 14.4,
    w: 20,
    h: 15,
    desc: "一间接一间的连排铺子，卖鱼干、莲藕和船上用的油布。老板们坐在门口晒太阳。",
    enter: "market",
  },
  {
    id: "port",
    label: "湖码头",
    kind: "port",
    x: 53.9,
    y: 34.6,
    w: 22,
    h: 22,
    enter: "harbor",
    desc: "木栈桥伸进湖里，平底船一条挨一条。去对岸和去别的城，都在这儿上船。",
  },
  {
    id: "harbor",
    label: "木桥",
    kind: "port",
    x: 27.4,
    y: 78.8,
    w: 15.8,
    h: 15.9,
    img: "city-mirror-harbor.webp",
    desc: "三孔石桥，桥面被车辙磨得发亮。桥下是水车，一直哗哗地转。",
  },
  {
    id: "church",
    label: "教堂",
    kind: "school",
    x: 79.6,
    y: 48.8,
    w: 19.2,
    h: 48.7,
    img: "city-mirror-church.webp",
    desc: "街道尽头的小教堂，尖顶挂着一口钟。彩色玻璃上画着湖的故事，礼拜天能坐满一整堂。",
  },
  {
    id: "orchard",
    label: "果园",
    kind: "nature",
    x: 0,
    y: 4.1,
    w: 20.2,
    h: 18.4,
    img: "city-mirror-orchard.webp",
    desc: "镇子北边的果园，苹果和李子一行行排着。秋天枝头压得低低的，篱笆上晾着切开的果干。",
  },
];

// 翠谷村：乡村小镇（用户 m1732「磨房，水车，镇中心集市等等」）
const HOLLOW_PLACES = [
  {
    id: "inn",
    label: "面包房",
    kind: "shop",
    x: 51.8,
    y: 65.7,
    w: 24.7,
    h: 32.3,
    img: "city-hollow-inn.webp",
    desc: "村里唯一的面包房，天没亮就点炉子。麦香能飘到石板集市那头，傍晚去常只剩几只硬壳小圆面包。",
  },
  {
    id: "guild",
    label: "翠园旅馆",
    kind: "inn",
    x: 77.8,
    y: 1.9,
    w: 19.7,
    h: 31.6,
    enter: "inn",
    img: "city-hollow-guild.webp",
    desc: "村口那栋木骨白墙的房子，原先是村公所，如今改成了旅馆。楼下大堂还留着那块贴公告的旧木板，掌柜的也不揭。",
  },
  {
    id: "alchemy",
    label: "铁匠铺",
    kind: "craft",
    x: 69.9,
    y: 27.3,
    w: 16,
    h: 31,
    enter: "smith",
    desc: "村里唯一的铁匠铺，炉子和风箱都是老的。她借用过一角的炭火，说味道比城里的更糙。",
  },
  {
    id: "school",
    label: "教堂",
    kind: "school",
    x: 50.9,
    y: 4.9,
    w: 19.1,
    h: 45.4,
    desc: "石板屋顶的小教堂，钟只有一口。堂后一半拿来给村里的孩子识字。",
  },
  {
    id: "fountain",
    label: "大树与水井",
    kind: "square",
    x: 38.5,
    y: 28.3,
    w: 20.3,
    h: 38.4,
    desc: "村中央的老树下有一口井，井台上永远坐着人。什么事都在这里传开。",
  },
  {
    id: "market",
    label: "石板集市",
    kind: "shop",
    x: 25.4,
    y: 62.4,
    w: 23.1, 
    h: 36.2,
    desc: "石板铺的一块空地，棚子是各家临时搭的。卖菜、卖鸡蛋、卖自家酿的酒。",
    enter: "market",
  },
  {
    id: "port",
    label: "水车磨房",
    kind: "port",
    x: 13,
    y: 73.5,
    w: 14,
    h: 23,
    enter: "harbor",
    desc: "水车带着石磨，一天到晚咕噜咕噜转。磨房边上就是通往镇外的路，去别处得从这儿走。",
  },
  {
    id: "harbor",
    label: "木桥",
    kind: "port",
    x: 9.7,
    y: 64.9,
    w: 12,
    h: 12,
    img: "city-hollow-harbor.webp",
    desc: "两块石板搭的小桥，桥下水很浅。孩子蹲在桥边捞小虾。",
  },
  {
    id: "windmill",
    label: "风车磨坊",
    kind: "craft",
    x: 8.8,
    y: 2.4,
    w: 20.1,
    h: 52.3,
    img: "city-hollow-windmill.webp",
    desc: "村口高处的风车，叶片转得慢吞吞。磨好的面粉装进麻袋，一袋袋码在磨坊门口。",
  },
  {
    id: "stable",
    label: "马厩",
    kind: "shop",
    x: 77.7,
    y: 50.8,
    w: 21.9,
    h: 48.5,
    img: "city-hollow-stable.webp",
    desc: "村尾的马厩，干草垛堆到屋檐。里面拴着两匹马和一辆旧板车，空气里全是草料味。",
  },
  // 用户 m15041「每个城市的公会你都没做功能，还不能进入」：翠谷村原先没有公会入口
  // （上一轮按画面改名时，村公所被改成了翠园旅馆，`enter` 变成 inn）。
  // 图上翠园旅馆门口右侧正好立着一块木顶公告板（x≈88~100 / y≈22~34），
  // 底下那个村子的「公会」就挂在它身上 —— 招短工、换鸡蛋、寻羊启事都贴这儿。
  {
    id: "notice",
    label: "公告板",
    kind: "guild",
    x: 87,
    y: 21.5,
    w: 12.5,
    h: 12.5,
    enter: "guild",
    // 图就用翠园旅馆那张 —— 公告板本来就在它门口右侧，比通用公会柜台图诚实。
    img: "city-hollow-guild.webp",
    desc: "翠园旅馆门口立着的木顶公告板，钉着三张纸：一张招短工，一张换鸡蛋，还有一张写着谁家丢了羊。要接活，来这儿看。",
  },
];

// 赤崖港：矿港
const REDCLIFF_PLACES = [
  {
    id: "inn",
    label: "红崖旅社",
    kind: "inn",
    x: 61.7,
    y: 33.4,
    w: 11.8,
    h: 24.8,
    enter: "inn",
    desc: "矿工下工后洗澡睡觉的地方，门口挂着一串铜铃。楼上是通铺，楼下大堂还能点一碗热汤面。",
  },
  {
    id: "guild",
    label: "矿区公会",
    kind: "guild",
    x: 46.7,
    y: 20.9,
    w: 19.9,
    h: 30.7,
    enter: "guild",
    desc: "矿主和承包商凑钱盖的，墙上挂着矿井结构图。这儿派下来的活多，也危险。",
  },
  {
    id: "alchemy",
    label: "熔炼坊",
    kind: "craft",
    x: 0,
    y: 36.4,
    w: 23.4,
    h: 28.2,
    enter: "smith",
    desc: "海边那排熔炉中最靠里的一间，专门试矿。她在这儿试过用矿渣熬药，味道刺鼻。",
  },
  {
    id: "school",
    label: "瞭望塔",
    kind: "school",
    x: 67.9,
    y: 3.8,
    w: 11.4,
    h: 35.8,
    desc: "崖顶的石塔，塔顶挂着一口报信的钟。塔下两间屋子教矿工家的孩子认字。",
  },
  {
    id: "fountain",
    label: "矿区水井",
    kind: "square",
    x: 38.7,
    y: 51.5,
    w: 12.5, 
    h: 18.2,
    desc: "井水带一点铁锈味，是这片地方唯一能喝的水。打水要排队，队里总有人咳嗽。",
  },
  {
    id: "market",
    label: "鱼市棚",
    kind: "shop",
    x: 0,
    y: 64.1,
    w: 29.5,
    h: 29.5,
    desc: "早晨是鱼市，其余时间是杂货摊。棚顶补过好几次，颜色一块深一块浅。",
    enter: "market",
  },
  {
    id: "port",
    label: "海边绞盘",
    kind: "port",
    x: 83,
    y: 38.8,
    w: 17,
    h: 24,
    enter: "harbor",
    desc: "把矿车拉到船上的大绞盘，铁链生着锈。去别的城要从这儿的码头搭船。",
  },
  {
    id: "harbor",
    label: "矿洞口",
    kind: "port",
    x: 14.7,
    y: 12.1,
    w: 21.7,
    h: 29.5,
    desc: "挂着油灯的矿洞入口，木支架被压得吱吱响。往里走就是另一片地方了。",
  },
  {
    id: "fishdock",
    label: "渔船码头",
    kind: "port",
    x: 53.5,
    y: 69.8,
    w: 40.1,
    h: 27.5,
    img: "city-redcliff-fishdock.webp",
    desc: "矿港东边的一段旧木码头，渔船在这儿卸货。渔网摊在岸上晒，鱼腥味压过了硫磺味。",
  },
];

// 苔石镇：用户 m04249 在区域编辑器里新加的三座城之一（湖畔小镇，白墙蓝顶）。
const MOSSTONE_PLACES = [
  {
    id: "alchemy",
    label: "湖畔工坊",
    kind: "craft",
    x: 24.6,
    y: 2.2,
    w: 22.1,
    h: 29,
      // 用户 m12773「湖畔工坊不是炼金工坊，你就当成一个小店，有炼金配方可以买」。
      // 它本来就不是她自己的锅 —— 是一间卖配方的小铺，所以 enter 走 recipeshop。
      enter: "recipeshop",
      desc: "镇子西头一间蓝顶小屋，烟囱比别家低。柜台上摞着一沓手抄的配方，纸角被翻得起了毛。",
  },
  {
    id: "guild",
    label: "码头公会",
    kind: "guild",
    x: 58.5,
    y: 0.5,
    w: 25.6,
    h: 37.7,
    enter: "guild",
    desc: "贴着湖岸的一栋木骨房子，门口立着告示板，纸被湖风吹得翘边。委托多半是打捞和看船。",
  },
  {
    id: "inn",
    label: "石阶旅社",
    kind: "inn",
    x: 20.5,
    y: 29.8,
    w: 24.2,
    h: 35.4,
    enter: "inn",
    desc: "从码头石阶上来第一家，招牌是一块磨圆的青石。楼下几张长桌，晚上总有船夫坐着喝汤。",
  },
  {
    id: "market",
    label: "晒网集市",
    kind: "shop",
    x: 54.6,
    y: 39.4,
    w: 43.3,
    h: 34.6,
    enter: "market",
    desc: "屋顶之间拉满晾着的渔网，摊子就摆在网底下。卖的多半是当天捞上来的和湖边的野果。",
  },
  {
    id: "school",
    label: "镇公所",
    kind: "school",
    x: 0,
    y: 0,
    w: 24.1,
    h: 27.3,
    desc: "两层石木楼，墙刷成一样的蓝。楼下贴公告，楼上是收税和记船籍的地方，进门要脱帽。",
  },
  {
    id: "fountain",
    label: "老井台",
    kind: "square",
    x: 43.8,
    y: 63.6,
    w: 14.5,
    h: 19.4,
    desc: "镇中间的一口老井，井沿被绳子磨出两道深槽。傍晚孩子们围着跑，谁家做饭都能闻见。",
  },
  {
    id: "port",
    label: "石阶码头",
    kind: "port",
    x: 0.8,
    y: 67.1,
    w: 39.4,
    h: 31.1,
    enter: "harbor",
    desc: "一级级石阶一直下到水里，最下面两级常年泡着。木桩上系着两条小船，晃得很有耐心。",
  },
  {
    id: "harbor",
    label: "芦苇滩",
    kind: "port",
    x: 64,
    y: 75.2,
    w: 35.7,
    h: 22.8,
    desc: "码头东边的浅滩，芦苇长得比人高。水鸟在里面做窝，走过要放轻脚步。",
  },
  {
    id: "quarry",
    label: "碎石坑",
    kind: "nature",
    x: 86.1,
    y: 1.9,
    w: 13.9,
    h: 33.2,
    desc: "镇外西北的一处碎石坑，堆着几块没人搬走的大石。孩子们在这儿玩攻城的游戏。",
  },
];

// 铁石城：挖空山体的工匠城，中心是岩浆池，钢门外面是雪山。
const AMBERHOLD_PLACES = [
  {
    id: "alchemy",
    label: "大锻炉",
    kind: "craft",
    x: 20,
    y: 30,
    w: 18,
    h: 26,
    enter: "smith",
    desc: "离熔池最近的一座锻炉，炉口被烧得发白。她说在这儿起锅，火候不用看，全凭听声音。",
  },
  {
    id: "guild",
    label: "矿工公会",
    kind: "guild",
    x: 72,
    y: 12,
    w: 26,
    h: 28,
    enter: "guild",
    desc: "石壁上凿出来的一间大厅，墙上钉满矿脉图和缺人的告示。里头常年有一股铁屑味。",
  },
  {
    id: "inn",
    label: "炉边旅社",
    kind: "inn",
    x: 0,
    y: 32,
    w: 17,
    h: 40,
    enter: "inn",
    desc: "开在洞壁二层的旅社，走廊绕着岩壁转。房间没有窗，靠炉火的光，被子烘得暖烘烘的。",
  },
  {
    id: "market",
    label: "铁砧集市",
    kind: "shop",
    x: 63,
    y: 55,
    w: 20,
    h: 24,
    enter: "market",
    desc: "沿着一圈铁轨摆开的摊子，卖的都是自己打的东西。讨价还价靠敲两下铁砧代替说话。",
  },
  {
    id: "school",
    label: "工匠学堂",
    kind: "school",
    x: 80,
    y: 42,
    w: 20,
    h: 30,
    desc: "教看火色和辨矿的学堂，墙上挂着一排气冷了的样品。学徒进去先学三个月磨工具。",
  },
  {
    id: "fountain",
    label: "熔池",
    kind: "square",
    x: 36,
    y: 56,
    w: 28,
    h: 24,
    desc: "城正中那口岩浆池，围着一圈铁栏。热浪一阵一阵扑上来，站久了睫毛都是烫的。",
  },
  {
    id: "port",
    label: "地底通道",
    kind: "port",
    x: 42,
    y: 82,
    w: 18,
    h: 18,
    enter: "harbor",
    desc: "嵌在岩壁里的巨门，门轴比人还粗。开一条缝就有雪风灌进来，把炉灰吹得满地跑。",
  },
  {
    id: "harbor",
    label: "后山通道",
    kind: "port",
    x: 0,
    y: 52,
    w: 20,
    h: 28,
    desc: "一段早就不再出矿的旧道，木支架还在，往里喊一声会有很长的回声。",
  },
  {
    id: "rails",
    label: "环炉工坊",
    kind: "nature",
    x: 28,
    y: 40,
    w: 42,
    h: 14,
    desc: "绕着熔池铺的一圈窄轨，矿车自己顺着坡滑。空车回来的时候声音很响。",
  },
];

// 巨木城：一半建在巨木上、一半挂在陡坡上的山城。
const DEERCREEK_PLACES = [
  {
    id: "alchemy",
    label: "树洞工房",
    kind: "craft",
    x: 17,
    y: 34,
    w: 23,
    h: 38,
    enter: "smith",
    desc: "主树干上开出来的一间小屋，门口一段木梯。屋里被树胶熏得发黄，她说火在这里烧得特别稳。",
  },
  {
    id: "guild",
    label: "枝上公会",
    kind: "guild",
    x: 63,
    y: 8,
    w: 23,
    h: 30,
    enter: "guild",
    desc: "架在粗枝上的一间木屋，地板是活的，踩上去会轻轻弹。委托多半跟找人和送货有关。",
  },
  {
    id: "inn",
    label: "枝上旅社",
    kind: "inn",
    x: 85,
    y: 42,
    w: 15,
    h: 30,
    enter: "inn",
    desc: "三间屋挂在同一根枝上，用绳桥连起来。夜里风一吹整间会晃，住过的人都说睡得沉。",
  },
  {
    id: "market",
    label: "绳桥集市",
    kind: "shop",
    x: 59,
    y: 44,
    w: 25,
    h: 28,
    enter: "market",
    desc: "几座绳桥上铺了板子就摆摊，走过去得扶稳。买卖的东西挂在篮子里传。",
  },
  {
    id: "school",
    label: "林中学校",
    kind: "school",
    x: 5,
    y: 12,
    w: 24,
    h: 28,
    desc: "树根之间围出来的一块平地，几张矮桌。教认字也教认树，先生自己就是伐木出身。",
  },
  {
    id: "fountain",
    label: "主干广场",
    kind: "square",
    x: 44,
    y: 56,
    w: 16,
    h: 16,
    desc: "主树干根部的平台，全城最平的一块地。石缝里渗下来的水汇成一条小沟，绕着走一圈。",
  },
  {
    id: "port",
    label: "吊篮渡口",
    kind: "port",
    x: 30,
    y: 78,
    w: 24,
    h: 22,
    enter: "harbor",
    desc: "往上送人送物的吊篮，一天开几趟。绳子吱吱地响，站在篮子里能看到半个山谷。",
  },
  {
    id: "harbor",
    label: "藤桥",
    kind: "port",
    x: 18,
    y: 82,
    w: 24,
    h: 17,
    desc: "通往西边那棵树的藤桥，桥面是编的，中间缺了两块板。走的人都会先吸一口气。",
  },
  {
    id: "roots",
    label: "农肥堆场",
    kind: "nature",
    x: 70,
    y: 78,
    w: 26,
    h: 22,
    desc: "东侧斜坡上一片拱起的树根，缝里积着落叶和蘑菇。踩上去是软的。",
  },
];

export const CITIES = {
  salin: {
    id: "salin",
    name: "萨林",
    kingdom: "托里斯汀王国",
    desc: "沿海的港口城市。城墙半围着，另一面直接开向海。石板路被潮气浸得发亮，风里总带着一点咸。",
    places: SALIN_PLACES,
  },
  frostgate: {
    id: "frostgate",
    name: "霜脊关",
    kingdom: "托里斯汀王国",
    desc: "卡在山口的一座边防要塞。城墙是粗石垒的，风一年到头从北边灌进来。过关的人要在门洞下排很久。",
    places: FROSTGATE_PLACES,
  },
  mirror: {
    id: "mirror",
    name: "月镜镇",
    kingdom: "托里斯汀王国",
    desc: "一条长街沿着湖岸铺开，房子全都是木骨的。湖水静下来的时候，整条街会倒映在里面。",
    places: MIRROR_PLACES,
  },
  hollow: {
    id: "hollow",
    name: "翠谷村",
    kingdom: "托里斯汀王国",
    desc: "山谷里的农业村子。风车、水车、麦田占了大半，房子矮矮的，屋顶是茅草的。",
    places: HOLLOW_PLACES,
  },
  redcliff: {
    id: "redcliff",
    name: "赤崖港",
    kingdom: "托里斯汀王国",
    desc: "红土崖下的矿港。码头上永远堆着矿石，空气里有硫磺和海盐混在一起的味道。",
    places: REDCLIFF_PLACES,
  },
  // ── 用户在区域编辑器里新加的三座（m04249 / m04382）──
  // id 由「随机名字 → 配对 id」那套名字池生成，别改成别的拼法：
  // region-drafts.json、AREA_MAPS、NATIONS 都按这三个 id 对齐。
  mosstone: {
    id: "mosstone",
    name: "苔石镇",
    kingdom: "托里斯汀王国",
    desc: "靠湖的一座小镇，码头是石阶一直下到水里，屋子上半层都刷成蓝的。晴天能从街口看见远处的雪山。",
    places: MOSSTONE_PLACES,
  },
  amberhold2: {
    id: "amberhold2",
    name: "铁石城",
    kingdom: "托里斯汀王国",
    desc: "矿工把整座山体挖空建起来的工匠城。正中是一口巨大的岩浆池，四周全是铁匠铺，暖得有点像夏天；可门外那条地底通道一开，是没完没了的雪山。",
    places: AMBERHOLD_PLACES,
  },
  deercreek: {
    id: "deercreek",
    name: "巨木城",
    kingdom: "托里斯汀王国",
    desc: "建在群山里的城，路不好走。四周都是高得要仰头看的巨木，一半的屋子直接架在树干和粗枝上。",
    places: DEERCREEK_PLACES,
  },
};

// ── 2026-12-25：马纳利亚 6 城 + 浮空群岛 7 城（用户 m03875 画的城区图/城外图，
//    数据表在 city-newdata.mjs；这里只做挂载，不改上面八城的任何一条）──
for (const [nid, nc] of Object.entries(NEW_CITIES)) CITIES[nid] = nc;

/** 默认（也是开局）的据点。 */
export const CITY = { id: "salin", name: "萨林", kingdom: "托里斯汀王国", desc: CITIES.salin.desc };
/** 兼容老代码：默认城市的设施表。 */
export const CITY_PLACES = SALIN_PLACES;

export const CITY_IDS = Object.keys(CITIES);

export function cityInfo(id) {
  return CITIES[id] || null;
}
// 2027-01-02 用户 m03495「还有部分的编辑器和实际的地图热区不同步」：
// 以前城内对点器（rect-editor）只写 state/rect-drafts.json，而游戏 cityPlacesOf() 只读 CITIES 常量，
// 导致编辑器里调好的框从来没进游戏（7 座城不一致、萨林旧草稿还多个已删除的 inn）。
// 现在运行时叠加 rect-drafts.json：
//   · 以 CITIES 里真实存在的设施 id 为准（草稿里多出的 inn 等孤儿 id 不硬塞回游戏）；
//   · 同 id 的 x/y/w/h 若草稿里有合法数值，则优先用草稿坐标（对点器保存即刻生效）；
//   · 草稿里没有的新设施（如 shipyard 空港船坞、amberhold2 新大锻炉）保留源码位置，不让草稿把它抹掉。
let rectDraftCache = { at: 0, mtime: 0, cities: {} };
function readCityRectDrafts() {
  // 2027-01-02 性能修复：先查 1500ms 内存 TTL，不要每次先 statSync 阻塞事件循环
  if (rectDraftCache.cities && Date.now() - rectDraftCache.at < 1500) return rectDraftCache.cities;
  try {
    const file = new URL("../../state/rect-drafts.json", import.meta.url);
    const st = (awaitStat(file));
    if (!st) return rectDraftCache.cities;
    if (Date.now() - rectDraftCache.at < 1500 && rectDraftCache.mtime === st.mtimeMs) return rectDraftCache.cities;
    const json = JSON.parse(fsSync().readFileSync(file, "utf8"));
    rectDraftCache = { at: Date.now(), mtime: st.mtimeMs, cities: json.cities || {} };
  } catch {}
  return rectDraftCache.cities;
}
function awaitStat(u) { try { return fsSync().statSync(u); } catch { return null; } }
import fs from "node:fs";
function fsSync() { return fs; }


export function cityPlacesOf(id) {
  const base = (CITIES[id] || CITIES.salin).places;
  if (id === "salin") return base; // 萨林走分区快照 salinDistrictsSnapshot
  const dr = readCityRectDrafts()[id];
  if (!Array.isArray(dr) || !dr.length) return base;
  const dm = new Map(dr.map((p) => [p.id, p]));
  // 位置相同的「改名 id」（如 mossstone 的 spot9 -> quarry 同坐标同宽同高）映射到正式 id
  const remapped = new Map();
  for (const p of base) {
    if (dm.has(p.id)) continue;
    const alias = dr.find((d) => !base.some((b) => b.id === d.id) && d.label && Math.abs(d.x - p.x) < 0.2 && Math.abs(d.y - p.y) < 0.2);
    if (alias) remapped.set(alias.id, p.id);
  }
  const out = base.map((p) => {
    const d = dm.get(p.id);
    if (!d) return p;
    const nums = ["x", "y", "w", "h"].filter((k) => Number.isFinite(d[k]));
    return nums.length ? { ...p, ...Object.fromEntries(nums.map((k) => [k, d[k]])) } : p;
  });
  // 草稿里额外画的新点（如 deercreek 的 spot10 中央树桥）：带上默认说明加入城内，坐标完全听编辑器
  for (const d of dr) {
    if (!d?.id || base.some((b) => b.id === d.id) || remapped.has(d.id)) continue;
    out.push({ id: d.id, label: d.label || d.id, kind: "square", x: Number(d.x) || 0, y: Number(d.y) || 0, w: Number(d.w) || 16, h: Number(d.h) || 16, desc: `${d.label || "街角"}，城里的一处街景。` });
  }
  return out;
}

export function cityPlaceOf(cityId, placeId) {
  return cityPlacesOf(cityId).find((p) => p.id === placeId) || null;
}
export function isCityPlaceOf(cityId, placeId) {
  return cityPlacesOf(cityId).some((p) => p.id === placeId);
}

/**
 * 商店可配置规则。place.shop 直接覆盖默认值；不要求每个地点都重复写一遍。
 * maxTier 是额外上限，玩家等级仍是另一道闸；sold 可删某类货。
 */

/**
 * 各城的「配方货架」—— 用户 m04863 / m05506 / m05550 / m05572 / m05558：
 *   「另外一个地区的商店可以购买的配方要不一样…售卖只卖技能树任务之外的，
 *     不是系列的零零碎碎的那种配方，一个城镇 2-3 张顶多了」
 *   「比如海边就要和大海相关的，矿山和矿山相关，森林，湖泊等等」
 *   「你看下库存，或者你自己再创造几种，这样每个城市 3-5 种也行」
 *   「配方以娱乐性为主」「你也要为后面的地图预留一些」
 * ⇒ 只在这份名单里挑，货架 4 种、每天随机摆其中 1 张（recipes: 1）。
 *   名单里全是 source === "shop" 的装饰小物（curio），跟技能树/任务链/成就无关，
 *   纯粹是跑图顺手买的小玩意儿 —— 不卖技能树配方（花炼金点）、不卖任务配方。
 *   每城按本地风物选：海边的捡海货、山口的御寒货、湖畔的渔灯、矿城的石头活……
 *
 * 为后面的地图预留（见文件末尾 CITY_RECIPE_SHELF_RESERVED）：暂时没有城在用，
 * 等玛拉利亚/北方冻原/海底遗迹那些区域开出来，直接搬过去即可。
 */
const CITY_RECIPE_SHELF = {
  // 萨林：沿海港口，海上漂来的、捡来的。
  salin: [
    "curio_seashell", "curio_mobile", "curio_coral", "curio_bell",
  ],
  // 霜脊关：山口边防要塞，守关人过冬的粗货。
  frostgate: [
    "curio_woolbag", "curio_bonepipe", "curio_drum", "curio_candle",
  ],
  // 月镜镇：湖岸木骨长街，观星与咒术。
  // 2026-11-24：原名单 4 件全是二阶（orb/starmap_mini/sandglass/lens），
  // 一阶新玩家进城会看到空货架 ⇒ 换进两件一阶的（魔法墨水=咒术、羽毛风铃=挂在木骨檐下），
  // 换下来的袖珍星图/双色沙漏挪进 RESERVED 给后面的地图。
  mirror: [
    "curio_ink", "curio_mobile2", "curio_orb", "curio_lens",
  ],
  // 翠谷村：麦田风车的农业村子，院子里的小东西。
  hollow: [
    "curio_pressedflower", "curio_egg", "curio_eggcup", "curio_ribbon",
  ],
  // 赤崖港：红土矿港，矿石打磨出来的摆件。
  // 2026-11-24：原名单 4 件全是二阶（gembox/inkstone/coralknife/glass），
  // 一阶玩家看到空货架 ⇒ 换进两件一阶的（浮木小舟=码头漂来的、缺口的茶杯=矿工歇脚喝水的），
  // 换下来的墨玉砚/珊瑚小刀挪进 RESERVED。
  redcliff: [
    "curio_driftwood", "curio_teacup", "curio_gembox", "curio_glass",
  ],
  // 苔石镇：湖畔蓝顶小屋，钓上来的与挂门口照台阶的。
  mosstone: [
    "curio_clockwork_fish", "curio_teapot", "curio_lantern_mini", "curio_winchime",
  ],
  // 铁石城：挖空山体的工匠城，机巧手作。
  amberhold2: [
    "curio_orb2", "curio_puppet", "curio_gomoku", "curio_box",
  ],
  // 巨木城：群山巨木，林子里捡的。
  deercreek: [
    "curio_birdnest", "curio_featherpen", "curio_toy", "curio_glassflower",
  ],
};
// 2026-12-25：13 座新城的货架（取自 RESERVED 与学园/浮空专属配方）
Object.assign(CITY_RECIPE_SHELF, NEW_CITY_SHELF);

/**
 * 还没派给任何城的存底 —— 用户 m05572「你也要为后面的地图预留一些」。
 * 现在的八城已经分完，这 6 件先压着；开新区域时从这里往 CITY_RECIPE_SHELF 搬。
 */
export const CITY_RECIPE_SHELF_RESERVED = [
  // 2026-11-24：原本压着的 6 件一阶小物里，墨水/风铃/浮木/茶杯 已派给月镜镇与赤崖港
  // （那两城原来 4 件全二阶，一阶玩家看到空货架），这几件二阶的换下来继续给后面地图留着。
  "curio_starmap_mini", // 袖珍星图 —— 学院/观星台
  "curio_sandglass", // 双色沙漏 —— 学院/计时塔
  "curio_inkstone", // 墨玉砚 —— 书院/衙门
  "curio_coralknife", // 珊瑚小刀 —— 海底遗迹/渔村
  "curio_soiljar", // 故土的罐子 —— 迁徙营地/边境
  "curio_wing", // 羽翼挂饰 —— 高原/风之谷
];

const CITY_SHOP_RULES = {
  // 萨林：起始城、炼金工房所在，配方只有海上小物。
  salin: {
    guild: { maxTier: 2, recipes: 1, materials: 2, limited: 1, gear: 1 },
    recipe: { maxTier: 2, recipes: 1 },
    market: { maxTier: 3, materials: 6, crafts: 2 },
  },
  // 霜脊关：边关军镇。
  frostgate: {
    guild: { maxTier: 3, recipes: 1, materials: 3, limited: 1, gear: 1 },
    recipe: { maxTier: 3, recipes: 1 },
    smith: { maxTier: 4, materials: 4, recipes: 3, gearPerSlot: 2, ingots: 3 },
  },
  // 月镜镇：星象与咒术之乡。
  mirror: {
    guild: { maxTier: 4, recipes: 1, materials: 2, limited: 1, gear: 1 },
    recipe: { maxTier: 4, recipes: 1 },
    smith: { maxTier: 4, materials: 4, recipes: 3, gearPerSlot: 2, ingots: 3 },
  },
  // 翠谷村：山谷农业村。
  // 2026-11-24 修：这城 places 里有「铁匠铺」入口（enter:"smith"），但这里漏配了
  // smith 规则 ⇒ shopRule 返回 {} ⇒ maxTier 兜底成 MAX_TIER(6)，一阶号能看见六阶货。
  // 村子里的铁匠铺最小，规格比鹿溪村（maxTier 3 / ingots 2）再收一格。
  hollow: {
    guild: { maxTier: 5, recipes: 1, materials: 3, limited: 1, gear: 1 },
    recipe: { maxTier: 4, recipes: 1 },
    market: { maxTier: 5, materials: 8, crafts: 3 },
    smith: { maxTier: 2, materials: 3, recipes: 2, gearPerSlot: 1, ingots: 2 },
  },
  // 赤崖港：红土矿港。
  redcliff: {
    guild: { maxTier: 5, recipes: 1, materials: 4, limited: 1, gear: 1 },
    recipe: { maxTier: 5, recipes: 1 },
    smith: { maxTier: 5, materials: 5, recipes: 4, gearPerSlot: 2, ingots: 3 },
  },
  // 苔石镇：唯一有「配方小铺」（湖畔工坊）的城。
  mosstone: {
    guild: { maxTier: 2, recipes: 1, materials: 4, limited: 0, gear: 1 },
    recipe: { maxTier: 6, recipes: 1 },
  },
  // 铁石城：冶铁与机巧。
  amberhold2: {
    guild: { maxTier: 4, recipes: 1, materials: 3, limited: 1, gear: 1 },
    recipe: { maxTier: 5, recipes: 1 },
    smith: { maxTier: 4, materials: 5, recipes: 4, gearPerSlot: 2, ingots: 3 },
  },
  // 巨木城：林业与小工坊。
  deercreek: {
    guild: { maxTier: 3, recipes: 1, materials: 4, limited: 0, gear: 1 },
    recipe: { maxTier: 3, recipes: 1 },
    smith: { maxTier: 3, materials: 4, recipes: 3, gearPerSlot: 2, ingots: 2 },
  },
};
// 2026-12-25：13 座新城的商店规则（每城按 guild/recipe/market/smith 通道只配它真有的入口）
Object.assign(CITY_SHOP_RULES, NEW_CITY_RULES);

/**
 * 配方货架注入：guild（公会小卖部的配方格）与 recipe（配方小铺）两个通道共用一份，
 * 都只在这座城自己那几条小物里挑。其它通道（smith / market）不受影响 ——
 * 铁匠铺卖的是金属配方，那是另一套逻辑（见 alchemy.mjs smithFor 的注释）。
 */
export function shopRule(cityId, channel = "guild", placeId = "") {
  const configured = cityPlaceOf(cityId, placeId)?.shop || {};
  const rule = { ...(CITY_SHOP_RULES[cityId]?.[channel] || {}) };
  const shelf = CITY_RECIPE_SHELF[cityId];
  if (shelf && (channel === "guild" || channel === "recipe")) rule.only = shelf;
  return { ...rule, ...configured };
}
/** 给探针/文档用：某城的配方货架清单。 */
export const cityRecipeShelf = (cityId) => [...(CITY_RECIPE_SHELF[cityId] || [])];
/** 兼容老代码：在默认城市里查。 */
export const cityPlace = (id) => cityPlaceOf("salin", id);
export const isCityPlace = (id) => isCityPlaceOf("salin", id);

/** 城里能直接进去的设施（炼金工房 / 公会 / 旅社 / 空港）。 */
export const CITY_ENTER = { workshop: "工房", guild: "公会", inn: "旅社", harbor: "码头" };

function hashNum(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

// 每日随机事件：按「城市 + 日期」稳定（同一天进同一座城都一样，不会刷新反复领）。
// kind=item 给素材；kind=sight 只是热闹，带回一件小玩意儿。
const EVENT_POOLS = {
  salin: [
    { place: "market", kind: "item", title: "市集大甩卖", text: "集市西头有个摊子要收摊，剩下的果子半价清掉。" },
    { place: "market", kind: "item", title: "果农多塞了两个", text: "买果子的时候摊主多塞了两个，说今年结得太多了。" },
    { place: "harbor", kind: "item", title: "渔获分拣", text: "渔船刚靠岸，堆在岸边的杂鱼里混着些别的东西。" },
    { place: "craft", kind: "item", title: "边角料", text: "工匠街的老师傅把用剩的料头随手给了她。" },
    { place: "library", kind: "item", title: "书里夹着的", text: "旧书里掉出一片压干的花，还有一页写满材料的笔记。" },
    { place: "school", kind: "item", title: "练习课的下脚料", text: "魔法学校在清理练习课的残留，说随便拿。" },
    { place: "island", kind: "item", title: "退潮的滩", text: "退潮退得远，露出一片平时走不到的湿滩。" },
    { place: "fountain", kind: "sight", title: "喷泉边的琴声", text: "有人在喷泉边弹琴，围了一圈人。她站着听完了整首。" },
    { place: "port", kind: "sight", title: "飞空艇起航", text: "一艘飞空艇正好起飞，风把裙子都掀起来了。" },
    { place: "eatery", kind: "sight", title: "厨子的新菜", text: "饭馆门口在试新菜，拉着路过的人尝一口。" },
    { place: "school", kind: "sight", title: "塔顶的小火球", text: "魔法学校的塔顶有人在练火球，一晚上炸了三次。" },
    { place: "harbor", kind: "sight", title: "海上的光", text: "天黑后海面上浮起一层淡淡的亮，像撒了一把碎星。" },
  ],
  frostgate: [
    { place: "market", kind: "item", title: "封关前的囤货", text: "听说山路要封，商队把货压价清了，她跟着捡了点。" },
    { place: "market", kind: "item", title: "皮货商的零头", text: "裁剩的边角料攒成一包，皮货商说拿去垫锅底也行。" },
    { place: "guild", kind: "item", title: "军需的余料", text: "换装下来的旧箭杆和皮带堆在墙边，军官摆摆手让她随便挑。" },
    { place: "harbor", kind: "item", title: "过路人掉的", text: "门洞下的石板上落着一小包东西，问了一圈没人认。" },
    { place: "alchemy", kind: "item", title: "炉膛里的渣", text: "军需工坊清炉膛，清出来的东西看着不起眼，其实是好东西。" },
    { place: "inn", kind: "sight", title: "旅社里的旧故事", text: "掌柜讲了个从前守关的事，讲到一半自己先笑了。" },
    { place: "fountain", kind: "sight", title: "井边的号子", text: "几个兵在井边喊号子打水，声音撞在城墙上又弹回来。" },
    { place: "school", kind: "sight", title: "哨塔上的课", text: "孩子们在读一篇讲雪崩的课文，读得七零八落。" },
  ],
  mirror: [
    { place: "market", kind: "item", title: "晒干的湖货", text: "长街尽头那家把卖不完的鱼干分了些给她。" },
    { place: "harbor", kind: "item", title: "船底的泥", text: "清船底清出一堆东西，船家说拿去喂鸡都行。" },
    { place: "guild", kind: "item", title: "网里的杂鱼", text: "公会门口在补网，从网眼里挑出来的杂物堆了一地。" },
    { place: "alchemy", kind: "item", title: "炉边的碎渣", text: "熔炉工房清炉，她把凉下来的渣子收了一包。" },
    { place: "school", kind: "item", title: "钟楼的旧纸", text: "钟楼学校在清仓库，翻出一叠发黄的纸，说是讲义。" },
    { place: "fountain", kind: "sight", title: "柳树下的琴", text: "有人在柳树下拉琴，湖水把声音送得很远。" },
    { place: "inn", kind: "sight", title: "窗边的湖光", text: "掌柜留了靠湖的那扇窗，说夜里好看。" },
    { place: "harbor", kind: "sight", title: "石桥下的水车", text: "水车一直在转，她蹲着看了很久。" },
  ],
  hollow: [
    { place: "market", kind: "item", title: "卖不完的菜", text: "收摊时剩下的菜叶子装了半筐，塞给了她。" },
    { place: "guild", kind: "item", title: "仓里的旧种子", text: "翠园旅馆清后仓，翻出几包不知道哪年的种子，掌柜的说拿去种也好。" },
    { place: "alchemy", kind: "item", title: "铁匠的边角", text: "铁匠铺扫出来的铁屑和碎料，装了小半袋。" },
    { place: "harbor", kind: "item", title: "磨房的糠", text: "磨房扫出来的糠里混着些别的东西。" },
    { place: "market", kind: "item", title: "鸡蛋多给一个", text: "卖蛋的大娘数错了，多塞了一个进篮子。" },
    { place: "fountain", kind: "sight", title: "井边的闲话", text: "井台上的人聊了一下午，她听着听着就笑了。" },
    { place: "guild", kind: "sight", title: "麦秸床", text: "翠园旅馆的老板娘铺了新麦秸，说这个睡得比城里的褥子香。" },
    { place: "inn", kind: "item", title: "烤过头的面包", text: "面包房烤糊了一炉，老板娘把没糊的那几个挑出来塞给她。" },
    // 用户 m15041：翠谷村的公会入口是翠园旅馆门口那块木顶公告板，给它几条自己的事件。
    { place: "notice", kind: "item", title: "招短工的纸", text: "公告板上钉着一张招短工的纸，边角还别着一小包工钱定金。" },
    { place: "notice", kind: "sight", title: "寻羊启事", text: "有人丢了只羊，启事画得歪歪扭扭。她照着走了一圈，还真在坡后找着了。" },
    { place: "school", kind: "sight", title: "教堂的钟", text: "只有一口钟，敲起来却很好听。" },
  ],
  redcliff: [
    { place: "market", kind: "item", title: "鱼市收摊", text: "棚子收得晚，剩下的杂鱼半卖半送。" },
    { place: "guild", kind: "item", title: "矿井的样石", text: "承包商把没价值的样石倒在门口，她挑了几块。" },
    { place: "alchemy", kind: "item", title: "熔炉的渣", text: "试矿剩下的渣子，颜色怪，但她认得出来。" },
    { place: "harbor", kind: "item", title: "绞盘下的漏", text: "矿车漏下来的碎渣，在码头积了一小堆。" },
    { place: "fountain", kind: "item", title: "井里的沉淀", text: "清井清出来的东西带铁锈味，晒干了有用。" },
    { place: "fountain", kind: "sight", title: "打水的队", text: "排队打水的人从井边一直排到墙根，聊的都是矿上的事。" },
    { place: "inn", kind: "sight", title: "一碗热汤面", text: "下工的矿工挤满长桌，有人给她让了个位子。" },
    { place: "school", kind: "sight", title: "塔上的钟", text: "报信的钟敲了三下，全城的狗都跟着叫。" },
  ],
  // 新三城（m04249）：事件池不补就会退回萨林那一套，地点还会对不上。
  mosstone: [
    { place: "market", kind: "item", title: "晒网下的摊", text: "摊主收网的时候抖下来一堆湖货，让她自己捡。" },
    { place: "harbor", kind: "item", title: "芦苇丛里", text: "浅滩的芦苇被风吹倒一片，底下压着些好东西。" },
    { place: "port", kind: "item", title: "船底刮下来的", text: "船夫在石阶上刮船底，刮下来的东西她认得。" },
    { place: "alchemy", kind: "item", title: "磨圆的石头", text: "工房门口堆着从湖边捡回来的石料，边角碎块随便拿。" },
    { place: "quarry", kind: "item", title: "碎石坑的夹层", text: "石坑里露出的一层夹着些亮的东西，敲下来几块。" },
    { place: "fountain", kind: "sight", title: "井边的晚饭", text: "天快黑的时候全城都在井台附近做饭，香味一层盖一层。" },
    { place: "inn", kind: "sight", title: "船夫的歌", text: "旅社楼下有人拍着桌子唱拉纤的调子，跑调跑得很齐心。" },
    { place: "school", kind: "sight", title: "记船籍的日子", text: "镇公所门口排着队，每个人手里都捏着一张潮了的纸。" },
  ],
  amberhold2: [
    { place: "market", kind: "item", title: "铁砧响两下", text: "摊主敲了两下铁砧，算是便宜了她两成，又塞了一把碎料。" },
    { place: "alchemy", kind: "item", title: "炉膛的积灰", text: "清炉膛清出来的灰，颜色有点怪，她伸手接了一捧。" },
    { place: "harbor", kind: "item", title: "旧矿道的碎屑", text: "早废弃的那段矿道里，木支架下积着薄薄一层矿屑。" },
    { place: "guild", kind: "item", title: "剥落的样石", text: "公告板底下堆着承包商丢掉的样石，没人要。" },
    { place: "rails", kind: "item", title: "矿车颠下来的", text: "一车矿石滑过窄轨，颠下来几块滚到脚边。" },
    { place: "fountain", kind: "sight", title: "熔池的光", text: "傍晚熔池最亮，把整片洞壁照成橘红色，铁匠们靠着墙歇一口气。" },
    { place: "inn", kind: "sight", title: "擦不干净的杯子", text: "旅社的杯子永远有一层铁腥味，老板说这里的水就这样。" },
    { place: "school", kind: "sight", title: "看火色", text: "学徒们围着炉口练眼力，先生一开口整屋子人都屏住气。" },
  ],
  deercreek: [
    { place: "market", kind: "item", title: "篮子里递过来的", text: "隔着绳桥用篮子传东西，多传了一样过来，她没收回去。" },
    { place: "roots", kind: "item", title: "树根缝里", text: "斜坡上的树根拱起来，缝里积着落叶和菌子，翻一翻就有。" },
    { place: "harbor", kind: "item", title: "藤桥缺板下", text: "藤桥中间缺了两块板，下面正对着一条走过的兽径。" },
    { place: "guild", kind: "item", title: "枝上掉落", text: "公会的木屋在风里轻轻弹，架子上的东西掉下来几样。" },
    { place: "alchemy", kind: "item", title: "树胶的味道", text: "树洞工房里熏久了的树胶，刮下来一块还有用处。" },
    { place: "fountain", kind: "sight", title: "根部的溪", text: "石缝里渗下的水汇成一条小沟，绕着走一圈刚好一圈水声。" },
    { place: "inn", kind: "sight", title: "会晃的房间", text: "夜里风一吹整间屋子轻轻晃，住客们说这才是睡得着的原因。" },
    { place: "port", kind: "sight", title: "吊篮一趟", text: "吊篮往上走，一整个山谷慢慢从脚底下摊开。" },
  ],
};
// 2026-12-25：13 座新城的每日随机事件池
Object.assign(EVENT_POOLS, NEW_EVENT_POOLS);

// 事件奖励：按日期稳定地从当天地点的常见素材里挑两样。
// 后面几项是限量素材（采集地采不到），只从城里这些事件里漏出来。
const EVENT_LOOT_BY_CITY = {
  salin: {
    market: ["apple1", "grape1", "berry1", "orange1", "peach2", "melon2", "royaljelly2", "glass3"],
    harbor: ["fish1", "shell1", "salt1", "crab2", "eel1", "coral2", "deepcoral3", "glass3"],
    craft: ["scrap1", "ore2", "wood2", "stone3", "branch1", "starstone3", "moonstone3"],
    library: ["pow2", "ink1", "resin2", "feather2", "bloodink3", "silk3"],
    school: ["cap1", "glow2", "crystal1", "gem2", "essence3", "plume2"],
    island: ["shell2", "salt2", "fish3", "glass2", "deepcoral3", "dragonsaliva3"],
    // 用户 m15041「萨林的旅馆不需要，因为已经有工房据点了」：
    // 萨林不再有旅社设施，这条 inn 掉落表跟着删掉（留着会成孤儿键）。
  },
  // 用户 m03131：「每个城市的委托是独立的，每天也不一样（按照城市附近特产）」
  frostgate: {
    market: ["salt1", "salt2", "stone1", "ore2", "ore4", "gem2", "crystal1", "hide1"],
    guild: ["scrap1", "wood1", "stone1", "ore2", "fire3", "fang1"],
    alchemy: ["fire3", "obs3", "moon2", "moss2", "ore2", "clay1"],
    harbor: ["salt1", "water2", "stone1", "crystal1", "water1"],
    inn: ["wood1", "leaf1", "grain1"],
  },
  mirror: {
    market: ["fish1", "shell1", "reed1", "eel1", "fish3", "berry1"],
    harbor: ["fish1", "shell2", "water2", "coral2", "moon2", "shell1"],
    guild: ["fish1", "reed1", "shell3", "glass2", "water1"],
    alchemy: ["water2", "glass2", "moon2", "dew2", "clay1"],
    school: ["ink1", "pow2", "moon2", "glass2"],
    inn: ["wood1", "leaf1", "grain1"],
  },
  hollow: {
    market: ["apple1", "berry1", "grape1", "peach2", "melon2", "grain1", "egg1"],
    guild: ["wood1", "leaf1", "egg1"],
    alchemy: ["scrap1", "ore2", "stone1", "wood2"],
    harbor: ["grain1", "leaf1", "reed1", "berry1"],
    inn: ["grain1", "egg1", "flower1", "nut1"],
    // 用户 m15041：翠谷村的公会入口挪到「公告板」，掉落表与村公所同源。
    notice: ["wood1", "leaf1", "egg1"],
  },
  redcliff: {
    market: ["fish1", "shell1", "salt1", "crab2", "fish3", "reed1"],
    guild: ["ore2", "ore4", "scrap1", "stone1", "gem2", "clay1"],
    alchemy: ["fire3", "obs3", "ore4", "scrap1", "ash1"],
    harbor: ["ore2", "stone1", "salt2", "crystal1", "ore4"],
    fountain: ["clay1", "stone1", "water2", "sand1"],
    inn: ["wood1", "leaf1", "grain1"],
  },
  // 新三城（m04249）：不补这表，事件奖励会套用萨林的掉落（会掉出内地根本没有的海货）。
  mosstone: {
    market: ["fish1", "berry1", "apple1", "reed1", "melon2"],
    harbor: ["fish1", "shell1", "reed1", "water2", "crab2"],
    port: ["fish1", "shell2", "water2", "coral2"],
    alchemy: ["stone1", "clay1", "wood1", "scrap1"],
    quarry: ["stone1", "stone3", "ore2", "sand1", "crystal1"],
    fountain: ["water1", "water2", "clay1"],
    inn: ["wood1", "leaf1", "grain1"],
    school: ["ink1", "pow2"],
  },
  amberhold2: {
    market: ["scrap1", "ore2", "stone1", "fire3", "clay1"],
    alchemy: ["fire3", "obs3", "ore4", "ash1", "scrap1"],
    harbor: ["ore2", "stone1", "crystal1", "ore4"],
    guild: ["scrap1", "ore2", "gem2", "fire3"],
    rails: ["ore4", "gem2", "obs3", "crystal1"],
    fountain: ["clay1", "stone1", "fire3"],
    inn: ["wood1", "grain1", "leaf1"],
    school: ["pow2", "ink1", "crystal1"],
  },
  deercreek: {
    market: ["wood1", "leaf1", "nut1", "berry1", "apple1"],
    roots: ["cap2", "moss2", "wood2", "glow2", "herb2"],
    harbor: ["tail1", "hide1", "fang1", "meat2", "feather1"],
    guild: ["wood1", "leaf1", "egg1", "berry2"],
    alchemy: ["resin2", "bark2", "glow3", "herb3"],
    fountain: ["water1", "water2", "moss2"],
    inn: ["wood1", "leaf1", "grain1"],
    school: ["ink1", "pow2"],
  },
};
// 2026-12-25：13 座新城的随机事件掉落表（按本城特产）
Object.assign(EVENT_LOOT_BY_CITY, NEW_EVENT_LOOT);

/**
 * 素材 id → 哪些城的随机事件能掉它（只算玩家真走得到的地点）。
 *
 * 2026-12-09 用户 m110459 第 4 条「还有什么说明漏加了」：
 * 素材详情卡有 11 种料显示不出「获取方式」—— 因为 sources.mjs 的五条渠道
 * （采集/打怪/后院/鱼池/商店）都没覆盖到它们。其中黑曜石、秘银其实有正经出处：
 * 就是上面 EVENT_LOOT_BY_CITY 里那几条（表头注释写着「后面几项是限量素材
 * （采集地采不到），只从城里这些事件里漏出来」）。所以这里把事件表反过来查，
 * 让详情卡能直接点名「去铁石城的环炉工坊碰一碰」，而不是一句笼统的「偶尔会有」。
 *
 * 判据与 cityEventsFor 完全一致：走不到的地点（enter 不是 workshop/guild/inn 的）
 * 不算 —— 那种事件在详情页只有灰按钮，写上去等于骗人。
 */
export function eventSourcesFor(materialId) {
  const out = [];
  for (const [cityId, table] of Object.entries(EVENT_LOOT_BY_CITY)) {
    for (const [placeId, loot] of Object.entries(table)) {
      if (!Array.isArray(loot) || !loot.includes(materialId)) continue;
      const place = cityPlaceOf(cityId, placeId);
      if (!place) continue;
      if (place.enter && !REACHABLE_ENTER.has(place.enter)) continue;
      out.push({
        city: cityId,
        cityLabel: (CITIES[cityId] && CITIES[cityId].name) || cityId,
        place: placeId,
        placeLabel: place.label,
      });
    }
  }
  return out;
}

/** 今日事件（按城市 + 日期稳定）。旧接口，返回当天第一桩，保留给外部引用。 */
export function cityEventFor(day, cityId = "salin") {
  return cityEventsFor(day, cityId)[0];
}

function decorateEvent(ev, day, cityId) {
  const place = cityPlaceOf(cityId, ev.place);
  return {
    ...ev,
    day,
    city: cityId,
    placeId: ev.place,
    placeLabel: place ? place.label : ev.place,
    items: ev.kind === "item" ? eventItemsForPlace(day, cityId, ev.place) : [],
  };
}

/**
 * 今天的全部事件（用户 m19856 原话：「随机事件多加点一天2-3个」）。
 * 同一天同一座城稳定地发生 2~3 桩事，且尽量落在不同地点 —— 同一处不叠两个，
 * 否则一个角标背后塞两件事，玩家一次只能领一件，另一件就永远看不见了。
 */
export function cityEventsFor(day, cityId = "salin") {
  const pool = (EVENT_POOLS[cityId] || EVENT_POOLS.salin).filter((ev) => eventPlaceReachable(ev, cityId));
  const want = 2 + (hashNum(cityId + ":evn:" + day) % 2); // 2 或 3 桩
  const order = pool
    .map((ev, i) => ({ ev, k: hashNum(cityId + ":order:" + day + ":" + i) }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.ev);
  const picked = [];
  const used = new Set();
  for (const ev of order) {
    if (picked.length >= want) break;
    if (used.has(ev.place)) continue;
    used.add(ev.place);
    picked.push(decorateEvent(ev, day, cityId));
  }
  return picked;
}

/**
 * 事件所在的地点玩家到底能不能走到（用户 m19856 的连带问题）。
 * `enter` 指向的场景必须是前端真有的那三种（workshop/guild/inn），否则详情页给的是
 * 灰按钮「此区域尚未开放」，事件永远领不到。每城那个 `port`（空港/码头）
 * 就是这种情况 —— 直接把它的事件从池子里剔掉，而不是让它白占一个位置。
 */
const REACHABLE_ENTER = new Set(["workshop", "guild", "inn"]);
function eventPlaceReachable(ev, cityId) {
  const place = cityPlaceOf(cityId, ev.place);
  if (!place) return false;
  if (!place.enter) return true;
  return REACHABLE_ENTER.has(place.enter);
}

function eventItemsForPlace(day, cityId = "salin", placeId = "market") {
  const loot = (EVENT_LOOT_BY_CITY[cityId] || EVENT_LOOT_BY_CITY.salin)[placeId] || ["apple1"];
  const a = loot[hashNum(day + ":a:" + placeId) % loot.length];
  let b = loot[hashNum(day + ":b:" + placeId) % loot.length];
  if (loot.length > 1 && b === a) b = loot[(loot.indexOf(a) + 1) % loot.length];
  return [
    { id: a, count: 1 },
    { id: b, count: 1 },
  ];
}

/**
 * 随机事件「可以获取高一级的物品」（用户 m02685 原话）。
 * 用户说的「高一级」= 高一阶（阶位那一层，不是等级数字），所以这里按玩家炼金阶位
 * 从当城的 EVENT_LOOT 里挑一件「tier 恰好比手上能采的高一阶」的料塞进去。
 * 只对「物品类事件」生效；池子里没有更高一阶的就原样返回。
 */
export function eventItemsFor(day, playerTier = 1, cityId = "salin", placeId = null) {
  const pid = placeId || (cityEventsFor(day, cityId)[0] || {}).placeId || "market";
  const items = eventItemsForPlace(day, cityId, pid);
  const loot = (EVENT_LOOT_BY_CITY[cityId] || EVENT_LOOT_BY_CITY.salin)[pid] || [];
  const want = Math.min(MAX_TIER, playerTier + 1);
  const better = loot.filter((id) => {
    const m = material(id);
    return m && m[2] === want;
  });
  if (!better.length) return items;
  const pick = better[hashNum("up:" + cityId + ":" + day + ":" + pid) % better.length];
  if (items.some((x) => x.id === pick)) return items;
  // 顶掉第二件（第一件是常规产出，保住）
  return [items[0], { id: pick, count: 1 }];
}
