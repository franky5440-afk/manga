# 空書櫃、招牌、分頁牌、名次牌、擺設。書櫃一格一格重複，左右接得起來（接縫藏在立板邊）。
import math
from mathutils import Matrix
import shelf_kit as k
from themes import FONT, METAL, P, WOOD

T, D = .2, 1.6                     # 層板厚、書櫃深
DIV = .34                          # 立板寬，手機版乘 .62


def case(bay, head, rows):
    """蓋三格，只拍中間那格，光線與接縫才會跟重複排的時候一樣。head＝頂上招牌區的高。"""
    W = lambda ax: k.wood(*WOOD, axis=ax)
    dark = k.wood(*[k.tone(c, 1, 0, .62) for c in WOOD], axis="z", rough=.7)
    dv = DIV * (.62 if bay < 6 else 1)
    metal = k.mat(METAL, .3, .9)
    bot = -P * rows                 # 第一層的天花板（招牌區底邊）z=0，往下 rows 層
    for b in (-1, 0, 1):
        x = b * bay                 # 背板只到拱腳：拱裡是空的，透出後面的閣樓
        for j in range(4):          # 直的企口板，後面再墊一片，板縫才不會透光
            k.box(x + j * bay / 4 + .004, x + (j + 1) * bay / 4 - .004, D, D + .1, bot - .5, .1, dark, .012)
        k.box(x, x + bay, D + .06, D + .12, bot - .5, .1, dark, 0)
        for r in range(rows + 1):   # 層板
            z = -P * r
            k.box(x + dv / 2, x + bay - dv / 2, .05, D, z - T, z, W("x"), .018)
            k.tube([(x, .05, z - T * .5), (x + bay, .05, z - T * .5)], .035, metal)
    for b in (-1, 0, 1, 2):         # 立板、細柱、柱頭
        x = b * bay
        k.box(x - dv / 2, x + dv / 2, -.06, D, bot, head, W("z"), .02)
        k.tube([(x, -.12, bot), (x, -.12, -.3)], dv * .2, W("z"))
        k.lathe([(0, 0), (dv * .5, 0), (dv * .5, .05), (dv * .3, .1), (dv * .3, .16), (dv * .52, .22), (dv * .52, .27), (0, .27)], (x, -.12, -.33), metal)
    # 尖拱：拱外是木板，拱裡透出後面的閣樓（網頁把 vault.webp 墊在後面）
    k.box(-bay, 2 * bay, -.1, .12, -.02, .1, W("x"), .02)
    k.tube([(-bay, -.12, .04), (2 * bay, -.12, .04)], .03, metal)
    for i in (-1, 0, 1):
        arch((i + .5) * bay, bay / 2 - .1, .1, head, W)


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


F = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def sign():
    """站名「台漫榜」。"""
    m = k.mat("#e0bd7c", .3, .7, emit=.2)
    o = k.htext("台漫榜", FONT, .78, 0, .1, F, m, lift=.03, extrude=.03)
    o.data.bevel_depth, o.data.bevel_resolution = .008, 2
    k.flat([k.rect(-1.05, -.04, 1.05, -.022)], F, m, lift=.004)


def plate(w, h):
    """空白牌子：分頁與名次用，字由網頁疊上去（名次每天換）。"""
    k.box(0, w, 0, .03, 0, h, k.mat("#d8b271", .4, .6), .014)
    k.flat(k.frame(.03, .03, w - .03, h - .03, .008), F, k.mat("#4a3212", .6), lift=.004)
    for u in (.06, w - .06):
        k.ball(.018, (u, -.004, h / 2), k.mat("#e7c988", .3, .9))


def prop(name):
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


PROPS = ["candle", "hourglass"]
