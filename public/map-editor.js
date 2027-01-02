/* 采集点地图编辑器
 * 用户 m15542：我指定坐标、名称、采集点等级、掉落属性（可多选），
 * 你根据我选的属性确定掉落素材和怪物类型。
 *
 * 2026-11-13 用户 m02458：
 *   ①「没有可选 4 阶的选项」→ 阶位加到四阶，数据也补到四阶（旧数据只有 1~3 阶的怪）
 *   ②「属性按照排列分组」→ 元素 / 生物 / 植物 / 矿物 / 造物 / 地带
 *   ③「素材和怪物分 2 列」→ 预览区左素材右怪物
 *   ④「加一个重新加载和保存到服务器」→ /api/map-load /api/map-save，落 state/map-drafts.json
 *
 * 数据来自 /map-editor-data.json（由 game/_p_editorData2.mjs 从核心模块 dump）。
 * 脚本必须是外部文件：服务端 CSP 是 script-src 'self'，内联 <script> 不执行。
 */
(function () {
  "use strict";

  var DATA = null;
  var cityId = "salin";
  var selected = null;
  var draft = {}; // cityId -> [spot]（本轮内存里的改动）
  var drag = null;
  var dirty = false;
  /* 点位列表筛选：all / custom（自定义池）/ default（默认池）。
   * 用户 2027-01-01 方案④「城市切换时保留当前筛选标签」：切城市不重置它。 */
  var poolFilter = "all";
  /* 上次校验时的草稿指纹：草稿一动（touch）就作废，点「应用到游戏」会重新校验。 */
  var lastCheck = null;

  /* ---------- 「你动过哪些字段」的记录 ----------
   * 用户 m00305：「我保存后，你要校验再应用」；m00340：「顺便地图编辑器也改成这样」。
   *
   * 为什么必须有这个：草稿是整条 spot 的快照。11-14 存下的草稿里带着
   * kind / actionLabel / desc / own 这些**这个编辑器根本没有输入框**的字段，
   * 而源码在 11-16/11-17 后来改过它们。只比「草稿 vs 源码」根本分不清
   * 哪处是你改的、哪处是源码自己改的，硬写回会把源码改动盖回旧值（实测误伤 20 多处）。
   *
   * 所以这里逐字段打点：{ "城id/点id": ["label", "minutes", ...] }。
   * 校验器（scripts/apply-map.mjs）只写这里面列出的字段，别的全不听草稿的。
   *
   * touched 会跟着草稿一起存到服务器，重新加载后接着用 —— 不是一次性的。 */
  var touched = {};
  /* 载入时算出的「草稿和源码不一样、但还没被认领」的字段（见 uiDiffs）。
   * 点「认领」按钮才写进 touched。 */
  var LEGACY = [];
  /* 载入那一刻源码长什么样（来自 /api/map-baseline）。
   * 只用来在校验报告里提示「你保存之后源码也动过这个字段」，不参与决定写不写。 */
  var BASELINE = {};
  /* 老草稿（11-14 那份）保存**当时**源码的样子（来自 /api/map-legacy）。
   * 只给「认领旧草稿」用：三方比对之后才能说清哪处差异是你改的、
   * 哪处是源码后来自己变的。没有它就只能瞎猜，会把源码改动盖回旧值。 */
  var LEGACYBASE = {};

  function markAt(k, keys) {
    if (!k) return;
    var cur = touched[k] || (touched[k] = []);
    (keys || []).forEach(function (x) {
      if (cur.indexOf(x) < 0) cur.push(x);
    });
  }
  function mark(s, keys) {
    if (!s || !s.id) return;
    markAt(cityId + "/" + s.id, keys);
  }

  /* 属性分组 —— 用户 m02458 第 2 条「属性按照排列分组，属性（冰火水元素暗光类）/
   * 生物类（鱼兽龙果草）/ 素材类（毛肉矿骨）类似这样，你可以分类我看下」。
   * 39 个标签每个只落一组，不重不漏。
   * 用户 m02656「硫和甜分类错了」：硫磺是矿物（不是元素）、甜是风味（不是植物），
   * 所以硫移到矿物组，甜单独成「风味」组。 */
  /* 地形（单选）—— 用户 m05364 让加的 13 种地形，用户 m06176「额外配置的地带你没加」：
   * 第一行那个下拉太隐蔽，这里也摆成一组胶囊，点一下就换地形，和下拉双向同步。 */
  var TERRAIN_LIST = [
    { id: "forest", label: "森林" },
    { id: "field", label: "田野" },
    { id: "mountain", label: "山地" },
    { id: "cliff", label: "悬崖" },
    { id: "cave", label: "洞穴" },
    { id: "mine", label: "矿洞" },
    { id: "ruins", label: "遗迹" },
    { id: "dungeon", label: "地下城" },
    { id: "lake", label: "湖泊" },
    { id: "river", label: "河流" },
    { id: "spring", label: "泉眼" },
    { id: "marsh", label: "沼泽" },
    { id: "sea", label: "海洋" },
  ];

  /* ---------- 等级 → 阶位 / 危险 / 时长 / 轮次（用户 m03259 第 3 条） ----------
   * 原话：「1-6阶改成填等级 Lv.1-100 你根据等级自动算是几阶，难度是多少，
   * 时长多少，战斗多少轮（你可以设计一套模板，额外加一点随机量），是否有boss我手动选」。
   *
   * 所以阶位不再直接选，改成填等级，其余三项按这套模板算出来（只读展示）。
   * 「额外加一点随机量」用**按点 id 的稳定散列**做抖动，不是每次渲染都 Math.random ——
   * 否则同一份草稿每刷一次数值都在变，保存下来的到底是哪一版说不清。
   */
  // 20 级一档，和核心 `levels.mjs` 的 tierOfLevel 同口径（用户 m04007「19级还是一阶吧，
  // 20才是二阶」）：1~19→1、20~39→2、40~59→3、60~79→4、80~99→5、100→6。
  // 原来写的是 [15,30,48,66,84,100]（按点数分布拍的），19 级被算成二阶、还会把三阶怪放进窗口。
  var LEVEL_TIER_EDGES = [19, 39, 59, 79, 99, 100];
  // 每阶轮次模板（现状实测：T1=1、T2=1~2、T3=3、T4=4、T5=4、T6=5）
  var BATTLES_BY_TIER = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 4, 6: 5 };

  function clampLevel(v) {
    var n = Math.round(Number(v));
    if (!isFinite(n)) return 1;
    return Math.max(1, Math.min(100, n));
  }
  function tierOfLevel(lv) {
    var n = clampLevel(lv);
    for (var i = 0; i < LEVEL_TIER_EDGES.length; i += 1) {
      if (n <= LEVEL_TIER_EDGES[i]) return i + 1;
    }
    return 6;
  }
  /* 老数据只有 tier 没有 level：显示时取该阶中点，仅作输入框初值。
   * 他不改等级就不会回写 —— 现有 danger/时长/轮次一个都不动。 */
  function levelOfTier(tier) {
    var t = Math.max(1, Math.min(6, Number(tier) || 1));
    var lo = t === 1 ? 1 : LEVEL_TIER_EDGES[t - 2] + 1;
    return Math.round((lo + LEVEL_TIER_EDGES[t - 1]) / 2);
  }
  /* 稳定抖动：同一个点每次算同一串数，不同点之间有差异 */
  function jitterOf(id, salt) {
    var s = String(id || "") + "|" + salt;
    var h = 2166136261;
    for (var i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return ((h >>> 0) % 1000) / 1000;
  }
  /* 一套模板：等级 → { tier, danger, minutes:[min,max], battles }
   *  - 危险：100×(lv/100)^0.9 起步，抖动 ±4，夹在 2~100（对得上现状 T6=96~100）
   *  - 时长：底 15 分钟 + 每级 1.45，跨度 12 + 每级 0.4（对得上 T6 的 140~200）
   *  - 轮次：按阶查表；二阶多数 1 场、少数 2 场（跟现状 T2 的 1~2 一致）
   */
  function templateOfLevel(lv, id) {
    var n = clampLevel(lv);
    var tier = tierOfLevel(n);
    var j1 = jitterOf(id, "danger");
    var j2 = jitterOf(id, "min");
    var j3 = jitterOf(id, "battles");
    var danger = Math.round(100 * Math.pow(n / 100, 0.9) + (j1 - 0.5) * 8);
    danger = Math.max(2, Math.min(100, danger));
    var base = Math.max(5, Math.round(15 + n * 1.45 + (j2 - 0.5) * 6));
    var span = Math.round(12 + n * 0.4 + j2 * 4);
    var battles = BATTLES_BY_TIER[tier] || 1;
    if (tier === 2 && j3 > 0.6) battles = 1;
    return { tier: tier, danger: danger, minutes: [base, base + span], battles: battles };
  }
  /* 该点当前的等级（草稿里有就用，没有就按阶位中点推） */
  function levelOfSpot(s) {
    if (!s) return 1;
    if (s.level != null && s.level !== "") return clampLevel(s.level);
    return levelOfTier(s.tier);
  }

  /* 素材类型那排的显示分组（2026-11-29 用户 m04146「把相同类型的放到一起，比如图2
   * 红框属于一类植物的，蓝色是动物类素材排序也放到一起」）。
   * 源头 `core/taxonomy.mjs` 的 MATERIAL_KINDS 是按「最早加的先后」排的，27 类里植物、
   * 动物、矿物是岔开的；这里只改**编辑器里的显示顺序**，词表本身一个字没动。
   * 同一条指令的前半句是「旧版的属性都移除」——原来那六组掉落标签（元素/生物/植物/
   * 矿物/造物/风味）整块删了，地形那排挪进 #taxFilters 第一排。 */
  var KIND_GROUPS = [
    { name: "植物", kinds: ["木", "草", "叶", "果", "菌", "种", "花"] },
    { name: "动物", kinds: ["鱼", "肉", "羽", "壳", "骨", "皮", "角", "蛋", "爪", "毛", "鳞", "丝"] },
    { name: "矿物", kinds: ["砂石", "矿石", "金属", "盐", "晶体", "宝石"] },
    { name: "液体", kinds: ["液体"] },
    { name: "其他", kinds: ["其他"] },
  ];
  /* 词表里有、分组里没列的一律补在末尾，不会漏项 */
  function groupedKinds(list) {
    var out = [];
    KIND_GROUPS.forEach(function (g) {
      g.kinds.forEach(function (k) {
        if (list.indexOf(k) >= 0) out.push(k);
      });
    });
    list.forEach(function (k) {
      if (out.indexOf(k) < 0) out.push(k);
    });
    return out;
  }
  function kindGroupOf(k) {
    for (var i = 0; i < KIND_GROUPS.length; i += 1) if (KIND_GROUPS[i].kinds.indexOf(k) >= 0) return i;
    return KIND_GROUPS.length;
  }

  var TERRAIN_LABEL = {};
  TERRAIN_LIST.forEach(function (t) {
    TERRAIN_LABEL[t.id] = t.label;
  });

  /* 2026-11-18 用户 m04420 第 2 条：「编辑器的属性类型你还没有换成最新的那些 元素属性，
   * 怪物类型，素材类型，扩展类型，地形那几个新改的」。
   * 地形那排一直是最新的 13 种；这次补的是另外四个维度 —— 元素 / 素材类型 / 扩展 / 怪物族。
   * 词表从 /map-editor-data.json 的 taxonomy 读（源头 game/src/core/taxonomy.mjs），
   * 不再在编辑器里抄一份（抄的那份就是旧「元素/生物/植物/矿物/造物/风味」六大类的来源）。
   * 这里的勾选**只筛预览**，不改采集点的 env/own —— 掉落的玩法真源仍是那 40 个标签。 */
  /* 地形那排要画在 #taxFilters 里（用户 m04146「把地形移上去」），但它改的是
   * **当前选中点**的 terrain，所以这里记一份当前点；没选中点时那一排不画。 */
  var CURRENT_SPOT = null;
  var TERRAIN_DEFAULTS_CACHE = {};

  function taxData() {
    return (DATA && DATA.taxonomy) || null;
  }

  /* 勾选数组与点字段的一一对应（直接存在点 s 上：跟点走、随草稿存服务器、写回 places.mjs） */
  var GROUP_FIELD = { elements: "wantElements", kinds: "wantKinds", exts: "wantExts", families: "wantFamilies" };
  function selArr(s, group) {
    var key = GROUP_FIELD[group];
    if (!s[key] || !Array.isArray(s[key])) s[key] = [];
    return s[key];
  }
  function spotCustomOn(s) {
    if (!s) return false;
    return ["wantElements", "wantKinds", "wantExts", "wantFamilies"].some(function (k) { return Array.isArray(s[k]) && s[k].length > 0; });
  }
  function afterSelectionChange(s) {
    mark(s, ["wantElements", "wantKinds", "wantExts", "wantFamilies"]);
    touch();
    renderTaxFilters();
    renderPreview();
    renderList();
  }

  function taxPill(group, value, on, s) {
    var b = el("button", on ? "on" : "");
    b.dataset.taxGroup = group;
    b.dataset.taxValue = value;
    b.append(document.createTextNode(value));
    b.onclick = function () {
      var arr = selArr(s, group);
      var i = arr.indexOf(value);
      if (i >= 0) arr.splice(i, 1);
      else arr.push(value);
      afterSelectionChange(s);
    };
    return b;
  }

  function applyTerrainDefaults(s, terrainKey, forceAll) {
    var def = (TERRAIN_DEFAULTS_CACHE && TERRAIN_DEFAULTS_CACHE[terrainKey]) || (DATA.taxonomy && DATA.taxonomy.terrainDefaults && DATA.taxonomy.terrainDefaults[terrainKey]);
    if (!def) return false;
    s.terrain = terrainKey;
    // 切换地形时：把该地形推荐的 元素/类型/扩展/怪物族 填进勾选（用户可接着增删细调）
    // 若用户原本已有其它勾选：追加并集（不清掉他之前手加的，方便细调），并提供「按地形重置勾选」按钮一键覆盖
    if (forceAll) {
      s.wantElements = (def.elements || []).slice();
      s.wantKinds = (def.kinds || []).slice();
      s.wantExts = (def.exts || []).slice();
      s.wantFamilies = (def.families || []).slice();
    } else {
      for (var g of ["elements", "kinds", "exts", "families"]) {
        var arr = selArr(s, g);
        (def[g] || []).forEach(function (v) { if (arr.indexOf(v) < 0) arr.push(v); });
      }
    }
    // 同步建议 env 标签（点已改属性池，让 env 反映地形倾向）
    if (forceAll && Array.isArray(def.env)) s.env = def.env.slice();
    mark(s, ["terrain", "wantElements", "wantKinds", "wantExts", "wantFamilies"]);
    if (forceAll) mark(s, ["env"]);
    return true;
  }

  function renderTaxFilters() {
    var box = $("taxFilters");
    if (!box) return;
    box.textContent = "";

    var s = CURRENT_SPOT;
    if (s) {
      var terrRow = el("div", "tagGroup");
      terrRow.append(el("b", "", "地形"));
      var terrPills = el("div", "tagPills");
      TERRAIN_LIST.forEach(function (t) {
        var on = (s.terrain || "forest") === t.id;
        var b = el("button", on ? "on" : "");
        b.dataset.terrain = t.id;
        b.title = "点一下切换地形，并自动并入该地形推荐的素材类型、元素与怪物族（可在下面继续增删）";
        b.append(document.createTextNode(t.label));
        b.onclick = function () {
          applyTerrainDefaults(s, t.id, false);
          mark(s, ["own"]);
          afterSelectionChange(s);
          renderForm();
        };
        terrPills.append(b);
      });
      terrRow.append(terrPills);
      box.append(terrRow);

      // 操作按钮行：按地形一键重配 / 清空勾选恢复默认池
      var actRow = el("div", "tagGroup");
      actRow.append(el("b", "", "快捷"));
      var actPills = el("div", "tagPills");
      var resetBtn = el("button", "");
      resetBtn.dataset.act = "applyTerrainReset";
      resetBtn.textContent = "按「" + terrainLabel(s.terrain) + "」重置勾选";
      resetBtn.title = "用该地形推荐的默认勾选覆盖当前勾选（覆盖后可继续增删）";
      resetBtn.onclick = function () {
        if (!confirm("用「" + terrainLabel(s.terrain) + "」地形的推荐勾选覆盖当前已勾的选项？")) return;
        applyTerrainDefaults(s, s.terrain || "forest", true);
        afterSelectionChange(s);
        renderForm();
      };
      var clearBtn = el("button", "");
      clearBtn.dataset.act = "clearCustom";
      clearBtn.textContent = "清空勾选（恢复原怪池）";
      clearBtn.title = "不勾任何属性时，该采集点恢复游戏里原本的默认怪物与素材（方案①不影响没勾过的点）";
      clearBtn.onclick = function () {
        if (!confirm("清空这个点的全部勾选，恢复游戏原本的默认怪池？")) return;
        s.wantElements = [];
        s.wantKinds = [];
        s.wantExts = [];
        s.wantFamilies = [];
        mark(s, ["wantElements", "wantKinds", "wantExts", "wantFamilies", "own"]);
        afterSelectionChange(s);
      };
      actPills.append(resetBtn, clearBtn);
      actRow.append(actPills);
      box.append(actRow);
    }

    var t = taxData();
    if (!t) {
      box.append(el("div", "hint", "这份 map-editor-data.json 还没有分类词表，重跑一次 game/_p_editorData2.mjs。"));
      return;
    }
    if (!s) return;
    var rows = [
      ["元素", "elements", t.elements || []],
      ["素材类型", "kinds", t.kinds || []],
      ["扩展", "exts", t.exts || []],
      ["怪物类型", "families", t.monsterFamilies || []],
    ];
    rows.forEach(function (r) {
      var row = el("div", "tagGroup");
      row.append(el("b", "", r[0]));
      var pills = el("div", "tagPills");
      var arr = selArr(s, r[1]);
      if (r[1] === "kinds") {
        var last = -1;
        groupedKinds(r[2]).forEach(function (v) {
          var gi = kindGroupOf(v);
          if (last >= 0 && gi !== last) pills.append(el("span", "taxSep"));
          last = gi;
          pills.append(taxPill(r[1], v, arr.indexOf(v) >= 0, s));
        });
      } else {
        r[2].forEach(function (v) {
          pills.append(taxPill(r[1], v, arr.indexOf(v) >= 0, s));
        });
      }
      row.append(pills);
      box.append(row);
    });
    var sum = el("div", "hint");
    var onCount = (s.wantElements || []).length + (s.wantKinds || []).length + (s.wantExts || []).length + (s.wantFamilies || []).length;
    sum.append(document.createTextNode(
      onCount
        ? "当前点已勾 " + onCount + " 项（全 OR：命中任一即出，没有就放空；保存并让我「应用地图」后写回游戏）"
        : "当前点未勾属性 → 沿用游戏原本的默认怪池与掉落（勾任意项即启用自定义属性池）"
    ));
    box.append(sum);
  }

  function terrainLabel(id) {
    return TERRAIN_LABEL[id] || TERRAIN_LABEL.forest;
  }

  function $(id) {
    return document.getElementById(id);
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function round(v) {
    return Math.round(v * 10) / 10;
  }

  /* ---------- 数据索引 ---------- */
  var MAT_BY_ID = {};
  var MAT_BY_TIER = {};
  var TIER_COUNT = {};
  var TAG_COUNT = {}; // tier -> { tag: n }
  var TIER_RANGE = [1, 2, 3, 4];

  function index() {
    DATA.materials.forEach(function (m) {
      MAT_BY_ID[m.id] = m;
      (MAT_BY_TIER[m.tier] || (MAT_BY_TIER[m.tier] = [])).push(m);
      TIER_COUNT[m.tier] = (TIER_COUNT[m.tier] || 0) + 1;
      var c = TAG_COUNT[m.tier] || (TAG_COUNT[m.tier] = {});
      (m.tags || []).forEach(function (t) {
        c[t] = (c[t] || 0) + 1;
      });
    });
  }
  function matInfo(id) {
    return MAT_BY_ID[id] || null;
  }

  /* ---------- 掉落推导（照抄后端 alchemy.mjs 的 placePool） ----------
   * 只有跟游戏里同一套算法，预览才对得上真实掉落。
   */
  function tagWeight(tier, tag) {
    var total = TIER_COUNT[tier] || 1;
    var n = (TAG_COUNT[tier] || {})[tag] || 1;
    return Math.log(1 + total / n);
  }

  /* 按选中的属性挑本阶素材 —— 命中越多、标签越稀有的越靠前。 */
  function ownList(spot) {
    var tags = spot.env || [];
    var t = Number(spot.tier) || 1;
    var pool = MAT_BY_TIER[t] || [];
    var prior = {};
    (spot.own || []).forEach(function (o) {
      if (Array.isArray(o)) prior[o[0]] = o[1];
      else if (o && o.id) prior[o.id] = o.weight;
    });
    var scored = [];
    pool.forEach(function (m) {
      var score = 0;
      var hits = 0;
      (m.tags || []).forEach(function (tg) {
        if (tags.indexOf(tg) < 0) return;
        score += tagWeight(t, tg) * 3;
        hits++;
      });
      if (!hits) return;
      // 命中数加成：同时「海+盐」的潮汐盐要压过只命中「甜」的橙子
      scored.push({ m: m, score: score * (1 + 0.5 * (hits - 1)) + (prior[m.id] || 0) * 0.5 + m.value / 100 });
    });
    scored.sort(function (a, b) {
      return b.score - a.score;
    });
    var top = scored.slice(0, Math.max(3, Math.min(10, scored.length)));
    var max = top.length ? top[0].score : 1;
    return top.map(function (s) {
      return {
        id: s.m.id,
        label: s.m.label,
        tier: s.m.tier,
        weight: Math.max(1, Math.round((s.score / max) * 9)),
      };
    });
  }

  /* 低阶：拿本阶那批素材的标签画像去低阶池里找相似的（后端 placePool 同款）。 */
  function lowList(spot, own) {
    var t = Number(spot.tier) || 1;
    var out = {};
    if (t < 2) return out;
    var profile = {};
    own.forEach(function (o) {
      var m = matInfo(o.id);
      if (!m) return;
      (m.tags || []).forEach(function (tg) {
        profile[tg] = (profile[tg] || 0) + 1;
      });
    });
    for (var low = 1; low < t; low++) {
      var pool = MAT_BY_TIER[low] || [];
      if (!pool.length) continue;
      var scored = [];
      pool.forEach(function (m) {
        var score = 0;
        (m.tags || []).forEach(function (tg) {
          var n = profile[tg];
          if (!n) return;
          score += Math.log(1 + n) * tagWeight(low, tg);
        });
        if (score > 0) scored.push({ m: m, score: score });
      });
      scored.sort(function (a, b) {
        return b.score - a.score;
      });
      var keep = scored.slice(0, Math.max(3, Math.min(14, scored.length)));
      var max = keep.length ? keep[0].score : 1;
      if (!keep.length) continue;
      out[low] = keep.map(function (s) {
        return {
          id: s.m.id,
          label: s.m.label,
          tier: low,
          weight: Math.max(1, Math.round((s.score / max) * 8)),
        };
      });
    }
    return out;
  }

  /* 怪物 —— 必须和游戏里 combat.mjs 的 poolFor 一模一样，否则编辑器上看到的和真打到的不是一回事。
   * 顺序：①出没地表写了本点、属性命中 ≥2  ②写了本点、命中 1
   *       ③没写本点但命中 ≥2（最多补 2 只）  ④命中 1 的补满
   * 阶位窗口：一阶点最多碰二阶，其余上下各一阶。
   */

  /* 地形 → 该地形能出现的环境标签（用户 m05364：雪山上不能刷出低地哥布林）。
   * 怪只要有任意一个标签命中地形标签，就算「这一带的」；一个都不命中就剔掉。
   * 地形是硬约束 —— 比属性命中优先，先按地形筛一遍再走后面的匹配。 */
  var TERRAIN_TAGS = {
    forest: ["木", "菌", "草", "果", "羽", "树脂", "药", "花", "谷", "皮"],
    field: ["谷", "草", "花", "土", "甜", "蛋", "毛"],
    mountain: ["冰", "石", "矿", "风", "晶", "骨", "毛", "硫", "龙"],
    cliff: ["石", "矿", "风", "盐", "羽", "晶", "硫", "骨"],
    cave: ["矿", "菌", "酸", "石", "灵"],
    mine: ["矿", "石", "机", "火", "晶", "硫"],
    ruins: ["石", "灵", "光", "骨", "魔", "机"],
    dungeon: ["魔", "灵", "火", "矿", "星辉", "骨"],
    lake: ["水", "鱼", "珍珠", "灵", "菌", "草"],
    river: ["水", "鱼", "草", "石"],
    spring: ["水", "魔", "灵", "鱼", "冰"],
    marsh: ["水", "草", "菌", "魔", "骨"],
    sea: ["海", "水", "鱼", "盐", "风", "珍珠", "星"],
  };
  function terrainOK(e, terrain) {
    // 首选：这只怪现在实际出没的地点都是哪些地形（构建数据时由 ENEMIES 的出没地反查好的）。
    // 冰霜哥布林只写在雪山点上 ⇒ terrains = ["mountain","spring"]，放到海边就会被剔掉。
    // 这样「雪山上不出现低地哥布林」是照现状推出来的，不是我拍脑袋给每种地形配一串标签。
    if (e.terrains && e.terrains.length) return e.terrains.indexOf(terrain) >= 0;
    // 兜底：老数据没有 terrains 时按原生属性猜
    var allow = TERRAIN_TAGS[terrain];
    if (!allow || !allow.length) return true;
    var env = (e.env || []).length ? e.env : (e.tags || []).map(function (t) { return t.tag || t; });
    return env.some(function (tag) {
      return allow.indexOf(tag) >= 0;
    });
  }

  /* 用户 m03944：「元素针对怪物的元素属性也是一样的」—— 怪物表里没有 elements 字段，
   * 只有 tags（草/菌/木/魔/光/火/冰/风/星/海…）。这里把能对上 11 元素词表的标签映射过去，
   * 一个都对不上的（兽/石/机/草…）算「无元素」，勾了元素也照样留着 —— 和素材那条同一条规则。 */
  var TAG_ELEMENT = {
    火: "烈焰",
    冰: "冰霜",
    风: "风暴",
    光: "神圣",
    魔: "奥术",
    灵: "灵魂",
    星: "星辰",
    星辉: "星辰",
    海: "海洋",
    水: "海洋",
    龙: "巨龙",
    暗: "暗影",
    暗影: "暗影",
    空间: "空间",
    虚空: "空间",
  };
  function foeElements(e) {
    var out = [];
    (e.tags || []).forEach(function (t) {
      var k = typeof t === "string" ? t : t.tag;
      var els = TAG_ELEMENT[k];
      if (els && out.indexOf(els) < 0) out.push(els);
    });
    return out;
  }

  function foeList(spot) {
    var tags = spot.env || [];
    var tier = Math.max(1, Math.min(6, Number(spot.tier) || 1));
    var hits = function (e) {
      return (e.tags || []).filter(function (t) {
        return tags.indexOf(t.tag) >= 0;
      }).length;
    };
    var inWindow = function (e) {
      var et = e.tier || 1;
      if (tier === 1) return et <= 2;
      return Math.abs(et - tier) <= 1;
    };
    var terrain = spot.terrain || "forest";
    // 2026-11-17 与 combat.mjs 的 poolFor 对齐：
    //   · listed（作者亲手写进这张表的）—— 地形只当排序偏好，命中了排前面，但不清掉；
    //   · 补足用的那批 —— 按地形硬筛，筛不够再退回全体（绝不留空池）。
    // 这样编辑器预览和游戏里真正抽到的怪是同一套规则，不会「预览说没有、出门就遇上」。
    var tOK = function (e) {
      return terrainOK(e, terrain) ? 1 : 0;
    };
    var win = (DATA.enemies || []).filter(inWindow);
    var fit = win.filter(function (e) {
      return tOK(e) === 1;
    });
    var near = fit.length >= 3 ? fit : win;
    var listed = win.filter(function (e) {
      return (e.places || []).indexOf(spot.id) >= 0;
    });
    var out = [];
    var add = function (e) {
      if (e && out.indexOf(e) < 0 && out.length < 4) out.push(e);
    };
    var byHits = function (a, b) {
      return tOK(b) - tOK(a) || hits(b) - hits(a) || Math.abs((a.tier || 1) - tier) - Math.abs((b.tier || 1) - tier);
    };
    listed
      .filter(function (e) {
        return hits(e) >= 2;
      })
      .sort(byHits)
      .forEach(add);
    listed
      .filter(function (e) {
        return hits(e) === 1;
      })
      .sort(byHits)
      .forEach(add);
    var extra = 0;
    if (out.length < 3) {
      near
        .filter(function (e) {
          return hits(e) >= 2 && out.indexOf(e) < 0;
        })
        .sort(byHits)
        .forEach(function (e) {
          if (out.length < 3 && extra < 2) {
            add(e);
            extra++;
          }
        });
    }
    if (out.length < 3) {
      near
        .filter(function (e) {
          return hits(e) === 1 && out.indexOf(e) < 0;
        })
        .sort(byHits)
        .forEach(function (e) {
          if (out.length < 3) add(e);
        });
    }
    // 与 combat.mjs 第 ⑤ 步一致：不足 3 只就按 byHits 补满，不留残池。
    if (out.length < 3) {
      near
        .filter(function (e) {
          return out.indexOf(e) < 0;
        })
        .sort(byHits)
        .forEach(function (e) {
          if (out.length < 3) add(e);
        });
    }
    if (!out.length) win.slice(0, 3).forEach(add);
    return out;
  }

  /* ---------- 区域 / 城市 / 列表 ---------- */
  /* 2026-12-26 用户：「编辑器这部分加一个区域切换不然城市太多了堆在一起，城区和城外编辑器都加上」
     21 座城挤在一个列表里 —— 左栏先按「城属于哪个区域」分一组（城图里叫王国：托里斯汀王国 /
     马纳利亚 / 浮空群岛，来自 city.mjs 的 kingdom），点区域后只列这一国的城。 */
  var regionName = null; // 当前选中的区域名；null = 还没手动选，跟随当前城所在区域
  function regionOfCity(c) {
    return c.kingdom || "其他";
  }
  function regions() {
    var out = [];
    cities().forEach(function (c) {
      var r = regionOfCity(c);
      if (out.indexOf(r) < 0) out.push(r);
    });
    return out;
  }
  function curRegion() {
    if (regionName && regions().indexOf(regionName) >= 0) return regionName;
    var cur = curCity();
    regionName = cur ? regionOfCity(cur) : regions()[0] || null;
    return regionName;
  }
  function citiesInRegion() {
    var r = curRegion();
    return cities().filter(function (c) {
      return regionOfCity(c) === r;
    });
  }
  function renderRegions() {
    var box = $("regions");
    if (!box) return;
    box.textContent = "";
    var cur = curRegion();
    regions().forEach(function (r) {
      var n = cities().filter(function (c) {
        return regionOfCity(c) === r;
      }).length;
      var b = el("button", r === cur ? "on" : "", r + " · " + n);
      b.type = "button";
      b.dataset.region = r;
      b.title = "只看「" + r + "」的 " + n + " 座城";
      b.onclick = function () {
        if (r === curRegion()) return;
        regionName = r;
        var list = citiesInRegion();
        // 切区域后直接落到这个区域的第一座城（该区域原来选中的城优先）
        var keep = list.filter(function (c) {
          return c.id === cityId;
        })[0];
        cityId = (keep || list[0] || { id: cityId }).id;
        selected = null;
        renderRegions();
        renderCities();
        renderPoolFilter();
        renderList();
        renderMap();
        renderForm();
      };
      box.append(b);
    });
  }
  function cities() {
    return DATA.cities;
  }
  function curCity() {
    return cities().filter(function (c) {
      return c.id === cityId;
    })[0];
  }
  function spots() {
    if (!draft[cityId]) {
      draft[cityId] = JSON.parse(JSON.stringify(curCity().spots || []));
    }
    return draft[cityId];
  }
  function curSpot() {
    return spots().filter(function (s) {
      return s.id === selected;
    })[0];
  }
  function touch() {
    dirty = true;
    lastCheck = null;
    renderStatus();
  }

  function renderCities() {
    var box = $("cities");
    box.textContent = "";
    citiesInRegion().forEach(function (c) {
      var b = el("button", c.id === cityId ? "on" : "", c.label);
      b.dataset.city = c.id;
      b.onclick = function () {
        cityId = c.id;
        selected = null;
        renderRegions();
        renderCities();
        renderPoolFilter();
        renderList();
        renderMap();
        renderForm();
      };
      box.append(b);
    });
  }

  function renderList() {
    renderPoolFilter();
    var box = $("spotList");
    box.textContent = "";
    spots().forEach(function (s) {
      var custom = spotCustomOn(s) || s.customPool === true;
      if (poolFilter === "custom" && !custom) return;
      if (poolFilter === "default" && custom) return;
      var row = el("div", "spot-row" + (s.id === selected ? " on" : ""));
      row.dataset.spot = s.id;
      /* 列表里显示「Lv.N」而不是「TN」：等级是现在唯一的手填值，阶位由它算出来（m03259） */
      var lvShown = s.level != null ? clampLevel(s.level) : levelOfTier(s.tier || 1);
      row.append(
        el("span", "nm", s.label || s.id),
        el("span", "poolTag " + (custom ? "custom" : "def"), custom ? "自定义池" : "默认池"),
        el("span", "tier", "Lv." + lvShown),
      );
      row.onclick = function () {
        selected = s.id;
        renderList();
        renderMap();
        renderForm();
      };
      box.append(row);
    });
  }

  function renderPoolFilter() {
    var box = $("poolFilter");
    if (!box) return;
    box.textContent = "";
    var list = spots();
    var nCustom = list.filter(function (s) {
      return spotCustomOn(s) || s.customPool === true;
    }).length;
    [
      ["all", "全部", list.length],
      ["custom", "自定义池", nCustom],
      ["default", "默认池", list.length - nCustom],
    ].forEach(function (t) {
      var b = el("button", poolFilter === t[0] ? "on" : "");
      b.type = "button";
      b.dataset.poolFilter = t[0];
      b.append(document.createTextNode(t[1]), el("span", "n", String(t[2])));
      b.title = t[0] === "all" ? "显示全部点位" : t[0] === "custom" ? "只看开了自定义属性池（勾了 want*）的点" : "只看沿用游戏原本怪池的点";
      b.onclick = function () {
        poolFilter = t[0];
        renderList();
      };
      box.append(b);
    });
  }

  /* ---------- 地图 ---------- */
  function renderMap() {
    var c = curCity();
    var art = $("art");
    if (art.dataset.city !== c.id) {
      art.src = c.image;
      art.dataset.city = c.id;
    }
    var wrap = $("mapwrap");
    Array.prototype.forEach.call(wrap.querySelectorAll(".pin"), function (p) {
      p.remove();
    });
    spots().forEach(function (s) {
      var pin = el("div", "pin" + (s.id === selected ? " on" : "") + (s.x > 82 ? " flip" : ""));
      pin.dataset.spot = s.id;
      pin.style.left = s.x + "%";
      pin.style.top = s.y + "%";
      pin.append(el("span", "tag", s.label || s.id));
      wrap.append(pin);
    });
  }

  function bindMap() {
    var wrap = $("mapwrap");
    wrap.addEventListener("pointerdown", function (e) {
      var pin = e.target.closest(".pin");
      var rect = wrap.getBoundingClientRect();
      if (pin) {
        selected = pin.dataset.spot;
        drag = { id: selected, rect: rect };
        renderList();
        renderForm();
      } else if (e.target === $("art")) {
        var x = ((e.clientX - rect.left) / rect.width) * 100;
        var y = ((e.clientY - rect.top) / rect.height) * 100;
        addSpot(round(x), round(y));
        return;
      } else {
        return;
      }
      renderMap();
      wrap.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    wrap.addEventListener("pointermove", function (e) {
      if (!drag) return;
      var s = spots().filter(function (x) {
        return x.id === drag.id;
      })[0];
      if (!s) return;
      var r = drag.rect;
      s.x = round(((e.clientX - r.left) / r.width) * 100);
      s.y = round(((e.clientY - r.top) / r.height) * 100);
      mark(s, ["xy"]);
      var pin = wrap.querySelector('.pin[data-spot="' + s.id + '"]');
      if (pin) {
        pin.style.left = s.x + "%";
        pin.style.top = s.y + "%";
        pin.classList.toggle("flip", s.x > 82);
      }
      $("fX").value = s.x;
      $("fY").value = s.y;
      touch();
    });
    wrap.addEventListener("pointerup", function () {
      drag = null;
    });
    wrap.addEventListener("pointercancel", function () {
      drag = null;
    });
  }

  function addSpot(x, y) {
    var list = spots();
    var n = 1;
    var id;
    do {
      id = "spot" + n++;
    } while (
      list.some(function (s) {
        return s.id === id;
      })
    );
    var spot = {
      id: id,
      label: "新采集点 " + (list.length + 1),
      x: x,
      y: y,
      tier: 1,
      env: [],
      own: [],
      wantElements: [],
      wantKinds: [],
      wantExts: [],
      wantFamilies: [],
      danger: 10,
      safe: false,
      minutes: [20, 35],
      kind: "field",
      actionLabel: "采集",
      desc: "",
    };
    list.push(spot);
    selected = id;
    touch();
    renderList();
    renderMap();
    renderForm();
  }

  /* ---------- 表单 ---------- */
  function renderForm() {
    var s = curSpot();
    var f = $("form");
    if (!s) {
      f.style.opacity = "0.5";
      ["fLabel", "fId", "fX", "fY", "fDanger", "fMin", "fMax", "fBattles", "fLevel"].forEach(function (k) {
        if ($(k)) $(k).value = "";
      });
      if ($("fTierLabel")) $("fTierLabel").textContent = "—";
      if ($("fBoss")) $("fBoss").checked = false;
      CURRENT_SPOT = null;
      if ($("tags")) $("tags").textContent = "";
      renderTaxFilters();
      $("pvOwn").textContent = "";
      $("pvLow").textContent = "";
      $("pvFoe").textContent = "";
      $("pvNote").textContent = "先点左侧一个采集点，或在图上空白处点一下新建。";
      renderStatus();
      return;
    }
    f.style.opacity = "1";
    $("fLabel").value = s.label || "";
    $("fId").value = s.id || "";
    $("fX").value = s.x;
    $("fY").value = s.y;
    /* 用户 m03259：阶位不再直接选，改成填等级 Lv.1~100，其余四项按模板算。
     * 老点没有 level 字段 → 用该阶中点当初值（只是显示，不改就不回写）。 */
    var lv = typeof levelOfSpot === "function" ? levelOfSpot(s) : levelOfTier(s.tier);
    if ($("fLevel")) $("fLevel").value = lv;
    /* 2026-12-01 用户 m02397：界面不再说「第几阶」，危险度/时长/轮次一律按这个等级推算。 */
    if ($("fTierLabel")) $("fTierLabel").textContent = "按 Lv." + lv + " 推算";
    /* 用户 m06434「这2个重复了」：第一行的「地形」下拉已删除，地形只留下面那排胶囊。
     * 这里不再回填下拉，改成由 renderTags() 里的胶囊自己点亮。 */
    if ($("fTerrain")) $("fTerrain").value = s.terrain || "forest";
    $("fDanger").value = s.danger != null ? s.danger : s.safe ? 5 : 20;
    $("fMin").value = (s.minutes || [20, 35])[0];
    $("fMax").value = (s.minutes || [20, 35])[1];
    /* 用户 m02603「地图编辑器要加上可以配置战斗轮次和是否有boss」
     * 用户 m03259 追加：轮次也按等级模板算，输入框转只读展示（boss 仍手动勾） */
    if ($("fBattles")) $("fBattles").value = s.battles != null ? s.battles : "";
    if ($("fBoss")) $("fBoss").checked = !!s.boss;

    renderTags(s);
    /* 2026-11-29 用户 m04146「把地形移上去」：地形那排现在由 renderTaxFilters 画在
     * 分类筛选的第一排，所以每次切点/换地形都要重画它。 */
    CURRENT_SPOT = s;
    renderTaxFilters();
    renderPreview();
    renderStatus();
  }

  /* 2026-11-29 用户 m04146「旧版的属性都移除」：这块原来画「地形」+ 六组掉落标签
   * （元素 / 生物 / 植物 / 矿物 / 造物 / 风味）。地形已挪进 #taxFilters 第一排
   * （见 renderTaxFilters），六组旧标签整块删掉、#tags 容器也从 html 里拿掉了，
   * 所以这里只留个空壳给旧调用点，避免别处还喊着 renderTags()。 */
  function renderTags() {}

  function normOwn(spot) {
    var raw = spot.own || [];
    if (!raw.length) return ownList(spot);
    return raw
      .map(function (o) {
        if (Array.isArray(o)) {
          var m = matInfo(o[0]);
          return m ? { id: m.id, label: m.label, tier: m.tier, weight: o[1] } : null;
        }
        return o && o.id ? o : null;
      })
      .filter(Boolean);
  }
  function packOwn(list) {
    return list.map(function (o) {
      return [o.id, o.weight];
    });
  }

  var PREVIEW_SEQ = 0;
  var PREVIEW_CACHE = {};
  var suggestedOwnCache = {};

  function renderPreview() {
    var s = curSpot();
    if (!s) return;

    var ul = $("pvOwn");
    var ul2 = $("pvLow");
    var ul3 = $("pvFoe");
    var pvAn = $("pvAnimal");
    var pvGaps = $("pvGaps");

    // 默认模式（该点未勾任何 want*）：保持原来的默认预览（完全不变）
    if (!spotCustomOn(s)) {
      ul.textContent = "";
      normOwn(s).forEach(function (o) {
        var li = el("li", "", o.label);
        li.append(el("i", "", " ×" + o.weight));
        ul.append(li);
      });
      ul2.textContent = "";
      var lows = lowList(s, normOwn(s));
      var tiers = Object.keys(lows).map(Number).sort(function (a, b) { return b - a; });
      if (!tiers.length) ul2.append(el("li", "muted", "一阶图只掉本阶"));
      tiers.forEach(function (t) {
        lows[t].slice(0, 8).forEach(function (x) { ul2.append(el("li", "", x.label + "（" + t + "阶）")); });
      });
      ul3.textContent = "";
      var f0 = foeList(s);
      f0.forEach(function (e) {
        var li = el("li", "", e.label + "（" + (e.tier || 1) + "阶" + (e.type ? "·" + e.type : "") + "）");
        ul3.append(li);
      });
      if (pvAn) { pvAn.textContent = ""; pvAn.append(el("li", "muted", "未启用自定义属性池")) }
      if (pvGaps) { pvGaps.textContent = ""; pvGaps.hidden = true; }
      $("pvNote").textContent = "当前未勾选属性：沿用游戏原本默认池。在上方勾任意「元素/素材类型/扩展/怪物类型」（或点地形带出默认），这里立即按真实游戏规则显示并写入配置。";
      return;
    }

    // 自定义模式：请求服务端真实求值（与 combat.mjs / alchemy.mjs 完全同一套代码）
    var seq = ++PREVIEW_SEQ;
    var key = s.id;
    var reqBody = JSON.stringify({ place: s });
    fetch("/api/map-preview", { method: "POST", headers: { "content-type": "application/json" }, body: reqBody })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (seq !== PREVIEW_SEQ || !res || !res.ok) return;
        var cur = curSpot();
        if (!cur || cur.id !== key) return;
        var ev = res.preview;
        // 把服务端算好的真实 own 和 env 写进草稿，确保保存后游戏就是预览里看到的
        cur.own = res.suggestedOwn || [];
        if (res.suggestedEnv && res.suggestedEnv.length) cur.env = res.suggestedEnv;
        suggestedOwnCache[cur.id] = cur.own;
        mark(cur, ["own", "env", "wantElements", "wantKinds", "wantExts", "wantFamilies"]);
        PREVIEW_CACHE[key] = ev;
        paintCustomPreview(ev);
      })
      .catch(function () {
        $("pvNote").textContent = "预览接口未连通（请确认 3203 核心已重启支持 /api/map-preview）。";
      });
  }

  function paintCustomPreview(ev) {
    var ul = $("pvOwn"), ul2 = $("pvLow"), ul3 = $("pvFoe"), pvAn = $("pvAnimal"), pvGaps = $("pvGaps");
    ul.textContent = "";
    if (!ev.own.length) ul.append(el("li", "muted", "（空）没有符合勾选的本阶采集素材"));
    ev.own.forEach(function (o) {
      var li = el("li", "", o.label + "（" + o.tier + "阶" + (o.kind ? "·" + o.kind : "") + "）");
      ul.append(li);
    });
    ul2.textContent = "";
    var lks = Object.keys(ev.lows || {}).map(Number).sort(function (a, b) { return b - a; });
    if (!lks.length) ul2.append(el("li", "muted", "无低阶补充"));
    lks.forEach(function (t) {
      var arr = ev.lows[t] || [];
      arr.slice(0, 8).forEach(function (x) { ul2.append(el("li", "", x.label + "（" + t + "阶）")); });
      if (arr.length > 8) ul2.append(el("li", "muted", "…另有 " + (arr.length - 8) + " 种"));
    });
    ul3.textContent = "";
    if (!ev.foes.length) ul3.append(el("li", "muted", "（空）没有匹配怪物 → 这里将不遇敌"));
    ev.foes.forEach(function (e) {
      var elTxt = (e.elements && e.elements.length) ? "·" + e.elements.join("/") : "";
      var li = el("li", "", e.label + "（" + e.tier + "阶·" + e.type + elTxt + "）");
      li.dataset.type = e.type;
      ul3.append(li);
    });
    if (pvAn) {
      pvAn.textContent = "";
      if (!ev.animalDrops.length) pvAn.append(el("li", "muted", "本点怪掉不出符合勾选的动物素材"));
      ev.animalDrops.forEach(function (d) {
        pvAn.append(el("li", "", d.label + "（" + d.tier + "阶·" + d.kind + " ← " + d.from.slice(0, 2).join("、") + "）"));
      });
    }
    if (pvGaps) {
      pvGaps.textContent = "";
      pvGaps.hidden = !ev.gaps.length && !ev.emptyWarning;
      if (ev.emptyWarning) {
        var w = el("div", "pvGapErr", "⚠ " + ev.emptyWarning);
        pvGaps.append(w);
      }
      ev.gaps.forEach(function (g) {
        var d = el("div", g.level === "error" ? "pvGapErr" : "pvGapWarn");
        d.textContent = (g.level === "error" ? "✖ 缺口：" : "▲ 注意：") + g.reason + "。建议：" + g.suggestion;
        pvGaps.append(d);
      });
    }
    $("pvNote").textContent = "自定义属性池生效中（全 OR、有就放、没有就放空）：本阶采集料 " + ev.own.length +
      " 种 · 怪池 " + ev.foes.length + " 只 · 动物料掉落 " + ev.animalDrops.length + " 种。保存草稿后跟我说「应用地图」即写入源码。";
  }

  function uniqueJoin(arr) {
    var seen = {};
    var out = [];
    (arr || []).forEach(function (x) {
      if (!x || seen[x]) return;
      seen[x] = 1;
      out.push(x);
    });
    return out.length ? out.join("、") : "（未分类）";
  }

  function renderStatus() {
    var s = curSpot();
    $("status").textContent =
      (curCity() ? curCity().label : "") +
      " · 共 " +
      spots().length +
      " 个采集点" +
      (s ? " ｜ 当前：" + (s.label || s.id) : "") +
      (dirty ? " ｜ 有未保存的改动" : "");
    $("status").className = dirty ? "dirty" : "";
  }

  function bindForm() {
    /* onText(id, fn, touchedKey)：改完顺带在 touched 里记一笔。
     * touchedKey 是校验器认的字段名，和它写源码时用的字段保持一致。 */
    function onText(id, fn, touchedKey) {
      if (!$(id)) return; /* 元素可能已被删（如 fTerrain），别让绑定直接抛错 */
      $(id).addEventListener("change", function () {
        var s = curSpot();
        if (!s) return;
        fn(s, $(id).value);
        mark(s, [touchedKey]);
        touch();
        if (id === "fLabel") renderList();
        renderMap();
        renderForm();
      });
    }
    onText("fLabel", function (s, v) {
      s.label = v.trim();
    }, "label");
    onText("fId", function (s, v) {
      var nv = v.trim().replace(/[^\w-]/g, "");
      if (!nv || nv === s.id) return;
      /* id 就是 touched 的键名，改名时把已记的记录一起挪过去，
       * 否则旧键会留成一条「谁都不认识」的孤儿记录。 */
      var oldKey = cityId + "/" + s.id;
      var newKey = cityId + "/" + nv;
      if (touched[oldKey]) {
        touched[newKey] = (touched[newKey] || []).concat(touched[oldKey]);
        delete touched[oldKey];
      }
      s.id = nv;
    }, "id");
    /* 用户 m03259：填等级 → 自动算阶位 / 危险 / 时长 / 战斗轮次。
     * 四个字段一起标脏（它们都随等级变），boss 仍由他自己勾。 */
    onText("fLevel", function (s, v) {
      var lv = clampLevel(v);
      var tpl = templateOfLevel(lv, s.id);
      s.level = lv;
      s.tier = tpl.tier;
      s.danger = tpl.danger;
      s.safe = tpl.danger < 10;
      s.minutes = tpl.minutes;
      s.battles = tpl.battles;
      s.own = packOwn(ownList(s));
      mark(s, ["level", "tier", "danger", "minutes", "battles"]);
    }, "level");
    onText("fTerrain", function (s, v) {
      s.terrain = v || "forest";
    }, "terrain");
    onText("fX", function (s, v) {
      s.x = round(Number(v) || 0);
    }, "xy");
    onText("fY", function (s, v) {
      s.y = round(Number(v) || 0);
    }, "xy");
    onText("fDanger", function (s, v) {
      s.danger = Number(v) || 0;
      s.safe = s.danger < 10;
    }, "danger");
    onText("fMin", function (s, v) {
      s.minutes = [Number(v) || 0, (s.minutes || [20, 35])[1]];
    }, "minutes");
    onText("fMax", function (s, v) {
      s.minutes = [(s.minutes || [20, 35])[0], Number(v) || 0];
    }, "minutes");

    /* 用户 m02603：战斗轮次 + 是否有 boss。留空 = 按阶位缺省（1/2/3/4/4/5）。 */
    onText("fBattles", function (s, v) {
      var n = Number(v);
      if (!v || !isFinite(n) || n <= 0) delete s.battles;
      else s.battles = Math.max(1, Math.min(6, Math.round(n)));
    }, "battles");
    if ($("fBoss")) {
      $("fBoss").addEventListener("change", function () {
        var s = curSpot();
        if (!s) return;
        s.boss = $("fBoss").checked;
        mark(s, ["boss"]);
        touch();
        renderForm();
        renderPreview();
      });
    }

    $("btnDel").onclick = function () {
      var s = curSpot();
      if (!s) return;
      if (!confirm("删掉「" + (s.label || s.id) + "」？")) return;
      var list = spots();
      list.splice(list.indexOf(s), 1);
      selected = null;
      touch();
      renderList();
      renderMap();
      renderForm();
    };
    $("btnDup").onclick = function () {
      var s = curSpot();
      if (!s) return;
      var list = spots();
      var copy = JSON.parse(JSON.stringify(s));
      var n = 2;
      var id;
      do {
        id = s.id + "_" + n++;
      } while (
        list.some(function (x) {
          return x.id === id;
        })
      );
      copy.id = id;
      copy.label = (s.label || s.id) + "（副本）";
      copy.x = round(Math.min(99, s.x + 3));
      copy.y = round(Math.min(99, s.y + 3));
      list.push(copy);
      selected = id;
      touch();
      renderList();
      renderMap();
      renderForm();
    };
  }

  /* ---------- 存取 ---------- */
  function allCities() {
    var out = {};
    cities().forEach(function (c) {
      var local = draft[c.id];
      var list = local ? JSON.parse(JSON.stringify(local)) : JSON.parse(JSON.stringify(c.spots || []));
      list.forEach(function (s) {
        var t = touched[c.id + "/" + s.id] || [];
        if (spotCustomOn(s) && (t.indexOf("own") >= 0 || t.indexOf("wantElements") >= 0 || t.indexOf("wantKinds") >= 0 || t.indexOf("wantExts") >= 0 || t.indexOf("env") >= 0)) {
          s.own = packOwn(s.own && s.own.length ? s.own : suggestedOwnCache[s.id] || []);
        }
      });
      out[c.id] = list;
    });
    return out;
  }
  function dump() {
    return JSON.stringify({ version: 1, cities: allCities(), touched: touched }, null, 2);
  }

  /* ---------- 旧草稿的改动怎么认领 ----------
   * 2026-11-14 存下的那份草稿里有过改动（改时长、改危险度…），但那时候还没有
   * 「保存 → 校验 → 写回」这条链，所以它们从没进过源码。现在 touched 是空的，
   * 一保存就会被当成「你没有意图」，那些活就白干了。
   *
   * 所以载入时先算一遍：**草稿和现在源码不一样、且这个字段编辑器能改**的，
   * 列成「可认领的改动」，等人点一下才承认。不自动认 —— 因为源码在这期间也可能
   * 自己变过，自动认会把源码改动盖回去（这就是 touched 存在的理由）。
   *
   * 只比编辑器有输入框的字段：label / tier / terrain / battles / boss / minutes /
   * danger / xy / env。own 和 safe 是派生值，跟着 env/tier/danger 走，不单独列。 */
  /* 取某个字段在「点」上的值。基线（/api/map-baseline）和旧基线（/api/map-legacy）
   * 形状一样，都跟草稿的 spot 对齐，所以一个取值器够用。 */
  function valOf(s, f) {
    if (!s) return undefined;
    if (f === "xy") return [Number(s.x), Number(s.y)];
    if (f === "minutes") return [Number((s.minutes || [])[0]), Number((s.minutes || [])[1])];
    if (f === "tier" || f === "battles" || f === "danger") return s[f] == null ? null : Number(s[f]);
    if (f === "boss") return s[f] == null ? null : !!s[f];
    if (f === "env") return s.env || null;
    return s[f];
  }
  function same(a, b) {
    return JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
  }

  function uiDiffs() {
    var out = [];
    if (!Object.keys(BASELINE).length) return out;
    var hasOld = Object.keys(LEGACYBASE).length > 0;
    Object.keys(draft).forEach(function (cid) {
      var base = BASELINE[cid] || [];
      var old = LEGACYBASE[cid] || [];
      var byId = {};
      base.forEach(function (b) {
        if (b && b.id) byId[b.id] = b;
      });
      var oldById = {};
      old.forEach(function (b) {
        if (b && b.id) oldById[b.id] = b;
      });
      (draft[cid] || []).forEach(function (s) {
        var b = byId[s.id];
        if (!b) return; // 新点，另说
        var o = oldById[s.id] || null;
        var t = touched[cid + "/" + s.id] || [];
        var diff = [];
        var detail = [];
        /* 草稿比源码旧的时候，有些字段压根没存（11-14 那份没有 terrain / battles / boss）。
         * 这种「草稿里根本没有」不能算改动 —— 算进去会把源码后来加的这个值抹成 undefined。
         * 只有「草稿里有值，且和源码不一样」才是真改过。 */
        function cmp(key, draftRaw) {
          if (t.indexOf(key) >= 0) return; // 已经记过了
          if (draftRaw === undefined || draftRaw === null) return; // 草稿没存这个字段
          var dv = valOf(s, key);
          var sv = valOf(b, key);
          if (same(dv, sv)) return;
          /* 三方比对：草稿 / 老草稿当时的源码 / 现在的源码。
           *   user     → 草稿和老源码不同、老源码等于现在源码：确实是你改的，可以认领
           *   src      → 草稿和老源码一样、现在源码变了：源码后来自己改的，绝不能认领
           *   absent   → 草稿存的时候源码里压根没这个字段：分不清，也不认领
           *   conflict → 两边都改过：列出来但默认不认，得你看一眼 */
          var ov = o ? valOf(o, key) : undefined;
          var verdict = "unknown";
          if (o) {
            if (same(dv, ov)) verdict = "src";
            else if (ov === null || ov === undefined) verdict = "absent";
            else if (same(ov, sv)) verdict = "user";
            else verdict = "conflict";
          }
          diff.push(key);
          detail.push({ f: key, draft: dv, src: sv, old: ov, verdict: verdict });
        }
        cmp("label", s.label);
        cmp("tier", s.tier);
        cmp("terrain", s.terrain);
        cmp("battles", s.battles);
        cmp("boss", s.boss);
        cmp("minutes", s.minutes);
        cmp("danger", s.danger);
        cmp("xy", s.x != null && s.y != null ? 1 : undefined);
        cmp("env", s.env);
        if (diff.length) {
          var adopt = detail.filter(function (d) {
            return d.verdict === "user";
          }).map(function (d) {
            return d.f;
          });
          out.push({
            key: cid + "/" + s.id,
            cid: cid,
            id: s.id,
            label: s.label || s.id,
            fields: diff,
            detail: detail,
            adopt: adopt,
            hasOld: hasOld,
          });
        }
      });
    });
    return out;
  }

  /* 能认领的字段总数（只有 verdict=user 的才算） */
  function adoptCount() {
    var n = 0;
    LEGACY.forEach(function (x) {
      n += (x.adopt || []).length;
    });
    return n;
  }

  function renderAdoptBar() {
    var btn = $("btnAdopt");
    if (!btn) return;
    var n = adoptCount();
    var total = 0;
    LEGACY.forEach(function (x) {
      total += x.fields.length;
    });
    if (!n) {
      btn.hidden = true;
      btn.dataset.n = "0";
      renderAdoptPanel(total);
      return;
    }
    btn.hidden = false;
    btn.dataset.n = String(n);
    btn.textContent = "认领旧草稿的改动（" + n + " 处）";
    btn.title = LEGACY.map(function (x) {
      return x.key + "：" + x.fields.join("/");
    }).join("\n");
    renderAdoptPanel(total);
  }

  /* 认领区的明细：哪处能认、哪处是我后来改的（不能认）、哪处冲突要你看。
   * 用户 m00340 要的就是这个「别拿我的旧快照盖我新改的东西」。 */
  function renderAdoptPanel(totalDiff) {
    var box = $("adoptInfo");
    if (!box) return;
    if (!LEGACY.length) {
      box.hidden = true;
      box.innerHTML = "";
      return;
    }
    var nUser = adoptCount();
    var lines = [];
    LEGACY.forEach(function (x) {
      (x.detail || []).forEach(function (d) {
        var tag =
          d.verdict === "user"
            ? "✔ 你改的"
            : d.verdict === "src"
              ? "— 源码后来改的"
              : d.verdict === "absent"
                ? "? 当时源码没这个值"
                : d.verdict === "conflict"
                  ? "! 两边都改过"
                  : "? 分不清";
        lines.push(
          '<li class="v-' +
            d.verdict +
            '"><b>' +
            esc(x.key) +
            "." +
            esc(d.f) +
            "</b> " +
            tag +
            "：草稿 " +
            esc(JSON.stringify(d.draft)) +
            " ｜ 现在源码 " +
            esc(JSON.stringify(d.src)) +
            (d.old !== undefined && d.old !== null
              ? " ｜ 草稿保存时源码 " + esc(JSON.stringify(d.old))
              : "") +
            "</li>",
        );
      });
    });
    box.hidden = false;
    box.innerHTML =
      '<div class="adopt-head">旧草稿和现在的源码有 <b>' +
      totalDiff +
      "</b> 处不一样，其中 <b>" +
      nUser +
      "</b> 处判定为你改的（能认领）。" +
      (Object.keys(LEGACYBASE).length
        ? ""
        : "（没有 11-14 快照，分不清哪处是源码后来改的 —— 别认领，先跑 scripts/make-legacy-baseline.mjs）") +
      "</div><ul>" +
      lines.join("") +
      "</ul>";
  }

  function loadFromServer() {
    return fetch("/api/map-load", { cache: "no-store" })
      .then(function (r) {
        return r.json();
      })
      .then(function (res) {
        var d = res && res.drafts;
        draft = {};
        touched = {};
        var n = 0;
        if (d && d.cities) {
          Object.keys(d.cities).forEach(function (cid) {
            var list = d.cities[cid];
            if (Array.isArray(list) && list.length) {
              draft[cid] = mergeFresh(cid, list);
              n += list.length;
            }
          });
        }
        /* 上次存下的「你动过哪些字段」要接着用 —— 不然一重新加载，
         * 之前改过的字段就再也不会被写回了（变成「草稿里有、但没人认领」）。 */
        if (d && d.touched && typeof d.touched === "object") {
          Object.keys(d.touched).forEach(function (k) {
            if (Array.isArray(d.touched[k])) touched[k] = d.touched[k].slice();
          });
        }
        dirty = false;
        return n;
      });
  }

  /* 草稿是「用户摆好的那些点」，但它可能比核心数据旧 ——
   * 比如 2026-11-17 才加的 battles / boss 两字段，早期存下的草稿里根本没有，
   * 于是选中点位时「战斗轮次 / 有 boss」永远是空的，和后端对不上。
   * 修法：按 id 合并 —— 草稿里有的（坐标、掉落权重…）以草稿为准，
   * 草稿里缺的从最新 map-editor-data.json 补，不动用户已经摆好的位置。 */
  function mergeFresh(cid, list) {
    var fresh = {};
    var c = cities().filter(function (x) {
      return x.id === cid;
    })[0];
    ((c && c.spots) || []).forEach(function (s) {
      fresh[s.id] = s;
    });
    var out = list.map(function (s) {
      var f = fresh[s.id];
      if (!f) return s;
      var o = {};
      Object.keys(f).forEach(function (k) {
        o[k] = s[k] !== undefined ? s[k] : f[k];
      });
      Object.keys(s).forEach(function (k) {
        if (o[k] === undefined) o[k] = s[k];
      });
      return o;
    });
    /* 源码后来新加的采集点（草稿里还没有）自动补进列表末尾：
     * 这样每次我新加一批点，不用清草稿也能在编辑器里直接看到并摆位置。 */
    var have = {};
    out.forEach(function (s) { if (s && s.id) have[s.id] = true; });
    ((c && c.spots) || []).forEach(function (s) {
      if (s && s.id && !have[s.id]) {
        out.push(JSON.parse(JSON.stringify(s)));
        have[s.id] = true;
      }
    });
    return out;
  }

  function saveToServer() {
    var body = JSON.stringify({
      drafts: {
        cities: allCities(),
        /* 「你动过哪些字段」+「载入时源码的样子」一起存。
         * 只有这两样齐了，校验器（scripts/apply-map.mjs）才能只写你改过的字段，
         * 而不是拿整条草稿把源码盖一遍。 */
        touched: touched,
        baseline: Object.keys(BASELINE).length ? BASELINE : takeBaselineSnapshot(),
      },
    });
    $("status").textContent = "正在保存…";
    return fetch("/api/map-save", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: body,
    })
      .then(function (r) {
        return r.json();
      })
      .then(function (res) {
        if (!res || !res.ok) throw new Error((res && res.error) || "保存失败");
        dirty = false;
        $("status").textContent = "已保存到服务器（" + res.saved.cities + " 城 / " + res.saved.spots + " 个点 / 记下你改过 " + countTouched() + " 个字段）";
        $("status").className = "";
        setTimeout(renderStatus, 2500);
      })
      .catch(function (e) {
        $("status").textContent = "保存失败：" + ((e && e.message) || e);
        $("status").className = "dirty";
      });
  }

  function countTouched() {
    var n = 0;
    Object.keys(touched).forEach(function (k) {
      n += (touched[k] || []).length;
    });
    return n;
  }

  /* ================= 方案④：校验 → 应用（2027-01-01） =================
   * 用户「我保存后，你要校验再应用，不直接保存」——
   *   ①「校验改动（不写入）」跳过写入，只跑 /api/map-apply-check 看改前→改后表；
   *   ②「应用到游戏」先自动校验（0 error / 0 conflict），二次确认后才 /api/map-apply。
   * 校验/应用针对的是**服务器上已保存的草稿**（state/map-drafts.json），所以有未保存改动时先提示保存。 */
  function closeApplyModal() {
    var m = $("applyModal");
    if (m) m.hidden = true;
  }
  function openApplyModal(title) {
    var m = $("applyModal");
    if (!m) return;
    $("amTitle").textContent = title || "校验结果";
    $("amBody").textContent = "";
    $("amFoot").textContent = "";
    m.hidden = false;
  }
  function amBanner(kind, text) {
    var d = el("div", "amBanner " + kind, text);
    $("amBody").append(d);
    return d;
  }
  function amLine(cls, text) {
    var d = el("div", cls || "");
    d.textContent = text;
    $("amBody").append(d);
    return d;
  }
  function amButton(text, primary, onclick, disabled) {
    var b = el("button", primary ? "primary" : "", text);
    b.type = "button";
    if (disabled) b.disabled = true;
    b.onclick = onclick;
    $("amFoot").append(b);
    return b;
  }
  function renderCheckResult(res) {
    openApplyModal("校验改动（不写入）");
    var c = (res && res.counts) || {};
    var plan = (res && res.plan) || [];
    var errors = (res && res.errors) || [];
    var conflicts = (res && res.conflicts) || [];
    var warnings = (res && res.warnings) || [];
    if (!res || !res.ok) {
      amBanner("bad", "校验失败：" + ((res && res.error) || "未知错误"));
      if (res && res.stderr) amLine("amNote", String(res.stderr).slice(0, 2000));
      amButton("关闭", false, closeApplyModal);
      return;
    }
    if (errors.length || conflicts.length) {
      amBanner("bad", "不能应用：有 " + errors.length + " 条错误、" + conflicts.length + " 处冲突");
    } else {
      amBanner("ok", "✓ 可安全应用 —— 0 错误、0 冲突");
    }
    amLine("amCounts", "要写回 " + (c.plan || 0) + " 处（涉及 " + (c.spots || 0) + " 个点） ｜ 错误 " + (c.errors || 0) +
      " ｜ 冲突 " + (c.conflicts || 0) + " ｜ 提示 " + (c.warnings || 0) + " ｜ 你动过 " + (res.touchedCount || 0) + " 个字段" +
      (res.generatedAt ? " ｜ 校验于 " + new Date(res.generatedAt).toLocaleString("zh-CN") : ""));

    if (plan.length) {
      amLine("amH", "一、要写回的改动（改前 → 改后）");
      plan.forEach(function (sp) {
        amLine("amH", sp.key);
        var table = el("table", "amTable");
        table.innerHTML = "<thead><tr><th>字段</th><th>改前</th><th></th><th>改后</th></tr></thead><tbody>" +
          sp.fields.map(function (f) {
            return "<tr><td class='f'>" + esc(f.fieldLabel) + "</td><td class='v'>" + esc(f.from == null ? "—" : String(f.from)) +
              "</td><td class='arrow'>→</td><td class='v'>" + esc(f.to == null ? "—" : String(f.to)) + "</td></tr>";
          }).join("") + "</tbody>";
        $("amBody").append(table);
      });
    } else {
      amLine("amNote", "（没有要写回的改动 —— 你动过的字段都已经和源码一致）");
    }

    if (errors.length) {
      amLine("amH", "二、错误（有错不许写）");
      var ul = el("ul", "amList");
      errors.forEach(function (e) { ul.append(el("li", "err", "✗ " + e)); });
      $("amBody").append(ul);
    }
    if (conflicts.length) {
      amLine("amH", "三、冲突（保存草稿之后源码也动过同一字段，不写）");
      var ul2 = el("ul", "amList");
      conflicts.forEach(function (x) { ul2.append(el("li", "conf", "! " + (x.reason || x))); });
      $("amBody").append(ul2);
    }
    if (warnings.length) {
      amLine("amH", "四、提示（不算错误，不影响写回）");
      var ul3 = el("ul", "amList");
      warnings.forEach(function (w) {
        var text = String(w);
        if (text.length > 500) text = text.slice(0, 500) + " …（共 " + w.length + " 字，完整内容见 state/apply-map-report.json）";
        ul3.append(el("li", "warn", "· " + text));
      });
      $("amBody").append(ul3);
    }
    if (c.ignoredNonUi) {
      amLine("amNote", "编辑器里改不了的字段（kind / actionLabel / desc）有 " + c.ignoredNonUi + " 处与源码不同，已忽略，不会写回。");
    }

    var ready = errors.length === 0 && conflicts.length === 0;
    amButton("关闭", false, closeApplyModal);
    if (ready && plan.length) {
      amButton("应用到游戏 →", true, function () { doApply(res); });
    }
  }
  function renderApplyResult(res) {
    openApplyModal("应用到游戏");
    if (!res || (!res.ok && !res.applied)) {
      amBanner("bad", "应用失败：" + ((res && res.error) || "未知错误"));
      if (res && res.check && (res.check.errors || []).length) {
        var ul = el("ul", "amList");
        res.check.errors.forEach(function (e) { ul.append(el("li", "err", "✗ " + e)); });
        $("amBody").append(ul);
      }
      amButton("关闭", false, closeApplyModal);
      return;
    }
    if (res.noop) {
      amBanner("info", res.message || "没有要写回的改动");
      amButton("关闭", false, closeApplyModal);
      return;
    }
    amBanner("ok", "✓ 已写回源码 —— 共 " + ((res.counts && res.counts.plan) || 0) + " 处 / " + ((res.counts && res.counts.spots) || 0) + " 个点");
    amLine("amCounts", "verify 复查差异：" + ((res.verify && res.verify.diff) != null ? res.verify.diff : "?") + " 处（应为 0）");
    if (res.backups && res.backups.length) {
      var bl = el("ul", "amList");
      res.backups.forEach(function (b) { bl.append(el("li", "", "备份 " + b.role + "：" + b.to)); });
      $("amBody").append(bl);
    }
    amBanner("warn", "⚠ 源码已写回，重启核心（3203）后生效。本页面不会自动重启服务，请手动重启核心。");
    if (res.restartHint) amLine("amNote", res.restartHint);
    amButton("关闭", true, closeApplyModal);
  }
  function runFetchJson(url, opts) {
    return fetch(url, opts).then(function (r) {
      return r.json().catch(function () { return { ok: false, error: "服务器返回的不是 JSON（HTTP " + r.status + "）" }; });
    });
  }
  function ensureSavedForApply() {
    if (!dirty) return Promise.resolve(true);
    if (!confirm("有未保存的改动。校验/应用针对的是服务器上已保存的草稿，先保存到服务器再继续？")) return Promise.resolve(false);
    return saveToServer().then(function () { return !dirty; });
  }
  function runCheck(auto) {
    return ensureSavedForApply().then(function (go) {
      if (!go) return null;
      openApplyModal("校验改动（不写入）");
      amBanner("info", "正在校验（后台跑 apply-map.mjs，只读不写源码）…");
      return runFetchJson("/api/map-apply-check", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).then(function (res) {
        lastCheck = res;
        if (!auto) renderCheckResult(res);
        return res;
      }).catch(function (e) {
        var bad = { ok: false, error: String((e && e.message) || e) };
        if (!auto) renderCheckResult(bad);
        return bad;
      });
    });
  }
  function doApply(checkRes) {
    var c = (checkRes && checkRes.counts) || {};
    var msg = "确认把草稿写回游戏源码？\n\n将写入 " + (c.plan || 0) + " 处改动（" + (c.spots || 0) + " 个点）。\n" +
      "会先备份 places.mjs 到 state/places.bak-<时间戳>.mjs，再执行 --write 和 --verify。\n" +
      "源码写回后，需要重启核心（3203）才会生效。";
    if (!confirm(msg)) {
      closeApplyModal();
      return;
    }
    openApplyModal("应用到游戏");
    amBanner("info", "正在写回源码并复查…");
    runFetchJson("/api/map-apply", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })
      .then(function (res) {
        renderApplyResult(res);
        if (res && res.ok && res.applied) {
          lastCheck = null;
          $("status").textContent = "源码已写回（" + ((res.counts && res.counts.plan) || 0) + " 处），重启核心 3203 后生效";
          $("status").className = "";
        }
      })
      .catch(function (e) {
        renderApplyResult({ ok: false, error: String((e && e.message) || e) });
      });
  }
  function startApply() {
    // 总是先自动跑一次 check（不信任旧校验）；有错/冲突时展示结果并拦下。
    runCheck(true).then(function (res) {
      if (!res) return;
      if (!res.ok || !res.ready) {
        renderCheckResult(res);
        return;
      }
      if (!res.counts || !res.counts.plan) {
        renderCheckResult(res);
        return;
      }
      doApply(res);
    });
  }

  /* 基线只当提示用（校验器会说「你保存之后源码也动过这个字段」）。
   * 正常走 /api/map-baseline；拿不到就退回用载入时的编辑器数据凑一份，
   * 免得因为基线缺席把保存整个卡住。 */
  function takeBaselineSnapshot() {
    var out = {};
    cities().forEach(function (c) {
      out[c.id] = JSON.parse(JSON.stringify(c.spots || []));
    });
    return out;
  }

  function stamp() {
    var d = new Date();
    function p(n) {
      return (n < 10 ? "0" : "") + n;
    }
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes());
  }

  window.__dumpForTest = function () {
    return dump();
  };
  window.__stateForTest = function () {
    return { cityId: cityId, region: curRegion(), selected: selected, dirty: dirty, cities: cities().length, regions: regions(), poolFilter: poolFilter };
  };
  window.__legacyForTest = function () {
    return LEGACY;
  };
  window.__touchedForTest = function () {
    return touched;
  };
  window.__spotForTest = function () { return curSpot(); };
  window.__selectSpotForTest = function (cid, id) {
    cityId = cid; selected = id;
    var list = spots();
    var found = list.filter(function (x) { return x.id === id; })[0];
    if (found) { CURRENT_SPOT = found; renderForm(); }
    return !!found;
  };
  window.__customOnForTest = spotCustomOn;

  function bindButtons() {
    $("btnSave").onclick = function () {
      saveToServer();
    };
    $("btnCheck").onclick = function () {
      runCheck(false);
    };
    $("btnApply").onclick = function () {
      startApply();
    };
    if ($("amClose")) $("amClose").onclick = closeApplyModal;
    var am = $("applyModal");
    if (am) am.addEventListener("click", function (e) {
      if (e.target && e.target.dataset && e.target.dataset.close) closeApplyModal();
    });
    window.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && am && !am.hidden) closeApplyModal();
    });
    $("btnReload").onclick = function () {
      if (dirty && !confirm("有未保存的改动，重新加载会丢掉，继续？")) return;
      loadFromServer().then(function (n) {
        selected = null;
        renderCities();
        renderRegions();
        renderList();
        renderMap();
        renderForm();
        $("status").textContent = n ? "已从服务器载入 " + n + " 个采集点" : "服务器上还没有草稿，显示的是默认数据";
      });
    };
    $("btnAdopt").onclick = function () {
      if (!LEGACY.length) return;
      var n = 0;
      LEGACY.forEach(function (x) {
        var take = x.adopt || [];
        if (!take.length) return;
        markAt(x.key, take);
        n += take.length;
      });
      LEGACY = [];
      renderAdoptBar();
      touch();
      $("status").textContent =
        "已认领 " + n + " 处 —— 现在点「保存到服务器」，之后我就能校验并按你改的写回源码";
      $("status").className = "dirty";
    };
    $("btnExport").onclick = function () {
      var blob = new Blob([dump()], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "map-spots-" + stamp() + ".json";
      a.click();
      setTimeout(function () {
        URL.revokeObjectURL(a.href);
      }, 2000);
      $("status").textContent = "已导出 map-spots-" + stamp() + ".json";
    };
  }

  /* ---------- 启动 ---------- */
  function boot() {
    fetch("/map-editor-data.json", { cache: "no-store" })
      .then(function (r) {
        return r.json();
      })
      .then(function (d) {
        DATA = d;
        index();
        /* 载入那一刻源码的真相（服务端从 PLACES / AREA_MAPS / DANGER 现算）。
         * 拿不到不算失败 —— 校验器自己会重新 import 源码，基线只是给提示用的。 */
        return fetch("/api/map-baseline", { cache: "no-store" })
          .then(function (r) {
            return r.json();
          })
          .then(function (res) {
            if (res && res.ok && res.baseline) BASELINE = res.baseline;
          })
          .catch(function () {})
          .then(function () {
            /* 老草稿保存当时源码的样子 —— 只给「认领」用的三方比对基准。 */
            return fetch("/api/map-legacy", { cache: "no-store" })
              .then(function (r) {
                return r.json();
              })
              .then(function (res) {
                if (res && res.ok && res.legacy && res.legacy.cities) LEGACYBASE = res.legacy.cities;
              })
              .catch(function () {});
          });
      })
      .then(function () {
        return loadFromServer();
      })
      .then(function () {
        LEGACY = uiDiffs();
        renderCities();
        renderRegions();
        renderList();
        renderMap();
        renderTaxFilters();
        renderForm();
        renderAdoptBar();
        if (LEGACY.length) {
          var n = 0;
          LEGACY.forEach(function (x) {
            n += x.fields.length;
          });
          var au = adoptCount();
          $("status").textContent = au
            ? au +
              " 处改动在草稿里、判定是你改的（另有 " +
              (n - au) +
              " 处是我后来改的，不认）—— 点右上「认领旧草稿的改动」记下来再保存"
            : n + " 处差异都是源码后来自己变的，没有要认领的";
          $("status").className = au ? "dirty" : "";
        }
      })
      .catch(function (e) {
        document.body.append(el("pre", "", "数据加载失败：" + (e && e.message)));
      });
    bindMap();
    bindForm();
    bindButtons();
    document.addEventListener("pointerdown", function (e) {
      if (
        !e.target.closest("#mapwrap") &&
        !e.target.closest("#spotList") &&
        !e.target.closest("#form") &&
        !e.target.closest("header")
      ) {
        selected = null;
        renderList();
        renderMap();
        renderForm();
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
  /* 未保存改动离开页面时提醒（方案④）。浏览器只在用户交互后才允许弹确认框，这是浏览器行为。 */
  window.addEventListener("beforeunload", function (e) {
    if (!dirty) return;
    e.preventDefault();
    e.returnValue = "";
    return "";
  });
})();
