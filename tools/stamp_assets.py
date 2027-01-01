"""把 HTML 引用的 JS／CSS 加上 ?v=<檔案 sha256 前 8 碼>，改過 assets/ 底下的檔就要重跑。

為什麼：GitHub Pages 的快取是 10 分鐘，沒有版本的話，剛上線時瀏覽器會拿新 HTML 配舊 JS。

用法：
  python3 tools/stamp_assets.py          # 更新
  python3 tools/stamp_assets.py --check  # 只檢查，不符就回傳 1
"""
import hashlib
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGES = ["index", "library", "essentials", "timeless", "manga", "chapter"]
REF = re.compile(r'((?:src|href)=")(assets/[^"?]+\.(?:js|css))(?:\?v=[0-9a-f]*)?"')


def stamp(m):
    digest = hashlib.sha256((ROOT / m.group(2)).read_bytes()).hexdigest()[:8]
    return f'{m.group(1)}{m.group(2)}?v={digest}"'


def main():
    check = "--check" in sys.argv
    stale = []
    for name in PAGES:
        path = ROOT / f"{name}.html"
        old = path.read_text(encoding="utf-8")
        new = REF.sub(stamp, old)
        if new != old:
            stale.append(path.name)
            if not check:
                path.write_text(new, encoding="utf-8")
    if check and stale:
        print("版本不符，請跑 python3 tools/stamp_assets.py：" + "、".join(stale))
        return 1
    print("已更新：" + "、".join(stale) if stale else "版本都正確")
    return 0


if __name__ == "__main__":
    sys.exit(main())
