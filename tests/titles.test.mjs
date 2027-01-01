import test from "node:test";
import assert from "node:assert/strict";
import {
  TITLE_DEFS, TITLE_CATS, TITLE_EFFECT_KEYS, TITLE_TOTAL, TITLE_COOLDOWN_MS,
  ensureTitles, fireTitleEvent, syncTitles, wearTitle, titleBonus, titlePanel,
  describeTitleEffect, displayNameWithTitle, titleEffectTone, titleDef,
} from "../src/core/titles.mjs";

const NOW = Date.UTC(2027, 0, 1, 4, 0, 0); // 北京时间 12:00
const blank = (extra = {}) => ({ ...extra });

function brew(w, quality, now = NOW, events = null) {
  return fireTitleEvent(w, "brew", { quality, isFail: quality === "fail" }, now, events);
}

test("称号表：80~100 枚、8 类、id 唯一、effect key 合法、每枚有台词与 hint", () => {
  assert.ok(TITLE_DEFS.length >= 80 && TITLE_DEFS.length <= 100, `总数 ${TITLE_DEFS.length}`);
  assert.equal(TITLE_DEFS.length, TITLE_TOTAL);
  const cats = [...new Set(TITLE_DEFS.map((d) => d.cat))];
  assert.deepEqual([...cats].sort(), [...TITLE_CATS].sort());
  assert.equal(cats.length, 8);
  assert.equal(TITLE_CATS.length, 8);
  const ids = new Set();
  const allowed = new Set([...TITLE_EFFECT_KEYS.live, ...TITLE_EFFECT_KEYS.extra]);
  for (const d of TITLE_DEFS) {
    assert.ok(!ids.has(d.id), `重复 id: ${d.id}`);
    ids.add(d.id);
    for (const f of ["title", "prefix", "desc", "hint", "cat", "group", "target", "effect", "progressOf", "quote"]) {
      assert.ok(d[f] !== undefined && d[f] !== "", `${d.id} 缺字段 ${f}`);
    }
    assert.equal(typeof d.hidden, "boolean");
    assert.equal(typeof d.progressOf, "function");
    assert.ok(d.target > 0);
    assert.ok(d.effect && Object.keys(d.effect).length > 0, `${d.id} effect 为空`);
    for (const k of Object.keys(d.effect)) {
      assert.ok(allowed.has(k), `${d.id} 用了未知 effect key: ${k}`);
      assert.ok(Number.isFinite(d.effect[k]) && d.effect[k] !== 0, `${d.id}.${k} 不是有限非零数`);
    }
    assert.ok(d.quote.includes("我") || d.quote.includes("鱼鱼") || d.quote.length > 4, `${d.id} 台词太短`);
  }
  // crit 不是 effects() 的汇总字段，标题表里一枚都不许用
  assert.ok(!TITLE_DEFS.some((d) => "crit" in d.effect));
  // 8 类每类至少 5 枚
  for (const c of TITLE_CATS) assert.ok(TITLE_DEFS.filter((d) => d.cat === c).length >= 5, `${c} 太少`);
});

test("黑历史与自嘲：12 枚全是 0 正收益纯负面", () => {
  const dark = TITLE_DEFS.filter((d) => d.cat === "黑历史与自嘲");
  assert.ok(dark.length >= 10 && dark.length <= 12, `纯负面组数量 ${dark.length}`);
  for (const d of dark) {
    assert.equal(titleEffectTone(d.effect), "negative", `${d.id} 不是纯负面: ${describeTitleEffect(d.effect)}`);
  }
  const air = titleDef("air_force");
  assert.equal(air.effect.fishRate, -0.5);
  assert.ok(describeTitleEffect(air.effect).includes("钓鱼成功率 -50%"));
  const slip = titleDef("slip_hand");
  assert.ok(slip.effect.brewFailAdd > 0 && slip.effect.bonus < 0);
  const text = describeTitleEffect(slip.effect);
  assert.ok(text.includes("炸锅率 +5%"), text);
  assert.ok(text.includes("炼金品质 -5"), text);
});

test("幸运的家伙：连续 4 次完美后第 5 次普通不解锁且 streak 归 0；连续 5 次完美解锁；解锁后中断不收回", () => {
  const w = blank();
  for (let i = 0; i < 4; i++) brew(w, "perfect");
  assert.equal(w.titles.streaks.perfectBrew, 4);
  assert.ok(!w.titles.unlocked.lucky_guy, "4 连完美不该解锁");
  brew(w, "normal");
  assert.equal(w.titles.streaks.perfectBrew, 0, "普通炼成要清零连完美");
  assert.ok(!w.titles.unlocked.lucky_guy);
  const events = [];
  for (let i = 0; i < 5; i++) brew(w, "perfect", NOW, events);
  assert.equal(w.titles.streaks.perfectBrew, 5);
  assert.ok(w.titles.unlocked.lucky_guy, "连续 5 次完美应解锁");
  const ev = events.find((e) => e.type === "title_unlocked" && e.data.id === "lucky_guy");
  assert.ok(ev, "应推一条 title_unlocked 事件");
  assert.equal(ev.data.prefix, "幸运的");
  assert.ok(ev.data.quote && ev.data.quote.length > 4);
  assert.ok(ev.id);
  // 解锁后中断（炸锅）也不收回
  brew(w, "fail");
  assert.equal(w.titles.streaks.perfectBrew, 0);
  assert.ok(w.titles.unlocked.lucky_guy, "已解锁称号永不收回");
  // 已解锁再触发不重复推事件
  const before = events.length;
  for (let i = 0; i < 5; i++) brew(w, "perfect", NOW, events);
  assert.equal(events.length, before, "不应重复推解锁事件");
});

test("手滑了：连续 9 次失败第 10 次成功清零；连续 10 次失败解锁且 effect 纯负面", () => {
  const w = blank();
  for (let i = 0; i < 9; i++) brew(w, "fail");
  assert.equal(w.titles.streaks.failBrew, 9);
  assert.ok(!w.titles.unlocked.slip_hand);
  brew(w, "normal");
  assert.equal(w.titles.streaks.failBrew, 0);
  assert.equal(w.titles.streaks.brewNoFail, 1);
  for (let i = 0; i < 10; i++) brew(w, "fail");
  assert.equal(w.titles.streaks.failBrew, 10);
  assert.ok(w.titles.unlocked.slip_hand);
  const d = titleDef("slip_hand");
  assert.equal(titleEffectTone(d.effect), "negative");
  assert.ok(d.effect.brewFailAdd > 0 && d.effect.bonus < 0);
  assert.equal(displayNameWithTitle("鱼鱼", "slip_hand"), "手抖个不停的鱼鱼");
});

test("空军：effect.fishRate === -0.5、文案写 -50%、progressOf 按连续钓鱼空竿趟数算", () => {
  const d = titleDef("air_force");
  assert.equal(d.effect.fishRate, -0.5);
  assert.equal(titleEffectTone(d.effect), "negative");
  assert.ok(describeTitleEffect(d.effect).includes("-50%"));
  const w = blank();
  // 第一趟一条鱼都没有
  fireTitleEvent(w, "tripEnd", { placeId: "lake", action: "fishing", lootIds: [], lootCount: 0, fishCount: 0 }, NOW);
  assert.equal(d.progressOf(w), 1);
  assert.ok(!w.titles.unlocked.air_force);
  // 第二趟还是空军 → 解锁
  const events = [];
  fireTitleEvent(w, "tripEnd", { placeId: "lake", action: "fishing", lootIds: [], lootCount: 0, fishCount: 0 }, NOW, events);
  assert.equal(d.progressOf(w), 2);
  assert.ok(w.titles.unlocked.air_force, "连续两趟钓鱼空手应解锁空军");
  assert.ok(events.some((e) => e.type === "title_unlocked" && e.data.id === "air_force"));
  // 钓到鱼后连续清零（但已解锁不收回）
  fireTitleEvent(w, "tripEnd", { placeId: "lake", action: "fishing", lootIds: ["fish_a", "fish_b"], lootCount: 2, fishCount: 2 }, NOW);
  assert.equal(d.progressOf(w), 0);
  assert.ok(w.titles.unlocked.air_force);
  // 非钓鱼趟的空手不算空军
  const w2 = blank();
  fireTitleEvent(w2, "tripEnd", { action: "mining", lootIds: [], lootCount: 0 }, NOW);
  assert.equal(d.progressOf(w2), 0);
});

test("哥布林杀手：counters.killGoblin 达门槛自动解锁，未达不解锁", () => {
  const w = blank({ achievements: { counters: { killGoblin: 999 } } });
  ensureTitles(w);
  syncTitles(w, NOW);
  assert.ok(!w.titles.unlocked.goblin_slayer, "999 不该解锁 1000 门槛");
  assert.ok(w.titles.unlocked.goblin_apprentice, "100 门槛应已解锁");
  w.achievements.counters.killGoblin = 1000;
  const events = [];
  syncTitles(w, NOW, events);
  assert.ok(w.titles.unlocked.goblin_slayer);
  assert.ok(events.some((e) => e.type === "title_unlocked" && e.data.id === "goblin_slayer"));
  assert.equal(titleDef("goblin_slayer").progressOf(w), 1000);
  assert.equal(displayNameWithTitle("鱼鱼", "goblin_slayer"), "哥布林杀手·鱼鱼");
});

test("老存档回填：没 counters 也能从 enemiesBeaten / workshop.crafted 推出进度", () => {
  const w = blank({
    enemiesBeaten: { goblin: 1000 },
    workshop: { crafted: { potion_heal: 50 }, fails: [] },
    achievements: { counters: {} },
  });
  ensureTitles(w);
  syncTitles(w, NOW);
  assert.ok(w.titles.unlocked.goblin_slayer, "enemiesBeaten 回填 killGoblin");
  assert.ok(w.titles.unlocked.goblin_apprentice);
  const d = titleDef("brew_100");
  assert.equal(d.progressOf(w), 50);
  assert.ok(!w.titles.unlocked.brew_100, "50 锅不够 100 门槛");
});

test("wearTitle：未解锁报错、冷却内连换报错、到期可换、卸下、ignoreCooldown", () => {
  const w = blank();
  ensureTitles(w);
  assert.throws(() => wearTitle(w, "air_force", NOW), /还没有解锁/);
  assert.throws(() => wearTitle(w, "no_such_title", NOW), /没有这个头衔/);
  w.titles.unlocked.air_force = NOW;
  w.titles.unlocked.slip_hand = NOW;
  // 第一次佩戴不触发冷却（wornAt 为 0）
  assert.equal(w.wearTitle ? "" : wearTitle(w, "air_force", NOW), "air_force");
  assert.equal(w.titles.worn, "air_force");
  assert.equal(w.titles.wornAt, NOW);
  // 立刻换第二个 → 报错，还差 10 分钟
  assert.throws(() => wearTitle(w, "slip_hand", NOW + 60000), /刚换过头衔，歇口气再换/);
  try {
    wearTitle(w, "slip_hand", NOW + 60000);
  } catch (e) {
    assert.match(e.message, /还差 9 分 0 秒/);
  }
  // 冷却内卸下也报错
  assert.throws(() => wearTitle(w, "", NOW + 1000), /刚换过头衔/);
  // 到期可换（严格用 < 判冷却，正好 10 分钟整仍差 0 秒，多 1ms 才放行）
  assert.equal(wearTitle(w, "slip_hand", NOW + TITLE_COOLDOWN_MS + 1), "slip_hand");
  assert.equal(w.titles.worn, "slip_hand");
  // ignoreCooldown 跳过冷却
  assert.equal(wearTitle(w, "", NOW + TITLE_COOLDOWN_MS + 2, { ignoreCooldown: true }), "");
  // 同 id 再戴是 no-op（不重置 wornAt，冷却中也不报错）
  const at = w.titles.wornAt;
  assert.equal(wearTitle(w, "", NOW + TITLE_COOLDOWN_MS + 5000), "");
  assert.equal(w.titles.wornAt, at);
  // 冷却过期后 wornAt 已过 → 佩戴成功
  assert.equal(wearTitle(w, "air_force", NOW + 2 * TITLE_COOLDOWN_MS + 10), "air_force");
});

test("titleBonus：只返回当前佩戴的 effect，未戴返回 {}", () => {
  const w = blank();
  ensureTitles(w);
  assert.deepEqual(titleBonus(w), {});
  w.titles.unlocked.air_force = NOW;
  w.titles.unlocked.lucky_guy = NOW;
  wearTitle(w, "lucky_guy", NOW);
  assert.deepEqual(titleBonus(w), { rare: 0.04, bonus: 4 });
  wearTitle(w, "air_force", NOW + TITLE_COOLDOWN_MS);
  assert.deepEqual(titleBonus(w), { fishRate: -0.5 });
  // 返回的是副本，改了不影响定义
  const b = titleBonus(w);
  b.fishRate = 99;
  assert.equal(titleDef("air_force").effect.fishRate, -0.5);
});

test("titlePanel：隐藏称号未解锁不泄露 title/prefix/desc/previewName；已解锁才显示；冷却/佩戴字段正确", () => {
  const w = blank();
  ensureTitles(w);
  w.titles.unlocked.air_force = NOW;
  wearTitle(w, "air_force", NOW);
  const hiddenDef = TITLE_DEFS.find((d) => d.hidden);
  assert.ok(hiddenDef, "表里要有隐藏称号");
  const panel = titlePanel(w, NOW + 30000);
  assert.equal(panel.worn, "air_force");
  assert.equal(panel.wornPrefix, "天天空军的");
  assert.equal(panel.displayPrefix, "天天空军的");
  assert.equal(panel.unlockedCount, 1);
  assert.equal(panel.totalCount, TITLE_DEFS.length);
  assert.equal(panel.cooldownLeftMs, TITLE_COOLDOWN_MS - 30000);
  const hid = panel.list.find((x) => x.id === hiddenDef.id);
  assert.equal(hid.unlocked, false);
  assert.equal(hid.title, "？？？");
  assert.equal(hid.prefix, "？？？");
  assert.equal(hid.previewName, "？？？");
  assert.equal(hid.desc, "？？？");
  assert.equal(hid.quote, "");
  assert.equal(hid.hint, hiddenDef.hint);
  assert.equal(hid.hidden, true);
  assert.ok(!JSON.stringify(hid).includes(hiddenDef.title), "未解锁隐藏称号不能泄露真名");
  assert.ok(!JSON.stringify(hid).includes(hiddenDef.prefix));
  // 隐藏已解锁 → 正常显示
  w.titles.unlocked[hiddenDef.id] = NOW;
  const panel2 = titlePanel(w, NOW);
  const hid2 = panel2.list.find((x) => x.id === hiddenDef.id);
  assert.equal(hid2.title, hiddenDef.title);
  assert.equal(hid2.previewName, displayNameWithTitle("鱼鱼", hiddenDef.id));
  assert.equal(hid2.unlocked, true);
  // 已戴的 marked worn，canWear=false
  const wornItem = panel.list.find((x) => x.id === "air_force");
  assert.equal(wornItem.worn, true);
  assert.equal(wornItem.canWear, false);
  assert.ok(wornItem.effectText.includes("-50%"));
  // 每项结构齐全
  for (const item of panel.list) {
    for (const k of ["id", "title", "prefix", "previewName", "desc", "hint", "cat", "group", "effectText", "effect", "hidden", "unlocked", "worn", "progress", "target", "canWear"]) {
      assert.ok(k in item, `panel 项缺 ${k}`);
    }
    assert.ok(item.progress >= 0 && item.progress <= item.target);
  }
});

test("displayNameWithTitle：以「的」结尾直接拼，否则用「·」连接；未知 id 返回原名", () => {
  assert.equal(displayNameWithTitle("鱼鱼", "lost_bee"), "输给野蜂的鱼鱼");
  assert.equal(displayNameWithTitle("鱼鱼", "goblin_slayer"), "哥布林杀手·鱼鱼");
  assert.equal(displayNameWithTitle("鱼鱼", "lucky_guy"), "幸运的鱼鱼");
  assert.equal(displayNameWithTitle("鱼鱼", "air_force"), "天天空军的鱼鱼");
  assert.equal(displayNameWithTitle("鱼鱼", "potion_jar"), "浑身药香的鱼鱼");
  assert.equal(displayNameWithTitle("鱼鱼", "no_such"), "鱼鱼");
  assert.equal(displayNameWithTitle("鱼鱼", ""), "鱼鱼");
});

test("describeTitleEffect：中文加减文案（含正负号）", () => {
  assert.equal(describeTitleEffect({ atk: 8 }), "物攻 +8");
  assert.equal(describeTitleEffect({ atk: -8, mag: -8 }), "物攻 -8 · 魔攻 -8");
  assert.equal(describeTitleEffect({ brewFailAdd: 0.05, bonus: -5 }), "炼金品质 -5 · 炼金炸锅率 +5%");
  assert.equal(describeTitleEffect({ rare: 0.04 }), "稀有素材 +4%");
  assert.equal(describeTitleEffect({ buyRate: -0.1 }), "买价 +10%");
  assert.equal(describeTitleEffect({ buyRate: 0.03 }), "买价 -3%");
  assert.equal(describeTitleEffect({ duration: 0.35 }), "出门时长 +35%");
  assert.equal(describeTitleEffect({ energy: 0.15 }), "精力消耗 +15%");
  assert.equal(describeTitleEffect({ energy: -0.1 }), "精力消耗 -10%");
  assert.equal(describeTitleEffect({ fishRate: -0.5 }), "钓鱼成功率 -50%");
  assert.equal(describeTitleEffect({ mineRate: -0.4 }), "采矿成功率 -40%");
  assert.equal(describeTitleEffect({ herbRate: -0.4 }), "采药成功率 -40%");
  assert.equal(describeTitleEffect({}), "");
});

test("其它钩子：药、战斗、城市、买卖、盲盒、种地、睡觉、跨城 都能推进/解锁", () => {
  const w = blank({ energy: 50 });
  ensureTitles(w);
  // 试毒师：负面药 10 次
  for (let i = 0; i < 10; i++) fireTitleEvent(w, "potionDrunk", { negative: true, recipeId: "potion_x" }, NOW);
  assert.ok(w.titles.unlocked.poison_taster);
  // 药罐子阶梯
  for (let i = 0; i < 20; i++) fireTitleEvent(w, "potionDrunk", { negative: false, recipeId: "potion_y" }, NOW);
  assert.ok(w.titles.unlocked.potion_small, "30 瓶应解锁小药瓶");
  assert.ok(!w.titles.unlocked.potion_jar);
  // 战斗：无伤 10 连胜
  for (let i = 0; i < 10; i++) fireTitleEvent(w, "battle", { won: true, noDamage: true, rounds: 3, enemyTier: 1, enemyFamily: "野兽", enemyId: "mouse" }, NOW);
  assert.ok(w.titles.unlocked.no_hit_10);
  assert.equal(w.titles.streaks.winNoHit, 10);
  // 输给野蜂
  fireTitleEvent(w, "battle", { won: false, enemyTier: 1, enemyFamily: "昆虫", enemyId: "bee" }, NOW);
  assert.ok(w.titles.lifeFlags.lostToBee);
  assert.ok(w.titles.unlocked.lost_bee);
  // 城市奇遇
  for (let i = 0; i < 30; i++) fireTitleEvent(w, "cityVisit", { placeId: "fountain", hit: true, positive: true }, NOW);
  assert.ok(w.titles.unlocked.lucky_city);
  // 买卖：冤大头（累计买货 15000）
  for (let i = 0; i < 6; i++) fireTitleEvent(w, "trade", { kind: "buy", gold: 20000, cheap: false }, NOW);
  fireTitleEvent(w, "trade", { kind: "buy", gold: 40000, cheap: false }, NOW);
  assert.ok(w.titles.unlocked.sucker);
  assert.ok(w.titles.unlocked.spendthrift);
  // 盲盒：重复地狱
  for (let i = 0; i < 3; i++) fireTitleEvent(w, "openBox", { gotNew: false }, NOW);
  assert.ok(w.titles.unlocked.repeat_hell);
  // 种地：一次收 10 块地
  fireTitleEvent(w, "garden", { harvestCount: 10 }, NOW);
  assert.ok(w.titles.unlocked.veggie_master);
  // 回笼觉：同一天 3 次
  const dayKey = "2027-01-01";
  for (let i = 0; i < 3; i++) fireTitleEvent(w, "sleepOrRest", { dayKey }, NOW);
  assert.ok(w.titles.unlocked.sleep_in);
  // 跨城
  for (let i = 0; i < 15; i++) fireTitleEvent(w, "crossCity", {}, NOW);
  assert.ok(w.titles.unlocked.sky_walker);
});

test("摸鱼三连：按 travel.history 最后一次出门时间判定并回填", () => {
  const w = blank({ travel: { history: [{ departedAt: NOW - 3 * 86400000 }], current: null } });
  syncTitles(w, NOW);
  assert.ok(w.titles.unlocked.slacker, "3 天没出门应解锁摸鱼");
  assert.ok(!w.titles.unlocked.slacker_pro);
  const w7 = blank({ travel: { history: [{ departedAt: NOW - 7 * 86400000 }], current: null } });
  syncTitles(w7, NOW);
  assert.ok(w7.titles.unlocked.slacker_pro);
  assert.ok(!w7.titles.unlocked.shut_in);
  assert.equal(displayNameWithTitle("鱼鱼", "slacker"), "在家摸鱼的鱼鱼");
  // 出门中 → lazyDays 归 0
  const wOut = blank({ travel: { history: [{ departedAt: NOW - 10 * 86400000 }], current: { departedAt: NOW } } });
  syncTitles(wOut, NOW);
  assert.equal(wOut.titles.stats.lazyDays, 0);
  assert.ok(!wOut.titles.unlocked.slacker);
});

test("健壮性：空对象 / 缺字段 / 坏 payload 都不抛错；重复 sync 幂等", () => {
  for (const garbage of [null, undefined, {}, { titles: null }, { titles: { stats: "x", streaks: [] } }]) {
    assert.doesNotThrow(() => fireTitleEvent(garbage, "brew", { quality: "perfect" }, NOW));
    assert.doesNotThrow(() => syncTitles(garbage, NOW));
    assert.doesNotThrow(() => titlePanel(garbage, NOW));
    assert.doesNotThrow(() => titleBonus(garbage));
  }
  const w = blank();
  ensureTitles(w);
  ensureTitles(w);
  fireTitleEvent(w, "battle", {}, NOW);
  fireTitleEvent(w, "unknown_type", { foo: 1 }, NOW);
  const a = JSON.stringify(w.titles.unlocked);
  syncTitles(w, NOW);
  syncTitles(w, NOW);
  assert.equal(JSON.stringify(w.titles.unlocked), a, "重复 sync 不改情况");
  // 同一事件连发不会重复推 title_unlocked
  const w2 = blank({ achievements: { counters: { killGoblin: 5000 } } });
  const events = [];
  syncTitles(w2, NOW, events);
  const n = events.length;
  syncTitles(w2, NOW, events);
  assert.equal(events.length, n);
  assert.ok(n >= 3, "哥布林三档应一次全解锁");
});
