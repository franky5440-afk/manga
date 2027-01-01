"""做出書皮與介面標題用的字體 ShelfKai-Bold.ttf：霞鶩文楷 TC 的「為」寫成「爲」，換成同系列霞鶩文楷的寫法，其他字不動。

需要 fonttools；兩個來源字體見 assets/fonts/README.md。
用法：python3 tools/patch_font.py <LXGWWenKaiTC-Bold.ttf> <LXGWWenKai-Medium.ttf> <輸出資料夾>
"""
import pathlib
import sys

from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

CHARS = "為"

base, donor = TTFont(sys.argv[1]), TTFont(sys.argv[2])
glyphs = donor.getGlyphSet()
for ch in CHARS:
    src, dst = donor.getBestCmap()[ord(ch)], base.getBestCmap()[ord(ch)]
    rec, pen = DecomposingRecordingPen(glyphs), TTGlyphPen(None)
    glyphs[src].draw(rec)
    rec.replay(pen)
    base["glyf"][dst] = pen.glyph()
    base["hmtx"][dst] = donor["hmtx"][src]
# 授權規定改過的字體不能沿用原作者保留的名稱
for n in base["name"].names:
    if n.nameID in (1, 3, 4, 6, 16):
        n.string = "ShelfKai-Bold" if n.nameID in (3, 6) else "Shelf Kai"
out = pathlib.Path(sys.argv[3]) / "ShelfKai-Bold.ttf"
base.save(out)
print("換了", CHARS, "→", out)
