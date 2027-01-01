"""把霞鶩文楷 TC 縮成只含網站介面用字的網頁字體 assets/fonts/shelf-kai.woff2。

介面文字（HTML、app.js 裡的字串）改過才要重跑。需要 fonttools 與 brotli；字體來源見 assets/fonts/README.md。
用法：python3 tools/build_font.py <ShelfKai-Bold.ttf>（由 tools/patch_font.py 做出來）
"""
import pathlib
import re
import sys

from fontTools import subset

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "assets/fonts/shelf-kai.woff2"


def ui_text():
    text = "".join(p.read_text("utf-8") for p in ROOT.glob("*.html"))
    for line in (ROOT / "assets/js/app.js").read_text("utf-8").splitlines():
        text += re.sub(r"(^|\s)//.*", "", line)
    return set(text) | set(map(chr, range(32, 127)))


def main():
    opt = subset.Options()
    opt.flavor = "woff2"
    opt.layout_features = ["kern", "vert"]
    font = subset.load_font(sys.argv[1], opt)
    s = subset.Subsetter(opt)
    s.populate(unicodes=[ord(c) for c in ui_text() if c.isprintable()])
    s.subset(font)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    subset.save_font(font, str(OUT), opt)
    print(len(font.getBestCmap()), "字", round(OUT.stat().st_size / 1024), "KB")


if __name__ == "__main__":
    main()
