// 由 scripts/gen-recipes-t3ps.mjs --write 自动生成（2027-01-01 方案③ 子任务 A：T3 便携冒险药剂 + 功能卷轴）。
// 固定 id 静态表，勿手改；改数值请改生成器再重跑。
// 说明：potion 的 hp/mp/sp 已按源码口径 ×10（抵消 alchemy.mjs 里 scaledCombat 的 ÷10）；
//      因此这些行必须并入 RECIPES 后、在 alchemy.mjs 的 scaling loop 之前就位（与 GENCONTENT 的并入点同一位置）。
// source 标记：shop 源带 effect.shopOnly=true；randomShop 源带 shopOnly+randomShop=true；tree 源不带标记。
// 来源分布：tree=16 / shop=14 / randomShop=10（tree 占 40%，shop+randomShop 占 60%）。

export const RECIPES_T3PS = [
  [
    "potion_t3adv_mist_glow",
    "雾行者的醒神露",
    "potion",
    [
      [
        "草",
        2
      ],
      [
        "水",
        1
      ],
      [
        "谷",
        1
      ]
    ],
    195,
    {
      "energy": 35,
      "mood": 16,
      "hunger": 10
    }
  ],
  [
    "potion_t3adv_hearth_ale",
    "炉边暖麦酒",
    "potion",
    [
      [
        "木",
        2
      ],
      [
        "火",
        1
      ],
      [
        "甜",
        1
      ]
    ],
    185,
    {
      "hunger": 42,
      "energy": 18,
      "mood": 10
    }
  ],
  [
    "potion_t3adv_ash_broth",
    "炉灰暖胃汤",
    "potion",
    [
      [
        "火",
        2
      ],
      [
        "水",
        1
      ],
      [
        "肉",
        1
      ]
    ],
    190,
    {
      "energy": 28,
      "hunger": 30,
      "hp": 180,
      "shopOnly": true
    }
  ],
  [
    "potion_t3adv_moondew",
    "月露清神饮",
    "potion",
    [
      [
        "星",
        2
      ],
      [
        "花",
        1
      ],
      [
        "魔",
        1
      ]
    ],
    195,
    {
      "mp": 420,
      "sp": 260
    }
  ],
  [
    "potion_t3adv_lantern",
    "夜路上的提灯药",
    "potion",
    [
      [
        "光",
        2
      ],
      [
        "水",
        1
      ],
      [
        "菌",
        1
      ]
    ],
    205,
    {
      "hp": 400,
      "mp": 320,
      "energy": 15,
      "shopOnly": true
    }
  ],
  [
    "potion_t3adv_morning_dew",
    "林间晨露饮",
    "potion",
    [
      [
        "草",
        2
      ],
      [
        "花",
        1
      ],
      [
        "水",
        1
      ]
    ],
    180,
    {
      "energy": 30,
      "mood": 20,
      "hp": 150,
      "shopOnly": true
    }
  ],
  [
    "potion_t3adv_armor_eater",
    "蚀甲护心剂",
    "potion",
    [
      [
        "骨",
        2
      ],
      [
        "酸",
        1
      ],
      [
        "星",
        1
      ]
    ],
    190,
    {
      "buff": {
        "pierce": 0.15,
        "guard": 0.12
      },
      "battles": 3
    }
  ],
  [
    "potion_t3adv_first_blood",
    "先声夺人药",
    "potion",
    [
      [
        "火",
        2
      ],
      [
        "兽",
        1
      ],
      [
        "矿",
        1
      ]
    ],
    195,
    {
      "buff": {
        "first": 0.08,
        "atkPct": 0.25
      },
      "battles": 3
    }
  ],
  [
    "potion_t3adv_pierce_magic",
    "透法药",
    "potion",
    [
      [
        "魔",
        2
      ],
      [
        "水",
        1
      ],
      [
        "草",
        1
      ]
    ],
    205,
    {
      "buff": {
        "magPct": 0.25,
        "pierce": 0.12
      },
      "battles": 3
    }
  ],
  [
    "potion_t3adv_stone_skin",
    "石肤稳心剂",
    "potion",
    [
      [
        "石",
        2
      ],
      [
        "水",
        1
      ],
      [
        "光",
        1
      ]
    ],
    190,
    {
      "buff": {
        "guard": 0.14,
        "mdefPct": 0.25
      },
      "battles": 3
    }
  ],
  [
    "potion_t3adv_sparkle",
    "溢彩星屑药",
    "potion",
    [
      [
        "星",
        2
      ],
      [
        "魔",
        1
      ],
      [
        "光",
        1
      ]
    ],
    200,
    {
      "buff": {
        "rndMagic": 0.06,
        "magPct": 0.22
      },
      "battles": 3,
      "shopOnly": true,
      "randomShop": true
    }
  ],
  [
    "potion_t3adv_lightfoot",
    "轻身疾走药",
    "potion",
    [
      [
        "木",
        2
      ],
      [
        "羽",
        1
      ],
      [
        "草",
        1
      ]
    ],
    185,
    {
      "buff": {
        "flee": 0.08,
        "atkPct": 0.22
      },
      "battles": 3,
      "shopOnly": true
    }
  ],
  [
    "potion_t3adv_breach_step",
    "破势先机药",
    "potion",
    [
      [
        "矿",
        2
      ],
      [
        "火",
        1
      ],
      [
        "羽",
        1
      ]
    ],
    195,
    {
      "buff": {
        "pierce": 0.12,
        "first": 0.07
      },
      "battles": 3,
      "shopOnly": true,
      "randomShop": true
    }
  ],
  [
    "potion_t3adv_iron_bravery",
    "铁骨蛮勇药",
    "potion",
    [
      [
        "兽",
        2
      ],
      [
        "骨",
        1
      ],
      [
        "皮",
        1
      ]
    ],
    190,
    {
      "buff": {
        "atkPct": 0.22,
        "defPct": 0.22
      },
      "battles": 3,
      "shopOnly": true
    }
  ],
  [
    "potion_t3adv_frost_guard",
    "寒铁护身药",
    "potion",
    [
      [
        "冰",
        2
      ],
      [
        "石",
        1
      ],
      [
        "矿",
        1
      ]
    ],
    195,
    {
      "buff": {
        "guard": 0.12,
        "pierce": 0.14
      },
      "battles": 3,
      "shopOnly": true,
      "randomShop": true
    }
  ],
  [
    "potion_t3adv_flower_daze",
    "花影乱心药",
    "potion",
    [
      [
        "花",
        2
      ],
      [
        "草",
        1
      ],
      [
        "星",
        1
      ]
    ],
    190,
    {
      "buff": {
        "rndMagic": 0.05,
        "pierce": 0.12
      },
      "battles": 3,
      "shopOnly": true
    }
  ],
  [
    "potion_t3adv_dawn_wit",
    "晨光启智药",
    "potion",
    [
      [
        "光",
        2
      ],
      [
        "魔",
        1
      ],
      [
        "草",
        1
      ]
    ],
    195,
    {
      "buff": {
        "first": 0.07,
        "magPct": 0.22
      },
      "battles": 3,
      "shopOnly": true
    }
  ],
  [
    "potion_t3adv_evade_feather",
    "避锋轻羽药",
    "potion",
    [
      [
        "羽",
        2
      ],
      [
        "木",
        1
      ],
      [
        "草",
        1
      ]
    ],
    185,
    {
      "buff": {
        "flee": 0.1,
        "guard": 0.12
      },
      "battles": 3,
      "shopOnly": true,
      "randomShop": true
    }
  ],
  [
    "potion_t3adv_harvest_grass",
    "丰收草汁",
    "potion",
    [
      [
        "草",
        2
      ],
      [
        "果",
        1
      ],
      [
        "水",
        1
      ]
    ],
    185,
    {
      "buff": {
        "extra": 0.14,
        "rare": 0.1
      },
      "trips": 2
    }
  ],
  [
    "potion_t3adv_treasure_star",
    "寻宝星露",
    "potion",
    [
      [
        "星",
        2
      ],
      [
        "花",
        1
      ],
      [
        "光",
        1
      ]
    ],
    190,
    {
      "buff": {
        "rare": 0.16,
        "extra": 0.08
      },
      "trips": 2
    }
  ],
  [
    "potion_t3adv_stealth_beast",
    "潜行兽药",
    "potion",
    [
      [
        "兽",
        2
      ],
      [
        "草",
        1
      ],
      [
        "水",
        1
      ]
    ],
    180,
    {
      "buff": {
        "extra": 0.12,
        "flee": 0.06
      },
      "trips": 2,
      "shopOnly": true
    }
  ],
  [
    "potion_t3adv_fog_trace",
    "雾林寻踪露",
    "potion",
    [
      [
        "菌",
        2
      ],
      [
        "草",
        1
      ],
      [
        "花",
        1
      ]
    ],
    185,
    {
      "buff": {
        "rare": 0.15,
        "flee": 0.06
      },
      "trips": 2
    }
  ],
  [
    "potion_t3adv_prospect",
    "探矿香醇",
    "potion",
    [
      [
        "矿",
        2
      ],
      [
        "石",
        1
      ],
      [
        "火",
        1
      ]
    ],
    190,
    {
      "buff": {
        "extra": 0.12,
        "rare": 0.12
      },
      "trips": 2,
      "shopOnly": true
    }
  ],
  [
    "potion_t3adv_peddler",
    "行商人的百宝饮",
    "potion",
    [
      [
        "矿",
        2
      ],
      [
        "水",
        1
      ],
      [
        "星",
        1
      ]
    ],
    195,
    {
      "buff": {
        "extra": 0.12,
        "rare": 0.08,
        "flee": 0.05
      },
      "trips": 2,
      "shopOnly": true,
      "randomShop": true
    }
  ],
  [
    "potion_t3adv_fish_tide",
    "渔汛清露",
    "potion",
    [
      [
        "水",
        2
      ],
      [
        "鱼",
        1
      ],
      [
        "海",
        1
      ]
    ],
    185,
    {
      "buff": {
        "rare": 0.14,
        "extra": 0.1
      },
      "trips": 2,
      "shopOnly": true,
      "randomShop": true
    }
  ],
  [
    "scroll_t3adv_sprout_wind",
    "采芽风向卷",
    "scroll",
    [
      [
        "草",
        2
      ],
      [
        "水",
        1
      ],
      [
        "木",
        1
      ]
    ],
    185,
    {
      "type": "gather",
      "buff": {
        "extra": 0.3,
        "rare": 0.18
      },
      "trips": 2
    }
  ],
  [
    "scroll_t3adv_full_sack",
    "丰足谷袋卷",
    "scroll",
    [
      [
        "矿",
        2
      ],
      [
        "草",
        1
      ],
      [
        "谷",
        1
      ]
    ],
    190,
    {
      "type": "gather",
      "buff": {
        "extra": 0.32,
        "rare": 0.12
      },
      "trips": 2,
      "shopOnly": true,
      "randomShop": true
    }
  ],
  [
    "scroll_t3adv_clear_spring",
    "清泉解乏卷",
    "scroll",
    [
      [
        "水",
        2
      ],
      [
        "菌",
        1
      ],
      [
        "光",
        1
      ]
    ],
    185,
    {
      "type": "gather",
      "buff": {
        "extra": 0.28,
        "rare": 0.14
      },
      "trips": 2,
      "shopOnly": true
    }
  ],
  [
    "scroll_t3adv_wild_guide",
    "荒野指南卷",
    "scroll",
    [
      [
        "兽",
        2
      ],
      [
        "星",
        1
      ],
      [
        "花",
        1
      ]
    ],
    200,
    {
      "type": "gather",
      "buff": {
        "extra": 0.28,
        "rare": 0.2
      },
      "trips": 2
    }
  ],
  [
    "scroll_t3adv_vein_echo",
    "矿脉回声卷",
    "scroll",
    [
      [
        "矿",
        2
      ],
      [
        "石",
        1
      ],
      [
        "火",
        1
      ]
    ],
    195,
    {
      "type": "gather",
      "buff": {
        "extra": 0.3,
        "rare": 0.16
      },
      "trips": 2,
      "shopOnly": true,
      "randomShop": true
    }
  ],
  [
    "scroll_t3adv_found_luck",
    "拾遗好运卷",
    "scroll",
    [
      [
        "星",
        2
      ],
      [
        "光",
        1
      ],
      [
        "草",
        1
      ]
    ],
    200,
    {
      "type": "luck",
      "buff": {
        "rare": 0.34,
        "extra": 0.16
      },
      "trips": 2
    }
  ],
  [
    "scroll_t3adv_small_joy",
    "林间小确幸卷",
    "scroll",
    [
      [
        "草",
        2
      ],
      [
        "花",
        1
      ],
      [
        "菌",
        1
      ]
    ],
    195,
    {
      "type": "luck",
      "buff": {
        "rare": 0.32,
        "extra": 0.1,
        "flee": 0.05
      },
      "trips": 2
    }
  ],
  [
    "scroll_t3adv_full_bundle",
    "行囊圆满卷",
    "scroll",
    [
      [
        "木",
        2
      ],
      [
        "兽",
        1
      ],
      [
        "水",
        1
      ]
    ],
    200,
    {
      "type": "luck",
      "buff": {
        "rare": 0.3,
        "extra": 0.2
      },
      "trips": 2,
      "shopOnly": true
    }
  ],
  [
    "scroll_t3adv_home_workshop",
    "工房归途卷",
    "scroll",
    [
      [
        "木",
        2
      ],
      [
        "光",
        1
      ],
      [
        "机",
        1
      ]
    ],
    170,
    {
      "type": "home"
    }
  ],
  [
    "scroll_t3adv_sleep_home",
    "安睡归家卷",
    "scroll",
    [
      [
        "草",
        2
      ],
      [
        "魔",
        1
      ],
      [
        "星",
        1
      ]
    ],
    170,
    {
      "type": "home",
      "shopOnly": true
    }
  ],
  [
    "scroll_t3adv_mist_heal",
    "晨雾疗伤卷",
    "scroll",
    [
      [
        "水",
        2
      ],
      [
        "草",
        1
      ],
      [
        "花",
        1
      ]
    ],
    185,
    {
      "type": "magic",
      "spell": {
        "use": "heal",
        "element": "magic",
        "heal": 0.45
      }
    }
  ],
  [
    "scroll_t3adv_barrier",
    "结界护身卷",
    "scroll",
    [
      [
        "石",
        2
      ],
      [
        "矿",
        1
      ],
      [
        "木",
        1
      ]
    ],
    180,
    {
      "type": "magic",
      "spell": {
        "use": "barrier",
        "element": "magic",
        "guard": 0.35
      },
      "shopOnly": true
    }
  ],
  [
    "scroll_t3adv_tangle",
    "缠藤阻滞卷",
    "scroll",
    [
      [
        "草",
        2
      ],
      [
        "木",
        1
      ],
      [
        "魔",
        1
      ]
    ],
    185,
    {
      "type": "magic",
      "spell": {
        "use": "burst",
        "element": "magic",
        "damageMin": 26,
        "damageMax": 40,
        "magScale": 0.85,
        "weaken": 0.12
      },
      "shopOnly": true,
      "randomShop": true
    }
  ],
  [
    "scroll_t3adv_iron_talisman",
    "铁壁符咒卷",
    "scroll",
    [
      [
        "兽",
        2
      ],
      [
        "矿",
        1
      ],
      [
        "火",
        1
      ]
    ],
    190,
    {
      "type": "arcane",
      "buff": {
        "guard": 0.18,
        "defPct": 0.22,
        "mdefPct": 0.22
      },
      "battles": 3,
      "shopOnly": true
    }
  ],
  [
    "scroll_t3adv_focus_light",
    "灵光专注卷",
    "scroll",
    [
      [
        "光",
        2
      ],
      [
        "星",
        1
      ],
      [
        "魔",
        1
      ]
    ],
    195,
    {
      "type": "arcane",
      "buff": {
        "magPct": 0.26,
        "pierce": 0.1
      },
      "battles": 3,
      "shopOnly": true,
      "randomShop": true
    }
  ]
];

export const RECIPE_T3PS_SOURCE = {
  "potion_t3adv_mist_glow": "tree",
  "potion_t3adv_hearth_ale": "tree",
  "potion_t3adv_ash_broth": "shop",
  "potion_t3adv_moondew": "tree",
  "potion_t3adv_lantern": "shop",
  "potion_t3adv_morning_dew": "shop",
  "potion_t3adv_armor_eater": "tree",
  "potion_t3adv_first_blood": "tree",
  "potion_t3adv_pierce_magic": "tree",
  "potion_t3adv_stone_skin": "tree",
  "potion_t3adv_sparkle": "randomShop",
  "potion_t3adv_lightfoot": "shop",
  "potion_t3adv_breach_step": "randomShop",
  "potion_t3adv_iron_bravery": "shop",
  "potion_t3adv_frost_guard": "randomShop",
  "potion_t3adv_flower_daze": "shop",
  "potion_t3adv_dawn_wit": "shop",
  "potion_t3adv_evade_feather": "randomShop",
  "potion_t3adv_harvest_grass": "tree",
  "potion_t3adv_treasure_star": "tree",
  "potion_t3adv_stealth_beast": "shop",
  "potion_t3adv_fog_trace": "tree",
  "potion_t3adv_prospect": "shop",
  "potion_t3adv_peddler": "randomShop",
  "potion_t3adv_fish_tide": "randomShop",
  "scroll_t3adv_sprout_wind": "tree",
  "scroll_t3adv_full_sack": "randomShop",
  "scroll_t3adv_clear_spring": "shop",
  "scroll_t3adv_wild_guide": "tree",
  "scroll_t3adv_vein_echo": "randomShop",
  "scroll_t3adv_found_luck": "tree",
  "scroll_t3adv_small_joy": "tree",
  "scroll_t3adv_full_bundle": "shop",
  "scroll_t3adv_home_workshop": "tree",
  "scroll_t3adv_sleep_home": "shop",
  "scroll_t3adv_mist_heal": "tree",
  "scroll_t3adv_barrier": "shop",
  "scroll_t3adv_tangle": "randomShop",
  "scroll_t3adv_iron_talisman": "shop",
  "scroll_t3adv_focus_light": "randomShop"
};

export const RECIPE_T3PS_TREE = [
  {
    "recipeId": "potion_t3adv_mist_glow",
    "label": "雾行者的醒神露",
    "tier": 3,
    "cat": "potion",
    "cost": 1,
    "effectText": "回 10 点饱食 · 回 35 点精力 · 心情 +16"
  },
  {
    "recipeId": "potion_t3adv_hearth_ale",
    "label": "炉边暖麦酒",
    "tier": 3,
    "cat": "potion",
    "cost": 1,
    "effectText": "回 42 点饱食 · 回 18 点精力 · 心情 +10"
  },
  {
    "recipeId": "potion_t3adv_moondew",
    "label": "月露清神饮",
    "tier": 3,
    "cat": "potion",
    "cost": 1,
    "effectText": "回 42 点魔力 · 回 26 点体力"
  },
  {
    "recipeId": "potion_t3adv_armor_eater",
    "label": "蚀甲护心剂",
    "tier": 3,
    "cat": "potion",
    "cost": 1,
    "effectText": "破防 +15% 减伤 +12%（持续 3 场战斗）"
  },
  {
    "recipeId": "potion_t3adv_first_blood",
    "label": "先声夺人药",
    "tier": 3,
    "cat": "potion",
    "cost": 1,
    "effectText": "先手 +8% 物攻 +25%（持续 3 场战斗）"
  },
  {
    "recipeId": "potion_t3adv_pierce_magic",
    "label": "透法药",
    "tier": 3,
    "cat": "potion",
    "cost": 1,
    "effectText": "魔攻 +25% 破防 +12%（持续 3 场战斗）"
  },
  {
    "recipeId": "potion_t3adv_stone_skin",
    "label": "石肤稳心剂",
    "tier": 3,
    "cat": "potion",
    "cost": 1,
    "effectText": "减伤 +14% 魔防 +25%（持续 3 场战斗）"
  },
  {
    "recipeId": "potion_t3adv_harvest_grass",
    "label": "丰收草汁",
    "tier": 3,
    "cat": "potion",
    "cost": 1,
    "effectText": "多带一件 +14% 稀有素材 +10%（持续 2 趟出门）"
  },
  {
    "recipeId": "potion_t3adv_treasure_star",
    "label": "寻宝星露",
    "tier": 3,
    "cat": "potion",
    "cost": 1,
    "effectText": "稀有素材 +16% 多带一件 +8%（持续 2 趟出门）"
  },
  {
    "recipeId": "potion_t3adv_fog_trace",
    "label": "雾林寻踪露",
    "tier": 3,
    "cat": "potion",
    "cost": 1,
    "effectText": "稀有素材 +15% 脱身 +6%（持续 2 趟出门）"
  },
  {
    "recipeId": "scroll_t3adv_sprout_wind",
    "label": "采芽风向卷",
    "tier": 3,
    "cat": "scroll",
    "cost": 1,
    "effectText": "多带一件 +30% 稀有素材 +18%（持续 2 趟出门）"
  },
  {
    "recipeId": "scroll_t3adv_wild_guide",
    "label": "荒野指南卷",
    "tier": 3,
    "cat": "scroll",
    "cost": 1,
    "effectText": "多带一件 +28% 稀有素材 +20%（持续 2 趟出门）"
  },
  {
    "recipeId": "scroll_t3adv_found_luck",
    "label": "拾遗好运卷",
    "tier": 3,
    "cat": "scroll",
    "cost": 1,
    "effectText": "稀有素材 +34% 多带一件 +16%（持续 2 趟出门）"
  },
  {
    "recipeId": "scroll_t3adv_small_joy",
    "label": "林间小确幸卷",
    "tier": 3,
    "cat": "scroll",
    "cost": 1,
    "effectText": "稀有素材 +32% 多带一件 +10% 脱身 +5%（持续 2 趟出门）"
  },
  {
    "recipeId": "scroll_t3adv_home_workshop",
    "label": "工房归途卷",
    "tier": 3,
    "cat": "scroll",
    "cost": 1,
    "effectText": "撕开就能直接回家"
  },
  {
    "recipeId": "scroll_t3adv_mist_heal",
    "label": "晨雾疗伤卷",
    "tier": 3,
    "cat": "scroll",
    "cost": 1,
    "effectText": "封着一手魔法 · 战斗里撕开就能用：回 45% 血量（整趟一次，耗一整回合）"
  }
];

export const RECIPE_T3PS_DESC = {
  "potion_t3adv_mist_glow": "雾还没散，瓶里的薄荷先醒了。喝一口，像有人替你把窗户推开一条缝。",
  "potion_t3adv_hearth_ale": "麦子炒香了才下锅，酒色是炉膛那种暖黄。一杯下去，脚趾头都愿意动弹了。",
  "potion_t3adv_ash_broth": "灶膛熄了火，余温还在。这碗汤也是——不烈，可从嗓子一路暖到脚底。",
  "potion_t3adv_moondew": "夜里接的露水封进瓶子，晃一晃有小月亮。脑子发木的时候抿一口，雾就散了。",
  "potion_t3adv_lantern": "灯芯草泡出来的琥珀色。没人在你旁边的时候，它替你把路照出半条来。",
  "potion_t3adv_morning_dew": "叶子上的露珠攒了一早，瓶口还沾着草屑。喝完像从林子里被人轻轻推了一把。",
  "potion_t3adv_armor_eater": "酸味冲得人皱眉，咽下去胸口却像垫了层旧棉。老骑士说，能扛住的人才配还手。",
  "potion_t3adv_first_blood": "瓶塞一拔，辛辣味先跳出来。人还没起身，气势已经先站在门口了。",
  "potion_t3adv_pierce_magic": "淡蓝近透明，光照进去会拐弯。喝过后看魔法，好像专挑别人的缝隙钻。",
  "potion_t3adv_stone_skin": "沉着细石粉，摇匀了喝。那点涩味让人想起河滩上的老石头，打上去不疼。",
  "potion_t3adv_sparkle": "瓶里浮着一层碎星似的亮片。喝下去指尖微微发麻，法术偶尔会自己多跳一下。",
  "potion_t3adv_lightfoot": "薄荷和羽草熬的，喝完脚底发轻。追不上的东西，就让它先跑一会儿吧。",
  "potion_t3adv_breach_step": "有点苦，苦得很清醒。她把瓶盖一弹：快的人先出手，快的人先占到理。",
  "potion_t3adv_iron_bravery": "辣，实在辣。肌肉像被谁拍了下肩膀，立刻记起自己力气该往哪使。",
  "potion_t3adv_frost_guard": "冷得像含了口井水，皮肉却紧起来。北边来的老配方，专治被围在中间的怕。",
  "potion_t3adv_flower_daze": "花蕊泡的淡紫药水，气味甜得发腻。喝下去看什么都有重影，连自己都有点晃。",
  "potion_t3adv_dawn_wit": "第一缕日头照进来时封的瓶，浅金色。脑子转得比闹钟早一步，咒语跟着顺溜。",
  "potion_t3adv_evade_feather": "羽毛在瓶底打着旋。喝了走路没声，连撞见怪物都推说只是路过。",
  "potion_t3adv_harvest_grass": "草汁兑了一点蜜，绿得发亮。她说别嫌土，这一口下去，筐子自己会变沉。",
  "potion_t3adv_treasure_star": "星星掉进露水里，就成了这个颜色。她没说是怎么接住的，只说喝完眼睛尖。",
  "potion_t3adv_stealth_beast": "野兽嗅过都不会多看一眼的味道，说不上香。装进瓶里卖给要出门的人。",
  "potion_t3adv_fog_trace": "取自雾最浓的那片林子。喝完脚不踩空、眼不花，好东西反而自己往眼前凑。",
  "potion_t3adv_prospect": "矿石磨的那点碎末，泡进酒里成了土黄。山里头什么在闪，鼻子会先告诉你。",
  "potion_t3adv_peddler": "行商压在箱底下的小瓶，酸甜带涩。他说能保你路上少走空路，多捡两样。",
  "potion_t3adv_fish_tide": "带着海风的咸，也有一点甜。回程的篓子总比去时重，她把这叫渔汛。",
  "scroll_t3adv_sprout_wind": "纸面画满刚冒头的芽。撕开时像有阵小风替你翻地，草叶自个儿往兜里钻。",
  "scroll_t3adv_full_sack": "写的是四个字：粒粒归仓。纸角还画了个鼓鼓的麻袋，看着就让人手痒。",
  "scroll_t3adv_clear_spring": "墨迹是淡蓝的，像刚化了的水。撕开那会儿，累了一天的腿会先松一口气。",
  "scroll_t3adv_wild_guide": "上面密密麻麻标着草木和兽径，字小得要凑近看。据说照着走就不会扑空。",
  "scroll_t3adv_vein_echo": "敲一下纸会响，像山肚子里的回音。拿在手里，石头底下的东西就藏不住了。",
  "scroll_t3adv_found_luck": "四叶草压在纸里做了书签。撕开的人总会觉得，今天路上该有点不一样的东西。",
  "scroll_t3adv_small_joy": "写着半页：遇见的都不白遇。另一半留白，说是等你在林子里自己填。",
  "scroll_t3adv_full_bundle": "纸上画了个合不上的箱盖，东西往外冒。她画的时候自己先笑出了声。",
  "scroll_t3adv_home_workshop": "只写了一个地址，歪歪扭扭：家的方向。撕开风就变了，脚下的路接着往工房拐。",
  "scroll_t3adv_sleep_home": "字迹淡得像梦话，边角还沾着枕头味。撕开就困，困完正好躺在自家床上。",
  "scroll_t3adv_mist_heal": "封着一团清早的雾气，揭开会化成暖的。伤口像被谁轻轻按了一下，慢慢就合上了。",
  "scroll_t3adv_barrier": "纸上描了三层六边形，像门口那年贴的旧符。撕开后，身前会多出半尺看不见的墙。",
  "scroll_t3adv_tangle": "画的藤蔓从纸里往外爬。撕开时先缠住对手的脚踝，嘴里还不忘了放句狠话。",
  "scroll_t3adv_iron_talisman": "墨里掺了铁屑，纸摸起来有点扎手。撕开那阵，身上的骨头都齐齐硬了一分。",
  "scroll_t3adv_focus_light": "字写着写着就飘起来，像被谁从背后催了一掌。脑子一清，手上的魔法也跟着准。"
};

export const RECIPE_T3PS_SHOP_IDS = [
  "potion_t3adv_ash_broth",
  "potion_t3adv_lantern",
  "potion_t3adv_morning_dew",
  "potion_t3adv_lightfoot",
  "potion_t3adv_iron_bravery",
  "potion_t3adv_flower_daze",
  "potion_t3adv_dawn_wit",
  "potion_t3adv_stealth_beast",
  "potion_t3adv_prospect",
  "scroll_t3adv_clear_spring",
  "scroll_t3adv_full_bundle",
  "scroll_t3adv_sleep_home",
  "scroll_t3adv_barrier",
  "scroll_t3adv_iron_talisman"
];

export const RECIPE_T3PS_RANDOM_SHOP_IDS = [
  "potion_t3adv_sparkle",
  "potion_t3adv_breach_step",
  "potion_t3adv_frost_guard",
  "potion_t3adv_evade_feather",
  "potion_t3adv_peddler",
  "potion_t3adv_fish_tide",
  "scroll_t3adv_full_sack",
  "scroll_t3adv_vein_echo",
  "scroll_t3adv_tangle",
  "scroll_t3adv_focus_light"
];

export const RECIPE_T3PS_INK = {
  "scroll_t3adv_sprout_wind": "potion_ink_magic",
  "scroll_t3adv_full_sack": "potion_ink_magic",
  "scroll_t3adv_clear_spring": "potion_ink_magic",
  "scroll_t3adv_wild_guide": "potion_ink_magic",
  "scroll_t3adv_vein_echo": "potion_ink_magic",
  "scroll_t3adv_found_luck": "potion_ink_magic",
  "scroll_t3adv_small_joy": "potion_ink_magic",
  "scroll_t3adv_full_bundle": "potion_ink_magic",
  "scroll_t3adv_home_workshop": "potion_ink_magic",
  "scroll_t3adv_sleep_home": "potion_ink_magic",
  "scroll_t3adv_mist_heal": "potion_ink_magic",
  "scroll_t3adv_barrier": "potion_ink_magic",
  "scroll_t3adv_tangle": "potion_ink_magic",
  "scroll_t3adv_iron_talisman": "potion_ink_crystal",
  "scroll_t3adv_focus_light": "potion_ink_crystal"
};

// 与任务描述的 scrollInks 同名导出，方便直接 Object.assign 到 SCROLL_INK。
export const scrollInks = RECIPE_T3PS_INK;
