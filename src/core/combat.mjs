// 采集途中的遭遇战。纯规则、纯随机，不碰 world 的状态；world.mjs 才负责扣东西。
// 设计原则：
//   · 血量直接用 energy —— 不新增资源条，打累了就是「太累不能出门」那条循环。
//   · 三结果：躲过 / 打退 / 被打退。被打退是「轻」代价：收获减半、扣精力、掉心情，不丢装备。
//   · 技能只从两处来：穿着的装备自带，或者花卷轴学会。
import { skill, skillAllowed, weaponKindOf, needSeriesOk, recipe, GENCONTENT } from "./alchemy.mjs";
import { PLACES } from "./places.mjs";
// 2026-12-09 用户 m110459「已经删除的采集点没删干净」：
// 怪物图鉴的「出没地」原来直接印 e[9] 里的全部地点名，其中 45 处是底图上
// 早撤掉的死点（沉塔遗迹之类）。判据统一走 region.isLiveSpot()。
import { isLiveSpot } from "./region.mjs";
import { vitalsMax, pickVital, costVitals } from "./vitals.mjs";
import { MAX_TIER } from "./levels.mjs";

// 攻防与怪物同比例缩小至 1/10 时，减伤常数必须同步缩放；否则防御收益会被放大十倍。
// 2026-11-24：25 太小 —— 玩家 100 级 def350 时减伤 93%，怪打不动人（模拟 0 掉血）。
// 按「def 350 → 减伤 55%」反解，取 300。
export const DEFENSE_CONSTANT = 300;

/** 出没地 id → 中文名。places.mjs 只导出 PLACES，这里建一次表就够了。 */
const PLACE_LABELS = {};
for (const p of PLACES) PLACE_LABELS[p.id] = p.label;

// 每类地点的遭遇率（百分比）。越深越危险。
// 2026-11-08 用户口径：
//   · 「地下城哥布林洞穴这种基本上就是100%」→ 深地点顶到 100 / 88
//   · 「安全区域基本上就极少遇上战斗或者怪物很弱」→ 森林边/泉眼/滩涂压到个位数
//   · 「当然丢骰子还是有可能被史莱姆打败的」→ 概率低不等于零，精力见底时照样会输
export const DANGER = {
  meadow: 6,
  forest: 14,
  spring: 8,
  backhill: 21,
  goblin: 37,
  ruins: 34,
  dungeon: 44,
  island: 10,
  starshore: 21,
  frostridge: 35,
  mirrorlake: 35,
  sunkentower: 85,
  greenhollow: 7,
  barn: 4,
  redcliff: 21,
  pinefoot: 30,
  lakeshore: 5,
  cliffbeach: 2,
  lighthouse: 6,
  icespring: 34,
  kassnow: 35,
  redridge: 34,
  dragonsleep: 40,
  foothill: 14,
  scree: 32,
  oldwall: 14,
  moonforest: 26,
  moundmirror: 28,
  fishspot: 18,
  shallowbank: 23,
  jadeforest: 31,
  reedmarsh: 28,
  mysticmine: 40,
  abandonmine: 22,
  highforest: 27,
  silverbeach: 11,
  oldlight: 17,
  // 2026-11-14 用户新摆的 5 个点（草稿 danger 直接搬过来，别落回缺省 10）
  mosstoneswamp: 35,
  mosstonebackwoods: 20,
  amberbackhill: 33,
  deercreekferry: 5,
  deercreekgreatwood: 35,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  mosstonelake: 15,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  mosstonepier: 11,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  deercreekbridge: 14,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  deercreekmush: 11,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  mosstonetrail: 22,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  mosstonestone: 27,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  amberlumber: 20,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  deercreeklog: 23,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  deercreektrail: 28,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  deercreekcreek: 18,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  ambermine: 32,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  ambersnow: 32,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  amberpeak: 41,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  eldergrove: 88,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  magmaforge: 92,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  emberdeep: 90,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  cinderrift: 87,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  glacierheart: 89,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  starlitmire: 86,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  hollowdeep: 91,
  frostaltar: 82,
  embercave: 84,
  moonshrine: 83,
  reedmaze: 80,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  worldroot: 98,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  starfallcrater: 97,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  dragonspire: 100,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  mirrorabyss: 96,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  abyssgate: 99,
  // 2026-11-16 补：编辑器草稿里一直没回写，缺省 10 让高阶点遭遇率形同虚设
  voidloom: 100,
  // ── 2026-12-25：新 13 城的 52 个野外点 ──
  pinewindgate: 23,
  pinewindgrove: 27,
  pinewindspring: 30,
  pinewindbowl: 32,
  acadlake: 25,
  acadlawn: 28,
  acadcourt: 30,
  acadstone: 33,
  stonestepmine: 26,
  stonesteprail: 29,
  stonestepgrove: 22,
  stonestepkiln: 39,
  bluebayfield: 22,
  bluebaymill: 25,
  bluebaygarden: 28,
  bluebaypond: 31,
  saltlakevein: 41,
  saltlakegrotto: 38,
  saltlakeforge: 43,
  saltlakepool: 32,
  greenstonesnow: 33,
  greenstoneice: 35,
  greenstonetor: 31,
  greenstonealtar: 42,
  goldwheatlake: 33,
  goldwheatfield: 34,
  goldwheatfall: 36,
  goldwheatpavilion: 41,
  skyportdock: 33,
  skyportyard: 35,
  skyportcloudfall: 39,
  skyportvault: 42,
  skyportbellgrass: 28,
  skyportspring: 31,
  anvilsteps: 36,
  anvilgate: 45,
  anvilbridge: 42,
  anvilpillars: 47,
  lampwicklight: 35,
  lampwickbay: 37,
  lampwickreef: 39,
  lampwicktower: 43,
  cloudtoplake: 43,
  cloudtopridge: 45,
  cloudtopcave: 47,
  cloudtopcrypt: 51,
  gullportruin: 37,
  gullportdock: 39,
  gullportfall: 41,
  gullportshrine: 44,
  duneportgarden: 38,
  duneportviolet: 40,
  duneportglen: 43,
  duneportcrystal: 46,
  pinewinddarkforest: 36,
  acadmanalialake: 46,
  acadhighland: 31,
  stonestepflowerplain: 33,
  bluebayruins: 39,
  saltlakeferry: 46,
  greenstonefrozenriver: 44,
  greenstonesummit: 47,
  goldwheatisland: 46,
  goldwheatemiria: 47,
  skyportisland: 44,
  anvilnightforest: 50,
  lampwicknightlake: 42,
  lampwicknightforest: 10,
  cloudtopwaterfall: 56,
  gullportwatchtower: 49,
  duneportflowerfall: 57,
};

// 安全区：只有弱怪，且怎么穿装备都躲不成 0 —— 骰子还是要丢的。
export const SAFE = { meadow: 1, spring: 1, starshore: 1, island: 1 };

// 深地点（≥60%）就算穿了轻装也躲不掉，只削一点点；浅地点才吃速度减免。
const DEEP = 60;

// 敌人：[id, 名称, 血量, 物攻, 魔攻, 物防, 魔防, 速度, 价值, 出没地]
// 数值口径：玩家裸装 def≈3、毕业 def≈16，所以怪物的 atk 必须远高于这个量级才有威胁。
// 出没地遵守「安全区不出硬茬」：meadow 只有苔藓团/野蜂/田鼠，spring 只有野蜂/溪鱼/巨蛙，
// starshore 只有溪鱼/礁蟹/水母。
// 2026-11-09 用户 m03197 第 4 条「每个地图的随机出怪物，每个地图多种类型」：
// 从 9 种扩到 24 种，每张图至少 2 种、深的 3~4 种，阶位由强度自动算（见 enemyTier）。
export const ENEMIES = [
  ["slime", "苔藓团", 1080, 130, 60, 20, 10, 20, 1, ["meadow", "forest", "shallowbank"], ["草", "菌", "木"]],
  ["bee", "野蜂群", 760, 190, 0, 10, 10, 120, 1, ["meadow", "forest", "spring", "moundmirror"], ["草", "花", "甜"]],
  ["fish", "咬钩的大鱼", 980, 170, 100, 30, 20, 60, 1, ["spring", "island", "starshore", "fishspot", "silverbeach"], ["鱼", "水"]],
  ["mouse", "田埂土鼠", 870, 150, 0, 30, 10, 80, 1, ["meadow", "foothill", "barn"], ["谷", "土", "兽"]],
  ["frog", "泉边巨蛙", 1410, 210, 40, 40, 20, 50, 1, ["spring", "mirrorlake", "shallowbank", "reedmarsh"], ["水", "兽"]],
  ["gull", "抢食的巨鸥", 1190, 160, 0, 20, 10, 140, 1, ["island", "starshore", "lighthouse", "oldlight", "meadow", "forest"], ["海", "羽", "风"]],
  ["jelly", "星落水母", 1520, 100, 300, 10, 60, 30, 2, ["starshore", "silverbeach"], ["海", "水", "星"]],
  // 2026-11-27 用户 m03259「选森林为什么没有飞鸟类型的怪物，补充一点」：
  // 原来森林只有一只飞鸟（高林风隼 windrider），而它是三阶 —— 编辑器 foeList() 的阶位窗口是
  // 「一阶点只放 ≤2 阶，其余 ±1 阶」，所以一阶/二阶森林点一只鸟都抽不到。补两只低阶林鸟。
  ["hedgesparrow", "篱间雀", 960, 180, 10, 20, 10, 170, 1, ["forest", "meadow", "greenhollow", "pinefoot"], ["木", "羽", "草"]],
  ["forestowl", "夜行林鸮", 3860, 290, 110, 60, 45, 130, 2, ["moonforest", "jadeforest", "highforest", "mosstonetrail", "mosstonebackwoods", "amberbackhill"], ["木", "羽", "灵"]],
  ["bat", "洞顶的蝙蝠", 1300, 230, 130, 30, 40, 100, 2, ["goblin", "dungeon", "abandonmine"], ["矿", "菌", "羽"]],
  ["snowhare", "雪原兔", 5760, 220, 0, 60, 30, 160, 2, ["kassnow", "foothill", "frostridge"], ["冰", "兽", "毛"]],
  ["icesprite", "冰晶精灵", 4160, 190, 420, 80, 220, 140, 4, ["icespring", "kassnow", "dragonsleep"], ["冰", "晶", "灵"]],
  ["crab", "礁石上的蟹", 4900, 240, 0, 190, 30, 40, 2, ["island", "starshore", "cliffbeach", "silverbeach"], ["海", "盐", "石"]],
  ["wisp", "游荡的鬼火", 5190, 100, 400, 40, 160, 90, 3, ["ruins", "dungeon", "mysticmine"], ["魔", "灵", "火"]],
  ["goblin", "哥布林", 6630, 300, 100, 80, 30, 60, 3, ["goblin", "ruins", "redridge"], ["兽", "矿", "机"]],
  ["shaman", "哥布林萨满", 6050, 160, 380, 50, 120, 70, 4, ["goblin", "reedmarsh"], ["魔", "灵", "水"]],
  ["wolf", "洞窟灰狼", 7490, 350, 0, 60, 30, 110, 3, ["backhill", "goblin", "highforest"], ["兽", "骨", "毛"]],
  ["vine", "缠人的藤蔓", 8350, 290, 60, 120, 60, 20, 3, ["forest", "jadeforest", "moonforest"], ["木", "草", "菌"]],
  ["goat", "岩角山羊", 7780, 340, 0, 110, 30, 90, 3, ["backhill", "redridge", "scree"], ["石", "兽", "骨"]],
  ["ghost", "沉塔幽灵", 6910, 130, 430, 40, 180, 80, 4, ["sunkentower", "oldwall", "oldlight"], ["灵", "魔", "星辉"]],
  ["minespider", "矿洞巨蛛", 4740, 420, 60, 140, 60, 130, 4, ["abandonmine", "mysticmine", "scree"], ["矿", "兽", "酸"]],
  ["emberbat", "火翼蝠", 4350, 290, 320, 80, 100, 150, 4, ["mysticmine", "scree", "redridge"], ["火", "羽", "矿"]],
  ["windrider", "高林风隼", 5120, 450, 130, 100, 80, 200, 4, ["highforest", "moonforest", "pinefoot", "jadeforest", "mosstonetrail", "mosstonebackwoods", "amberbackhill", "deercreekgreatwood"], ["风", "羽", "木"]],
  ["seahag", "灯塔海婆", 5990, 380, 350, 120, 160, 60, 4, ["lighthouse", "oldlight", "silverbeach"], ["海", "水", "灵"]],
  ["marshlamia", "沼泽水妖", 6190, 320, 450, 120, 200, 70, 5, ["reedmarsh", "shallowbank", "fishspot"], ["水", "魔", "兽"]],
  ["drake", "冰鳞幼龙", 6770, 480, 290, 180, 120, 80, 6, ["kassnow", "dragonsleep"], ["龙", "冰", "皮"]],
  ["golem", "碎石傀儡", 4830, 400, 0, 200, 60, 20, 4, ["backhill", "ruins", "dungeon", "scree"], ["石", "矿", "机"]],
  ["knight", "锈甲守卫", 6090, 500, 190, 240, 120, 50, 5, ["dungeon", "mysticmine"], ["机", "矿", "火"]],
  ["sentinel", "石像哨兵", 6480, 450, 100, 260, 100, 30, 5, ["ruins", "oldwall"], ["石", "矿", "光"]],
  ["shadow", "深渊之影", 5700, 320, 480, 100, 160, 120, 5, ["dungeon", "mysticmine"], ["魔", "灵", "酸"]],
  ["beast", "霜原巨兽", 7440, 530, 60, 220, 80, 60, 6, ["frostridge", "kassnow"], ["兽", "冰", "毛"]],
  ["yeti", "雪线雪怪", 8410, 580, 160, 200, 120, 50, 6, ["frostridge", "kassnow"], ["冰", "兽", "毛"]],
  ["warden", "湖心守望者", 8020, 380, 450, 180, 180, 70, 6, ["mirrorlake", "lakeshore"], ["水", "鱼", "魔"]],
  ["tower", "塔灵·奥瑞", 8890, 480, 420, 200, 200, 90, 7, ["sunkentower", "greenstonealtar"], ["灵", "魔", "星辉"]],
  ["wyvern", "霜翼飞龙", 8800, 610, 320, 160, 140, 120, 7, ["dragonsleep", "frostridge"], ["龙", "冰", "羽"]],
  ["dragonlord", "龙眠守望", 23630, 550, 410, 300, 240, 100, 10, ["dragonsleep"], ["龙", "魔", "星辉"]],
  // ── 变种怪（用户 m05364）────────────────────────────────────────────
  // 「怪物可以复用，比如哥布林，高地哥布林，山地哥布林，洞穴哥布林，冰霜哥布林，
  //  森林哥布林等，图标换一个颜色就行了，掉落素材或者元素抗性，战斗力等略有不同」
  // 做法：同族共用一张底图（_mk_foeicons.mjs 按色相偏移生成），数值微调，
  // tags 换成本地环境标签 —— poolFor() 靠 tags 判断「这地方搭不搭」，
  // 所以雪山上永远刷不出低地哥布林。掉落差异见 ENEMY_DROPS。
  ["highgoblin", "高地哥布林", 7200, 340, 100, 90, 30, 70, 3, ["redridge","foothill","backhill"], ["兽","矿","机","石"]],
  ["mountgoblin", "山地哥布林", 7780, 350, 60, 120, 30, 50, 3, ["scree","backhill","ambermine","mosstonestone"], ["兽","矿","石","骨"]],
  ["cavegoblin", "洞穴哥布林", 6340, 290, 80, 80, 40, 60, 2, ["goblin","abandonmine","mysticmine"], ["兽","矿","菌","酸"]],
  ["frostgoblin", "冰霜哥布林", 3960, 370, 130, 100, 80, 60, 3, ["kassnow","frostridge","ambersnow","icespring"], ["兽","冰","毛","矿"]],
  ["forestgoblin", "森林哥布林", 6050, 270, 80, 70, 40, 70, 3, ["forest","pinefoot","jadeforest","mosstonetrail"], ["兽","木","草","羽"]],
  ["goblinlord", "哥布林酋长", 6480, 480, 160, 160, 80, 70, 5, ["goblin","mysticmine","dungeon"], ["兽","矿","机","星辉"]],
  ["snowwolf", "雪原狼", 4060, 380, 0, 80, 40, 130, 3, ["kassnow","frostridge","ambersnow"], ["冰","兽","毛"]],
  ["marshwolf", "沼地狼", 8070, 370, 50, 70, 50, 100, 3, ["reedmarsh","shallowbank","lakeshore"], ["水","兽","毛","草"]],
  ["forestwolf", "林狼", 6910, 320, 0, 60, 30, 130, 2, ["forest","highforest","deercreeklog"], ["兽","木","草","毛"]],
  ["direwolf", "霜鬃巨狼", 6190, 480, 0, 140, 80, 120, 5, ["dragonsleep","kassnow","amberpeak"], ["冰","兽","毛","骨"]],
  ["cavespider", "洞穴蛛", 4350, 380, 60, 120, 60, 120, 3, ["abandonmine","goblin","ambersnow","hollowdeep"], ["矿","兽","酸","菌"]],
  ["frostspider", "霜结蛛", 5320, 430, 160, 150, 120, 110, 4, ["icespring","ambersnow","frostridge"], ["冰","晶","兽","酸"]],
  ["ruinspider", "遗迹蛛", 4830, 400, 130, 140, 100, 120, 4, ["ruins","oldwall","sunkentower"], ["石","兽","酸","灵"]],
  ["frostbat", "霜翼蝠", 4900, 220, 190, 60, 100, 110, 2, ["icespring","ambersnow","amberpeak"], ["冰","羽","菌"]],
  ["swampbat", "沼翼蝠", 4320, 210, 140, 50, 70, 100, 2, ["reedmarsh","shallowbank","lakeshore"], ["水","羽","菌"]],
  ["cavebat", "洞穴蝠群", 4030, 210, 100, 40, 50, 120, 2, ["goblin","abandonmine","mysticmine"], ["矿","菌","羽"]],
  ["mudslime", "泥沼团", 1630, 170, 80, 40, 30, 20, 1, ["shallowbank","reedmarsh","greenhollow"], ["土","草","水"]],
  ["iceslime", "冰晶团", 1410, 150, 190, 30, 80, 20, 1, ["icespring","ambersnow","kassnow"], ["冰","晶","水"]],
  ["stoneslime", "石苔团", 1730, 190, 40, 80, 20, 10, 1, ["scree","mosstonestone","redcliff"], ["石","矿","草"]],
  ["icegolem", "冰岩傀儡", 5800, 450, 0, 240, 100, 20, 5, ["frostridge","ambersnow","amberpeak","icespring"], ["冰","石","矿"]],
  ["ruinsgolem", "遗迹傀儡", 5320, 420, 60, 220, 100, 20, 4, ["oldwall","ruins","sunkentower"], ["石","矿","光","灵"]],
  ["minegolem", "矿脉傀儡", 5120, 430, 0, 200, 60, 30, 4, ["mysticmine","abandonmine","ambermine"], ["矿","石","机"]],
  ["sandcrab", "沙蟹", 4320, 210, 0, 160, 20, 40, 1, ["silverbeach","cliffbeach"], ["海","盐","石"]],
  ["reefcrab", "礁甲蟹", 6050, 270, 60, 230, 50, 40, 2, ["island","starshore","cliffbeach"], ["海","盐","石","晶"]],
  ["pike", "铁齿梭鱼", 4320, 220, 50, 60, 40, 80, 1, ["mirrorlake","fishspot","deercreekcreek"], ["鱼","水"]],
  ["eel", "电光鳗", 3750, 160, 220, 40, 100, 70, 1, ["spring","shallowbank","deercreekbridge"], ["鱼","水","魔"]],
  ["bogfrog", "沼泽巨蛙", 5470, 220, 60, 60, 40, 40, 2, ["reedmarsh","shallowbank"], ["水","兽","草"]],
  ["cliffhawk", "崖隼", 6340, 290, 0, 60, 30, 170, 2, ["scree","redcliff","amberpeak"], ["风","羽","石"]],
  ["frostwisp", "霜灯鬼火", 5760, 100, 350, 50, 140, 100, 3, ["icespring","ambersnow","frostridge"], ["冰","灵","魔"]],
  ["ruinswisp", "古墙鬼火", 6050, 110, 380, 50, 160, 90, 3, ["oldwall","ruins","sunkentower"], ["灵","魔","石"]],
  ["gateknight", "钢门守卫", 7350, 540, 260, 260, 140, 50, 6, ["mysticmine","dungeon","ambermine"], ["机","矿","火","光"]],
  ["treant", "巨木守卫", 5990, 420, 100, 180, 80, 30, 4, ["jadeforest","highforest","deercreeklog"], ["木","草","兽"]],
  // ── 2026-11-16 用户 m01148「素材和怪物再次扩展一批」──
  // 前 3 只补「14 条没有任何怪能掉的动物素材」的源头；后面是五阶/六阶。
  ["silkworm", "织林天蚕", 5760, 190, 130, 60, 60, 60, 3,["jadeforest","mosstonebackwoods","deercreekgreatwood","eldergrove"],["木","兽","布"]],
  ["egret", "浅滩白鹭", 4320, 220, 30, 40, 40, 160, 2,["fishspot","shallowbank","reedmarsh","mosstonepier"],["羽","水","风"]],
  ["deeppearl", "深海珠母", 4450, 290, 320, 160, 140, 40, 4,["oldlight","silverbeach","lighthouse"],["海","珍珠","水"]],
  ["lavagolem", "熔岩巨像", 32200, 700, 360, 420, 200, 60, 12,["magmaforge","redcliff","amberpeak","cinderrift"],["火","石","矿"]],
  ["frostmaw", "霜噬巨狼", 29400, 740, 310, 360, 240, 160, 12,["glacierheart","frostridge","ambersnow"],["冰","兽","毛"]],
  ["abysskraken", "深渊巨妖", 33600, 670, 530, 340, 300, 100, 13,["hollowdeep","mirrorabyss","abyssgate"],["海","水","灵"]],
  ["starfallgolem", "星陨傀儡", 30800, 650, 480, 400, 280, 80, 13,["starfallcrater","starlitmire","moonforest"],["星","石","机"]],
  ["voidwalker", "虚空行者", 28000, 700, 620, 300, 360, 180, 14,["mirrorabyss","hollowdeep","voidloom"],["魔","灵","晶"]],
  ["phoenixember", "凤凰余烬", 28760, 720, 580, 320, 300, 200, 14,["cinderrift","emberdeep","amberpeak"],["火","羽","光"]],
  ["elderroot", "太古树须", 36400, 600, 480, 440, 260, 40, 13,["eldergrove","deercreekgreatwood","worldroot"],["木","草","光"]],
  ["thunderbeast", "雷纹兽", 30160, 790, 410, 340, 240, 220, 13,["cinderrift","magmaforge","starlitmire"],["风","兽","矿"]],
  ["worldtreeshade", "世界树之影", 33630, 820, 600, 560, 480, 140, 30,["worldroot","eldergrove"],["木","光","灵"]],
  ["abysslord", "深渊之主", 31860, 880, 660, 520, 460, 160, 32,["abyssgate","hollowdeep"],["魔","灵","海"]],
  ["frostwarden", "霜祭守卫", 21700, 500, 360, 280, 240, 90, 16,["frostaltar","frostridge","glacierheart"],["冰","骨","石","灵"]],
  ["magmahound", "熔岩猎犬", 19690, 580, 260, 260, 160, 140, 15,["embercave","magmaforge","cinderrift"],["火","兽","矿"]],
  ["moonpriest", "月沉祭司", 20740, 430, 480, 220, 320, 100, 17,["moonshrine","moonforest","starfallcrater"],["光","星","灵","魔"]],
  ["mireling", "迷泽水鬼", 22580, 530, 340, 300, 220, 80, 15,["reedmaze","reedmarsh","starlitmire"],["水","兽","草","灵"]],
  ["eternalkeeper", "永恒守卫", 35400, 800, 560, 600, 440, 100, 32,["starfallcrater","glacierheart"],["光","石","晶"]],
  ["dragonheartbeast", "古龙之心", 37170, 920, 700, 580, 500, 180, 40,["dragonspire","dragonsleep"],["龙","火","晶"]],
  // ── 2026-11-17 用户 m04886「还有怪物类型的补充」──
  // 按「族 × 阶 × 地形」的覆盖矩阵补 15 只：巨人/飞龙原来各 1 只，六阶只有 4 族，
  // 崖下滩只有野兽、后山雪林只有地精。数值贴该阶中位 ±10%，不动既有标定。
  ["goblinking", "哥布林王", 21800, 540, 340, 260, 200, 110, 16, ["redridge","amberpeak","mosstoneswamp"], ["兽","矿","机","骨"]],
  ["frostwyvern", "霜羽飞龙", 21800, 520, 380, 240, 260, 150, 17, ["frostaltar","dragonsleep"], ["龙","冰","羽","风"]],
  ["duskpriest", "暮色祭司", 20500, 460, 440, 200, 300, 90, 18, ["moonshrine","reedmaze"], ["光","灵","魔","星"]],
  ["titanwanderer", "漂泊巨灵", 33000, 720, 440, 400, 260, 80, 14, ["emberdeep","cinderrift"], ["石","火","骨","兽"]],
  ["voidwyvern", "虚空飞龙", 30500, 720, 520, 300, 340, 180, 15, ["mirrorabyss","hollowdeep"], ["龙","魔","灵","晶"]],
  ["fayqueen", "妖精女皇", 29500, 620, 550, 260, 380, 140, 15, ["starlitmire","eldergrove"], ["灵","光","草","星"]],
  ["goblinwarlord", "地精督军", 31500, 740, 400, 380, 240, 120, 14, ["cinderrift","magmaforge"], ["兽","矿","机","火"]],
  ["marshspecter", "沼泽幽影", 29800, 600, 540, 240, 360, 130, 13, ["starlitmire","mosstoneswamp"], ["灵","水","草","魔"]],
  ["worldtitan", "世界巨灵", 38000, 900, 620, 620, 440, 90, 34, ["worldroot","starfallcrater"], ["石","光","灵","晶"]],
  ["astralwyrm", "星穹飞龙", 36000, 860, 720, 500, 520, 200, 33, ["dragonspire","abyssgate"], ["龙","星","风","光"]],
  ["voidsiren", "虚空妖后", 34000, 780, 740, 440, 580, 150, 33, ["voidloom","mirrorabyss"], ["灵","魔","光","晶"]],
  ["goblinemperor", "地精帝王", 36500, 880, 600, 600, 400, 130, 32, ["abyssgate","voidloom"], ["兽","矿","机","魔"]],
  ["soulwraith", "亡魂织者", 35000, 820, 720, 460, 560, 170, 32, ["voidloom","abyssgate"], ["灵","魔","骨","星辉"]],
  ["shoresprite", "潮沫小妖", 1350, 170, 80, 30, 30, 70, 2, ["cliffbeach","silverbeach","lighthouse"], ["水","海","灵"]],
  ["snowfox", "雪原狐", 6000, 230, 90, 60, 40, 110, 3, ["amberbackhill","kassnow","ambersnow"], ["冰","兽","毛"]],
  // ── 2026-11-28 用户「1.做」：森林最后 3 个点没鸟（forest T1 / eldergrove T5 / worldroot T6）──
  // 低阶那个是排序问题（篱间雀只命中「木/羽」2 个标签，被命中 4 个的森林哥布林/林狼挤掉），
  // 已在篱间雀的 tags 里补「草」；五/六阶这两个点则是窗口内**根本没有鸟**，各补一只。
  ["elderowl", "古木枭王", 27800, 640, 520, 320, 360, 210, 16, ["eldergrove","moonforest","deercreekgreatwood"], ["木","羽","灵","光"]],
  ["starplume", "星羽神鹰", 32600, 800, 560, 420, 400, 220, 28, ["worldroot","starfallcrater"], ["木","羽","光","星辉"]],
  ["thunderwolf", "雷鬃狼",6300,470,110,140,90,135,5,["cloudtopridge", "cloudtopwaterfall", "skyportcloudfall", "goldwheatisland"],["风", "兽", "毛"]],
  ["stormroc", "风暴巨鹏",6900,520,210,120,110,190,6,["cloudtopwaterfall", "skyportcloudfall", "goldwheatisland", "gullportfall"],["风", "羽", "光"]],
  ["thunderslime", "雷暴史莱姆",5600,300,470,130,180,90,5,["cloudtoplake", "goldwheatemiria", "duneportflowerfall"],["风", "晶", "光"]],
  ["thunderbee", "雷针蜂",5200,420,250,90,100,170,4,["duneportflowerfall", "cloudtopwaterfall", "goldwheatemiria"],["风", "花", "草"]],
  ["stargolem", "星陨魔像",7000,470,160,250,130,40,6,["anvilpillars", "anvilgate", "skyportisland", "lampwicktower", "goldwheatpavilion", "gullportwatchtower"],["星", "光", "石"]],
  ["starwolf", "星牙狼",6100,500,80,140,90,140,5,["anvilnightforest", "goldwheatpavilion", "lampwicktower"],["星", "光", "兽"]],
  ["starwisp", "星火灵",5750,320,470,100,190,120,5,["anvilnightforest", "lampwicktower", "skyportisland", "gullportwatchtower"],["星", "光", "魔"]],
  ["voidspider", "虚空蛛",5850,430,260,130,130,150,5,["gullportshrine", "skyportvault", "cloudtopcrypt"],["魔", "灵", "石"]],
  ["frostcrab", "霜壳蟹",5900,440,150,250,120,50,5,["saltlakeferry", "greenstonefrozenriver", "cloudtoplake"],["冰", "水", "晶"]],
  ["frostvine", "霜缠藤",6000,400,300,190,150,60,5,["greenstonefrozenriver", "greenstonealtar"],["冰", "木", "草"]],
  ["lifespider", "织命蛛",5700,410,290,120,150,140,5,["acadmanalialake", "skyportisland", "gullportwatchtower"],["灵", "星", "光"]],
  ["firegolem", "熔火魔像",6800,480,120,260,130,30,6,["gullportfall", "saltlakeforge", "saltlakevein"],["火", "石", "矿"]],
  ["firebat", "焰翼蝠",5500,360,380,100,140,150,5,["gullportfall", "saltlakeforge"],["火", "矿", "羽"]],
  ["firewisp", "焰灵",5800,330,480,100,190,120,5,["stonestepkiln", "saltlakeforge"],["火", "光", "魔"]],
  ["deepwyrm", "霜晶古龙",23200,540,420,290,270,120,18,[],["冰", "晶", "龙", "光"]],
  ["starfallking", "星陨君王",23800,560,460,300,280,110,19,[],["星", "光", "石", "魔"]],
  ["chaoswhisper", "混沌回响",21800,470,520,240,320,120,18,[],["魔", "灵", "星", "光"]],
  ["soulwarden", "魂火守卫",22600,520,440,300,260,90,18,[],["灵", "魔", "石", "骨"]],
  ["firstlight", "初光妖灵",21400,480,500,220,330,130,18,[],["光", "星", "晶", "魔"]],
  ["stormgolem", "雷暴巨像",24200,560,380,320,240,70,19,[],["风", "冰", "石", "光"]],
  // ── 2026-12-29 用户 m10742：① 麦浪田补对应属性的二阶怪；② 低阶龙族（幼龙） ──
  // 麦浪田（蓝湾城 T2 Lv25，env 草/谷/土/甜/风）原来 pooled 全是 1 阶怪。
  ["locust", "田垄蝗", 5620, 300, 60, 100, 40, 115, 2, ["bluebayfield"], ["草", "谷", "土"]],
  ["grainmoth", "麦浪蛾", 4980, 250, 200, 70, 110, 125, 2, ["bluebayfield"], ["草", "甜", "风"]],
  // 龙眠雪山（T2 Lv39，env 里有「龙」）与卡斯雪山（T2 Lv35）原来 1、2 阶池里一条龙都没有：
  // 能出的龙（drake/wyvern/dragonlord…）全是 3 阶以上，被阶位窗口挡掉。补一只 2 阶幼龙。
  ["frostdrake", "霜鳞幼龙", 6100, 310, 120, 150, 90, 100, 4, ["dragonsleep", "kassnow"], ["龙", "冰", "骨", "魔"]],
];

/**
 * 怪物类型（用户 m04886「还有怪物类型的补充」）。
 *
 * 分类沿用 2026-11-16 那轮跟用户对过的 11 类（野兽/昆虫/巨龙/飞龙/鱼/飞鸟/巨人/
 * 妖精/地精/恶魔/幽灵/元素生物），外加我按覆盖率建议的「植物」（藤蔓/巨木守卫/
 * 太古树须/世界树之影）和「构造体」（傀儡/守卫/哨兵）—— 原 11 类装不下它们，
 * 顺手把新扩到 85 只的五/六阶怪一并归类。实测 85/85 全落位、无空格。
 *
 * 这不是「这只怪长什么样」，而是「它算哪一族」：属性克制（attrMultiplier）和
 * 掉落表都已经按族独立，将来做「对某某族伤害提高」的装备/技能也认这张表。
 */
export const ENEMY_TYPE = {
  slime: "元素生物",
  bee: "昆虫",
  fish: "鱼",
  mouse: "野兽",
  frog: "野兽",
  gull: "飞鸟",
  hedgesparrow: "飞鸟",
  forestowl: "飞鸟",
  jelly: "元素生物",
  bat: "野兽",
  snowhare: "野兽",
  icesprite: "妖精",
  crab: "野兽",
  wisp: "幽灵",
  goblin: "地精",
  shaman: "地精",
  wolf: "野兽",
  vine: "植物",
  goat: "野兽",
  ghost: "幽灵",
  minespider: "昆虫",
  emberbat: "野兽",
  windrider: "飞鸟",
  seahag: "妖精",
  marshlamia: "妖精",
  drake: "巨龙",
  golem: "构造体",
  knight: "构造体",
  sentinel: "构造体",
  shadow: "恶魔",
  beast: "野兽",
  yeti: "巨人",
  warden: "元素生物",
  tower: "幽灵",
  wyvern: "飞龙",
  dragonlord: "巨龙",
  highgoblin: "地精",
  mountgoblin: "地精",
  cavegoblin: "地精",
  frostgoblin: "地精",
  forestgoblin: "地精",
  goblinlord: "地精",
  snowwolf: "野兽",
  marshwolf: "野兽",
  forestwolf: "野兽",
  direwolf: "野兽",
  cavespider: "昆虫",
  frostspider: "昆虫",
  ruinspider: "昆虫",
  frostbat: "野兽",
  swampbat: "野兽",
  cavebat: "野兽",
  mudslime: "元素生物",
  iceslime: "元素生物",
  stoneslime: "元素生物",
  icegolem: "构造体",
  ruinsgolem: "构造体",
  minegolem: "构造体",
  sandcrab: "野兽",
  reefcrab: "野兽",
  pike: "鱼",
  eel: "鱼",
  bogfrog: "野兽",
  cliffhawk: "飞鸟",
  frostwisp: "幽灵",
  ruinswisp: "幽灵",
  gateknight: "构造体",
  treant: "植物",
  silkworm: "昆虫",
  egret: "飞鸟",
  deeppearl: "鱼",
  lavagolem: "构造体",
  frostmaw: "野兽",
  abysskraken: "鱼",
  starfallgolem: "构造体",
  voidwalker: "恶魔",
  phoenixember: "飞鸟",
  elderowl: "飞鸟",
  starplume: "飞鸟",
  elderroot: "植物",
  thunderbeast: "野兽",
  worldtreeshade: "植物",
  abysslord: "恶魔",
  frostwarden: "构造体",
  magmahound: "野兽",
  moonpriest: "妖精",
  mireling: "幽灵",
  eternalkeeper: "构造体",
  dragonheartbeast: "巨龙",
  goblinking: "地精",
  frostwyvern: "飞龙",
  duskpriest: "妖精",
  titanwanderer: "巨人",
  voidwyvern: "飞龙",
  fayqueen: "妖精",
  goblinwarlord: "地精",
  marshspecter: "幽灵",
  worldtitan: "巨人",
  astralwyrm: "飞龙",
  voidsiren: "妖精",
  goblinemperor: "地精",
  soulwraith: "幽灵",
  shoresprite: "元素生物",
  snowfox: "野兽",
  deepwyrm: "巨龙",
  starfallking: "巨龙",
  chaoswhisper: "幽灵",
  soulwarden: "幽灵",
  firstlight: "妖精",
  stormgolem: "构造体",
  thunderwolf: "野兽",
  stormroc: "飞鸟",
  thunderslime: "元素生物",
  thunderbee: "昆虫",
  stargolem: "构造体",
  starwolf: "野兽",
  starwisp: "元素生物",
  voidspider: "昆虫",
  frostcrab: "鱼",
  frostvine: "植物",
  lifespider: "昆虫",
  firegolem: "构造体",
  firebat: "野兽",
  firewisp: "元素生物",
  locust: "昆虫",
  grainmoth: "昆虫",
  frostdrake: "巨龙",
};

import POOL_FILLER from "./poolfiller-data.mjs";
import { EXTRA_FILTER_FOES } from "./spot-elements-data.mjs";
import { deriveFoeElements, hasCustomPool, foeHitsSelection } from "./spot-elements.mjs";
for (const row of GENCONTENT.foes || []) {
  if (!ENEMIES.some((e) => e[0] === row[0])) ENEMIES.push(row);
}
Object.assign(ENEMY_TYPE, GENCONTENT.foeType || {});
// 模型 F：采集点低阶生态补位新怪（固定 id 静态表）
for (const row of POOL_FILLER.extraFoes || []) {
  if (!ENEMIES.some((e) => e[0] === row[0])) ENEMIES.push(row);
}
Object.assign(ENEMY_TYPE, POOL_FILLER.extraType || {});
const ENEMY_BY_ID = new Map(ENEMIES.map((e) => [e[0], e]));

/** 怪物正式元素表（由标签+族推导，水/海都算海洋）：独立于战斗 element（仍只有 physical/magic）。 */
export const ENEMY_ELEMENTS = {};
export const enemyElementsOf = (id) => {
  const e = ENEMY_BY_ID.get(id);
  if (!e) return [];
  return ENEMY_ELEMENTS[id] || deriveFoeElements(e[10] || [], ENEMY_TYPE[id] || "野兽");
};

/**
 * 一个地点会出哪些怪。
 * 2026-11-13 用户 m20052：「现在海边矿洞有冰系巨人就很奇怪…我选对应素材属性的时候
 * 怪物属性也要跟着对应」—— 所以除了显式出没地，还要拿地点的 env 标签跟怪的属性对一遍：
 * 出没地表里写了、但这只怪的属性跟这一带环境完全不搭的，直接剔掉。
 */
function poolFor(place) {
  const id = place?.id;
  const env = new Set(place?.env || []);
  const tier = Math.max(1, Math.min(MAX_TIER, place?.tier || 1));
  const etier = (e) => ENEMY_TIER[e[0]] || 1;
  const hits = (e) => (e[10] || []).filter((t) => env.has(t)).length;
  // 阶位窗口：一阶地点最多碰二阶，其余上下各一阶。
  // 2026-11-30 用户 m00546 第①条「不带三阶怪」：南方海角这一整片重做后最高只到二阶，
  // 所以二阶地点不能再往上够到三阶怪（原来是 ±1，二阶点会带出哥布林酋长这类三阶）。
  // 收紧成一、二阶地点封顶二阶；三阶及以上的（都是还没开放的高阶区）保持原规则不变。
  const tierCap = tier <= 2 ? 2 : tier + 1;
  const inWindow = (e) => {
    const et = etier(e);
    if (tier === 1) return et <= 2;
    return et <= tierCap && et >= tier - 1;
  };
  // 2026-11-17：地形这一层（用户 m00568「地形+怪物类型+属性决定怪物」）。
  // 分两处用，因为「显式写进出没地表」和「临时补足」的可信度不一样：
  //   · listed（作者亲手写进这张表的）：地形只当排序偏好，命中了排前面，但不清掉 ——
  //     作者写「月镜湖有灯塔海婆」就是有，不该被我的地形表否掉。
  //   · near（没写进表、纯靠补足的）：这里才是「海边蹦出冰巨人」的入口，所以按地形硬筛，
  //     筛不够再退回全体（绝不留空池）。
  const terrain = place?.terrain || "";
  const famOf = (e) => ENEMY_TYPE[e[0]] || "野兽";
  const tOK = (e) => (terrainAllows(terrain, famOf(e)) ? 1 : 0);
  // 2026-12-31：海蟹/沙蟹/暗甲蟹/雷纹蟹带「石/海/盐」标签，以前只凭「石」1 个标签命中就会
  // 自动补足到「阳光山坡/后山/废弃矿洞」这类无水内陆点。给带「海」标签的非鱼类水族加一条规则：
  // 如果该点环境没有「水/海」标签，且它不是作者显式手写在 e[9] 里的，不自动补进内陆池。
  const isSeaBeast = (e) => (e[10] || []).includes("海") && !(place?.env || []).includes("水") && !(place?.env || []).includes("海");
  // 合并 e[9] 与模型 F 的补充挂点表（e[9] 原始作者手写优先，额外表去重追加）
  const extraForSpot = (POOL_FILLER.extraSpotsMap || {})[id] || [];
  const listed = ENEMIES.filter((e) => (e[9].includes(id) || extraForSpot.includes(e[0])) && inWindow(e)).sort((a, b) => {
    const aExp = a[9].includes(id) ? 0 : 1;
    const bExp = b[9].includes(id) ? 0 : 1;
    return aExp - bExp;
  });
  const nearAll = ENEMIES.filter((e) => inWindow(e) && !isSeaBeast(e));

  // 2026-12-31 自定义属性池（方案 ①）：仅当该点在编辑器里勾过并保存了属性（hasCustomPool）时走这里。
  // 规则：全 OR（元素 OR 怪物族），「有就放，没有就放空」—— 0 只也照实返回空池，不拿无关怪补位。
  if (hasCustomPool(place)) {
    const out = [];
    const cand = ENEMIES.filter((e) => inWindow(e) && !isSeaBeast(e) && foeHitsSelection(e, place, enemyElementsOf, (id) => ENEMY_TYPE[id] || "野兽"));
    // 排序：元素/族双命中的优先，其次命中 wantElements/wantFamilies 顺序，再按阶贴近
    const wantE = place.wantElements || [];
    const wantF = place.wantFamilies || [];
    const scoreOf = (e) => {
      const els = enemyElementsOf(e[0]);
      const fam = ENEMY_TYPE[e[0]] || "野兽";
      let s = 0;
      if (wantE.length && els.some((x) => wantE.includes(x))) s += 10;
      if (wantF.length && wantF.includes(fam)) s += 8;
      return s - Math.abs(etier(e) - tier);
    };
    cand.sort((a, b) => scoreOf(b) - scoreOf(a));
    // 上限 8 只，同时若勾了多个元素/族，保证每个非空维度至少尽量出 1 只代表
    const MAX = 8;
    // 同族软上限 2，尽量让勾中的每个维度/族都有代表
    for (const cap of [2, 99]) {
      for (const e of cand) {
        if (out.length >= MAX) break;
        if (out.includes(e)) continue;
        const fam = ENEMY_TYPE[e[0]] || "野兽";
        if (out.filter((x) => (ENEMY_TYPE[x[0]] || "野兽") === fam).length >= cap) continue;
        out.push(e);
      }
      if (out.length >= MAX) break;
    }
    return out;
  }
  const nearFit = nearAll.filter((e) => tOK(e) === 1);
  const near = nearFit.length >= 3 ? nearFit : nearAll;

  // 2026-11-13 收拢：原来「listed 不足 2 只就整体退化成 near」会让完全不搭的怪混进来
  // （月镜湖边蹦出海婆、风隼林只剩一种）。改成逐档补齐，永远优先「属性命中多」的。
  // 2026-12-31 用户「补齐一下现有的采集点，丰富一些目前采集点的怪物类型」：
  //   · 池子上限 4 → 6，补足不再卡在 3 只就停（原代码 `if (out.length < 3)` 让 MAX=4 形同虚设）；
  //   · 同族限流 + 跨族轮选：同一族最多先占 2 席，剩下席位先给还没进池的族，尽量让每个采集点有 4+ 个不同族；
  //   · 手写 e[9]（listed）依然优先于自动补足（near），但手写怪内部也按族错开，不再 6 只全是鬼火/蝙蝠。
  const out = [];
  const MAX = 6;
  const famCnt = {};
  const famOfOut = (e) => ENEMY_TYPE[e[0]] || "野兽";
  const push = (e, softCap = 2) => {
    if (!e || out.includes(e) || out.length >= MAX) return false;
    const f = famOfOut(e);
    if ((famCnt[f] || 0) >= softCap) return false;
    out.push(e);
    famCnt[f] = (famCnt[f] || 0) + 1;
    return true;
  };
  const byHits = (a, b) => tOK(b) - tOK(a) || hits(b) - hits(a) || Math.abs(etier(a) - tier) - Math.abs(etier(b) - tier);
  // 跨族轮选：同一轮里每族只拿 1 只最对题的，下一轮再补该族第 2 只（先宽后严）
  const pushDiverse = (list) => {
    const sorted = [...list].sort(byHits);
    for (const softCap of [1, 2, 99]) {
      if (out.length >= MAX) break;
      let added = true;
      while (added && out.length < MAX) {
        added = false;
        const byFam = new Map();
        for (const e of sorted) {
          if (out.includes(e)) continue;
          const f = famOfOut(e);
          if ((famCnt[f] || 0) >= softCap) continue;
          if (!byFam.has(f)) byFam.set(f, e);
        }
        // 按本族最优候选的 byHits 排，逐族各挑 1 只
        const picks = [...byFam.values()].sort(byHits);
        for (const e of picks) {
          if (out.length >= MAX) break;
          if (push(e, softCap)) added = true;
        }
      }
    }
  };

  // 2026-12-26：三阶及以下的「补足」只补同阶或更低（listed 手写进表的不受此限）。
  const nearCap = tier <= 3 ? nearAll.filter((e) => etier(e) <= tier) : near;
  const nearOk = nearCap.filter((e) => tOK(e) === 1);
  const nearUse = nearOk.length >= 4 ? nearOk : nearCap;

  // ① 出没地表里写了、属性命中 ≥2 —— 最搭（byHits 里 tOK 排前，手写作者偏爱保留）
  pushDiverse(listed.filter((e) => hits(e) >= 2));
  // ② 出没地表里写了、属性命中 1 —— 手写的对题怪依然排在自动补足前面
  if (out.length < MAX) pushDiverse(listed.filter((e) => hits(e) === 1));
  // ③ 属性命中 ≥2 但没写进这张表的，补足（每张表最多补 2 只，别把整片大陆的怪搬来）
  let extra = 0;
  if (out.length < MAX) {
    const cand = nearUse.filter((e) => hits(e) >= 2 && !out.includes(e)).sort(byHits);
    for (const e of cand) {
      if (out.length >= MAX || extra >= 2) break;
      if (push(e, 2)) extra++;
    }
  }
  // ⑤ 属性命中 1 个标签的补足 —— 到这一步为止，每一只都至少跟这一带有一处对得上。
  if (out.length < MAX) {
    pushDiverse(nearUse.filter((e) => hits(e) === 1 && !out.includes(e)));
  }
  // ⑥ 极端兜底（环境标签太冷门、配不出足量时）：窗口内按「地形对得上」优先补满，绝不留残池。
  if (out.length < MAX) {
    pushDiverse(nearUse.filter((e) => !out.includes(e)));
  }
  if (out.length < 3) {
    nearAll.filter((e) => !out.includes(e)).sort(byHits).forEach((e) => { if (out.length < 3) push(e, 99); });
  }

  return out.length ? out : ENEMIES.slice(0, 3);
}

// 强度打分：血量 + 物攻×3 + 物防×2 + 魔攻×2 + 速度。阶位按这个自动分，
// 免得以后调数值时「名字写着二阶、实际打不过一阶怪」。
const strengthOf = (e) => e[2] + e[3] * 3 + e[5] * 2 + e[4] * 2 + e[7];
// 2026-11-16 用户 m01157 把阶位从 4 档扩到 6 档：四阶收在 520（龙眠守望 456 仍在四阶），
// 五阶 521~820，六阶 820 以上。新增的高阶怪按这条自动归位，不用手写阶位。
// 2026-11-16 用户 m03298「调整强度，之前都是一击秒杀这样就没意义了」：
// 数值整体按阶放大后，靠 strengthOf 自动分档会串阶（一阶怪冲到二阶区间），
// 所以改成显式表 —— 每只怪的阶位固定，调数值不再影响归属。
export const ENEMY_TIER = {
  slime: 1,
  bee: 1,
  fish: 1,
  mouse: 1,
  frog: 1,
  gull: 1,
  hedgesparrow: 1,
  forestowl: 2,
  jelly: 1,
  bat: 1,
  snowhare: 2,
  icesprite: 3,
  crab: 2,
  wisp: 2,
  goblin: 2,
  shaman: 2,
  wolf: 2,
  vine: 2,
  goat: 2,
  ghost: 2,
  minespider: 3,
  emberbat: 3,
  windrider: 3,
  seahag: 3,
  marshlamia: 3,
  drake: 3,
  golem: 3,
  knight: 3,
  sentinel: 3,
  shadow: 3,
  beast: 3,
  yeti: 3,
  warden: 3,
  tower: 3,
  wyvern: 3,
  dragonlord: 4,
  highgoblin: 2,
  mountgoblin: 2,
  cavegoblin: 2,
  frostgoblin: 3,
  forestgoblin: 2,
  goblinlord: 3,
  snowwolf: 3,
  marshwolf: 2,
  forestwolf: 2,
  direwolf: 3,
  cavespider: 3,
  frostspider: 3,
  ruinspider: 3,
  frostbat: 2,
  swampbat: 2,
  cavebat: 2,
  mudslime: 1,
  iceslime: 1,
  stoneslime: 1,
  icegolem: 3,
  ruinsgolem: 3,
  minegolem: 3,
  sandcrab: 2,
  reefcrab: 2,
  pike: 2,
  eel: 2,
  bogfrog: 2,
  cliffhawk: 2,
  frostwisp: 2,
  ruinswisp: 2,
  gateknight: 3,
  treant: 3,
  silkworm: 2,
  egret: 2,
  deeppearl: 3,
  lavagolem: 5,
  frostmaw: 5,
  abysskraken: 5,
  starfallgolem: 5,
  voidwalker: 5,
  phoenixember: 5,
  elderowl: 5,
  starplume: 6,
  elderroot: 5,
  thunderbeast: 5,
  worldtreeshade: 6,
  abysslord: 6,
  frostwarden: 4,
  magmahound: 4,
  moonpriest: 4,
  mireling: 4,
  eternalkeeper: 6,
  dragonheartbeast: 6,
  goblinking: 4,
  frostwyvern: 4,
  duskpriest: 4,
  titanwanderer: 5,
  voidwyvern: 5,
  fayqueen: 5,
  goblinwarlord: 5,
  marshspecter: 5,
  worldtitan: 6,
  astralwyrm: 6,
  voidsiren: 6,
  goblinemperor: 6,
  soulwraith: 6,
  shoresprite: 1,
  snowfox: 2,
  thunderwolf: 3,
  stormroc: 3,
  thunderslime: 3,
  thunderbee: 3,
  stargolem: 3,
  starwolf: 3,
  starwisp: 3,
  voidspider: 3,
  frostcrab: 3,
  frostvine: 3,
  lifespider: 3,
  firegolem: 3,
  firebat: 3,
  firewisp: 3,
  deepwyrm: 4,
  starfallking: 4,
  chaoswhisper: 4,
  soulwarden: 4,
  firstlight: 4,
  stormgolem: 4,
  locust: 2,
  grainmoth: 2,
  frostdrake: 2,
};

Object.assign(ENEMY_TIER, GENCONTENT.foeTier || {});
Object.assign(ENEMY_TIER, POOL_FILLER.extraTier || {});
// 属性池补充怪（补 T1 灵魂元素怪等）——放在 ENEMY_TIER 建表之后并入
for (const row of EXTRA_FILTER_FOES || []) {
  if (!ENEMIES.some((e) => e[0] === row[0])) ENEMIES.push(row);
  ENEMY_TYPE[row[0]] = "幽灵";
  ENEMY_TIER[row[0]] = 1;
  ENEMY_BY_ID.set(row[0], row);
}
for (const e of ENEMIES) ENEMY_ELEMENTS[e[0]] = deriveFoeElements(e[10] || [], ENEMY_TYPE[e[0]] || "野兽");
export function enemyTier(id) {
  return ENEMY_TIER[id] || 1;
}

/** 头目数值倍率（按阶查表）。
 *  2026-11-16 实测标定：一阶玩家输出低，boss 一加血就打满 12 回合还赢不了，只能压低血、拉高攻；
 *  四阶往上玩家魔攻溢出，必须靠加血来拖回合。所以这张表是逐阶算出来的，不是统一系数。
 *  验收：5 场+BOSS 胜率 56~70%、3 场+BOSS 96~100%。 */
// 每阶基准值（该阶全部怪的中位）：用来把「poolFor 抽到的异阶怪」归一回本地点阶。
// 一阶点抽到二阶怪时，血会被压回 130 档 —— 否则同为 1 阶的点会出现 100% 与 0% 的胜率差。
// atk / mag 是**标定值**，不是中位数：因为 damageOf 用 def/(def+25) 减伤会饱和，
// 玩家 def 从一阶 35 涨到二阶 88（减伤 58%→78%），怪 atk 线性涨就跟不上，
// 高阶层反而每回合只掉 1.8~4% 血、永远打不死（实测）。所以按「该阶玩家 def 下每回合掉 8% 血」反算：
//   atk = hp * 0.08 * (def + 25) / 25
// 2026-11-23：整包战斗数值缩至 1/10。怪物、玩家、武器/技能、防御常数同步缩放，
// 让伤害占比和回合约束保持稳定，而不是只改技能造成「打不动」。速度/经验/价格不缩。
export const NUMBER_SCALE = 10;
export const scaledNumber = (n) => Math.max(1, Math.round(n / NUMBER_SCALE));
// 2026-11-24 第二次重标：按 _p60.mjs 实测的真实玩家 DPS（削过 chase/rndMagic 之后）
// 反推「普通怪约 4~5 回合打死、怪约 10 下打死玩家」。hp 取战/法两系目标的中值，
// atk 取偏低侧（原值 t2~t5 高 40~60%，法系 t3/t4 头目胜率只有 20~35%，就是被这个压死的）。
//   melee   DPS t1~t6 = 37/146/309/793/1393/1583
//   element DPS t1~t6 = 41/149/310/662/1048/2365
// 2026-11-24 第三次重标（用户 m00360「检查战斗计算」+ 满配零压力）：
// 一~三阶**不动**（真实存档 Lv7 在一阶被低语森林打死 30%、蘑菇坡全灭，
// 旧值已经够狠；这里动它等于把在玩的存档打死）。
// 四~六阶是「满配零压力」的重灾区：旧值下普通场单场 4~6 回、剩血 74~84%、
// 六阶全程 100% 胜 0 战死，头目也 100%。按 _probe_tune.mjs 逐组回测后改成：
//   普通场 5.3~7.9 回合、剩血 50~72%、战死 0%；
//   头目  法系 82~83% 胜（t4/t5 各 17~18% 战死）、近战 100%（剩血 2~30%），
//         t6 头目 100% 但剩血只有 2~37%，打完必须回城。
// 攻击涨幅比血量更大（t6 hp 7800→9200 只 +18%，atk 345→520 却 +51%）：玩家 t4~t6 的
// DPS 涨得比血量快（793→1583），只加血量会拖成 10 回合的磨；加攻击才让「撑不住」重新出现。
//
// 2026-11-24 第四次重标（用户 m02876「都5-6阶了为什么还是普攻为主力输出？」）：
// `WEAPON_SKILL_SCALE` 0.15 → 0.7 之后，四~六阶玩家的技能伤害整体抬高了 30~90%，
// 上一轮的血量又不够看了（普通场剩血回到 59~77%、头目 t6 melee 只剩 31% 但 100% 胜）。
// 这次把 t4~t6 的血/攻再各抬一档，并用 BOSS_SCALE 而不是纯血量去压头目
// （血太厚会变成「磨 10 回合」；用户要的是被揍的压迫感）：
//   普通场 5.0~6.0 回合、剩血 47~71%、战死 0~2%；
//   头目   t4 法系 85% 胜 / 15% 战死、t5 法系 98% / 2%、近战 t4~t6 全 100% 但剩血 20~35%；
//          t6 近战头目剩血只有 4%（打完必须回城）。
// 复标数据见 docs/设计规范.md §1.5。
export const TIER_NORM = {
  1: { hp: 205, atk: 15, mag: 13 },
  2: { hp: 580, atk: 30, mag: 27 },
  3: { hp: 1240, atk: 56, mag: 52 },
  4: { hp: 3200, atk: 128, mag: 120 },
  5: { hp: 5500, atk: 290, mag: 270 },
  6: { hp: 9200, atk: 520, mag: 480 },
};

// 各阶「怪自己」的中位数（用来保留同阶内部的强弱差异：血厚的那只还是厚，只是整阶被归一到目标档）
export const TIER_MEDIAN = {
  1: { hp: 1300, atk: 170, mag: 80, def: 30, mdef: 20 },
  2: { hp: 6000, atk: 240, mag: 80, def: 60, mdef: 40 },
  3: { hp: 5850, atk: 420, mag: 160, def: 140, mdef: 120 },
  4: { hp: 21800, atk: 530, mag: 420, def: 280, mdef: 260 },
  5: { hp: 30500, atk: 700, mag: 520, def: 340, mdef: 300 },
  6: { hp: 35400, atk: 860, mag: 660, def: 560, mdef: 480 },
};

// 2027-01-01 斩杀线血量基准（替代旧 norm.hp=205 导致高血怪跨过 T1「7 刀重击线」）：
// T1 玩家 HP≈104、每刀重击≈25，7 刀斩杀线约 166；旧公式把 foec_/T2 怪归一到 193~264，
// 多打一刀的 1 回合里玩家先被打死（后山胜率 1%、meadow 内 foec 胜率 2%）。
// 把地点阶归一目标血降到 7 刀线以内（T1=156、T2=570），并把 def/mdef 也按地点阶归一，
// 跨阶混池（如 T2 山羊混进 T1 后山）额外乘 0.95 收敛。
const PLACE_HP_TARGET = { 1: 156, 2: 570, 3: 1240, 4: 3200, 5: 5500, 6: 9200 };
const PLACE_DEF_NORM = { 1: 2.2, 2: 6.5, 3: 12.5, 4: 24, 5: 32, 6: 44 };

// 头目倍率（按阶）：1.8 会让高阶头目直接顶到 12 回合上限判负（t3 实测只剩 6% 胜率），
// 1.2 又太软（全程 100% 胜率，头目没有存在感）。
// 2026-11-21 重标了 t2/t3（见下面各行注释），其余阶维持原解算值：
// t4 1.5 → 100% / t5 1.5 → 100% / t6 1.0×1.5 → 100%。
// 越往后普通场越多，头目得相对更硬才不会变成白送。
export const BOSS_SCALE = {
  1: { hp: 2, atk: 1.1 },
  // 2: 血 2 → 1.6（2026-11-21 重标）。原值让哥布林洞穴头目 HP723 对玩家 HP197，
  //    本阶 80/80 全战死、整趟 0%；高一阶号却是 100% —— 死墙。1.6/1.1 实测 66%，1.6/1.2 62%。
  2: { hp: 1.6, atk: 1.1 },
  // 3: 血 1 → 1.3（2026-11-21 重标）。配合 TIER_NORM[3].hp=425 后，原值 {1,1} 会让
  //    全部 7 个头目地点 100%（墙消失）；1.3/1.0 时硬的那批（地下城 53%、沉塔遗迹 57%、
  //    卡斯雪山 88%）保留墙感，偏弱的 4 个地点仍 100%，均 85%/低 53%。
  3: { hp: 1.3, atk: 1 },
  // 2026-11-24 第三次重标：t4~t6 的头目此前全 100% 胜（剩血 65~75%），头目没有存在感。
  // 只抬 atk 不抬血 —— 血一厚就变成「磨 10 回合」，而 atk 抬上去是「撑不住」，
  // 这两种手感完全不同，用户要的是后者（他要「专属武器差距」，说明他在意被揍的感觉）。
  // 2026-11-24 第四次重标（配合 WEAPON_SKILL_SCALE=0.7 与新的 TIER_NORM）：
  // 仍是「只抬 atk 不抬血」的原则 —— 血一厚就变成「磨 10 回合」，atk 抬上去才是「撑不住」。
  // 实测（n=60）：t4 element 85%/15% 战死、t5 element 98%/2% 战死、
  // 近战 t4~t6 全 100% 但剩血 20~35%、t6 近战头目剩血 4%。
  4: { hp: 1.6, atk: 1.2 },
  5: { hp: 2, atk: 1.28 },
  6: { hp: 1.5, atk: 1.8 },
};

// 一趟出行打几场（用户 m03197 第 4 条：「地下城可以 3 场，但是概率递减 100% 80% 60%」）。
// 算法：按地点危险度定「最多几场」和「每一场还打不打的概率」。第一场必打（真的遇上了），
// 后面每场按概率递减 —— 所以深度地图才可能连战，安全区永远只有一场。
//
// 2026-11-11 用户 m05495 拍板 15A+C「每趟保底 1 场」：连安全区也一定打一场，
// 不然她一天在附近森林转 11 趟、一场都碰不上，战斗经验永远不涨（实测 70 趟只打 7 场）。
// 保底由调用方（world.mjs 的 arrive）对第一场传 rollEncounter(..., force=true) 实现。
// 2026-11-16 用户 m02585「越高级的采集点，怪物就越强，轮数就越多，额外加个boss选项，
// 如果有boss就更难打」/ m02603「要加上可以配置战斗轮次和是否有boss」：
// 场次不再从危险度猜，改成读地点自己的 battles 字段（地图编辑器可配）。
// 危险度只留作旧数据 / 没写 battles 时的兜底。
export function encounterPlan(place) {
  const danger = DANGER[place?.id] ?? 10;
  const boss = !!place?.boss;
  // 安全区永远 1 场，而且不吃 boss
  if (SAFE[place?.id]) return { max: 1, chances: [1], boss: false };
  const configured = Number(place?.battles);
  const max = Number.isFinite(configured) && configured > 0
    ? Math.min(MAX_TIER + 1, Math.round(configured))
    : danger >= DEEP
      ? 3
      : danger >= 20
        ? 2
        : 1;
  // 递减概率：第一场必打，之后按 0.8 / 0.7 / 0.6 / 0.5 走，最低不低于 0.45
  // （高阶点场次多，但越往后越像「走到深处才撞上」，不至于每一场都必打）。
  const chances = [];
  for (let i = 0; i < max; i++) {
    chances.push(i === 0 ? 1 : Math.max(0.45, 1 - i * 0.15));
  }
  return { max, chances, boss };
}

/** 这个地点会不会碰上东西；返回遭遇对象或 null。
 * factor：连战时第 2、3 场的概率系数（用户 m03197：100% / 80% / 60%）。
 * force：跳过概率掷骰，一定撞上（用户 m05495 拍板 15A「每趟保底 1 场」）。
 * boss：这一场是头目战（用户 m02585）。头目从本点怪池里挑最强的那只，血/攻拔高，
 *       掉落按 3 倍 value 记，并标 isBoss —— 前端和战斗结算靠这个字段区分。 */
export function rollEncounter(place, stats, rand = Math.random, factor = 1, force = false, boss = false) {
  const base = DANGER[place?.id] ?? 10;
  // 出手轻的装备能少惹事（速度越高越容易绕开），但深地点只削一半减免，且保底九成。
  const raw = Math.min(0.35, (stats?.spd || 0) * 0.002);
  const spdCut = base >= DEEP ? raw * 0.5 : raw;
  // 轻步 / 摇篮曲 / 风爆这类「少惹事」的技能：直接按比例压低遭遇率（2026-11-09）
  const fleeCut = Math.min(0.5, stats?.flee || 0);
  const floor = base >= DEEP ? Math.round(base * 0.9) : 2;
  const chance = Math.max(
    floor,
    Math.min(100, Math.round(base * (1 - spdCut) * (1 - fleeCut))),
  );
  // 连战递减：第一场 factor=1（原概率），第二场 0.8，第三场 0.6。
  // 直接乘在最终概率上 —— 不然「必遇」的深地点后面几场也永远必遇，就没有递减感。
  const scaled = Math.max(0, Math.min(100, Math.round(chance * factor)));
  if (!force && rand() * 100 >= scaled) return null;
  const list = poolFor(place);
  // 自定义属性池「没有就放空」：筛不出怪时该点不刷怪，直接返回 null（world.mjs 遇到 !enc 记为「这轮空了」）
  if (!list.length) return null;
  // 头目：挑本点能出的最强那只（strengthOf 最大）；没有怪池就退回全表最强。
  // 2026-11-30 用户 m00546 第②条 / 2A：八个点改成 places.mjs 里手写 `bossEnemy`，
  // 优先用指定那只（按 id 全表查，即便它不在本点常规怪池里 —— 手写头目就是要它自己），
  // 没指定的点仍走「池里最强」。
  const wantBoss = boss && place?.bossEnemy ? ENEMY_BY_ID.get(place.bossEnemy) : null;
  const picked = wantBoss
    || (boss
      ? list.slice().sort((a, b) => strengthOf(b) - strengthOf(a))[0] || ENEMIES.slice().sort((a, b) => strengthOf(b) - strengthOf(a))[0]
      : list[Math.floor(rand() * list.length) % list.length]);
  // 头目数值按「地点阶」查表（不是按抽到那只怪的阶）：poolFor 允许 ±1 阶，
  // 五阶点有机会抽出六阶怪，若按怪的阶查表会让同一个点内的头目难度忽高忽低。
  // 按地点阶查 = 同一阶的点难度一致，曲线才能平滑。
  const placeTier = Math.max(1, Math.min(6, Math.round(place?.tier || ENEMY_TIER[picked[0]] || 1)));
  const bK = BOSS_SCALE[placeTier] || BOSS_SCALE[1];
  const k = boss ? 1 : 0;
  // 同一阶的地点必须一样难（用户 m04465 实测：同为 1 阶，meadow 100%、cliffbeach 0%）。
  // 根因是 poolFor 允许 ±1 阶 —— 一阶点会抽到二阶怪，而二阶怪血是一阶的 4.6 倍。
  // 所以按「地点阶」把抽到的怪归一到该阶的基准值（只归一 hp/atk/mag，def/spd 保留个性）。
  const norm = TIER_NORM[placeTier] || TIER_NORM[1];
  const ownTier = ENEMY_TIER[picked[0]] || 1;
  const ownBase = TIER_MEDIAN[ownTier] || TIER_MEDIAN[placeTier] || TIER_MEDIAN[1];
  const clampK = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  // 血：按「该阶中位」等比缩放到标定值 —— 夹子必须很宽，否则标定值一旦超出
  // 0.6~1.6 倍中位就被截断，TIER_NORM.hp 改了等于没改（实测 t4 标到 17730 仍只有 3.4 回合）。
  // 归一后同一阶的点血线一致，怪之间的厚薄比例仍然保留。
  // 下限 0.05 → 0.005（2026-11-24）：一阶点允许抽到二阶怪，`TIER_NORM[1].hp/TIER_MEDIAN[2].hp`
  // 只有 150/6050=0.0248，被 0.05 兜住 ⇒ 那只怪拿到 418 血（一阶标定 150 的 2.8 倍），
  // 真实存档里就出现了「附近森林 1~3 回合秒杀、低语森林 418 血打不动」的同阶断层。
  const hpTarget = PLACE_HP_TARGET[placeTier] || norm.hp;
  const hpFit = clampK((picked[2] || ownBase.hp) / Math.max(1, ownBase.hp), 0.85, 1.12);
  const crossMul = ownTier > placeTier ? 0.95 : 1;
  const atkFit = clampK((picked[3] || 1) / Math.max(1, ownBase.atk), 0.85, 1.15);
  // 物理型怪（原 mag≈0）不蹭 0.7 魔攻保底；法攻怪保持相对中位的差异
  const rawMagRatio = (picked[4] || 0) / Math.max(1, ownBase.mag);
  const magFit = rawMagRatio < 0.35 ? 0.55 : clampK(rawMagRatio, 0.8, 1.15);
  const hp = Math.round(hpTarget * hpFit * crossMul * (boss ? bK.hp : 1));
  const defBase = PLACE_DEF_NORM[placeTier] || 2.2;
  const defFit = clampK((picked[5] || 10) / Math.max(1, ownBase.def || 30), 0.8, 1.25);
  const mdefFit = clampK((picked[6] || 10) / Math.max(1, ownBase.mdef || 20), 0.8, 1.25);
  return {
    enemy: picked[0],
    label: boss ? `${picked[1]} · 头目` : picked[1],
    hp,
    maxHp: hp,
    atk: Math.max(1, Math.round(norm.atk * atkFit * (boss ? bK.atk : 1))),
    mag: Math.max(1, Math.round(norm.mag * magFit * (boss ? bK.atk : 1))),
    def: Math.max(1, Math.round(defBase * defFit * (boss ? 1.15 : 1))),
    mdef: Math.max(1, Math.round(defBase * mdefFit * (boss ? 1.15 : 1))),
    spd: picked[7],
    worth: Math.round(picked[8] * (1 + 2 * k)),
    isBoss: !!boss,
    drops: enemyDrops(picked[0]),
  };
}

/**
 * 这个地点会出哪些怪（用户 m04332：出城详情要先把怪物类型列出来）。
 * 只给 id / 名字 / 阶位，不给数值 —— 面板上写「会碰上什么」就够，
 * 具体血量攻击力让她自己去撞。
 */
export function enemiesAt(placeId, place) {
  return poolFor(place || { id: placeId }).map((e) => ({
    id: e[0],
    label: e[1],
    tier: ENEMY_TIER[e[0]] || 1,
    /* 用户 m04886「还有怪物类型的补充」：采集点详情页也要能看到「这一带是哪一族」。 */
    type: ENEMY_TYPE[e[0]] || "野兽",
  }));
}

/**
 * 怪物图鉴（用户 m04313：「在战斗经验条这边加一个怪物的图鉴，类似炼金图鉴」）。
 * 跟素材图鉴一个套路：全部列出来、没见过的是灰的，见过了才露名字和数值。
 * 出没地用的是采集点中文名，别把 meadow 这种 id 漏到界面上。
 *
 * 2026-11-18 用户 m05744 第 4 条：「怪物图鉴要显示遇到过的地方，还有击败次数（以后做成就用）」
 * ⇒ 多两本账，都由 world.mjs 的战斗循环维护：
 *    metPlaces：怪物 id → 真正撞见过它的地点名（不是「它可能出现在哪儿」的全量表）
 *    beaten   ：怪物 id → 打赢过几次
 * places（全量出没地）保留不动，前端把两者分开显示。
 */
let _bookPlacesCache = null;
function bookPlacesByFoe() {
  if (_bookPlacesCache) return _bookPlacesCache;
  const out = {};
  for (const p of PLACES) {
    if (!isLiveSpot(p.id)) continue;
    const label = p.label || PLACE_LABELS[p.id] || p.id;
    for (const item of poolFor(p)) (out[item[0]] ??= []).push(label);
  }
  _bookPlacesCache = out;
  return out;
}

export function enemyBook(seen = {}, metPlaces = {}, beaten = {}) {
  const byFoe = bookPlacesByFoe();
  return ENEMIES.map((e) => {
    const met = Array.isArray(metPlaces[e[0]]) ? metPlaces[e[0]] : [];
    return {
      id: e[0],
      label: e[1],
      tier: ENEMY_TIER[e[0]] || 1,
      /* 用户 m04886「还有怪物类型的补充」：图鉴上标出族类，方便对着装备/属性看该带什么。 */
      type: ENEMY_TYPE[e[0]] || "野兽",
      hp: e[2],
      atk: e[3],
      mag: e[4],
      def: e[5],
      mdef: e[6],
      spd: e[7],
      worth: e[8],
      // 2026-12-09 用户 m110459：死点不再印（它已经不在任何一带的图上）。
      places: byFoe[e[0]] ? [...byFoe[e[0]]] : e[9].filter((pid) => isLiveSpot(pid)).map((pid) => PLACE_LABELS[pid] || PLACES.find((x) => x.id === pid)?.label || pid),
      // 实际遇见过的地方（按第一次撞上的先后）
      metPlaces: met,
      // 打赢过几次（以后做成就用）
      beaten: Number(beaten[e[0]]) || 0,
      seen: !!(seen && seen[e[0]]),
    };
  });
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * 开打时的血量上限（2026-11-13 用户 m01589 拍板第 5 条 B「HP 加上等级加成」）。
 *
 * 以前血量 = 精力，上限硬顶 100 —— 三阶怪 atk 30 上下，每回合挨 15~18，
 * 六回合就被打穿，等级涨到头也没用。现在多一条加法通道：
 *   血量 = 精力（20~100 的保底） + 装备 hp + 技能 hp + 等级 hp（每级 +2）
 * `stats` 来自 workshop.effects()，等级那部分已经加在 stats.hp 里了，这里不再重复算。
 * world.mjs 的战斗评级要用同一个数，所以抽成函数导出，别两边各写一遍。
 */
export function maxHpOf(stats) {
  // 2026-11-16 用户 m14267：血条从「精力」里拆出来了，现在是独立的一条 HP。
  // 上限 = 100 + 装备/等级/技能给的 hp（和以前满精力时一样宽，见 core/vitals.mjs）。
  // 老调用方（没有 hp 加成的）也还能拿到 100，不会因为拆分忽然变成 0 血。
  return vitalsMax(stats).hp;
}

/** 三条上限。world.mjs 要拿它去填存档和前端，所以一起导出。 */
export function maxVitalsOf(stats) {
  return vitalsMax(stats);
}

/**
 * 技能属性 → 装备给的加成（2026-11-17 用户 m02423）。
 * `attrBoost` 形如 `{烈焰: 0.2, 星辰: 0.2}`（来自四叶草/魔女武装的赋色后缀）；
 * 技能 `attr` 可能是「战技·星辰」这种复合串，所以按「·」拆开逐个匹配，
 * 取其中最大的一条（不累加 —— 否则双属性件配双属性技能会爆）。
 */
export function attrMultiplierFor(attrBoost, attr) {
  if (!attrBoost || typeof attrBoost !== "object" || !attr) return 0;
  const parts = String(attr).split("·").map((s) => s.trim()).filter(Boolean);
  let best = 0;
  for (const p of parts) {
    const v = Number(attrBoost[p]) || 0;
    if (v > best) best = v;
  }
  return best;
}

/**
 * 「某系战斗技能伤害 +X%」—— 2026-11-20 用户 m07185 的备注：
 * 「奥义·星光之舞：星辰战斗系的技能伤害提升20%」「奥义·暗夜之舞：暗影…」
 * 「奥义·虚空之舞：虚空…」「奥义·元素之舞：元素战斗系的伤害提升20%（冰火雷这些）」。
 *
 * 与 attrMultiplierFor（装备赋色）分开：那个是「属性对应的装备」，这个是
 * 「学派对应的招式」，两个可以同时吃，但同一个池子里取最大不累加。
 * 「元素战斗系」在 effectsOf 里已经展开成烈焰/冰霜/雷电/风暴/大地/海洋/奥术/元素九个键。
 */
export function seriesMultiplierFor(seriesBoost, attr) {
  if (!seriesBoost || typeof seriesBoost !== "object" || !attr) return 0;
  const parts = String(attr).split("·").map((s) => s.trim()).filter(Boolean);
  let best = 0;
  for (const p of parts) {
    const v = Number(seriesBoost[p]) || 0;
    if (v > best) best = v;
  }
  return best;
}

/**
 * 复合技能：「战技·星辰」「战技·大地」这种 —— 2026-11-17 用户 m02472 第 3 条
 * 「看设定集，这种复合技能是物伤+魔伤 你估计要算一下这个加成」。
 *
 * 设定集里的括号写法决定它是哪一类：
 *   · 「战技·X」  = 拿兵器打、但掺了 X 系的力量 ⇒ **物理 + 魔法两段伤害**
 *     （星辉斩挥刀是物理，刀上那层星辰是魔法，两边各挨对方一记防御）
 *   · 「X·Y」     = 纯法术复合（烈焰·风暴、暗影·雷电…）⇒ 两段都是魔法，
 *     打在同一个 mdef 上，拆开算只是把同一个数加两遍，所以**不拆**，仍走单段。
 *   · 「战技」    = 纯武技 ⇒ 单段物理。
 *
 * 权重：主武技所以物理占大头 —— 见 COMPOSITE_SPLIT。
 * 两段各自减伤、各自取整、各自吃暴击，所以「高物防低魔防」的怪会被魔法那一段吃掉，
 * 「高魔防」的怪反过来 —— 这正是复合技该有的手感。
 */
export function isCompositeSkill(use) {
  if (!use || !use.attr) return false;
  const parts = String(use.attr).split("·").map((s) => s.trim()).filter(Boolean);
  if (!parts.includes("战技")) return false;
  return parts.some((p) => p !== "战技");
}

/** 「战技·X」两段的功率权重：物理 60% / 魔法 40%。 */
export const COMPOSITE_SPLIT = { physical: 0.6, magic: 0.4 };

/**
 * 一次伤害：物理打 def、魔法打 mdef，最低 1 点。
 * 防御按「减伤比例」算，不是直接抵扣 —— 否则高防角色会被完全免疫，双方永远打不死。
 */
export function damageOf(attack, defense, power = 1, rand = Math.random) {
  const mit = Math.max(0, defense) / (Math.max(0, defense) + DEFENSE_CONSTANT);
  const raw = attack * power * (1 - mit) * (0.85 + rand() * 0.3);
  return Math.max(1, Math.round(raw));
}

/**
 * 2026-11-24 用户 m02559「法系武器的伤害是不是不会加成到技能上」—— 确认：确实不会。
 *
 * 原来的结算链里，技能的伤害只有「技能的固定区间 + 面板 atk×atkScale + 面板 mag×magScale」，
 * 主手武器自己的 `damageMin/damageMax` 一个字节都没进去（只有普攻 `weaponDamage` 会用它）。
 * 后果是专属武器「同阶 3 倍区间」的优势**只有普攻吃得到**：
 * T6 法杖从普通换到专属，普攻 ×3.94，技能「世界终结」只 ×1.07 ——
 * 技能流玩家换武器几乎无感，这也让「专属武器差距」的体感和数字对不上。
 *
 * 这里给技能补一项**武器区间贡献**：按主手区间均值 × 系数加成。
 * 取 0 = 完全回到旧行为（这条留着是为了将来调参不必翻代码逻辑）。
 *
 * ⚠️ 2026-11-24 用户 m02876「都5-6阶了为什么还是普攻为主力输出？」—— 根因在**专属武器自身的数值**，
 * 不在这个全局系数上。实测（对手 def/mdef 300、rand 固定 0.5，技能/普攻）：
 *   普通主手：T3 ×1.94、T4 ×1.91、T5 ×1.41、T6 ×1.25（正常，技能是主力）
 *   专属主手：T3 ×0.91、T4 ×0.75、T5 ×0.61、T6 ×0.54（**越高阶技能越不如直接砍**）
 * 原因：专属区间 T3 135~210 → T6 2925~4500 涨 21 倍，而技能基础 T3 90~150 → T6 1200~2000 只涨 13 倍。
 *
 * 🔴 边界（用户 m03027 拍板「不要改已经改完的技能值，属性值，你要只是修改专属武器的数值」）：
 * 这个全局系数、SKILL_BASE、TIER_NORM 都**不许再动**；专属武器的手感靠它自己带的
 * `skillScale` 解决（见 `alchemy.mjs` 生成器里 isClover / isWitch 两支）。
 */
export const WEAPON_SKILL_SCALE = 0.15;

/**
 * 主手兵器这一手能砍出多少（区间抽一次）—— 2026-12-06 用户 m00603 的加法结算地基。
 *
 * 原话：「应该是武器伤害+技能伤害才是最终的」「理论上就算放一阶技能伤害也不应该低于武器伤害」。
 *
 * 所以现在的模型是：
 *   普攻     = 兵器这一手 + 属性加成（atk/mag × 0.35）
 *   物理技能 = 兵器这一手 + 技能本体 + 属性加成（atk × atkScale）
 *   魔法技能 = 技能本体 + 魔法加成（**不含兵器这一手**，用户 m00649 拍板）
 * 炼金爆弹 / 卷轴不走兵器（它们本来就不是拿兵器打出来的）。
 */
export function weaponStrikeRoll(hand, rand = Math.random) {
  if (!hand) return 0;
  const lo = Math.max(0, Number(hand.damageMin) || 0);
  const hi = Math.max(lo, Number(hand.damageMax) || lo);
  if (hi <= 0) return 0;
  return lo + (hi - lo) * Math.max(0, Math.min(1, rand()));
}

/**
 * @deprecated 2026-12-06 起加法结算不再用它（技能整份吃兵器区间，不再按系数补一小截）。
 * 保留导出只为旧探针/旧测试不炸；新代码请用 {@link weaponStrikeRoll}。
 */
export function weaponSkillBonus(hand) {
  if (!hand) return 0;
  const lo = Math.max(0, Number(hand.damageMin) || 0);
  const hi = Math.max(lo, Number(hand.damageMax) || lo);
  if (hi <= 0) return 0;
  const scale = Number(hand.skillScale) > 0 ? Number(hand.skillScale) : WEAPON_SKILL_SCALE;
  return Math.round(((lo + hi) / 2) * scale);
}

/**
 * 技能/炼金物的真实结算：固定区间只抽一次，物攻与魔攻是加算而非整段乘算。
 *
 * `weaponRoll` 是「主手兵器这一手」—— 只有物理技能会传，魔法技能传 0（用户 m00649）。
 */
export function scaledDamage(source, stats, defense, rand = Math.random, weaponRoll = 0) {
  const lo = Math.max(0, Number(source?.damageMin) || 0);
  const hi = Math.max(lo, Number(source?.damageMax) || lo);
  const roll = lo + (hi - lo) * Math.max(0, Math.min(1, rand()));
  const atk = Math.max(0, Number(source?.atkScale) || 0) * Math.max(0, stats.atk || 0);
  const mag = Math.max(0, Number(source?.magScale) || 0) * Math.max(0, stats.mag || 0);
  const gear = Math.max(0, Number(weaponRoll) || 0);
  return damageOf(roll + atk + mag + gear, defense, 1, rand);
}

/**
 * 普攻沿用武器区间；旧存档没有区间时退回武器属性。
 *
 * 2026-12-07 用户 m02102：「高阶都是魔武混着打，法系普攻是物理攻击，你用法杖敲人」
 * ⇒ **普攻一律按物理结算**：吃面板物攻、打物防，法杖也不例外。
 *   法杖的魔攻只在技能那一路生效（magScale 0.75），平A 是抡起棍子砸人。
 *   之前那版让法杖平A吃魔攻×0.25，等于法系「平A＝半个技能」，既不是用户要的手感，
 *   也让 STAFF_MAG_RATIO 抬上去的魔攻把平A一起带飞了。
 */
export function weaponDamage(hand, stats, defense, rand = Math.random) {
  if (!hand) return damageOf(stats.atk || 0, defense, 1, rand);
  if (hand.damageMax > 0) {
    // 普攻本来就是「兵器这一手 + 属性加成」，区间当底，不再额外叠 weaponRoll。
    return scaledDamage({ ...hand, atkScale: 0.35, magScale: 0 }, stats, defense, rand);
  }
  return damageOf(stats.atk || 0, defense, 1, rand);
}

/**
 * 主手武器的「族」—— 2026-11-16 用户 m13207 要的「技能要和装备绑定」。
 * 旧版主手只有 8 件（法杖 4 / 剑 3 / 匕首 1），所以族只有三种。
 * 判定不靠写死的 id 表（以后加新武器还要改两处），而是：
 *   有 mag 没 atk → staff；有 atk 没 mag → melee；两边都有 → hybrid。
 * id 表只用来给匕首这类「atk 有、但不算正经剑」的补一刀。
 */
// 兵种判定表跟技能门槛都住在 alchemy.mjs（那边是数据源，这边只是用）。
// 原先写在这里会跟 alchemy → combat 的反向引用成环，2026-11-16 挪走，这里 re-export 保持旧名字可用。
export {
  WEAPON_KIND,
  WEAPON_LABEL,
  weaponKindOf,
  skillAllowed,
} from "./alchemy.mjs";

/**
 * 打一场。stats = {atk, mag, def, mdef, spd, skills, energy, guard, weaken, first, pierce, hand}。
 * 返回 { outcome: "won" | "lost", rounds, hpLeft, enemyLeft, log[] }。
 * 不修改任何外部状态 —— 扣精力、掉收获由调用方做。
 */
/**
 * 白板四属性（2026-11-18 用户 m03116 第 4 条「把所有属性全部显示，前面是总属性」）。
 *
 * 以前这几个数直接写死在 fight() 里（`atk: 6 + stats.atk`），面板那边拿不到，
 * 只能显示「加成值」——于是装备页写着「魔力 6」、状态条写着「46/46」，看着像 bug。
 * 抽成常量之后面板能算真正的总值，战斗里的算法也一个字没变。
 */
export const BASE_STATS = { atk: 6, mag: 4, def: 3, mdef: 2, spd: 40 };

export function fight(enemy, stats, rand = Math.random) {
  // 2026-11-16 用户 m14267：战斗改成吃三条资源（HP 血 / MP 魔 / SP 体力），
  // 不再是「血量 = 精力」。三条的当前值都从 stats 里带进来（world.mjs 填），
  // 打完把剩多少写回返回结果，由调用方落回存档。
  const caps = vitalsMax(stats);
  // 2026-12-06 修 hp 双算：`stats.hp` 是「装备/等级/技能给的 hp 加成」（vitalsMax 把 100 加上去才是上限），
  // 当前血量是另一条通道，world.mjs 现在放在 hpNow / mpNow / spNow。
  // 以前 world.mjs 把当前血量塞进 stats.hp，于是上限 = 100 + 当前血量：
  // 满血 136 出门时战斗里上限变 236、血条只显示 58%、「狂战士」按已损失 42% 白送加成、
  // 战果评级（剩多少血除以 startHp）也跟着错。
  // 旧调用方只传 stats.hp 的（探针、老测试）仍按「当前血量」解释，向后兼容。
  const cur = (nowKey, key) => (stats?.[nowKey] !== undefined ? stats[nowKey] : stats?.[key]);
  const mine = {
    hp: pickVital(cur("hpNow", "hp"), caps.hp),
    maxHp: caps.hp,
    mp: pickVital(cur("mpNow", "mp"), caps.mp),
    maxMp: caps.mp,
    sp: pickVital(cur("spNow", "sp"), caps.sp),
    maxSp: caps.sp,
    atk: BASE_STATS.atk + (stats.atk || 0),
    mag: BASE_STATS.mag + (stats.mag || 0),
    def: BASE_STATS.def + (stats.def || 0),
    mdef: BASE_STATS.mdef + (stats.mdef || 0),
    spd: BASE_STATS.spd + (stats.spd || 0),
    // 2026-12-06 用户 m00603「应该是武器伤害+技能伤害才是最终的」：
    // 兵器这一手整份进物理技（`weaponRoll` 每次出手抽一次），魔法技不吃（用户 m00649）。
    // `weaponMid` 只给挑招估伤用（不能每次排序都掷骰，否则同一手会飘）。
    weaponMid: (() => {
      const h = stats.hand || null;
      if (!h) return 0;
      const lo = Math.max(0, Number(h.damageMin) || 0);
      const hi = Math.max(lo, Number(h.damageMax) || lo);
      return hi > 0 ? (lo + hi) / 2 : 0;
    })(),
    weaponBonus: weaponSkillBonus(stats.hand || null),
  };
  const foe = { ...enemy };
  // 2026-12-26：恶搞饰品的种族克制（vsFamily = { 地精: 0.30 … }）。按这只怪的
  // ENEMY_TYPE 取对应那一档，整场对它的每一手伤害都乘（1 + bonus）。
  const famKey = ENEMY_TYPE[enemy.enemy] || ENEMY_TYPE[enemy.id] || enemy.type || "";
  const foe_vsFamily = famKey && stats.vsFamily ? clamp(Number(stats.vsFamily[famKey]) || 0, 0, 0.6) : 0;
  // ── 元素状态（2026-11-25）──
  //
  // 演变过程（重要，别回退）：
  //   ① 最初按用户「燃烧可以点燃目标…冰系减速，雷系麻痹，风系加速，地系降防」做了五系全套
  //   ② 实测单系最高 +28pt 胜率（用户质疑「会极大影响战斗」是对的），削了三轮压到平均 +1.0pt
  //   ③ **用户 m14708 拍板：「开不开效果只影响1%？那就给灼烧单独效果就行了，
  //      其他元素特效就不用了」** ⇒ 保留烈焰灼烧，冰霜/雷电/风暴/大地四个全部删掉。
  //
  // 现在只有一条：**烈焰系魔法攻击命中 → 灼烧**，接下来 3 回合各烧掉这一击 8% 的伤害。
  // ⚠️ 只有 element === "magic" 的**攻击技**才挂：物理战技、辅助技、炼金爆弹都不挂。
  const st = { burn: 0, burnDmg: 0 };
  const ELEM_STATUS_NAME = { 烈焰: "灼烧" };
  // 2026-11-25 用户「你有计算对应的战斗强度吗？…这个数值你要测试」：
  // 开关 —— `stats.__noStatus = true` 时灼烧完全不生效。
  // 只给平衡测试用（_sim_status.mjs / _sim_series.mjs 用它跑「有/无」对照），线上不传这个字段。
  const STATUS_ON = !stats.__noStatus;
  // ── 头目机制（2026-11-17 用户 m06688「1. BOSS 加机制」）──────────────────
  // 以前头目只是「血更厚、打更疼」的同一种怪，所以只能靠 BOSS_SCALE 硬凑阶梯。
  // 结果二阶头目因为玩家血薄（cap 220）被压成断崖：atk 从 1.15 到 1.3，胜率直接
  // 100% → 0%，不存在「80% 胜率 + 50% 剩血」的可解点（_calib15/16 扫全表确认）。
  // 现在给它三条真机制，让头目战变成「有节奏的一仗」而不是数值对撞：
  //   ① 架势条：被打就掉，掉光 → 硬直一回合（不还手、挨打 +35%），醒来回 60% 架势。
  //   ② 蓄力重击：每 3 回合蓄一次，蓄力那一手只出半力，下一手打 1.7 倍（有尖峰）。
  //   ③ 换形态：血量跌破一半时物理↔魔法互换、架势回满 —— 后半段是另一场仗。
  // 三条都只在 isBoss 时生效，普通怪一点都不受影响。
  const isBoss = !!enemy.isBoss;
  const bossBase = Math.max(300, Math.round((enemy.maxHp || enemy.hp || 1) * 0.22));
  const boss = isBoss
    ? {
        poiseMax: bossBase,
        poise: bossBase,
        stagger: 0,
        charge: 0,
        charged: false,
        phase: 1,
        magicForm: (enemy.mag || 0) > (enemy.atk || 0),
        short: String(enemy.label || "头目").split(" · ")[0],
      }
    : null;
  // 技能的被动减益：削弱（weaken）直接压敌人攻击，减伤（guard）按比例吃伤害。
  const weaken = clamp(stats.weaken || 0, 0, 0.6);
  if (weaken > 0) {
    foe.atk = Math.max(1, Math.round(foe.atk * (1 - weaken)));
    foe.mag = Math.max(1, Math.round(foe.mag * (1 - weaken)));
  }
  // 2026-11-23：`guard` 从 const 改成 let —— 结界类炼金装备（gear_barrier*）在战斗中
  // 撕开时要临时给自己叠一层减伤，见下面 gearUse 结算段的 barrier 分支。
  let guard = clamp(stats.guard || 0, 0, 0.7);
  const first = clamp(stats.first || 0, 0, 1);
  const pierce = clamp(stats.pierce || 0, 0, 0.6);
  // 2026-11-17 尾巴整批删除（用户 m02472）⇒ 尾击（条件追击）机制移除。
  // 2026-11-16 用户 m03586「加个天赋 战斗冥想，每回合回复5%的MP」/
  //   m03595「或者加个节约魔力消耗」：给战斗加两个资源侧的天赋口径。
  //   mpRegen = 每回合结束回「魔上限的百分比」；mpCostRate/spCostRate = 技能消耗倍率（<1 就是省）。
  const mpRegen = clamp(stats.mpRegen || 0, 0, 0.2);
  const spRegen = clamp(stats.spRegen || 0, 0, 0.2);
  // 天赋已在 workshop.effects() 合并过一次，战斗中不重复打折。
  const mpCostRate = clamp(stats.mpCostRate ?? 1, 0.5, 1);
  const spCostRate = clamp(stats.spCostRate ?? 1, 0.5, 1);
  // 2026-11-16 用户 m03609「你高阶了，魔女武装都到手了，就可以同时放魔法和物理，或者混合技能」/
  //   m03625「你可以魔力体力混着用」：拿魔导器（hybrid）时魔法/物理两边都放得出来，
  //   但**不能只烧一边** —— 交替出手，让 MP 和 SP 都在耗，不然蓝一见底就只能普攻。
  //   （handKind 在下面算出来，这里先留空，挑技能前再填）
  const log = [];
  // 2026-11-17 用户 m03193/m03928：天赋四系的战斗侧（战斗/魔法）在这里生效。
  // 分两类：
  //  ① 常驻类（破甲/施法加速/魔力涌流/属性放大）已经在 workshop.effects() 里
  //     拍进了 pierce/first/外层；这里只读 stats.talent 拿原值。
  //  ② 动态类（连击/怒气转伤/绝境反杀/元素共鸣/双属性叠加/反击）必须按回合算，
  //     否则「血低于三成 +75%」会变成常驻 +75%。
  const talent = stats.talent || {};
  const tCombo = clamp(talent.combo || 0, 0, 0.3);
  const tCounter = clamp(talent.counter || 0, 0, 0.6);
  const tRage = clamp(talent.rage || 0, 0, 0.3);
  const tLastStand = clamp(talent.lastStand || 0, 0, 0.8);
  const tResonance = clamp(talent.resonance || 0, 0, 0.4);
  const tDualAttr = clamp(talent.dualAttr || 0, 0, 0.5);
  const tAttrPower = clamp(talent.attrPower || 0, 0, 0.5);
  // 2026-11-23 用户 m09224 把天赋树从 21 条补到 32 条（四系各 8），新增六条要在这里落地：
  //   反击倍率（反击天赋自己带 30%）、战意沸腾（开场回体力）、魔力爆发（法术再放一轮）、
  //   双重施法（一场一次，连放两次）、魔导大师（按剩余魔力抬魔攻）、魔法精通（法术省蓝）。
  const tCounterPower = clamp(talent.counterPower || 0, 0, 1);
  const tSpStart = clamp(talent.spStart || 0, 0, 0.5);
  const tFastcast = clamp(talent.fastcast || 0, 0, 0.5);
  const tDoubleCast = (talent.doubleCast || 0) > 0;
  const tMagByMana = clamp(talent.magByMana || 0, 0, 0.6);
  const tMpSave = clamp(talent.mpSave || 0, 0, 0.6);
  // 2026-11-23 用户 m09224「双持」备注：「一回合可以攻击2次，副手算50%伤害，
  //   技能看双武器合计加成，副手也只计算50%」⇒ 两条分开落：
  //   ① 技能伤害按「主手 + 副手×50%」合计算攻击力（下面 let atk 那一段）；
  //   ② 每回合再补一下副手的独立打击，伤害按副手×50% 的攻击力单算一遍。
  // 没有副手兵器（盾/空）时两条都不生效。
  const tDualWield = (talent.dualWield || 0) > 0;
  const offPiece = tDualWield ? stats.offhand || null : null;
  const offAtk = offPiece ? Math.round((offPiece.atk || 0) * 0.5) : 0;
  const offMag = offPiece ? Math.round((offPiece.mag || 0) * 0.5) : 0;
  let comboStacks = 0;
  let spSpent = 0;
  let lastMagicSkill = null;
  // 「最后意志」是一轮一次免死，不是常驻减伤（用户 m09224 备注「一轮战斗一次，
  //   再次受到伤害就寄」）—— 所以用两个标记，免死之后那一手物理才 +50%。
  let lastStandUsed = false;
  let lastStandPending = false;
  // 「双重施法」也是一轮一次：第一次放法术时自动连放两次，那一下多扣五成魔力。
  let doubleCastUsed = false;
  // 「战意沸腾」开场就把体力抬起来（只影响这一场，不写回存档）。
  if (tSpStart > 0) {
    const back = Math.round(mine.maxSp * tSpStart);
    if (back > 0) {
      mine.sp = Math.min(mine.maxSp, mine.sp + back);
      log.push(`「战意沸腾」开场回了 ${back} 点体力`);
    }
  }
  // ── 挑技能（2026-11-16 用户 m13207 ③④）──
  // 改之前是「把攻击技能按 power 排个序，取最高的那条」，等于她闭着眼放大招：
  // 打高物防的怪照样抡拳头、手里没杖照样放火球。
  // 现在的口径：
  //   1) 先用手里那件东西过一道资格（法杖→魔法、兵器→近战、魔导器→都能）；
  //      过不了的技能不算，但要留一句解释给她，不然玩家会觉得技能凭空消失。
  //   2) 过了资格的攻击技能，按「对着眼前这只怪能打出多少」排序 ——
  //      物理打 def、魔法打 mdef，所以打铁皮怪时她会自己换法术，打高魔防的会改抡兵器。
  const handKind = stats.handKind !== undefined ? stats.handKind : weaponKindOf(stats.hand);
  // 2026-11-20 用户 m07185「战意怒吼：本轮物理伤害+10%防御-10%」——
  // effectsOf 已经把这些百分比汇总成 stats.atkPct / stats.defPct（整场生效）。
  // 这里直接乘到自己身上，别再开一套 buff 队列：这套技能都是「学会就常驻」，
  // 不存在「这一回合才有」的时效，做成常驻反而和面板上的数字对得上。
  if (stats.atkPct) mine.atk = Math.max(1, Math.round(mine.atk * (1 + stats.atkPct)));
  if (stats.defPct) mine.def = Math.max(0, Math.round(mine.def * (1 + stats.defPct)));
  // 2026-11-23 用户 m11081「什么各种药剂卷，炼金物品什么的」：
  // 原来只有 atkPct / defPct 两条，药剂要挂「魔攻/魔防」增益就没地方落。
  // 补上 magPct / mdefPct，四条同一个口径（都是整场生效的常驻百分比）。
  if (stats.magPct) mine.mag = Math.max(1, Math.round(mine.mag * (1 + stats.magPct)));
  if (stats.mdefPct) mine.mdef = Math.max(0, Math.round(mine.mdef * (1 + stats.mdefPct)));
  // 2026-11-16 用户 m03609「魔女武装都到手了，就可以同时放魔法和物理」/ m03625「魔力体力混着用」：
  // 拿魔导器（hybrid）时两边都放得出来，改成「上一手放魔法、这一手挑物理」交替，
  // 让 MP 和 SP 一起往下走，不会出现「蓝空了但体力满着只能普攻」。
  const mixedReady = handKind === "hybrid";
  const handName = stats.hand?.label || "";
  const allSkills = (stats.skills || []).map((id) => ({ id, ...(skill(id) || {}) }));
  const blocked = allSkills.filter(
    (s) => s.kind === "attack" && s.power && !skillAllowed(s, handKind),
  );
  // 2026-11-20 用户 m07185：「附加圣神伤害，需要学会同等级圣神魔法」——
  // 圣击 / 圣刃 / 神圣风暴 / 奥义·神圣审判 四条挂了 needSeries。
  // 没学会对应系的同阶魔法就当这条不存在（也不进 blocked 的提示，那是「手上没家伙」才说的）。
  const learnedIds = stats.skills || [];
  const seriesOk = (s) => !s.needSeries || needSeriesOk(s.needSeries, s.tier, learnedIds);
  const attackSkills = allSkills.filter(
    (s) => s.kind === "attack" && s.power && skillAllowed(s, handKind) && seriesOk(s),
  );
  const missingSeries = allSkills.filter(
    (s) => s.kind === "attack" && s.power && s.needSeries && !seriesOk(s),
  );
  // ── 炼金装备（用户 m03116 第 1 条）──────────────────────────────────────
  // 「3个炼金装备（使用类的，比如爆弹，强酸药剂，魔法炮等等，一轮战斗（到打完BOSS）
  //   每种只能使用一次，相当于2次技能）；炼金装备不加消耗永久使用，不然太麻烦了」
  // ⇒ 它们不进 attackSkills（不参与每回合挑招），而是像一张「额外的手牌」：
  //   第 1 回合先用掉一件，第 2 回合再用一件，三件最多撑头三回合；
  //   不扣 MP / SP；用过的记在 usedAlchemy 里，同一场不会再出现。
  //   `stats.alchemyGear` 由 workshop.effects() 汇总（见那里），每条长这样：
  //   { uid, label, use, element, power, pierce, weaken }。
  const alchemyGear = (stats.alchemyGear || []).slice();
  // 用户 m03116 第 1 条说的「一轮战斗（到打完BOSS）每种只能用一次」，
  // 原来这个 Set 建在 fight() 里 —— 而连战是每只怪各调一次 fight()，
  // 于是第二只怪又能把同一件装备再放一次，「到打完 BOSS」这句被违反（2026-11-19 修）。
  // 改成挂在 stats 上，由 world.mjs 每趟（一次出门遭遇的所有连战）新建一次：
  // 单独打一场时 stats 上没有这个字段，就地建，行为与以前一致。
  const usedAlchemy =
    stats.__usedAlchemy || (stats.__usedAlchemy = new Set());
  // 记账键：uid 是「这一件用过了」，kind 是「这一款用过了」。
  // 用户 m03116 第 1 条说的是「每种只能使用一次」，所以两把同款爆弹只能算一次；
  // 一件实体（uid）自然是它自己那一款的实例，两个键都要记。
  // 老存档里可能没有 recipeId（2026-11-19 之前在 workshop.effects() 里没带上），
  // 那种情况退回 label 当种类键 —— 同一款的名字是一样的，够用。
  const kindKeyOf = (x) => "kind:" + (x.recipeId || x.label || x.uid);
  // 2026-11-23 用户 m11081：撕开卷轴封着的那一手战术。
  // 卷轴是一次性的（撕开就没了），所以这里不按「每场一次」记账 —— 撕过的卷轴
  // 已经从成品库里扣掉了，这一场放完就清空 stats.scrollSpell 的写入方（world 那边）。
  // 排在手牌最前面：先把封着的法术放掉，再轮到炼金装备。
  const scrollSpell = stats.scrollSpell || null;
  let scrollUse = null;
  if (scrollSpell && !stats.__scrollUsed) {
    scrollUse = {
      uid: "scroll:" + (scrollSpell.recipeId || scrollSpell.label || "spell"),
      label: scrollSpell.label || "卷轴",
      recipeId: scrollSpell.recipeId || "",
      use: scrollSpell.use || "burst",
      element: scrollSpell.element === "magic" ? "magic" : "physical",
      power: scrollSpell.power || 1.5,
      damageMin: scrollSpell.damageMin || 0,
      damageMax: scrollSpell.damageMax || 0,
      atkScale: scrollSpell.atkScale || 0,
      magScale: scrollSpell.magScale || 0,
      pierce: scrollSpell.pierce || 0,
      weaken: scrollSpell.weaken || 0,
      heal: scrollSpell.heal || 0,
      guard: scrollSpell.guard || 0,
    };
  }
  // 估算一条技能对这只怪造成多少（不含暴击/破防这些随机量，够排序了）
  // 2026-11-17 用户 m02472 第 3 条之后，`战技·X` 是物伤 + 魔伤两段，
  // 估算也要按两段加，否则「高物防低魔防」的怪会低估复合技、自动挑错招。
  const estimate = (s, turn = 1) => {
    // 2026-11-20 用户 m07185：挑招要认新数值，否则「奥义·虚空湮灭」（无视防御、
    // 倍率不高）会被当成弱招放着不用，「元素附魔」这种附赠伤害也估不出来。
    // 这里按「这一手大概打多少」把附加部分乘进去，只用于排序，不影响真实结算。
    let mult = 1;
    const p = s.power || 1;
    const sm = seriesMultiplierFor(stats.seriesBoost, s.attr);
    if (sm > 0) mult *= 1 + sm;
    mult *= 1 + (s.rndMagic || 0) + (s.chase || 0);
    if (s.firstStrike && turn === 1) mult *= 1 + 0.5 * s.firstStrike;
    const split = isCompositeSkill(s);
    // 2026-12-06 用户 m00603：挑招估伤也要跟上加法结算 —— 兵器那一手对物理技是整份计入，
    // 对魔法技是 0（用户 m00649）。不跟的话，换了好兵器估伤没变，排序会把招式挑错。
    const wb = Math.max(0, Number(mine.weaponMid) || 0);
    if (split) {
      const pDef = s.ignoreDef ? 0 : foe.def * (1 - pierce), mDef = s.ignoreDef ? 0 : foe.mdef * (1 - pierce);
      const mid = ((s.damageMin || 0) + (s.damageMax || 0)) / 2;
      return mult * (
        (mid * COMPOSITE_SPLIT.physical + mine.atk * (s.atkScale || 0) + wb) * (1 - pDef / (pDef + DEFENSE_CONSTANT)) +
        (mid * COMPOSITE_SPLIT.magic + mine.mag * (s.magScale || 0)) * (1 - mDef / (mDef + DEFENSE_CONSTANT))
      );
    }
    const magic = s.element === "magic";
    const raw2 = magic ? foe.mdef : foe.def;
    const def2 = s.ignoreDef ? 0 : raw2 * (1 - pierce);
    const mid = ((s.damageMin || 0) + (s.damageMax || 0)) / 2;
    // 魔法技不吃兵器那一手（m00649），所以估伤里也只给物理技加。
    const gw = magic ? 0 : wb;
    return mult * (mid + mine.atk * (s.atkScale || 0) + mine.mag * (s.magScale || 0) + gw) * (1 - def2 / (def2 + DEFENSE_CONSTANT));
  };
  const best =
    attackSkills.sort((a, b) => estimate(b) - estimate(a))[0] || null;
  // 只在她「本来能用、现在因为手里没那件而放不出来」时说一句。
  // 拿剑的人放不出火球不是意外，是常识，不用说；但玩家花了卷轴学的技能
  // 忽然在战斗里不出现，得有句话交代，否则以为是 bug。
  if (blocked.length && handKind) {
    const b = blocked[0];
    log.push(`${handName ? "「" + handName + "」" : "空着手"}用不出${b.label}，换个打法`);
  } else if (blocked.length) {
    log.push(`空着手放不出${blocked[0].label}，只能硬上`);
  }
  // 「需要学会同等级圣神魔法」没达标的招 —— 学都学了，得说一句为什么不出手
  if (missingSeries.length) {
    log.push(`${missingSeries[0].label}要同阶神术配合，这一手放不出`);
  }
  // 2026-11-24：原来写 `best.label.split("")[0]`，日志变成「「奥」…先摆好架势」，
  // 看着像技能名被截断（用户反馈过的怪相）。这里直接用全名。
  if (guard > 0 && best?.label) log.push(`「${best.label}」先摆好架势`);
  else if (guard > 0) log.push("先摆好架势");

  let turns = 0;
  // 头目机制的三个小工具（普通怪时 boss 是 null，这些调用点全部短路）。
  // ① 掉架势：一击打掉「伤害占目标血量的比例 × 架势上限」，另有保底，
  //    免得高防角色一顿刮痧永远打不出硬直。
  const chipPoise = (dmg) => {
    if (!boss || boss.stagger > 0) return false;
    const ratio = dmg / Math.max(1, foe.maxHp);
    const cut = Math.max(boss.poiseMax * 0.07, boss.poiseMax * ratio * 2.2);
    boss.poise = Math.max(0, boss.poise - cut);
    if (boss.poise > 0) return false;
    // 架势打空 → 硬直：这一回合不还手，下次挨打更疼
    boss.stagger = 1;
    log.push(`「${boss.short}」架势被打散了`);
    return true;
  };
  // ③ 换形态：跌破一半血就换一套打法，同时把架势回满（后半段是另一场仗）
  const checkPhase = () => {
    if (!boss || boss.phase >= 2) return false;
    if (foe.hp > foe.maxHp * 0.5) return false;
    boss.phase = 2;
    boss.magicForm = !boss.magicForm;
    boss.poise = boss.poiseMax;
    boss.stagger = 0;
    boss.charge = 0;
    boss.charged = false;
    log.push(
      `「${boss.short}」换了个架势，${boss.magicForm ? "周身泛起魔力" : "握紧了兵器"}`,
    );
    return true;
  };
  // 2026-11-16 用户 m03609/m03625：魔导器可以「魔力体力混着用」。
  // ⚠️ 2026-11-17 修正：最早写的是「上一手魔法、这一手一定挑物理」的硬交替，
  // 实测这是**负收益** —— 魔女武装 mag 50 而 atk 16，硬塞一手物理等于拿 1/3 的
  // 伤害换「SP 也掉一点」，4 阶 5 连战从法杖的 100% 直接掉到 10%。
  // 正确口径：**先挑这一手能打出最高伤害的那条**（不分工种），
  // 只有当「这条要用的资源已经见底」时，才让位给另一边 ——
  // 这才是「魔力和体力混着用」本来的意思：两条资源都不浪费，
  // 而不是轮流硬用弱的那一侧。
  let lastWasMagic = null;
  // 2026-11-24：回合上限 12 → 16。重标定后单场平均 3~7 回合、头目 6~12 回合，
  // 12 会把「四阶法系头目 11.8 回合」这种正常硬仗误判成超时，等于把难度墙变成随机判负。
  const TURN_CAP = 16;
  while (mine.hp > 0 && foe.hp > 0 && turns < TURN_CAP) {
    turns++;
    // ── 我方出手 ──
    // 2026-11-16 用户 m14267「SP 用于是否近战/远程技能」：每回合都重挑一次 ——
    // 蓝/体力见底之后就打普攻，不能出现「没蓝了还在放火球」。
    const pick = () => {
      // 资源够不够：双属性技（战技·星辰）两边都要够
      const afford = (s) => {
        const c = costVitals(s);
        return Math.ceil(c.sp * spCostRate) <= mine.sp && Math.ceil(c.mp * mpCostRate) <= mine.mp;
      };
      const usable = attackSkills.filter(afford);
      if (!usable.length) return null;
      // 见底阈值：低于三成上限就算「这条快没了」，该换另一边
      const mpLow = mine.mp <= mine.maxMp * 0.3;
      const spLow = mine.sp <= mine.maxSp * 0.3;
      if (mixedReady && (mpLow || spLow)) {
        // 一边见底时，优先挑「不吃那条资源」的技能，把另一边用起来
        const prefer = (s) => {
          const c = costVitals(s);
          if (mpLow && c.mp === 0) return 1;
          if (spLow && c.sp === 0) return 1;
          return 0;
        };
        const scored = usable
          .map((s) => ({ s, p: prefer(s), d: estimate(s, turns) }))
          .sort((a, b) => b.p - a.p || b.d - a.d);
        return scored[0].s;
      }
      // 正常情况：打伤害最高的那条（魔导器/魔女武装就是靠这一步拿到「物理魔法都能用」的好处）
      return usable.slice().sort((a, b) => estimate(b, turns) - estimate(a, turns))[0];
    };
    // ⚠️ 别写 `pick() || best` —— 资源不够时 pick() 会返回 null，回退到 best
    // 就等于「没蓝了还在放火球」（实测过一次：mp=0 依然每回合放雷击）。
    // 返回 null = 这一下真的打不出技能，只能普攻；日志那边已经处理了 null。
    // 2026-11-17 用户 m03116 第 1 条：炼金装备是「额外的一手」，优先于普通技能。
    // 三件各自每场只能用一次（usedAlchemy 记账），用掉就轮到下一件；
    // 不扣 MP / SP（「不加消耗永久使用」），但**仍然吃掉这一个回合** ——
    // 敌人照样还手，不然三件白送三下伤害就太肥了。
    const gearUse = (scrollUse && !stats.__scrollUsed ? scrollUse : null) || alchemyGear.find(
      (x) => !usedAlchemy.has(x.uid) && !usedAlchemy.has(kindKeyOf(x)),
    );
    // 这一回合放炼金装备时不做普通挑招，也就不用为技能扣资源（下面 `if (use)` 会跳过）。
    const use = gearUse ? null : pick();
    const useMagic = use && use.element === "magic";
    // 扣资源（这一次放技能要付的账）
    // 2026-11-23 用户 m09224 的两个魔法侧天赋落在这一步：
    //   「魔法精通：释放魔法时，魔力消耗减少 15%」⇒ needMp 打折；
    //   「双重施法：一轮一次，一次释放2次魔法，魔力消耗增加 50%」⇒ 触发那一手多扣五成。
    const doubleCasting = !!(tDoubleCast && !doubleCastUsed && use && use.element === "magic");
    if (use) {
      const c = costVitals(use);
      const needSp = Math.ceil(c.sp * spCostRate);
      let needMp = Math.ceil(c.mp * mpCostRate);
      if (needMp > 0 && doubleCasting) needMp = Math.ceil(needMp * 1.5);
      if (needSp > 0) mine.sp = Math.max(0, mine.sp - needSp);
      if (needMp > 0) mine.mp = Math.max(0, mine.mp - needMp);
      spSpent += needSp;
      // 「混着用」的交替节奏只认魔法那一侧（纯物理/双属性都算「这一手不是纯法术」）
      lastWasMagic = needMp > 0 && needSp === 0;
      if (use.element === "magic") lastMagicSkill = use.attr || use.label || null;
    }
    // 魔导大师：蓝越满，法术越狠（按「剩余魔力比例」抬魔攻，最多 +30%）。
    // 用户 m09224 原话「按照当前魔力剩余量增加魔攻数值，最高30%」。
    let atk = useMagic ? mine.mag : mine.atk;
    // 双持只有独立副手一击；主击不再额外吃一次副手属性。
    if (useMagic && tMagByMana > 0 && mine.maxMp > 0) {
      const ratio = Math.max(0, Math.min(1, mine.mp / mine.maxMp));
      atk = Math.round(atk * (1 + tMagByMana * ratio));
    }
    const spellStats = { ...mine, mag: atk };
    // 破防：只按 (1-pierce) 算敌人防御
    const rawDef = useMagic ? foe.mdef : foe.def;
    // 2026-11-20 用户 m07185 备注「奥义·虚空湮灭：本次攻击无视防御」——
    // 这一招的防御直接按 0 算（比 pierce 60% 更彻底，是它存在的理由）。
    const def = use?.ignoreDef ? 0 : rawDef * (1 - Math.min(0.9, pierce + (use?.pierce || 0)));
    // 新技能的招式差异已经体现在基础区间；不再额外乘一次旧 power。
    let power = use && use.damageMax > 0 ? 1 : (use?.power || 1);    // 先手：第一回合格外疼
    if (turns === 1 && first > 0) power *= 1 + first;
    // 2026-11-17 用户 m02423「按后缀加成属性，比如火系 +20% 伤害」：
    // 赋了色的四叶草/魔女武装会把「烈焰 +20%」这类加成带进 attrBoost，
    // 放对应属性的技能时才吃得到（战技·星辰 这种双属性，两边都算）。
    // 「元素转化」天赋再把这份加成放大一成。
    const attrBoost = attrMultiplierFor(stats.attrBoost, use?.attr) * (1 + tAttrPower);
    if (attrBoost > 0) power *= 1 + attrBoost;
    // 2026-11-20 用户 m07185 的备注：「奥义·星光之舞 / 暗夜之舞 / 虚空之舞 /
    //   元素之舞」= 某一系战斗技能伤害 +20%。
    // stats.seriesBoost 是 `{星辰: 0.2, 暗影: 0.2, ...}`（effectsOf 汇总，封顶 60%），
    // 按技能 attr 的每一段去查、取最大 —— 和 attrBoost 一个口径
    //（不累加，否则「元素之舞」+「星光之舞」放一条「战技·星辰」会吃两份）。
    const seriesBoost = seriesMultiplierFor(stats.seriesBoost, use?.attr);
    if (seriesBoost > 0) power *= 1 + seriesBoost;
    // 2026-11-22 用户 m02702：技能树备注「按照同阶学会的 6 个元素属性数量加成，
    //   每学会一个加成就多一层」—— 魔法射手 / 元素弹雨 / 聚焦之虹 三条挂了 scaleByElements。
    //   层数取「这一招同阶位的六元素系已学条数」（0~6），每层加 scaleByElements 倍率。
    //   一阶就得一层都没有的话不惩罚，power 原样出去（备注里是「多一层」，不是「少一层」）。
    if (use?.scaleByElements) {
      const perTier = stats.elementTierCount || {};
      const n = Math.max(0, Math.min(6, Number(perTier[use.tier] || 0)));
      if (n > 0) power *= 1 + use.scaleByElements * n;
    }
    // ── 战斗天赋的动态部分（2026-11-17）──
    // 连击：这一场里连续出手一次叠一层，最多 3 层（死了/断了就归零）。
    if (tCombo > 0 && use) {
      comboStacks = Math.min(3, comboStacks + 1);
      power *= 1 + tCombo * comboStacks;
    }
    // 怒气转伤 → 狂战士（2026-11-23 用户 m09224 改名并改机制）：
    // 原话「按照当前生命值消耗量增加物攻数值，最高30%」⇒ 按「已损失生命比例」抬伤害，
    // 血越少打得越重，满血时一点加成都没有。
    if (tRage > 0 && mine.maxHp > 0) {
      const lost = Math.max(0, Math.min(1, 1 - mine.hp / mine.maxHp));
      if (lost > 0) power *= 1 + tRage * lost;
    }
    // 最后意志（2026-11-23 用户 m09224 改名并改机制）：
    // 原话「受到致死一击时只是把血降低到1点，并且下次物理攻击伤害增加+50%」，
    // 备注「一轮战斗一次，再次受到伤害就寄」⇒ 免死只挡一次（在敌人出手那段结算），
    // 这里只管「顶住之后那一手物理 +50%」。原来的「血低于三成 +X%」口径作废。
    if (lastStandPending && !useMagic) {
      power *= 1 + tLastStand;
      lastStandPending = false;
    }
    // 攻击技的削弱和吸血属于出手，不挂成「学会就常驻」。
    if (use?.weaken) {
      foe.atk = Math.max(1, Math.round(foe.atk * (1 - use.weaken)));
      foe.mag = Math.max(1, Math.round(foe.mag * (1 - use.weaken)));
    }
    // ⚠️ 吸血（use.heal）原来写在这里，但它要读 `dmg` —— 而 `dmg` 的声明在下面
    //    （`let dmg;` 在「先手/暴击」之后），于是只要放出任何一条「kind:attack + heal」
    //    的招式就抛 `ReferenceError: Cannot access 'dmg' before initialization`，
    //    整场战斗直接崩（2026-12-01 模拟续航时发现，受影响 8 条：疯狂生长 / 暗影猎犬 /
    //    地狱烈焰 / 心脏掌握 / 地狱之门 / 生命之炎 / 猩红地狱 / 生命吞噬）。
    //    挪到伤害全部结算完之后（`foe.hp -= dmg;` 之后），顺带也让它吃满连击/追击/连放的加成。
    // 元素共鸣：连着放同一系技能
    if (tResonance > 0 && lastMagicSkill && use && use.attr && use.attr === lastMagicSkill) {
      power *= 1 + tResonance;
    }
    // 双属性叠加：「战技·星辰」这类复合技额外吃一份
    if (tDualAttr > 0 && use?.attr && String(use.attr).includes("·")) power *= 1 + tDualAttr;
    // 2026-11-17 用户 m02472 第 3 条「看设定集，这种复合技能是物伤+魔伤 你估计要算一下
    // 这个加成」：`战技·X` 拆成物理 + 魔法两段，各打各的防御。
    // 不是这类技能的走原来那条单段（含 `烈焰·风暴` 这种纯法术复合 —— 两段都是魔法，
    // 打在同一个 mdef 上，拆了只是把同一个数加两遍，没意义）。
    // 2027-01-01 接上装备暴击（crit）：普攻（use 为 null）与技能都叠加人物总暴击 stats.crit
    const crit = rand() < ((use?.crit || 0) + (stats.crit || 0));
    let dmg;
    let dmgNote = "";
    // 2026-12-06 用户 m00603：这一手兵器能砍多少，物理技/战技整份叠在技能本体上。
    // 抽一次、复用给同一手的追加伤害，避免「附带那一下」另外掷一次骰。
    const weaponRoll = weaponStrikeRoll(stats.hand || null, rand);
    if (gearUse) {
      // 用户 m03116 第 1 条「每种只能使用一次」：
      // 同时记 uid（这一件用掉了）和种类键（这一款用掉了）。
      // 只记 uid 的话，带两件同款爆弹就能放两次 —— 那不是「每种一次」。
      usedAlchemy.add(gearUse.uid);
      usedAlchemy.add(kindKeyOf(gearUse));
      // 卷轴是整趟一次（不是每场一次）：记在 stats 上，world.mjs 每趟新建一次 stats。
      if (String(gearUse.uid).startsWith("scroll:")) stats.__scrollUsed = true;
      const gm = gearUse.element === "magic";
      const gDef = (gm ? foe.mdef : foe.def) * (1 - (gearUse.pierce || 0));
      dmg = gearUse.damageMax > 0
        ? scaledDamage(gearUse, mine, gDef, rand)
        : damageOf(gm ? mine.mag : mine.atk, gDef, gearUse.power || 1, rand);
      // 强酸这类「用过一次就削一层」的效果
      if (gearUse.weaken) {
        foe.atk = Math.max(1, Math.round(foe.atk * (1 - gearUse.weaken)));
        foe.mag = Math.max(1, Math.round(foe.mag * (1 - gearUse.weaken)));
      }
      // 2026-11-22 用户 m06337「炼金饰品可以装备释放的」：
      // 治疗结晶这一类是「放一次回血」，不打伤害。heal 按血量上限的比例回，
      // 同时把这一击的伤害清成 0 —— 否则它既回血又打人，比同阶炸弹还强。
      if (gearUse.heal) {
        const back = Math.max(1, Math.round(mine.maxHp * gearUse.heal));
        const before = mine.hp;
        mine.hp = Math.min(mine.maxHp, mine.hp + back);
        dmg = 0;
        dmgNote = `（炼金装备，回了 ${mine.hp - before} 点血）`;
      }
      // 2026-11-23 用户 m11081：新补的两种用法。
      //   drain 吸魔 —— 打一段伤害，同时按上限比例吸回魔力（不回血，只回蓝）
      //   purge 净化 —— 回血 + 回蓝，不打伤害
      //   barrier 结界 —— 不打伤害也不回，本场给自己叠一层 guard，由外层结算减伤
      // 都是「用一件、结算一次」，和 heal 那条走同一套挡位。
      if (gearUse.use === "drain" && gearUse.drainMp) {
        const back = Math.max(1, Math.round(mine.maxMp * gearUse.drainMp));
        const before = mine.mp;
        mine.mp = Math.min(mine.maxMp, mine.mp + back);
        dmgNote = `（吸魔，回了 ${mine.mp - before} 点魔力）`;
      }
      if (gearUse.use === "purge") {
        const hpBack = gearUse.heal ? Math.max(1, Math.round(mine.maxHp * gearUse.heal)) : 0;
        const mpBack = gearUse.restoreMp ? Math.max(1, Math.round(gearUse.restoreMp)) : 0;
        const bHp = mine.hp;
        const bMp = mine.mp;
        mine.hp = Math.min(mine.maxHp, mine.hp + hpBack);
        mine.mp = Math.min(mine.maxMp, mine.mp + mpBack);
        dmg = 0;
        dmgNote = `（净化，回了 ${mine.hp - bHp} 点血、${mine.mp - bMp} 点魔力）`;
      }
      if (gearUse.use === "barrier") {
        // 结界不独立开一套减伤，直接叠进这一场的 guard（下面敌人还手时 eDmg *= (1-guard)）。
        guard = clamp(guard + (Number(gearUse.guard) || 0), 0, 0.7);
        dmg = 0;
        dmgNote = `（撑起结界，这场减伤 +${Math.round((gearUse.guard || 0) * 100)}%）`;
      }
      dmgNote = dmgNote || "（本趟远征已使用）";
    } else if (isCompositeSkill(use)) {
      // 基础区间只抽一次；物理/魔法各自过防，属性加成只出现一次。
      const pDef = use?.ignoreDef ? 0 : foe.def * (1 - pierce);
      const mDef = use?.ignoreDef ? 0 : foe.mdef * (1 - pierce);
      const base = (use.damageMin || 0) + ((use.damageMax || 0) - (use.damageMin || 0)) * Math.max(0, Math.min(1, rand()));
      // 「战技·X」是拿兵器打出来的，所以主手那份区间加成整个算进**物理段**（魔法段没有兵器）。
      const wb = weaponRoll;
      let phys = damageOf(base * COMPOSITE_SPLIT.physical + mine.atk * (use.atkScale || 0) + wb, pDef, power, rand);
      let mag = damageOf(base * COMPOSITE_SPLIT.magic + spellStats.mag * (use.magScale || 0), mDef, power, rand);
      if (crit) {
        phys = Math.round(phys * 1.6);
        mag = Math.round(mag * 1.6);
      }
      dmg = phys + mag;
      dmgNote = `（物理 ${phys} + 魔法 ${mag}）`;
    } else if (use) {
      // 2026-12-06 用户 m00603 / m00649：
      //   物理技 = 兵器这一手 + 技能本体 + 物攻加成
      //   魔法技 = 技能本体 + 魔攻加成（**不加兵器**，法杖的 mag 已在 alchemy.mjs 里补过）
      const isMagicSkill = use.element === "magic";
      dmg = scaledDamage(use, spellStats, def, rand, isMagicSkill ? 0 : weaponRoll) * power;
      dmg = Math.max(1, Math.round(dmg));
      if (crit) dmg = Math.round(dmg * 1.6);
    } else {
      // 普攻一律物理（用户 m02102「法系普攻是物理攻击，你用法杖敲人」）⇒ 打物防。
      const hand = stats.hand || null;
      dmg = weaponDamage(hand, mine, foe.def, rand);
      if (crit) dmg = Math.round(dmg * 1.6);
    }
    // ── 2026-11-20 用户 m07185 备注里的三类「招式中附带的额外伤害」──
    // 都不占回合，跟着这一手一起结算：
    //   ① 元素附魔「每次攻击随机附带一次魔法伤害」——kind:"life" 被动，每次攻击都生效
    //   ② 电光一闪「冲刺后附带额外攻击」——2026-11-25 用户 m14657 改成**招式级**：
    //      只有施放这一招时才多打一下（不再挂 stats，也不再是学会后常驻）
    //   ③ 冲刺「第一回合先手进行一次攻击」—— 只在第 1 回合多打一次
    // 全部按「这一手的伤害 × 系数」算，不再单独走一遍防御公式
    //（否则同一条技能要吃两次 def，在高防怪身上会出现「附赠伤害比本体还高」的怪相）。
    const bonusBits = [];
    const addExtra = (ratio, tag) => {
      if (!ratio || dmg <= 0) return;
      const extra = Math.max(1, Math.round(dmg * ratio));
      dmg += extra;
      bonusBits.push(`${tag} +${extra}`);
    };
    // ① 元素附魔是**被动**（「每次攻击都附带」），读 stats 上的汇总值，不看这一手放的是哪条。
    if (stats.rndMagic) addExtra(stats.rndMagic, "附魔");
    // ② 电光一闪改成**招式级**：只有这一手放的是它才有追击。
    if (use?.chase) addExtra(use.chase, "追击");
    if (use?.firstStrike && turns === 1) addExtra(0.5 * use.firstStrike, "先手");
    if (bonusBits.length) dmgNote += `（${bonusBits.join(" / ")}）`;
    // 2026-11-23 用户 m09224 的两条「再放一轮」：
    //   「魔力爆发：释放魔法时 10% 概率再释放一轮」/「双重施法：一轮一次，一次释放2次魔法」。
    // 都按「这一手的伤害再来一遍」结算，不额外扣资源 —— 双重施法的代价已经在上面
    // （多扣五成魔力）付过了；魔力爆发是纯收益，所以概率给得低。
    if (use && use.element === "magic") {
      let repeats = 0;
      if (doubleCasting) {
        repeats += 1;
        doubleCastUsed = true;
      }
      if (tFastcast > 0 && rand() < tFastcast) repeats += 1;
      if (repeats > 0) {
        const again = Math.max(1, Math.round(dmg * repeats));
        dmg += again;
        dmgNote += `（连放 ${repeats + 1} 次 +${again}）`;
      }
    }
    foe.hp -= dmg;
    // 2026-12-26：恶搞饰品种族克制 —— 只抬「打这只怪」的伤害，吸血/连击都在这之后算完了。
    if (foe_vsFamily > 0 && dmg > 0) {
      const famExtra = Math.max(1, Math.round(dmg * foe_vsFamily));
      dmg += famExtra;
      foe.hp -= famExtra;
      dmgNote += `（克制 ${famKey} +${famExtra}）`;
    }
    // 吸血（attack 型招式附带的 `heal`，单位是「这一手伤害的百分比」）挪到这里结算，
    // 这样连击/追击/连放这些加成都已经并进 `dmg` 了。纯治疗技（kind:life）走的是
    // 另一条 `use.kind === "life"` 分支，不在这儿，不会被算两遍。
    if (use?.heal && use.kind === "attack" && dmg > 0) {
      const back = Math.max(1, Math.round((dmg * use.heal) / 100));
      mine.hp = Math.min(mine.maxHp, mine.hp + back);
      dmgNote += `（吸血 ${back}）`;
    }
    // 2026-11-24：炼金装备的 label 在老存档/旧数据里可能没有（只带 recipeId），
    // 日志会打出「「undefined」 222 点」。这里统一回落配方名，再退回「炼金装备」。
    const gearLabel = gearUse
      ? gearUse.label || recipe(gearUse.recipeId)?.[1] || "炼金装备"
      : "";
    // 治疗结晶这类「只回血不打人」的，日志别写成「0 点伤害」
    if (gearUse && (gearUse.heal || gearUse.use === "barrier")) {
      log.push(`「${gearLabel}」${dmgNote}`);
    } else {
      log.push(
        `${gearUse ? "「" + gearLabel + "」" : use ? "「" + use.label + "」" : "普攻"} ${dmg} 点${crit ? "（暴击）" : ""}${dmgNote}`,
      );
    }
    // ── 元素状态：只有烈焰系魔法攻击技才挂灼烧（2026-11-25 用户 m14708 拍板只留这一条）──
    // 取 attr 的第一段（「烈焰·风暴」算烈焰）；attr 有别名时回退 srcCat。
    // ⚠️ 这段必须排在「这一手打了多少」那句之后，否则会出现
    //    「被挂上灼烧」打在「火球 278 点」前面，读起来像因果倒了。
    if (STATUS_ON && use && use.element === "magic" && use.kind === "attack" && foe.hp > 0) {
      const attrFirst = String(use.attr || "").split("·")[0].trim();
      const seriesFirst = ELEM_STATUS_NAME[attrFirst] ? attrFirst : String(use.srcCat || "").trim();
      if (seriesFirst === "烈焰") {
        // 灼烧：按这一击的 8% 连续烧 3 回合；再中一次就刷新（不叠层，避免无限滚雪球）
        const fresh = st.burn <= 0;
        st.burn = 3;
        st.burnDmg = Math.max(1, Math.round(dmg * 0.08));
        if (fresh) log.push(`「${foe.label}」被点燃了`);
      }
    }
    // 头目机制：这一击打掉多少架势 / 有没有跌破半血换形态
    chipPoise(dmg);
    checkPhase();
    // 双持的第二下（2026-11-23 用户 m09224「一回合可以攻击2次，副手算50%伤害」）：
    // 副手用自己的攻击力 ×0.5 单打一次，走同一套防御公式，也吃破防。
    // 不扣资源、不占额外回合 —— 它本来就发生在这一回合里。
    if (foe.hp > 0 && offPiece && (offAtk > 0 || offMag > 0 || offPiece.damageMax > 0)) {
      const oDef = foe.def * (1 - pierce);
      let oDmg = Math.max(1, Math.round(weaponDamage(offPiece, { atk: offAtk, mag: offMag }, oDef, rand) * 0.5));
      if (foe_vsFamily > 0) oDmg = Math.max(1, Math.round(oDmg * (1 + foe_vsFamily)));
      foe.hp -= oDmg;
      log.push(`「${offPiece.label}」副手追加 ${oDmg} 点（50%）`);
      chipPoise(oDmg);
      checkPhase();
    }
    if (foe.hp <= 0) break;
    // ── 敌人出手：魔法型打 mdef ──
    // 头目有形态之分（②③），普通怪仍是「魔高打魔、物高打物」。
    const foeMagic = boss ? boss.magicForm : foe.mag > foe.atk;
    if (boss && boss.stagger > 0) {
      // 架势刚被打散：这一手它动不了（① 硬直的收益就在这一回合）
      boss.stagger = 0;
      boss.poise = Math.max(1, Math.round(boss.poiseMax * 0.6));
      log.push(`「${boss.short}」被架势压住，这一手没能还击`);
    } else {
      // ② 蓄力重击：每隔三手蓄一次，蓄力那一下只出半力，下一手打 1.7 倍。
      //    这样头目战有「尖峰」，玩家会记得该在它蓄力时防御/吸血。
      boss && boss.charge++;
      let ePower = 1;
      if (boss) {
        if (boss.charged) {
          ePower = 1.7;
          boss.charged = false;
          boss.charge = 0;
        } else if (boss.charge >= 3) {
          ePower = 0.5;
          boss.charged = true;
          log.push(`「${boss.short}」开始蓄力`);
        }
      }
      let eDmg = damageOf(
        foeMagic ? foe.mag : foe.atk,
        foeMagic ? mine.mdef : mine.def,
        ePower,
        rand,
      );
      if (guard > 0) eDmg = Math.max(1, Math.round(eDmg * (1 - guard)));
      mine.hp -= eDmg;
      // 2026-11-23 用户 m09224「最后意志」改名并改机制：
      // 原话「受到致死一击时只是把血降低到1点…」，备注「一轮战斗一次，再次受到伤害就寄」
      // ⇒ 每场一次免死，血停在 1 点；顶住之后那一手物理 +50%（在下一回合结算）。
      let stoodLast = false;
      if (mine.hp <= 0 && tLastStand > 0 && !lastStandUsed) {
        lastStandUsed = true;
        lastStandPending = true;
        mine.hp = 1;
        stoodLast = true;
      }
      log.push(
        `${foe.label}还手 ${eDmg} 点${guard > 0 ? "（被挡住一些）" : ""}${
          ePower > 1 ? "（重击）" : ""
        }`,
      );
      if (stoodLast) log.push("「最后意志」顶住了这一下，血停在 1 点");
      // 硬直在「这一手没还击」那个分支里就撤掉了，这里不用再收尾。
    }
    // 反击天赋（2026-11-17 用户 m03193）：挨打之后有概率回一手。
    // 2026-11-23 用户 m09224：概率与倍率改成天赋自己的字段（25% / 30%），不再写死 35%/60%。
    if (tCounter > 0 && mine.hp > 0 && rand() < tCounter) {
      const cDmg = damageOf(mine.atk, foe.def, tCounterPower || 0.3, rand);
      foe.hp -= foe_vsFamily > 0 ? Math.max(1, Math.round(cDmg * (1 + foe_vsFamily))) : cDmg;
      log.push(`反手 ${cDmg} 点`);
    }
    // 连击断档：这一手没放出技能（只能普攻）就归零
    if (tCombo > 0 && !use) comboStacks = 0;
    // ── 灼烧结算（2026-11-25）──
    // 在**回合末**跳一次伤害（不是敌人出手时），所以只看 foe 还活着没。
    if (STATUS_ON && st.burn > 0 && foe.hp > 0) {
      const tick = Math.max(1, st.burnDmg);
      foe.hp -= tick;
      st.burn -= 1;
      log.push(`「${foe.label}」被点燃，烧掉 ${tick} 点`);
      if (st.burn <= 0) st.burn = 0;
    }
    // 灼烧烧死也算赢
    if (foe.hp <= 0) break;
    // 每回合结束回复 MP/SP：上限百分比，满值不溢出，倒下了不回。
    if (mine.hp > 0 && mpRegen > 0 && mine.mp < mine.maxMp) {
      const back = Math.min(mine.maxMp - mine.mp, Math.max(1, Math.round(mine.maxMp * mpRegen)));
      mine.mp = Math.min(mine.maxMp, mine.mp + back);
      if (turns === 1) log.push(`回合回复 ${back} 点魔力`);
    }
    if (mine.hp > 0 && spRegen > 0 && mine.sp < mine.maxSp) {
      const back = Math.min(mine.maxSp - mine.sp, Math.max(1, Math.round(mine.maxSp * spRegen)));
      mine.sp = Math.min(mine.maxSp, mine.sp + back);
      if (turns === 1) log.push(`回合回复 ${back} 点体力`);
    }
  }
  const outcome = foe.hp <= 0 ? "won" : "lost";
  // 治愈类：赢了才回血，输了不额外惩罚。装备与技能两处的 heal 叠加。
  const healSkills = (stats.skills || [])
    .map((id) => ({ id, ...(skill(id) || {}) }))
    .filter((s) => s.heal);
  const skillHeal = healSkills.reduce((a, s) => a + (s.heal || 0), 0);
  const totalHeal = skillHeal + (stats.heal || 0);
  if (outcome === "won" && totalHeal > 0)
    log.push(
      `用「${healSkills[0]?.label || "包扎"}」回了一点血`,
    );
  return {
    outcome,
    rounds: turns,
    hpLeft: Math.max(0, mine.hp),
    mpLeft: Math.max(0, mine.mp),
    spLeft: Math.max(0, mine.sp),
    // 观测资源曲线用；world 只写最终余量，不把回合历史塞进存档。
    resources: { spSpent, mpLeft: Math.max(0, mine.mp), spLeft: Math.max(0, mine.sp), maxMp: mine.maxMp, maxSp: mine.maxSp },
    maxHp: mine.maxHp,
    maxMp: mine.maxMp,
    maxSp: mine.maxSp,
    usedItems: [...usedAlchemy],
    scrollUsed: !!stats.__scrollUsed,
    enemyLeft: Math.max(0, foe.hp),
    heal: outcome === "won" ? totalHeal : 0,
    log,
  };
}

// 被打退的代价（「轻」档）：收获减半、精力扣一截、心情掉一点。
// 2026-11-11 用户 m05495 拍板 16A：保底一场后失败变多，心情惩罚从 8 降到 5。
export const DEFEAT = {
  lootKeep: 0.5,
  energy: 18,
  mood: 5,
};

// 打退的收获：多给一件（越强的怪越值），心情也好一点。
// 2026-11-11 用户 m05495 拍板 16A：保底一场后每趟都扣 4 点精力太狠，降到 2。
export const VICTORY = {
  extraLoot: 1,
  mood: 4,
  energy: 2,
};

/** 把一场战斗压成一句话，给播报/便条/相册用。 */
export function describeBattle(enc, result) {
  if (!enc) return "";
  if (result.outcome === "won") {
    return `在${enc.placeLabel || "路上"}碰上${enc.label}，${result.rounds} 个回合把它打退了。`;
  }
  return `在${enc.placeLabel || "路上"}被${enc.label}打退了，捡到的东西撒了一半。`;
}


// 每只怪打赢了额外掉什么（用户 m05364：「掉落素材…略有不同」）。
// 同族的变种怪共用底图，靠这里区分：冰霜系掉冰晶毛皮、沼泽系掉水草骨、矿洞系掉矿渣酸液。
// 素材 id 全部取自 MATERIALS，写错的 id 会被 world.mjs 侧过滤掉，不会崩。
export const ENEMY_DROPS = {
  slime: ["moss3","grass1"],
  bee: ["honey2","wax1"],
  fish: ["fish1","fish2"],
  mouse: ["grain1","nut1"],
  frog: ["meat1","water1"],
  gull: ["feather1","meat1","egg1"],
  hedgesparrow: ["feather1","egg1","nut1"],
  forestowl: ["feather2","plume2","bone2"],
  jelly: ["water2","salt1"],
  bat: ["feather1","cap2"],
  snowhare: ["wool2","meat1","snow1"],
  icesprite: ["ice2","crystal1"],
  crab: ["shell1","salt1","crab2"],
  wisp: ["ink1","pow2"],
  goblin: ["scrap1","stone1","fang1"],
  shaman: ["pow2","herb2","fang1"],
  wolf: ["tail1","meat2","claw2"],
  vine: ["wood2","herb1"],
  goat: ["horn2","tail1"],
  ghost: ["pow2","ink1"],
  minespider: ["silk2","ore2"],
  emberbat: ["feather1","sulphur2"],
  windrider: ["feather3","grass2","egg1","feather2"],
  seahag: ["pearl3","fish2","deepcoral3","shell3"],
  marshlamia: ["fish2","pow2"],
  drake: ["dragon3","ice3","dragon1","dragon2","scale2"],
  golem: ["stone3","ore2"],
  knight: ["gear2","scrap1"],
  sentinel: ["stone2","crystal1"],
  shadow: ["pow2","ink1"],
  beast: ["hide3","meat2","tusk3"],
  yeti: ["bone3","meat2","tusk3"],
  warden: ["pearl3","fish2","deepcoral3"],
  tower: ["essence3","starstone3"],
  wyvern: ["dragon3","feather3","dragon1","scale2"],
  dragonlord: ["dragon4","essence3","starstone3"],
  highgoblin: ["scrap1","ore2","hide1","fang1"],
  mountgoblin: ["ore2","stone2","bone2","fang1"],
  cavegoblin: ["ore2","cap2","lemon1","fang1"],
  frostgoblin: ["ice1","hide2","ore2"],
  forestgoblin: ["wood1","leaf1","feather1","fang1"],
  goblinlord: ["gear2","gem2","scrap1","fang1"],
  snowwolf: ["wool2","hide2","meat2","claw2"],
  marshwolf: ["hide1","meat2","reed1","claw2"],
  forestwolf: ["tail1","meat2","claw2"],
  direwolf: ["wool2","hide3","bone2","claw2"],
  cavespider: ["silk2","lemon1","ore2"],
  frostspider: ["silk2","ice2","crystal1","silk3"],
  ruinspider: ["silk2","bone2","scrap1"],
  frostbat: ["feather1","ice1","cap2"],
  swampbat: ["feather1","reed1","cap1"],
  cavebat: ["feather1","cap2","stone1"],
  mudslime: ["clay1","grass1","water1"],
  iceslime: ["ice1","water1","crystal1"],
  stoneslime: ["stone1","moss3","stone2"],
  icegolem: ["ice2","stone3","ore3"],
  ruinsgolem: ["stone3","gear2","bone2"],
  minegolem: ["ore3","gear2","stone2"],
  sandcrab: ["shell1","salt1","sand1","crab2"],
  reefcrab: ["shell2","salt2","coral2","crab2","shell3"],
  pike: ["fish1","meat1"],
  eel: ["fish2","ink1"],
  bogfrog: ["meat1","water1","reed1"],
  cliffhawk: ["feather1","meat1","egg1","feather2"],
  frostwisp: ["ice2","pow2","ink1"],
  ruinswisp: ["pow2","ink1"],
  gateknight: ["gear2","ore3","pow2"],
  treant: ["wood3","resin2","leaf1"],
  frostwarden: ["ice4","ice3","moontear5","bone3"],
  magmahound: ["fire3","ember2","ore4","sulphur2"],
  moonpriest: ["moonstone3","starstone3","magic3","essence3"],
  mireling: ["fish3","moss3","herb4","slime2"],
  silkworm: ["silk3","silk2"],
  egret: ["plume2","feather1"],
  deeppearl: ["deepcoral3","pearl3","shell3"],
  lavagolem: ["thunderore5","fire3","core3"],
  frostmaw: ["frostcore5","ice4","ice3"],
  abysskraken: ["abyssscale5","deepcoral3","voidbloom5"],
  starfallgolem: ["stariron5","starfall6","goldsand5"],
  voidwalker: ["voidbloom5","voidcore6","essence3"],
  phoenixember: ["phoenixfeather5","phoenixheart6","fire3"],
  elderroot: ["spiritwood5","worldbark6","resin2"],
  thunderbeast: ["thunderore5","aether5","sulphur2"],
  worldtreeshade: ["worldstone6","worldbark6","lifeseed6"],
  elderowl: ["feather3","glow3","spiritwood5","lifeseed6"],
  starplume: ["phoenixfeather5","soulgem6","lifeseed6","worldbark6"],
  abysslord: ["abyssgate6","soulgem6","abyssscale5"],
  eternalkeeper: ["eternal6","goldsand5","frosteternal6"],
  dragonheartbeast: ["dragonheart6","titanbone6","phoenixheart6"],
  goblinking: ["hide3","bone3","gear2"],
  frostwyvern: ["dragon3","ice3","feather3"],
  duskpriest: ["moonstone3","essence3","flower4"],
  titanwanderer: ["titanbone6","stariron5","bone3"],
  voidwyvern: ["abyssscale5","voidcore6","dragon3"],
  fayqueen: ["eternal6","lifeseed6","moontear5"],
  goblinwarlord: ["stariron5","gear2","hide3"],
  marshspecter: ["abyssgate6","soulgem6","essence3"],
  worldtitan: ["titanbone6","worldstone6","soulgem6"],
  astralwyrm: ["starfall6","dragonheart6","phoenixheart6"],
  voidsiren: ["voidcore6","soulgem6","eternal6"],
  goblinemperor: ["titanbone6","abyssgate6","stariron5"],
  soulwraith: ["soulgem6","voidcore6","abyssgate6"],
  shoresprite: ["shell1","water1","salt1"],
  snowfox: ["hide2","wool2","frostmoss2"],
  thunderwolf: ["hide4","feather4","wool2"],
  stormroc: ["feather4","star4","egg2"],
  thunderslime: ["water4","acid3","silk4"],
  thunderbee: ["silk4","feather4","silk3"],
  stargolem: ["star4","ash4","acid4"],
  starwolf: ["hide4","star4","feather4"],
  starwisp: ["star4","acid4","silk4"],
  voidspider: ["silk4","acid4","hide4"],
  frostcrab: ["acid3","ice3","crystal1"],
  frostvine: ["wood4","silk4","acid4"],
  lifespider: ["silk5","acid4","silk4"],
  firegolem: ["gear4","sulphur3","ash4"],
  firebat: ["sulphur3","feather4"],
  firewisp: ["ash4","bloodink3","silk4"],
  deepwyrm: ["hide4","dragonbone5","dragon4","ice4"],
  starfallking: ["star4","bone4","gear4","ash4"],
  chaoswhisper: ["silk5","acid5","hide5","bloodink3"],
  soulwarden: ["bone4","gear4","wood4","silk5"],
  firstlight: ["water4","flower5","silk4","star4"],
  stormgolem: ["gear4","sulphur3","ash4","thunderore5"],
  locust: ["grain2","grass1","grain1"],
  grainmoth: ["honey2","flower1","wax1"],
  frostdrake: ["dragon2","dragon1","ice2","scale2"],
};

Object.assign(ENEMY_DROPS, GENCONTENT.foeDrops || {});
Object.assign(ENEMY_DROPS, POOL_FILLER.extraDrops || {});
// 蛛怪掉新补的非限量「蛛丝」（silkspider2）；低阶野兽补掉小兽角/小兽爪；幽蓝小魂火掉灵魂料
ENEMY_DROPS.foee_soulwisp = ["soulcrys2", "soulherb1", "pow2"];
// 2027-01-01 text-audit：低阶出没怪掉超高阶限量丝不合适 → 换成非限量蛛丝 + 原阶常见料
if (ENEMY_DROPS.silkworm) ENEMY_DROPS.silkworm = ENEMY_DROPS.silkworm.filter((id) => id !== "silk3" && id !== "silk2");
if (!ENEMY_DROPS.silkworm) ENEMY_DROPS.silkworm = [];
for (const x of ["silkspider2", "herb1", "leaf1"]) if (!ENEMY_DROPS.silkworm.includes(x)) ENEMY_DROPS.silkworm.push(x);
if (ENEMY_DROPS.lifespider) {
  ENEMY_DROPS.lifespider = ENEMY_DROPS.lifespider.filter((id) => id !== "silk5" && id !== "acid4" && id !== "silk4");
  for (const x of ["silkspider2", "stardust1", "pow2"]) if (!ENEMY_DROPS.lifespider.includes(x)) ENEMY_DROPS.lifespider.push(x);
}
for (const sid of ["minespider", "cavespider", "frostspider", "ruinspider", "lifespider", "voidspider", "thunderspider"]) {
  if (ENEMY_DROPS[sid] && !ENEMY_DROPS[sid].includes("silkspider2")) ENEMY_DROPS[sid].unshift("silkspider2");
}
for (const bid of ["mouse", "goat", "timbermouse", "frostmouse", "shadowmouse", "starmouse"]) {
  if (ENEMY_DROPS[bid] && !ENEMY_DROPS[bid].includes("hornmini1")) ENEMY_DROPS[bid].push("hornmini1");
}
for (const bid of ["wolf", "fox", "snowfox", "bee", "clawbug"]) {
  if (ENEMY_DROPS[bid] && !ENEMY_DROPS[bid].includes("clawmini1")) ENEMY_DROPS[bid].push("clawmini1");
}
export const enemyDrops = (id) => ENEMY_DROPS[id] || [];

/** 怪的族类。找不到就按野兽算 —— 新增怪忘了登记类型时不会崩，只会掉进最常见那一族。 */
export const enemyTypeOf = (id) => ENEMY_TYPE[id] || "野兽";

// 2026-11-17 补齐用户 m00568 的前半句「地形 + 怪物类型 + 属性决定怪物」：
// 之前 combat.mjs 里一次都没有 terrain —— poolFor 只看 env 标签，所以雪山上会蹦低地哥布林、
// 海边矿洞能出冰巨人（用户 m20052 吐槽过）。这里给每种地形配一组「这一带该有什么族」，
// poolFor 先按它筛，筛空才退回环境标签那套兜底，保证绝不出空池。
//   · 一条采集点只有一个地形（places.mjs 的 TERRAINS），所以这张表就是「地形 → 族系」的唯一口径。
//   · 每格的覆盖实测量见 workspace 的 _terrainsim.mjs：78 格全都有 ≥3 只，真实采集点里池子不足 3 只的为 0 个。
export const TERRAIN_FAMILY = {
  // 2026-11-27 用户 m03259「选森林为什么没有飞鸟类型的怪物，补充一点 / 放宽配置」：
  // 原表 forest 不含飞鸟，而全游戏唯一能进森林的鸟（高林风隼）是三阶，
  // 一阶森林点阶位窗口只到二阶 ⇒ 一只鸟都抽不到。放宽后 gull 一阶即可进森林
  // （它带「羽」「兽」两个标签，与森林 env 命中 2 项，天然符合）。
  forest: ["植物", "野兽", "昆虫", "妖精", "地精", "元素生物", "飞鸟"],
  field: ["野兽", "昆虫", "飞鸟", "地精", "巨人", "元素生物", "植物"],
  // 2026-12-31 补齐采集点怪物类型：山地岩缝有山虫/岩虫（昆虫）、高山苔草与雪莲（植物）；
  // 矿洞里有啃矿的甲虫/穴蛛（昆虫）；湖边也能有野兽（巨蛙、溪獭之类，原生已在多湖手写过 frog）。
  mountain: ["野兽", "巨龙", "飞龙", "巨人", "构造体", "幽灵", "昆虫", "植物", "元素生物"],
  cliff: ["飞鸟", "野兽", "飞龙", "构造体", "元素生物", "地精", "昆虫"],
  cave: ["昆虫", "构造体", "恶魔", "幽灵", "地精", "野兽", "元素生物"],
  mine: ["构造体", "地精", "恶魔", "元素生物", "野兽", "昆虫", "幽灵"],
  ruins: ["幽灵", "构造体", "妖精", "恶魔", "昆虫", "植物"],
  dungeon: ["恶魔", "幽灵", "构造体", "地精", "巨龙", "昆虫"],
  lake: ["鱼", "元素生物", "妖精", "植物", "飞鸟", "野兽", "昆虫"],
  river: ["鱼", "昆虫", "元素生物", "野兽", "飞鸟", "植物"],
  spring: ["元素生物", "妖精", "鱼", "幽灵", "野兽", "昆虫", "构造体", "植物"],
  marsh: ["植物", "幽灵", "昆虫", "恶魔", "鱼", "野兽", "妖精", "地精", "元素生物"],
  sea: ["鱼", "飞鸟", "元素生物", "巨龙", "野兽", "妖精"],
};

/** 这个地形能不能出这一族的怪。地形没登记（未来新增）就一律放行，不让新地形变成空池。 */
export const terrainAllows = (terrain, type) => {
  const allow = TERRAIN_FAMILY[terrain];
  if (!allow || !allow.length) return true;
  return allow.indexOf(type || "野兽") >= 0;
};

export { ENEMY_BY_ID };
