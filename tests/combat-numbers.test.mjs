import test from "node:test";
import assert from "node:assert/strict";
import { fight, scaledDamage, weaponDamage, weaponSkillBonus, WEAPON_SKILL_SCALE, BASE_STATS } from "../src/core/combat.mjs";
import * as A from "../src/core/alchemy.mjs";
import { RECIPES, SKILLS, describeSkill, describeEffect, recipe } from "../src/core/alchemy.mjs";
import { levelGrowth } from "../src/core/levels.mjs";
import { TIER_NORM } from "../src/core/combat.mjs";

const enemy = (extra = {}) => ({ label: "测试怪", hp: 1000000, maxHp: 1000000, atk: 0, mag: 0, def: 0, mdef: 0, spd: 0, ...extra });
const stats = (extra = {}) => ({ hp: 100000, mp: 400, sp: 400, skills: [], ...extra });

test("技能是固定区间加属性，不再把区间乘旧 power", () => {
  const s = SKILLS.sb008;
  assert.equal(s.damageMin, 8);
  assert.equal(s.damageMax, 14);
  assert.equal(s.atkScale, 0.65);
  const low = scaledDamage(s, { atk: 0 }, 0, () => 0);
  const high = scaledDamage(s, { atk: 0 }, 0, () => 1);
  assert.ok(low < high);
  assert.ok(low >= Math.round(s.damageMin * .85));
  const hit = fight(enemy(), stats({ skills: ["sb008"], sp: 100, spRegen: 0, hand: { atk: 100, mag: 0, label: "测试剑" } }), () => 0.5);
  assert.ok(hit.log.some((line) => line.includes("「重击」") && !line.includes(" 1 点")), hit.log.slice(0, 2).join(" / "));
});

test("普攻用武器区间，副手只追加一次50%且不再叠加进主手", () => {
  const hand = { label: "测试剑", atk: 1, mag: 0, damageMin: 200, damageMax: 200 };
  const plain = fight(enemy(), stats({ hand, skills: [] }), () => .5);
  const dual = fight(enemy(), stats({ hand, offhand: { ...hand, label: "副手剑" }, talent: { dualWield: 1 }, skills: [] }), () => .5);
  const first = plain.log.find((line) => line.startsWith("普攻"));
  assert.ok(first.includes("202 点"), first);
  assert.ok(dual.log.some((line) => line.includes("副手追加 100 点（50%）")), dual.log.slice(0, 4).join(" / "));
});

test("MP/SP每回合按上限回复，倒下不回复", () => {
  const hit = fight(enemy(), stats({ skills: ["sb008"], sp: 0, spRegen: .04, mp: 0, mpRegen: .025, hand: { atk: 100, mag: 0, label: "测试剑" } }), () => .5);
  assert.equal(hit.maxSp, 40);
  // 每次「重击」耗 5 体力，maxSp 40 × 4% ⇒ 每回合 +2 ⇒ 每 2 回合能多放一次。回合上限 16 时共 6 次。
  assert.equal(hit.resources.spSpent, 30);
  assert.equal(hit.log.filter((line) => line.startsWith("「重击」")).length, 6);
  assert.equal(hit.spLeft, 2);
  assert.equal(hit.mpLeft, 1 * hit.rounds);
  assert.ok(hit.log.some((line) => line.includes("回合回复 2 点体力")));
});

test("卷轴和炼金装备跨单只怪只使用一次，卷轴优先", () => {
  const alchemy = [{ uid: "g1", recipeId: "gear_bomb", label: "炼金爆弹", use: "burst", damageMin: 100, damageMax: 100, atkScale: 1 }];
  const scrollSpell = { recipeId: "test_scroll", label: "测试卷轴", use: "burst", damageMin: 100, damageMax: 100, magScale: 1, element: "magic" };
  const st = stats({ hp: 100000, atk: 0, mag: 0, alchemyGear: alchemy, scrollSpell });
  const foe = { hp: 100000, maxHp: 100000, atk: 0, mag: 0, def: 0, mdef: 0 };
  const a = fight(enemy(foe), st, () => .5);
  const b = fight(enemy(foe), st, () => .5);
  assert.equal(a.scrollUsed, true);
  assert.equal(a.log.filter((line) => line.includes("「测试卷轴」") && line.includes("点") && !line.includes("敌人")).length, 1, a.log.slice(0, 4).join(" / "));
  assert.equal(b.log.filter((line) => line.includes("测试卷轴")).length, 0);
  assert.equal(a.log.filter((line) => line.startsWith("「炼金爆弹」")).length, 1);
  assert.equal(b.log.filter((line) => line.startsWith("「炼金爆弹」")).length, 0);
});

test("结界只对当前遭遇，下一只怪重新可用但不会继承减伤", () => {
  const gear = [{ uid: "barrier", recipeId: "gear_barrier1", label: "结界", use: "barrier", guard: .5 }];
  const st = stats({ hp: 100000, alchemyGear: gear });
  const a = fight(enemy({ hp: 100000, atk: 100 }), st, () => .5);
  const b = fight(enemy({ hp: 100000, atk: 100 }), st, () => .5);
  assert.ok(a.log.some((line) => line.includes("撑起结界")));
  assert.equal(b.log.some((line) => line.includes("撑起结界")), false);
  assert.ok(a.log.some((line) => line.includes("还手 50 点")), a.log.slice(0, 3).join(" / "));
  assert.ok(b.log.some((line) => line.includes("还手 99 点")), b.log.slice(0, 3).join(" / "));
});

test("治疗不会触发假的1点追加伤害", () => {
  const gear = [{ uid: "heal", recipeId: "gear_heal_crystal", label: "治疗", use: "heal", heal: .1 }];
  const hit = fight(enemy(), stats({ hp: 500, alchemyGear: gear, rndMagic: .2 }), () => .5);
  assert.ok(hit.log.some((line) => line.includes("治疗") && !line.includes("附魔")));
});

test("装备与技能文案展示新区间；等级和T4/T5不再倒挂", () => {
  const sword = RECIPES.find((r) => r[5]?.damageMax && (r[5].slot === "hand" || r[5].slot === "offhand"));
  assert.ok(sword, "武器必须派生伤害区间");
  assert.match(describeEffect(sword[5]), /伤害 \d+~\d+/);
  // 2026-11-25 用户 m14743：描述开头从「基础 X~Y」改成「伤害 X~Y」。
  assert.match(describeSkill("sb008"), /伤害 8~14.*物攻×0\.65/);
  assert.ok(describeSkill("sb005").includes("每场胜利回血"));
  assert.equal(levelGrowth(100).atk, 180);
  assert.equal(levelGrowth(100).def, 120);
  assert.ok(TIER_NORM[4].hp < TIER_NORM[5].hp);
  assert.ok(TIER_NORM[4].mag < TIER_NORM[5].mag);
});

test("三阶四叶草和四至六阶魔女确实拉开普通武器差距", () => {
  const clover = A.recipe("clover_sword_agate");
  const normal3 = A.recipe("gear_silver_axe");
  assert.equal(A.recipeTier("clover_sword_agate"), 3);
  assert.equal(A.weaponKindOf({ ...clover[5], recipeId: clover[0] }), "melee");
  assert.equal(clover[5].attrBoost, .2);
  assert.ok(clover[5].damageMax > normal3[5].damageMax * 1.5);
  for (const t of [4, 5, 6]) {
    const special = RECIPES.find((r) => r[0].startsWith(`witch${t}_`) && r[5]?.slot === "hand");
    assert.ok(special[5].damageMax > DAMAGE_BANDS_FOR_TEST[t - 1][1]);
    assert.ok(special[5].attrBoost >= .2);
  }
});
const DAMAGE_BANDS_FOR_TEST = [[6, 9], [17, 27], [47, 74], [125, 190], [320, 490], [820, 1280]];

test("四叶草赋色派生件继承素坯的兵种与握持，不掉进按属性猜的兜底", () => {
  // 2026-11-24 修：WEAPON_KIND / WEAPON_GRIP 是按 id 写死的表，只登记了 11 张素坯；
  // 77 个赋色派生（clover_orb_agate 这类）查不到就按 atk/mag 猜 ——
  // 生成器又把四叶草洗成单属性（orb 只剩 mag），于是 orb 的 hybrid 塌成 staff、
  // 双手的弓/镰/斧/太刀被猜成单手（白送一个副手位）。现在先剥颜色后缀回查素坯。
  assert.equal(A.weaponBaseId("clover_orb_agate"), "clover_orb");
  assert.equal(A.weaponBaseId("witch4_fire_01"), "witch4_fire_01"); // 魔女线不剥
  const variants = A.CLOVER_VARIANT_ROWS.filter((r) => r[5]?.slot === "hand" || r[5]?.slot === "offhand");
  assert.ok(variants.length >= 70, `四叶草派生件应有 70 件上下，现在 ${variants.length}`);
  for (const [id, , , , , e] of variants) {
    const base = A.weaponBaseId(id);
    assert.notEqual(base, id, `${id} 没剥出素坯 id`);
    assert.equal(A.weaponGripOf(id), A.weaponGripOf(base), `${id} 的握持和素坯 ${base} 不一致`);
    if (e.slot === "hand") {
      const self = { recipeId: id, atk: e.atk, mag: e.mag };
      const baseEff = A.recipe(base)[5];
      assert.equal(A.weaponKindOf(self), A.weaponKindOf({ recipeId: base, atk: baseEff.atk, mag: baseEff.mag }), `${id} 的兵种和素坯 ${base} 不一致`);
    }
  }
  // 具体几个曾经坏掉的：
  const orb = A.recipe("clover_orb_agate")[5];
  assert.equal(A.weaponKindOf({ recipeId: "clover_orb_agate", atk: orb.atk, mag: orb.mag }), "hybrid");
  assert.equal(A.weaponGripOf("clover_orb_agate"), "one");
  assert.equal(A.weaponGripOf("clover_katana_diamond"), "two");
  assert.equal(A.weaponGripOf("clover_bow_agate"), "two");
  assert.equal(A.weaponGripOf("clover_wand_aqua"), "one");
});

test("主手武器的区间会加成到技能上（2026-11-24 用户 m02559 点出的缺口）", () => {
  // 原来 `scaledDamage` 只读技能自己的 damageMin/Max + 面板属性，
  // 主手武器的区间一个字节都不进技能 —— 于是专属武器「同阶 3 倍区间」只有普攻吃得到：
  // T6 换专属普攻 ×3.94，技能「世界终结」只 ×1.07。技能流换武器几乎无感。
  // 现在按「主手区间均值 × WEAPON_SKILL_SCALE」补一份，普攻那边要排除（否则同一把武器算两次）。
  assert.ok(WEAPON_SKILL_SCALE > 0, "系数被改成 0 就等于这个修复被撤掉了");
  const weak = { damageMin: 100, damageMax: 100 };
  const strong = { damageMin: 1000, damageMax: 1000 };
  assert.equal(weaponSkillBonus(null), 0);
  assert.equal(weaponSkillBonus({ atk: 10, mag: 0 }), 0, "老武器没有区间，不该凭空加成");
  // 系数本身会被标定（0.15 → 0.7 是 2026-11-24 用户 m02876 调的），所以断言跟着系数走，别写死数字。
  assert.equal(weaponSkillBonus(weak), Math.round(100 * WEAPON_SKILL_SCALE));
  assert.equal(weaponSkillBonus(strong), Math.round(1000 * WEAPON_SKILL_SCALE));
  assert.ok(weaponSkillBonus(strong) > weaponSkillBonus(weak) * 5, "区间大 10 倍，加成也该大致成比例");

  // 2026-12-06 用户 m00603 / m00618 / m00636 / m00649 把结算改成加法：
  //   物理/战技 = 兵器那一手（区间抽一次）+ 技能本体；
  //   魔法技     = 技能本体（武器伤害一律不加，用户 m00649 原话「魔法技能是不能加武器伤害的」）。
  // 所以这里验的是「加法」这件事，不再是旧的 weaponSkillBonus 折算。
  const phys = Object.values(SKILLS).find((x) => x.kind === "attack" && x.element === "physical" && x.tier === 6)
    || Object.values(SKILLS).find((x) => x.kind === "attack" && x.element === "physical" && x.tier === 5);
  assert.ok(phys, "该有高阶物理攻击技");
  const st = () => ({ atk: 0, mag: 0 });
  const lowP = scaledDamage(phys, st(), 0, () => 0.5, 100);
  const highP = scaledDamage(phys, st(), 0, () => 0.5, 1000);
  assert.ok(highP > lowP * 1.05, `物理技能要吃到兵器那一手：${lowP} → ${highP}`);
  // 兵器那一手是原样加进总攻击的，不是打折折算。
  assert.equal(highP - lowP, Math.round((1000 - 100) * 1), "兵器区间要整份加进去");

  // 魔法技能不许吃武器伤害（用户 m00649）—— 只在真战斗里验，因为闸门在 fight 的结算分支上：
  // 给一把「只有区间、没有 atk/mag」的兵器，普攻会暴涨，魔法技能必须一分不涨。
  const magic = Object.values(SKILLS).find((x) => x.kind === "attack" && x.element === "magic" && x.tier === 6);
  assert.ok(magic, "该有高阶魔法攻击技");
  const bare = { label: "空手", atk: 0, mag: 0 };
  const bigRange = { label: "巨区间兵", atk: 0, mag: 0, damageMin: 1000, damageMax: 1000 };
  const magicHit = (hand) => {
    const r = fight(enemy(), stats({ hp: 100000, mp: 400, hand, skills: [magic.id], sp: 0 }), () => 0.5);
    const line = r.log.find((x) => x.startsWith(`「${magic.label}」`));
    return Number((line || "").match(/(\d+) 点/)?.[1] || 0);
  };
  assert.equal(magicHit(bigRange), magicHit(bare), "魔法技能不许吃武器伤害（用户 m00649）");

  // 普攻不能把同一把武器算两次：不管 stats 里带不带 weaponBonus，结果都一样。
  const plain = (hand) => weaponDamage(hand, { atk: 0, mag: 0, spd: 0, weaponBonus: weaponSkillBonus(hand) }, 0, () => 0.5);
  const plainNoBonus = (hand) => weaponDamage(hand, { atk: 0, mag: 0, spd: 0, weaponBonus: 0 }, 0, () => 0.5);
  assert.equal(plain(strong), plainNoBonus(strong), "普攻的 weaponBonus 必须被忽略，不然同一把武器算两次");
});

test("专属武器的技能补偿只写在它自己身上，普通武器与全局系数不动（2026-11-24 用户 m03027）", () => {
  // 用户原话：「不要改已经改完的技能值，属性值，你要只是修改专属武器的数值」
  // ⇒ 全局 WEAPON_SKILL_SCALE 必须保持 0.15，普通武器一律走它；
  //   四叶草 / 魔女 4~6 阶靠 effect.skillScale 单独抬，且要比全局高。
  assert.equal(WEAPON_SKILL_SCALE, 0.15, "全局系数不许再抬，抬了等于把所有武器和技能手感一起改");

  const RANGE = { damageMin: 1000, damageMax: 1000 };
  const plainHand = { recipeId: "gear_titan_axe", ...RANGE };
  assert.equal(weaponSkillBonus(plainHand), Math.round(1000 * WEAPON_SKILL_SCALE), "普通武器必须走全局系数");

  // 四叶草与魔女四~六阶：每一阶都得带 skillScale，且都高于全局。
  const specials = [
    ...A.CLOVER_VARIANT_ROWS.filter((r) => r[5]?.slot === "hand" && r[5]?.damageMax > 0),
    ...A.RECIPES.filter((r) => /^witch[456]_/.test(r[0]) && r[5]?.slot === "hand"),
  ];
  assert.ok(specials.length > 50, `专属主手应该有几十把，实际 ${specials.length}`);
  for (const row of specials) {
    const scale = Number(row[5]?.skillScale) || 0;
    assert.ok(scale > WEAPON_SKILL_SCALE, `${row[0]} 的 skillScale 应高于全局 0.15，实际 ${scale}`);
  }
  for (const r of A.RECIPES) {
    const e = r[5] || {};
    if (e.slot !== "hand") continue;
    if (/^(clover_|witch[456]_)/.test(r[0])) continue;
    assert.ok(!e.skillScale, `普通武器 ${r[0]} 不该带 skillScale`);
  }

  // 同一把区间，专属因为自带更高系数，加成必须更多 —— 这就是「穿专属技能不再是普攻的零头」。
  // 系数是挂在武器 effect 上、由 effectsOf 透传进 hand 的，所以这里要照实带上 skillScale。
  const specRow = A.recipe("witch6_shadow_01") || A.CLOVER_VARIANT_ROWS[0];
  assert.ok(specRow, "该阶专属主手应该存在");
  const specHand = { recipeId: specRow[0], skillScale: specRow[5].skillScale, ...RANGE };
  assert.ok(
    weaponSkillBonus(specHand) > weaponSkillBonus(plainHand) * 3,
    `专属武器同区间的技能加成该明显高于普通：${weaponSkillBonus(specHand)} vs ${weaponSkillBonus(plainHand)}`,
  );
});

test("攻击技不会只因学会就常驻加攻回血，出手穿透与吸血保留", () => {
  const eff = A.effectsOf({}, new Map(), ["sb047", "sb008"]);
  assert.equal(eff.atk, 0);
  assert.equal(eff.heal, 0);
  assert.equal(eff.pierce, 0);
  const hit = fight(enemy({ def: 200 }), stats({ hand: { label: "测试剑", atk: 100 }, skills: ["sb008"] }), () => .5);
  assert.ok(hit.log.some((line) => line.startsWith("「重击」")), hit.log[0]);
});

test("复合技两段都吃属性，且不低于同阶纯战技的九成", () => {
  // 「战技·X」走两段结算（physical 60% / magic 40%）：magScale 若为 0，魔法段只剩 base×0.4，
  // 整招会比同阶纯战技低 7~20% —— 这是 2026-11-24 修掉的设计缺口。
  const comp = Object.entries(SKILLS).filter(([, s]) => s.kind === "attack" && (s.attr || "").includes("战技·"));
  assert.ok(comp.length >= 20, `复合战技应有一批，现在 ${comp.length} 条`);
  for (const [id, s] of comp) {
    assert.ok(s.atkScale > 0, `${id} ${s.label} 该吃物攻`);
    assert.ok(s.magScale > 0, `${id} ${s.label} 该吃魔攻（原来恒为 0）`);
  }
  // 描述要如实写出两份加成，不能只说物攻。
  // 2026-11-25 用户 m14743：复合技改成「伤害 / 魔伤」两行（按真实结算各自 ×60% / ×40%），
  // 原来那句「基础按物理60%/魔法40%分别过防」被这两行取代。
  const desc = describeSkill("sb048");
  assert.match(desc, /物攻×0\.5/);
  assert.match(desc, /魔攻×0\.15/);
  assert.match(desc, /^伤害 /);
  assert.match(desc, /魔伤 /);

  // 跨系魔法复合（如 烈焰·风暴）走单段、只吃魔攻，不该比同阶纯魔法低超过 10%。
  const cross = Object.entries(SKILLS).filter(([, s]) => s.kind === "attack" && (s.attr || "").includes("·") && !s.attr.includes("战技"));
  assert.ok(cross.length > 0);
  for (const [id, s] of cross) {
    assert.ok(s.magScale >= 0.65, `${id} ${s.label} 双系魔法不该按 hybrid 0.5 挨罚`);
  }
});
