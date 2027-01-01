# 秘卷書閣的顏色、材質、燈光。字體路徑由環境變數 SHELF_FONTS 指到放字體的資料夾。
import os
FONT = os.path.join(os.environ.get("SHELF_FONTS", ""), "LXGWWenKaiTC-Bold.ttf")

P = 2.45          # 一層的高度（板頂到板頂，鏡頭看到的是 P × 100 CSS px）
WOOD = ("#24150c", "#4d301c", "#7a5032")
METAL, FOIL = "#b08d57", "#ffe9b4"
PALE = ("#dcc69a", "#2b170b")                 # 淺色書皮與它的字
SAT, LO, HI = .72, .23, .48                   # 書皮顏色：彩度倍率、明度範圍。再亮，燙金書名的對比就不夠
# 素面書（榜單上本站沒收錄的、新書還沒算圖的）：牛皮紙、灰藍紙、淺橄欖紙書套，字由網頁疊上去
PAPER = {"a": "#c6a673", "b": "#9fb0ad", "c": "#aeb08a"}


def lights(k, what):
    """what：case 空書櫃、props 擺設、books 書（層板下的陰影由網頁再疊一層，不算進書裡）。"""
    k.unlight()
    if what == "books":                       # 主光在左前方，圓的書背才有亮帶、右側才會暗下去
        k.world("#cfd3dc", .17)
        k.area((-9, -7, 4), (0, 0, .9), 3, 2700, "#fff0dc")
        k.area((2, -12, 2), (0, 0, .9), 4, 260, "#ffd9b0")
        return
    case = what == "case"
    k.world("#cfd3dc", .62 if case else .6)
    if case:                                  # 斜上方的燈會讓下一層整片黑，書櫃改從正前方補
        k.area((2, -9, -3), (2, 0, -3), 8, 520, "#d8c6b0")
    k.area((-3, -6, 2 if case else 6), (0, 0, 0), 3, 330, "#e6e6ee")
    k.area((4, -4.5, .5), (0, 0, 0), 1.6, 300, "#ffc489")
