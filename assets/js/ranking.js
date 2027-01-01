// ranking.js — 讀排行榜（無 DOM 操作）
// 名次一律來自 data/ranking.json（金石堂漫畫月排行，由 tools/fetch_ranking.py 產生）；
// 讀不到就回 null，由畫面明講，不可自己排一份出來代替。
function xfnv1a(str) {
  var h = 2166136261 >>> 0;
  for (var i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function todaySeed(date) {
  var d = date || new Date();
  var parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(d);
  var y = '', m = '', day = '';
  for (var i = 0; i < parts.length; i++) {
    if (parts[i].type === 'year') y = parts[i].value;
    if (parts[i].type === 'month') m = parts[i].value;
    if (parts[i].type === 'day') day = parts[i].value;
  }
  return y + '-' + m + '-' + day;
}

// 20260904 → 2026-09-04
function formatDataDate(s) {
  if (!s || s.length !== 8) return s || '';
  return s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8);
}

// 榜單配上站內的書：book 是站內那本的資料，沒收錄就是 null。books 為 allBooks() 的結果
function getChart(live, books) {
  var tw = live && live.tw;
  if (!tw || !Array.isArray(tw.list) || !tw.list.length) return null;
  // 整份榜都沒有前次名次＝剛換來源、沒得比，這時不顯示升降，免得十部全標「新進榜」
  var hasPrev = tw.list.some(function (r) { return typeof r.prevRank === 'number'; });
  return {
    date: formatDataDate(tw.dataDate),
    source: tw.source,
    sourceUrl: tw.sourceUrl,
    hasPrev: hasPrev,
    list: tw.list.map(function (r) {
      return {
        rank: Number(r.rank) || 0,
        chartRank: Number(r.chartRank) || 0,
        title: r.title,
        url: r.url,
        // 正數＝上升，null＝上次不在榜上
        diff: typeof r.prevRank === 'number' ? r.prevRank - r.rank : null,
        book: books.find(function (b) { return b.id === r.bookId && b.src === r.src; }) || null
      };
    })
  };
}
