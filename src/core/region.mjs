// 区域大地图（用户 m10638 第 8 条提出，2026-11-09 m03197 第 7 条改成三层）：
// 「多分几个国家，原来是一个色块一个国家的，不要定死，图上有写国家名称和首都或重要城市名称」。
//
// 三层结构：
//   世界（NATIONS 全景）→ 国家 → 城市 → 城市周边的探索点
// 出城面板默认停在「当前城市周边」，另外两颗按钮切到「国家地图」「世界地图」。
//
// 底图是水彩绘本风的奇幻世界地图（2026-11-09 重画，与客厅/工房/后院同一套配色）
// → game/public/assets/world-map.webp
// x/y 是**百分比坐标**，对应 1600×867。
//
// 底图上的天然地形（划国界的依据，不是凭空分的）：
//   · 西北一整条紫白雪山脊 —— 霜脊山脉
//   · 中部一大块淡黄草地大陆，海岸线上有白色城堡港口 —— 托里斯汀王国（萨林）
//   · 东侧紫黑色活火山 + 熔岩 —— 焰心帝国
//   · 东南紫黑火山的余脉往南 —— 奥瑞旧邦（已亡，只剩沉塔）
//   · 海中央的绿苔小岛 + 一直亮着的灯 —— 孤灯群岛
//
// kind：
//   city   城市（点进去是萨林城地图，别的城暂时只有说明）
//   wild   能去的野外采集点（对应 places.mjs 的 id，点了走原来的详情面板）
//   locked 以后才开放的地点（只给说明，去不了）

export const REGION = {
  name: "艾尔达大陆",
  // 用户 m754：「国家地图先改成《南方海角》，世界地图不要了」——
  // 世界地图那层撤掉了，国家全境这一层从此就叫「南方海角」，页签第一个位置留给它。
  cape: "南方海角",
  desc: "萨林所在的世界。以萨林为中心，往外是越来越远、也越来越危险的地方；更远处的雪山、湖、群岛和遗迹，眼下还去不了。",
};

const OPENED = new Set([
  "frostridge",
  "mirrorlake",
  "sunkentower",
  "greenhollow",
  "barn",
  "redcliff",
  // 每座城的近郊（用户 m03131）：据点化之后，换到哪个城都得有近处能走。
  "pinefoot",
  "lakeshore",
  "cliffbeach",
  "lighthouse",
  "icespring",
  "kassnow",
  "redridge",
  "dragonsleep",
  "foothill",
  "scree",
  "oldwall",
  "moonforest",
  "moundmirror",
  "fishspot",
  "shallowbank",
  "jadeforest",
  "reedmarsh",
  "mysticmine",
  "abandonmine",
  "highforest",
  "silverbeach",
  "oldlight",
  // 用户 m04249 新加的三城各自的近郊（2026-11-13）。
  "mosstonelake",
  "mosstonepier",
  "mosstonetrail",
  "mosstonestone",
  "ambermine",
  "amberlumber",
  "ambersnow",
  "amberpeak",
  "deercreekbridge",
  "deercreekmush",
  "deercreeklog",
  "deercreektrail",
  "deercreekcreek",
  // 2026-11-14 用户在采集点编辑器里新摆的 5 个点（草稿 id 原为 spot1/spot2）。
  "mosstoneswamp",
  "mosstonebackwoods",
  "amberbackhill",
  "deercreekferry",
  "deercreekgreatwood",
  // 2026-11-16 新增五/六阶采集点（13 个，接在兽与兽王之间那一层）。
  "eldergrove",
  "worldroot",
  "magmaforge",
  "emberdeep",
  "cinderrift",
  "glacierheart",
  "starfallcrater",
  "dragonspire",
  "starlitmire",
  "mirrorabyss",
  "hollowdeep",
  "abyssgate",
  "voidloom",
  "frostaltar",
  "embercave",
  "moonshrine",
  "reedmaze",
]);

// 国家地图（用户 m09088「国家重新画不要偷懒，这个只是萨林城附近……你目前只画一个
// 托里斯汀就行了，世界地图不急」）：
// 「当前城市周边」那张底图只有萨林一小块（参考图里红框那么大），国家这一层得单独
// 画一张托里斯汀全境。底图是豆包重绘的水彩绘本风，1600×900：
//   北缘紫白雪山 / 中央偏西大湖 / 西南赭红断崖 / 东南角海港城（萨林）/ 东侧农田丘陵
// 每座城因此有两套坐标：x/y 给世界地图（小比例），nx/ny 给国家地图（这张大图）。
// 2026-11-14 用户 m01205 拍板 B：马纳利亚与浮空群岛也按一等国家做，各自一张全境底图
// （nation-manalia.webp / nation-skyisle.webp，同为 1600×900）。
export const NATION_MAP = {
  tristain: { image: "/assets/nation-tristain.webp", w: 1600, h: 900 },
  manalia: { image: "/assets/nation-manalia.webp", w: 1600, h: 900 },
  skyisle: { image: "/assets/nation-skyisle.webp", w: 1600, h: 900 },
};

// 飞空艇（用户 m01205）：「切换只有在飞空艇进行切换，限制必须在有飞空艇的城市才能
// 使用，如果在别的城市就不能使用，另外飞空艇也要有飞行时间」。
// 已开放：world.mjs 的 travel_city 接受 { airship: true }，码头入口也使用同一份配置。
// 2026-11-29 用户 m03102：飞空艇部件（八件套）已做成 M 版四阶配方，
// 集齐后航程减半 —— 判定在 workshop.mjs 的 hasOwnAirship()，图纸走任务链 airship。
export const AIRSHIP = {
  // 用户 m04420 第 3 条：「切换区域可以放到飞空艇那去」。
  // 区域页原来那两排页签（国家一排、城一排）已经整排删掉，换城这件事只剩
  // 「城里那个 port 设施 → 码头面板」这一条路，所以飞空艇必须开通，
  // 否则八座城之间就只能走路/雇马车，页签删掉等于把远路也堵了。
  enabled: true,
  label: "飞空艇",
  // 浮空群岛之间的飞行时间（比马车慢得多：要等班次、要爬升）
  ms: 90 * 60000,
  note: "有码头的城市可以搭乘飞空艇，航程需要 90 分钟。", 
};

// ── 国家 → 城市 → 探索点 ──────────────────────────────
// 每个城市下面挂着自己的探索点（NEAR/FAR 里的 id），探索点的地形类型必须符合所在区域
// （内陆不靠海、雪线不出鱼、火山不带草），这是用户 m01796 明确要求的。
export const NATIONS = [
  {
    id: "tristain",
    label: "托里斯汀王国",
    capital: "萨林",
    x: 30,
    y: 26,
    desc: "整块西北大陆，以太湖与港口立国。萨林是王都，也是这片大陆唯一能停大船的地方。",
    cities: [
      {
        id: "salin",
        label: "萨林",
        x: 30,
        y: 29,
        nx: 75,
        ny: 77,
        // 用户 m04420 第 3 条：八座真能去的城都给了飞空艇码头。
        // 城里对应的设施分别是 萨林「飞空艇空港」/ 霜脊关「训练场（缆车）」/
        // 月镜镇「湖码头」/ 翠谷村「水车磨房」/ 赤崖港「海边绞盘」/
        // 苔石镇「石阶码头」/ 铁石城「地底通道」/ 巨木城「吊篮渡口」——
        // 文案原本就写着「要出城，这是最近的一条路」，接飞空艇不觉突兀。
        airship: true,
        desc: "沿海的港口城市，王都。这一带的人要去远处，都得先回萨林补给一趟。",
      },
      {
        id: "frostgate",
        label: "霜脊关",
        x: 44,
        y: 12,
        // nx/ny 是用户在区域编辑器里重新摆过的位置（m04249），以草稿为准。
        nx: 44.2,
        ny: 31.9,
        airship: true, // 训练场那条缆车（用户 m04420 第 3 条）
        desc: "雪山隘口上的关卡，只有一条道能过。关上常驻着一小队守军。",
      },
      {
        id: "mirror",
        label: "月镜镇",
        x: 21,
        y: 30,
        nx: 48,
        ny: 52,
        airship: true, // 湖码头（用户 m04420 第 3 条）
        desc: "围着湖边的一圈石屋，靠打鱼和煮盐过日子。湖心那东西没人敢提。",
      },
      {
        id: "hollow",
        label: "翠谷村",
        x: 15,
        y: 45,
        nx: 85.6,
        ny: 62.4,
        airship: true, // 水车磨房（用户 m04420 第 3 条）
        desc: "谷底的小村子，屋顶都盖着草。这里的草药长得比别处好。",
      },
      {
        id: "redcliff",
        label: "赤崖港",
        x: 11,
        y: 57,
        nx: 36,
        ny: 84,
        airship: true, // 海边绞盘（用户 m04420 第 3 条）
        desc: "建在红色断崖下的渔港，潮水一退就露出一排旧铁环。",
      },
      // ── 用户 m04249 在区域编辑器里新加的三城 ──
      // nx/ny 直接取他摆的百分比（region-drafts.json），别自己另标一遍。
      {
        id: "mosstone",
        label: "苔石镇",
        x: 53,
        y: 47,
        nx: 53.2,
        ny: 47.1,
        airship: true, // 石阶码头（用户 m04420 第 3 条）
        desc: "靠湖的小镇，码头是石阶一直下到水里。晴天能从街口看见远处的雪山。",
      },
      {
        id: "amberhold2",
        label: "铁石城",
        x: 34,
        y: 27,
        nx: 33.9,
        ny: 27.4,
        airship: true, // 地底通道（用户 m04420 第 3 条）
        desc: "矿工把整座山体挖空的工匠城，正中是一口岩浆池，门外却是雪山。",
      },
      {
        id: "deercreek",
        label: "巨木城",
        x: 81,
        y: 49,
        nx: 81,
        ny: 49.3,
        airship: true, // 吊篮渡口（用户 m04420 第 3 条）
        desc: "建在群山里的城，一半的屋子架在巨木的树干和粗枝上。",
      },
    ],
  },
  {
    id: "ember",
    label: "焰心帝国",
    capital: "焰心城",
    x: 76,
    y: 34,
    desc: "东边那座一直在烧的火山周围，土地是灰的，人是硬的。他们的铁匠全大陆最好。",
    cities: [
      {
        id: "emberhold",
        label: "焰心城",
        x: 72,
        y: 40,
        desc: "绕着火山口建的城，屋顶铺着黑石。夜里不用点灯，山自己在发光。",
      },
      {
        id: "violet",
        label: "紫沙镇",
        // 和「紫沙丘」采集点几乎在同一个位置，世界地图上两个标签会挤在一起，
        // 所以镇子往北挪一点（沙丘北缘的商队歇脚处），两地标签就分得开。
        x: 80,
        y: 24,
        desc: "紫沙丘边上的商队歇脚处，风向一变就得重新认路。",
      },
    ],
  },
  {
    id: "aure",
    label: "奥瑞旧邦",
    capital: "沉塔城",
    x: 84,
    y: 62,
    desc: "已经亡了的古国，只剩下一座大半埋进地里的石塔。刻在塔上的字现在没人认得。",
    cities: [
      {
        id: "sunkentower",
        label: "沉塔城",
        x: 84,
        y: 68,
        desc: "旧邦的都城，如今只剩塔尖露在土外面。塔门是关着的。",
      },
    ],
  },
  {
    id: "isles",
    label: "孤灯群岛",
    capital: "灯港",
    // 国家名往上抬到 y=15：这个国家的点就在 22 附近，名字挂在 22 会和下面
    // 焰心帝国的名字只差半个字高，视觉上糊成一片。
    x: 66,
    y: 15,
    desc: "散在海上的十几座小岛，每座岛上都立着一盏一直亮着的灯。没人知道谁在点。",
    cities: [
      {
        id: "lamp",
        label: "灯港",
        x: 65,
        y: 24,
        desc: "群岛里唯一有码头的那座岛，船靠上去先看到一排灯。",
      },
    ],
  },
  // ── 用户 m01205 拍板 B：下面两国与托里斯汀平级，各有一张全境底图 ──
  // 用户同轮说「目前就是填空，飞空艇暂时不开放，先把区域编辑加上有空我再编辑」
  // ⇒ 这里只放都城当锚点，周围的城镇与采集点等他自己在区域编辑器里摆。
  {
    id: "manalia",
    label: "马纳利亚",
    capital: "马纳利亚学园城",
    // 世界坐标：霜脊关（44,12）翻过北面那片山之后的平原
    x: 46,
    y: 4,
    desc: "霜脊山北面翻过去的那片平原与丘陵。一座整个就是学校的魔法都市立在湖边，四周散着一圈城镇，再往外是望不到边的魔法森林。",
    cities: [
      {
        id: "manaliaacad",
        label: "马纳利亚学园城",
        // 世界坐标压在霜脊山北面；nx/ny 是 nation-manalia.webp 上的百分比（湖东岸）
        x: 46,
        y: 5,
        nx: 52,
        ny: 54,
        airship: true,
        desc: "整个学园就是一座城：塔楼、回廊、宿舍和讲堂连成一片，湖面就在墙根底下。街上走的多半是学生。",
      },
    ],
  },
  {
    id: "skyisle",
    label: "浮空群岛",
    capital: "云港",
    // 世界坐标铺在东南那片空域（海面之上，不在任何一块陆地上）
    x: 84,
    y: 78,
    desc: "三块大的浮空大陆和一整片碎岛，山脉、瀑布、森林挂在云上。人来人往全靠飞空艇，魔导机械比哪儿都多。",
    cities: [
      {
        id: "skyport",
        label: "云港",
        // nx/ny 对 nation-skyisle.webp：中间那块主岛的西侧平台
        x: 84,
        y: 78,
        nx: 46,
        ny: 50,
        airship: true,
        desc: "浮空群岛里最大的空港，栈台一层层悬在云上，铁壳飞空艇在这里系缆、上货、加水。",
      },
    ],
  },
];

// 萨林城与周边（9 个采集点，都是当天能来回的范围）。
// 坐标是照着重画后的底图量的：萨林是北边那块淡黄大陆上的白色城堡，采集点铺在
// 同一块大陆的四周与南边的绿色小岛、西边的鲸鱼海湾一带。
// labelTop=true 的标签画在点上方 —— 相邻两个点靠得近时靠这个错开，否则两行字会叠在一起。
const NEAR = [
  { id: "meadow", label: "附近森林", x: 12, y: 34 },
  { id: "forest", label: "低语森林", x: 14, y: 49 },
  { id: "backhill", label: "后山", x: 26, y: 16 },
  { id: "starshore", label: "星落滩", x: 37, y: 35 },
  { id: "spring", label: "回声泉眼", x: 14, y: 20 },
  { id: "goblin", label: "哥布林洞穴", x: 32, y: 60, labelTop: true },
  { id: "ruins", label: "石阶遗迹", x: 44, y: 27, labelTop: true },
  { id: "dungeon", label: "地下城", x: 33, y: 45 },
  { id: "island", label: "对岸小岛", x: 31, y: 69 },
];

// 远处的点：归属到各自的国家/城市；已经开放的那三个（用户 m14499 第 5 条 A）能去，
// 其余仍是 locked，点开只有一句说明。
const FAR = [
  {
    id: "frostridge",
    label: "霜脊山",
    x: 42,
    y: 11.5,
    nation: "tristain",
    city: "frostgate",
    desc: "一整条压着白雪的山脊，山腰有旧矿道。据说再往里走能听见石头在响。",
  },
  {
    id: "mirrorlake",
    label: "月镜湖",
    x: 21,
    y: 30,
    nation: "tristain",
    city: "mirror",
    desc: "水面静得像一块玻璃，夜里能照出一个月亮。湖边没人住，只有一间塌了一半的渔屋。",
  },
  {
    id: "greenhollow",
    label: "翠谷",
    x: 15,
    y: 45,
    nation: "tristain",
    city: "hollow",
    desc: "终年绿着的谷地，草长得比人高。风一过就是一层层的浪。",
  },
  {
    // 2026-11-11 拍板 23A：翠谷村的第二个近郊采集点（打谷场）。
    id: "barn",
    label: "打谷场",
    x: 18,
    y: 41,
    nation: "tristain",
    city: "hollow",
    desc: "村口压平的一块空地，石碾子搁在边上。打完的谷子摊开晒，风一过就扬起一层糠。",
  },
  {
    id: "redcliff",
    label: "赤岩崖",
    x: 11.5,
    y: 57,
    nation: "tristain",
    city: "redcliff",
    desc: "红色的断崖直插进海里，崖壁上钉着一圈看不清年头的铁环，像是有人在那上面系过船。",
  },
  {
    id: "emberplain",
    label: "灰烬平原",
    x: 72,
    y: 40,
    nation: "ember",
    city: "emberhold",
    desc: "地面是灰的，踩上去很轻。偶尔能从土里翻出还温着的东西。",
  },
  {
    id: "violetdunes",
    label: "紫沙丘",
    x: 80.5,
    y: 29.5,
    nation: "ember",
    city: "violet",
    desc: "沙子是淡紫色的，风吹起来像雾。方向在这里不太靠得住。",
  },
  {
    id: "oldisle",
    label: "孤灯群岛",
    x: 65.5,
    y: 25,
    nation: "isles",
    city: "lamp",
    desc: "散在海上的十几座小岛，每座岛上都立着一盏一直亮着的灯。没人知道谁在点。",
  },
  {
    id: "sunkentower",
    label: "沉塔遗迹",
    x: 84,
    y: 68,
    nation: "aure",
    city: "sunkentower",
    desc: "大半截埋进地里的石塔，露在外面的部分刻满看不懂的字。塔门是关着的。",
  },
  // ── 每座城的「近郊」（用户 m03131）──
  // 一个据点只有一个远去点太单薄，而且新据点刚开时她连一件像样的料都摸不到。
  // 这三个都是走两步就到的一阶点，专门给「换了据点也得有活干」用。
  {
    id: "pinefoot",
    label: "关下松林",
    x: 47,
    y: 8,
    nation: "tristain",
    city: "frostgate",
    desc: "要塞脚下那片松林，雪化得比山上早。林子里有踩出来的小路，走半个时辰就有一片背风的空地。",
  },
  {
    id: "lakeshore",
    label: "湖畔芦荡",
    x: 30,
    y: 24,
    nation: "tristain",
    city: "mirror",
    desc: "月镜镇这一侧的湖边，芦苇长到腰高。清早能看见鱼在水草间翻身。",
  },
  {
    id: "cliffbeach",
    label: "崖下滩",
    x: 7,
    y: 63,
    nation: "tristain",
    city: "redcliff",
    desc: "赤崖底下那一小片沙滩，涨潮时被水盖住一半。海把矿渣磨成细沙，一脚踩下去沙沙响。",
  },
  {
    id: "lighthouse",
    label: "海岸灯塔",
    x: 40,
    y: 44,
    nation: "tristain",
    city: "salin",
    desc: "萨林城西那座没人点灯的老灯塔，塔下礁石间积着一汪汪水，退潮后能摸出盐和贝壳。",
  },
  {
    id: "icespring",
    label: "山脚冰泉",
    x: 45,
    y: 15,
    nation: "tristain",
    city: "frostgate",
    desc: "霜脊山脚一眼没冻住的泉，水面浮着薄冰，泉底沉着透明的冰棱。",
  },
  {
    id: "kassnow",
    label: "卡斯雪山",
    x: 39,
    y: 6,
    nation: "tristain",
    city: "frostgate",
    desc: "比霜脊山更高更冷的那座，冰层里冻着巨大的骨头。",
  },
  {
    id: "redridge",
    label: "赤脊高地",
    x: 50,
    y: 12,
    nation: "tristain",
    city: "frostgate",
    desc: "要塞东边那道红褐色山脊，风大得站不稳，兽骨和旧角散在石头缝里。",
  },
  {
    id: "dragonsleep",
    label: "龙眠雪山",
    x: 41,
    y: 3,
    nation: "tristain",
    city: "frostgate",
    desc: "传说有条龙在这儿睡着了就没再醒，整条山谷都是它的骨节。",
  },
  {
    id: "foothill",
    label: "附近丘陵",
    x: 48,
    y: 16,
    nation: "tristain",
    city: "frostgate",
    desc: "出关墙往南走半个时辰，地势就缓下来了，草枯黄，石头缝里塞着旧铁片和鸟窝。",
  },
  {
    id: "scree",
    label: "碎石斜坡",
    x: 44,
    y: 19,
    nation: "tristain",
    city: "frostgate",
    desc: "一整面滑不动的碎石坡，石头缝里泛着硫磺的黄。",
  },
  {
    id: "oldwall",
    label: "废弃城墙",
    x: 17,
    y: 27,
    nation: "tristain",
    city: "mirror",
    desc: "月镜镇外头那道断了的旧城墙，砖缝里全是草。",
  },
  {
    id: "moonforest",
    label: "月亮森林",
    x: 26,
    y: 20,
    nation: "tristain",
    city: "mirror",
    desc: "湖西边那片林子，白天也暗得像傍晚，树皮银白，夜里会自己发光。",
  },
  {
    id: "moundmirror",
    label: "附近丘陵",
    x: 24,
    y: 34,
    nation: "tristain",
    city: "mirror",
    desc: "镇子南边那几座圆滚滚的小山包，坡上野果树长得没规矩。",
  },
  {
    id: "fishspot",
    label: "湖边钓点",
    x: 28,
    y: 29,
    nation: "tristain",
    city: "mirror",
    desc: "湖边一段伸进水里的旧木台，没人管，但结实。",
  },
  {
    id: "shallowbank",
    label: "河岸浅滩",
    x: 20,
    y: 47,
    nation: "tristain",
    city: "hollow",
    desc: "翠谷东边那条河的浅滩，水只到脚踝，鱼藏在柳树根底下。",
  },
  {
    id: "jadeforest",
    label: "翡翠森林",
    x: 13,
    y: 38,
    nation: "tristain",
    city: "hollow",
    desc: "村子北边那片老林子，绿得发黑，苔藓厚得踩上去没声音。",
  },
  {
    id: "reedmarsh",
    label: "芦苇沼泽",
    x: 19,
    y: 51,
    nation: "tristain",
    city: "hollow",
    desc: "翠谷西南的芦苇荡，水是黑的，芦苇比人高。",
  },
  {
    id: "mysticmine",
    label: "神秘矿洞",
    x: 13,
    y: 53,
    nation: "tristain",
    city: "redcliff",
    desc: "赤岩崖下那个没人敢进的洞，岩壁上的红纹自己会亮。",
  },
  {
    id: "abandonmine",
    label: "废弃矿洞",
    x: 8,
    y: 53,
    nation: "tristain",
    city: "redcliff",
    desc: "矿脉挖空之后就被扔下的坑道，木支架歪着，铁轨锈成一条褐线。",
  },
  {
    id: "highforest",
    label: "高地森林",
    x: 5,
    y: 50,
    nation: "tristain",
    city: "redcliff",
    desc: "赤岩崖顶上那片林子，树都长在红石头缝里，被海风吹得往一边歪。",
  },
  {
    id: "silverbeach",
    label: "银沙海滩",
    x: 16,
    y: 62,
    nation: "tristain",
    city: "redcliff",
    desc: "港口东边那片沙子颜色发白的滩，退潮之后能走出很远。",
  },
  {
    id: "oldlight",
    label: "老旧灯塔",
    x: 3,
    y: 57,
    nation: "tristain",
    city: "redcliff",
    desc: "赤崖港北边那座废弃的小灯塔，楼梯塌了一半，墙角长满菌子和苔。",
  },
  // ── 用户 m04249 新加的三城，各自的近郊（2026-11-13）──
  // 坐标是照新画的三张「城外这一带」底图逐张量的；x/y 这里给的是世界地图的小比例，
  // 真正摆点用的是下面 AREA_MAPS 里那套百分比。
  {
    id: "mosstonelake",
    label: "苔石浅滩",
    x: 53,
    y: 44,
    nation: "tristain",
    city: "mosstone",
    desc: "镇子西边的浅滩，石头被水磨得溜圆，上面一层绿苔。水只到小腿，光脚下去能摸到贝壳。",
  },
  {
    id: "mosstonepier",
    label: "湖口木桩",
    x: 53,
    y: 50,
    nation: "tristain",
    city: "mosstone",
    labelTop: true,
    desc: "码头尽头那几根泡得发黑的木桩，鱼喜欢聚在桩子背阴的一侧。",
  },
  {
    id: "mosstonetrail",
    label: "北岭小径",
    x: 57,
    y: 41,
    nation: "tristain",
    city: "mosstone",
    desc: "镇子北面那条上山的土路，两边是半塌的矮石墙，走得越往上树越密。",
  },
  {
    id: "mosstonestone",
    label: "魔导矿区",
    x: 58,
    y: 45,
    nation: "tristain",
    city: "mosstone",
    labelTop: true,
    desc: "镇外那片被挖了半边的碎石坑，堆着几块谁也搬不动的大石，石层里夹着碎晶。",
  },
  {
    id: "ambermine",
    label: "旧矿道口 (西)",
    x: 33,
    y: 31,
    nation: "tristain",
    city: "amberhold2",
    desc: "钢门西侧那段早就不再出矿的旧道，木支架还立着，往里走十几步热气就从石缝里透出来。",
  },
  {
    id: "amberlumber",
    label: "门外料场",
    x: 37,
    y: 33,
    nation: "tristain",
    city: "amberhold2",
    labelTop: true,
    desc: "钢门外的一小片料场，堆着没来得及搬进去的木料和板材，雪落在木堆顶上积成一层白。",
  },
  {
    id: "ambersnow",
    label: "旧矿道口 (东)",
    x: 38,
    y: 35,
    nation: "tristain",
    city: "amberhold2",
    desc: "钢门外那条往下的雪道，雪被踩得结实，路边露出来的黑岩里夹着晶脉。",
  },
  {
    id: "amberpeak",
    label: "顶部雪峰",
    x: 31,
    y: 22,
    nation: "tristain",
    city: "amberhold2",
    desc: "城北那道雪脊，风大得站不稳，雪壳底下压着些会自己发亮的草。",
  },
  {
    id: "deercreekbridge",
    label: "木桥溪口",
    x: 80,
    y: 52,
    nation: "tristain",
    city: "deercreek",
    desc: "木桥底下的溪水很浅，石头把水切成一片一片，鱼藏在桥墩背面的阴影里。",
  },
  {
    id: "deercreekmush",
    label: "蘑菇坡",
    x: 83,
    y: 53,
    nation: "tristain",
    city: "deercreek",
    labelTop: true,
    desc: "溪边那片缓坡，落叶积了厚厚一层，蘑菇一丛一丛往外冒。",
  },
  {
    id: "deercreeklog",
    label: "倒木林",
    x: 77,
    y: 53,
    nation: "tristain",
    city: "deercreek",
    desc: "几棵倒下的巨木横在林子里，树皮上长满了层叠的菌，木头上还在渗琥珀色的树胶。",
  },
  {
    id: "deercreektrail",
    label: "阳光山坡",
    x: 84,
    y: 47,
    nation: "tristain",
    city: "deercreek",
    desc: "绕着巨木往上盘的一条土路，树根把路面顶得高低不平，路边露出来的岩层被水冲得干净。",
  },
  {
    id: "deercreekcreek",
    label: "溪水上游",
    x: 78,
    y: 48,
    nation: "tristain",
    city: "deercreek",
    labelTop: true,
    desc: "往上游走，溪水变得又窄又急，石头缝里卡着从上面冲下来的东西。",
  },
  // 用户 m00668「苔石镇好了」+ 编辑器里新摆的 5 个点（2026-11-14）。
  {
    id: "mosstoneswamp",
    label: "落日沼泽",
    x: 48,
    y: 42,
    nation: "tristain",
    city: "mosstone",
    desc: "镇子南边地势最低的那片水洼，芦苇比人高，太阳一落水面就红得像烧起来。",
  },
  {
    id: "mosstonebackwoods",
    label: "后山森林",
    x: 56,
    y: 44,
    nation: "tristain",
    city: "mosstone",
    labelTop: true,
    desc: "镇子背后的那片林子，进去没多久就听不见镇上的声音了，落叶积得厚。",
  },
  {
    id: "amberbackhill",
    label: "后山雪林",
    x: 29,
    y: 34,
    nation: "tristain",
    city: "amberhold2",
    desc: "钢门后面那条路上的雪林，冷杉一层压一层，树根底下藏着冻得发白的苔。",
  },
  {
    id: "deercreekferry",
    label: "下游渡口",
    x: 82,
    y: 55,
    nation: "tristain",
    city: "deercreek",
    labelTop: true,
    desc: "溪水汇进大河的地方，水面一下子宽了，岸边扎着个矮木台，拴着一条旧船。",
  },
  {
    id: "deercreekgreatwood",
    label: "巨树林",
    x: 79,
    y: 45,
    nation: "tristain",
    city: "deercreek",
    desc: "巨木城最深处那一圈老树围出来的空地，树龄比城还长，踩下去听不见声。",
  },
  {
    id: "eldergrove",
    label: "古树结界",
    x: 74,
    y: 34,
    nation: "tristain",
    city: "deercreek",
    desc: "巨木城最深处的老树围成一个拱，光点在里头浮着不落地。",
  },
  {
    id: "worldroot",
    label: "世界树根",
    x: 88,
    y: 20,
    nation: "tristain",
    city: "deercreek",
    desc: "世界树的根从土里拱出来，粗得像路，树皮下有光在慢慢流。",
  },
  {
    id: "magmaforge",
    label: "熔岩锻炉",
    x: 24,
    y: 40,
    nation: "tristain",
    city: "amberhold2",
    desc: "铁石城最底下那层，岩浆在沟里淌成一条河，废铁砧比人还高。",
  },
  {
    id: "emberdeep",
    label: "余烬深谷",
    x: 14,
    y: 24,
    nation: "tristain",
    city: "amberhold2",
    desc: "山谷里飘着灰，风一过就亮起火星，天是暗红的。",
  },
  {
    id: "cinderrift",
    label: "灰烬断崖",
    x: 30,
    y: 14,
    nation: "tristain",
    city: "amberhold2",
    desc: "整面崖被烧得发黑，风卷着灰的碎屑往上飘。",
  },
  {
    id: "glacierheart",
    label: "冰河之心",
    x: 36,
    y: 6,
    nation: "tristain",
    city: "frostgate",
    desc: "冰川最里头的洞，冰柱从顶长到地，蓝光在里头折来折去。",
  },
  {
    id: "starfallcrater",
    label: "坠星坑",
    x: 60,
    y: 4,
    nation: "tristain",
    city: "frostgate",
    desc: "台地被砸出一个大坑，坑底石头烧成了玻璃，还在隐隐发亮。",
  },
  {
    id: "dragonspire",
    label: "龙脊峰",
    x: 70,
    y: 8,
    nation: "tristain",
    city: "frostgate",
    desc: "山峰高得云在半腰，整条山脊是化石了的龙骨，雷在骨缝间闪。",
  },
  {
    id: "starlitmire",
    label: "星落沼泽",
    x: 10,
    y: 62,
    nation: "tristain",
    city: "mirror",
    desc: "水面黑得像镜子，把天上的星全照下来，分不清哪边是天。",
  },
  {
    id: "mirrorabyss",
    label: "镜渊",
    x: 6,
    y: 76,
    nation: "tristain",
    city: "mirror",
    desc: "月镜湖底下还有一层水，圆得像圆规画的，它什么都不照。",
  },
  {
    id: "hollowdeep",
    label: "深穴",
    x: 18,
    y: 70,
    nation: "tristain",
    city: "hollow",
    desc: "翠谷村底下裂开的一道深穴，一层层往下塌，底下有风往上吹。",
  },
  {
    id: "abyssgate",
    label: "深渊之门",
    x: 8,
    y: 34,
    nation: "tristain",
    city: "redcliff",
    desc: "荒地上孤零零立着一座石门，门中间那道缝是纯黑的。",
  },
  {
    id: "voidloom",
    label: "虚空织机",
    x: 44,
    y: 78,
    nation: "tristain",
    city: "mosstone",
    desc: "这间屋子没有墙，半空悬着一整圈巨大的石齿轮，无声地转。",
  },
  {
    id: "frostaltar",
    label: "霜祭台",
    x: 20,
    y: 40,
    nation: "tristain",
    city: "frostgate",
    desc: "山脊上垒起来的一座石台，台面结着冰壳。",
  },
  {
    id: "embercave",
    label: "熔火洞穴",
    x: 58,
    y: 62,
    nation: "tristain",
    city: "redcliff",
    desc: "岩壁上裂着几道发亮的口子，热浪一阵阵扑出来。",
  },
  {
    id: "moonshrine",
    label: "月沉神殿",
    x: 34,
    y: 30,
    nation: "tristain",
    city: "mirror",
    desc: "没有屋顶的神殿，月光落在断柱中间那块白石板上。",
  },
  {
    id: "reedmaze",
    label: "芦苇迷泽",
    x: 72,
    y: 74,
    nation: "tristain",
    city: "hollow",
    desc: "芦苇长得比人高，进去几步就分不清方向。",
  },
];

// 每个采集点的阶位（决定「多少级的怪、多好的料」）。跟 places.mjs 的危险度大体同向。
const PLACE_TIER = {
  meadow: 1,
  spring: 1,
  island: 1,
  forest: 1,
  pinefoot: 2,
  lakeshore: 1,
  greenhollow: 1,
  barn: 1,
  cliffbeach: 1,
  starshore: 1,
  backhill: 1,
  goblin: 2,
  ruins: 2,
  mirrorlake: 2,
  redcliff: 1,
  dungeon: 2,
  frostridge: 2,
  sunkentower: 3,
  lighthouse: 1,
  icespring: 2,
  kassnow: 2,
  redridge: 2,
  dragonsleep: 2,
  foothill: 1,
  scree: 2,
  oldwall: 1,
  moonforest: 2,
  moundmirror: 2,
  fishspot: 1,
  shallowbank: 1,
  jadeforest: 2,
  reedmarsh: 2,
  mysticmine: 2,
  abandonmine: 2,
  highforest: 2,
  silverbeach: 1,
  oldlight: 1,
  // 用户 m04249 新加的三城近郊（2026-11-13）。
  mosstonelake: 1,
  mosstonepier: 1,
  mosstonetrail: 1,
  mosstonestone: 2,
  ambermine: 2,
  amberlumber: 1,
  ambersnow: 2,
  amberpeak: 2,
  deercreekbridge: 1,
  deercreekmush: 1,
  deercreeklog: 2,
  deercreektrail: 2,
  deercreekcreek: 1,
  // 2026-11-14 用户新摆的 5 个点。
  mosstoneswamp: 2,
  mosstonebackwoods: 1,
  amberbackhill: 2,
  deercreekferry: 1,
  deercreekgreatwood: 2,
  eldergrove: 5,
  worldroot: 6,
  magmaforge: 5,
  emberdeep: 5,
  cinderrift: 5,
  glacierheart: 5,
  starfallcrater: 6,
  dragonspire: 6,
  starlitmire: 5,
  mirrorabyss: 6,
  hollowdeep: 5,
  abyssgate: 6,
  voidloom: 6,
  frostaltar: 4,
  embercave: 4,
  moonshrine: 4,
  reedmaze: 4,
};

// 萨林周边（near=true）—— 出城面板默认那一层只显示这些。
const NEAR_IDS = new Set(NEAR.map((p) => p.id));

export const REGION_PLACES = [
  {
    id: "salin",
    label: "萨林",
    kind: "city",
    x: 31,
    y: 29,
    enter: "city",
    nation: "tristain",
    city: "salin",
    near: true,
    desc: "沿海的港口城市，属托里斯汀王国。这一带的人要去远处，都得先回萨林补给一趟。",
  },
  // 用户 m04249 新加的三座城镇：全境图上点的就是它们，点进去是各自的城区。
  {
    id: "mosstone",
    label: "苔石镇",
    kind: "city",
    x: 53.2,
    y: 47.1,
    enter: "city",
    nation: "tristain",
    city: "mosstone",
    near: false,
    desc: "靠湖的小镇，码头是石阶一直下到水里，屋子上半层都刷成蓝的。晴天能从街口看见远处的雪山。",
  },
  {
    id: "amberhold2",
    label: "铁石城",
    kind: "city",
    x: 33.9,
    y: 27.4,
    enter: "city",
    nation: "tristain",
    city: "amberhold2",
    near: false,
    desc: "矿工把整座山体挖空建起来的工匠城，正中是一口巨大的岩浆池，门外却是雪山。",
  },
  {
    id: "deercreek",
    label: "巨木城",
    kind: "city",
    x: 81,
    y: 49.3,
    enter: "city",
    nation: "tristain",
    city: "deercreek",
    near: false,
    desc: "建在群山里的城，路不好走。四周都是高得要仰头看的巨木，一半的屋子架在树干和粗枝上。",
  },
  ...NEAR.map((p) => ({
    ...p,
    kind: "wild",
    nation: "tristain",
    city: "salin",
    near: true,
    tier: PLACE_TIER[p.id] || 1,
  })),
  // 开放了的那三个当作能去的野外点，其余仍是 locked
  ...FAR.map((p) => ({
    ...p,
    kind: OPENED.has(p.id) ? "wild" : "locked",
    near: NEAR_IDS.has(p.id),
    tier: PLACE_TIER[p.id] || 1,
  })),
];

// ── 每座城自己那张「周边」底图（用户 m1346/m2305/m754）──
// 「你需要 2 个地图：1 是城内的图，2 是城镇和周围的地图作为设置采集点的」——
// 城内图在 city.mjs（CITY_PLACES 热区），这里放的是「城外这一带」那张。
// 五张都是 1600×900 的水彩绘本图，x/y 是图上的百分比；city 是城本身落在图上的位置。
// 图上的点必须和画面里的地形对得上（雪线不出鱼、火山不带草），所以坐标是逐张看图量的。
export const AREA_MAPS = {
  salin: {
    image: "/assets/city-salin-area.webp",
    small: "/assets/city-salin-area-small.webp",
    city: { x: 34, y: 48 },
    spots: [
      { id: "forest", x: 17.6, y: 12.3 },
      { id: "spring", x: 10.4, y: 24.8 },
      { id: "meadow", x: 11.2, y: 52.6 },
      { id: "backhill", x: 41.5, y: 10 },
      { id: "ruins", x: 59.8, y: 22.8 },
      { id: "starshore", x: 61.2, y: 46.3 },
      { id: "goblin", x: 15.2, y: 89.7 },
      { id: "dungeon", x: 28.5, y: 85.1 },
      { id: "island", x: 88.6, y: 35.7 },
      { id: "lighthouse", x: 82.7, y: 78.4 },
    ],
  },
  frostgate: {
    image: "/assets/city-frostgate-area.webp",
    small: "/assets/city-frostgate-area-small.webp",
    city: { x: 50, y: 68 },
    spots: [
      { id: "frostridge", x: 26.8, y: 26.3 },
      { id: "pinefoot", x: 90.2, y: 57.4 },
      { id: "icespring", x: 15.1, y: 80.1 },
      { id: "kassnow", x: 3.7, y: 17.1 },
      { id: "redridge", x: 86.4, y: 32.6 },
      { id: "dragonsleep", x: 44, y: 13.6 },
      { id: "foothill", x: 80.6, y: 72.4 },
      { id: "scree", x: 27, y: 49.5 },
      // 2026-11-22 用户 m07382：「把没有配置的 4 5 6级的点给移除」——
      // glacierheart(T5)/starfallcrater(T6)/dragonspire(T6)/frostaltar(T4) 四点在
      // 采集点编辑器里已经删掉了，本地图底图上不再摆点（PLACES 里的地点本身还在，
      // 只是这张图不标它；要恢复就往回加）。
    ],
  },
  mirror: {
    image: "/assets/city-mirror-area.webp",
    small: "/assets/city-mirror-area-small.webp",
    city: { x: 50, y: 45 },
    spots: [
      { id: "mirrorlake", x: 26.7, y: 69.3 },
      { id: "lakeshore", x: 3.8, y: 63.6 },
      { id: "oldwall", x: 18.3, y: 38.6 },
      { id: "moonforest", x: 93.6, y: 89.5 },
      { id: "moundmirror", x: 42.4, y: 21.3 },
      { id: "fishspot", x: 52.3, y: 68.8 },
      // 2026-11-22 m07382：starlitmire(T5)/mirrorabyss(T6)/moonshrine(T4) 未在编辑器里配置，移出底图。
    ],
  },
  hollow: {
    image: "/assets/city-hollow-area.webp",
    small: "/assets/city-hollow-area-small.webp",
    city: { x: 54, y: 47 },
    spots: [
      { id: "greenhollow", x: 69.1, y: 34.8 },
      { id: "barn", x: 20.6, y: 51.3 },
      { id: "shallowbank", x: 62.6, y: 70.1 },
      { id: "jadeforest", x: 89.7, y: 42.9 },
      { id: "reedmarsh", x: 20.5, y: 89.3 },
      // 2026-11-22 m07382：hollowdeep(T5)/reedmaze(T4) 未在编辑器里配置，移出底图。
    ],
  },
  redcliff: {
    image: "/assets/city-redcliff-area.webp",
    small: "/assets/city-redcliff-area-small.webp",
    city: { x: 54, y: 50 },
    spots: [
      { id: "redcliff", x: 41.3, y: 23.8 },
      { id: "cliffbeach", x: 29.9, y: 73.9 },
      { id: "mysticmine", x: 14.9, y: 58.4 },
      { id: "abandonmine", x: 27.1, y: 49.5 },
      { id: "highforest", x: 9.8, y: 16.3 },
      { id: "silverbeach", x: 76.7, y: 29.4 },
      { id: "oldlight", x: 90.1, y: 48 },
      // 2026-11-22 m07382：abyssgate(T6)/embercave(T4) 未在编辑器里配置，移出底图。
    ],
  },
  // ── 用户 m04249 新加的三城（2026-11-13）──
  // 底图是刚生成的那三张 city-<id>-area.webp。
  // 2026-11-14 用户在采集点编辑器里把这三城的点全部重摆了一遍，坐标一律以
  // state/map-drafts.json 为准（编辑器量的就是这张 area 图上的百分比），不要再手抄。
  mosstone: {
    image: "/assets/city-mosstone-area.webp",
    small: "/assets/city-mosstone-area-small.webp",
    city: { x: 42, y: 58 },
    spots: [
      { id: "mosstonelake", x: 75.2, y: 81.6 },
      { id: "mosstonepier", x: 36.6, y: 75.5 },
      { id: "mosstonetrail", x: 17.3, y: 55.7 },
      { id: "mosstonestone", x: 74.7, y: 37.8 },
      { id: "mosstoneswamp", x: 21.4, y: 37.6 },
      { id: "mosstonebackwoods", x: 53.6, y: 30.5 },
      // 2026-11-22 m07382：voidloom(T6) 未在编辑器里配置，移出底图。
    ],
  },
  amberhold2: {
    image: "/assets/city-amberhold2-area.webp",
    small: "/assets/city-amberhold2-area-small.webp",
    city: { x: 50, y: 50 },
    spots: [
      { id: "ambermine", x: 27.5, y: 62.2 },
      { id: "amberlumber", x: 60.3, y: 77.2 },
      { id: "ambersnow", x: 69.8, y: 69.1 },
      { id: "amberpeak", x: 53.8, y: 17.7 },
      { id: "amberbackhill", x: 12.2, y: 43.4 },
      // 2026-11-22 m07382：magmaforge(T5)/emberdeep(T5)/cinderrift(T5) 未在编辑器里配置，移出底图。
    ],
  },
  deercreek: {
    image: "/assets/city-deercreek-area.webp",
    small: "/assets/city-deercreek-area-small.webp",
    city: { x: 59, y: 48 },
    spots: [
      { id: "deercreekbridge", x: 32.6, y: 69.3 },
      { id: "deercreekmush", x: 83.2, y: 87.4 },
      { id: "deercreeklog", x: 8.5, y: 69.9 },
      { id: "deercreektrail", x: 83.9, y: 27.1 },
      { id: "deercreekcreek", x: 38.8, y: 51.7 },
      { id: "deercreekferry", x: 48, y: 82.6 },
      { id: "deercreekgreatwood", x: 65.7, y: 21.9 },
      // 2026-11-22 m07382：eldergrove(T5)/worldroot(T6) 未在编辑器里配置，移出底图。
    ],
  },
};

// ── 「真被摆进区域底图」的采集点（2026-12-09 鱼鱼反馈 fb:mxfcpn4v-16edee）──
// 用户 m110459：「已经删除的采集点没删干净」。她指的是编辑器里把点从底图上移走之后
// （AREA_MAPS[x].spots 里删掉），那个点还在「地图上能去哪」里挂着 —— 比如
// 月沉神殿 moonshrine、镜渊 mirrorabyss 这些四~六阶点，图上早就没有它们的落脚处了。
//
// AREA_MAPS 是**唯一权威**（memory_project 的既有结论）：一个点只要没被摆进任何一张
// 区域底图，它就是「已删除的点」，不该出现在任何候选名单里。所以这里算一个集合出来，
// 下游（world.mjs 的全境图 / 出门候选、autopilot 的选点）统一用它过滤，
// 别再各自攒一份名单 —— 攒一份就会漏一次。
export const AREA_SPOT_IDS = new Set(
  Object.values(AREA_MAPS).flatMap((m) => (m.spots || []).map((s) => s.id)),
);

/** 这个采集点还在图上吗（不在 = 编辑器里删掉了，全链路都不该再露出来）。 */
export const isLiveSpot = (id) => AREA_SPOT_IDS.has(id);

export const regionPlace = (id) => REGION_PLACES.find((p) => p.id === id) || null;

export const nationOf = (id) => NATIONS.find((n) => n.id === id) || null;

// 这座城有没有飞空艇码头（用户 m01205：「限制必须在有飞空艇的城市才能使用，
// 如果在别的城市就不能使用」）。在城里写 `airship: true` 就是有。
export const cityHasAirship = (id) => {
  for (const n of NATIONS) {
    const c = n.cities.find((x) => x.id === id);
    if (c) return !!c.airship;
  }
  return false;
};

export const cityOf = (id) => {
  for (const n of NATIONS) {
    const c = n.cities.find((x) => x.id === id);
    if (c) return { ...c, nation: n.id };
  }
  return null;
};

// 能去的野外点（locked 的不算；已经不在任何区域底图上的「删掉的点」也不算）
export const REGION_VISITS = REGION_PLACES.filter(
  (p) => p.kind === "wild" && AREA_SPOT_IDS.has(p.id),
).map((p) => p.id);
