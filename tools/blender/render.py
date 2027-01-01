# 用法（在 repo 根目錄）：
#   SHELF_FONTS=<字體資料夾> blender -b --factory-startup -P tools/blender/render.py -- <輸出資料夾> <old|rental|lore> <case|books|props> [書 id,書 id…]
# 書從 data/*.json 批次產生；每本三張：spine、face、pull。草稿可設 SHELF_SAMPLES=16 SHELF_SCALE=1。
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import shelf_kit as k, book, case, themes
from mathutils import Matrix

out, theme, what, *rest = sys.argv[sys.argv.index("--") + 1:]
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
out = os.path.join(out, theme); os.makedirs(out, exist_ok=True)
mf_path = os.path.join(out, f"{what}.json")
mf = json.load(open(mf_path)) if os.path.exists(mf_path) else {}


def catalog():
    L = []
    for f in ("manga", "essentials", "classics"):
        for b in json.load(open(os.path.join(ROOT, "data", f + ".json"), encoding="utf-8")):
            L.append(dict(id=b["id"], title=b["title"], color=b["color"], genre=b.get("genre"), no=len(L) + 1))
    return L


k.reset()
if what == "case":
    themes.lights(k, theme, True)
    for name, bay, head, rows in (("desk", 7.2, 1.5, 3), ("phone", 4.76, 2.5, 4)):
        k.begin()
        case.case(theme, bay, head, rows)
        s = case.DIV[theme] * (.62 if bay < 6 else 1) / 2 + (.025 if theme == "old" else 0)
        C = k.COS
        mf[name + "-head"] = k.shoot(f"{out}/{name}-head.png", (-s, -case.T * C, bay - s, head * C))
        for r in range(rows):
            top = -(r * themes.P + case.T) * C
            mf[f"{name}-row{r + 1}"] = k.shoot(f"{out}/{name}-row{r + 1}.png", (-s, top - themes.P * C, bay - s, top))
        k.clear()
elif what == "props":
    themes.lights(k, theme, False)
    for n in case.PROPS[theme]:
        k.begin(); adv = case.prop(theme, n)
        mf[n] = dict(k.shoot(f"{out}/{n}.png"), adv=adv * 100); k.clear()
    for n, f in (("sign", lambda: case.sign(theme)), ("tab", lambda: case.plate(theme, 1.06, .36)), ("rank", lambda: case.plate(theme, .62, .26))):
        k.begin(); f(); mf[n] = k.shoot(f"{out}/{n}.png", pad=.01); k.clear()
else:
    themes.lights(k, theme, False)
    want = set(rest[0].split(",")) if rest else None
    kinds = rest[1].split(",") if len(rest) > 1 else ["spine", "face", "pull"]
    for b in catalog():
        if want and b["id"] not in want:
            continue
        for kind in kinds:
            mf.setdefault(b["id"], {})[kind] = book.render(b, theme, kind, f"{out}/{b['id']}-{kind}.png")
json.dump(mf, open(mf_path, "w"), ensure_ascii=False, indent=1)
print("完成", theme, what, len(mf))
