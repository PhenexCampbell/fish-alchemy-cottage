// 由 scripts/gen-city-stories.mjs --write 自动生成（方案②：21 城专属小剧情线 + 城市纪念小物）。
// 全部固定 id；改文案、数值、条件请改生成器再重跑，不要手改本文件。
//
// 导出与接入约定（主代理统一接进 quests.mjs / alchemy.mjs / workshop.mjs，本文件不 import 任何东西）：
//   CITY_STORY_CHAINS        → 并入 QUEST_CHAINS；id 前缀 citystory_<cityId>，普通公会面板接取/交付
//   CITY_STORY_RECIPES       → 并入 RECIPES；effect 只有 { questOnly: true }，要同步进 REC 快照
//   CITY_STORY_DESC          → 并入 RECIPE_DESC（说明文字；属性效果由 describeEffect 之外单独导出）
//   CITY_STORY_PASSIVE_EFFECT→ { recipeId: { rare?, extra?, duration?, energy?, bonus?, night? } }
//                              主代理在 workshop.mjs effects() 汇总「w.workshop.goods 里已拥有的纪念摆件」被动加成
//   CITY_STORY_EFFECT_TEXT   → 面板上展示用的人话属性串
//   CITY_STORY_QUEST_IDS     → 21 张专属图纸 id（来源隔离：不进树/不上架/不进盲盒）
//   CITY_STORY_MAT_DESC      → 无新增素材，空对象（占位，接口统一）

export const CITY_STORY_RECIPES = [
  [
    "curio_story_salin",
    "防潮航海盒",
    "curio",
    [["木", 1], ["海", 2]],
    148,
    {
      questOnly: true
    }
  ],
  [
    "curio_story_frostgate",
    "守关铜火符",
    "curio",
    [["矿", 1], ["火", 1]],
    150,
    {
      questOnly: true
    }
  ],
  [
    "curio_story_mirror",
    "月相琉璃盏",
    "curio",
    [["石", 1], ["光", 1]],
    150,
    {
      questOnly: true
    }
  ],
  [
    "curio_story_deercreek",
    "树脂木雕小妖",
    "curio",
    [["木", 2], ["草", 1]],
    148,
    {
      questOnly: true
    }
  ],
  [
    "curio_story_manaliaacad",
    "旧页书签夹",
    "curio",
    [["木", 1], ["草", 1]],
    150,
    {
      questOnly: true
    }
  ],
  [
    "curio_story_skyport",
    "黄铜定风罗盘",
    "curio",
    [["机", 1], ["矿", 1]],
    152,
    {
      questOnly: true
    }
  ],
  [
    "curio_story_hollow",
    "麦浪风车叶",
    "curio",
    [["谷", 2], ["木", 1]],
    140,
    {
      questOnly: true
    }
  ],
  [
    "curio_story_redcliff",
    "不灭的矿灯坠",
    "curio",
    [["石", 1], ["火", 1]],
    146,
    {
      questOnly: true
    }
  ],
  [
    "curio_story_mosstone",
    "蓝檐石阶镇纸",
    "curio",
    [["石", 1], ["草", 1]],
    142,
    {
      questOnly: true
    }
  ],
  [
    "curio_story_amberhold2",
    "熔心暖手炉",
    "curio",
    [["矿", 1], ["火", 1]],
    150,
    {
      questOnly: true
    }
  ],
  [
    "curio_story_pinewind",
    "蘑菇洼夜光罐",
    "curio",
    [["菌", 2], ["木", 1]],
    144,
    {
      questOnly: true
    }
  ],
  [
    "curio_story_stonestep",
    "旧窑火候签",
    "curio",
    [["火", 1], ["草", 1]],
    148,
    {
      questOnly: true
    }
  ],
  [
    "curio_story_bluebay",
    "满仓金穗环",
    "curio",
    [["谷", 2], ["花", 1]],
    146,
    {
      questOnly: true
    }
  ],
  [
    "curio_story_saltlake",
    "晶洞回声铃",
    "curio",
    [["晶", 1], ["矿", 1]],
    150,
    {
      questOnly: true
    }
  ],
  [
    "curio_story_greenstone",
    "雪岭暖灯坠",
    "curio",
    [["冰", 1], ["木", 1]],
    148,
    {
      questOnly: true
    }
  ],
  [
    "curio_story_goldwheat",
    "湖心露珠瓶",
    "curio",
    [["水", 1], ["花", 1]],
    150,
    {
      questOnly: true
    }
  ],
  [
    "curio_story_anvil",
    "断桥星空拓",
    "curio",
    [["星", 1], ["石", 1]],
    200,
    {
      questOnly: true
    }
  ],
  [
    "curio_story_lampwick",
    "夜航归港灯",
    "curio",
    [["海", 1], ["光", 1]],
    190,
    {
      questOnly: true
    }
  ],
  [
    "curio_story_cloudtop",
    "云顶暖泉石",
    "curio",
    [["石", 1], ["水", 1]],
    196,
    {
      questOnly: true
    }
  ],
  [
    "curio_story_gullport",
    "复兴第一梁挂饰",
    "curio",
    [["木", 2], ["石", 1]],
    186,
    {
      questOnly: true
    }
  ],
  [
    "curio_story_duneport",
    "夜葵不谢瓶",
    "curio",
    [["花", 2], ["晶", 1]],
    200,
    {
      questOnly: true
    }
  ]
];

export const CITY_STORY_DESC = {
  curio_story_salin: "阿岬托人从旧灯塔送来的航海盒，内衬是浸过盐水的厚木，合上时能听见远处潮水的声音。",
  curio_story_frostgate: "巴顿亲手打的老铜符，面上刻着一簇火。霜脊关的哨兵相信，带着它的人能在风雪里少走几步冤枉路。",
  curio_story_mirror: "玛尔塔照湖里的月亮烧出来的小盏，盏壁的琉璃会随光线变出四种月色。",
  curio_story_deercreek: "老柞从倒木上刻下的树根小妖，眉眼用的是会说话的那道纹路。它守着工房里的锅，火候都比平时稳一分。",
  curio_story_manaliaacad: "从霍恩那本失落的炼金笔记上拆下的旧页，夹在木片里做成书签。页边的批注已经淡了，纸香还在。",
  curio_story_skyport: "卡伦用云瀑里捡来的铜料磨出的罗盘，针不再乱转，稳稳停在一个不动的方向。",
  curio_story_hollow: "老麦截下的一截旧风车叶，晒干后还带着整片麦田的香气。风一过，它就轻轻转起来。",
  curio_story_redcliff: "铁牙那只在废矿里亮了一夜的小灯，被看塔人缩成了坠子。底部那点余温，怎么也凉不下去。",
  curio_story_mosstone: "老船匠用码头石阶的碎石打磨的镇纸，一面涂着苔石镇屋檐那种蓝。压在信纸上，纸角都带着湖水的凉。",
  curio_story_amberhold2: "赫姆把熔池边的一小块余烬封进铜炉，揣在手里一直是温的。他说，这就是铁石城的心跳。",
  curio_story_pinewind: "薇拉把蘑菇洼最亮的那种发光菌封进小木罐，夜里透出一点柔和的蓝绿。",
  curio_story_stonestep: "杜兰从旧窑里挑的一根火签，上面还留着药香熏过的痕。插在工房的炉灰里，火候就稳了。",
  curio_story_bluebay: "大麦用第一茬金穗编的小环，握在手里沉甸甸的。他说今年收了满仓的麦子，得留个念想。",
  curio_story_saltlake: "伊莎从晶石洞里切下的一块共生晶，摇起来里面有轻轻的嗡嗡声，像有人在很远的洞底唱歌。",
  curio_story_greenstone: "温妮把一盏暖灯缩成坠子挂在门口。雪夜里带着它，连最暗的山道也能看清脚下的路。",
  curio_story_goldwheat: "莱拉收来的第一滴露封在小瓶里，摇晃时像有一小片湖在晃。放在窗边，清晨会自己亮起来。",
  curio_story_anvil: "从夜空遗迹石门上拓下的星图，缺的那一角被星砂补上了。挂起来看久了，会觉得自己也在星图里。",
  curio_story_lampwick: "老海从白色灯塔换下的旧灯芯改的小灯，雾夜里会自己亮着。他说，这是给平安回港的船留的记号。",
  curio_story_cloudtop: "雾姐从云顶温泉里捞起的一块暖石，永远带着一点体温。揣在怀里，云海里的路也没那么远了。",
  curio_story_gullport: "老柯从第一根新梁上削下的一小块木料，还带着旧钟的松香味。挂起来，像能听见浮岛重新搭起来的声音。",
  curio_story_duneport: "塞拉把一株夜葵封进晶瓶，不分昼夜地开着。她说这岛上最早的一株花，就是用这条丝带绑起来的。"
};

export const CITY_STORY_PASSIVE_EFFECT = {
  curio_story_salin: {
    rare: 0.02
  },
  curio_story_frostgate: {
    duration: -0.02
  },
  curio_story_mirror: {
    extra: 0.01
  },
  curio_story_deercreek: {
    bonus: 1
  },
  curio_story_manaliaacad: {
    bonus: 1
  },
  curio_story_skyport: {
    duration: -0.02
  },
  curio_story_hollow: {
    extra: 0.01
  },
  curio_story_redcliff: {
    rare: 0.01
  },
  curio_story_mosstone: {
    rare: 0.01
  },
  curio_story_amberhold2: {
    bonus: 1
  },
  curio_story_pinewind: {
    extra: 0.01
  },
  curio_story_stonestep: {
    bonus: 1
  },
  curio_story_bluebay: {
    extra: 0.01
  },
  curio_story_saltlake: {
    rare: 0.01
  },
  curio_story_greenstone: {
    night: true,
    duration: -0.01
  },
  curio_story_goldwheat: {
    extra: 0.02
  },
  curio_story_anvil: {
    rare: 0.02
  },
  curio_story_lampwick: {
    night: true
  },
  curio_story_cloudtop: {
    duration: -0.02
  },
  curio_story_gullport: {
    duration: -0.01
  },
  curio_story_duneport: {
    rare: 0.01
  }
};

export const CITY_STORY_EFFECT_TEXT = {
  curio_story_salin: "陈列在工房时：稀有素材 +2%（做出来放在工房就生效，不用穿戴）",
  curio_story_frostgate: "陈列在工房时：出行时长 -2%（做出来放在工房就生效，不用穿戴）",
  curio_story_mirror: "陈列在工房时：额外素材 +1%（做出来放在工房就生效，不用穿戴）",
  curio_story_deercreek: "陈列在工房时：炼金品质 +1（做出来放在工房就生效，不用穿戴）",
  curio_story_manaliaacad: "陈列在工房时：炼金品质 +1（做出来放在工房就生效，不用穿戴）",
  curio_story_skyport: "陈列在工房时：出行时长 -2%（做出来放在工房就生效，不用穿戴）",
  curio_story_hollow: "陈列在工房时：额外素材 +1%（做出来放在工房就生效，不用穿戴）",
  curio_story_redcliff: "陈列在工房时：稀有素材 +1%（做出来放在工房就生效，不用穿戴）",
  curio_story_mosstone: "陈列在工房时：稀有素材 +1%（做出来放在工房就生效，不用穿戴）",
  curio_story_amberhold2: "陈列在工房时：炼金品质 +1（做出来放在工房就生效，不用穿戴）",
  curio_story_pinewind: "陈列在工房时：额外素材 +1%（做出来放在工房就生效，不用穿戴）",
  curio_story_stonestep: "陈列在工房时：炼金品质 +1（做出来放在工房就生效，不用穿戴）",
  curio_story_bluebay: "陈列在工房时：额外素材 +1%（做出来放在工房就生效，不用穿戴）",
  curio_story_saltlake: "陈列在工房时：稀有素材 +1%（做出来放在工房就生效，不用穿戴）",
  curio_story_greenstone: "陈列在工房时：出行时长 -1%、夜里也看得清路（做出来放在工房就生效，不用穿戴）",
  curio_story_goldwheat: "陈列在工房时：额外素材 +2%（做出来放在工房就生效，不用穿戴）",
  curio_story_anvil: "陈列在工房时：稀有素材 +2%（做出来放在工房就生效，不用穿戴）",
  curio_story_lampwick: "陈列在工房时：夜里也看得清路（做出来放在工房就生效，不用穿戴）",
  curio_story_cloudtop: "陈列在工房时：出行时长 -2%（做出来放在工房就生效，不用穿戴）",
  curio_story_gullport: "陈列在工房时：出行时长 -1%（做出来放在工房就生效，不用穿戴）",
  curio_story_duneport: "陈列在工房时：稀有素材 +1%（做出来放在工房就生效，不用穿戴）"
};

export const CITY_STORY_QUEST_IDS = ["curio_story_salin", "curio_story_frostgate", "curio_story_mirror", "curio_story_deercreek", "curio_story_manaliaacad", "curio_story_skyport", "curio_story_hollow", "curio_story_redcliff", "curio_story_mosstone", "curio_story_amberhold2", "curio_story_pinewind", "curio_story_stonestep", "curio_story_bluebay", "curio_story_saltlake", "curio_story_greenstone", "curio_story_goldwheat", "curio_story_anvil", "curio_story_lampwick", "curio_story_cloudtop", "curio_story_gullport", "curio_story_duneport"];

export const CITY_STORY_MAT_DESC = {};

export const CITY_STORY_CHAINS = [
  {
    id: "citystory_salin",
    name: "盐潮里的求救信",
    desc: "港口捞起一只封了蜡的瓶子，信泡得只剩半张；落款是西边那座早该熄灯的老灯塔。守塔人说，他丢的不是灯，是一整个晚上来找他的人才。",
    unlock: null,
    minAlchemyLevel: 10,
    needCity: "salin",
    stages: [
      {
        id: "citystory_salin_1",
        title: "泡了咸水的信",
        hint: "港口捞上来一只封了蜡的瓶子，里面的信泡得只剩半张。先去【港口】找常年在栈桥边补网的海雀婶，问问这封信该交到谁手里；再顺手在【星落滩】或【海岸灯塔】捡 2 份潮汐盐——老水手说，认信先认盐。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "harbor"
              },
              count: 1,
              label: "去港口看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "salt1"
              },
              count: 2,
              label: "累计采到潮汐盐"
            }
          ]
        },
        reward: {
          gold: 180,
          label: "180 金币"
        }
      },
      {
        id: "citystory_salin_2",
        title: "对岸的守灯人",
        hint: "信是西边【对岸小灯塔】的老守灯人阿岬写的。坐船过去看他一眼（去一趟对岸小灯塔），再到【海岸灯塔】把围在灯油罐边上的怪赶走 3 回——它们把灯塔当窝了，灯怎么点得着。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "island"
              },
              count: 1,
              label: "去对岸小灯塔看看"
            },
            {
              source: "task",
              need: {
                type: "kill",
                spot: "lighthouse"
              },
              count: 3,
              label: "在海岸灯塔击退怪物"
            }
          ]
        },
        reward: {
          gold: 220,
          recipes: ["curio_seashell"],
          label: "220 金币 · 海螺号角图纸"
        }
      },
      {
        id: "citystory_salin_3",
        title: "海螺做的灯罩",
        hint: "阿岬说旧时候没有玻璃灯罩，是把厚海螺壳掏空了罩在灯芯外头。去【图书馆】翻一页旧航海志（图书馆逛一次），再照刚拿到的图纸亲手做一只【海螺号角】——按终身制成记录结算，不会吞掉你的成品。",
        need: {
          source: "all",
          parts: [
            {
              source: "crafted",
              test: (g) => g.recipeId === "curio_seashell",
              count: 1,
              distinct: false,
              label: "亲手制成海螺号角"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "library"
              },
              count: 1,
              label: "去图书馆看看"
            }
          ]
        },
        reward: {
          gold: 260,
          label: "260 金币"
        }
      },
      {
        id: "citystory_salin_4",
        title: "潮退之后",
        hint: "潮水退下去，礁石上露出一圈被盐腌黑的旧灯座。回【海岸灯塔】把盘踞的怪清够 6 回，再攒 4 份潮汐盐，替阿岬把这一夜的灯补上。他在信里留了一样东西给你当谢礼。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "lighthouse"
              },
              count: 6,
              label: "在海岸灯塔击退怪物"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "salt1"
              },
              count: 4,
              label: "累计采到潮汐盐"
            }
          ]
        },
        reward: {
          gold: 480,
          recipes: ["curio_story_salin"],
          alchemyPoints: 1,
          battlePoints: 1,
          label: "480 金币 · 防潮航海盒图纸 · 炼金点 +1 · 战斗点 +1"
        }
      }
    ]
  },
  {
    id: "citystory_frostgate",
    name: "哨塔的火种",
    desc: "入冬后山口那排垛灯一夜一夜地熄。守塔的老兵巴顿说，灯不是被风吹灭的，是山里有东西在吹。",
    unlock: null,
    minAlchemyLevel: 10,
    needCity: "frostgate",
    stages: [
      {
        id: "citystory_frostgate_1",
        title: "灭了六次的灯",
        hint: "去【指挥所】找传令官问问垛灯的事：入冬以来熄了六次，守夜的兵冻伤了好几个。再到【附近丘陵】捡 2 份灰烬，巴顿说灯芯打底非它不可。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "command"
              },
              count: 1,
              label: "去指挥所看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "ash1"
              },
              count: 2,
              label: "累计采到灰烬"
            }
          ]
        },
        reward: {
          gold: 200,
          label: "200 金币"
        }
      },
      {
        id: "citystory_frostgate_2",
        title: "掺硫磺的灯油",
        hint: "老哨兵巴顿说山风太硬，灯油得掺硫磺才烧得久。去【霜脊山】或【碎石斜坡】采 2 份硫磺，再上【瞭望塔】看一眼风是从哪边灌进来的。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "gained",
                material: "sulphur2"
              },
              count: 2,
              label: "累计采到硫磺"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "school"
              },
              count: 1,
              label: "去瞭望塔看看"
            }
          ]
        },
        reward: {
          gold: 240,
          recipes: ["curio_lantern_mini"],
          label: "240 金币 · 提灯小灯图纸"
        }
      },
      {
        id: "citystory_frostgate_3",
        title: "把火种装进灯里",
        hint: "照着刚拿到的图纸做一件【提灯小灯】——开锅炼成就算数。做好后去【城门口】给换防的哨兵看一眼：他要照着这只灯，给垛口上的灯续火。",
        need: {
          source: "all",
          parts: [
            {
              source: "crafted",
              test: (g) => g.recipeId === "curio_lantern_mini",
              count: 1,
              distinct: false,
              label: "亲手制成提灯小灯"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "harbor"
              },
              count: 1,
              label: "去城门口看看"
            }
          ]
        },
        reward: {
          gold: 280,
          label: "280 金币"
        }
      },
      {
        id: "citystory_frostgate_4",
        title: "守关铜火符",
        hint: "火种稳住了。可火光把山里的兽群引了过来——到【赤脊高地】击退它们 3 回，再在【关下松林】剥 2 份树皮回来当引火物。巴顿说，守关人的谢礼是一枚老铜符。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "redridge"
              },
              count: 3,
              label: "在赤脊高地击退怪物"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "bark2"
              },
              count: 2,
              label: "累计采到树皮"
            }
          ]
        },
        reward: {
          gold: 500,
          recipes: ["curio_story_frostgate"],
          alchemyPoints: 1,
          battlePoints: 1,
          label: "500 金币 · 守关铜火符图纸 · 炼金点 +1 · 战斗点 +1"
        }
      }
    ]
  },
  {
    id: "citystory_mirror",
    name: "月亮上的裂缝",
    desc: "湖面倒映的月亮缺了一角。观星的老妇玛尔塔说是湖底有人把月亮弄碎了一块——可那裂缝，昨天下雨时还在移动。",
    unlock: null,
    minAlchemyLevel: 10,
    needCity: "mirror",
    stages: [
      {
        id: "citystory_mirror_1",
        title: "水里的月亮缺了一角",
        hint: "去【柳树广场】找每晚在湖边看月亮的老星官玛尔塔，她说昨夜湖里的月亮裂了一道缝。再顺手在【湖畔芦荡】割 2 把芦苇——她要给观星镜扎个新框。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "fountain"
              },
              count: 1,
              label: "去柳树广场看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "reed1"
              },
              count: 2,
              label: "累计采到芦苇"
            }
          ]
        },
        reward: {
          gold: 200,
          label: "200 金币"
        }
      },
      {
        id: "citystory_mirror_2",
        title: "教堂彩窗下的星图",
        hint: "玛尔塔说上回看见裂缝的人，把星图抄在了【教堂】的彩窗底下。去教堂看一眼，再去【月亮森林】找 2 份月光苔——那东西只在月亮最圆的地方发亮。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "church"
              },
              count: 1,
              label: "去教堂看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "moon2"
              },
              count: 2,
              label: "累计采到月光苔"
            }
          ]
        },
        reward: {
          gold: 240,
          recipes: ["curio_starmap_mini"],
          label: "240 金币 · 袖珍星图图纸"
        }
      },
      {
        id: "citystory_mirror_3",
        title: "把缺的那角补上",
        hint: "照图纸做一只【袖珍星图】（终身制成即可）。做好后去【果园】找玛尔塔：她下午都在那儿晒太阳，正好对一对星位。",
        need: {
          source: "all",
          parts: [
            {
              source: "crafted",
              test: (g) => g.recipeId === "curio_starmap_mini",
              count: 1,
              distinct: false,
              label: "亲手制成袖珍星图"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "orchard"
              },
              count: 1,
              label: "去果园看看"
            }
          ]
        },
        reward: {
          gold: 280,
          label: "280 金币"
        }
      },
      {
        id: "citystory_mirror_4",
        title: "镜湖重圆",
        hint: "哪有什么裂缝——是湖面浮渣映出来的。到【月镜湖】把搅浑水面的怪清掉 4 回，再带 2 条银鳞鱼回来喂给湖边的水鸟，月亮就又是圆的了。玛尔塔说，这幅月相琉璃盏送你。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "mirrorlake"
              },
              count: 4,
              label: "在月镜湖击退怪物"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "fish2"
              },
              count: 2,
              label: "累计采到银鳞鱼"
            }
          ]
        },
        reward: {
          gold: 520,
          recipes: ["curio_story_mirror"],
          alchemyPoints: 1,
          battlePoints: 1,
          label: "520 金币 · 月相琉璃盏图纸 · 炼金点 +1 · 战斗点 +1"
        }
      }
    ]
  },
  {
    id: "citystory_deercreek",
    name: "会说话的树根",
    desc: "巨木城的孩子夜里都听见老树根在说话。护林人老柞说那不是风声，风不会一口气说三个晚上。",
    unlock: null,
    minAlchemyLevel: 10,
    needCity: "deercreek",
    stages: [
      {
        id: "citystory_deercreek_1",
        title: "夜里有人在说话",
        hint: "去【林中学校】找蕨老师：孩子们说夜里听见老树根在说话。她说先别怕，去【蘑菇坡】采 2 朵圆蘑来——把圆蘑贴到树皮上，就能听见树底下的动静。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "school"
              },
              count: 1,
              label: "去林中学校看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "cap1"
              },
              count: 2,
              label: "累计采到圆蘑"
            }
          ]
        },
        reward: {
          gold: 200,
          label: "200 金币"
        }
      },
      {
        id: "citystory_deercreek_2",
        title: "倒木上的年轮",
        hint: "到【倒木林】看看那棵被风刮倒的老树（先在倒木林击退围着树根的怪 3 回），再回【枝上公会】问护林人老柞：这棵树活了多少年。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "deercreeklog"
              },
              count: 3,
              label: "在倒木林击退怪物"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "guild"
              },
              count: 1,
              label: "去枝上公会看看"
            }
          ]
        },
        reward: {
          gold: 240,
          recipes: ["curio_birdnest"],
          label: "240 金币 · 空鸟巢图纸"
        }
      },
      {
        id: "citystory_deercreek_3",
        title: "请一个听诊的",
        hint: "蕨老师说，把做好的【空鸟巢】挂在树洞口，风穿过时会有回响，像树在应声。照图纸做一件，再去【农肥堆场】找老柞——他每天在那儿翻堆肥。",
        need: {
          source: "all",
          parts: [
            {
              source: "crafted",
              test: (g) => g.recipeId === "curio_birdnest",
              count: 1,
              distinct: false,
              label: "亲手制成空鸟巢"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "roots"
              },
              count: 1,
              label: "去农肥堆场看看"
            }
          ]
        },
        reward: {
          gold: 280,
          label: "280 金币"
        }
      },
      {
        id: "citystory_deercreek_4",
        title: "它说的是谢谢",
        hint: "树根说的是「水」。到【巨树林】把堵住树根的怪清掉 4 回，再去【木桥溪口】采 3 份清泉水——把水浇在根上，老树就把压了百年的东西吐了出来。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "deercreekgreatwood"
              },
              count: 4,
              label: "在巨树林击退怪物"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "water1"
              },
              count: 3,
              label: "累计采到清泉水"
            }
          ]
        },
        reward: {
          gold: 520,
          recipes: ["curio_story_deercreek"],
          alchemyPoints: 1,
          battlePoints: 1,
          label: "520 金币 · 树脂木雕小妖图纸 · 炼金点 +1 · 战斗点 +1"
        }
      }
    ]
  },
  {
    id: "citystory_manaliaacad",
    name: "失落的炼金笔记",
    desc: "尖顶图书馆里有一本没人认领的炼金笔记，借书卡上的名字早该毕业了。最后一页被人撕掉——撕口还很新。",
    unlock: null,
    minAlchemyLevel: 12,
    needCity: "manaliaacad",
    stages: [
      {
        id: "citystory_manaliaacad_1",
        title: "夹错的借书卡",
        hint: "去【尖顶图书馆】找老馆员霍恩：有本炼金笔记的借书卡上写着一个几十年前的名字，人早该毕业了。再去【学院湖畔】采 2 把青苔，霍恩说给旧书补角正好。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "library"
              },
              count: 1,
              label: "去尖顶图书馆看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "herb1"
              },
              count: 2,
              label: "累计采到青苔"
            }
          ]
        },
        reward: {
          gold: 220,
          label: "220 金币"
        }
      },
      {
        id: "citystory_manaliaacad_2",
        title: "书脊里的星砂",
        hint: "霍恩说笔记最后一页的符号，和【旧石回廊】石柱上的拓片对得上。到旧石回廊击退游荡的怪 3 回，再回【炼金实验室】找薇达助教确认。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "acadstone"
              },
              count: 3,
              label: "在旧石回廊击退怪物"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "alchemy"
              },
              count: 1,
              label: "去炼金实验室看看"
            }
          ]
        },
        reward: {
          gold: 260,
          recipes: ["curio_featherpen"],
          label: "260 金币 · 羽毛笔图纸"
        }
      },
      {
        id: "citystory_manaliaacad_3",
        title: "把笔记补完",
        hint: "薇达助教说，笔记缺的最后一页要配一支【羽毛笔】才好抄。照图纸做一支，再去【学院食堂】——她说笔记的主人当年最爱坐那张靠窗的桌子。",
        need: {
          source: "all",
          parts: [
            {
              source: "crafted",
              test: (g) => g.recipeId === "curio_featherpen",
              count: 1,
              distinct: false,
              label: "亲手制成羽毛笔"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "eatery"
              },
              count: 1,
              label: "去学院食堂看看"
            }
          ]
        },
        reward: {
          gold: 300,
          label: "300 金币"
        }
      },
      {
        id: "citystory_manaliaacad_4",
        title: "门后的那一行",
        hint: "去【教学楼】的后门看看（教学楼逛一次），再回【学院湖畔】把搅水的怪清掉 4 回。笔记的最后一页，就压在那块被学生摸了四十年的门板上。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "spot11"
              },
              count: 1,
              label: "去教学楼看看"
            },
            {
              source: "task",
              need: {
                type: "kill",
                spot: "acadlake"
              },
              count: 4,
              label: "在学院湖畔击退怪物"
            }
          ]
        },
        reward: {
          gold: 560,
          recipes: ["curio_story_manaliaacad"],
          alchemyPoints: 1,
          battlePoints: 1,
          label: "560 金币 · 旧页书签夹图纸 · 炼金点 +1 · 战斗点 +1"
        }
      }
    ]
  },
  {
    id: "citystory_skyport",
    name: "失灵的罗盘",
    desc: "系泊塔挂了三块「请勿使用」的牌子：三艘飞艇的罗盘同时失灵，指针转得像抽了风。老领航员卡伦说，是云里有什么东西在拽它们。",
    unlock: null,
    minAlchemyLevel: 12,
    needCity: "skyport",
    stages: [
      {
        id: "citystory_skyport_1",
        title: "针不指北",
        hint: "去【系泊塔】找老领航员卡伦：三艘飞艇的罗盘同时失灵，指针像被什么东西吸住了。再从【飞艇货场】捡 2 块破铜片给他当实验料。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "tower"
              },
              count: 1,
              label: "去系泊塔看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "scrap1"
              },
              count: 2,
              label: "累计采到破铜片"
            }
          ]
        },
        reward: {
          gold: 220,
          label: "220 金币"
        }
      },
      {
        id: "citystory_skyport_2",
        title: "云瀑上的磁石",
        hint: "卡伦说罗盘是被云瀑栈道的怪吸歪的。到【云瀑栈道】清掉 3 回怪，再去【货运仓库】翻一翻旧货单，看有没有别的飞艇也报过同样的事。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "skyportcloudfall"
              },
              count: 3,
              label: "在云瀑栈道击退怪物"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "warehouse"
              },
              count: 1,
              label: "去货运仓库看看"
            }
          ]
        },
        reward: {
          gold: 260,
          recipes: ["curio_orb"],
          label: "260 金币 · 星象仪图纸"
        }
      },
      {
        id: "citystory_skyport_3",
        title: "重新校准",
        hint: "照图纸做一只【星象仪】来校罗盘（做出来就算数）。做好后去【空港公会】登个记——卡伦说这算空港的公共维修，得走个手续。",
        need: {
          source: "all",
          parts: [
            {
              source: "crafted",
              test: (g) => g.recipeId === "curio_orb",
              count: 1,
              distinct: false,
              label: "亲手制成星象仪"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "guild"
              },
              count: 1,
              label: "去空港公会看看"
            }
          ]
        },
        reward: {
          gold: 300,
          label: "300 金币"
        }
      },
      {
        id: "citystory_skyport_4",
        title: "定住这阵风",
        hint: "到【旧缆索塔】把卡住风向标的怪清掉 4 回，再在【云港栈桥】拾 2 块海玻璃。卡伦会把它们磨成一只黄铜定风罗盘，送给把这阵风定下来的人。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "skyportvault"
              },
              count: 4,
              label: "在旧缆索塔击退怪物"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "glass2"
              },
              count: 2,
              label: "累计采到海玻璃"
            }
          ]
        },
        reward: {
          gold: 560,
          recipes: ["curio_story_skyport"],
          alchemyPoints: 1,
          battlePoints: 1,
          label: "560 金币 · 黄铜定风罗盘图纸 · 炼金点 +1 · 战斗点 +1"
        }
      }
    ]
  },
  {
    id: "citystory_hollow",
    name: "风车停转的那天",
    desc: "翠谷村的风车卡住了，水车还在转，磨坊的麦子却堆成了山。老麦蹲在风车脚下数叶片——少了一片。",
    unlock: null,
    minAlchemyLevel: 8,
    needCity: "hollow",
    stages: [
      {
        id: "citystory_hollow_1",
        title: "风车不转了",
        hint: "去【风车磨坊】找老麦：风车叶片卡住了，全村的面粉都断在这几天。先去【翠谷】割 2 把长叶草，他要拿来编绑带。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "windmill"
              },
              count: 1,
              label: "去风车磨坊看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "grass1"
              },
              count: 2,
              label: "累计采到长叶草"
            }
          ]
        },
        reward: {
          gold: 160,
          label: "160 金币"
        }
      },
      {
        id: "citystory_hollow_2",
        title: "谷仓里的动静",
        hint: "老麦说叶片是被田鼠咬烂的。到【打谷场】赶走偷谷子的怪 3 回，再去【公告板】看看谁家也丢了麦子。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "barn"
              },
              count: 3,
              label: "在打谷场击退怪物"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "notice"
              },
              count: 1,
              label: "去公告板看看"
            }
          ]
        },
        reward: {
          gold: 200,
          recipes: ["curio_winchime"],
          label: "200 金币 · 三管风铃图纸"
        }
      },
      {
        id: "citystory_hollow_3",
        title: "麦浪又起了",
        hint: "照图纸做一只【三管风铃】挂在风车新叶上（终身制成即可），再去【翡翠森林】赶走 2 回林子里的怪，给绑带找回一点韧劲。老麦说，麦子熟了的谢礼有人送来了。",
        need: {
          source: "all",
          parts: [
            {
              source: "crafted",
              test: (g) => g.recipeId === "curio_winchime",
              count: 1,
              distinct: false,
              label: "亲手制成三管风铃"
            },
            {
              source: "task",
              need: {
                type: "kill",
                spot: "jadeforest"
              },
              count: 2,
              label: "在翡翠森林击退怪物"
            }
          ]
        },
        reward: {
          gold: 320,
          recipes: ["curio_story_hollow"],
          alchemyPoints: 1,
          label: "320 金币 · 麦浪风车叶图纸 · 炼金点 +1"
        }
      }
    ]
  },
  {
    id: "citystory_redcliff",
    name: "矿洞底下的一盏灯",
    desc: "赤崖港的废弃矿洞底下夜里总亮着一点光。下去看过的人一个都没回来——只在洞口留下一双沾了红土的鞋。",
    unlock: null,
    minAlchemyLevel: 9,
    needCity: "redcliff",
    stages: [
      {
        id: "citystory_redcliff_1",
        title: "矿洞口的风声",
        hint: "去【矿洞口】听老矿工铁牙讲：废弃矿洞底下夜里总有一点光，上去看的人一个都没回来。先在【赤岩崖】捡 1 块赤火石，他说那石头一敲就亮。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "harbor"
              },
              count: 1,
              label: "去矿洞口看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "stonefire1"
              },
              count: 1,
              label: "累计采到赤火石"
            }
          ]
        },
        reward: {
          gold: 170,
          label: "170 金币"
        }
      },
      {
        id: "citystory_redcliff_2",
        title: "废弃矿洞",
        hint: "到【废弃矿洞】把盘踞的怪赶走 3 回，再回【矿区公会】报备一声——铁牙说没有公会的话，下井不算数。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "abandonmine"
              },
              count: 3,
              label: "在废弃矿洞击退怪物"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "guild"
              },
              count: 1,
              label: "去矿区公会看看"
            }
          ]
        },
        reward: {
          gold: 210,
          recipes: ["curio_teacup"],
          label: "210 金币 · 缺口的茶杯图纸"
        }
      },
      {
        id: "citystory_redcliff_3",
        title: "矿灯重燃",
        hint: "照图纸做一只【缺口的茶杯】给下井的人装一口热汤（做成就算数），再去【渔船码头】找看船的老陈，把铁牙那盏灯的事说给他听。老陈听完，把一样东西塞给了你。",
        need: {
          source: "all",
          parts: [
            {
              source: "crafted",
              test: (g) => g.recipeId === "curio_teacup",
              count: 1,
              distinct: false,
              label: "亲手制成缺口的茶杯"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "fishdock"
              },
              count: 1,
              label: "去渔船码头看看"
            }
          ]
        },
        reward: {
          gold: 340,
          recipes: ["curio_story_redcliff"],
          alchemyPoints: 1,
          label: "340 金币 · 不灭的矿灯坠图纸 · 炼金点 +1"
        }
      }
    ]
  },
  {
    id: "citystory_mosstone",
    name: "石阶上的蓝漆",
    desc: "苔石镇的屋子都刷成蓝色，据说这样湖水涨上来时，房子会以为自己还浮在湖上。今年码头的蓝漆，却一块一块往下掉。",
    unlock: null,
    minAlchemyLevel: 8,
    needCity: "mosstone",
    stages: [
      {
        id: "citystory_mosstone_1",
        title: "蓝漆泡花了",
        hint: "去【镇公所】问一声：石阶码头的蓝漆被湖水泡花了，镇里正为这事发愁。再到【魔导矿区】采 2 块河石——老船匠要用它当上岸的踩脚石。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "school"
              },
              count: 1,
              label: "去镇公所看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "stone2"
              },
              count: 2,
              label: "累计采到河石"
            }
          ]
        },
        reward: {
          gold: 170,
          label: "170 金币"
        }
      },
      {
        id: "citystory_mosstone_2",
        title: "湖口的老木桩",
        hint: "到【石阶码头】逛一次，看一眼泡在水里的老木桩；再去【魔导矿区】把被魔石吸来的怪清掉 3 回。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "mosstonestone"
              },
              count: 3,
              label: "在魔导矿区击退怪物"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "port"
              },
              count: 1,
              label: "去石阶码头看看"
            }
          ]
        },
        reward: {
          gold: 210,
          recipes: ["curio_gomoku"],
          label: "210 金币 · 石子弹子棋图纸"
        }
      },
      {
        id: "citystory_mosstone_3",
        title: "石阶又蓝了",
        hint: "照图纸做一副【石子弹子棋】给镇公所门口孩子们的棋摊（做成就算数），再去【碎石坑】看一眼新漆的石阶。老船匠把一块镇纸塞进你手里：蓝檐底下住过的人，都该有一块。",
        need: {
          source: "all",
          parts: [
            {
              source: "crafted",
              test: (g) => g.recipeId === "curio_gomoku",
              count: 1,
              distinct: false,
              label: "亲手制成石子弹子棋"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "quarry"
              },
              count: 1,
              label: "去碎石坑看看"
            }
          ]
        },
        reward: {
          gold: 360,
          recipes: ["curio_story_mosstone"],
          alchemyPoints: 1,
          label: "360 金币 · 蓝檐石阶镇纸图纸 · 炼金点 +1"
        }
      }
    ]
  },
  {
    id: "citystory_amberhold2",
    name: "熔池里的回声",
    desc: "铁石城正中那口岩浆池，这几天有节奏地响。大锻炉的铸师赫姆说，那声音不像岩浆，像有人在池子底下敲铁。",
    unlock: null,
    minAlchemyLevel: 10,
    needCity: "amberhold2",
    stages: [
      {
        id: "citystory_amberhold2_1",
        title: "岩浆池在响",
        hint: "去【熔池】边找大锻炉的铸师赫姆：这几天池子里有节奏地响，像有人在底下敲。再到【旧矿道口（西）】采 2 份硫磺，他要拿来试炉。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "fountain"
              },
              count: 1,
              label: "去熔池看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "sulphur2"
              },
              count: 2,
              label: "累计采到硫磺"
            }
          ]
        },
        reward: {
          gold: 190,
          label: "190 金币"
        }
      },
      {
        id: "citystory_amberhold2_2",
        title: "旧矿道里的声音",
        hint: "声音是从【旧矿道口（东）】传来的。到那儿清掉 3 回怪，再回【工匠学堂】查一查老矿道的图。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "ambersnow"
              },
              count: 3,
              label: "在旧矿道口 (东)击退怪物"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "school"
              },
              count: 1,
              label: "去工匠学堂看看"
            }
          ]
        },
        reward: {
          gold: 240,
          recipes: ["curio_clockwork_fish"],
          label: "240 金币 · 发条鱼图纸"
        }
      },
      {
        id: "citystory_amberhold2_3",
        title: "炉火不熄",
        hint: "照图纸做一件【发条鱼】——赫姆说，会自己动的铁，才是这座城的心跳。做好后去【环炉工坊】给他看。",
        need: {
          source: "all",
          parts: [
            {
              source: "crafted",
              test: (g) => g.recipeId === "curio_clockwork_fish",
              count: 1,
              distinct: false,
              label: "亲手制成发条鱼"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "rails"
              },
              count: 1,
              label: "去环炉工坊看看"
            }
          ]
        },
        reward: {
          gold: 380,
          recipes: ["curio_story_amberhold2"],
          alchemyPoints: 1,
          label: "380 金币 · 熔心暖手炉图纸 · 炼金点 +1"
        }
      }
    ]
  },
  {
    id: "citystory_pinewind",
    name: "蘑菇洼的夜光",
    desc: "玛卡镇药剂店的橱窗空了一半，老板菇婆薇拉说是夜灯的货被劫了。蘑菇洼的发光菌今年照得格外亮，亮得不太对劲。",
    unlock: null,
    minAlchemyLevel: 9,
    needCity: "pinewind",
    stages: [
      {
        id: "citystory_pinewind_1",
        title: "药剂的订单",
        hint: "去【药剂店】找菇婆薇拉：她订的发光菌一直送不到货，柜台上的夜灯全空了。到【蘑菇洼】采 2 份发光菌，顺手认认哪种亮得最久。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "shop"
              },
              count: 1,
              label: "去药剂店看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "glow2"
              },
              count: 2,
              label: "累计采到发光菌"
            }
          ]
        },
        reward: {
          gold: 180,
          label: "180 金币"
        }
      },
      {
        id: "citystory_pinewind_2",
        title: "古树洞里的蓝光",
        hint: "薇拉说，有批货被【古树洞穴】里的怪劫在半路。到古树洞清掉 3 回怪，再去【镇口拱门】问一问过路的冒险者。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "pinewindgate"
              },
              count: 3,
              label: "在古树洞穴击退怪物"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "gate"
              },
              count: 1,
              label: "去镇口拱门看看"
            }
          ]
        },
        reward: {
          gold: 220,
          recipes: ["curio_egg"],
          label: "220 金币 · 彩蛋摆件图纸"
        }
      },
      {
        id: "citystory_pinewind_3",
        title: "夜灯又亮了",
        hint: "照图纸做一件【彩蛋摆件】放进药店的橱窗（做成就算数），再到【幽暗森林】清掉 3 回怪，把剩下的货路打通。",
        need: {
          source: "all",
          parts: [
            {
              source: "crafted",
              test: (g) => g.recipeId === "curio_egg",
              count: 1,
              distinct: false,
              label: "亲手制成彩蛋摆件"
            },
            {
              source: "task",
              need: {
                type: "kill",
                spot: "pinewinddarkforest"
              },
              count: 3,
              label: "在幽暗森林击退怪物"
            }
          ]
        },
        reward: {
          gold: 360,
          recipes: ["curio_story_pinewind"],
          alchemyPoints: 1,
          label: "360 金币 · 蘑菇洼夜光罐图纸 · 炼金点 +1"
        }
      }
    ]
  },
  {
    id: "citystory_stonestep",
    name: "旧窑里的火候",
    desc: "法拉镇的老炼金窑烧出来的东西总差半拍火候。窑主杜兰说他闻得出来：差的是药香。",
    unlock: null,
    minAlchemyLevel: 10,
    needCity: "stonestep",
    stages: [
      {
        id: "citystory_stonestep_1",
        title: "火候总差半拍",
        hint: "去【炼金工坊】找窑主杜兰：旧窑烧出来的东西总差半拍火候。到【药草谷】采 2 份药草，他说这火得用药香压一压。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "alchemy"
              },
              count: 1,
              label: "去炼金工坊看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "herb2"
              },
              count: 2,
              label: "累计采到药草"
            }
          ]
        },
        reward: {
          gold: 180,
          label: "180 金币"
        }
      },
      {
        id: "citystory_stonestep_2",
        title: "旧窑的余温",
        hint: "到【炼金旧窑】清掉 3 回怪，再去【药草田】看看今年的药草长得怎么样。杜兰说火候差的那半拍，就是从这里丢的。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "stonestepkiln"
              },
              count: 3,
              label: "在炼金旧窑击退怪物"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "herbfield"
              },
              count: 1,
              label: "去药草田看看"
            }
          ]
        },
        reward: {
          gold: 230,
          recipes: ["curio_sandglass"],
          label: "230 金币 · 双色沙漏图纸"
        }
      },
      {
        id: "citystory_stonestep_3",
        title: "一炉好火",
        hint: "照图纸做一只【双色沙漏】用来计时（做成就算数），再去【草药集市】告诉杜兰：火候找回来了。",
        need: {
          source: "all",
          parts: [
            {
              source: "crafted",
              test: (g) => g.recipeId === "curio_sandglass",
              count: 1,
              distinct: false,
              label: "亲手制成双色沙漏"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "market"
              },
              count: 1,
              label: "去草药集市看看"
            }
          ]
        },
        reward: {
          gold: 400,
          recipes: ["curio_story_stonestep"],
          alchemyPoints: 1,
          label: "400 金币 · 旧窑火候签图纸 · 炼金点 +1"
        }
      }
    ]
  },
  {
    id: "citystory_bluebay",
    name: "麦浪里的金穗",
    desc: "卡米希尔平原今年收上来的金穗麦一碰就瘪，磨出来的粉发苦。风车磨坊的大麦蹲在田埂上，捏着一把麦穗发了半天呆。",
    unlock: null,
    minAlchemyLevel: 8,
    needCity: "bluebay",
    stages: [
      {
        id: "citystory_bluebay_1",
        title: "收不上来的金穗",
        hint: "去【风车磨坊】找大麦：今年的金穗麦一收就瘪，磨出来的粉发苦。到【麦浪田】收 3 份麦穗，先看看是他磨的问题还是田的问题。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "windmill"
              },
              count: 1,
              label: "去风车磨坊看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "grain1"
              },
              count: 3,
              label: "累计采到麦穗"
            }
          ]
        },
        reward: {
          gold: 170,
          label: "170 金币"
        }
      },
      {
        id: "citystory_bluebay_2",
        title: "风车坡的风向",
        hint: "到【风车坡】把啃麦秆的怪清掉 3 回，再去【麦田】看看新一茬的麦子。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "bluebaymill"
              },
              count: 3,
              label: "在风车坡击退怪物"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "thresh"
              },
              count: 1,
              label: "去麦田看看"
            }
          ]
        },
        reward: {
          gold: 210,
          recipes: ["curio_pressedflower"],
          label: "210 金币 · 压花册图纸"
        }
      },
      {
        id: "citystory_bluebay_3",
        title: "金穗满仓",
        hint: "照图纸做一本【压花册】送给大麦——他说收了这么多年麦子，从来没把花留下来过。做好后去【城外谷仓】把今年的新麦入库。",
        need: {
          source: "all",
          parts: [
            {
              source: "crafted",
              test: (g) => g.recipeId === "curio_pressedflower",
              count: 1,
              distinct: false,
              label: "亲手制成压花册"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "port"
              },
              count: 1,
              label: "去城外谷仓看看"
            }
          ]
        },
        reward: {
          gold: 340,
          recipes: ["curio_story_bluebay"],
          alchemyPoints: 1,
          label: "340 金币 · 满仓金穗环图纸 · 炼金点 +1"
        }
      }
    ]
  },
  {
    id: "citystory_saltlake",
    name: "晶石洞的哭声",
    desc: "卡伦西亚山谷的晶石洞里，有孩子哭一样的声音，进过洞的人都说只是风。可风不会喊娘。",
    unlock: null,
    minAlchemyLevel: 12,
    needCity: "saltlake",
    stages: [
      {
        id: "citystory_saltlake_1",
        title: "洞口的风声",
        hint: "去【矿洞入口】听老矿头格拉姆说：晶石洞里有孩子哭一样的声音，进去的人都说只是风。到【晶石洞】里采 1 块晶簇，看看那声音到底从哪儿来。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "mine"
              },
              count: 1,
              label: "去矿洞入口看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "crystal1"
              },
              count: 1,
              label: "累计采到晶簇"
            }
          ]
        },
        reward: {
          gold: 220,
          label: "220 金币"
        }
      },
      {
        id: "citystory_saltlake_2",
        title: "切面里的星",
        hint: "到【魔晶矿脉】把引着矿灯乱转的怪清掉 3 回，再去【宝石加工铺】找切石匠伊莎，问她为什么切开石头能看见星星。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "saltlakevein"
              },
              count: 3,
              label: "在魔晶矿脉击退怪物"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "shop"
              },
              count: 1,
              label: "去宝石加工铺看看"
            }
          ]
        },
        reward: {
          gold: 260,
          recipes: ["curio_gembox"],
          label: "260 金币 · 水晶镇纸图纸"
        }
      },
      {
        id: "citystory_saltlake_3",
        title: "山谷安静了",
        hint: "照图纸做一块【水晶镇纸】（做成就算数），再去【熔炉铁匠铺】把它放在炉边——伊莎说，晶石在热的地方会安静下来。",
        need: {
          source: "all",
          parts: [
            {
              source: "crafted",
              test: (g) => g.recipeId === "curio_gembox",
              count: 1,
              distinct: false,
              label: "亲手制成水晶镇纸"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "smith"
              },
              count: 1,
              label: "去熔炉铁匠铺看看"
            }
          ]
        },
        reward: {
          gold: 430,
          recipes: ["curio_story_saltlake"],
          alchemyPoints: 1,
          label: "430 金币 · 晶洞回声铃图纸 · 炼金点 +1"
        }
      }
    ]
  },
  {
    id: "citystory_greenstone",
    name: "关隘的暖灯",
    desc: "霜脊山谷的暖灯旅社门口挂着一排灯，是留给夜里翻雪山的过客的。今年灯油冻成了冰，老板娘温妮急得直搓手。",
    unlock: null,
    minAlchemyLevel: 10,
    needCity: "greenstone",
    stages: [
      {
        id: "citystory_greenstone_1",
        title: "灯油冻住了",
        hint: "去【暖灯旅社】找老板娘温妮：给过路人的暖灯油全冻成了冰。到【雪松林】采 2 份霜苔，她说这地方的人拿它垫灯芯。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "inn"
              },
              count: 1,
              label: "去暖灯旅社看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "frostmoss2"
              },
              count: 2,
              label: "累计采到霜苔"
            }
          ]
        },
        reward: {
          gold: 180,
          label: "180 金币"
        }
      },
      {
        id: "citystory_greenstone_2",
        title: "关隘上的雪",
        hint: "到【雪岭古道】清掉 3 回怪，再去【关隘大门】看看今年封了几天的路。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "greenstonesnow"
              },
              count: 3,
              label: "在雪岭古道击退怪物"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "gate"
              },
              count: 1,
              label: "去关隘大门看看"
            }
          ]
        },
        reward: {
          gold: 230,
          recipes: ["curio_candle"],
          label: "230 金币 · 香薰蜡烛图纸"
        }
      },
      {
        id: "citystory_greenstone_3",
        title: "灯又亮了",
        hint: "照图纸做一支【香薰蜡烛】摆在灯台上（做成就算数），再去【城墙望楼】告诉守关的兵：路通了。",
        need: {
          source: "all",
          parts: [
            {
              source: "crafted",
              test: (g) => g.recipeId === "curio_candle",
              count: 1,
              distinct: false,
              label: "亲手制成香薰蜡烛"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "school"
              },
              count: 1,
              label: "去城墙望楼看看"
            }
          ]
        },
        reward: {
          gold: 400,
          recipes: ["curio_story_greenstone"],
          alchemyPoints: 1,
          label: "400 金币 · 雪岭暖灯坠图纸 · 炼金点 +1"
        }
      }
    ]
  },
  {
    id: "citystory_goldwheat",
    name: "花田里的第一滴露",
    desc: "艾尔米西亚湖的守景人莱拉说，这湖最好看的时候是清晨，花田上的露珠会把整个天光盛进去。可今年的第一滴露，她还没收到。",
    unlock: null,
    minAlchemyLevel: 11,
    needCity: "goldwheat",
    stages: [
      {
        id: "citystory_goldwheat_1",
        title: "第一滴露",
        hint: "去【观景台】找守景人莱拉：她想收今早花田上的第一滴露，做这湖的招牌。到【花田】采 2 份银露（花田一带早上露重）。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "view"
              },
              count: 1,
              label: "去观景台看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "dew2"
              },
              count: 2,
              label: "累计采到银露"
            }
          ]
        },
        reward: {
          gold: 190,
          label: "190 金币"
        }
      },
      {
        id: "citystory_goldwheat_2",
        title: "湖心栈桥的灯",
        hint: "到【湖心栈桥】清掉 3 回搅水的怪，再去【湖景饭馆】坐一坐——莱拉说这湖最好看的时候，是端着汤从窗边看出去。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "goldwheatlake"
              },
              count: 3,
              label: "在湖心栈桥击退怪物"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "eatery"
              },
              count: 1,
              label: "去湖景饭馆看看"
            }
          ]
        },
        reward: {
          gold: 240,
          recipes: ["curio_eggcup"],
          label: "240 金币 · 蛋壳小灯图纸"
        }
      },
      {
        id: "citystory_goldwheat_3",
        title: "湖光依旧",
        hint: "照图纸做一盏【蛋壳小灯】摆在【湖滨栈桥】的灯柱上（做成就算数），让过路的人远远就知道：到艾尔米西亚湖了。",
        need: {
          source: "all",
          parts: [
            {
              source: "crafted",
              test: (g) => g.recipeId === "curio_eggcup",
              count: 1,
              distinct: false,
              label: "亲手制成蛋壳小灯"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "port"
              },
              count: 1,
              label: "去湖滨栈桥看看"
            }
          ]
        },
        reward: {
          gold: 450,
          recipes: ["curio_story_goldwheat"],
          alchemyPoints: 1,
          label: "450 金币 · 湖心露珠瓶图纸 · 炼金点 +1"
        }
      }
    ]
  },
  {
    id: "citystory_anvil",
    name: "断桥上的星图",
    desc: "夜空遗迹的石门上刻着一张星图，缺了一角。老探长格雷说，缺的那块被搬到了断桥那头——可断桥已经断了十年。",
    unlock: null,
    minAlchemyLevel: 14,
    needCity: "anvil",
    stages: [
      {
        id: "citystory_anvil_1",
        title: "石门上的星图",
        hint: "去【遗迹石门】找探险者公会的老探长格雷：石门上刻的星图缺了一块。到【石阶古道】采 1 份星砂回来——他说星砂会自己往缺的地方跑。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "ruin"
              },
              count: 1,
              label: "去遗迹石门看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "star3"
              },
              count: 1,
              label: "累计采到星砂"
            }
          ]
        },
        reward: {
          gold: 220,
          label: "220 金币"
        }
      },
      {
        id: "citystory_anvil_2",
        title: "断桥的那一半",
        hint: "到【断桥】清掉 3 回怪，再去【帐篷营地】找当晚的守夜人问话：星图缺的那一块，正是在断桥那头被人搬走的。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "anvilbridge"
              },
              count: 3,
              label: "在断桥击退怪物"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "camp"
              },
              count: 1,
              label: "去帐篷营地看看"
            }
          ]
        },
        reward: {
          gold: 270,
          recipes: ["curio_orb2"],
          label: "270 金币 · 星辉仪图纸"
        }
      },
      {
        id: "citystory_anvil_3",
        title: "补全夜空",
        hint: "照图纸做一只【星辉仪】放到【篝火广场】的旧石座上（做成就算数），让迷路的冒险者抬头就能认出方向。",
        need: {
          source: "all",
          parts: [
            {
              source: "crafted",
              test: (g) => g.recipeId === "curio_orb2",
              count: 1,
              distinct: false,
              label: "亲手制成星辉仪"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "fountain"
              },
              count: 1,
              label: "去篝火广场看看"
            }
          ]
        },
        reward: {
          gold: 520,
          recipes: ["curio_story_anvil"],
          alchemyPoints: 1,
          label: "520 金币 · 断桥星空拓图纸 · 炼金点 +1"
        }
      }
    ]
  },
  {
    id: "citystory_lampwick",
    name: "灯塔照不到的船",
    desc: "夜星湾的白色灯塔一年到头亮着，可到了大雾天，总有船在湾口转圈。守灯人老海说，灯塔照得到礁石，照不到雾。",
    unlock: null,
    minAlchemyLevel: 12,
    needCity: "lampwick",
    stages: [
      {
        id: "citystory_lampwick_1",
        title: "雾里的汽笛",
        hint: "去【白色灯塔】找守灯人老海：大雾天里总有船找不到回港的路。到【夜星湾】捞 2 只珍珠贝，他说这湾子的贝壳能帮着辨潮。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "lighthouse"
              },
              count: 1,
              label: "去白色灯塔看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "shell2"
              },
              count: 2,
              label: "累计采到珍珠贝"
            }
          ]
        },
        reward: {
          gold: 210,
          label: "210 金币"
        }
      },
      {
        id: "citystory_lampwick_2",
        title: "旧航标塔的灯",
        hint: "到【旧航标塔】把挡着航标的怪清掉 3 回，再去【对岸山道】看看那边的路是不是还通着。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "lampwicktower"
              },
              count: 3,
              label: "在旧航标塔击退怪物"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "spot8"
              },
              count: 1,
              label: "去对岸山道看看"
            }
          ]
        },
        reward: {
          gold: 260,
          recipes: ["curio_coral"],
          label: "260 金币 · 珊瑚摆件图纸"
        }
      },
      {
        id: "citystory_lampwick_3",
        title: "回港",
        hint: "照图纸做一件【珊瑚摆件】放进【船具补给】店的橱窗（做成就算数）——老海说，这是给每一只平安回港的船留的记号。",
        need: {
          source: "all",
          parts: [
            {
              source: "crafted",
              test: (g) => g.recipeId === "curio_coral",
              count: 1,
              distinct: false,
              label: "亲手制成珊瑚摆件"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "shop"
              },
              count: 1,
              label: "去船具补给看看"
            }
          ]
        },
        reward: {
          gold: 450,
          recipes: ["curio_story_lampwick"],
          alchemyPoints: 1,
          label: "450 金币 · 夜航归港灯图纸 · 炼金点 +1"
        }
      }
    ]
  },
  {
    id: "citystory_cloudtop",
    name: "云顶的温泉",
    desc: "云顶湖的水最近变温了。药材研究屋的雾姐舀了一瓢尝，说这湖水底下有东西在烧。",
    unlock: null,
    minAlchemyLevel: 14,
    needCity: "cloudtop",
    stages: [
      {
        id: "citystory_cloudtop_1",
        title: "湖水是热的",
        hint: "去【药材研究屋】找草药师雾姐：云顶湖的水最近变温了，湖边的药草长得比往年疯。到【云顶湖】采 2 份银露，她说先化验化验。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "herb"
              },
              count: 1,
              label: "去药材研究屋看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "dew2"
              },
              count: 2,
              label: "累计采到银露"
            }
          ]
        },
        reward: {
          gold: 230,
          label: "230 金币"
        }
      },
      {
        id: "citystory_cloudtop_2",
        title: "石洞里的泉眼",
        hint: "到【云顶石洞】清掉 3 回怪，再去【补给帐篷】翻一翻，看有没有人记过这眼泉的来处。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "cloudtopcave"
              },
              count: 3,
              label: "在云顶石洞击退怪物"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "tent"
              },
              count: 1,
              label: "去补给帐篷看看"
            }
          ]
        },
        reward: {
          gold: 280,
          recipes: ["curio_crystalball"],
          label: "280 金币 · 雾面水晶球图纸"
        }
      },
      {
        id: "citystory_cloudtop_3",
        title: "暖泉",
        hint: "照图纸做一颗【雾面水晶球】摆在【云顶湖畔】的石头上（做成就算数）。雾姐说，温泉水汽凝成的球，能照见明天有没有雪。",
        need: {
          source: "all",
          parts: [
            {
              source: "crafted",
              test: (g) => g.recipeId === "curio_crystalball",
              count: 1,
              distinct: false,
              label: "亲手制成雾面水晶球"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "lake"
              },
              count: 1,
              label: "去云顶湖畔看看"
            }
          ]
        },
        reward: {
          gold: 470,
          recipes: ["curio_story_cloudtop"],
          alchemyPoints: 1,
          label: "470 金币 · 云顶暖泉石图纸 · 炼金点 +1"
        }
      }
    ]
  },
  {
    id: "citystory_gullport",
    name: "重建中的第一根梁",
    desc: "卡拉米特浮岛和空岛分开那年，大半房子都塌了。木工坊的老柯说，重建不难，难的是找一根没被震断的旧梁。",
    unlock: null,
    minAlchemyLevel: 12,
    needCity: "gullport",
    stages: [
      {
        id: "citystory_gullport_1",
        title: "断壁里的旧梁",
        hint: "去【木工坊】找老柯：重建浮岛要一根没被震断的旧梁。到【断岛废墟】扒 2 份香柏木回来，他说浮岛的木，还带着当年那口钟的松香味。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "workshop"
              },
              count: 1,
              label: "去木工坊看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "wood2"
              },
              count: 2,
              label: "累计采到香柏木"
            }
          ]
        },
        reward: {
          gold: 220,
          label: "220 金币"
        }
      },
      {
        id: "citystory_gullport_2",
        title: "新栈桥的木料",
        hint: "到【新栈桥】清掉 3 回把栈桥当窝的怪，再去【脚手架】看看木料还够不够。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "gullportdock"
              },
              count: 3,
              label: "在新栈桥击退怪物"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "scaffold"
              },
              count: 1,
              label: "去脚手架看看"
            }
          ]
        },
        reward: {
          gold: 270,
          recipes: ["curio_driftwood"],
          label: "270 金币 · 浮木小舟图纸"
        }
      },
      {
        id: "citystory_gullport_3",
        title: "上梁",
        hint: "照图纸做一只【浮木小舟】挂到【断壁残垣】的旧钟架上（做成就算数）——老柯说，先有船，才算是又有一座能住的岛。",
        need: {
          source: "all",
          parts: [
            {
              source: "crafted",
              test: (g) => g.recipeId === "curio_driftwood",
              count: 1,
              distinct: false,
              label: "亲手制成浮木小舟"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "ruin"
              },
              count: 1,
              label: "去断壁残垣看看"
            }
          ]
        },
        reward: {
          gold: 480,
          recipes: ["curio_story_gullport"],
          alchemyPoints: 1,
          label: "480 金币 · 复兴第一梁挂饰图纸 · 炼金点 +1"
        }
      }
    ]
  },
  {
    id: "citystory_duneport",
    name: "温室里不谢的花",
    desc: "希米尔德浮岛的玻璃温室里养着一批夜葵，花匠塞拉说它们本该开够一整季。可这夜之间，全谢了。",
    unlock: null,
    minAlchemyLevel: 12,
    needCity: "duneport",
    stages: [
      {
        id: "citystory_duneport_1",
        title: "一夜之间谢了",
        hint: "去【玻璃温室】找花匠塞拉：一批夜葵在一夜之间全谢了。到【紫花海】采 2 朵红罂粟，她说这一带的花粉能认出是谁动的土。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "visit",
                place: "greenhouse"
              },
              count: 1,
              label: "去玻璃温室看看"
            },
            {
              source: "task",
              need: {
                type: "gained",
                material: "flower3"
              },
              count: 2,
              label: "累计采到红罂粟"
            }
          ]
        },
        reward: {
          gold: 220,
          label: "220 金币"
        }
      },
      {
        id: "citystory_duneport_2",
        title: "藤蔓谷的花粉",
        hint: "到【藤蔓谷】清掉 3 回缠花藤的怪，再去【拱廊商铺】问一问：这两天有没有人买过专门吸花的药水。",
        need: {
          source: "all",
          parts: [
            {
              source: "task",
              need: {
                type: "kill",
                spot: "duneportglen"
              },
              count: 3,
              label: "在藤蔓谷击退怪物"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "arcade"
              },
              count: 1,
              label: "去拱廊商铺看看"
            }
          ]
        },
        reward: {
          gold: 270,
          recipes: ["curio_ribbon"],
          label: "270 金币 · 褪色丝带图纸"
        }
      },
      {
        id: "citystory_duneport_3",
        title: "花开不败",
        hint: "照图纸做一条【褪色丝带】系在【魔法植物园】的花架上（做成就算数）。塞拉说，这岛上最早的一株花，就是用这条丝带绑起来的。",
        need: {
          source: "all",
          parts: [
            {
              source: "crafted",
              test: (g) => g.recipeId === "curio_ribbon",
              count: 1,
              distinct: false,
              label: "亲手制成褪色丝带"
            },
            {
              source: "task",
              need: {
                type: "visit",
                place: "garden"
              },
              count: 1,
              label: "去魔法植物园看看"
            }
          ]
        },
        reward: {
          gold: 490,
          recipes: ["curio_story_duneport"],
          alchemyPoints: 1,
          label: "490 金币 · 夜葵不谢瓶图纸 · 炼金点 +1"
        }
      }
    ]
  }
];
