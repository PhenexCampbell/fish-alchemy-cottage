"""魔力上限 vs 魔法技能消耗曲线图（2026-11-25 用户 m15697）

数据来自 game/scripts/_mp_curve_data.mjs（真实公式算出来的，不是手填）。
四张子图：
  ① MP 上限曲线（现行 vs 两个提案）
  ② 每阶技能消耗曲线
  ③ 「12 回合一场能放几发」—— 现行 vs 提案
  ④ 天赋对 MP 的影响
"""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path("E:/Other/alchemy-cottage/shots/mp-curve.png")

rows = [
    {"tier": 1, "lv": 1, "cost": 9, "now": 40, "k20": 42, "k25": 43},
    {"tier": 2, "lv": 20, "cost": 15, "now": 56, "k20": 80, "k25": 90},
    {"tier": 3, "lv": 40, "cost": 24, "now": 72, "k20": 120, "k25": 140},
    {"tier": 4, "lv": 60, "cost": 36, "now": 89, "k20": 160, "k25": 190},
    {"tier": 5, "lv": 80, "cost": 53, "now": 105, "k20": 200, "k25": 240},
    {"tier": 6, "lv": 100, "cost": 78, "now": 121, "k20": 240, "k25": 290},
]

W, H = 1280, 1020
BG = (253, 248, 238)
INK = (63, 85, 102)
SUB = (135, 150, 165)
LINE = (227, 214, 191)

C_NOW = (200, 110, 95)
C_K20 = (95, 150, 190)
C_K25 = (95, 170, 130)
C_COST = (170, 130, 190)


def font(size, bold=False):
    names = ["msyhbd.ttc" if bold else "msyh.ttc", "simhei.ttf"]
    for n in names:
        p = Path(r"C:\Windows\Fonts") / n
        if p.exists():
            try:
                return ImageFont.truetype(str(p), size)
            except Exception:
                pass
    return ImageFont.load_default()


f_title = font(30, True)
f_sub = font(16)
f_lab = font(15)
f_axis = font(14)
f_legend = font(15)
f_big = font(20, True)

img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)

d.text((48, 30), "魔力上限 vs 魔法技能消耗", font=f_title, fill=INK)
d.text((48, 70), "真实公式：vitals.mjs 的 MP_BASE=40 + levels.mjs 的 levelGrowth.mag×0.3×1.5", font=f_sub, fill=SUB)
d.text((48, 92), "现行「能放几发」随阶位一路下滑：T1 六发 → T6 只有两发", font=f_sub, fill=(190, 120, 105))

PANELS = [
    (48, 126, 616, 516, "① MP 上限曲线"),
    (664, 126, 1232, 516, "② 魔法技能消耗（每阶中位）"),
    (48, 540, 616, 980, "③ 一场 12 回合能放几发"),
    (664, 540, 1232, 980, "④ 天赋对 MP 的影响（Lv100）"),
]


def panel(box, top=126):
    x0, y0, x1, y1, t = box
    d.rounded_rectangle([x0, y0, x1, y1], radius=16, fill=(255, 252, 245), outline=LINE, width=2)
    d.text((x0 + 20, y0 + 12), t, font=f_big, fill=INK)
    # 绘图区：上面留 top 给标题+图例，下面留 46px 给 x 轴标签
    return x0 + 56, y0 + top, x1 - 24, y1 - 46


def plot(area, series, ymin, ymax, unit="", xlabels=True):
    ax0, ay0, ax1, ay1 = area
    n = len(rows)
    gw, gh = ax1 - ax0, ay1 - ay0
    steps = 4
    for i in range(steps + 1):
        y = ay1 - gh * i / steps
        v = ymin + (ymax - ymin) * i / steps
        d.line([ax0, y, ax1, y], fill=(240, 234, 222), width=1)
        d.text((ax0 - 8, y), f"{v:.0f}", font=f_axis, fill=SUB, anchor="rm")
    if xlabels:
        for i in range(n):
            x = ax0 + gw * i / (n - 1)
            d.text((x, ay1 + 10), f"T{i+1}", font=f_axis, fill=SUB, anchor="ma")
            d.text((x, ay1 + 28), f"Lv{rows[i]['lv']}", font=f_axis, fill=(180, 190, 198), anchor="ma")
    for label, color, vals in series:
        pts = []
        for i, v in enumerate(vals):
            x = ax0 + gw * i / (n - 1)
            y = ay1 - gh * (v - ymin) / max(1e-9, (ymax - ymin))
            pts.append((x, y))
        for i in range(len(pts) - 1):
            d.line([pts[i], pts[i + 1]], fill=color, width=3)
        for (x, y) in pts:
            d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=color)
        x, y = pts[-1]
        d.text((x + 9, y - 9), f"{vals[-1]}{unit}", font=f_axis, fill=color, anchor="lm")


def legend(box, items, cols=1, top=44):
    x0, y0, x1, y1, _ = box
    lx, ly = x0 + 22, y0 + top
    for i, (lab, col) in enumerate(items):
        cx = lx + (i % cols) * 290
        cy = ly + (i // cols) * 24
        d.rounded_rectangle([cx, cy + 3, cx + 20, cy + 13], radius=4, fill=col)
        d.text((cx + 27, cy), lab, font=f_legend, fill=INK)


# ① MP 曲线
a = panel(PANELS[0])
plot(a, [
    ("现行", C_NOW, [r["now"] for r in rows]),
    ("K=2.0", C_K20, [r["k20"] for r in rows]),
    ("K=2.5", C_K25, [r["k25"] for r in rows]),
], 0, 320)
legend(PANELS[0], [("现行（40 + 等级×0.54）", C_NOW), ("提案 K=2.0", C_K20), ("提案 K=2.5", C_K25)])

# ② 消耗曲线
a = panel(PANELS[1])
plot(a, [("消耗", C_COST, [r["cost"] for r in rows])], 0, 100)
legend(PANELS[1], [("每阶魔法技能 cost 中位数（与左边 MP 对照看）", C_COST)])


# ③ 每场能放几发
def casts(mp_list):
    out = []
    for mp, r in zip(mp_list, rows):
        total = mp + round(mp * 0.06) * 11
        out.append(min(12, int(total / r["cost"])))
    return out


a = panel(PANELS[2])
plot(a, [
    ("现行", C_NOW, casts([r["now"] for r in rows])),
    ("K=2.0", C_K20, casts([r["k20"] for r in rows])),
    ("K=2.5", C_K25, casts([r["k25"] for r in rows])),
], 0, 12)
legend(PANELS[2], [
    ("现行 6→5→4→4→3→2", C_NOW),
    ("K=2.0 8→9→8→7→6→5", C_K20),
    ("K=2.5 8→9→9→8→7→6", C_K25),
])

# ④ 天赋影响
a = panel(PANELS[3])
base = 240
bars = [("裸装", base, (203, 199, 190)), ("+魔力涌流 15%", round(base * 1.15), C_K20), ("两者都点", round(base * 1.15), C_K25)]
bx0, by0, bx1, by1 = a
by1 -= 34  # 留标签位
gap = (bx1 - bx0) / len(bars)
bw = gap * 0.5
maxv = 340
for i, (lab, v, col) in enumerate(bars):
    x = bx0 + gap * i + (gap - bw) / 2
    h = (by1 - by0) * v / maxv
    d.rounded_rectangle([x, by1 - h, x + bw, by1], radius=8, fill=col)
    d.text((x + bw / 2, by1 - h - 24), f"{v}", font=f_big, fill=INK, anchor="ma")
    d.text((x + bw / 2, by1 + 10), lab, font=f_lab, fill=SUB, anchor="ma")
d.text((bx0, by1 + 40), "「魔法精通」是降消耗 15%，不提高上限（T6 78→66，多放 1 发）", font=f_lab, fill=SUB)

img.save(OUT)
print("saved", OUT)
