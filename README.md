# 台漫榜

靜態漫畫介紹網站：看台灣書店最近熱賣什麼漫畫，點進去讀各話的劇情摘要。

線上：<https://franky5440-afk.github.io/manga/>

## 頁面

| 頁面 | 內容 |
|---|---|
| `index.html` | 金石堂漫畫月排行前 10 部、書庫精選、AniList 全球榜 |
| `library.html` | 全部的書，可搜尋、依類型與完結狀態篩選 |
| `essentials.html` | 必讀經典：有完整結局的名作 |
| `timeless.html` | 有生之年：長期停更或未完的作品，附作品現況 |
| `manga.html?id=xxx` | 一本書的簡介與章節列表 |
| `chapter.html?id=xxx&ch=N` | 一話的劇情摘要 |

## 在本機開

```bash
python3 -m http.server 8000
# 瀏覽器開 http://localhost:8000/
```

不需要安裝套件，也沒有建置步驟。直接雙擊 HTML 會讀不到資料，要用上面的方式開。

## 排行怎麼來的

`tools/fetch_ranking.py` 每天由 GitHub Actions 跑一次，讀金石堂的公開月排行，合併同系列、排除限制級，
寫進 `data/ranking.json`。名次是金石堂的，本站不自己排。完整規則見 `AGENTS.md` §5。

## 開發

- 改過 `assets/` 底下的檔，跑 `python3 tools/stamp_assets.py` 更新版本參數
- 檢查：`tools/check_*.mjs`、`tools/test_*`（清單見 `AGENTS.md` §8）
- 程式、資料格式與內容規範：`AGENTS.md`；頁面規格：`spec.md`
- `master` 一 push 就上線
