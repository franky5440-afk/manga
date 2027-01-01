# 一本書＝書背、封面、書頁。同一本書轉三個角度就是三張圖：
#   spine 書背朝外、face 正面擺、pull 被抽出來轉一個角度（封面在左，跟台灣漫畫右翻一致）。
import math, zlib
from mathutils import Matrix, Vector
import shelf_kit as k
from themes import THEMES


def rnd(s, a, b):
    return a + (b - a) * (zlib.crc32(s.encode()) % 9973) / 9972


def size_of(b):
    """書的長寬厚由 id 決定，每次算都一樣。"""
    i, n = b["id"], len(b["title"])
    h = rnd(i + "h", 1.64, 1.98)                # 再高就會頂到上一層板
    w = max(rnd(i + "w", .36, .54), .56 if n > 9 else 0)
    return w, rnd(i + "d", 1.22, 1.34) * h / 1.86, h


SP = lambda x, y=0: Matrix(((1, 0, 0, x), (0, 0, -1, y), (0, 1, 0, 0), (0, 0, 0, 1)))      # 書背平面
CV = lambda d: Matrix(((0, 0, -1, 0), (-1, 0, 0, d), (0, 1, 0, 0), (0, 0, 0, 1)))           # 封面平面


def motif(genre, w, h, key):
    """封面圖樣：依類型畫幾何圖形，不畫人物、不仿任何封面。回傳兩色的多邊形。"""
    c, a, b = (0, 0, w, h), [], []
    R = lambda s, x, y: rnd(key + s, x, y)
    cx, cy = w * R("cx", .35, .65), h * R("cy", .36, .5)
    if genre == "冒險":                                        # 海浪
        r = w / 5
        for j in range(5, -1, -1):
            for i in range(-1, 7):
                u, v = i * r * 1.9 + (j % 2) * r * .95, j * r * .62 - r * .5
                for q in (1, .72, .44):
                    (a if q != .72 else b).extend(k.ring(u, v, r * q - .018, r * q, 0, 180, 20))
        b += [k.disc(w * .7, h * .62, w * .13)]
    elif genre in ("戰鬥",):                                   # 斜切
        for i in range(7):
            u = w * (-.3 + i * .22); t = .035 + .05 * (i % 3)
            (a if i % 2 else b).append([(u, 0), (u + t, 0), (u + t + h * .42, h), (u + h * .42, h)])
    elif genre == "熱血":                                      # 放射
        for i in range(24):
            t0, t1 = 2 * math.pi * i / 24, 2 * math.pi * (i + .45) / 24
            a.append([(cx + .24 * w * math.cos(t0), cy + .24 * w * math.sin(t0)), (cx + 3 * math.cos(t0), cy + 3 * math.sin(t0)),
                      (cx + 3 * math.cos(t1), cy + 3 * math.sin(t1)), (cx + .24 * w * math.cos(t1), cy + .24 * w * math.sin(t1))])
        b.append(k.disc(cx, cy, w * .19))
    elif genre == "喜劇":                                      # 圓點
        for i in range(6):
            for j in range(9):
                (a if (i + j) % 3 else b).append(k.disc((i + .5 * (j % 2)) * w / 5, j * w / 5.4, w * (.045 + .03 * ((i * j) % 3))))
    elif genre == "奇幻":                                      # 月與星
        for q in range(4):
            a += k.ring(cx, cy, w * (.2 + .11 * q), w * (.2 + .11 * q) + .012)
        b.append(k.disc(cx, cy, w * .15))
        for i in range(9):
            a += k.star(w * R(f"s{i}", .08, .92), h * R(f"t{i}", .05, .72), w * R(f"r{i}", .025, .06), 4, .3)
    elif genre in ("運動", "競技"):                            # 跑道／球場線
        for q in range(5):
            a += k.ring(w * .5, h * .06, w * (.22 + .17 * q), w * (.22 + .17 * q) + .03, 0, 180)
        b += [k.rect(0, h * .05, w, h * .065), k.disc(w * .5, h * .47, w * .1)]
    elif genre == "科幻":                                      # 網格與軌道
        for i in range(1, 8):
            a += [k.rect(i * w / 8, 0, i * w / 8 + .007, h * .7), k.rect(0, i * h * .7 / 8, w, i * h * .7 / 8 + .007)]
        b += k.ring(cx, cy, w * .24, w * .27) + [k.disc(cx + w * .25, cy, w * .05)]
    elif genre == "懸疑":                                      # 一層一層的方框
        for q in range(6):
            s = w * (.07 + .075 * q)
            (a if q % 2 else b).extend(k.frame(w / 2 - s, h * .38 - s, w / 2 + s, h * .38 + s, .022))
    elif genre == "戀愛":                                      # 花
        for i in range(7):
            u, v, r = w * R(f"f{i}", .08, .9), h * R(f"g{i}", .06, .66), w * R(f"q{i}", .05, .1)
            for p in range(5):
                t = 2 * math.pi * p / 5
                (a if i % 2 else b).append(k.disc(u + r * math.cos(t), v + r * math.sin(t), r * .62, 20))
    elif genre == "治癒":                                      # 山丘
        for j, (q, y) in enumerate(((.9, .02), (.75, -.16), (1.1, -.5))):
            a += k.ring(w * (.2 + .35 * j), h * y, w * q - .02, w * q, 0, 180)
        b.append(k.disc(w * .68, h * .56, w * .1))
    elif genre == "演藝圈":                                    # 聚光
        for i, u in enumerate((.18, .5, .82)):
            (b if i == 1 else a).append([(w * u - .02, h * .72), (w * u + .02, h * .72), (w * u + w * .16, 0), (w * u - w * .16, 0)])
    elif genre == "超自然":                                    # 旋渦
        sp = [(w * (.04 + .0042 * q), math.radians(q * 11)) for q in range(96)]
        for (r, t), (r2, t2) in zip(sp, sp[1:]):
            a.append([(cx + r * math.cos(t), cy + r * math.sin(t)), (cx + (r + .024) * math.cos(t), cy + (r + .024) * math.sin(t)),
                      (cx + (r2 + .024) * math.cos(t2), cy + (r2 + .024) * math.sin(t2)), (cx + r2 * math.cos(t2), cy + r2 * math.sin(t2))])
        b += [k.disc(w * R(f"o{i}", .1, .9), h * R(f"p{i}", .05, .7), w * .028) for i in range(6)]
    else:                                                      # 直條
        for i in range(9):
            (a if i % 3 else b).append(k.rect(w * (.06 + .1 * i), 0, w * (.085 + .1 * i), h * (.3 + .36 * abs(math.sin(i * 1.7)))))
    return a, b, c


def build(b, theme):
    t = THEMES[theme]
    w, d, h = size_of(b)
    i, col = b["id"], b["color"]
    base = k.tone(col, t["sat"], t["lo"], t["hi"])
    pick = rnd(i + "style", 0, 1)
    foil, accent = t["foil"], k.tone(col, .55, .55, .95)
    if theme == "rental":
        light = pick < .42
        body = t["alt"][0] if light else base
        ink = k.tone(col, 1.1, .1, .62) if light else "#ffffff"
        accent = base if light else k.tone(col, .35, .8, 1)
        cover = k.mat(body, .32, spec=.5)
        ink_m, acc_m = k.mat(ink, .45), k.mat(accent, .4)
    else:
        light = pick < .2
        body, ink = (t["alt"][0], t["alt"][1]) if light else (base, foil)
        accent = k.tone(col, .8, .2, .5) if light else k.tone(col, .5, .5, .85)
        cover = k.mat(body, .78 if theme == "old" else .5, grain=t["grain"])
        ink_m = k.mat(ink, .5) if light else k.mat(foil, .38, .35, .16)
        acc_m = k.mat(accent, .55)
    page = k.mat("#efe3c6" if theme != "lore" else "#cdb88c", .9, grain="paper")
    f = t["font"]
    hard = theme != "rental"
    bulge = {"old": .05, "lore": .075, "rental": 0}[theme]
    th = .035 if hard else .012
    # 書背
    if hard:
        N = 18
        arc = [(w * j / N, -bulge * math.sin(math.pi * j / N)) for j in range(N + 1)]
        k.prism(arc + [(w, .05), (0, .05)], 0, h, cover, smooth=True)
        for z in () if theme == "old" else (.1, .9) if light else (.1, .2, .8, .9):          # 皮面書背的橫稜
            k.prism([(x, y - .018) for x, y in arc] + [(w, .03), (0, .03)], h * z - .022, h * z + .022, cover, smooth=True, bev=.01)
    else:
        k.box(0, w, 0, .04, 0, h, cover, .006)
    # 封面、封底、書頁
    for x0 in (0, w - th):
        k.box(x0, x0 + th, .045 if hard else .03, d, 0, h, cover, .008 if hard else .003)
    gap = .045 if hard else .006
    k.box(th, w - th, .04, d - gap, gap, h - gap, page, 0)
    # 書背的字與線
    S = SP(w / 2, -bulge - .002)
    half = w / 2
    if theme == "old":
        m = [(.055, .012), (.085, .006), (h - .067, .012), (h - .091, .006)]
        k.flat([k.rect(-half * .86, v, half * .86, v + q) for v, q in m], SP(w / 2, -bulge * .55), ink_m)
        k.flat(emblem(i, 0, .2, min(.085, half * .5)), S, ink_m)
        k.vtext(b["title"], f, 0, h - .15, .33, w * .9, S, ink_m, max_size=.29)
    elif theme == "lore":
        k.flat([k.rect(-half * .8, h * z + q, half * .8, h * z + q + .008) for z in ((.1, .9) if light else (.1, .2, .8, .9)) for q in (-.045, .037)],
               SP(w / 2, -bulge * .62), ink_m)
        k.flat(emblem(i, 0, h * .15 if not light else h * .05, min(.06, half * .4)), S, ink_m)
        k.flat(emblem(i + "x", 0, h * .85, min(.06, half * .4)) if not light else [], S, ink_m)
        k.vtext(b["title"], f, 0, h * (.775 if not light else .87), h * (.225 if not light else .13), w * .96, S, ink_m, max_size=.30, two_below=.17, center=True)
    else:
        bar = rnd(i + "bar", 0, 1)
        k.flat([k.rect(-half, h - .13, half, h)] if bar < .6 else [k.rect(-half, 0, half, .42)], S, acc_m, lift=.002)
        k.flat([k.rect(-half + .03, .08, half - .03, .33)], S, k.mat("#fdfdf8", .5), lift=.004)      # 出租店的編號貼紙
        k.flat([k.rect(-half + .03, .285, half - .03, .33)], S, k.mat("#d8342c", .5), lift=.005)
        k.htext("%03d" % b["no"], f, min(.15, w * .36), 0, .135, S, k.mat("#22252b", .6), lift=.006)
        k.vtext(b["title"], f, 0, h - .18, .4 if bar < .6 else .46, w * .96, S, ink_m, max_size=.31)
    # 封面（只有 face、pull 看得到）
    C = CV(d)
    pa, pb, clip = motif((b.get("genre") or [""])[0], d, h, i)
    m0 = .07
    region = (m0, m0, d - m0 - (.06 if hard else 0), h - m0) if theme != "rental" else (0, 0, d, h)
    k.flat(pa, C, acc_m, region, .003)
    k.flat(pb, C, ink_m if hard else k.mat(k.tone(col, .8, .5, 1), .4), region, .005)
    if hard:
        k.flat(k.frame(m0, m0, d - m0 - .06, h - m0, .012) + k.frame(m0 + .03, m0 + .03, d - m0 - .09, h - m0 - .03, .006), C, ink_m, lift=.006)
    nt = k._measure(k._tokens(b["title"]), f)
    two = nt > 7.5
    lw = .56 if two else .34
    lh = min(h - .36, (nt / 2 + .9 if two else nt) * .235 + .16)
    lu = d - m0 - (.14 if hard else .1) - lw
    lv1 = h - m0 - .1
    label = k.mat(t["alt"][0] if not light else base, .7)
    lab_ink = k.mat((t["alt"][1] or ink if not light else foil) if theme != "rental" else (k.tone(col, 1.1, .1, .6) if not light else "#ffffff"), .6)
    k.flat([k.rect(lu, lv1 - lh, lu + lw, lv1)], C, label, lift=.009)
    k.flat(k.frame(lu + .025, lv1 - lh + .025, lu + lw - .025, lv1 - .025, .008), C, lab_ink, lift=.011)
    k.vtext(b["title"], f, lu + lw / 2, lv1 - .07, lv1 - lh + .07, lw * .94, C, lab_ink, lift=.013, max_size=.25, two_below=.2 if two else .1, center=True)
    if theme == "lore":                                        # 主站那本書的黃銅包角
        brass = k.mat(t["metal"], .32, .9)
        for u, v, su, sv in ((0, 0, 1, 1), (0, h, 1, -1), (d - .05, 0, -1, 1), (d - .05, h, -1, -1)):
            tri = [(u, v), (u + su * .24, v), (u + su * .15, v + sv * .15), (u, v + sv * .24)]
            k.flat([tri if su * sv > 0 else tri[::-1]], C, brass, lift=.014)
            k.flat([k.disc(u + su * .06, v + sv * .06, .016, 16)], C, k.mat("#e9d9a0", .3, .8), lift=.017)
    return w, d, h


def emblem(key, u, v, r):
    n = zlib.crc32(key.encode()) % 5
    if n == 0:
        return k.star(u, v, r)
    if n == 1:
        return k.ring(u, v, r * .68, r * .9) + [k.disc(u, v, r * .32)]
    if n == 2:
        return [[(u, v - r), (u + r * .62, v), (u, v + r), (u - r * .62, v)]]
    if n == 3:
        return k.star(u, v, r, 4, .3)
    return k.ring(u, v, r * .8, r * .95) + k.star(u, v, r * .62, 6, .5)


def render(b, theme, kind, path):
    k.begin()
    w, d, h = build(b, theme)
    if kind == "spine":
        adv = w
    elif kind == "face":                                       # 轉正面，微微往後靠
        k.place(Matrix.Translation((d, 0, 0)) @ Matrix.Rotation(math.pi / 2, 4, "Z"))
        k.place(Matrix.Rotation(-math.radians(5), 4, "X"))
        adv = d + .05
    else:                                                      # 抽出來：往前拉再轉開
        k.place(Matrix.Translation((d * math.sin(math.radians(40)), -.9, .06)) @ Matrix.Rotation(math.radians(40), 4, "Z"))
        adv = w
    r = k.shoot(path)
    k.clear()
    return dict(r, adv=round(adv * 100, 2), tall=round(h * 100, 2))
