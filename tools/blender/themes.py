# 三個方向的設定：顏色、材質、燈光。字體路徑由環境變數 SHELF_FONTS 指到放字體的資料夾。
import os
F = os.environ.get("SHELF_FONTS", "")
SERIF, SANS, KAI = (os.path.join(F, n) for n in ("serif.ttf", "sans.ttf", "LXGWWenKaiTC-Bold.ttf"))

P = 2.45          # 一層的高度（板頂到板頂，鏡頭看到的是 P × 100 CSS px）
THEMES = {
    "old": dict(font=SERIF, wood=("#1d0e06", "#4a2812", "#7c4a25"), rough=.42, metal="#b98a3e",
                foil="#f1d9a0", alt=("#d8c49a", "#3b2414"), sat=.72, lo=.17, hi=.50, grain="cloth"),
    "rental": dict(font=SANS, wood=("#d3ab74", "#e8c896", "#f6e0b8"), rough=.5, metal="#b9bec4",
                   foil="#ffffff", alt=("#f7f3ea", None), sat=.95, lo=.25, hi=.86, grain=None),
    "lore": dict(font=KAI, wood=("#0b0705", "#22150c", "#40291a"), rough=.5, metal="#b08d57",
                 foil="#e9c988", alt=("#c9b184", "#2b170b"), sat=.68, lo=.12, hi=.36, grain="leather"),
}


def lights(k, theme, case):
    """case=True 是空書櫃，False 是書與擺設（書櫃的明暗由網頁再疊一層，不算進書裡）。"""
    if theme == "old":
        k.world("#ffd9a8", .34)
        k.area((-2.5, -6, 6), (0, 0, 0), 3.5, 420, "#ffe2b8")
        k.area((5, -6, 1), (0, 0, 0), 4, 110, "#ffcf9a")
    elif theme == "rental":
        k.world("#f4f8ff", .62)
        k.area((-2, -6, 7), (0, 0, 0), 5, 430, "#f4f9ff")
        k.area((5, -6, 1), (0, 0, 0), 4, 130, "#ffe6b8")
    else:
        k.world("#a9b6cf", .5 if case else .34)
        if case:                                               # 斜上方的燈會讓下一層整片黑，書櫃改從正前方補
            k.area((2, -9, -3), (2, 0, -3), 8, 520, "#d8c6b0")
        k.area((-3, -6, 6 if not case else 2), (0, 0, 0), 3, 250, "#c9d6ee")
        k.area((4, -4.5, .5), (0, 0, 0), 1.6, 250, "#ffb566")
