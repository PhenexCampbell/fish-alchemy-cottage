// 萨林五分区静态资料（纯数据，不 import 核心，避免循环依赖）。
// 供城区分片、居民闲谈、分区随机事件等后续接线使用；可直接 JSON 序列化。
// 地点 id 复用 src/core/city.mjs 的 SALIN_PLACES，新景点为预留的观景/街角 point。
// 时间条件用 hour（0~23，北京时间），天气条件用 weather（clear/rain/thunder/cloudy），
// 称号条件用 title（src/core/titles.mjs 的 TITLE_DEFS id）。以上条件均为可选，缺省即无门槛。
// 效果克制：只给少量心情/饱食/精力/铜板或一两份一阶常见素材，不撒大钱、不发高阶料。

export const SALIN_DISTRICTS = [
  {
    id: "royal",
    name: "王城学院区",
    desc: "城北的高墙与蓝紫尖塔压着半边天。卫兵换岗的靴声、学生赶课的脚步和书页翻动声混在一处，连风都显得规矩些。",
    places: [
      { id: "castle", label: "王城", kind: "square", x: 3, y: 1, w: 43, h: 39, img: "city-salin-castle.webp", desc: "高石墙里的王庭与塔楼，城门外卫兵只抬眼一看便放行。院里铺着整块白石，老百姓很少往里走。" },
      { id: "school", label: "魔法学校", kind: "school", x: 65, y: 5, w: 28, h: 45, desc: "三座蓝紫尖塔爬满藤蔓，院子里常跑着长袍学生，偶尔有没收住的小火花从窗里飘出来。" },
      { id: "library", label: "图书馆", kind: "school", x: 20, y: 35, w: 21, h: 39, desc: "圆顶石屋，两排拱窗。里头安静得只听得见翻页，地下那层收着些不太愿意被人翻的旧书。" },
      { id: "royal_gate_steps", label: "王城门阶", kind: "point", x: 2, y: 46, w: 17, h: 34, desc: "王城正门外那几级被踩得发亮的宽石阶，换岗的卫兵靠着墙歇脚，鸽子常在阶缝里啄食。" },
      { id: "tower_overlook", label: "学院塔下回廊", kind: "point", x: 52, y: 56, w: 41, h: 33, desc: "尖塔背风的一道石廊，抬头能看见爬满墙的藤，傍晚常有人抱着书坐在栏杆边看天色。" },
    ],
  },
  {
    id: "central",
    name: "中央广场工房区",
    desc: "喷泉的水声响了一整天，工房烟囱冒着白烟，公会告示板前总围着人。这一带是萨林最像家的地方，谁家锅糊了半条街都闻得见。",
    places: [
      { id: "fountain", label: "中心喷泉", kind: "square", x: 29, y: 31, w: 24, h: 26, desc: "圆形石板广场正中的石砌水池，水花不大，常年响着。据说许愿要背对着扔硬币。" },
      { id: "alchemy", label: "炼金工房", kind: "craft", x: 2, y: 30, w: 27, h: 44, enter: "workshop", desc: "她的小屋。烟囱冒着一缕白烟，门口摆着花盆和一口用了很久的大锅，夜里窗里透出暖黄的光。" },
      { id: "guild", label: "冒险者公会", kind: "guild", x: 49, y: 4, w: 23, h: 39, enter: "guild", desc: "深木色门面，门口告示板贴满委托。里头总有几个人低声谈价，柜台后的姑娘记性很好。" },
      { id: "craft", label: "工匠街", kind: "craft", x: 65, y: 20, w: 23, h: 41, desc: "三四间带烟囱的小作坊挨着，屋檐下挂着锤子与工具，打铁声一整天不停，热烘烘的。" },
      { id: "eatery", label: "饭馆与咖啡厅", kind: "shop", x: 52, y: 57, w: 25, h: 38, desc: "两家挨着，一家飘炖肉味，一家飘烘焙甜味。门口撑着遮阳伞，摆着小圆桌。" },
      { id: "square_bench", label: "喷泉长椅", kind: "point", x: 43, y: 57, w: 11, h: 10, desc: "池子西侧的两条旧木椅，晒得发白，下午常有邻居坐着择菜、唠嗑，猫也爱蜷在椅脚。" },
    ],
  },
  {
    id: "market",
    name: "商业街区",
    desc: "彩色遮阳篷从街头一路搭到街尾，果香、布匹味和烤面包的热气挤在一起。摊主嗓门大，砍价也得按他们的说法来。",
    places: [
      { id: "market", label: "集市", kind: "shop", x: 24, y: 36, w: 49, h: 46, enter: "market", desc: "条纹篷一顶挨一顶，水果、布匹、陶罐摊在一起。能砍价，热闹得连午后都不肯歇。" },
      { id: "market_arcade", label: "篷下窄巷", kind: "point", x: 35, y: 20, w: 31, h: 18, desc: "两排摊位中间留出的窄道，正午也晒不进来，摊主把空筐靠墙堆着，顺手在这儿分早饭。" },
      { id: "baker_corner", label: "面包铺拐角", kind: "point", x: 68, y: 26, w: 23, h: 35, desc: "炉热从拐角那间铺子一直漫到街上，傍晚出炉时总有几个孩子守在墙根等碎边。" },
    ],
  },
  {
    id: "harbor",
    name: "海港码头区",
    desc: "木栈桥伸进海里，缆绳、木箱和鱼腥味堆在岸边，海鸥吵得比人还响。高台上是飞空艇空港，一阵风过来，说话都得抬高嗓子。",
    places: [
      { id: "harbor", label: "港口", kind: "port", x: 20, y: 53, w: 32, h: 25, enter: "harbor", desc: "木栈桥一直伸进水里，停着几艘小帆船和渔船。岸边堆着木箱和缆绳，海鸥在头顶吵。" },
      { id: "port", label: "飞空艇空港", kind: "port", x: 56, y: 3, w: 31, h: 37, enter: "harbor", desc: "建在高台上，椭圆气囊的飞空艇停着，锚绳绷得很紧。风大，往别的城市去就在这儿买票。" },
      { id: "net_shed", label: "补网棚", kind: "point", x: 4, y: 35, w: 27, h: 18, desc: "栈桥头搭的一溜矮棚，渔网挂在木架上晾着，绳针和线团放在旧木箱上，谁路过都能搭把手。" },
      { id: "pier_end", label: "栈桥尽头", kind: "point", x: 23, y: 75, w: 41, h: 23, desc: "最外头一截木板被浪打湿发黑，站得住人，涨潮时浪头一下一下拍在桩子上，能望见对岸那点灯光。" },
    ],
  },
  {
    id: "island",
    name: "对岸小灯塔区",
    desc: "海峡另一头的绿色坡地，一座小白灯塔立在高处。退潮时能蹚过湿滩，涨潮就得等船；夜里塔顶亮起来，港口那头也看得见。",
    places: [
      { id: "island", label: "对岸小灯塔", kind: "port", x: 45, y: 11, w: 12, h: 30, desc: "绿色坡地上的小白灯塔，退潮能蹚过去，涨潮得等船。晚上塔顶会亮。" },
      { id: "tide_flats", label: "退潮浅滩", kind: "point", x: 5, y: 55, w: 51, h: 40, desc: "潮水退远后露出一片黑湿的礁滩，石洼里积着海水，贝壳和海草搁在浅坑边。" },
      { id: "lamp_window", label: "守灯人窗台", kind: "point", x: 46, y: 31, w: 8, h: 9, desc: "灯塔底层的窄窗，窗台摆着擦干净的灯芯剪和一只旧海螺，天黑前总有人把灯油罐拎进去。" },
    ],
  },
];

// 6 位重点居民 + 14 位轻量居民，按区分配。
// focus=true 为重点；dialogues 为生活化短句，condition 可选（与事件相同的 hour/weather/title 结构）。
export const SALIN_NPCS = [
  // ── 6 位重点 ──
  {
    id: "npc_gull_aunt",
    name: "玛尔塔",
    alias: "海雀婶",
    role: "补网渔妇",
    zoneId: "harbor",
    placeId: "harbor",
    focus: true,
    desc: "常年在栈桥边补网，手指被麻线勒出一道道白痕。谁家的船什么时候回，她比看潮表还准。",
    dialogues: [
      "潮还没到，先坐下歇会儿吧，网补完这一片就收。",
      "别站最外头那块板，昨夜浪把它泡松了。",
      { text: "这会儿风硬，把领口拢紧点，别回头说海风不提醒你。", condition: { weather: "rain" } },
      { text: "天擦黑了，灯塔该亮了，你瞧对岸那一点。", condition: { hour: [18, 21] } },
      "捞着个封蜡的瓶子也不稀奇，海里的东西，多半是有人不肯好好说话才扔的。",
    ],
  },
  {
    id: "npc_ajia",
    name: "埃德温",
    alias: "老灯塔人·阿岬",
    role: "对岸守灯人",
    zoneId: "island",
    placeId: "island",
    focus: true,
    desc: "守着对岸那座小白灯塔的老头，话不多，灯芯却擦得比谁都亮。年轻时跑过几趟远海。",
    dialogues: [
      "来啦？潮没涨就还能回去，别贪看太久。",
      "灯油够了，今夜不用你操心。",
      "从前没玻璃罩，就拿厚海螺壳掏空了罩灯芯，光是暖的。",
      { text: "起雾的夜里灯得早半个时辰点，不然海上看不见。", condition: { weather: "rain" } },
      "那封信啊……我写的时候，也没指望谁能读明白半张。",
    ],
  },
  {
    id: "npc_guild_clerk",
    name: "莉安",
    alias: "公会接待员",
    role: "委托柜台姑娘",
    zoneId: "central",
    placeId: "guild",
    focus: true,
    desc: "柜台后记性极好的姑娘，谁交过什么、欠过几瓶药都记得清清楚楚，说话不绕弯。",
    dialogues: [
      "今日的委托贴在最左边那排，别把两张揭混了。",
      "交东西之前先点一遍数，回头少一枚谁都说不清。",
      "工房那位又来问素材价了？她每回都问我同一句。",
      { text: "天黑前交单还能赶上今晚结算，不着急就明早再来。", condition: { hour: [16, 19] } },
    ],
  },
  {
    id: "npc_eatery_cook",
    name: "巴罗",
    alias: "饭馆厨子",
    role: "炖锅厨子",
    zoneId: "central",
    placeId: "eatery",
    focus: true,
    desc: "守着一口大炖锅，手上常年带着姜和盐味。嘴上嫌客人烦，锅边总多留一碗热的。",
    dialogues: [
      "锅里还有半勺，要就自己拿碗，别站着等我用勺子喂。",
      "盐放重了点，海边的口味，吃不惯就自己添水。",
      "收摊前的边角料我留着呢，你那口锅正好用得上。",
      { text: "外头风凉，进来坐一会儿，汤刚滚开。", condition: { weather: "rain" } },
    ],
  },
  {
    id: "npc_neighbor_aunt",
    name: "罗莎",
    alias: "邻居大婶",
    role: "工房隔壁街坊",
    zoneId: "central",
    placeId: "square_bench",
    focus: true,
    desc: "住在炼金工房隔两条门洞的街上，最爱坐在喷泉长椅择菜，谁家烟囱不冒烟都要问一句。",
    dialogues: [
      "今天的锅煮什么呀？我老远就闻见甜味了。",
      "花盆别摆太靠边，前儿风大，差点给刮下去。",
      "你家后院那几棵长得倒比我家勤快，回头分我一把苗呗。",
      { text: "这日头晒得人发懒，坐会儿再走也不迟。", condition: { hour: [11, 15], weather: "clear" } },
    ],
  },
  {
    id: "npc_librarian",
    name: "伊莲娜",
    alias: "图书管理员",
    role: "旧书与航海志保管人",
    zoneId: "royal",
    placeId: "library",
    focus: true,
    desc: "圆顶图书馆里说话最轻的人，代学生找旧航海志，也替他们把翻乱的书一页页压平。",
    dialogues: [
      "翻书轻些，这页夹着的干花比书还老。",
      "旧航海志在地下那排架子，靠海图那头，别拿错成税册。",
      "借走可以，别把墨水洒在书脊上，上回那位学生还没赔呢。",
      { text: "外头下雨正好，馆里今日安静得很。", condition: { weather: "rain" } },
    ],
  },

  // ── 14 位轻量居民 ──
  {
    id: "npc_guard_young",
    name: "加文", alias: "小卫兵",
    role: "王城门岗",
    zoneId: "royal",
    placeId: "royal_gate_steps",
    dialogues: [
      "不用盘问，看一眼就好，您走吧。",
      "换岗还早，这台阶晒得暖和。",
      "别把风筝放到城墙里头去，上回够了一下午。",
    ],
  },
  {
    id: "npc_apprentice_mira",
    name: "米拉", alias: "学校学徒",
    role: "魔法学校学徒",
    zoneId: "royal",
    placeId: "school",
    dialogues: [
      "火球又炸了……先生说这回只糊了半面墙，算有长进。",
      "图书馆那本讲灯油的，你见过吗？我找了两趟。",
      "课间偷跑出来一会儿，别跟先生说呀。",
    ],
  },
  {
    id: "npc_scholar_old",
    name: "塞德里克", alias: "灰袍老学士",
    role: "校订旧稿的学者",
    zoneId: "royal",
    placeId: "tower_overlook",
    dialogues: [
      "这一页写的是旧灯塔，字迹被盐泡过，认起来费眼。",
      "塔下风小，抄书比屋里舒服。",
      "年轻人总爱问远海，其实海图尽头也没画什么。",
    ],
  },
  {
    id: "npc_guard_captain",
    name: "雷恩", alias: "值夜队长",
    role: "王城巡查",
    zoneId: "royal",
    placeId: "castle",
    condition: { hour: [17, 23] },
    dialogues: [
      "城门落锁前还能出，再晚就得绕侧门了。",
      "今晚风紧，火把都压低了点，别怕。",
      "王庭里没灯，老百姓不兴往里凑。",
    ],
  },
  {
    id: "npc_scribe",
    name: "提奥", alias: "王城抄写员",
    role: "王城文书",
    zoneId: "royal",
    placeId: "royal_gate_steps",
    dialogues: [
      "这张告示我抄了三遍，还是觉得第二遍最顺。",
      "墨水沾了袖口，回去又得挨说。",
      "午休能坐台阶上发会儿呆，就算一天里最好的事。",
    ],
  },
  {
    id: "npc_smith",
    name: "老赫·格罗姆", alias: "铁匠老赫",
    role: "工匠街打铁人",
    zoneId: "central",
    placeId: "craft",
    dialogues: [
      "炉子正旺，站远点，火星子不认人。",
      "这截料头你拿去，放我这儿也是积灰。",
      "锤子慢慢敲，急了反倒把口子打歪。",
    ],
  },
  {
    id: "npc_potter",
    name: "艾达婆婆", alias: "陶匠",
    role: "陶罐作坊主",
    zoneId: "central",
    placeId: "craft",
    dialogues: [
      "刚出窑的罐子还烫，等凉了再碰。",
      "裂了口的不卖，垫锅底倒正好。",
      "泥里有细沙才烧得稳，和面一个理儿。",
    ],
  },
  {
    id: "npc_fountain_kid",
    name: "托比", alias: "喷泉边的小孩",
    role: "喷泉边玩水的孩子",
    zoneId: "central",
    placeId: "fountain",
    dialogues: [
      "我扔了三枚硬币，一枚都没沉下去！",
      "别告诉大人我踩池沿了呀。",
      "你许的什么愿？我才不说我的。",
    ],
  },
  {
    id: "npc_coffee_girl",
    name: "露西", alias: "咖啡屋烘焙师",
    role: "烘焙帮工",
    zoneId: "central",
    placeId: "eatery",
    dialogues: [
      "这一炉烤过了点，反倒更香，你要哪块？",
      "隔壁炖肉味太凶，我这儿进门先闻见甜。",
      "收摊了，桌子擦干净就能坐。",
    ],
  },
  {
    id: "npc_fruit_peddler",
    name: "奥托", alias: "果摊老伯",
    role: "集市果贩",
    zoneId: "market",
    placeId: "market",
    dialogues: [
      "落果便宜些，甜不差，就是不好看。",
      "今日太阳足，果子都熟透了，捏轻点。",
      "两枚换一把，爱要不要，我可不让第三回价。",
    ],
  },
  {
    id: "npc_cloth_aunt",
    name: "芙兰", alias: "布摊婶子",
    role: "布匹摊主",
    zoneId: "market",
    placeId: "market_arcade",
    dialogues: [
      "这截布头给你包药材正好，别嫌窄。",
      "颜色挑素点的，耐脏，也压得住灶灰。",
      "巷子里风小，量布不怕被吹跑。",
    ],
  },
  {
    id: "npc_baker_boy",
    name: "小尼诺", alias: "面包铺学徒",
    role: "炉前学徒",
    zoneId: "market",
    placeId: "baker_corner",
    dialogues: [
      "出炉啦！碎边还剩一小篮，先到先得。",
      "炉门一开整条街都暖了，是不是？",
      "师傅说我揉面总揉歪，可我明明照着揉的。",
    ],
  },
  {
    id: "npc_dock_hand",
    name: "布鲁诺", alias: "搬运工·大柱",
    role: "码头扛货人",
    zoneId: "harbor",
    placeId: "harbor",
    dialogues: [
      "这箱轻，那箱别碰，里头是玻璃罐。",
      "歇口气就扛，海风一吹反倒精神。",
      "飞空艇那头不兴我们上去，高台有高台的规矩。",
    ],
  },
  {
    id: "npc_pier_fisherman",
    name: "奥兰多", alias: "老渔翁",
    role: "栈桥垂钓人",
    zoneId: "harbor",
    placeId: "pier_end",
    dialogues: [
      "别出声，鱼比人精，一说话就散了。",
      "今早钓上的还没巴掌大，放了让它长。",
      "对岸那盏灯亮起来的时候，这浪就不那么吵了。",
    ],
  },
];

// 分区随机事件：royal 8 / central 9 / market 8 / harbor 8 / island 7 = 40 条。
// kind: flavor 看热闹 / mood 心情 / meal 吃食 / material 顺手得点小素材。
// effect 仅作轻量描述或小额数值，含 gold 时不超过 6 枚，material 只用一阶常见料、最多 2 份。
export const SALIN_EVENTS = [
  // ── royal（8）──
  {
    id: "sal_royal_01", zoneId: "royal", placeId: "royal_gate_steps", kind: "flavor",
    text: "换岗的卫兵齐刷刷抬脚，靴底在石阶上磕出一声闷响，台阶边的鸽子扑棱棱全飞了。",
    effect: { mood: 1 },
  },
  {
    id: "sal_royal_02", zoneId: "royal", placeId: "school", kind: "flavor",
    text: "窗口飘出一小簇没控住的火花，落在院里草地上滋了一声，紧接着探出三张学生的脑袋。",
    effect: { mood: 2 },
  },
  {
    id: "sal_royal_03", zoneId: "royal", placeId: "library", kind: "flavor",
    text: "有人在旧书里翻出一片压平的海草，小心翼翼夹回原页，仿佛怕它碎了。",
    effect: { mood: 1 },
  },
  {
    id: "sal_royal_04", zoneId: "royal", placeId: "tower_overlook", kind: "mood",
    text: "塔下回廊背风，她靠着石栏坐了一会儿，看藤影在墙上慢慢挪过一格。",
    condition: { hour: [15, 18] },
    effect: { mood: 2, energy: 3 },
  },
  {
    id: "sal_royal_05", zoneId: "royal", placeId: "library", kind: "material",
    text: "管理员清架时抖出半张没用完的稿纸，顺手把一小瓶旧墨推给她。",
    effect: { material: [{ id: "ink1", count: 1 }] },
  },
  {
    id: "sal_royal_06", zoneId: "royal", placeId: "school", kind: "material",
    text: "练习课扫地扫出一小把没烧尽的干草，学徒说拿去引火正好。",
    effect: { material: [{ id: "grass1", count: 2 }] },
  },
  {
    id: "sal_royal_07", zoneId: "royal", placeId: "castle", kind: "flavor",
    text: "王城墙根蹲着一只灰猫，卫兵换岗时给它挪了挪避风的地方，它连眼都没睁。",
    condition: { weather: "rain" },
    effect: { mood: 2 },
  },
  {
    id: "sal_royal_08", zoneId: "royal", placeId: "royal_gate_steps", kind: "mood",
    text: "抄写生把写废的一张纸折成小舟，放在台阶的水洼里推着走，看它漂了半级石阶。",
    condition: { title: "morning_market" },
    effect: { mood: 2 },
  },

  // ── central（9）──
  {
    id: "sal_central_01", zoneId: "central", placeId: "fountain", kind: "flavor",
    text: "池沿上两个孩子比谁扔的硬币响，一个没扔准，硬币滚到她脚边，三人一起笑起来。",
    effect: { mood: 2 },
  },
  {
    id: "sal_central_02", zoneId: "central", placeId: "square_bench", kind: "mood",
    text: "邻居大婶在长椅上择菜，顺手给她腾了半截位置，两人把一筐豆子择完才起身。",
    effect: { mood: 2 },
  },
  {
    id: "sal_central_03", zoneId: "central", placeId: "eatery", kind: "meal",
    text: "厨子把试咸的一小碗热汤推过来，说别嫌淡，海边的汤都这个味。",
    effect: { hunger: 6, mood: 1 },
  },
  {
    id: "sal_central_04", zoneId: "central", placeId: "guild", kind: "flavor",
    text: "告示板前有人对着一张招工纸念了半天，念到最后自己嘀咕：这活儿怎么像给我写的。",
    effect: { mood: 1 },
  },
  {
    id: "sal_central_05", zoneId: "central", placeId: "craft", kind: "material",
    text: "铁匠收工时把一捧凉透的炉灰扫进破布袋，见她路过就分了小半袋。",
    effect: { material: [{ id: "ash1", count: 2 }] },
  },
  {
    id: "sal_central_06", zoneId: "central", placeId: "alchemy", kind: "material",
    text: "门口花盆边落着两根晒干的细枝，是邻居顺手搁下的，说给她引锅用。",
    effect: { material: [{ id: "branch1", count: 2 }] },
  },
  {
    id: "sal_central_07", zoneId: "central", placeId: "fountain", kind: "meal",
    text: "喷泉边卖烤果的老汉收摊前剩了两颗，塞给她一颗，另一颗自己咬了。",
    condition: { hour: [16, 19] },
    effect: { hunger: 4, mood: 1 },
  },
  {
    id: "sal_central_08", zoneId: "central", placeId: "square_bench", kind: "mood",
    text: "雨点忽然落下来，长椅旁卖菜的把旧油布往她这边掀了掀，两个人挤着躲了一阵。",
    condition: { weather: "rain" },
    effect: { mood: 2 },
  },
  {
    id: "sal_central_09", zoneId: "central", placeId: "guild", kind: "flavor",
    text: "柜台后的姑娘一口气报出三张委托的截止时辰，报完低头接着写，一个字没错。",
    condition: { title: "city_walker" },
    effect: { mood: 1 },
  },

  // ── market（8）──
  {
    id: "sal_market_01", zoneId: "market", placeId: "market", kind: "flavor",
    text: "果摊老伯和布摊婶子隔着窄巷争今年哪家的果子先熟，争到一半各自笑骂着收了声。",
    effect: { mood: 2 },
  },
  {
    id: "sal_market_02", zoneId: "market", placeId: "market_arcade", kind: "material",
    text: "窄巷墙根堆着捆货剩的草绳，摊主摆摆手说拿去捆柴，不必问价。",
    effect: { material: [{ id: "grass2", count: 1 }] },
  },
  {
    id: "sal_market_03", zoneId: "market", placeId: "baker_corner", kind: "meal",
    text: "面包铺出炉时掉了一小块焦边，小徒捡起来吹了吹，非要塞给她尝。",
    condition: { hour: [7, 11] },
    effect: { hunger: 5, mood: 1 },
  },
  {
    id: "sal_market_04", zoneId: "market", placeId: "market", kind: "material",
    text: "收摊的筐底滚出两颗碰伤的野苹果，摊主懒得再摆，用纸一包递了过来。",
    effect: { material: [{ id: "apple1", count: 2 }] },
  },
  {
    id: "sal_market_05", zoneId: "market", placeId: "market_arcade", kind: "mood",
    text: "篷下有个孩子替摊主数铜板，数得极慢，可谁也没催他。",
    effect: { mood: 2 },
  },
  {
    id: "sal_market_06", zoneId: "market", placeId: "baker_corner", kind: "flavor",
    text: "雨一来，隔壁摊的遮阳布全往面包铺门口歪，几个人手忙脚乱地拿木杆顶住。",
    condition: { weather: "rain" },
    effect: { mood: 2 },
  },
  {
    id: "sal_market_07", zoneId: "market", placeId: "market", kind: "material",
    text: "陶罐摊打包时多出一只豁了口的小罐，老板说装些干料正合适，不收钱。",
    effect: { mood: 1 },
  },
  {
    id: "sal_market_08", zoneId: "market", placeId: "baker_corner", kind: "mood",
    text: "傍晚收摊，铺子前那盏小灯先亮了，暖黄一圈，路过的人脚步都慢下来。",
    condition: { hour: [17, 20] },
    effect: { mood: 2 },
  },

  // ── harbor（8）──
  {
    id: "sal_harbor_01", zoneId: "harbor", placeId: "net_shed", kind: "flavor",
    text: "玛尔塔把补好的网抖开晾上木架，网眼里挂着一片亮晶晶的碎贝壳，她随手摘下给她。",
    effect: { material: [{ id: "shell1", count: 1 }], mood: 1 },
  },
  {
    id: "sal_harbor_02", zoneId: "harbor", placeId: "harbor", kind: "material",
    text: "渔船刚靠岸，分拣的木筐底漏出几枚小海螺，搬运工用脚拨到她跟前。",
    effect: { material: [{ id: "shell1", count: 2 }] },
  },
  {
    id: "sal_harbor_03", zoneId: "harbor", placeId: "pier_end", kind: "mood",
    text: "栈桥尽头风正好，她站着看了一会儿对岸那座白灯塔，塔顶的灯刚亮起一点。",
    condition: { hour: [18, 21] },
    effect: { mood: 3 },
  },
  {
    id: "sal_harbor_04", zoneId: "harbor", placeId: "net_shed", kind: "material",
    text: "补网棚的旧木箱里翻出半截没用完的麻线，婶子说拿去捆药草正好。",
    effect: { material: [{ id: "reed1", count: 1 }] },
  },
  {
    id: "sal_harbor_05", zoneId: "harbor", placeId: "harbor", kind: "meal",
    text: "渔家在岸边煮了一锅杂鱼汤，见她站着闻味，盛了小半碗给她暖手。",
    condition: { weather: "rain" },
    effect: { hunger: 6, mood: 1 },
  },
  {
    id: "sal_harbor_06", zoneId: "harbor", placeId: "port", kind: "flavor",
    text: "飞空艇起航时锚绳绷得笔直，高台上的人一齐抬手，风把帽檐吹得翻了过去。",
    effect: { mood: 2 },
  },
  {
    id: "sal_harbor_07", zoneId: "harbor", placeId: "pier_end", kind: "material",
    text: "退潮后桩子上留着一小撮白霜似的盐，她用指背刮下来收进纸包。",
    condition: { hour: [6, 10] },
    effect: { material: [{ id: "salt1", count: 1 }] },
  },
  {
    id: "sal_harbor_08", zoneId: "harbor", placeId: "net_shed", kind: "flavor",
    text: "两只海鸥为半条小鱼在棚顶吵了半刻钟，最后一起被一声缆绳响吓得飞散。",
    effect: { mood: 1 },
  },

  // ── island（7）──
  {
    id: "sal_island_01", zoneId: "island", placeId: "tide_flats", kind: "material",
    text: "湿滩上的石洼里积着浅浅一层海水，晒干就是一层细盐，她刮了小半包。",
    effect: { material: [{ id: "salt1", count: 2 }] },
  },
  {
    id: "sal_island_02", zoneId: "island", placeId: "lamp_window", kind: "flavor",
    text: "守灯人窗台上搁着擦亮的灯芯剪和一只旧海螺，海风把窗纱吹得一鼓一鼓。",
    effect: { mood: 1 },
  },
  {
    id: "sal_island_03", zoneId: "island", placeId: "island", kind: "mood",
    text: "坡上草被风压成一片，站在塔下能望见整个港口，船小得像浮在水上的木片。",
    effect: { mood: 2, energy: 2 },
  },
  {
    id: "sal_island_04", zoneId: "island", placeId: "tide_flats", kind: "material",
    text: "礁石缝里卡着几枚被浪磨圆的白石子，埃德温说垫锅底比什么都稳。",
    condition: { hour: [6, 11] },
    effect: { material: [{ id: "stone1", count: 2 }] },
  },
  {
    id: "sal_island_05", zoneId: "island", placeId: "lamp_window", kind: "meal",
    text: "埃德温煮了一壶带海苔味的热茶，分她一杯，说喝完再走，涨潮还早。",
    condition: { weather: "rain" },
    effect: { hunger: 4, mood: 2 },
  },
  {
    id: "sal_island_06", zoneId: "island", placeId: "island", kind: "mood",
    text: "天暗下来，塔顶的光一圈一圈扫过海面，对岸港口也随之亮起了灯。",
    condition: { hour: [18, 22] },
    effect: { mood: 3 },
  },
  {
    id: "sal_island_07", zoneId: "island", placeId: "tide_flats", kind: "flavor",
    text: "一只小螃蟹横着爬过她的鞋尖，钳了钳裙角，又钻回石缝里去了。",
    condition: { title: "rain_walker" },
    effect: { mood: 2 },
  },
];

// 5 条居民小事件：更像街坊之间的小往来，不作为每日随机池抽取。
export const SALIN_RESIDENT_EVENTS = [
  {
    id: "sal_res_01",
    zoneId: "central",
    placeId: "square_bench",
    npcId: "npc_neighbor_aunt",
    kind: "mood",
    text: "邻居大婶择完菜，把一小把嫩豆角塞进她篮子：家里今日煮太多，你拿去配锅。",
    effect: { mood: 2 },
  },
  {
    id: "sal_res_02",
    zoneId: "harbor",
    placeId: "net_shed",
    npcId: "npc_gull_aunt",
    kind: "material",
    text: "玛尔塔教她认哪种绳结经得住潮，顺手把一小截麻线和一枚空壳搁在她手心。",
    effect: { material: [{ id: "shell1", count: 1 }], mood: 1 },
  },
  {
    id: "sal_res_03",
    zoneId: "central",
    placeId: "eatery",
    npcId: "npc_eatery_cook",
    kind: "meal",
    text: "厨子多烩了一勺汤，推到桌角：别谢我，是锅自己溢出来的。",
    effect: { hunger: 6 },
  },
  {
    id: "sal_res_04",
    zoneId: "royal",
    placeId: "library",
    npcId: "npc_librarian",
    kind: "flavor",
    text: "管理员替她把一本旧航海志翻到记着灯塔的那一页，指腹压平了卷起的书角。",
    effect: { mood: 1 },
  },
  {
    id: "sal_res_05",
    zoneId: "island",
    placeId: "lamp_window",
    npcId: "npc_ajia",
    kind: "mood",
    text: "埃德温把灯芯剪递给她看：这把用了十来年，剪出来的灯花最圆。",
    effect: { mood: 2 },
  },
];

// 3 条连锁事件：按顺序推进的分区小故事，step 从 1 开始，条件只描述门槛，不写死逻辑。
export const SALIN_EVENT_CHAINS = [
  {
    id: "sal_chain_bottle",
    name: "封蜡的瓶子",
    desc: "港口捞起一只泡软的瓶子，从海雀婶玛尔塔到图书馆，最后指向对岸那盏灯。",
    zoneIds: ["harbor", "royal", "island"],
    steps: [
      { step: 1, eventId: "sal_harbor_01", placeId: "net_shed", npcId: "npc_gull_aunt", text: "海雀婶玛尔塔从网底挑出一只封蜡的瓶子，说这蜡不是自家船上的，让他先别急着扔。" },
      { step: 2, eventId: "sal_royal_03", placeId: "library", npcId: "npc_librarian", text: "管理员对着蜡印翻了半宿旧航海志，认出是对岸老灯塔的记号，落款是埃德温。" },
      { step: 3, eventId: "sal_island_02", placeId: "lamp_window", npcId: "npc_ajia", text: "埃德温看了眼瓶里的半张纸，只说：信是给会点灯的人的，你来得正好。" },
    ],
  },
  {
    id: "sal_chain_bread",
    name: "一炉烤糊的边",
    desc: "面包铺那炉烤过了头，碎边一路从集市拐角分到工房门口。",
    zoneIds: ["market", "central"],
    steps: [
      { step: 1, eventId: "sal_market_03", placeId: "baker_corner", npcId: "npc_baker_boy", text: "小徒端着一篮焦边发愁，师傅说送人也不许扔，于是先塞给了她。" },
      { step: 2, eventId: "sal_central_03", placeId: "eatery", npcId: "npc_eatery_cook", text: "厨子掰了一角泡进热汤里，说面包硬了也有硬的用法，别浪费。" },
      { step: 3, eventId: "sal_res_01", placeId: "square_bench", npcId: "npc_neighbor_aunt", text: "邻居大婶就着这点余温把豆角择完，临走把一句火候叮嘱留在了长椅上。" },
    ],
  },
  {
    id: "sal_chain_lamplight",
    name: "今夜那盏灯",
    desc: "天阴下来以后，港口、栈桥和对岸塔顶的灯一盏接一盏亮了。",
    zoneIds: ["harbor", "island"],
    steps: [
      { step: 1, eventId: "sal_harbor_03", placeId: "pier_end", npcId: "npc_pier_fisherman", condition: { hour: [17, 20] }, text: "老渔翁收竿时朝对岸抬了抬下巴：天要暗了，今晚该轮到那边先亮。" },
      { step: 2, eventId: "sal_island_05", placeId: "lamp_window", npcId: "npc_ajia", condition: { weather: "rain" }, text: "埃德温添了半罐灯油，说风一起，灯芯得压低一点才不呛烟。" },
      { step: 3, eventId: "sal_island_06", placeId: "island", npcId: "npc_ajia", condition: { hour: [18, 22] }, text: "那束光终于扫过海面，港口的窗也一盏一盏应了上去。" },
    ],
  },
];
