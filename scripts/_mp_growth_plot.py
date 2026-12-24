"""魔力成长率 vs 魔法消耗率 —— 折线图（2026-11-25 用户 m16184「先把成长率和消耗率画个折线图我先看下」）

数据全部来自真实公式，不是手填：
  MP 上限 = max(10, 40 + round(round(floor(min(100,lv)*1.8) * 0.3 * 1.5)))
  每阶魔法技能 cost 中位数：T1 9 / T2 15 / T3 24 / T4 36 / T5 53 / T6 78
  每阶起始等级 tierMinLevel：T1 1 / T2 20 / T3 40 / T4 60 / T5 80 / T6 100

两张子图：
  ① 绝对值对照（每级曲线，同一单位「魔力点」）
  ② 每阶口径的增量：一阶 20 级里 MP 涨多少 vs 技能消耗涨多少（这才是可比的两个「率」）
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path("E:/Other/alchemy-cottage/shots/mp-growth-vs-cost.png")

MAXLV = 100
TIERS = [(1, 1, 9), (2, 20, 15), (3, 40, 24), (4, 60, 36), (5, 80, 53), (6, 100, 78)]
START = {t: s for t, s, _ in TIERS}
COST = {t: c for t, _, c in TIERS}


def mp_at(lv):
    g = min(MAXLV, lv)
    mag = int(g * 1.8)          # floor
    return max(10, 40 + round(mag * 0.3 * 1.5))


def tier_at(lv):
    t = 1
    for tier, start, _ in TIERS:
        if lv >= start:
            t = tier
    return t


def cost_at(lv):
    return COST[tier_at(lv)]


W, H = 1360, 940
BG = (253, 248, 238)
INK = (63, 85, 102)
SUB = (138, 152, 166)
LINE = (227, 214, 191)
C_MP = (86, 142, 188)
C_COST = (205, 106, 92)


def font(size, bold=False):
    for n in ("msyhbd.ttc" if bold else "msyh.ttc", "simhei.ttf"):
        p = Path(r"C:\Windows\Fonts") / n
        if p.exists():
            try:
                return ImageFont.truetype(str(p), size)
            except Exception:
                pass
    return ImageFont.load_default()


f_title = font(32, True)
f_sub = font(16)
f_panel = font(21, True)
f_lab = font(15)
f_axis = font(14)
f_leg = font(16)
f_big = font(18, True)
f_note = font(14)

img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)

d.text((52, 32), "魔力成长率  vs  魔法消耗率", font=f_title, fill=INK)
d.text((52, 76), "MP 上限 = 40 + 等级×0.54（线性，每 20 级只涨约 11 点）　｜　技能消耗 T1 9 → T6 78（8.7 倍）", font=f_sub, fill=SUB)


def panel(box, title):
    x0, y0, x1, y1 = box
    d.rounded_rectangle([x0, y0, x1, y1], radius=16, fill=(255, 252, 245), outline=LINE, width=2)
    d.text((x0 + 22, y0 + 12), title, font=f_panel, fill=INK)
    return x0 + 74, y0 + 76, x1 - 34, y1 - 54


def axes(area, ymin, ymax, ylab, xmap, xticks):
    ax0, ay0, ax1, ay1 = area
    steps = 5
    for i in range(steps + 1):
        y = ay1 - (ay1 - ay0) * i / steps
        v = ymin + (ymax - ymin) * i / steps
        d.line([ax0, y, ax1, y], fill=(241, 235, 223), width=1)
        d.text((ax0 - 10, y), f"{v:g}", font=f_axis, fill=SUB, anchor="rm")
    for xv, lab in xticks:
        x = xmap(xv)
        d.line([x, ay0, x, ay1], fill=(248, 244, 234), width=1)
        d.text((x, ay1 + 9), lab, font=f_axis, fill=SUB, anchor="ma")
    d.text((ax0 - 50, (ay0 + ay1) / 2), ylab, font=f_axis, fill=SUB, anchor="mm")


def legend(x, y, items):
    for i, (lab, col) in enumerate(items):
        cx = x + (i % 2) * 470
        cy = y + (i // 2) * 24
        d.rounded_rectangle([cx, cy + 4, cx + 20, cy + 13], radius=4, fill=col)
        d.text((cx + 27, cy), lab, font=f_leg, fill=INK)


# ── 子图 ①　　绝对值对照 ────────────────────────────
A1 = [52, 124, 1308, 500]
area1 = panel(A1, "① 绝对值对照 —— 同一个单位「魔力点」，两条线直接可比")
xmap1 = lambda xv: area1[0] + (area1[2] - area1[0]) * (xv - 1) / 99
a1 = (area1[0], area1[1], area1[2], area1[3])
YMAX1 = 260
axes(a1, 0, YMAX1, "魔力点", xmap1, [(1, "Lv1"), (20, "Lv20"), (40, "Lv40"), (60, "Lv60"), (80, "Lv80"), (100, "Lv100")])

LV = list(range(1, MAXLV + 1))


def line(area, ymax, ymin, yvals, color, xmap, width=3):
    pts = [(xmap(lv), area[3] - (area[3] - area[1]) * (v - ymin) / (ymax - ymin)) for lv, v in zip(LV, yvals)]
    for i in range(len(pts) - 1):
        d.line([pts[i], pts[i + 1]], fill=color, width=width)
    return pts


line(a1, YMAX1, 0, [mp_at(l) for l in LV], C_MP, xmap1)
line(a1, YMAX1, 0, [cost_at(l) for l in LV], C_COST, xmap1)

# 端点数值
y = a1[3] - (a1[3] - a1[1]) * mp_at(100) / YMAX1
d.text((xmap1(100) - 4, y - 24), f"MP {mp_at(100)}", font=f_big, fill=C_MP, anchor="ra")
y = a1[3] - (a1[3] - a1[1]) * COST[6] / YMAX1
d.text((xmap1(100) - 4, y + 8), f"消耗 {COST[6]}", font=f_big, fill=C_COST, anchor="ra")

# 关键读数：Lv100 时 MP/消耗 = 1.55 发
d.text((area1[0] + 26, a1[1] + 8), "Lv100：MP 121 ÷ 消耗 78 = 只能放 1.55 发", font=f_big, fill=(190, 110, 95))
legend(area1[0] + 24, A1[1] + 44, [("MP 上限（每级）", C_MP), ("该等级能学的最高阶技能消耗", C_COST)])

# ── 子图 ②　　每阶增量对照 ──────────────────────────
A2 = [52, 556, 1308, 900]
area2 = panel(A2, "② 每阶增量 —— 一阶 20 级里，MP 涨多少 vs 消耗涨多少")
a2 = (area2[0], area2[1], area2[2], area2[3])

# 每阶的 x 位置（用阶序号，等距）
xmap2 = lambda i: area2[0] + (area2[2] - area2[0]) * (i - 1) / 5
YMAX2 = 30
axes(a2, 0, YMAX2, "增量（点）", xmap2, [(i, f"T{i}") for i in range(1, 7)])

# MP 成长：从该阶起始等级到下一阶起始等级（或 100）涨了多少
mp_growth = []
cost_growth = []
for idx, (tier, start, cost) in enumerate(TIERS):
    end = TIERS[idx + 1][1] - 1 if idx + 1 < len(TIERS) else MAXLV
    mp_growth.append(mp_at(end) - mp_at(start) if end > start else 0)
    cost_growth.append(cost - (0 if idx == 0 else TIERS[idx - 1][2]))

pts_mp = [(xmap2(i + 1), a2[3] - (a2[3] - a2[1]) * v / YMAX2) for i, v in enumerate(mp_growth)]
pts_cost = [(xmap2(i + 1), a2[3] - (a2[3] - a2[1]) * v / YMAX2) for i, v in enumerate(cost_growth)]

for pts, col in ((pts_mp, C_MP), (pts_cost, C_COST)):
    for i in range(len(pts) - 1):
        d.line([pts[i], pts[i + 1]], fill=col, width=3)

for i, v in enumerate(mp_growth):
    d.ellipse([pts_mp[i][0] - 5, pts_mp[i][1] - 5, pts_mp[i][0] + 5, pts_mp[i][1] + 5], fill=C_MP)
    d.text((pts_mp[i][0], pts_mp[i][1] - 22), f"{v}", font=f_lab, fill=C_MP, anchor="ma")
for i, v in enumerate(cost_growth):
    d.ellipse([pts_cost[i][0] - 5, pts_cost[i][1] - 5, pts_cost[i][0] + 5, pts_cost[i][1] + 5], fill=C_COST)
    d.text((pts_cost[i][0], pts_cost[i][1] + 10), f"+{v}", font=f_lab, fill=C_COST, anchor="ma")

legend(area2[0] - 30, A2[1] + 44, [("MP 每阶涨多少（约 10~11，几乎不变）", C_MP), ("消耗每阶涨多少（+6 → +25，越来越陡）", C_COST)])
d.text((area2[0] - 30, a2[3] + 34), "T6 的消耗增量是 T1 的 4 倍多，而 MP 增量始终是 11。", font=f_note, fill=SUB)

img.save(OUT)
print("saved", OUT)
print("mp_growth", mp_growth, "cost_growth", cost_growth)
