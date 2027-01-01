# 空書櫃、招牌、分頁牌、名次牌、擺設。書櫃一格一格重複，左右接得起來（接縫藏在立板邊）。
import math
from mathutils import Matrix
import shelf_kit as k
from themes import P, THEMES

T, D = .2, 1.6                     # 層板厚、書櫃深
DIV = {"old": .3, "rental": .2, "lore": .34}


def case(theme, bay, head, rows, crown_only=False):
    """蓋三格，只拍中間那格，光線與接縫才會跟重複排的時候一樣。head＝頂上招牌區的高。"""
    t = THEMES[theme]
    W = lambda ax: k.wood(*t["wood"], axis=ax, rough=t["rough"])
    dark = k.wood(*[k.tone(c, 1, 0, .62 if theme != "rental" else .86) for c in t["wood"]], axis="z", rough=.7)
    dv = DIV[theme] * (.62 if bay < 6 else 1)
    metal = k.mat(t["metal"], .3, .9)
    top = 0.0                       # 第一層的天花板（招牌區底邊）z=0，往下 rows 層
    bot = -P * rows
    for b in (-1, 0, 1):
        x = b * bay
        up = head if theme != "lore" else .1                # 秘卷的拱裡是空的，透出後面的閣樓
        for j in range(4):          # 背板：直的企口板，後面再墊一片，板縫才不會透光
            k.box(x + j * bay / 4 + .004, x + (j + 1) * bay / 4 - .004, D, D + .1, bot - .5, up, dark, .012)
        k.box(x, x + bay, D + .06, D + .12, bot - .5, up, dark, 0)
        for r in range(rows + 1):   # 層板
            z = top - P * r
            y0 = .05 if theme != "rental" else 0
            k.box(x + dv / 2, x + bay - dv / 2, y0, D, z - T, z, W("x"), .018)
            if theme == "rental":   # 層板前緣的金屬標籤軌
                k.box(x + dv / 2, x + bay - dv / 2, -.05, 0, z - T - .02, z + .012, k.mat("#c3c8cc", .28, .85), .008)
                k.box(x + dv / 2, x + bay - dv / 2, -.058, -.05, z - T + .02, z - .03, k.mat("#eef1f3", .5), 0)
            elif theme == "old":    # 線板
                k.box(x + dv / 2, x + bay - dv / 2, -.0, .06, z - T * .78, z - T * .22, W("x"), .025)
            else:
                k.tube([(x, .05, z - T * .5), (x + bay, .05, z - T * .5)], .035, metal)
    for b in (-1, 0, 1, 2):         # 立板
        x = b * bay
        if theme == "rental":
            k.box(x - dv / 2, x + dv / 2, 0, D, bot, head, W("z"), .012)
            k.box(x - .06, x + .06, -.07, .0, bot, top, k.mat("#aeb4ba", .3, .9), .012)
            for q in range(int(P * rows / .18)):
                k.box(x - .016, x + .016, -.073, -.06, top - .14 - q * .18, top - .05 - q * .18, k.mat("#33383d", .8), 0)
        else:
            k.box(x - dv / 2, x + dv / 2, -.06, D, bot, head, W("z"), .02)
            if theme == "old":      # 凹槽柱
                for q in (-.28, 0, .28):
                    k.tube([(x + q * dv, -.07, bot), (x + q * dv, -.07, top - T)], .022, W("z"))
                k.box(x - dv * .62, x + dv * .62, -.13, 0, top - T - .1, top + .08, W("x"), .03)
            else:                   # 細柱＋柱頭
                k.tube([(x, -.12, bot), (x, -.12, top - .3)], dv * .2, W("z"))
                k.lathe([(0, 0), (dv * .5, 0), (dv * .5, .05), (dv * .3, .1), (dv * .3, .16), (dv * .52, .22), (dv * .52, .27), (0, .27)], (x, -.12, top - .33), metal)
    crown(theme, bay, head, dv, W, metal)


def crown(theme, bay, head, dv, W, metal):
    x0, x1 = -bay, 2 * bay
    if theme == "old":
        k.box(x0, x1, .0, .1, 0, head, W("x"), 0)                                   # 素面橫板，放站名與搜尋
        prof = [(.05, 0), (-.16, 0), (-.16, .05), (-.1, .09), (-.1, .13), (.05, .13)]
        k.prism(prof, x0, x1, W("x"), "x", bev=.01)
        z = head - .36
        k.prism([(.1, z), (-.06, z), (-.1, z + .07), (-.2, z + .12), (-.24, z + .2), (-.36, z + .25), (-.4, z + .36), (.1, z + .36)], x0, x1, W("x"), "x", bev=.01)
        for q in range(int((x1 - x0) / .16)):                                       # 齒飾
            k.box(x0 + q * .16 + .03, x0 + q * .16 + .12, -.1, 0, z - .1, z - .01, W("z"), .008)
    elif theme == "rental":
        k.box(x0, x1, .0, .1, 0, head, k.mat("#2f6f63", .55), 0)
        # 上緣日光燈、下緣滑軌與滾輪
        for b in (-1, 0, 1):
            k.tube([(b * bay + .35, -.34, head - .14), ((b + 1) * bay - .35, -.34, head - .14)], .05, k.mat("#f6fbff", .5, emit=3.2))
            for s in (.3, bay - .3):
                k.box(b * bay + s - .07, b * bay + s + .07, -.42, 0, head - .22, head - .06, k.mat("#d5dade", .4, .6), .015)
        k.box(x0, x1, -.44, .0, head - .07, head, k.mat("#cfd5da", .35, .8), .01)
        k.box(x0, x1, -.14, .0, .0, .035, k.mat("#aeb5bb", .28, .9), .006)
        k.box(x0, x1, -.14, -.11, .0, .17, k.mat("#bfc5ca", .28, .9), .008)
        for b in (-1, 0, 1, 2):
            for s in (-.34, .34):
                o = k.lathe([(0, -.03), (.085, -.03), (.085, .03), (0, .03)], (0, 0, 0), k.mat("#5f676e", .4, .7))
                o.matrix_world = Matrix.Translation((b * bay + s, -.17, .09)) @ Matrix.Rotation(math.pi / 2, 4, "X")
    else:
        # 尖拱：拱外是木板，拱裡透出後面的閣樓（網頁把主站同一張背景墊在後面）
        k.box(x0, x1, -.1, .12, -.02, .1, W("x"), .02)
        k.tube([(x0, -.12, .04), (x1, -.12, .04)], .03, metal)
        n = 1
        s = bay / n
        for i in range(-n, 2 * n):
            cx = (i + .5) * s
            arch(cx, s / 2 - .1, .1, head, W)


def arch(cx, half, z0, head, W):
    """一個尖拱的木框與拱肩。"""
    H = head - z0 - .1
    pts = []
    for q in range(25):
        u = q / 24
        x = 1 - u                                                                  # 兩段圓弧交在中間＝尖拱
        pts.append((half * x, z0 + H * math.sqrt(max(0, 4 - (1 + x) ** 2)) / math.sqrt(3)))
    for sgn in (-1, 1):
        edge = [(cx + sgn * x, z) for x, z in pts]
        for (ax, az), (bx, bz) in zip(edge, edge[1:]):                              # 拱肩填木板
            v = [(ax, .0, az), (bx, .0, bz), (bx, .0, head + .02), (ax, .0, head + .02)]
            k.mesh(v, [(0, 1, 2, 3)], W("z"))
        k.tube([(x, -.02, z) for x, z in edge], .055, W("z"))
        k.tube([(cx + (x - cx) * .9, .03, z0 + (z - z0) * .9) for x, z in edge], .022, k.mat("#b08d57", .3, .9))


def sign(theme):
    """站名「台漫榜」。"""
    t = THEMES[theme]
    F = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    if theme == "rental":                                                           # 燈箱
        k.box(-1.15, 1.15, 0, .3, 0, .82, k.mat("#c9ced2", .3, .8), .03)
        k.flat([k.rect(-1.09, .06, 1.09, .76)], F, k.mat("#fff3c4", .5, emit=.75), lift=.004)
        k.flat([k.rect(-1.09, .06, 1.09, .13), k.rect(-1.09, .69, 1.09, .76)], F, k.mat("#d3262b", .5, emit=.5), lift=.006)
        k.htext("台漫榜", t["font"], .56, 0, .2, F, k.mat("#c81e25", .5, emit=.45), lift=.01)
    else:
        m = k.mat("#e2b661" if theme == "old" else "#e0bd7c", .3, .7, emit=.2)
        o = k.htext("台漫榜", t["font"], .72 if theme == "old" else .78, 0, .1, F, m, lift=.03, extrude=.03)
        o.data.bevel_depth, o.data.bevel_resolution = .008, 2
        k.flat([k.rect(-1.05, -.04, 1.05, -.022)], F, m, lift=.004)


def plate(theme, w, h):
    """空白牌子：分頁與名次用，字由網頁疊上去（名次每天換）。"""
    F = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    if theme == "rental":
        k.box(0, w, 0, .02, 0, h, k.mat("#ffd23e", .45), .008)
    else:
        k.box(0, w, 0, .03, 0, h, k.mat("#c79a4b" if theme == "old" else "#d8b271", .4, .6), .014)
        k.flat(k.frame(.03, .03, w - .03, h - .03, .008), F, k.mat("#4a3212", .6), lift=.004)
        for u in (.06, w - .06):
            k.ball(.018, (u, -.004, h / 2), k.mat("#e7c988", .3, .9))


def prop(theme, name):
    if name == "lamp":                                                              # 櫃頂的黃銅畫燈
        br = k.mat("#b98a3e", .28, .9)
        k.tube([(0, .1, .0), (0, -.05, .22), (0, -.4, .34), (0, -.7, .26)], .022, br)
        o = k.lathe([(.0, -.42), (.1, -.42), (.1, .42), (.0, .42)], (0, 0, 0), br, 32)
        o.matrix_world = Matrix.Translation((0, -.72, .2)) @ Matrix.Rotation(math.pi / 2, 4, "Y")
        b = k.lathe([(.0, -.36), (.06, -.36), (.06, .36), (.0, .36)], (0, 0, 0), k.mat("#ffe0a0", .5, emit=6), 24)
        b.matrix_world = Matrix.Translation((0, -.74, .12)) @ Matrix.Rotation(math.pi / 2, 4, "Y")
        return 0
    if name == "vase":
        k.lathe([(0, 0), (.2, 0), (.24, .05), (.36, .34), (.33, .62), (.17, .86), (.14, 1.0), (.19, 1.08), (.17, 1.08), (.12, 1.0), (.1, .9)], (.38, .5, 0), k.mat("#33564f", .18, spec=.7), 56)
        import random
        g = random.Random(4)
        for i in range(9):
            a, h = g.uniform(0, 6.28), g.uniform(.45, .85)
            tip = (.38 + .3 * math.cos(a), .5 + .2 * math.sin(a), 1.02 + h)
            mid = (.38 + .1 * math.cos(a), .5 + .08 * math.sin(a), 1.02 + h * .55)
            k.tube([(.38, .5, .95), mid, tip], .008, k.mat("#6b4f2c", .8))
            for q in range(4):
                u = .45 + .18 * q
                k.ball(.038, tuple(m + (t - m) * (u - .2) for m, t in zip(mid, tip)), k.mat("#c9653a" if q % 2 else "#d8a24a", .7), (1, .6, 1.3))
        return .78
    if name == "clock":
        w = k.wood("#2a1408", "#5b3016", "#8a5228", "x", .35)
        k.box(.02, .98, .3, .62, 0, .12, w, .03)
        k.prism([(.1, .12), (.9, .12), (.9, .62)] + [(.5 + .4 * math.cos(a * math.pi / 18), .62 + .4 * math.sin(a * math.pi / 18)) for a in range(1, 18)] + [(.1, .62)], .33, .6, w, bev=.02)
        g = list(k._group)[-1]; g.matrix_world = Matrix(((1, 0, 0, 0), (0, 0, -1, .93), (0, 1, 0, 0), (0, 0, 0, 1)))
        F = Matrix(((1, 0, 0, .5), (0, 0, -1, .32), (0, 1, 0, .6), (0, 0, 0, 1)))
        k.flat([k.disc(0, 0, .31)], F, k.mat("#b98a3e", .3, .9), lift=.008)
        k.flat([k.disc(0, 0, .275)], F, k.mat("#f3e7c9", .5), lift=.012)
        ink = k.mat("#2b1a0d", .6)
        for i in range(12):
            a = math.pi * i / 6
            k.flat([k.disc(.225 * math.sin(a), .225 * math.cos(a), .022 if i % 3 == 0 else .011, 16)], F, ink, lift=.016)
        for a, L in ((math.radians(305), .13), (math.radians(60), .2)):
            s, c = math.sin(a), math.cos(a)
            k.flat([[(c * .012, -s * .012), (s * L, c * L), (-c * .012, s * .012)][::-1]], F, ink, lift=.02)
        return 1.0
    if name == "plant":                                                             # 塑膠盆的黃金葛
        k.lathe([(0, 0), (.22, 0), (.3, .42), (.33, .42), (.33, .48), (.27, .48), (.26, .4), (0, .4)], (.45, .5, 0), k.mat("#d9583b", .4, spec=.5), 48)
        import random
        g = random.Random(7)
        for i in range(26):
            a, r, h = g.uniform(0, 6.28), g.uniform(.08, .36), g.uniform(.55, 1.15)
            x, y, z = .45 + r * math.cos(a), .5 + r * .7 * math.sin(a), h - r * .5
            k.tube([(.45, .5, .42), (x, y, z)], .007, k.mat("#5d8a3c", .7))
            k.ball(.115, (x, y, z), k.mat("#4f9a46" if i % 3 else "#8cbf55", .45, spec=.5), (g.uniform(.7, 1), .35, g.uniform(.75, 1.15)))
        return .9
    if name == "basket":                                                            # 還書籃
        m = k.mat("#2f7fc4", .4, spec=.5)
        for q in range(5):
            z = .06 + q * .14
            k.box(.02, 1.18, .1, .13, z, z + .07, m, .012)
        for q in range(8):
            k.box(.02 + q * .158, .06 + q * .158, .105, .135, .0, .72, m, .008)
        k.box(.0, 1.2, .08, .15, .68, .76, m, .02)
        k.box(.02, 1.18, .15, .9, 0, .04, m, 0); k.box(.02, 1.18, .88, .92, 0, .7, m, 0)
        k.box(.36, .84, .075, .1, .26, .52, k.mat("#ffffff", .5), .01)
        F = Matrix(((1, 0, 0, .6), (0, 0, -1, .07), (0, 1, 0, .33), (0, 0, 0, 1)))
        k.htext("還書", THEMES[theme]["font"], .19, 0, 0, F, k.mat("#1d4e7c", .6))
        return 1.22
    if name == "candle":                                                            # 三支蠟燭
        br, wax = k.mat("#b08d57", .3, .9), k.mat("#e8d9b4", .55, emit=.12)
        k.lathe([(0, 0), (.3, 0), (.32, .03), (.12, .07), (.05, .12), (.05, .42), (.09, .46), (.0, .48)], (.5, .45, 0), br)
        k.tube([(.14, .45, .6), (.2, .45, .46), (.5, .45, .42), (.8, .45, .46), (.86, .45, .6)], .024, br)
        for x, z, h in ((.14, .6, .42), (.5, .48, .78), (.86, .6, .34)):
            k.lathe([(0, 0), (.1, 0), (.12, .03), (.06, .05), (0, .05)], (x, .45, z), br)
            k.lathe([(0, 0), (.056, 0), (.054, h), (.03, h + .006), (0, h - .01)], (x, .45, z + .04), wax, 24)
            k.tube([(x, .45, z + h), (x + .005, .45, z + h + .09)], .005, k.mat("#1b1512", .9))
            k.lathe([(0, 0), (.022, .03), (.03, .07), (.018, .13), (0, .2)], (x, .44, z + h + .075), k.mat("#ffc062", .5, emit=9), 20)
        return 1.0
    if name == "hourglass":
        br, gl = k.wood("#1a0d06", "#3a2110", "#5e3a1e", "x"), k.mat("#8fa3ad", .08, .0, spec=1)
        for z in (0, .98):
            k.lathe([(0, 0), (.3, 0), (.32, .03), (.3, .08), (0, .08)], (.36, .45, z), br)
        for a in range(3):
            t = math.radians(200 + a * 70)
            k.tube([(.36 + .25 * math.cos(t), .45 + .25 * math.sin(t), .08), (.36 + .25 * math.cos(t), .45 + .25 * math.sin(t), .98)], .02, k.mat("#b08d57", .3, .9))
        k.lathe([(0, .09), (.17, .12), (.19, .25), (.12, .42), (.02, .53), (.12, .64), (.19, .81), (.17, .94), (0, .97)], (.36, .45, 0), gl)
        k.lathe([(0, .09), (.175, .12), (.15, .24), (0, .36)], (.36, .43, 0), k.mat("#d9b36a", .8))
        return .74
    raise KeyError(name)


PROPS = {"old": ["lamp", "vase", "clock"], "rental": ["plant", "basket"], "lore": ["candle", "hourglass"]}
