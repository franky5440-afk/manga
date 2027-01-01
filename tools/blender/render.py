# 用法（在 repo 根目錄，說明見 README「加一本新書怎麼算圖」）：
#   SHELF_FONTS=<字體資料夾> blender -b --factory-startup -P tools/blender/render.py -- <輸出資料夾> <case|props|books> [書 id,書 id…] [spine,face,pull]
# 書從 data/*.json 批次產生；每本三張：spine、face、pull。草稿可設 SHELF_SAMPLES=16 SHELF_SCALE=1。
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shelf_kit as k, book, case, themes

out, what, *rest = sys.argv[sys.argv.index("--") + 1:]
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
os.makedirs(out, exist_ok=True)
mf_path = os.path.join(out, f"{what}.json")
mf = json.load(open(mf_path)) if os.path.exists(mf_path) else {}


def catalog():
    for f in ("manga", "essentials", "classics"):
        for b in json.load(open(os.path.join(ROOT, "data", f + ".json"), encoding="utf-8")):
            yield b
    # 條漫照資料檔順序排在一起，又多半是奇幻：花紋從自己的類型裡挑，避開前兩本、優先挑用得少的。
    # 只看前面的書，所以新書加在檔案最後面，舊書的花紋不會變
    last, used = ["", ""], {}
    for b in json.load(open(os.path.join(ROOT, "data", "webtoons.json"), encoding="utf-8")):
        g = b["motif"] = min(b["genre"], key=lambda x: (x == last[1], x == last[0], used.get(x, 0)))
        used[g] = used.get(g, 0) + 1
        last = [last[1], g]
        yield b


k.reset()
themes.lights(k, what)
if what == "case":
    for name, bay, head, rows in (("desk", 7.2, 1.5, 3), ("phone", 4.76, 2.5, 3)):
        k.begin()
        case.case(bay, head, rows)
        s, C = case.DIV * (.62 if bay < 6 else 1) / 2, k.COS
        mf[name + "-head"] = k.shoot(f"{out}/{name}-head.png", (-s, -case.T * C, bay - s, head * C))
        for r in range(rows):
            top = -(r * themes.P + case.T) * C
            mf[f"{name}-row{r + 1}"] = k.shoot(f"{out}/{name}-row{r + 1}.png", (-s, top - themes.P * C, bay - s, top))
        k.clear()
elif what == "props":
    for n in case.PROPS:
        k.begin(); adv = case.prop(n)
        mf[n] = dict(k.shoot(f"{out}/{n}.png"), adv=adv * 100); k.clear()
    for n, f in (("sign", case.sign), ("tab", lambda: case.plate(1.06, .36)), ("rank", lambda: case.plate(.62, .26))):
        k.begin(); f(); mf[n] = k.shoot(f"{out}/{n}.png", pad=.01); k.clear()
    themes.lights(k, "books")
    for c, hx in themes.PAPER.items():                         # 素面書，窄的放一行字、寬的放兩行
        for s, w in (("n", .46), ("w", .62)):
            b = dict(id=f"blank-{c}{s}", color=hx, plain=True, w=w)
            mf[b["id"]] = book.render(b, "spine", f"{out}/{b['id']}.png")
else:
    want = set(rest[0].split(",")) if rest and rest[0] != "all" else None
    kinds = rest[1].split(",") if len(rest) > 1 else ("spine", "face", "pull")
    for b in catalog():
        if not want or b["id"] in want:
            for kind in kinds:
                mf.setdefault(b["id"], {})[kind] = book.render(b, kind, f"{out}/{b['id']}-{kind}.png")
json.dump(mf, open(mf_path, "w"), ensure_ascii=False, indent=1)
print("完成", what, len(mf))
