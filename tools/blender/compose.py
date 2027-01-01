# 把算好的空書櫃、書、擺設拼成樣張。拼法就是網頁之後的拼法：書櫃一格一格重複，書用座標擺上去，
# 字（分頁、名次、日期、搜尋）是真的文字。用法（repo 根目錄，不需要 Blender）：
#   python3 tools/blender/compose.py <素材資料夾> <輸出資料夾> <字體資料夾> [倍率，預設 2]
import html, json, math, pathlib, subprocess, sys
ART, OUT, FONTS = (pathlib.Path(a).resolve() for a in sys.argv[1:4])
SCALE = int(sys.argv[4]) if len(sys.argv) > 4 else 2
ROOT = pathlib.Path(__file__).resolve().parents[2]
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
SIN8 = .13917
NAMES = {"old": "1-老書店", "rental": "2-租書店", "lore": "3-秘卷書閣"}
LOOK = {
    "old": dict(font="serif", ink="#f3dfb2", dim="#cdb182", plate="#2b1806", bg="#160b05", tag="#f3dfb2", tagbg="rgba(24,11,3,.72)",
                field="rgba(18,8,2,.62)", line="rgba(214,170,98,.55)", card="#f1e3c3", cardink="#33200f", gap=1, shade=.55),
    "rental": dict(font="sans", ink="#ffffff", dim="#d5ebe4", plate="#3a2a00", bg="#cfc3ab", tag="#1f2a30", tagbg="#ffd23e",
                   field="#ffffff", line="#c7d0d4", card="#ffffff", cardink="#23282c", gap=.5, shade=.3),
    "lore": dict(font="kai", ink="#f0dfb6", dim="#b9a67e", plate="#1d1206", bg="#0d0c10", tag="#e9c988", tagbg="rgba(10,7,5,.75)",
                 field="rgba(10,8,10,.66)", line="rgba(176,141,87,.6)", card="#e2cfa2", cardink="#2b1a0c", gap=1, shade=.6),
}


def books():
    B = {}
    for f in ("manga", "essentials", "classics"):
        for b in json.loads((ROOT / f"data/{f}.json").read_text("utf-8")):
            B[b["id"]] = dict(b, src=f)
    return B


def esc(s):
    return html.escape(str(s), quote=True)


def page(theme, phone, size=None):
    L = LOOK[theme]
    M = {n: json.loads((ART / theme / f"{n}.json").read_text()) for n in ("case", "books", "props")}
    url = lambda n: (ART / theme / f"{n}.png").as_uri()
    B = books()
    tw = json.loads((ROOT / "data/ranking.json").read_text("utf-8"))["tw"]
    ranked = [(x["rank"], x["bookId"]) for x in tw["list"][:10] if x["bookId"]]
    W, H = size or ((390, 844) if phone else (1440, 900))
    z = W / 476 if phone else 1                                                     # 手機一格書櫃剛好等於螢幕寬
    dev = "phone" if phone else "desk"
    cs = M["case"]
    bay, rowh, headh = cs[dev + "-head"]["w"] * z, 245 * .99027 * z, cs[dev + "-head"]["h"] * z
    div = {"old": 30, "rental": 20, "lore": 34}[theme] * (.62 if phone else 1) * z
    nb = -(-W // bay) + 1
    o = []
    img = lambda n, x, y, m, extra="", zz=1, alt="": o.append(
        f'<img src="{url(n)}" alt="{esc(alt)}" style="left:{x:.1f}px;top:{y:.1f}px;width:{m["w"] * zz:.2f}px;{extra}">')
    left = 0
    for b in range(int(nb)):
        img(dev + "-head", left + b * bay - (div / 2 if not phone else 0), 0, cs[dev + "-head"], zz=z)
    rows = 4
    for r in range(rows):
        n = f"{dev}-row{min(r + 1, 3 if not phone else 4)}"
        for b in range(int(nb)):
            img(n, left + b * bay - (div / 2 if not phone else 0), headh + r * rowh, cs[n], zz=z)
    floor = lambda r: headh + (r + 1) * rowh - 20 * .99 * z                      # 第 r 層板頂前緣
    used = {i for _, i in ranked}

    def put(kind_id, kind, x, r, rot=0, zi=2):
        m = M["books"][kind_id][kind]
        rec = {"spine": 14, "face": 30, "pull": 14}[kind] * SIN8 * z               # 書比板邊縮進去一點
        fx, fy = m["ax"] * z, m["ay"] * z
        ex = f"z-index:{zi};transform-origin:{fx:.1f}px {fy:.1f}px;" + (f"transform:rotate({rot}deg);" if rot else "")
        sh = "sh3" if kind == "pull" else "sh"
        o.append(f'<img class="{sh}" src="{url(kind_id + "-" + kind)}" alt="{esc(B[kind_id]["title"])}" style="left:{x - fx:.1f}px;top:{floor(r) - rec - fy:.1f}px;width:{m["w"] * z:.2f}px;{ex}">')
        return m["adv"] * z

    def prop(n, x, r):
        m = M["props"][n]
        o.append(f'<img class="sh" src="{url(n)}" alt="" style="left:{x - m["ax"] * z:.1f}px;top:{floor(r) - 4 * z - m["ay"] * z:.1f}px;width:{m["w"] * z:.2f}px;z-index:2">')
        return m["adv"] * z

    def tag(t, x, r):
        o.append(f'<span class="tag" style="left:{x:.1f}px;top:{floor(r) + 1 * z:.1f}px">{esc(t)}</span>')

    def rank(n, cx, r):
        m = M["props"]["rank"]; w = m["w"] * z * .96
        o.append(f'<span class="rank" style="left:{cx - w / 2:.1f}px;top:{floor(r) - 3 * z:.1f}px;width:{w:.1f}px;height:{m["h"] * z * .96:.1f}px;background-image:url({url("rank")})">第 {n} 名</span>')

    adv = lambda i, kd: M["books"][i][kd]["adv"] * z
    hover = {}

    def fill(b, r, pool, label, start=0, face_at=(3,), hover_at=None, end=None, lean=True):
        """一格：書背、正面、書背…，剩下的寬度給斜靠的書和擺設。"""
        xl = left + b * bay + (div / 2 if not phone else div) + 3 * z
        xr = left + (b + 1) * bay - (div / 2 if not phone else 0) - 3 * z
        x = xl + start
        endw = M["props"][end]["adv"] * z + 8 * z if end else 0
        pool = [i for i in pool if i not in used]
        k, leaning = 0, False
        while pool:
            i = pool[0]
            kd = "face" if k in face_at else "spine"
            a = adv(i, kd)
            room = xr - endw - x
            if lean and kd == "spine" and room < a * 2.35 + 26 * z and room > a + 34 * z and k > 2:
                h = M["books"][i]["spine"]["tall"] * z                            # 最後一本斜靠在前一本上
                deg = min(9, max(4, (room - a) / h * 57.3 * .55))
                put(i, "spine", x + math.sin(math.radians(deg)) * h * .97, r, -deg)
                x += math.sin(math.radians(deg)) * h + a + 6 * z
                used.add(i); leaning = True
                break
            if a > room:
                pool.pop(0)
                if room < 34 * z or not any(adv(j, "spine") <= room for j in pool):
                    break
                continue
            pool.pop(0); used.add(i)
            if k == hover_at:
                hover.update(id=i, x=x, r=r, adv=a); x += a + 6 * z
            else:
                x += put(i, kd, x, r) + (L["gap"] * z if kd == "spine" else 5 * z)
            k += 1
        if end:
            prop(end, max(x + 2 * z, xr - endw + 4 * z) if theme != "rental" else x + 3 * z, r)
        if label:
            tag(label, xl + 2 * z, r)

    man = [i for i, b in B.items() if b["src"] == "manga"]
    on, done = [i for i in man if not B[i]["ended"]], [i for i in man if B[i]["ended"]]
    ess, cla = ([i for i, b in B.items() if b["src"] == s] for s in ("essentials", "classics"))
    P = {"old": ("clock", "vase"), "rental": ("basket", "plant"), "lore": ("candle", "hourglass")}[theme]
    xl = left + (div / 2 if not phone else div) + 3 * z
    x = xl + (6 if not phone else 1)
    for q, (n, i) in enumerate(ranked):
        kd = "face" if q in (0, 2) else "spine"
        a = put(i, kd, x, 0)
        rank(n, x + a / 2 - (2 if kd == "face" else 0), 0)
        x += a + ((20 if not phone else 9) if kd == "spine" or not phone else 9)
    if phone:
        fill(0, 1, on, "連載中", face_at=(3,), hover_at=1, lean=False)
        fill(0, 2, ess, "必讀經典", face_at=(4,))
        fill(0, 3, cla, "有生之年", face_at=(1,))
    else:
        mix = [v for p in zip(done[::3], ess[::3], cla[::3]) for v in p]
        p0 = prop(P[0], x + 2, 0)
        fill(0, 0, mix, "", start=x + p0 + 14 - xl, face_at=(), lean=False)
        fill(1, 0, mix, "書庫精選", face_at=(4,))
        fill(0, 1, on, "連載中", face_at=(3, 6), end=P[1])
        fill(1, 1, done, "已完結", face_at=(7,), hover_at=3)
        fill(0, 2, ess, "必讀經典", face_at=(2,))
        fill(1, 2, cla, "有生之年", face_at=(6,))
        rest = [i for i in B if i not in used]
        fill(0, 3, rest, "", face_at=()); fill(1, 3, rest, "", face_at=())
    # 被抽出來的那本
    i = hover["id"]; b = B[i]
    put(i, "pull", hover["x"] - 8 * z, hover["r"], zi=6)
    pm = M["books"][i]["pull"]
    cardx = hover["x"] - 8 * z + (pm["w"] - pm["ax"]) * z + 6
    cw = 176 if phone else 216
    if cardx + cw > W - 6:
        cardx = hover["x"] - 8 * z - pm["ax"] * z - cw - 6
    st = "連載中" if b.get("ended") is False else "已完結" if b.get("ended") or b["src"] == "essentials" else "停更中"
    # 手機沒有滑鼠：點一下抽出來、說明出現在畫面底部，再點一下進書
    box = "left:8px;right:8px;bottom:8px" if phone else f'left:{cardx:.0f}px;top:{floor(hover["r"]) - 142:.0f}px;width:{cw}px'
    meta = f'{"・".join(b["genre"])}｜{st}'
    info = (f'<u style="float:right;margin-top:12px">看章節劇情 →</u><b>{esc(b["title"])}</b><i>{esc(meta)}</i>' if phone else
            f'<b>{esc(b["title"])}</b><i>{esc(b["author"])}</i><i>{esc(meta)}</i><u>看章節劇情 →</u>')
    o.append(f'<div class="card" style="{box}">{info}</div>')
    if not phone:
        o.append(f'<svg class="cur" style="left:{hover["x"] + 4:.0f}px;top:{floor(hover["r"]) - 74:.0f}px" viewBox="0 0 24 28" width="24"><path d="M3 2l17 14h-8l5 9-4 2-5-9-5 5z" fill="#fff" stroke="#222" stroke-width="1.6"/></svg>')
    # 每層上緣的陰影
    for r in range(rows):
        o.append(f'<div class="rs" style="top:{headh + r * rowh:.1f}px;height:{rowh * .42:.0f}px"></div>')
    d = tw["dataDate"]; date = f"{d[:4]}-{d[4:6]}-{d[6:]}"
    sw = {"old": 190, "rental": 196, "lore": 196}[theme] * (.86 if phone else 1)
    tabs = "".join(f'<a class="{"on" if q == 0 else ""}">{t}</a>' for q, t in enumerate(("每日熱門", "書庫", "必讀經典", "有生之年")))
    lamps = ""
    if theme == "old":
        lm = M["props"]["lamp"]
        for c in ((W / 2,) if phone else (left + bay * .5, left + bay * 1.5)):
            lamps += f'<div class="glow" style="left:{c:.0f}px;top:{4}px"></div><img src="{url("lamp")}" alt="" style="left:{c - lm["w"] / 2 * 1.25:.0f}px;top:{48 if phone else -4}px;width:{lm["w"] * 1.25:.0f}px;z-index:9">'
    extra = {"old": "", "rental": '<div class="warm"></div>', "lore": "".join(
        f'<div class="fire" style="left:{x}px;top:{y}px"></div>' for x, y in (((60, 300), (330, 640)) if phone else ((520, 270), (1380, 760), (640, 520))))}[theme]
    vault = (ROOT.parents[1] / "main-site/bg.webp").as_uri()
    shadev = {"old": .5, "rental": .1, "lore": .5}[theme]
    css = CSS.format(**{**locals(), **L, "F": FONTS.as_uri(), "tabimg": url("tab"), "inkq": "#5d666b" if theme == "rental" else L["dim"],
                        "sh1": f"{2 * z}px {1.5 * z}px {2.5 * z}px", "sh3a": min(.8, L["shade"] + .2), "th": 16 * z, "rk": 25.5 * z,
                        "fs_tag": 11 if phone else 12.5, "fs_rank": 12 if phone else 14, "fs_b": 16 if phone else 18, "round": 19 if theme == "rental" else 4,
                        "tw_": 84 if phone else 100, "th_": 34 if phone else 36, "tfs": 15 if phone else 16, "tg": 5 if phone else 8, "sfs": 12.5 if phone else 14,
                        "gw": 560 if phone else 900, "gh": 620 if phone else 760, "dimtab": {"old": .84, "rental": .97, "lore": .8}[theme]})
    sgn = f'<img class="sign" src="{url("sign")}" alt="台漫榜"'
    q = '<div class="q"{}><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="7" cy="7" r="5"/><path d="M11 11l4 4"/></svg>搜尋書名、作者…</div>'
    src = f'<div class="src"{{}}>金石堂漫畫月排行｜資料日期 {esc(date)}</div>'
    pos = lambda s: f' style="{s}"'
    dy = {"old": 12, "rental": 8, "lore": 12}[theme]
    if phone:
        up = 9 if theme == "rental" else 0                                              # 租書店下緣有滑軌，字往上讓
        hd = sgn + pos(f"left:{(W - sw) / 2 + 3:.0f}px;top:{32 if theme != 'rental' else 19}px") + ">" + q.format(pos(f"left:{75 if theme == 'lore' else 50}px;width:{246 if theme == 'lore' else 294}px;top:{100 - up // 2}px;height:34px")) \
            + f'<div class="tabs"{pos(f"left:22px;top:{142 - up}px")}>{tabs}</div>' + src.format(pos(f"left:0;width:100%;text-align:center;top:{181 - up}px"))
    else:
        l0 = 120 if theme == "lore" else 60
        hd = sgn + pos(f"left:{l0}px;top:{38 + dy - 8}px") + ">" + q.format(pos(f"left:{l0 + sw + 30}px;width:{250 if theme == 'lore' else 300}px;top:{56 + dy - 8}px")) \
            + f'<div class="tabs"{pos(f"left:{W / 2 + 145}px;top:{45 + dy - 8}px")}>{tabs}</div>' + src.format(pos(f"left:{W / 2}px;width:{W / 2}px;text-align:center;top:{93 + dy - 8}px"))
    va = '<div class="vault"></div>' if theme == "lore" else ""
    return f'<!DOCTYPE html><meta charset="utf-8"><style>{css}</style><div id="s">{va}{"".join(o)}{lamps}{extra}<div class="vig"></div><div class="hd">{hd}</div></div>', W, H


CSS = '''
@font-face{{font-family:serif2;src:url({F}/serif.ttf)}}
@font-face{{font-family:sans2;src:url({F}/sans.ttf)}}
@font-face{{font-family:kai2;src:url({F}/LXGWWenKaiTC-Bold.ttf)}}
*{{box-sizing:border-box;margin:0}}
body{{width:{W}px;height:{H}px;overflow:hidden;background:#000;font-family:{font}2;color:{ink}}}
#s{{position:relative;width:{W}px;height:{H}px;overflow:hidden;background:{bg}}}
#s>img,#s>div,#s>span,#s>svg{{position:absolute}}
img{{display:block;max-width:none}}
.sh{{filter:drop-shadow({sh1} rgba(0,0,0,{shade}))}}
.sh3{{filter:drop-shadow(10px 14px 14px rgba(0,0,0,{sh3a}))}}
.rs{{left:0;width:100%;z-index:4;background:linear-gradient(rgba(0,0,0,{shade}),transparent)}}
.tag{{z-index:5;height:{th}px;line-height:{th}px;padding:0 8px;font-size:{fs_tag}px;color:{tag};background:{tagbg};letter-spacing:.12em;border-radius:2px;white-space:nowrap}}
.rank{{z-index:5;background-size:100% 100%;text-align:center;font-size:{fs_rank}px;line-height:{rk}px;color:{plate};filter:drop-shadow(1px 2px 2px rgba(0,0,0,.5))}}
.card{{z-index:7;padding:10px 12px;background:{card};color:{cardink};border-radius:4px;box-shadow:0 8px 22px rgba(0,0,0,.5);font-size:13px;line-height:1.5}}
.card b{{display:block;font-size:{fs_b}px;line-height:1.35}}
.card i{{display:block;font-style:normal;opacity:.82}}
.card u{{display:block;margin-top:5px;text-underline-offset:3px}}
.cur{{z-index:8;filter:drop-shadow(1px 2px 2px rgba(0,0,0,.5))}}
.hd{{z-index:10;left:0;top:0;width:100%;height:{headh}px}}
.hd>*{{position:absolute}}
.sign{{width:{sw}px;filter:drop-shadow(0 3px 4px rgba(0,0,0,.6))}}
.q{{display:flex;align-items:center;gap:8px;height:38px;padding:0 13px;border:1px solid {line};background:{field};border-radius:{round}px;font-size:15px;color:{inkq}}}
.tabs{{display:flex;gap:{tg}px}}
.tabs a{{width:{tw_}px;height:{th_}px;line-height:{th_}px;text-align:center;font-size:{tfs}px;background:url({tabimg}) 0 0/100% 100%;color:{plate};filter:brightness({dimtab}) drop-shadow(0 2px 2px rgba(0,0,0,.45))}}
.tabs a.on{{filter:brightness(1.25) drop-shadow(0 2px 3px rgba(0,0,0,.55))}}
.src{{font-size:{sfs}px;letter-spacing:.03em;text-shadow:0 1px 3px rgba(0,0,0,.8);white-space:nowrap}}
.glow{{z-index:8;width:{gw}px;height:{gh}px;translate:-50% 0;mix-blend-mode:soft-light;background:radial-gradient(50% 62% at 50% 4%,rgba(255,214,140,.95),rgba(255,190,110,.35) 45%,transparent 72%)}}
.warm{{inset:0;z-index:8;mix-blend-mode:multiply;background:radial-gradient(70% 60% at 78% 62%,rgba(255,226,170,.7),transparent 75%)}}
.fire{{z-index:8;width:520px;height:520px;translate:-50% -50%;mix-blend-mode:soft-light;background:radial-gradient(circle,rgba(255,180,90,.95),rgba(255,150,70,.3) 45%,transparent 70%)}}
.vig{{inset:0;z-index:8;background:radial-gradient(ellipse 85% 85% at 50% 42%,transparent 50%,rgba(0,0,0,{shadev}) 115%)}}
.vault{{left:0;top:0;width:100%;height:{headh}px;background:#0d0c10 url({vault}) center 36%/cover no-repeat;filter:brightness(2.1)}}
'''


def main():
    from PIL import Image
    OUT.mkdir(parents=True, exist_ok=True)
    for theme, name in NAMES.items():
        if not (ART / theme / "books.json").exists():
            continue
        for phone in (False, True):
            doc, W, H = page(theme, phone)
            f = ART / f"{theme}-{'phone' if phone else 'desk'}.html"
            f.write_text(doc, "utf-8")
            png = f.with_suffix(".png")
            subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--allow-file-access-from-files", f"--force-device-scale-factor={SCALE}",
                            f"--window-size={max(W, 520)},{H + 100}", f"--screenshot={png}", "--virtual-time-budget=8000", f.as_uri()], check=True, capture_output=True, timeout=120)
            im = Image.open(png).convert("RGB").crop((0, 0, W * SCALE, H * SCALE))
            im.resize((W, H), Image.LANCZOS).save(OUT / f"{name}-{'手機' if phone else '電腦'}.png")
            im.save(png)
            print(name, "手機" if phone else "電腦")


if __name__ == "__main__":
    main()
