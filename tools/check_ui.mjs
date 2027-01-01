// check_ui.mjs — 秘卷書閣版的介面契約測試，本機執行：node tools/check_ui.mjs
// 靜態檢查 HTML／CSS，並用 render_page.mjs 跑 app.js 看 render 結果。
// 外觀好不好看不在這裡驗（review 端截圖），這裡只釘「結構與規則」。
import { read, render as renderPage, booksIn } from './render_page.mjs';

let failed = 0;
async function test(name, fn) {
  try { await fn(); console.log('PASS', name); }
  catch (e) { failed++; console.log('FAIL', name, '\n   ', e.message); }
}
function ok(cond, msg) { if (!cond) throw new Error(msg); }

const PAGES = ['index.html', 'library.html', 'essentials.html', 'timeless.html', 'manga.html', 'chapter.html'];

// ── CSS ───────────────────────────────────────────────────
const css = read('assets/css/shelf.css');
await test('shelf.css 固定深色：不跟系統切換、宣告 color-scheme: dark', () => {
  ok(!/prefers-color-scheme/.test(css), '有 prefers-color-scheme 區塊');
  ok(/color-scheme\s*:\s*dark\s*;/.test(css), '缺少 color-scheme: dark');
});
await test('shelf.css 不載入外部資源，字體只用 repo 裡的檔', () => {
  ok(!/@import|url\(\s*['"]?(https?:|\/\/)/i.test(css), '有外部資源');
  for (const [, u] of css.matchAll(/url\("([^"]+)"\)/g)) read('assets/css/' + u);   // 檔案不在就會丟例外
});
// 內文在紙上要好讀：明暗對比 7:1 以上（標了次要色的小字 4.5:1）
await test('紙上的字對比夠：內文 ≥ 7、次要與紅字 ≥ 4.5', () => {
  const token = (n) => css.match(new RegExp(n + ':\\s*(#[0-9a-f]{6});'))[1];
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
  for (const paper of ['--paper', '--paper-2']) for (const [ink, min] of [['--paper-ink', 7], ['--paper-muted', 4.5], ['--red', 4.5]]) {
    const r = ratio(token(ink), token(paper));
    ok(r >= min, ink + ' 在 ' + paper + ' 上只有 ' + r.toFixed(2));
  }
});

// ── HTML 殼 ───────────────────────────────────────────────
for (const p of PAGES) {
  await test(p + '：導覽列、搜尋框、深色宣告、只用 shelf.css', () => {
    const html = read(p);
    ok(html.includes('<meta name="color-scheme" content="dark">'), '缺少 color-scheme meta');
    ok(!/fonts\.googleapis|fonts\.gstatic/.test(html), '不可引用 Google Fonts');
    ok(JSON.stringify([...html.matchAll(/rel="stylesheet" href="([^"?]+)/g)].map((m) => m[1])) === '["assets/css/shelf.css"]', '樣式檔應只有 shelf.css');
    const nav = (html.match(/<nav class="site-nav"[\s\S]*?<\/nav>/) || [])[0];
    ok(nav, '找不到 <nav class="site-nav">');
    const links = [...nav.matchAll(/<a href="([^"]+)" data-nav="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[1], m[2], m[3].trim()]);
    const want = [['index.html', 'index', '熱門榜'], ['library.html', 'library', '書庫'], ['essentials.html', 'essentials', '必讀經典'], ['timeless.html', 'timeless', '有生之年'], ['index.html#webtoon', 'webtoon', '條漫']];
    ok(JSON.stringify(links) === JSON.stringify(want), '導覽連結應為 ' + JSON.stringify(want) + '，實際 ' + JSON.stringify(links));
    const form = (html.match(/<form class="site-search"[^>]*>[\s\S]*?<\/form>/) || [])[0];
    ok(form, '找不到 <form class="site-search">');
    ok(/action="library\.html"/.test(form) && /role="search"/.test(form), '搜尋表單要 action="library.html" role="search"');
    ok(/<input[^>]*type="search"[^>]*>/.test(form) && /name="q"/.test(form) && /id="(siteSearch|libSearch)"/.test(form), '搜尋框要 type="search" name="q" id="siteSearch"（書庫是 libSearch）');
    ok(/<label[^>]*for="(siteSearch|libSearch)"/.test(form), '搜尋框要有 label 或 aria-label');
    ok(!/Top 10/.test(html.match(/<a class="brand"[\s\S]*?<\/a>/)?.[0] || ''), '品牌字不再帶「Top 10」');
  });
}

// ── render ───────────────────────────────────────────────
// 固定的假榜：BLEACH、航海王當天有沒有上金石堂榜不該影響這支檢查
const FAKE_RANKING = {
  generatedAt: '2027-01-01T08:00:00+08:00',
  tw: {
    source: '金石堂漫畫月排行', sourceUrl: 'https://www.kingstone.com.tw/', dataDate: '20270101',
    list: ['bleach', 'one-piece', null, null, null, null, null, null, null, null].map((id, i) => ({
      rank: i + 1, title: id || '站外漫畫' + i, chartRank: i + 1, url: 'https://www.kingstone.com.tw/basic/' + (i + 1) + '/',
      bookId: id, src: id && 'manga', prevRank: null
    }))
  }
};
const render = (page, search) => renderPage(page, search, { patch: (d, url) => (url === 'data/ranking.json' ? FAKE_RANKING : d) });
const shelf = async (page, box) => booksIn((await render(page, ''))[box].innerHTML);

await test('index：榜單 10 本書，標籤依 ended 寫完結／連載中', async () => {
  const books = await shelf('index', 'rankList');
  ok(books.length === 10, '書數=' + books.length);
  ok(books[0].status === '完結' && books[1].status === '連載中', 'BLEACH、航海王的狀態是 ' + books[0].status + '、' + books[1].status);
});
await test('timeless：18 本都標未完結、帶 src=classics，標籤以書名開頭並寫「有生之年第 N 名」', async () => {
  const books = await shelf('timeless', 'fixedList');
  const data = JSON.parse(read('data/classics.json')).sort((a, b) => a.fixedRank - b.fixedRank);
  ok(books.length === 18, '書數=' + books.length);
  books.forEach((b, i) => ok(b.id === data[i].id && b.status === '未完結' && b.href.includes('src=classics') &&
    b.label.startsWith(data[i].title) && b.label.endsWith('有生之年第 ' + (i + 1) + ' 名'), b.html));
});
await test('essentials：固定收藏寫「必讀經典第 N 名」，併進來的完結書不編名次', async () => {
  const books = await shelf('essentials', 'fixedList');
  const n = JSON.parse(read('data/essentials.json')).length;
  books.forEach((b, i) => {
    ok(b.status === '完結', b.id + ' 應標完結');
    ok(i < n ? b.label.endsWith('必讀經典第 ' + (i + 1) + ' 名') : !/第 \d+ 名/.test(b.label), b.label);
  });
});
await test('章節話號放進網頁前一律轉成數字', async () => {
  const patch = (d, url) => {
    if (url.includes('manga.json')) d.find((b) => b.id === 'one-piece').chapters[1].num = '<img src=x onerror=alert(1)>';
    return d;
  };
  for (const [page, q] of [['manga', '?id=one-piece'], ['chapter', '?id=one-piece&ch=1'], ['chapter', '?id=one-piece&ch=3']]) {
    for (const [id, el] of Object.entries(await renderPage(page, q, { patch }))) ok(!(el.innerHTML || '').includes('<img src=x'), page + q + ' 的 #' + id + ' 話號沒有轉數字');
  }
});
await test('資料裡的文字放進網頁前一律跳脫', async () => {
  const evil = '"><img src=x onerror=alert(1)>';
  const patch = (d, url) => {
    if (url === 'data/ranking.json') return d;
    if (url === 'data/webtoons.json') return d.map((b) => ({ ...b, title: evil, author: evil, genre: [evil], state: evil, synopsis: evil, warning: evil, adaptation: evil, link: { label: evil, url: 'https://x/' + evil }, releaseDate: '2027-01-01' }));
    d.forEach((b) => { ['title', 'author', 'synopsis', 'status'].forEach((k) => { if (b[k]) b[k] = evil; }); b.genre = [evil]; b.chapters.forEach((c) => { c.title = c.plot = evil; }); });
    return d;
  };
  for (const [page, q] of [['index', ''], ['library', ''], ['library', '?q=' + encodeURIComponent(evil + 'zz')], ['essentials', ''], ['timeless', ''], ['manga', '?id=berserk&src=classics'], ['manga', '?id=one-piece'],
    ['chapter', '?id=one-piece&ch=1'], ['chapter', '?id=one-piece&ch=500']]) {
    for (const [id, el] of Object.entries(await renderPage(page, q, { patch }))) ok(!(el.innerHTML || '').includes('<img src=x'), page + q + ' 的 #' + id + ' 沒有跳脫');
  }
});

console.log(failed ? `\n${failed} FAIL` : '\nALL PASS');
process.exit(failed ? 1 : 0);
