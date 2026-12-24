// 采集地：炼金工房版。原来的厦门地点全部换成奇想外景。
// local=true 才引用实时天气（只有「附近森林」在步行范围内，其余不认现实天气）。
// nightOk=true 的地点只在 19:00~23:00 开放。
// loot = [[素材id, 权重]…]，权重越大越常见；高阶级素材权重小，靠装备加成去摸。
// 地形类型（用户 m05364：「采集点配置的时候你加上地形类型，比如海，山，河，湖，沼泽，洞穴，悬崖等等」）
// 一条采集点只有一个地形 —— 它决定这一带会刷出哪个族系的怪（见 combat.mjs 的 ENEMIES 表）。
export const TERRAINS = {
  forest: { label: "森林", mark: "林" },
  field: { label: "田野", mark: "野" },
  mountain: { label: "山地", mark: "山" },
  cliff: { label: "悬崖", mark: "崖" },
  cave: { label: "洞穴", mark: "洞" },
  mine: { label: "矿洞", mark: "矿" },
  ruins: { label: "遗迹", mark: "迹" },
  dungeon: { label: "地下城", mark: "城" },
  lake: { label: "湖泊", mark: "湖" },
  river: { label: "河流", mark: "河" },
  spring: { label: "泉眼", mark: "泉" },
  marsh: { label: "沼泽", mark: "沼" },
  sea: { label: "海洋", mark: "海" },
};
export const terrainLabel = (id) => TERRAINS[id]?.label || "";
export const PLACES = [
  {
    id: "meadow",
    terrain: "forest", // 地形类型（用户 m05364）
    // 2026-11-11 用户 m04227/18A:掉落改成「阶位 × 环境」随机池 —— 这里只写这地方主要产什么阶、
    // 能长出什么标签，具体素材池由 alchemy.mjs 的 applyEnvLoot() 自动算（加新素材只要打标签）。
    tier: 1,
    level: 2,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["草", "木", "果", "花", "菌", "甜", "谷", "羽", "奶", "蛋", "兽", "酸"],
    // 本图专属（用户 m13558）：这一阶就产这批，别的图没有。
    own: [["leaf1", 10], ["herb1", 9], ["grass1", 8], ["wood1", 8], ["berry1", 7], ["flower1", 6], ["apple1", 6], ["cap2", 5]],

    label: "附近森林",
    kind: "forest",
    action: "herb",
    actionLabel: "采药",
    scene:
      "a sunlit fantasy forest clearing just outside a cottage: soft green moss, tiny glowing mushrooms, wildflowers, warm afternoon light through leaves",
    min: 16,
    max: 30,
    local: true,
    desc: "出了后门走两步就到。阳光从叶缝里漏下来，苔藓长得软软的，偶尔有蜜蜂在花丛里打转。没什么危险，适合蹲下来慢慢采。",
    loot: [
      ["leaf1", 10],
      ["herb1", 9],
      ["wood1", 8],
      ["berry1", 7],
      ["flower1", 6],
      ["honey2", 3],
      // 2026-11-08 扩充：草 / 水果（用户 m10785）
      ["grass1", 8],
      ["apple1", 6],
      ["lemon1", 4],
      ["herb2", 4],
      ["moss2", 4],
      ["grape1", 5],
      ["grain1", 6],
      ["feather1", 5],
      ["egg1", 3],
      ["stone2", 4],
      ["branch1", 6],
      ["nut1", 5],
      ["flower3", 3],
      ["cap2", 5],
      ["milk1", 3],
      ["wax1", 3],
      ["grass2", 6],
      ["moss3", 4],
      ["herb5", 3],
      ["root2", 4],
      ["flower2", 3],
      ["apple2", 4],
      ["orange1", 4],
      ["melon2", 2],
    ],
    souvenir: [
      ["leaf", "一片压平的叶子"],
      ["pebble", "圆润的小石子"],
    ],
  },
  {
    id: "forest",
    terrain: "forest", // 地形类型（用户 m05364）
    // 2026-11-11 用户 m04227/18A:掉落改成「阶位 × 环境」随机池 —— 这里只写这地方主要产什么阶、
    // 能长出什么标签，具体素材池由 alchemy.mjs 的 applyEnvLoot() 自动算（加新素材只要打标签）。
    tier: 1,
    level: 13,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["木", "菌", "草", "果", "兽", "羽", "皮", "毛", "骨", "药"],
    // 本图专属（用户 m13558）：这一阶就产这批，别的图没有。
    own: [["wood1", 9], ["cap1", 8], ["herb1", 7], ["feather1", 6], ["grass1", 6], ["cap3", 5], ["tail1", 4], ["slime2", 4], ["egg1", 4]],

    label: "低语森林",
    kind: "forest",
    action: "herb",
    actionLabel: "采药",
    scene:
      "a deep whispering forest of tall pale trunks, hanging vines, drifting spores and soft blue-green light, a narrow mossy path",
    min: 34,
    max: 53,
    local: false,
    desc: "树很高，光透不下来，走到深处会听见像有人低声说话的沙沙声。地上的圆蘑和发光菌一碰就亮，胆子小的会走很快。",
    loot: [
      ["wood1", 9],
      ["cap1", 8],
      ["herb1", 7],
      ["glow2", 5],
      ["moon2", 3],
      ["dew2", 3],
      ["wood2", 5],
      ["grass1", 6],
      ["berry2", 4],
      ["meat2", 4],
      ["moss2", 5],
      ["herb3", 3],
      ["feather1", 6],
      ["egg1", 4],
      ["bark2", 4],
      ["cap3", 5],
      ["glow3", 2],
      ["wood3", 2],
      ["herb4", 2],
      ["flower4", 2],
      ["claw2", 3],
      ["tail1", 4],
      ["wool2", 3],
      ["slime2", 4],
      ["feather3", 2],
    ],
    souvenir: [
      ["feather", "林间的一根羽毛"],
      ["spore", "会发微光的孢子"],
    ],
  },
  {
    id: "spring",
    terrain: "spring", // 地形类型（用户 m05364）
    // 2026-11-11 用户 m04227/18A:掉落改成「阶位 × 环境」随机池 —— 这里只写这地方主要产什么阶、
    // 能长出什么标签，具体素材池由 alchemy.mjs 的 applyEnvLoot() 自动算（加新素材只要打标签）。
    tier: 1,
    level: 3,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["水", "鱼", "海", "草", "药", "兽"],
    // 本图专属（用户 m13558）：这一阶就产这批，别的图没有。
    own: [["water1", 10], ["fish1", 7], ["reed1", 5], ["slime2", 4], ["shell1", 3], ["grass2", 3]],

    label: "回声泉眼",
    kind: "spring",
    action: "fishing",
    actionLabel: "钓鱼",
    scene:
      "a hidden spring in a rocky hollow: crystal-clear water, wet stones, ferns, thin mist and a small waterfall",
    min: 21,
    max: 37,
    local: false,
    desc: "岩壁围着一潭清水，水清得能看见底下每一颗石子。喊一声会传回来好几遍，所以她一般不太敢大声。",
    loot: [
      ["water1", 10],
      ["fish1", 7],
      ["dew2", 4],
      ["moon2", 3],
      ["shell1", 3],
      ["fish2", 4],
      ["crab2", 3],
      ["reed1", 5],
      ["moss2", 4],
      ["water2", 4],
      ["eel1", 3],
      ["shell3", 3],
      ["slime2", 4],
      ["fish3", 1],
    ],
    souvenir: [
      ["bottle", "一小瓶泉水"],
      ["shell", "泉底的小贝壳"],
    ],
  },
  {
    id: "backhill",
    terrain: "mountain", // 地形类型（用户 m05364）
    // 2026-11-11 用户 m04227/18A:掉落改成「阶位 × 环境」随机池 —— 这里只写这地方主要产什么阶、
    // 能长出什么标签，具体素材池由 alchemy.mjs 的 applyEnvLoot() 自动算（加新素材只要打标签）。
    tier: 1,
    level: 19,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["石", "矿", "火", "土", "兽", "骨", "晶"],
    // 本图专属（用户 m13558）：这一阶就产这批，别的图没有。
    own: [["ash1", 9], ["sand1", 8], ["scrap1", 4], ["ice1", 3], ["stone1", 3], ["clay1", 3], ["tail1", 2], ["meat1", 2]],

    label: "后山",
    kind: "mountain",
    action: "mining",
    actionLabel: "采矿",
    scene:
      "a rugged hill behind the cottage: dry grass, scattered boulders, warm ochre rock faces and a winding trail up",
    min: 41,
    max: 61,
    local: false,
    desc: "干草和碎石坡，往上走风越来越大。露头的地方能敲下石头，运气好还能看见石缝里透出一点红光。",
    loot: [
      ["stone1", 9],
      ["ore2", 6],
      ["sulphur2", 5],
      ["obs3", 3],
      ["fire3", 2],
      ["clay1", 6],
      ["meat1", 4],
      ["bone2", 3],
      ["ore3", 2],
      ["stone3", 4],
      ["sand1", 5],
      ["ash1", 4],
      ["crystal1", 1],
    ],
    souvenir: [
      ["stone", "后山的一块石头"],
      ["seed", "不知名的种子"],
    ],
  },
  {
    id: "goblin",
    terrain: "cave", // 地形类型（用户 m05364）
    // 2026-11-11 用户 m04227/18A:掉落改成「阶位 × 环境」随机池 —— 这里只写这地方主要产什么阶、
    // 能长出什么标签，具体素材池由 alchemy.mjs 的 applyEnvLoot() 自动算（加新素材只要打标签）。
    tier: 2,
    level: 29,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    // 2026-11-30 用户 m00546 第②条 / 2A：这个点的头目手写指定，不再按「池里最强那只」自动挑。
    bossEnemy: "wolf",
    env: ["兽", "矿", "机", "皮", "骨", "肉"],
    // 本图专属（用户 m13558）：这一阶就产这批，别的图没有。
    own: [["bone2", 6], ["ore2", 5], ["hide2", 5], ["gear2", 4], ["horn2", 3], ["claw2", 4], ["meat2", 3]],
    special: ["hide3"],

    label: "哥布林洞穴",
    kind: "cave",
    action: "mining",
    actionLabel: "采矿",
    scene:
      "a goblin cave mouth in a cliff: crude wooden barricades, scattered bones, warm torchlight inside, damp rock",
    min: 59,
    max: 86,
    local: false,
    desc: "洞口用破木板挡着，地上散落着骨头。往里走有火光——有东西住在这儿，所以她得放轻脚步。",
    loot: [
      ["fang1", 9],
      ["hide1", 8],
      ["scrap1", 6],
      ["ore2", 5],
      ["gear2", 3],
      ["hide2", 4],
      ["bone2", 5],
      ["meat1", 5],
      ["horn2", 2],
    ],
    souvenir: [
      ["tooth", "哥布林的牙"],
      ["coin", "一枚旧铜币"],
    ],
  },
  {
    id: "ruins",
    terrain: "ruins", // 地形类型（用户 m05364）
    // 2026-11-11 用户 m04227/18A:掉落改成「阶位 × 环境」随机池 —— 这里只写这地方主要产什么阶、
    // 能长出什么标签，具体素材池由 alchemy.mjs 的 applyEnvLoot() 自动算（加新素材只要打标签）。
    tier: 2,
    level: 28,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 2,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["矿", "机", "魔", "骨", "皮", "石", "布"],
    // 本图专属（用户 m13558）：这一阶就产这批，别的图没有。
    own: [["ore2", 7], ["gear2", 5], ["glass2", 4], ["silk2", 3], ["stone2", 3], ["glass3", 3]],

    label: "石阶遗迹",
    kind: "ruins",
    action: "mining",
    actionLabel: "采矿",
    scene:
      "an overgrown stone ruin: broken columns, collapsed arches, ivy and pale light falling through gaps in a shattered roof",
    min: 56,
    max: 81,
    local: false,
    desc: "断掉的石柱、塌了一半的拱门，屋顶破了个洞，光从那儿漏下来。石头缝里嵌着金属零件，不像是这个年代的东西。",
    loot: [
      ["scrap1", 8],
      ["ore2", 7],
      ["gear2", 5],
      ["glass2", 4],
      ["core3", 2],
      ["bone3", 2],
      ["hide3", 2],
      ["ink1", 3],
    ],
    souvenir: [
      ["rubbing", "遗迹的拓片"],
      ["shard", "彩窗的碎片"],
    ],
  },
  {
    id: "dungeon",
    terrain: "dungeon", // 地形类型（用户 m05364）
    // 2026-11-11 用户 m04227/18A:掉落改成「阶位 × 环境」随机池 —— 这里只写这地方主要产什么阶、
    // 能长出什么标签，具体素材池由 alchemy.mjs 的 applyEnvLoot() 自动算（加新素材只要打标签）。
    tier: 2,
    level: 36,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    // 2026-11-30 用户 m00546 第②条 / 2A：这个点的头目手写指定，不再按「池里最强那只」自动挑。
    bossEnemy: "mountgoblin",
    env: ["矿", "石", "火", "魔", "机", "星", "骨", "晶", "光", "皮", "星辉"],
    // 本图专属（用户 m13558）：这一阶就产这批，别的图没有。
    own: [["dragon2", 9], ["gear2", 4], ["moon2", 4], ["ice2", 4], ["pow2", 4], ["ore2", 4], ["hide2", 3], ["glass3", 3], ["core3", 6], ["star3", 5]],

    label: "地下城",
    kind: "dungeon",
    action: "mining",
    actionLabel: "采矿",
    scene:
      "a vast underground hall: cracked stone floor, iron chains, dim green braziers and stairs descending into darkness",
    min: 69,
    max: 98,
    local: false,
    desc: "往下的石阶看不到头，绿火在铁链上幽幽烧着。越往里越静，静到能听见自己的脚步。她一般只走前几层。",
    loot: [
      ["ore2", 8],
      ["obs3", 6],
      ["core3", 4],
      ["gear2", 4],
      ["star3", 2],
      ["tusk3", 2],
      ["bone3", 3],
      ["ore4", 2],
      ["gem2", 1],
      ["crystal1", 2],
    ],
    souvenir: [
      ["key", "锈掉的钥匙"],
      ["rune", "刻着纹路的石片"],
    ],
  },
  {
    id: "island",
    terrain: "sea", // 地形类型（用户 m05364）
    // 2026-11-11 用户 m04227/18A:掉落改成「阶位 × 环境」随机池 —— 这里只写这地方主要产什么阶、
    // 能长出什么标签，具体素材池由 alchemy.mjs 的 applyEnvLoot() 自动算（加新素材只要打标签）。
    tier: 1,
    level: 9,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["海", "甜", "盐", "鱼", "水", "果", "草", "酸"],
    // 本图专属（用户 m13558）：这一阶就产这批，别的图没有。
    own: [["shell1", 9], ["salt1", 8], ["fish1", 7], ["reed1", 5], ["sand1", 4], ["lemon1", 3]],

    label: "对岸小岛",
    kind: "sea",
    action: "fishing",
    actionLabel: "钓鱼",
    scene:
      "a small island across the water: pale sand, tide pools between dark rocks, driftwood and a low lighthouse in the distance",
    min: 29,
    max: 47,
    local: false,
    desc: "要坐船过去，来回一趟大半天。浅沙上全是贝壳，暗礁之间的水洼里困着鱼，远处有座矮矮的灯塔。",
    loot: [
      ["shell1", 9],
      ["salt1", 8],
      ["fish1", 7],
      ["glass2", 5],
      ["shell2", 3],
      ["fish2", 5],
      ["crab2", 5],
      ["peach2", 3],
      ["reed1", 4],
      ["salt2", 4],
      ["coral2", 3],
      ["scale2", 3],
      ["shell3", 3],
    ],
    souvenir: [
      ["shell", "对岸的贝壳"],
      ["rope", "一截旧缆绳"],
    ],
  },
  {
    id: "starshore",
    terrain: "sea", // 地形类型（用户 m05364）
    // 2026-11-11 用户 m04227/18A:掉落改成「阶位 × 环境」随机池 —— 这里只写这地方主要产什么阶、
    // 能长出什么标签，具体素材池由 alchemy.mjs 的 applyEnvLoot() 自动算（加新素材只要打标签）。
    tier: 1,
    level: 15,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["星", "海", "甜", "盐", "水", "鱼", "魔", "风"],
    // 本图专属（用户 m13558）：这一阶就产这批，别的图没有。
    own: [["salt1", 9], ["ink1", 4], ["fish1", 4], ["shell1", 2], ["orange1", 1], ["apple1", 1], ["berry1", 1], ["grape1", 1]],

    label: "星落滩",
    kind: "sea",
    action: "fishing",
    actionLabel: "钓鱼",
    scene:
      "a night beach where the tide glows faintly: dark water, scattered luminous sand, cold stars and a single lantern on the sand",
    nightScene:
      "a night beach at low tide: bioluminescent sand glowing pale blue, dark calm water, a wide star field, one warm lantern",
    min: 36,
    max: 56,
    local: false,
    desc: "只有天黑了才走得到。退潮后沙滩会自己发一点淡蓝的光，抬头是整片星星。她喜欢这儿，但风大，待不了太久。",
    loot: [
      ["star3", 5],
      ["glass2", 6],
      ["salt1", 7],
      ["moon2", 5],
      ["dew2", 4],
      ["crab2", 4],
      ["fish2", 4],
      ["moss2", 4],
      ["pow2", 3],
    ],
    souvenir: [
      ["glow", "会发光的沙"],
      ["lantern", "捡到的小灯"],
    ],
    nightOk: true,
  },
  // ── 远处三个地标（用户 m14499 第 5 条 A：开放霜脊山 / 月镜湖 / 沉塔遗迹）──
  // 都是长线（单程 ≥90 分钟），按现有规则必须带露营套装 + 干粮。
  {
    id: "frostridge",
    terrain: "mountain", // 地形类型（用户 m05364）
    // 2026-11-11 用户 m04227/18A:掉落改成「阶位 × 环境」随机池 —— 这里只写这地方主要产什么阶、
    // 能长出什么标签，具体素材池由 alchemy.mjs 的 applyEnvLoot() 自动算（加新素材只要打标签）。
    tier: 2,
    level: 35,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 2,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    // 2026-11-30 用户 m00546 第②条 / 2A：这个点的头目手写指定，不再按「池里最强那只」自动挑。
    bossEnemy: "frostwisp",
    env: ["石", "晶", "矿", "火", "风", "星", "药", "土", "羽", "冰"],
    // 本图专属（用户 m13558）：这一阶就产这批，别的图没有。
    own: [["ice2", 9], ["glass3", 9], ["moon2", 3], ["ore2", 3], ["plume2", 3], ["frostmoss2", 3], ["feather2", 3], ["ember2", 3]],

    label: "霜脊山",
    kind: "mountain",
    action: "mining",
    actionLabel: "凿矿",
    scene:
      "a high snowy mountain ridge above the clouds: wind-carved ice, an old timber mine entrance half buried in snow, pale blue light",
    min: 68,
    max: 97,
    local: false,
    desc: "一整条压着白雪的山脊，风大得站不太稳。山腰有一处旧矿道，木头支架都冻裂了，但里面的矿还亮着。",
    loot: [
      ["crystal1", 6],
      ["gem2", 5],
      ["ore4", 4],
      ["stone3", 6],
      ["salt2", 4],
      ["water2", 4],
      ["fire3", 3],
      ["obs3", 3],
      ["moon2", 3],
      ["moss2", 3],
      // 用户 m03131：「新城市附近的地点也要可以掉落通用的一阶二阶素材，
      // 特殊素材限定地方掉落」——通用料（石/木/草/黏土）在哪儿都该捡得到，
      // 只有水晶/宝石/星砂这类才限定山头。
      ["stone1", 7],
      ["wood1", 6],
      ["herb1", 5],
      ["clay1", 5],
      ["ore2", 5],
      ["stone2", 4],
      ["scrap1", 4],
    ],
    souvenir: [
      ["ice", "一块不化的冰"],
      ["tag", "矿道口的旧木牌"],
    ],
  },
  {
    id: "mirrorlake",
    terrain: "lake", // 地形类型（用户 m05364）
    // 2026-11-11 用户 m04227/18A:掉落改成「阶位 × 环境」随机池 —— 这里只写这地方主要产什么阶、
    // 能长出什么标签，具体素材池由 alchemy.mjs 的 applyEnvLoot() 自动算（加新素材只要打标签）。
    tier: 2,
    level: 30,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 2,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["鱼", "水", "海", "药", "草", "石", "木", "兽", "肉", "珍珠", "星辉", "灵"],
    // 本图专属（用户 m13558）：这一阶就产这批，别的图没有。
    own: [["meat2", 9], ["fish2", 9], ["eel1", 8], ["coral2", 8], ["bark2", 8], ["shell2", 7], ["water2", 7], ["moss2", 7]],

    label: "月镜湖",
    kind: "lake",
    action: "fishing",
    actionLabel: "钓鱼",
    scene:
      "a perfectly still mountain lake reflecting a huge moon: dark glass-like water, reeds at the edge, a collapsed wooden fishing hut, faint mist",
    min: 57,
    max: 82,
    local: false,
    desc: "水面静得像一块玻璃，夜里能照出一整个月亮。湖边有间塌了一半的渔屋，水底下有东西在慢慢游。",
    loot: [
      ["fish3", 5],
      ["eel1", 5],
      ["shell3", 4],
      ["water2", 6],
      ["moon2", 5],
      ["dew2", 4],
      ["coral2", 3],
      ["glass2", 4],
      ["reed1", 5],
      ["moss3", 5],
      // 通用一二阶料（用户 m03131）：湖边也该有草、木、石、黏土。
      ["herb1", 6],
      ["wood1", 5],
      ["clay1", 5],
      ["stone1", 5],
      ["ore2", 4],
      ["stone2", 4],
      ["fish1", 5],
    ],
    souvenir: [
      ["mirror", "湖面的碎光"],
      ["lure", "渔屋里的旧鱼钩"],
    ],
    nightOk: true,
  },
  {
    id: "sunkentower",
    terrain: "ruins", // 地形类型（用户 m05364）
    // 2026-11-11 用户 m04227/18A:掉落改成「阶位 × 环境」随机池 —— 这里只写这地方主要产什么阶、
    // 能长出什么标签，具体素材池由 alchemy.mjs 的 applyEnvLoot() 自动算（加新素材只要打标签）。
    tier: 3,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 3,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    env: ["魔","矿","机","火","晶","石","灵","光","海","菌","花","木","布"],
    // 本图专属（用户 m13558）：这一阶就产这批，别的图没有。
    own: [["core3", 4], ["essence3", 3], ["silk3", 3], ["glow3", 3], ["flower4", 3], ["fire3", 3], ["obs3", 2], ["herb3", 2], ["herb4", 2], ["fish3", 2]],

    label: "沉塔遗迹",
    kind: "ruin",
    action: "herb",
    actionLabel: "翻找",
    scene:
      "a half-sunken stone tower buried in earth: carved runes on the exposed wall, broken pillars, dust in shafts of dusty light, sealed stone door",
    min: 75,
    max: 100,
    local: false,
    desc: "大半截埋进地里的石塔，露在外面的墙上刻满看不懂的字。塔门是关着的，但缝隙里长着些别处没有的草。",
    loot: [
      ["pow2", 5],
      ["scrap1", 6],
      ["gear2", 4],
      ["core3", 3],
      ["fire3", 3],
      ["obs3", 3],
      ["ink1", 5],
      ["ash1", 4],
      ["clay1", 4],
      ["crystal1", 3],
      // 通用一二阶料（用户 m03131）。
      ["herb1", 6],
      ["stone1", 5],
      ["wood1", 5],
      ["scrap1", 5],
      ["glass2", 4],
      ["stone2", 4],
    ],
    souvenir: [
      ["rune", "刻着字的石片"],
      ["key", "一把不知开什么的钥匙"],
    ],
  },
  // ── 另外两座城周边的采集点（用户 m03131「先要去城市才能去城市附近的采集点」）──
  // 原来 greenhollow / redcliff 只是地图上的 locked 标记，没有真的地方可去；
  // 现在五座城各有一个自己的近郊，据点挪过去之后才走得到。
  {
    id: "greenhollow",
    terrain: "field", // 地形类型（用户 m05364）
    // 2026-11-11 用户 m04227/18A:掉落改成「阶位 × 环境」随机池 —— 这里只写这地方主要产什么阶、
    // 能长出什么标签，具体素材池由 alchemy.mjs 的 applyEnvLoot() 自动算（加新素材只要打标签）。
    tier: 1,
    level: 5,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["谷", "草", "花", "甜", "果", "蛋", "兽", "土"],
    // 本图专属（用户 m13558）：这一阶就产这批，别的图没有。
    own: [["grain1", 10], ["grass1", 8], ["herb1", 8], ["leaf1", 6], ["flower1", 6], ["apple1", 5], ["nut1", 5], ["egg1", 3]],
    special: ["honey2","wax1","royaljelly2"],

    label: "翠谷麦田",
    kind: "field",
    action: "herb",
    actionLabel: "采药",
    scene:
      "a green valley farm belt: waist-high wheat rippling in wind, a wooden watermill, drying racks of herbs, soft overcast light",
    min: 24,
    max: 41,
    local: false,
    desc: "村子往外一片一片的麦田，田埂上长着草药和野果。水车在渠边转，晒架上挂着刚割下来的草。",
    loot: [
      ["grain1", 10],
      ["grass1", 8],
      ["herb1", 8],
      ["herb2", 5],
      ["flower1", 6],
      ["flower2", 4],
      ["apple1", 5],
      ["berry2", 4],
      ["nut1", 5],
      ["wood1", 6],
      ["leaf1", 6],
      ["root2", 4],
      ["stone1", 5],
      ["clay1", 4],
      ["honey2", 3],
      ["moss2", 4],
      ["egg1", 3],
      ["melon2", 2],
    ],
    souvenir: [
      ["wheat", "一小束麦穗"],
      ["horseshoe", "马蹄铁"],
    ],
  },
  {
    id: "barn",
    terrain: "field", // 地形类型（用户 m05364）
    // 2026-11-11 用户 m05482 拍板 23A：「翠谷村补打谷场」——
    // 原来翠谷村周边只有翠谷麦田一个点，搬过去住的人等于没活干。
    // 打谷场比麦田更靠村口，取的是「晒谷、翻草、捡漏下的谷粒」这一层，
    // 所以比麦田短一点、阶位仍是一阶（跟绿谷整体一致）。
    tier: 1,
    level: 3,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["谷", "草", "甜", "土", "蛋", "兽", "羽"],
    // 本图专属（用户 m13558）：这一阶就产这批，别的图没有。
    own: [["grain1", 10], ["grass1", 8], ["nut1", 6], ["leaf1", 6], ["egg1", 4], ["feather1", 3], ["cap2", 3]],

    label: "打谷场",
    kind: "field",
    action: "herb",
    actionLabel: "拾谷",
    scene:
      "a village threshing yard at harvest: flattened straw, wooden rakes leaning on a fence, sacks of grain stacked in the shade, dust motes in warm light",
    min: 22,
    max: 39,
    local: false,
    desc: "村口压平的一块空地，石碾子搁在边上。打完的谷子摊开晒，风一过就扬起一层糠。草垛缝里能翻出不少零碎。",
    loot: [
      ["grain1", 10],
      ["grass1", 8],
      ["nut1", 6],
      ["leaf1", 6],
      ["root2", 4],
      ["egg1", 4],
      ["berry2", 3],
      ["wood1", 5],
      ["stone1", 4],
      ["honey2", 3],
      ["feather1", 3],
      ["cap2", 3],
    ],
    souvenir: [
      ["chaff", "一小撮谷壳"],
      ["sickle", "旧镰刀"],
    ],
  },
  {
    id: "redcliff",
    terrain: "cliff", // 地形类型（用户 m05364）
    // 2026-11-11 用户 m04227/18A:掉落改成「阶位 × 环境」随机池 —— 这里只写这地方主要产什么阶、
    // 能长出什么标签，具体素材池由 alchemy.mjs 的 applyEnvLoot() 自动算（加新素材只要打标签）。
    tier: 1,
    level: 16,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["矿", "石", "机", "土", "盐", "火", "晶", "硫"],
    // 本图专属（用户 m13558）：这一阶就产这批，别的图没有。
    own: [["scrap1", 9], ["ash1", 8], ["sand1", 6], ["salt1", 3], ["ice1", 2], ["stone1", 2], ["clay1", 2]],

    label: "赤岩崖",
    kind: "mine",
    action: "mining",
    actionLabel: "凿矿",
    scene:
      "a red-clay cliff mine by the sea: rust-colored rock walls, timber pit props, ore carts on narrow rails, salt spray in the air",
    min: 38,
    max: 58,
    local: false,
    desc: "红土崖底下凿出来的矿道，支架是粗木头搭的。车轨从洞口一直铺到海边，风里有硫磺和海盐的味道。",
    loot: [
      ["ore2", 9],
      ["stone1", 8],
      ["stone2", 6],
      ["scrap1", 7],
      ["clay1", 6],
      ["salt1", 6],
      ["salt2", 4],
      ["ore3", 3],
      ["stone3", 4],
      ["gem2", 2],
      ["fire3", 2],
      ["ash1", 5],
      ["sulphur2", 3],
      ["gear2", 3],
      ["wood1", 5],
      ["shell1", 4],
    ],
    souvenir: [
      ["orechip", "带红纹的矿渣"],
      ["lamp", "矿灯"],
    ],
  },
  {
    id: "pinefoot",
    terrain: "forest", // 地形类型（用户 m05364）
    // 2026-11-11 用户 m04227/18A:掉落改成「阶位 × 环境」随机池 —— 这里只写这地方主要产什么阶、
    // 能长出什么标签，具体素材池由 alchemy.mjs 的 applyEnvLoot() 自动算（加新素材只要打标签）。
    tier: 2,
    level: 24,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["木", "草", "菌", "石", "药", "土", "兽", "果"],
    // 本图专属（用户 m13558）：这一阶就产这批，别的图没有。
    own: [["herb5", 9], ["root2", 9], ["bark2", 9], ["herb2", 9], ["royaljelly2", 5], ["glass3", 5], ["hide2", 5], ["horn2", 5], ["moon2", 5]],

    label: "关下松林",
    kind: "forest",
    action: "herb",
    actionLabel: "采药",
    scene:
      "a pine forest at the foot of a snowy pass: dark green firs, patches of old snow in the shade, a trodden path with cart ruts",
    min: 49,
    max: 72,
    local: false,
    desc: "关口底下那片松林，雪线压得不高的地方。树影里还留着没化的雪，路边有拉货的车辙。",
    loot: [
      ["wood1", 9],
      ["herb1", 8],
      ["leaf1", 8],
      ["stone1", 7],
      ["moss2", 5],
      ["herb2", 4],
      ["cap2", 5],
      ["clay1", 4],
      ["ore2", 4],
      ["stone2", 4],
      ["fang1", 4],
      ["hide1", 4],
      ["salt1", 4],
      ["branch1", 5],
      ["nut1", 4],
    ],
    souvenir: [
      ["cone", "松果"],
      ["frost", "一小块没化的冰碴"],
    ],
  },
  {
    id: "lakeshore",
    terrain: "marsh", // 地形类型（用户 m05364）
    // 2026-11-11 用户 m04227/18A:掉落改成「阶位 × 环境」随机池 —— 这里只写这地方主要产什么阶、
    // 能长出什么标签，具体素材池由 alchemy.mjs 的 applyEnvLoot() 自动算（加新素材只要打标签）。
    tier: 1,
    level: 6,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["草", "木", "鱼", "水", "土", "海", "羽", "兽"],
    // 本图专属（用户 m13558）：这一阶就产这批，别的图没有。
    own: [["reed1", 9], ["fish1", 8], ["water1", 8], ["herb1", 6], ["clay1", 6], ["grass2", 5], ["feather1", 4]],

    label: "湖畔芦荡",
    kind: "lake",
    action: "fishing",
    actionLabel: "钓鱼",
    scene:
      "a reed-choked lake shore at dusk: tall reeds, a half-sunk rowboat, still water with a faint reflection of hills",
    min: 21,
    max: 36,
    local: false,
    desc: "镇子外头的湖岸，芦苇长得比人高。水边拴着一条半沉的小船，水底下偶尔有鱼翻个身。",
    loot: [
      ["reed1", 9],
      ["fish1", 8],
      ["water1", 8],
      ["herb1", 6],
      ["clay1", 6],
      ["stone1", 5],
      ["shell1", 5],
      ["fish2", 4],
      ["shell2", 3],
      ["glass2", 3],
      ["moss2", 4],
      ["wood1", 5],
      ["feather1", 4],
      ["coral2", 2],
    ],
    souvenir: [
      ["reed", "一截芦苇"],
      ["float", "旧浮标"],
    ],
  },
  {
    id: "cliffbeach",
    terrain: "cliff", // 地形类型（用户 m05364）
    // 2026-11-11 用户 m04227/18A:掉落改成「阶位 × 环境」随机池 —— 这里只写这地方主要产什么阶、
    // 能长出什么标签，具体素材池由 alchemy.mjs 的 applyEnvLoot() 自动算（加新素材只要打标签）。
    tier: 1,
    level: 4,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["海", "盐", "鱼", "水", "石", "土", "机", "兽", "甜"],
    // 本图专属（用户 m13558）：这一阶就产这批，别的图没有。
    own: [["shell1", 9], ["salt1", 8], ["fish1", 7], ["stone1", 7], ["clay1", 6], ["scrap1", 5], ["sand1", 4]],

    label: "崖下滩",
    kind: "sea",
    action: "fishing",
    actionLabel: "赶海",
    scene:
      "a narrow red-clay beach beneath a rust-colored cliff: dark wet sand, tide pools in the rocks, ropes and iron rings on the cliff wall",
    min: 24,
    max: 41,
    local: false,
    desc: "红崖底下那条窄沙滩，退潮之后能翻出不少东西。崖壁上钉着铁环和缆绳，是卸货用的。",
    loot: [
      ["shell1", 9],
      ["salt1", 8],
      ["fish1", 7],
      ["stone1", 7],
      ["clay1", 6],
      ["scrap1", 5],
      ["shell2", 4],
      ["fish2", 4],
      ["ore2", 4],
      ["salt2", 4],
      ["crab2", 3],
      ["reed1", 4],
      ["glass2", 3],
    ],
    souvenir: [
      ["ring", "崖上的旧铁环"],
      ["drift", "被海磨圆的木块"],
    ],
  },
  {
    id: "lighthouse",
    terrain: "sea", // 地形类型（用户 m05364）
    // 2026-11-13 用户 m20052 交回的新采集点（salin）。
    tier: 1,
    level: 7,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["甜", "水", "海", "石", "矿"],
    own: [["salt1", 9], ["shell1", 5], ["stone1", 4], ["sand1", 4], ["fish1", 4], ["ink1", 3], ["orange1", 3], ["moss3", 3]],

    label: "海岸灯塔",
    kind: "sea",
    action: "fishing",
    actionLabel: "赶海",
    scene:
      "a weathered white stone lighthouse on a low rocky shore at golden hour, tide pools between black rocks, sea grass bending in the wind, gulls overhead",
    min: 27,
    max: 45,
    local: false,
    desc: "萨林城西边那座老灯塔，白漆剥得斑斑驳驳，灯早就没人点了。塔下的礁石间积着一汪汪水，退潮后能摸出盐、贝壳和小螃蟹。",
    souvenir: [
      ["lens", "一小块灯罩玻璃"],
      ["rope", "塔基缠着的旧绳头"],
    ],
  },
  {
    id: "icespring",
    terrain: "spring", // 地形类型（用户 m05364）
    // 2026-11-13 用户 m20052 交回的新采集点（frostgate）。
    tier: 2,
    level: 27,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["水", "石", "魔", "鱼", "肉", "灵", "矿", "冰"],
    own: [["fish2", 9], ["ice2", 7], ["snow1", 6], ["frostmoss2", 6], ["shell2", 5], ["dew2", 5], ["eel1", 5], ["stone2", 5], ["stone3", 4]],

    label: "山脚冰泉",
    kind: "spring",
    action: "fishing",
    actionLabel: "打水",
    scene:
      "a small spring at the foot of a snowy mountain, turquoise water rimmed with white ice and frost-covered moss, steam rising faintly, grey boulders",
    min: 55,
    max: 81,
    local: false,
    desc: "霜脊山脚下一眼没冻住的泉。水面上浮着一层薄冰，手伸进去冰得发麻，泉底沉着透明的冰棱。山里的猎户会来这儿打水。",
    souvenir: [
      ["icechip", "一片不会化的薄冰"],
      ["bottle", "泉水灌满的小玻璃瓶"],
    ],
  },
  {
    id: "kassnow",
    terrain: "mountain", // 地形类型（用户 m05364）
    // 2026-11-13 用户 m20052 交回的新采集点（frostgate）。
    tier: 2,
    level: 35,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 2,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    // 2026-11-30 用户 m00546 第②条 / 2A：这个点的头目手写指定，不再按「池里最强那只」自动挑。
    bossEnemy: "snowfox",
    env: ["兽", "草", "水", "石", "矿", "药", "骨", "土", "盐", "毛", "蛋", "冰"],
    own: [["wool2", 9], ["frostmoss2", 8], ["horn2", 7], ["bone2", 7], ["claw2", 7], ["water2", 7], ["moss2", 7], ["herb5", 7]],

    label: "卡斯雪山",
    kind: "mountain",
    action: "mining",
    actionLabel: "凿矿",
    scene:
      "a high snow-covered mountain slope with exposed dark rock and fossil bones jutting out of the ice, blowing snow, distant peaks, pale blue light",
    min: 68,
    max: 97,
    local: false,
    desc: "比霜脊山更高更冷的那一座，雪线以上连风都带着刀味。冰层里冻着巨大的骨头，凿开一块就能看见几千年前死在这儿的什么东西。",
    souvenir: [
      ["fossil", "冻在冰里的小骨头"],
      ["snowglass", "雪山石里的一粒晶"],
    ],
  },
  {
    id: "redridge",
    terrain: "field", // 地形类型（用户 m05364）
    // 2026-11-13 用户 m20052 交回的新采集点（frostgate）。
    tier: 2,
    level: 28,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["兽", "草", "果", "木", "矿", "盐", "土", "花", "骨", "菌"],
    own: [["horn2", 9], ["bone2", 9], ["claw2", 9], ["hide2", 5], ["eel1", 5], ["meat2", 5], ["scale2", 5], ["crab2", 5], ["wool2", 5]],

    label: "赤脊高地",
    kind: "field",
    action: "herb",
    actionLabel: "采集",
    scene:
      "a windswept highland ridge with reddish brown grass and scattered animal bones, low shrubs, grey stone outcrops, cold pale sky",
    min: 58,
    max: 85,
    local: false,
    desc: "要塞东边那道红褐色的山脊，风大得站不稳。草贴着地长，兽骨和旧角散在石头缝里，偶尔还能捡到被啃剩下的皮毛。",
    souvenir: [
      ["horn", "一截风干的小角"],
      ["tuft", "石头缝里的干草团"],
    ],
  },
  {
    id: "dragonsleep",
    terrain: "mountain", // 地形类型（用户 m05364）
    // 2026-11-13 用户 m20052 交回的新采集点（frostgate）。
    tier: 2,
    level: 39,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 2,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    // 2026-11-30 用户 m00546 第②条 / 2A：这个点的头目手写指定，不再按「池里最强那只」自动挑。
    bossEnemy: "wolf",
    env: ["兽", "毛", "矿", "魔", "骨", "羽", "星辉", "硫", "火", "蛋", "灵", "冰", "龙"],
    own: [["sulphur2", 9], ["dragon2", 9], ["wool2", 8], ["horn2", 6], ["bone2", 6], ["claw2", 6], ["pow2", 4], ["ore2", 4]],

    label: "龙眠雪山",
    kind: "mountain",
    action: "mining",
    actionLabel: "凿矿",
    scene:
      "a colossal frozen dragon skeleton half buried in a glacier valley, glowing blue ice veins along its ribs, snow drifting, aurora light above, tiny human scale",
    min: 70,
    max: 99,
    local: false,
    desc: "传说有条龙在这儿睡着了就没再醒。整条山谷都是它的骨节，肋条比城门还高，冰缝里透着淡蓝的光。走近了能听见很深、很慢的一声呼吸。",
    souvenir: [
      ["scale", "龙眠雪山的一片龙鳞"],
      ["frost", "骨缝里掰下的冰"],
    ],
  },
  {
    id: "foothill",
    terrain: "field", // 地形类型（用户 m05364）
    // 2026-11-13 用户 m20052 交回的新采集点（frostgate）。
    tier: 1,
    level: 12,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["石", "矿", "草", "花", "土", "毛", "蛋"],
    own: [["sand1", 9], ["scrap1", 5], ["grass2", 5], ["herb1", 5], ["leaf1", 5], ["stone1", 5], ["reed1", 5], ["grass1", 5], ["moss3", 5]],

    label: "附近丘陵",
    kind: "field",
    action: "herb",
    actionLabel: "采集",
    scene:
      "gentle foothills below a snowy mountain, dry golden grass, scattered pebbles and rabbit burrows, warm low sunlight, distant snow peaks",
    min: 35,
    max: 56,
    local: false,
    desc: "出关墙往南走半个时辰，地势就缓下来了。草是枯黄的，石头缝里塞着旧铁片和鸟窝，走一趟费不了多少工夫。",
    souvenir: [
      ["pebble", "丘陵上的小圆石"],
      ["nest", "空掉的鸟窝"],
    ],
  },
  {
    id: "scree",
    terrain: "cliff", // 地形类型（用户 m05364）
    // 2026-11-13 用户 m20052 交回的新采集点（frostgate）。
    tier: 2,
    level: 26,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 2,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["石", "矿", "火", "菌", "星", "骨", "羽", "酸", "硫", "灵"],
    own: [["sulphur2", 9], ["moon2", 4], ["glow2", 4], ["ore2", 4], ["coral2", 3], ["stone3", 3], ["stone2", 3], ["glass3", 2]],

    label: "碎石斜坡",
    kind: "mine",
    action: "mining",
    actionLabel: "采矿",
    scene:
      "a steep slope of loose grey scree and shattered boulders, yellow sulphur stains, faintly glowing fungi in the cracks, cold mist",
    min: 51,
    max: 74,
    local: false,
    desc: "一整面滑不动的碎石坡，踩上去哗啦啦往下淌。石头缝里泛着硫磺的黄，还有些会在暗处发光的菌，胆子小的不走这条道。",
    souvenir: [
      ["sulphur", "一块黄硫磺"],
      ["shard", "碎坡上的锋石"],
    ],
  },
  {
    id: "oldwall",
    terrain: "ruins", // 地形类型（用户 m05364）
    // 2026-11-13 用户 m20052 交回的新采集点（mirror）。
    tier: 1,
    level: 10,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["草", "药", "石", "木", "花"],
    own: [["grass2", 9], ["reed1", 9], ["herb1", 5], ["leaf1", 5], ["stone1", 5], ["grass1", 5], ["moss3", 5], ["sand1", 5], ["wood1", 4]],

    label: "废弃城墙",
    kind: "ruins",
    action: "herb",
    actionLabel: "翻找",
    scene:
      "a crumbling low stone wall covered in ivy and moss in a quiet meadow, wildflowers at its base, soft overcast light, distant lake",
    min: 28,
    max: 45,
    local: false,
    desc: "月镜镇外头那道断了的旧城墙，砖缝里全是草。没人记得它拦过谁，现在只有野花和苔藓在长。翻一翻砖头底下常有点东西。",
    souvenir: [
      ["brick", "城墙的一块旧砖"],
      ["ivy", "爬满墙的常春藤"],
    ],
  },
  {
    id: "moonforest",
    terrain: "forest", // 地形类型（用户 m05364）
    // 2026-11-13 用户 m20052 交回的新采集点（mirror）。
    tier: 2,
    level: 21,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["星辉", "树脂", "晶", "羽", "风", "蛋", "草", "木", "果", "药", "菌"],
    own: [["wood2", 9], ["root2", 9], ["herb5", 9], ["herb2", 9], ["wax1", 5], ["dew2", 5], ["moon2", 5], ["pow2", 5], ["glow2", 5]],

    label: "月亮森林",
    kind: "forest",
    action: "herb",
    actionLabel: "采药",
    scene:
      "a deep moonlit forest with silver-barked trees and pale glowing mushrooms, thin shafts of moonlight, drifting spores, quiet and cool",
    min: 45,
    max: 67,
    local: false,
    desc: "湖西边那片林子，白天也暗得像傍晚。树皮是银白的，到了夜里会自己发一点光，蘑菇也是。药草在这儿长得比别处壮。",
    souvenir: [
      ["bark", "银白色的一块树皮"],
      ["spore", "会发光的孢子囊"],
    ],
  },
  {
    id: "moundmirror",
    terrain: "field", // 地形类型（用户 m05364）
    // 2026-11-13 用户 m20052 交回的新采集点（mirror）。
    tier: 2,
    level: 25,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["果", "草", "甜", "灵", "魔", "药", "菌", "花", "土"],
    own: [["pow2", 9], ["melon2", 9], ["peach2", 9], ["herb5", 9], ["apple2", 9], ["berry2", 9], ["root2", 9], ["herb2", 9], ["wax1", 5]],

    label: "附近丘陵",
    kind: "field",
    action: "herb",
    actionLabel: "采集",
    scene:
      "rolling green hills with wild fruit trees and beehives, tall grass and wildflowers, warm afternoon light, a lake far below",
    min: 50,
    max: 73,
    local: false,
    desc: "镇子南边那几座圆滚滚的小山包，坡上野果树长得没规矩。果子和草药都甜，蜂巢挂在枝上，走一趟衣角都是甜的。",
    souvenir: [
      ["petal", "山坡上的一片花瓣"],
      ["comb", "一小块旧蜂巢"],
    ],
  },
  {
    id: "fishspot",
    terrain: "lake", // 地形类型（用户 m05364）
    // 2026-11-13 用户 m20052 交回的新采集点（mirror）。
    tier: 1,
    level: 13,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["水", "草", "甜", "鱼"],
    own: [["moss3", 9], ["fish1", 8], ["ink1", 5], ["milk1", 5], ["cap3", 5], ["slime2", 5], ["water1", 5], ["grass2", 5], ["herb1", 4]],

    label: "湖边钓点",
    kind: "lake",
    action: "fishing",
    actionLabel: "钓鱼",
    scene:
      "a quiet wooden fishing spot on a calm lake shore, reeds at the water edge, an old post in the shallows, mist over the water at dawn",
    min: 33,
    max: 52,
    local: false,
    desc: "湖边一段伸进水里的旧木台，没人管，但结实。水浅，鱼就在脚边游，坐着不动也能钓上来。",
    souvenir: [
      ["float", "一个旧浮漂"],
      ["reedharp", "芦苇编的小哨"],
    ],
  },
  {
    id: "shallowbank",
    terrain: "river", // 地形类型（用户 m05364）
    // 2026-11-13 用户 m20052 交回的新采集点（hollow）。
    tier: 1,
    level: 18,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["草", "水", "石", "矿", "菌", "鱼", "骨"],
    own: [["fish1", 9], ["cap3", 7], ["moss3", 6], ["scrap1", 4], ["cap2", 3], ["ice1", 3], ["cap1", 3], ["stone1", 3]],

    label: "河岸浅滩",
    kind: "lake",
    action: "fishing",
    actionLabel: "赶河",
    scene:
      "a shallow river bank with clear water over smooth pebbles, willow roots at the edge, dragonflies, soft green light",
    min: 41,
    max: 62,
    local: false,
    desc: "翠谷东边那条河的浅滩，水只到脚踝，底下的石子看得一清二楚。鱼藏在柳树根底下，翻开石头常有贝壳。",
    souvenir: [
      ["shell", "河底的小贝壳"],
      ["willow", "一截柳树根"],
    ],
  },
  {
    id: "jadeforest",
    terrain: "forest", // 地形类型（用户 m05364）
    // 2026-11-13 用户 m20052 交回的新采集点（hollow）。
    tier: 2,
    level: 25,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 2,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["药", "木", "果", "土", "花", "谷"],
    own: [["bark2", 9], ["wax1", 5], ["herb5", 5], ["root2", 5], ["herb2", 5], ["water2", 5], ["wood2", 4], ["apple2", 4], ["grain1", 5]],

    label: "翡翠森林",
    kind: "forest",
    action: "herb",
    actionLabel: "采药",
    scene:
      "a lush emerald forest with thick moss, hanging vines and a small spring, shafts of green light, wild herbs everywhere",
    min: 51,
    max: 75,
    local: false,
    desc: "村子北边那片老林子，绿得发黑，苔藓厚得踩上去没声音。里头有股小泉，药草和野果长得比外头密。",
    souvenir: [
      ["mossball", "一团厚苔藓"],
      ["vine", "一段会绕的藤"],
    ],
  },
  {
    id: "reedmarsh",
    terrain: "marsh", // 地形类型（用户 m05364）
    // 2026-11-13 用户 m20052 交回的新采集点（hollow）。
    tier: 2,
    level: 22,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["水", "草", "兽", "鱼", "骨", "星", "菌", "魔"],
    own: [["horn2", 9], ["moon2", 9], ["bone2", 9], ["eel1", 9], ["fish2", 9], ["claw2", 9], ["moss2", 9], ["pow2", 8], ["shell2", 5]],

    label: "芦苇沼泽",
    kind: "lake",
    action: "herb",
    actionLabel: "采药",
    scene:
      "a misty reed marsh at dusk with dark still water, tall reeds, floating glowing spores, bones half sunk in the mud",
    min: 49,
    max: 73,
    local: false,
    desc: "翠谷西南的芦苇荡，水是黑的，芦苇比人高。走进去听不见外头的声，只有水下面有东西在动。骨头和角常泡在泥里。",
    souvenir: [
      ["reed", "一根空心的芦苇"],
      ["bone", "沼泽里捡的碎骨"],
    ],
  },
  {
    id: "mysticmine",
    terrain: "mine", // 地形类型（用户 m05364）
    // 2026-11-13 用户 m20052 交回的新采集点（redcliff）。
    tier: 2,
    level: 33,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 2,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    // 2026-11-30 用户 m00546 第②条 / 2A：这个点的头目手写指定，不再按「池里最强那只」自动挑。
    bossEnemy: "cavegoblin",
    env: ["兽", "石", "矿", "火", "骨", "盐", "土", "肉", "酸", "星辉"],
    own: [["glass3", 9], ["meat2", 8], ["horn2", 6], ["bone2", 6], ["claw2", 6], ["ore2", 3], ["salt2", 3], ["ember2", 3], ["core3", 5], ["star3", 4]],

    label: "神秘矿洞",
    kind: "cave",
    action: "mining",
    actionLabel: "采矿",
    scene:
      "a deep volcanic cave with glowing red mineral veins, black obsidian walls, bone remains on the floor, faint steam, embers drifting",
    min: 66,
    max: 95,
    local: false,
    desc: "赤岩崖下那个没人敢进的洞。往里走越来越热，岩壁上的红纹自己会亮，地上散着巨大的骨头和黑色的玻璃状石头。",
    souvenir: [
      ["emberstone", "一块还温着的石头"],
      ["claw", "矿洞里的兽爪印化石"],
    ],
  },
  {
    id: "abandonmine",
    terrain: "mine", // 地形类型（用户 m05364）
    // 2026-11-13 用户 m20052 交回的新采集点（redcliff）。
    tier: 2,
    level: 20,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 2,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["石", "矿", "土", "星辉", "灵", "酸", "盐"],
    own: [["ore2", 9], ["coral2", 8], ["salt2", 8], ["stone3", 8], ["stone2", 8], ["glass3", 4]],

    label: "废弃矿洞",
    kind: "cave",
    action: "mining",
    actionLabel: "采矿",
    scene:
      "an abandoned mine tunnel with rotting wooden supports, rusted rails and a broken cart, dim lantern glow, dust in the air",
    min: 42,
    max: 63,
    local: false,
    desc: "矿脉挖空之后就被扔下的坑道，木支架歪着，铁轨锈成一条褐线。矿车还翻在道边，里头说不定还能翻出点东西。",
    souvenir: [
      ["rail", "一小段锈铁轨"],
      ["pick", "断掉的镐头"],
    ],
  },
  {
    id: "highforest",
    terrain: "forest", // 地形类型（用户 m05364）
    // 2026-11-13 用户 m20052 交回的新采集点（redcliff）。
    tier: 2,
    level: 23,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 2,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["草", "果", "木", "菌", "盐", "风", "肉", "羽", "晶", "树脂"],
    own: [["resin2", 9], ["moon2", 6], ["glow2", 6], ["wood2", 5], ["melon2", 5], ["peach2", 5], ["apple2", 5], ["pow2", 4]],

    label: "高地森林",
    kind: "forest",
    action: "herb",
    actionLabel: "采药",
    scene:
      "a high forest on a red cliff plateau, pines growing out of red rock, sea wind bending the branches, wild fruit and mushrooms, wide sky",
    min: 49,
    max: 73,
    local: false,
    desc: "赤岩崖顶上那片林子，树都长在红石头缝里，被海风吹得往一边歪。果子、菌子和药草都有，就是走上去费劲。",
    souvenir: [
      ["cone", "红岩上的松果"],
      ["bark", "被风吹裂的树皮"],
    ],
  },
  {
    id: "silverbeach",
    terrain: "sea", // 地形类型（用户 m05364）
    // 2026-11-13 用户 m20052 交回的新采集点（redcliff）。
    tier: 1,
    level: 8,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["水", "海"],
    own: [["ink1", 9], ["milk1", 9], ["fish1", 9], ["cap3", 9], ["slime2", 9], ["water1", 9], ["moss3", 9], ["shell1", 7], ["salt1", 7]],

    label: "银沙海滩",
    kind: "sea",
    action: "fishing",
    actionLabel: "赶海",
    scene:
      "a pale silver sand beach at low tide, wide flat wet sand reflecting the sky, gentle waves, scattered shells, bright soft light",
    min: 30,
    max: 49,
    local: false,
    desc: "港口东边那片沙子颜色发白的滩，退潮之后能走出很远。水浅浅的一层，蹲下来就能摸到鱼和贝壳。",
    souvenir: [
      ["sand", "一小袋银白沙"],
      ["star", "沙滩上的海星"],
    ],
  },
  {
    id: "oldlight",
    terrain: "sea", // 地形类型（用户 m05364）
    // 2026-11-13 用户 m20052 交回的新采集点（redcliff）。
    tier: 1,
    level: 14,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["药", "菌", "海", "灵", "星辉", "珍珠", "树脂"],
    own: [["shell1", 9], ["salt1", 9], ["cap2", 9], ["cap1", 9], ["cap3", 9]],

    label: "老旧灯塔",
    kind: "sea",
    action: "herb",
    actionLabel: "翻找",
    scene:
      "an abandoned stone lighthouse on a sea cliff, broken lantern room, salt-crusted walls, moss and mushrooms in the damp corners, grey sea below",
    min: 35,
    max: 54,
    local: false,
    desc: "赤崖港北边那座废弃的小灯塔，楼梯塌了一半。海风进得去，里面潮得很，墙角长满菌子和苔，地上还落着珍珠似的碎石。",
    souvenir: [
      ["glass", "灯室的碎玻璃"],
      ["moss", "墙角的湿苔"],
    ],
  },

  // ── 用户 m04249 在区域编辑器里新加的三座城，各自的近郊 ──
  {
    id: "mosstonelake",
    terrain: "lake", // 地形类型（用户 m05364）
    tier: 1,
    level: 9,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["水", "鱼", "海", "草", "菌", "石"],
    own: [["water1", 10], ["fish1", 9], ["moss3", 8], ["reed1", 7], ["shell1", 6], ["cap3", 5], ["grass2", 5]],

    label: "苔石浅滩",
    kind: "lake",
    action: "fishing",
    actionLabel: "钓鱼",
    scene:
      "a shallow lakeshore at the foot of a small blue-roofed town: flat wet stones covered in green moss, reeds, clear shallow water over a stony bottom, soft morning haze",
    min: 31,
    max: 50,
    local: false,
    desc: "镇子西边的浅滩，石头被水磨得溜圆，上面一层绿苔。水只到小腿，光脚下去能摸到贝壳，鱼从指缝里溜走。",
    souvenir: [
      ["pebble", "一块长满苔的圆石"],
      ["shell", "浅滩里的小贝壳"],
    ],
  },
  {
    id: "mosstonepier",
    terrain: "lake", // 地形类型（用户 m05364）
    tier: 1,
    level: 7,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["水", "鱼", "海", "兽", "草"],
    own: [["fish1", 10], ["shell1", 9], ["water1", 7], ["reed1", 6], ["slime2", 5]],

    label: "湖口木桩",
    kind: "lake",
    action: "fishing",
    actionLabel: "钓鱼",
    scene:
      "old wooden mooring posts in calm lake water beside stone steps, two small rowboats tied up, ripples and reflections, distant snow peaks, warm afternoon light",
    min: 26,
    max: 43,
    local: false,
    desc: "码头尽头那几根泡得发黑的木桩，鱼喜欢聚在桩子背阴的一侧。坐在桩上晃腿，一下午能钓上来小半桶。",
    souvenir: [
      ["rope", "一截旧缆绳"],
      ["fish", "一条小湖鱼"],
    ],
  },
  {
    id: "mosstonetrail",
    terrain: "forest", // 地形类型（用户 m05364）
    tier: 1,
    level: 16,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["草", "木", "果", "花", "药", "菌", "石"],
    own: [["grass2", 9], ["reed1", 9], ["flower1", 5], ["cap2", 4], ["ice1", 4], ["cap1", 4], ["cap3", 4], ["stone1", 4]],

    label: "北岭小径",
    kind: "forest",
    action: "herb",
    actionLabel: "采药",
    scene:
      "a narrow dirt trail climbing into wooded hills behind a lakeside town, mossy stone walls, wildflowers and berry bushes, dappled light, mountains far above",
    min: 37,
    max: 57,
    local: false,
    desc: "镇子北面那条上山的土路，两边是半塌的矮石墙。走得越往上树越密，路边全是野花和挂着果的灌木。",
    souvenir: [
      ["flower", "路边摘的野花"],
      ["stone", "矮墙上掉下的石块"],
    ],
  },
  {
    id: "mosstonestone",
    terrain: "cliff", // 地形（用户 m00668 在编辑器里改成悬崖）
    tier: 2,
    level: 24,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 2,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["石", "矿", "土", "火", "晶"],
    own: [["stone2", 10], ["ore2", 8], ["clay1", 7], ["stone3", 6], ["glass3", 4]],

    label: "魔导矿区",
    kind: "cliff",
    action: "mining",
    actionLabel: "挖矿",
    scene:
      "a magitech quarry cut into a rocky cliff outside a small lakeside town: exposed rock layers threaded with clusters of glowing blue crystals, wooden scaffolding and rope ladders on the cliff face, old crates, dry warm light",
    min: 50,
    max: 74,
    local: false,
    desc: "镇外那片被挖了半边的崖壁，石层里夹着成串的蓝晶，敲开来会自己亮。崖面上搭着木架子和绳梯，旧箱子还堆在底下。",
    souvenir: [
      ["stone", "一片有纹路的碎石"],
      ["crystal", "夹层里的小晶粒"],
    ],
  },
  {
    id: "ambermine",
    terrain: "mine", // 地形类型（用户 m05364）
    tier: 2,
    level: 32, // 用户 m00668 在编辑器里改成三阶
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 2,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["矿", "石", "火", "机", "土"],
    own: [["glass3", 9], ["ore2", 8], ["gear2", 4], ["ember2", 3], ["coral2", 3], ["stone3", 3], ["sulphur2", 3], ["stone2", 3]],

    label: "旧矿道口 (西)",
    kind: "mine",
    action: "mining",
    actionLabel: "挖矿",
    scene:
      "the mouth of an abandoned mine in a snowy mountainside, timber supports, rusted rails, warm orange glow spilling from the entrance, snow outside",
    min: 59,
    max: 84,
    local: false,
    desc: "钢门西侧那段早就不再出矿的旧道，木支架还立着，铁轨上结着一层薄霜。往里走十几步，热气就从石缝里透出来。",
    souvenir: [
      ["ore", "一块旧矿道里的矿石"],
      ["nail", "锈掉的矿道道钉"],
    ],
  },
  {
    id: "amberlumber",
    terrain: "cliff", // 地形（用户 m00668 改成悬崖）
    tier: 1,
    level: 19, // 用户 m00668 改成二阶
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["木", "草", "冰", "石", "药"],
    own: [["wood1", 10], ["branch1", 8], ["leaf1", 7], ["snow1", 6], ["ice1", 4]],

    label: "门外料场",
    kind: "field",
    action: "herb",
    actionLabel: "翻找",
    scene:
      "a timber yard just outside a huge steel gate in the snow: stacked logs and planks, sawdust, icicles, a few crates, cold blue daylight",
    min: 40,
    max: 60,
    local: false,
    desc: "钢门外的一小片料场，堆着没来得及搬进去的木料和板材。雪落在木堆顶上积成一层白，底下的木头还是干的。",
    souvenir: [
      ["plank", "一小块边角木料"],
      ["ice", "木堆底下的一截冰凌"],
    ],
  },
  {
    id: "ambersnow",
    terrain: "cave", // 地形（用户 m00668 改成洞穴）
    tier: 2,
    level: 31,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["冰", "石", "矿", "火", "晶", "光"],
    own: [["ice2", 9], ["ore2", 3], ["frostmoss2", 3], ["glass3", 3], ["ember2", 3], ["coral2", 3], ["stone3", 2], ["sulphur2", 2]],

    label: "旧矿道口 (东)",
    kind: "cave",
    action: "mining",
    actionLabel: "挖矿",
    scene:
      "a snow slope below a mountain gate at dusk, exposed black rock and glittering crystal veins, footprints, cold wind, warm light leaking from behind",
    min: 60,
    max: 86,
    local: false,
    desc: "钢门外那条往下的雪道，雪被踩得结实。路边露出来的黑岩里夹着晶脉，敲开一层，底下还是热的。",
    souvenir: [
      ["crystal", "雪道边敲下的晶体"],
      ["obsidian", "一块黑亮的碎石"],
    ],
  },
  {
    id: "amberpeak",
    terrain: "mountain", // 地形类型（用户 m05364）
    tier: 2,
    level: 34,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["冰", "草", "花", "光", "菌", "星", "魔"],
    own: [["glow2", 9], ["moon2", 9], ["pow2", 9], ["flower2", 8], ["frostmoss2", 8], ["ice2", 3], ["flower3", 3], ["plume2", 2]],

    label: "顶部雪峰",
    kind: "mountain",
    action: "herb",
    actionLabel: "采药",
    scene:
      "a high snowy ridge above a smoking mountain town, blue-white snow, rare glowing plants pushing through the crust, thin cold air, pale sky",
    min: 66,
    max: 95,
    local: false,
    desc: "城北那道雪脊，风大得站不稳。雪壳底下压着些会自己发亮的草，得趴在雪上才看得见。",
    souvenir: [
      ["flower", "雪里开的一朵小花"],
      ["crystal", "冻在雪里的一块冰晶"],
    ],
  },
  {
    id: "deercreekbridge",
    terrain: "river", // 地形类型（用户 m05364）
    tier: 1,
    level: 11,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["水", "鱼", "草", "兽", "石"],
    own: [["fish1", 10], ["water1", 8], ["slime2", 6], ["moss3", 6], ["shell1", 5]],

    label: "木桥溪口",
    kind: "spring",
    action: "fishing",
    actionLabel: "钓鱼",
    scene:
      "a small wooden footbridge over a clear forest stream among giant trees, wet stones, ferns, shallow pools, green filtered light",
    min: 31,
    max: 49,
    local: false,
    desc: "木桥底下的溪水很浅，石头把水切成一片一片。鱼就藏在桥墩背面的阴影里，人一靠近就散开。",
    souvenir: [
      ["pebble", "溪底的小石子"],
      ["fish", "桥下摸到的小鱼"],
    ],
  },
  {
    id: "deercreekmush",
    terrain: "mountain", // 地形（用户 m00668 改成山地）
    tier: 1,
    level: 11,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["菌", "草", "木", "花", "药"],
    own: [["cap1", 10], ["cap2", 9], ["cap3", 8], ["moss3", 7], ["herb1", 6], ["leaf1", 6]],

    label: "蘑菇坡",
    kind: "mountain",
    action: "herb",
    actionLabel: "采药",
    scene:
      "a mossy slope littered with mushrooms under enormous trees, fallen leaves, soft light shafts, tiny glowing fungi, damp green ground",
    min: 32,
    max: 51,
    local: false,
    desc: "溪边那片缓坡，落叶积了厚厚一层，蘑菇一丛一丛往外冒。踩上去软得像垫子，走到深处还能看见发光的菌。",
    souvenir: [
      ["mushroom", "一朵小蘑菇"],
      ["spore", "会发微光的孢子"],
    ],
  },
  {
    id: "deercreeklog",
    terrain: "cliff", // 地形（用户 m00668 改成悬崖）
    tier: 2,
    level: 20,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 2,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["木", "菌", "草", "药", "树脂"],
    own: [["wood2", 9], ["bark2", 8], ["cap2", 7], ["herb2", 6], ["resin2", 5], ["moss2", 5]],

    label: "倒木林",
    kind: "cliff",
    action: "herb",
    actionLabel: "采药",
    scene:
      "a forest floor strewn with huge fallen logs among giant trees, thick moss, shelf fungi on the bark, resin beads, dim cool light",
    min: 46,
    max: 69,
    local: false,
    desc: "几棵倒下的巨木横在林子里，树皮上长满了层叠的菌。木头上还在渗琥珀色的树胶，蹭到手上黏得洗不掉。",
    souvenir: [
      ["resin", "一小块琥珀色的树胶"],
      ["bark", "一片带纹的树皮"],
    ],
  },
  {
    id: "deercreektrail",
    terrain: "mountain", // 地形类型（用户 m05364）
    tier: 2,
    level: 22,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["石", "矿", "土", "木"],
    own: [["stone2", 9], ["ore2", 8], ["stone3", 6], ["clay1", 6], ["bark2", 5]],

    label: "阳光山坡",
    kind: "mountain",
    action: "mining",
    actionLabel: "挖矿",
    scene:
      "a switchback dirt trail climbing between giant tree trunks, exposed rock and roots, stone steps, misty valley below",
    min: 46,
    max: 69,
    local: false,
    desc: "绕着巨木往上盘的一条土路，树根把路面顶得高低不平。路边露出来的岩层被水冲得干净，敲一敲就有石屑掉下来。",
    souvenir: [
      ["stone", "路边的一块彩石"],
      ["root", "一段盘在路上的树根"],
    ],
  },
  {
    id: "deercreekcreek",
    terrain: "river", // 地形类型（用户 m05364）
    tier: 1,
    level: 17,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["水", "鱼", "兽", "光", "海"],
    own: [["fish1", 9], ["milk1", 6], ["slime2", 6], ["shell1", 3], ["salt1", 3], ["ink1", 2], ["cap3", 2], ["water1", 2]],

    label: "溪水上游",
    kind: "spring",
    action: "fishing",
    actionLabel: "钓鱼",
    scene:
      "the upper reach of a clear stream in an ancient forest: fast cold water over rocks, small pools, mossy banks, shafts of light through huge trunks",
    min: 40,
    max: 61,
    local: false,
    desc: "往上游走，溪水变得又窄又急，石头缝里卡着从上面冲下来的东西。水凉得刺手，鱼倒是比下游的肥。",
    souvenir: [
      ["shell", "上游冲下来的贝壳"],
      ["stone", "被水磨圆的石头"],
    ],
  },
  // ── 2026-11-14 用户在采集点编辑器里新摆的 5 个点（原 id 是编辑器默认的 spot1/spot2）──
  // 草稿 state/map-drafts.json 已同步改成下面这些语义 id，两边必须对得上，否则点了没反应。
  {
    id: "mosstoneswamp",
    terrain: "marsh",
    tier: 2,
    level: 33,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    // 2026-11-30 用户 m00546 第②条 / 2A：这个点的头目手写指定，不再按「池里最强那只」自动挑。
    bossEnemy: "marshwolf",
    env: ["水", "风", "魔", "兽", "鱼", "草", "花", "果", "菌", "盐"],
    own: [["pow2", 9], ["fish2", 8], ["eel1", 8], ["moss2", 7], ["glow2", 4], ["salt2", 4], ["plume2", 3], ["feather2", 3]],

    label: "落日沼泽",
    kind: "lake",
    action: "herb",
    actionLabel: "采集",
    scene:
      "a dusk marsh in the low ground behind a lakeside town: black still water between tall reeds, half-sunk bones, drifting glowing spores, a low red sun on the water",
    min: 64,
    max: 92,
    local: false,
    desc: "镇子南边地势最低的那片水洼，芦苇比人高。太阳一落，水面就红得像烧起来，走着走着脚底下会踩到泡烂的骨头。",
    souvenir: [
      ["reed", "一根乌黑的芦苇"],
      ["bone", "沼泽里泡软的骨片"],
    ],
  },
  {
    id: "mosstonebackwoods",
    terrain: "forest",
    tier: 1,
    level: 17,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["风", "魔", "灵", "矿", "石", "木", "草", "花", "果", "兽"],
    own: [["grass2", 9], ["reed1", 9], ["ink1", 5], ["scrap1", 5], ["flower1", 5], ["ice1", 4], ["stone1", 4], ["sand1", 4]],

    label: "后山森林",
    kind: "forest",
    action: "herb",
    actionLabel: "采集",
    scene:
      "a quiet deep forest behind a lakeside town: tall mixed trees, thick leaf litter, scattered pale mushrooms and fallen logs, cool green shade, faint wind through branches",
    min: 41,
    max: 63,
    local: false,
    desc: "镇子背后的那片林子，进去没多久就听不见镇上的声音了。落叶积得厚，踩下去没声，风从树顶过去的时候才响一下。",
    souvenir: [
      ["leaf", "一片宽大的落叶"],
      ["feather", "林子里捡的羽毛"],
    ],
  },
  {
    id: "amberbackhill",
    terrain: "forest",
    tier: 2,
    level: 27,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["冰", "兽", "木", "草", "石", "矿"],
    own: [["frostmoss2", 9], ["ore2", 4], ["ice2", 4], ["resin2", 3], ["coral2", 3], ["wood2", 3], ["stone3", 3], ["stone2", 3]],

    label: "后山雪林",
    kind: "forest",
    action: "herb",
    actionLabel: "采集",
    scene:
      "a snowy conifer forest at the back of a mountain town: tall firs loaded with snow, dark mossy stones, a narrow trodden path, cold blue-grey light, thin fog between trunks",
    min: 54,
    max: 79,
    local: false,
    desc: "钢门后面那条路上的雪林，冷杉一层压一层，枝上的雪抖一下就落一片。树根底下藏着冻得发白的苔，得用手扒开雪才看得见。",
    souvenir: [
      ["moss", "冻在树根下的白苔"],
      ["cone", "一颗结冰的松果"],
    ],
  },
  {
    id: "deercreekferry",
    terrain: "river",
    tier: 1,
    level: 5,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: false,
    env: ["兽", "鱼", "草", "水", "风", "甜", "晶"],
    own: [["fish1", 9], ["moss3", 6], ["milk1", 6], ["slime2", 6], ["ink1", 2], ["tail1", 2], ["meat1", 2], ["fang1", 2]],

    label: "下游渡口",
    kind: "spring",
    action: "fishing",
    actionLabel: "钓鱼",
    scene:
      "a wide river ferry landing in an ancient forest: broad dark green water, a low wooden dock and one old rowboat, wet posts with rope coils, mossy banks, warm light through the giant trunks",
    min: 19,
    max: 33,
    local: false,
    desc: "溪水汇进大河的地方，水面一下子宽了。岸边扎着个矮木台，拴着一条旧船，桩子上缠满了湿绳。",
    souvenir: [
      ["pebble", "渡口边磨圆的石子"],
      ["fish", "木台底下钓上来的鱼"],
    ],
  },
  {
    id: "deercreekgreatwood",
    terrain: "forest",
    tier: 2,
    level: 31,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 1,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    // 2026-11-30 用户 m00546 第②条 / 2A：这个点的头目手写指定，不再按「池里最强那只」自动挑。
    bossEnemy: "vine",
    env: ["木", "菌", "草", "花", "兽", "灵", "光"],
    own: [["glow2", 9], ["flower2", 8], ["flower3", 3], ["resin2", 3], ["wood2", 3], ["bark2", 3], ["plume2", 2], ["dew2", 2]],

    label: "巨树林",
    kind: "forest",
    action: "herb",
    actionLabel: "采集",
    scene:
      "a clearing deep inside an ancient giant forest: enormous trunks ringing an open floor of soft moss and scattered light, one moss-covered stump in the middle, very still",
    min: 58,
    max: 83,
    local: false,
    desc: "巨木城最深处那一圈老树围出来的空地，树龄比城还长。地面上落着几百年积起来的松针，踩不出声。",
    souvenir: [
      ["bark", "一片比人还高的树皮"],
      ["spore", "停在手心里的光点"],
    ],
  },
  {
    id: "eldergrove",
    terrain: "forest",
    tier: 5,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 4,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    env: ["木","草","灵","光","药","菌","羽","兽"],
    own: [["spiritwood5",9],["phoenixfeather5",5],["herb4",7],["wood3",6],["glow3",6],["glow3",4],["flower4",5],["essence3",3]],
    label: "古树结界",
    kind: "forest",
    action: "herb",
    actionLabel: "采集",
    scene:
      "a ring of colossal ancient trees whose roots form a natural archway: soft golden motes drifting in the air, moss so deep it swallows footsteps, shafts of light falling from a canopy far overhead",
    min: 80,
    max: 105,
    local: false,
    desc: "巨木城最深处那圈老树再往里，树根互相缠成了拱门。走进去风声忽然就没了，光点像活的似的在半空飘，落脚的地方全是几百年的苔。",
    souvenir: [["seedling","会发光的树芽"],["rune","树皮上的旧刻痕"]],
  },
  {
    id: "worldroot",
    terrain: "forest",
    tier: 6,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 5,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    env: ["木","光","灵","草","药","星辉"],
    own: [["worldbark6",8],["worldstone6",6],["lifeseed6",5],["soulgem6",3],["spiritwood5",6],["aether5",4]],
    label: "世界树根",
    kind: "forest",
    action: "herb",
    actionLabel: "采集",
    scene:
      "the immense root system of a world tree breaking through the earth: roots as wide as roads, glowing veins of light running along the bark, a silent cathedral-like cavern beneath",
    min: 140,
    max: 175,
    local: false,
    desc: "世界树的根从土里拱出来，粗得能当路走。树皮底下有光在慢慢流动，走进根与根之间的空处，安静得像进了殿堂。",
    souvenir: [["bark","世界树的一小块皮"],["light","根缝里漏下来的一线光"]],
  },
  {
    id: "magmaforge",
    terrain: "mine",
    tier: 5,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 4,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    env: ["矿","石","火","晶","土","金","机"],
    own: [["stariron5",8],["thunderore5",6],["bloodamber5",5],["obs3",7],["ore4",6],["fire3",6],["goldsand5",4]],
    label: "熔岩锻炉",
    kind: "cave",
    action: "mining",
    actionLabel: "采矿",
    scene:
      "a vast underground forge chamber open to a river of lava: enormous rusted anvils, chains hanging from the ceiling, molten orange light reflecting off black basalt walls",
    min: 85,
    max: 110,
    local: false,
    desc: "铁石城最底下那层，岩浆在沟里淌成一条河。废掉的铁砧比人还高，链子从顶上垂下来，整间屋子被烤得发红。",
    souvenir: [["ingot","没炼完的一块铁"],["hammer","断了的锤头"]],
  },
  {
    id: "emberdeep",
    terrain: "mountain",
    tier: 5,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 4,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    env: ["火","石","矿","兽","骨","硫","土"],
    own: [["stariron5",7],["bloodamber5",5],["fire3",8],["ember2",6],["obs3",6],["ember2",5],["bone3",4]],
    label: "余烬深谷",
    kind: "mountain",
    action: "mining",
    actionLabel: "凿矿",
    scene:
      "a deep volcanic valley filled with drifting ash and glowing embers: jagged black rock formations, thin smoke rising from cracks, a dull red sky",
    min: 85,
    max: 110,
    local: false,
    desc: "山谷里飘着一层灰，风一过就有火星子亮起来。石头全是黑的，裂缝里还在冒烟，天是暗红的。",
    souvenir: [["ember","捏在手里还烫的余烬"],["stone","被烧裂的石头"]],
  },
  {
    id: "cinderrift",
    terrain: "cliff",
    tier: 5,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 4,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    env: ["火","石","风","骨","兽","矿"],
    own: [["phoenixfeather5",6],["stariron5",6],["bone3",6],["ember2",5],["fire3",5],["feather3",4]],
    label: "灰烬断崖",
    kind: "cliff",
    action: "mining",
    actionLabel: "挖矿",
    scene:
      "a sheer volcanic cliff face above a sea of ash: burnt-out bird nests wedged in the rock, faint sparkles drifting upward, wind carrying grey flakes",
    min: 88,
    max: 112,
    local: false,
    desc: "整面崖被烧得发黑，崖缝里卡着烧焦的鸟窝，风卷着灰色的碎屑往上飘。据说有火鸟在这一带落过。",
    souvenir: [["feather","烧不掉的羽毛"],["ash","一小袋灰"]],
  },
  {
    id: "glacierheart",
    terrain: "cave",
    tier: 5,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 4,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    env: ["冰","晶","水","灵","骨","石"],
    own: [["frostcore5",8],["moontear5",5],["ice4",6],["ice3",6],["crystal1",6],["gem2",4],["water2",5]],
    label: "冰河之心",
    kind: "cave",
    action: "mining",
    actionLabel: "采矿",
    scene:
      "a vast ice cavern deep inside a glacier: towering blue crystal formations, frozen waterfalls, pale light refracting through the ice, frost hanging in the still air",
    min: 80,
    max: 105,
    local: false,
    desc: "冰川最里头那个洞，冰柱从顶上一路长到地上，蓝色的光在里头折来折去。冻住的瀑布还挂着，空气里全是细霜。",
    souvenir: [["ice","一块透蓝的冰"],["crystal","冰里冻着的晶体"]],
  },
  {
    id: "starfallcrater",
    terrain: "mountain",
    tier: 6,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 5,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    env: ["星","石","火","晶","星辉","光","矿"],
    own: [["starfall6",8],["eternal6",4],["moontear5",6],["starstone3",6],["star3",6],["gem2",5],["aether5",4]],
    label: "坠星坑",
    kind: "mountain",
    action: "mining",
    actionLabel: "凿矿",
    scene:
      "a huge impact crater on a barren plateau: glassy black rock melted into strange shapes, fragments of a fallen star still glowing faintly at the center, a sky full of unfamiliar stars",
    min: 150,
    max: 190,
    local: false,
    desc: "一整片台地被砸出一个大坑，坑底的石头被烧成了玻璃，边缘还在隐隐发亮。站在坑里抬头，天上的星星多得不像话。",
    souvenir: [["shard","一块星落的碎片"],["sand","坑底的玻璃砂"]],
  },
  {
    id: "dragonspire",
    terrain: "mountain",
    tier: 6,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 5,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    env: ["龙","冰","火","骨","矿","星辉","风","羽"],
    own: [["dragonheart6",6],["titanbone6",5],["dragonbone5",7],["abyssscale5",5],["ice4",6],["dragon4",5]],
    label: "龙脊峰",
    kind: "mountain",
    action: "mining",
    actionLabel: "凿矿",
    scene:
      "the summit of an impossibly tall stone spire wrapped in storm clouds: enormous fossilized dragon ribs forming the mountain crest, lightning flickering between them, snow whipping sideways",
    min: 160,
    max: 200,
    local: false,
    desc: "山峰高得云都在半腰。整条山脊是化石了的龙骨，一根根撑起来，雷在骨缝之间闪。风夹着雪横着刮。",
    souvenir: [["scale","龙骨上的一片鳞"],["horn","断了的龙角尖"]],
  },
  {
    id: "starlitmire",
    terrain: "marsh",
    tier: 5,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 4,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    env: ["星","水","草","灵","鱼","菌","酸","星辉"],
    own: [["moontear5",6],["aether5",4],["magic3",5],["star3",6],["glow3",5],["moss3",5],["fish3",4]],
    label: "星落沼泽",
    kind: "lake",
    action: "herb",
    actionLabel: "采药",
    scene:
      "a vast marsh under a sky of drifting stars: still black water mirroring the light, floating luminous plants, half-sunken stone pillars wrapped in glowing moss",
    min: 75,
    max: 100,
    local: false,
    desc: "沼泽的水面黑得像镜子，把天上的星全照了下来，分不清哪边是天。水里有会发光的草，塌了一半的石柱泡在里头，长满了亮苔。",
    souvenir: [["star","水面上捞起的一颗星影"],["moss","会亮的苔"]],
  },
  {
    id: "mirrorabyss",
    terrain: "lake",
    tier: 6,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 5,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    env: ["水","灵","海","星辉","魔","珍珠","光"],
    own: [["soulgem6",6],["voidcore6",5],["moontear5",6],["pearl3",6],["essence3",5],["magic3",5],["deepcoral3",4]],
    label: "镜渊",
    kind: "lake",
    action: "fishing",
    actionLabel: "钓鱼",
    scene:
      "a perfectly circular black lake that reflects nothing: no sky, no clouds, just pure darkness below the surface, thin white mist crawling over the water, dead silent",
    min: 145,
    max: 180,
    local: false,
    desc: "月镜湖底下还有一层水，圆得像用圆规画出来的。它什么都不照——天、云、月亮，一概没有，水面底下就是纯粹的黑。雾贴着水皮爬。",
    souvenir: [["mirror","照不出人的一片水面"],["pearl","从深渊里捞的珠"]],
  },
  {
    id: "hollowdeep",
    terrain: "cave",
    tier: 5,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 4,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    env: ["兽","骨","矿","晶","灵","魔","土"],
    own: [["abyssscale5",6],["voidbloom5",5],["core3",7],["bone3",7],["gem2",4],["obs3",6],["essence3",4]],
    label: "深穴",
    kind: "cave",
    action: "mining",
    actionLabel: "采矿",
    scene:
      "a bottomless cavern descending in tiers of broken stone: pale phosphorescent growth on the walls, a faint wind rising from below, bones scattered on the ledges",
    min: 78,
    max: 103,
    local: false,
    desc: "翠谷村底下裂开的一道深穴，一层一层往下塌。石壁上长着惨白的菌光，底下一股风往上吹，平台边上散着不知道什么的骨头。",
    souvenir: [["bone","深穴里捡的骨头"],["stone","发着微光的石头"]],
  },
  {
    id: "abyssgate",
    terrain: "ruins",
    tier: 6,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 5,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    env: ["魔","矿","骨","灵","晶","星辉","火"],
    own: [["abyssgate6",7],["voidcore6",5],["soulgem6",4],["eternal6",3],["obs3",6],["core3",6],["bone3",5]],
    label: "深渊之门",
    kind: "ruin",
    action: "mining",
    actionLabel: "翻找",
    scene:
      "a colossal stone gate standing alone in a wasteland: carved with eye-like symbols, a thin vertical seam of absolute darkness in the middle, rubble of a lost civilization all around",
    min: 155,
    max: 190,
    local: false,
    desc: "荒地上孤零零立着一座石门，高得看不到顶，门上刻满了像眼睛的符号。门中间那道缝是纯黑的，凑近了看会觉得它在往外吸。四周全是塌掉的石头。",
    souvenir: [["rune","门上掉下来的刻纹石"],["dust","门缝里飘出的灰"]],
  },
  {
    id: "voidloom",
    terrain: "dungeon",
    tier: 6,
    // 一趟最多连战几场（用户 m02585「越高级的采集点…轮数就越多」）
    battles: 5,
    // 有没有头目（用户 m02585「额外加个boss选项，如果有boss就更难打」）
    boss: true,
    env: ["魔","灵","晶","机","星辉","光"],
    own: [["voidcore6",7],["eternal6",5],["aether5",6],["core3",6],["gear2",6],["magic3",5],["essence3",5]],
    label: "虚空织机",
    kind: "dungeon",
    action: "mining",
    actionLabel: "采矿",
    scene:
      "an impossible chamber where the walls dissolve into starless void: a vast ring of floating stone gears turning soundlessly, threads of pale light strung between them",
    min: 165,
    max: 200,
    local: false,
    desc: "这间屋子的墙没有边，往外就是纯粹的虚空。半空中悬着一整圈巨大的石齿轮，转起来没有一点声音，齿轮之间拉着几缕发白的光，像在织什么东西。",
    souvenir: [["gear","还在慢慢转的小齿轮"],["thread","一根光做的线"]],
  },

  {
    id: "frostaltar",
    terrain: "mountain",
    tier: 4,
    battles: 4,
    boss: true,
    env: ["冰", "晶", "矿", "光", "骨", "兽", "灵"],
    own: [
      ["ice4", 8],
      ["ice3", 9],
      ["frostcore5", 4],
      ["crystal1", 8],
      ["gem2", 7],
      ["bone3", 7],
      ["moontear5", 3]
    ],
    label: "霜祭台",
    kind: "mountain",
    action: "mining",
    actionLabel: "凿冰",
    scene: "a frozen stone altar on a high mountain ridge, ice-encrusted pillars circling it, pale light bleeding from cracks in the rock, wind and drifting snow, tiny human scale",
    min: 85,
    max: 115,
    local: false,
    desc: "山脊上垒起来的一座石台，不知道是谁造的。台面结着一层冰壳，敲开里面是空的，往下黑得看不见底。凑近了耳朵会发麻。",
    souvenir: [
      ["frost", "霜祭台上的冰壳"],
      ["stone", "台阶上刻着纹的石块"]
    ]
  },
  {
    id: "embercave",
    terrain: "cave",
    tier: 4,
    battles: 4,
    boss: true,
    env: ["火", "矿", "石", "硫", "兽", "骨", "魔"],
    own: [
      ["fire3", 9],
      ["ore4", 3],
      ["obs3", 8],
      ["ore3", 8],
      ["ember2", 9],
      ["sulphur2", 7],
      ["core3", 6],
      ["bone3", 6]
    ],
    label: "熔火洞穴",
    kind: "cave",
    action: "mining",
    actionLabel: "采矿",
    scene: "a cave interior with molten fissures glowing orange in the rock walls, ember sparks drifting up, dark obsidian formations, smoke haze, tiny human scale",
    min: 90,
    max: 120,
    local: false,
    desc: "洞里常年一股硫味，岩壁上裂着好几道发亮的口子，热浪一阵一阵地扑出来。地上散着黑得发亮的石头，捡起来还烫手。",
    souvenir: [
      ["ember", "熔火洞穴里没烧尽的炭"],
      ["stone", "一块温热的黑石"]
    ]
  },
  {
    id: "moonshrine",
    terrain: "ruins",
    tier: 4,
    battles: 4,
    boss: true,
    env: ["光", "星", "灵", "骨", "石", "魔", "晶"],
    own: [
      ["moonstone3", 8],
      ["moontear5", 4],
      ["starstone3", 7],
      ["gem2", 7],
      ["crystal1", 7],
      ["bone3", 7],
      ["essence3", 6],
      ["magic3", 5]
    ],
    label: "月沉神殿",
    kind: "ruins",
    action: "herb",
    actionLabel: "翻找",
    scene: "a ruined moon temple open to the night sky, broken columns and a cracked white stone floor, moonlight pooling in the center, faint drifting motes of light, tiny human scale",
    min: 88,
    max: 118,
    local: false,
    desc: "神殿没有屋顶，抬头就是天。月光落在断柱中间那块白石板上，亮得像铺了一层霜。石缝里长着会自己发光的小东西。",
    souvenir: [
      ["moonstone", "神殿地上一块发亮的白石"],
      ["dust", "柱子下积的银灰色尘"]
    ]
  },
  {
    id: "reedmaze",
    terrain: "marsh",
    tier: 4,
    battles: 4,
    boss: true,
    env: ["水", "草", "鱼", "兽", "毒", "药", "灵"],
    own: [
      ["herb4", 9],
      ["moss3", 8],
      ["fish3", 8],
      ["reed1", 9],
      ["slime2", 8],
      ["essence3", 6],
      ["water2", 8],
      ["lemon1", 8]
    ],
    label: "芦苇迷泽",
    kind: "lake",
    action: "fishing",
    actionLabel: "下网",
    scene: "an endless flooded reed marsh at dusk, tall reeds forming narrow blind channels, mist over still green water, a few dead trees, tiny human scale",
    min: 92,
    max: 122,
    local: false,
    desc: "芦苇长得比人高，进去几步就分不清方向。水面平得像块布，脚下却一直有东西在动。老渔人说别往深处走，走岔了就出不来。",
    souvenir: [
      ["reed", "迷泽里最粗的一根芦苇"],
      ["fish", "芦苇根下摸到的小鱼"]
    ]
  },
];
