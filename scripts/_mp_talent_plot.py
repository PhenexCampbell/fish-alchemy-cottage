"""魔力成长率 vs 魔法消耗率（含魔法天赋）—— 2026-11-25 用户 m16269「你有加上魔法天赋计算吗？」

上一版主曲线是**裸装**（没算天赋），天赋只单独列了一张。这版把天赋并进主曲线：
  天赋「魔力涌流」t_manapool  mpBoost = +15%  →  MP 上限 ×1.15
  天赋「魔法精通」magic_slot6  mpSave  = −15%  →  技能消耗 ×0.85
  两条都点 = 上限 ×1.15 且 消耗 ×0.85

MP 上限 = 40 + round(round(floor(min(100,lv)*1.8) * 0.3 * 1.5)) [× (1+mpBoost)]
技能消耗 = 该等级能学的最高阶 cost 中位数 × (1 - mpSave)
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path("E:/Other/alchemy-cottage/shots/mp-curve-with-talents.png")

MAXLV = 100
TIERS = [(1, 1, 9), (2, 20, 15), (3, 40, 24), (4, 60, 36), (5, 80, 53), (6, 100, 78)]
COST = {t: c for t, _, c in TIERS}
MPBOOST = 0.15   # t_manapool
MPSAVE = 0.15    # magic_slot6


def mp_at(lv, boost=False):
    g = min(MAXLV, lv)
    mag = int(g * 1.8)
    mp = round(mag * 0.3 * 1.5)
    if boost:
        mp = round(mp * (1 + MPBOOST))
    return max(10, 40 + mp)


def tier_at(lv):
    t = 1
    for tier, start, _ in TIERS:
        if lv >= start:
            t = tier
    return t


def cost_at(lv, save=False):
    c = COST[tier_at(lv)]
    return c * (1 - MPSAVE) if save else c


def casts(mp, cost):
    """12 回合一场，每回合末回 6% 上限。"""
    total = mp + round(mp * 0.06) * 11
    return min(12, int(total / cost))


W, H = 1400, 1000
BG = (253, 248, 238)
INK = (63, 85, 102)
SUB = (138, 152, 166)
LINE = (227, 214, 191)
C_BASE = (200, 110, 95)     # 裸装
C_MPB = (95, 150, 190)      # 只点魔力涌流
C_SAVE = (150, 130, 190)    # 只点魔法精通
C_BOTH = (95, 170, 130)     # 两条都点


def font(size, bold=False):
    for n in ("msyhbd.ttc" if bold else "msyh.ttc", "simhei.ttf"):
        p = Path(r"C:\Windows\Fonts") / n
        if p.exists():
            try:
                return ImageFont.truetype(str(p), size)
            except Exception:
                pass
    return ImageFont.load_default()


f_title = font(31, True)
f_sub = font(15)
f_panel = font(20, True)
f_lab = font(14)
f_axis = font(13)
f_leg = font(15)
f_big = font(17, True)
f_note = font(13)

img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)

d.text((48, 28), "魔力上限 vs 魔法消耗（含魔法天赋）", font=f_title, fill=INK)
d.text((48, 70), "魔力涌流 MP 上限 +15%　｜　魔法精通 消耗 −15%　｜　两条都在魔法系天赋树里，各 1 点", font=f_sub, fill=SUB)


def panel(box, title):
    x0, y0, x1, y1 = box
    d.rounded_rectangle([x0, y0, x1, y1], radius=16, fill=(255, 252, 245), outline=LINE, width=2)
    d.text((x0 + 20, y0 + 10), title, font=f_panel, fill=INK)
    return x0 + 70, y0 + 72, x1 - 30, y1 - 50


def axes(area, ymin, ymax, ylab, xmap, xticks):
    ax0, ay0, ax1, ay1 = area
    steps = 5
    for i in range(steps + 1):
        y = ay1 - (ay1 - ay0) * i / steps
        v = ymin + (ymax - ymin) * i / steps
        d.line([ax0, y, ax1, y], fill=(241, 235, 223), width=1)
        d.text((ax0 - 9, y), f"{v:g}", font=f_axis, fill=SUB, anchor="rm")
    for xv, lab in xticks:
        x = xmap(xv)
        d.line([x, ay0, x, ay1], fill=(248, 244, 234), width=1)
        d.text((x, ay1 + 9), lab, font=f_axis, fill=SUB, anchor="ma")
    d.text((ax0 - 46, (ay0 + ay1) / 2), ylab, font=f_axis, fill=SUB, anchor="mm")


def legend(x, y, items, cols=2, cw=330):
    for i, (lab, col) in enumerate(items):
        cx = x + (i % cols) * cw
        cy = y + (i // cols) * 23
        d.rounded_rectangle([cx, cy + 4, cx + 18, cy + 12], radius=4, fill=col)
        d.text((cx + 25, cy), lab, font=f_leg, fill=INK)


LV = list(range(1, MAXLV + 1))

# ── ① MP 上限（4 条线）──────────────────────────────
A1 = [48, 116, 1372, 470]
area1 = panel(A1, "① MP 上限：天赋只把「+15%」这条并上去，形状完全一样")
xmap1 = lambda xv: area1[0] + (area1[2] - area1[0]) * (xv - 1) / 99
a1 = (area1[0], area1[1], area1[2], area1[3])
Y1 = 320
axes(a1, 0, Y1, "魔力点", xmap1, [(1, "Lv1"), (20, "Lv20"), (40, "Lv40"), (60, "Lv60"), (80, "Lv80"), (100, "Lv100")])


def plot(area, ymax, vals, color, width=3):
    pts = [(xmap1(lv), area[3] - (area[3] - area[1]) * v / ymax) for lv, v in zip(LV, vals)]
    for i in range(len(pts) - 1):
        d.line([pts[i], pts[i + 1]], fill=color, width=width)
    return pts


plot(a1, Y1, [mp_at(l) for l in LV], C_BASE)
pb = plot(a1, Y1, [mp_at(l, boost=True) for l in LV], C_MPB)
d.text((pb[-1][0] - 4, pb[-1][1] - 20), f"{mp_at(100, True)}", font=f_big, fill=C_MPB, anchor="ra")
d.text((xmap1(100) - 4, a1[3] - (a1[3] - a1[1]) * mp_at(100) / Y1 + 6), f"{mp_at(100)}", font=f_big, fill=C_BASE, anchor="ra")
legend(A1[0] + 22, A1[1] + 42, [("裸装 MP", C_BASE), ("+ 魔力涌流（×1.15）", C_MPB)], cols=2, cw=250)

# ── ② 技能消耗（2 条线）──────────────────────────
A2 = [48, 486, 1372, 800]
area2 = panel(A2, "② 技能消耗：魔法精通把整条阶梯压低 15%（形状不变）")
a2 = (area2[0], area2[1], area2[2], area2[3])
Y2 = 100


def plot2(area, ymax, vals, color, width=3):
    pts = [(xmap1(lv), area[3] - (area[3] - area[1]) * v / ymax) for lv, v in zip(LV, vals)]
    for i in range(len(pts) - 1):
        d.line([pts[i], pts[i + 1]], fill=color, width=width)
    return pts


axes(a2, 0, Y2, "消耗（点）", xmap1, [(1, "Lv1"), (20, "Lv20"), (40, "Lv40"), (60, "Lv60"), (80, "Lv80"), (100, "Lv100")])
plot2(a2, Y2, [cost_at(l) for l in LV], C_BASE)
ps = plot2(a2, Y2, [cost_at(l, save=True) for l in LV], C_SAVE)
d.text((ps[-1][0] - 4, ps[-1][1] - 18), f"{cost_at(100, True):.0f}", font=f_big, fill=C_SAVE, anchor="ra")
d.text((xmap1(100) - 4, a2[3] - (a2[3] - a2[1]) * COST[6] / Y2 + 6), f"{COST[6]}", font=f_big, fill=C_BASE, anchor="ra")
legend(A2[0] + 22, A2[1] + 42, [("裸装消耗", C_BASE), ("+ 魔法精通（×0.85）", C_SAVE)], cols=2, cw=290)

# ── ③ 能放几发（分组柱状图，一眼看出差距）──────────
A3 = [48, 812, 1372, 972]
area3 = panel(A3, "③ 一场 12 回合能放几发 —— 天赋全开也只从 2 发变 3 发")
ax0, ay0, ax1, ay1 = area3
YMAX3 = 9
# y 轴
for i in range(YMAX3 + 1):
    y = ay1 - (ay1 - ay0) * i / YMAX3
    d.line([ax0, y, ax1, y], fill=(241, 235, 223) if i else (222, 214, 200), width=1)
    d.text((ax0 - 9, y), str(i), font=f_axis, fill=SUB, anchor="rm")

SCEN = [
    ("裸装", C_BASE, lambda lv: casts(mp_at(lv), cost_at(lv))),
    ("+魔力涌流", C_MPB, lambda lv: casts(mp_at(lv, True), cost_at(lv))),
    ("+魔法精通", C_SAVE, lambda lv: casts(mp_at(lv), cost_at(lv, True))),
    ("两个都点", C_BOTH, lambda lv: casts(mp_at(lv, True), cost_at(lv, True))),
]
nT = 6
groupW = (ax1 - ax0) / nT
barW = groupW * 0.19
gapW = groupW * 0.035
for i, (tier, start, _) in enumerate(TIERS):
    lv = min(100, start)
    gx = ax0 + groupW * i + groupW * 0.5
    totalW = 4 * barW + 3 * gapW
    bx = gx - totalW / 2
    for j, (name, col, fn) in enumerate(SCEN):
        v = fn(lv)
        h = (ay1 - ay0) * v / YMAX3
        x = bx + j * (barW + gapW)
        d.rounded_rectangle([x, ay1 - h, x + barW, ay1], radius=3, fill=col)
        d.text((x + barW / 2, ay1 - h - 13), str(v), font=f_lab, fill=col, anchor="ma")
    d.text((gx, ay1 + 8), f"T{tier + 1}", font=f_axis, fill=SUB, anchor="ma")
    d.text((gx, ay1 + 24), f"Lv{lv}", font=f_axis, fill=(186, 195, 202), anchor="ma")

legend(A3[0] + 8, A3[1] + 38, [(n, c) for n, c, _ in SCEN], cols=4, cw=232)

img.save(OUT)
print("saved", OUT)
for name, col, fn in SCEN:
    vals = [fn(min(100, TIERS[t - 1][1])) for t, _, _ in TIERS]
    print(name, vals)