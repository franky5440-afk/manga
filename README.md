# 台漫榜

靜態漫畫介紹網站：看台灣書店最近熱賣什麼漫畫，點進去讀各話的劇情摘要。

線上：<https://franky5440-afk.github.io/manga/>

## 頁面

| 頁面 | 內容 |
|---|---|
| `index.html` | 金石堂漫畫月排行前 10 部、書庫精選、條漫推薦 |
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

## 條漫推薦

`data/webtoons.json` 放全部的書，各有 `releaseDate`，到了那天（台灣日期）網頁自己會顯示，不用排程。欄位與規則見 `AGENTS.md` §11。

## 加一本新書怎麼算圖

新書寫進 `data/*.json` 就會出現在書架上，還沒算圖時是一本素面書加文字書名。要換成正式的書：

1. 準備：Blender 5.3、`cwebp`（`brew install webp`），以及放了 `ShelfKai-Bold.ttf` 的字體資料夾（來源與做法見 `assets/fonts/README.md`）。
2. 算圖，書 id 可以用逗號接好幾本：
   ```bash
   SHELF_FONTS=<字體資料夾> blender -b --factory-startup -P tools/blender/render.py -- <輸出資料夾> books <書 id>
   ```
3. 壓成 WebP 放進 `assets/shelf/books/`，尺寸寫進 `assets/js/shelf-data.js`：`python3 tools/blender/pack.py <輸出資料夾>`
4. 更新版本號：`python3 tools/stamp_assets.py`

書的顏色取自 `color`、封面花紋取自第一個 `genre`（條漫從自己的類型裡挑，避開前兩本，所以新書要加在檔案最後面）、大小由 `id` 決定，不用另外設計。
整座書櫃重算把 `books` 換成 `case`（木頭）或 `props`（擺設、招牌、素面書）。`assets/shelf/vault.webp` 是主站背景圖裁一段調亮，不經過 Blender。
