"""產生 data/ranking.json：主榜（金石堂漫畫月排行）+ 全球榜（AniList trending）。

金石堂只讀公開榜單頁與商品頁的分級欄，不存圖片與文案，規則見 AGENTS.md §7。
只用標準庫，GitHub Actions 不必安裝任何套件。

用法：
  python3 tools/fetch_ranking.py            # 產生 data/ranking.json
  python3 tools/fetch_ranking.py --dry-run  # 只印結果不寫檔
"""
import html
import json
import pathlib
import re
import sys
import time
import unicodedata
import urllib.request
from datetime import datetime, timedelta, timezone

ROOT = pathlib.Path(__file__).resolve().parent.parent
MANGA = ROOT / "data" / "manga.json"
CLASSICS = ROOT / "data" / "classics.json"
ESSENTIALS = ROOT / "data" / "essentials.json"
OUT = ROOT / "data" / "ranking.json"
ZH = ROOT / "data" / "global_zh.json"

TOP_N = 10
SITE = "https://www.kingstone.com.tw"
# 路徑順序不可調換：寫成 rank/hhhh/category/m 之類會拿到別的榜
CHART_URL = SITE + "/bestseller/best/book/rank/m/category/hhhh/"
# 帶可辨識的 UA，不偽裝成瀏覽器（AGENTS.md §7）
UA = "manga-rank/1.0 (https://github.com/franky5440-afk/manga)"
TZ8 = timezone(timedelta(hours=8))


def fetch(url, data=None, headers=None):
    req = urllib.request.Request(url, data=data, headers={"User-Agent": UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def fetch_html(url):
    """抓金石堂網頁。對方偶爾會卡住很久，所以失敗時等一下再試一次。"""
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for attempt in range(2):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8")
        except OSError:
            if attempt:
                raise
            time.sleep(5)


def parse_chart(page):
    """從榜單頁讀出 [{rank, productId, title}]，只取這三項，不留圖片與文案。"""
    rows = []
    for block in page.split('<li class="modProList')[1:]:
        rank = re.search(r'class="modProRank[^"]*">.*?<span>\s*(\d+)\s*</span>', block, re.S)
        name = re.search(r'class="modProName">\s*<a href="/basic/(\d+)/[^"]*">(.*?)</a>', block, re.S)
        if rank and name:
            rows.append({
                "rank": int(rank.group(1)),
                "productId": name.group(1),
                "title": html.unescape(name.group(2)).strip(),
            })
    return rows


def series_name(title):
    """商品名 → 作品名：「獵人 (首刷限定版) 39」→「獵人」。

    「完全版」「愛藏版」是另一套書，保留在名字裡；只有首刷、特裝這類同一集的不同包裝才去掉。
    """
    s = title.strip()
    s = re.sub(r"\s*[（(【][^（）()【】]*(?:首刷|特裝|特別版|限定|附錄|親簽|書盒|套書)[^（）()【】]*[)）】]", " ", s)
    s = re.sub(r"(?<=.)(?:首刷|特裝|特別|限定)[^\s（）()]*版.*$", "", s)
    s = re.sub(r"\s+無修正.*$", "", s).strip()
    single = re.sub(r"\s*(?:[（(]\s*全\s*[)）]|[-－]\s*全)$", "", s)
    if single != s:
        return single.strip() or title  # 單本完結的書沒有集數，後面的數字是書名的一部分
    s = re.sub(r"\s*(?:[（(]\s*完\s*[)）]|(?<=[\d)）])完)$", "", s)
    # 集數只去一次、且前面要有空白或符號，「骷髏13」這種書名本身的數字才不會被吃掉
    num = r"\d+(?:\s*[~～\-－]\s*\d+)?"
    s = re.sub(rf"(?:\s*[（(]\s*{num}\s*完?\s*[)）]|(?:\s+|\s*[-－]){num}|\s+[上中下])$", "", s)
    return s.strip() or title


def is_restricted(page):
    """商品頁的分級欄：限制級 True、其他已知分級 False、沒標或看不懂 None。"""
    m = re.search(r">\s*分級\s*</li>\s*<li[^>]*>\s*([^<]*)", page)
    if not m:
        return None
    if "限制" in m.group(1):
        return True
    return False if re.search("普通|保護|輔導", m.group(1)) else None


def title_key(title):
    """比對書名用：統一全半形與大小寫，去掉空白與標點（怪獸 8 號 ＝ 怪獸8號）。"""
    return "".join(c for c in unicodedata.normalize("NFKC", title).lower() if c.isalnum())


def load_site_books():
    """{比對用書名: (bookId, src)}；書名和別名 aliases 都算。"""
    found = {}
    for src, path in (("manga", MANGA), ("classics", CLASSICS), ("essentials", ESSENTIALS)):
        for b in json.loads(path.read_text(encoding="utf-8")):
            for t in [b["title"], *b.get("aliases", [])]:
                found.setdefault(title_key(t), (b["id"], src))
    return found


def build_tw(old):
    """主榜：金石堂漫畫月排行，同系列合併、排除限制級與沒標分級的，取前 10 部。"""
    books = load_site_books()
    today = datetime.now(TZ8).strftime("%Y%m%d")
    # 同一天重抓時上一份就是今天的榜，拿它比會全部變成持平，所以沿用它當時比出來的名次
    field = "prevRank" if old.get("dataDate") == today else "rank"
    prev = {title_key(r["title"]): r.get(field) for r in old.get("list", [])}

    rows, seen = [], set()
    for item in parse_chart(fetch_html(CHART_URL)):
        name = series_name(item["title"])
        key = title_key(name)
        if key in seen:
            continue
        url = f"{SITE}/basic/{item['productId']}/"
        time.sleep(1)
        if is_restricted(fetch_html(url)) is not False:
            continue
        seen.add(key)
        book_id, src = books.get(key, (None, None))
        rows.append({
            "rank": len(rows) + 1,
            "title": name,
            "chartRank": item["rank"],
            "url": url,
            "bookId": book_id,
            "src": src,
            "prevRank": prev.get(key),
        })
        if len(rows) == TOP_N:
            break
    if len(rows) < TOP_N:
        raise ValueError(f"只讀到 {len(rows)} 部，湊不滿 {TOP_N} 部（網頁可能改版）")
    return {"source": "金石堂漫畫月排行", "sourceUrl": CHART_URL, "dataDate": today, "list": rows}


def load_zh_data():
    """全球榜外文作品的繁中資料（譯名、作者、類型、簡介）。

    全球榜每天換一批書，這些資料不能寫進 ranking.json（那是腳本產物、隔天會被覆蓋），
    所以獨立成一張人工維護的表。採累積式：榜上出現過的書逐步補齊，
    查不到的就只顯示原名，不會擋住當日榜單。
    """
    if not ZH.exists():
        return {}
    try:
        d = json.loads(ZH.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return {}
    return {k: v for k, v in d.items()
            if not k.startswith("_") and isinstance(v, dict)}


def build_global():
    """全球榜：AniList trending 前 10，不限本站書池（純展示，點不進詳情頁）。"""
    zh = load_zh_data()
    query = """
    { Page(page:1, perPage:%d) { media(type:MANGA, sort:TRENDING_DESC, isAdult:false) {
        id title { native romaji english } trending popularity genres countryOfOrigin siteUrl
    } } }""" % TOP_N
    d = fetch(
        "https://graphql.anilist.co",
        data=json.dumps({"query": query}).encode("utf-8"),
        headers={"Content-Type": "application/json", "Accept": "application/json"},
    )
    def num(v):
        # 外部來源的數值會被前端當 HTML 插入，強制轉型擋掉非預期型別
        try:
            return int(v)
        except (TypeError, ValueError):
            return 0

    def text(v):
        return v if isinstance(v, str) else ""

    rows = []
    for i, m in enumerate(d["data"]["Page"]["media"]):
        t = m["title"] or {}
        # 原名、羅馬拼音、英文名依序查表，任一命中即用
        info = {}
        for key in (t.get("native"), t.get("romaji"), t.get("english")):
            if key and isinstance(zh.get(key), dict):
                info = zh[key]
                break
        rows.append({
            "titleZh": text(info.get("titleZh")),
            "authorZh": text(info.get("author")),
            "synopsisZh": text(info.get("synopsis")),
            "genreZh": [text(g) for g in (info.get("genre") or []) if isinstance(g, str)],
            "rank": i + 1,
            "anilistId": num(m.get("id")),
            "title": text(t.get("native") or t.get("romaji") or t.get("english")),
            "romaji": text(t.get("romaji")),
            "trending": num(m.get("trending")),
            "popularity": num(m.get("popularity")),
            "genres": [text(g) for g in (m.get("genres") or []) if isinstance(g, str)],
            "country": text(m.get("countryOfOrigin")),
            "siteUrl": text(m.get("siteUrl")),
        })
    return {
        "source": "AniList trending",
        "sourceUrl": "https://anilist.co",
        "fetchedAt": datetime.now(TZ8).strftime("%Y-%m-%d"),
        "list": rows,
    }


def main():
    dry = "--dry-run" in sys.argv

    old = {}
    if OUT.exists():
        try:
            old = json.loads(OUT.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            pass

    # 任一來源掛掉就沿用上一份（含舊日期），不要讓半份資料覆蓋掉整個檔
    try:
        tw = build_tw(old.get("tw") or {})
    except Exception as e:
        print(f"::warning::金石堂排行抓取失敗，沿用舊資料：{e}", file=sys.stderr)
        tw = old.get("tw")
        if tw is None:
            raise

    try:
        glob = build_global()
    except Exception as e:
        print(f"::warning::全球榜抓取失敗，沿用舊資料：{e}", file=sys.stderr)
        glob = old.get("global")
        if glob is None:
            raise
        # 舊檔沒有 fetchedAt；generatedAt 這次會更新，不先記下來日期就會變成假的
        glob.setdefault("fetchedAt", old.get("generatedAt", "")[:10])

    out = {
        "generatedAt": datetime.now(TZ8).isoformat(timespec="seconds"),
        "tw": tw,
        "global": glob,
    }

    if dry:
        print(json.dumps(out, ensure_ascii=False, indent=2))
        return

    # generatedAt 每次都不同，若不排除它比對，排行沒變也會天天產生一個空 commit
    def payload(d):
        return {k: v for k, v in d.items() if k != "generatedAt"}

    if old and payload(old) == payload(out):
        print("排行無變化，不重寫檔案")
        return

    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"已寫入 {OUT.relative_to(ROOT)}")
    print(f"  金石堂（{tw['dataDate']}）：" + "、".join(f"{r['rank']}.{r['title']}" for r in tw["list"]))
    print("  全球榜：" + "、".join(f"{r['rank']}.{r.get('titleZh') or r['title']}" for r in glob["list"][:5]) + " …")
    todo = [r["title"] for r in glob["list"] if not r.get("synopsisZh")]
    if todo:
        print(f"  ⚠ 尚無中文簡介（{len(todo)} 筆，請補進 data/global_zh.json）：")
        for t in todo:
            print(f"      {t}")


if __name__ == "__main__":
    main()
