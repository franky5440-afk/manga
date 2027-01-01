# 一本書＝書背、封面、書頁。同一本書轉三個角度就是三張圖：
#   spine 書背朝外、face 正面擺、pull 被抽出來轉一個角度（封面在左，跟台灣漫畫右翻一致）。
import math, zlib
from mathutils import Matrix, Vector
import shelf_kit as k
from themes import FOIL, FONT, HI, LO, METAL, PALE, SAT


def rnd(s, a, b):
    return a + (b - a) * (zlib.crc32(s.encode()) % 9973) / 9972


def size_of(b):
    """書的長寬厚由 id 決定，每次算都一樣。"""
    if b.get("plain"):
        return b["w"], 1.28, 1.84
    i, n = b["id"], len(b["title"])
    h = rnd(i + "h", 1.64, 1.98)                # 再高就會頂到上一層板
    w = max(rnd(i + "w", .36, .54), .7 if n > 16 else .62 if n > 9 else 0)
    return w, rnd(i + "d", 1.22, 1.34) * h / 1.86, h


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
            u = w * (-.3 + i * .22); t = .03 + .03 * (i % 3)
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
    elif genre == "武俠":                                      # 竹林與月
        b.append(k.disc(cx, h * .58, w * .17))
        for i in range(6):
            u, t, y = w * (.06 + .165 * i), w * (.028 + .012 * (i % 3)), -h * R(f"n{i}", 0, .2)
            while y < h:
                a.append(k.rect(u, y, u + t, y + h * .2)); y += h * .212
            for q in range(2):
                v = h * R(f"l{i}{q}", .1, .7); s = 1 if (i + q) % 2 else -1
                leaf = [(u, v), (u + s * w * .07, v - .005), (u + s * w * .15, v - h * .05), (u + s * w * .06, v - h * .035)]
                a.append(leaf[::-1] if s > 0 else leaf)
    elif genre == "校園":                                      # 教室窗格與時鐘
        for i in range(5):
            for j in range(7):
                u, v, s = w * (.05 + .19 * i), h * (.03 + .14 * j), w * .15
                if abs(u + s / 2 - w * .42) < w * .25 and abs(v + s / 2 - h * .38) < w * .25:
                    continue
                a += k.frame(u, v, u + s, v + s, .014) + [k.rect(u + s / 2 - .005, v, u + s / 2 + .005, v + s), k.rect(u, v + s / 2 - .005, u + s, v + s / 2 + .005)]
        x, y = w * .42, h * .38
        b += k.ring(x, y, w * .17, w * .2) + [k.rect(x - .012, y, x + .012, y + w * .13), k.rect(x, y - .012, x + w * .09, y + .012)]
    elif genre == "恐怖":                                      # 往下滴的痕跡與一隻眼睛
        for i in range(10):
            u, t, v = w * (.03 + .1 * i), w * .032, h * R(f"d{i}", .42, .86)
            a += [k.rect(u, v, u + t * 2, h), k.disc(u + t, v, t, 24)]
        x, y, r = w * .42, h * .22, w * .2
        b += k.ring(x, y - r * .6, r * 1.1, r * 1.17, 32, 148) + k.ring(x, y + r * .6, r * 1.1, r * 1.17, 212, 328) + [k.disc(x, y, r * .3)]
    else:                                                      # 直條
        for i in range(9):
            (a if i % 3 else b).append(k.rect(w * (.06 + .1 * i), 0, w * (.085 + .1 * i), h * (.3 + .36 * abs(math.sin(i * 1.7)))))
    return a, b, c


def luma(hx):
    r, g, b, _ = k.lin(hx)
    return .2126 * r + .7152 * g + .0722 * b


def build(b, kind="spine"):
    w, d, h = size_of(b)
    i, col = b["id"], b["color"]
    plain = b.get("plain")                                     # 素面書：紙書套，沒有字與花紋
    light = not plain and rnd(i + "style", 0, 1) < .2
    hi = HI * (.88 if kind == "face" else 1)                    # 正面受光比書背多，顏色先壓一階
    base = k.tone(col, 1.1, 0, .93) if plain else k.tone(col, SAT, LO, hi)
    while not plain and luma(base) > (.05 if kind == "face" else .074):                     # 黃、綠天生就亮，壓暗一點燙金書名才讀得出來
        hi -= .02
        base = k.tone(col, SAT, min(LO, hi), hi)
    body, ink = PALE if light else (base, FOIL)
    accent = k.tone(col, .4, .62, .8) if light else k.tone(col, .6, .26, .48)
    while not light and luma(accent) > .11:                     # 黃色系的花紋會亮到搶書名
        accent = k.tone(accent, 1, 0, .96)
    cover = k.mat(body, .85 if plain else .42, grain="paper" if plain else "leather")
    ink_m = k.mat(ink, .5) if light else k.mat(ink, .38, .15, .16)
    acc_m = k.mat(accent, .55)
    page = k.mat("#cdb88c", .9, grain="paper")
    # 書背是一段圓弧：兩端接在封面板後面，中間往前凸 sag
    th, e, top = .028, .01 if plain else .044, h - .03                            # 封面板厚、凹槽到書背的距離、書背頂端
    c = w / 2 - e
    sag = c * (.5 if plain else .74)
    R = (c * c + sag * sag) / (2 * sag)
    th0, cy = math.asin(min(1, c / R)), R - sag
    N = 40
    A = [th0 * (2 * j / N - 1) for j in range(N + 1)]
    arc = lambda z, off=lambda t: 0: [(w / 2 + (R + off(t)) * math.sin(t), cy - (R + off(t)) * math.cos(t), z) for t in A]
    edge = lambda q: lambda t: -.035 * (1 - math.sin(q * math.pi / 12))                                # 上下兩端收圓
    k.sheet([arc(.03 * (1 - math.cos(q * math.pi / 12)), edge(q)) for q in range(7)]
            + [arc(top - .03 * (1 - math.cos(q * math.pi / 12)), edge(q)) for q in range(6, -1, -1)], cover)
    k.sheet([arc(top, edge(0)), arc(top - .05, lambda t: -.06)], cover)
    half = R * th0
    maxw, lines, roomy = half * 1.62, 1, light                 # roomy：只留上下兩條橫稜，書名多四成高度
    if not plain and not light and k.fit(b["title"], FONT, h * .53, maxw, 1) < .2:
        roomy = True
    if roomy and k.fit(b["title"], FONT, h * .73, maxw, 1) < maxw * .47:
        lines, maxw = 2, half * 1.78                           # 一行會比兩行還小才拆
    ribs = () if plain else (.1, .9) if roomy else (.1, .2, .8, .9)
    rr = .034
    for z in ribs:                                             # 橫稜：半圓的凸條，往兩側收進凹槽
        k.sheet([arc(h * z - rr * math.cos(q * math.pi / 10), lambda t: -.002 + rr * math.sin(q * math.pi / 10) * (1 - .8 * abs(t / th0) ** 4)) for q in range(11)], cover)
    # 封面、封底、凹槽底、書頁、堵頭布
    deep = .6 if kind == "spine" else d                         # 書背朝外時後半本看不到，做短一點，書頂才不會露出一大截
    for x0 in () if plain else (0, w - th):
        k.box(x0, x0 + th, .0, deep, 0, h, cover, .01)
    if plain:                                                  # 紙書套：一張紙包住整本，上下各印兩條細線
        k.box(e, w - e, 0, deep, 0, top, cover, .008)
        at = k.mark()
        k.flat([k.rect(-half, z, half, z + .007) for z in (.05, .072, top - .057, top - .079)], Matrix(), k.mat(k.tone(col, 1, 0, .5), .8), lift=.002)
        k.bend(at, R, w / 2, cy)
        return w, d, h
    k.box(th * .5, w - th * .5, .05, .09, .01, h - .05, cover, 0)
    k.box(th, w - th, .06, deep - .045, .045, h - .035, page, 0)
    for j in range(12):
        a0, a1 = (th0 * .9 * (2 * q / 12 - 1) for q in (j, j + 1))
        r = R - .05
        k.tube([(w / 2 + r * math.sin(t), cy - r * math.cos(t), top + .004) for t in (a0, (a0 + a1) / 2, a1)], .016, k.mat("#e6d3a4" if j % 2 else "#8c2f2a", .7))
    # 書背的字與線：先排在平面上，再沿弧面彎
    at, flat = k.mark(), Matrix()
    k.flat([k.rect(-half * .96, h * z + q - .0045, half * .96, h * z + q + .0045) for z in ribs for q in (-rr - .016, rr + .016)], flat, ink_m, lift=.002)
    if kind != "face":                                         # 正面擺的書只露出一點圓背，印字會像被切掉
        k.flat(emblem(i, 0, h * (.05 if roomy else .15), min(.042, c * .4)), flat, ink_m, lift=.002)
        if not roomy:
            k.flat(emblem(i + "x", 0, h * .85, min(.042, c * .4)), flat, ink_m, lift=.002)
        k.vtext(b["title"], FONT, 0, h * (.865 if roomy else .765), h * (.135 if roomy else .235), maxw, flat, ink_m, lift=.002, two_below=0 if lines == 1 else 9, center=True, fill=.34 if lines == 2 else .12)
    k.bend(at, R, w / 2, cy)
    # 封面（只有 face、pull 看得到）
    C = CV(d)
    pa, pb, _ = motif(b.get("motif") or (b.get("genre") or [""])[0], d, h, i)
    m0 = .07
    region = (m0, m0, d - m0 - .06, h - m0)
    k.flat(pa, C, acc_m, region, .003)
    k.flat(pb, C, k.mat("#b3996c" if light else "#82672f", .5), region, .005)        # 花紋比書名籤暗，眼睛才會先看到書名
    k.flat(k.frame(m0, m0, d - m0 - .06, h - m0, .012) + k.frame(m0 + .03, m0 + .03, d - m0 - .09, h - m0 - .03, .006), C, ink_m, lift=.006)
    nt = k._measure(k._tokens(b["title"]), FONT)
    two = nt > 7.5
    lw = .48 if two else .28
    lh = min(h - .36, (nt / 2 + .9 if two else nt) * .235 + .16)
    lu, lv1 = d - m0 - .11 - lw, h - m0 - .1
    dark = light or two                                        # 長書名的籤很大，用深色籤配金字，整張封面才不會一片白
    label = k.mat(k.tone(base, 1, 0, .5 if light else .72) if dark else "#f5e6c0", .7)
    lab_ink = k.mat(FOIL if dark else PALE[1], .6)
    k.flat([k.rect(lu, lv1 - lh, lu + lw, lv1)], C, label, lift=.009)
    k.flat(k.frame(lu + .025, lv1 - lh + .025, lu + lw - .025, lv1 - .025, .008), C, lab_ink, lift=.011)
    k.vtext(b["title"], FONT, lu + lw / 2, lv1 - .07, lv1 - lh + .07, lw * .94, C, lab_ink, lift=.013, max_size=.25, two_below=.2 if two else .1, center=True)
    brass = k.mat(k.tone(METAL, 1, 0, .8), .5, .35)                              # 主站那本書的黃銅包角
    for u, v, su, sv in ((0, 0, 1, 1), (0, h, 1, -1), (d - .05, 0, -1, 1), (d - .05, h, -1, -1)):
        tri = [(u, v), (u + su * .24, v), (u + su * .15, v + sv * .15), (u, v + sv * .24)]
        k.flat([tri if su * sv > 0 else tri[::-1]], C, brass, lift=.014)
        k.flat([k.disc(u + su * .06, v + sv * .06, .016, 16)], C, k.mat("#d9c48a", .5, .3), lift=.017)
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


def render(b, kind, path):
    k.begin()
    w, d, h = build(b, kind)
    if kind == "spine":                                        # 前後差一點點，像真的有人拿過；書腳都在層板上
        k.place(Matrix.Translation((0, .1 + rnd(b["id"] + "y", 0, .09), 0)))
        adv = w
    elif kind == "face":                                       # 轉正面，微微往後靠
        k.place(Matrix.Translation((d, 0, 0)) @ Matrix.Rotation(math.pi / 2, 4, "Z"))
        k.place(Matrix.Rotation(-math.radians(5), 4, "X"))
        adv = d + (w / 2 - .044) * .74 + .02                   # 圓背往右凸出去的部分也要佔位子，才不會被隔壁蓋住
    else:                                                      # 抽出來：往前拉再轉開
        k.place(Matrix.Translation((d * math.sin(math.radians(40)), -.9, .06)) @ Matrix.Rotation(math.radians(40), 4, "Z"))
        adv = w
    k.expose(-.35 if kind == "pull" else 0)                    # 抽出來時封面正對主光，壓一點才跟架上同一個亮度
    r = k.shoot(path)
    k.clear()
    return dict(r, adv=round(adv * 100, 2), tall=round(h * 100, 2))
