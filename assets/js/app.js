// app.js — 各頁 render + 3D 書本封面（名次只用 ranking.js 讀到的榜）
(function () {
  var page = document.body.getAttribute('data-page');

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function qs(name) {
    return new URLSearchParams(location.search).get(name);
  }
  // 書本物件：封面圖載入失敗就拿掉 img，露出直排書名的佔位封面
  function coverHTML(m, size) {
    var color = m.color || '#3b4a6b';
    var img = m.cover
      ? '<img src="' + esc(m.cover) + '" alt="' + esc(m.title) + '封面" loading="lazy" onerror="this.parentNode.classList.add(\'no-img\');this.remove()">' +
        '<span class="cover-band"><b>' + esc(m.title) + '</b><small>' + esc(m.author) + '</small></span>'
      : '';
    return '<span class="book-obj ' + size + '" data-title="' + esc(m.title) + '" style="--c:' + color + '">' +
      '<span class="book-face' + (m.cover ? '' : ' no-img') + '">' + img +
      '<span class="cover-ph" aria-hidden="true"><b>' + esc(m.title) + '</b><small>' + esc(m.author) + '</small></span>' +
      '</span></span>';
  }
  // 正面書卡：首頁書架與兩個固定收藏共用。狀態依來源決定——
  // 書池看 m.ended（完結／連載中）、必讀經典一律完結、有生之年一律未完結；
  // 話數取該書最大話號，完結寫「全 N 話」其餘寫「最新 N 話」
  function cardHTML(m, href, mode) {
    var status = mode === 'essentials' ? '完結' : (mode === 'classics' ? '未完結' : (m.ended === true ? '完結' : '連載中'));
    var nums = m.chapters.map(function (c) { return c.num; });
    var max = Math.max.apply(null, nums);
    var count = status === '完結' ? '全 ' + max + ' 話' : '最新 ' + max + ' 話';
    var genre = (m.genre || []).map(esc).join('・');
    return '<a class="book-card" href="' + esc(href) + '" style="--c:' + esc(m.color || '#3b4a6b') + '">' +
      '<span class="bc-top"><span class="bc-status' + (status === '完結' ? ' end' : '') + '">' + esc(status) + '</span>' +
      '<span class="bc-num">' + esc(count) + '</span></span>' +
      '<span class="bc-title">' + esc(m.title) + '</span>' +
      '<span class="bc-foot"><span class="bc-author">' + esc(m.author) + '</span><span class="bc-genre">' + genre + '</span></span></a>';
  }
  function errBox(msg) {
    return '<div class="error"><p>' + esc(msg) + '</p><p><a class="btn" href="index.html">回到首頁</a></p></div>';
  }

  // 兩個固定收藏分頁（有生之年／必讀經典）共用同一套詳情與章節邏輯，
  // 差別只有資料檔與返回路徑，所以集中成一張表，不要在各處散寫 if
  var FIXED = {
    classics:   { page: 'timeless',   file: 'data/classics.json',   home: 'timeless.html',   text: '有生之年', rankWord: '固定收藏', chapterWord: '收錄最新 10 話大綱' },
    essentials: { page: 'essentials', file: 'data/essentials.json', home: 'essentials.html', text: '必讀經典', rankWord: '必讀經典', chapterWord: '收錄開場 5 話與結局前 5 話大綱' }
  };
  // 用 hasOwnProperty 而不是 FIXED[k]，否則 ?src=__proto__ 會沿原型鏈拿到值、
  // 被當成有效分頁而讓整頁掛掉
  function srcKey() {
    var k = qs('src');
    return Object.prototype.hasOwnProperty.call(FIXED, k) ? k : null;
  }
  // 書池的完結書也會列在必讀經典，從那裡點進來要能回到那裡；只認這一個值
  function fromKey() {
    return !srcKey() && qs('from') === 'essentials' ? 'essentials' : null;
  }
  // 詳情頁與章節頁共用：麵包屑、導覽列、往下一層的連結都跟著來源走
  function sourceInfo() {
    var key = srcKey();
    var from = fromKey();
    var cfg = key ? FIXED[key] : null;
    var parent = cfg || (from ? FIXED[from] : null);
    return {
      key: key,
      cfg: cfg,
      home: parent ? parent.home : 'index.html',
      text: parent ? parent.text : '首頁',
      nav: parent ? parent.page : 'index',
      suffix: key ? '&src=' + key : (from ? '&from=' + from : '')
    };
  }

  // 讀不到（404、斷線、壞 JSON）一律回 null，由 render 前的檢查決定要不要報錯
  function loadJSON(url) {
    return fetch(url).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  // 各頁缺了就不能正確顯示的書本資料
  function neededSets() {
    if (page === 'timeless') return ['classics'];
    if (page === 'essentials') return ['essentials', 'manga'];
    if (page === 'manga' || page === 'chapter') return [srcKey() || 'manga'];
    return ['manga', 'essentials', 'classics'];
  }
  var MAIN_BOX = { index: ['shelf', 'rankList'], library: ['libList'], essentials: ['fixedList'], timeless: ['fixedList'], manga: ['detail'], chapter: ['chapter'] };
  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }
  function showLoadError() {
    MAIN_BOX[page].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.innerHTML = errBox('資料載入失敗，請稍後重新整理。');
    });
    ['dateBadge', 'heroDate', 'crumbTitle', 'crumbBook'].forEach(function (id) { setText(id, '載入失敗'); });
  }

  Promise.all([loadJSON('data/manga.json'), loadJSON(FIXED.classics.file), loadJSON('data/ranking.json'), loadJSON(FIXED.essentials.file)]).then(function (res) {
    var sets = { manga: res[0], classics: res[1], essentials: res[3] };
    var live = res[2];
    if (page === 'index') renderGlobal(live);
    if (!neededSets().every(function (k) { return Array.isArray(sets[k]) && sets[k].length; })) {
      showLoadError();
      scrollToGlobal();
      return;
    }
    var books = allBooks(sets);
    var chart = getChart(live, books);
    if (page === 'essentials') setText('dateBadge', FIXED.essentials.rankWord + ' ' + essentialsList(sets.essentials, sets.manga).length + ' 本');
    else if (page === 'timeless') setText('dateBadge', FIXED.classics.rankWord + ' ' + sets.classics.length + ' 本');
    else if (page === 'library') setText('dateBadge', '書庫 ' + books.length + ' 本');
    else setText('dateBadge', chart ? chart.date + ' 金石堂月榜' : '榜單暫時讀不到');

    if (page === 'index') renderIndex(chart, sets.manga);
    else if (page === 'essentials') renderFixed(essentialsList(sets.essentials, sets.manga), 'essentials');
    else if (page === 'timeless') renderFixed(sets.classics, 'classics');
    else if (page === 'library') renderLibrary(books);
    else if (page === 'manga') renderManga(sets, chart);
    else if (page === 'chapter') renderChapter(sets);
    scrollToGlobal();
  }).catch(function (e) {
    console.error(e);
    showLoadError();
  });

  // 與上一份榜相比的升降標示（正=上升）
  function diffHTML(d) {
    if (d === null || d === undefined) return '<span class="diff flat">新進榜</span>';
    if (d > 0) return '<span class="diff up">▲' + d + '</span>';
    if (d < 0) return '<span class="diff down">▼' + (-d) + '</span>';
    return '<span class="diff flat">持平</span>';
  }

  // ranking.json 的網址來自外部網頁，只放行金石堂自己的，擋掉 javascript: 之類的連結
  function chartURL(url) {
    return String(url).indexOf('https://www.kingstone.com.tw/') === 0 ? String(url) : null;
  }
  function bookLi(m, i, head) {
    return '<li style="--i:' + i + '" data-genre="' + esc(m.genre.join('|')) + '">' + head + cardHTML(m, bookHref(m), m.src === 'manga' ? 'pool' : m.src) + '</li>';
  }

  // 首頁：兩排書架 hero + 完整榜單。chart 為 null＝榜單讀不到，書架照常放書但沒有名次
  function renderIndex(chart, pool) {
    var seed = chart ? chart.date : todaySeed();
    // 書架只放點得進去的書：先放榜上站內有的，不足 10 本用書池補，補的不帶名次
    var ranked = chart ? chart.list.filter(function (r) { return r.book; }) : [];
    var ids = ranked.map(function (r) { return r.book.id; });
    var fill = dailyPicks(pool, ids, seed, 10 - ranked.length);
    ids = ids.concat(fill.map(function (m) { return m.id; }));
    var picks = dailyPicks(pool, ids, seed, 10);

    var shelf = document.getElementById('shelf');
    shelf.innerHTML = ranked.map(function (r, i) {
      return bookLi(r.book, i, '<span class="shelf-rank"><span class="rank">' + r.rank + '</span>' + (chart.hasPrev ? diffHTML(r.diff) : '') + '</span>');
    }).concat(fill.map(function (m, i) {
      return bookLi(m, ranked.length + i, '<span class="shelf-rank"><span class="diff flat">書庫精選</span></span>');
    })).join('');
    // 第二排「書庫精選」：不在第一排的 10 本，不顯示名次與升降
    var shelf2 = document.getElementById('shelf2');
    shelf2.innerHTML = picks.map(function (m, i) { return bookLi(m, i, ''); }).join('');

    document.getElementById('rankList').innerHTML = chart ? chart.list.map(function (r) { return rankLi(r, chart.hasPrev); }).join('') : '';
    initShelfMotion(shelf, 'shelfViewport', 1);
    initShelfMotion(shelf2, 'shelfViewport2', -1);
    renderChips(ranked.map(function (r) { return r.book; }).concat(fill, picks), shelf, shelf2);
    setText('heroDate', chart ? chart.date : '暫時讀不到');
    renderRankNote(chart);
  }

  // 榜單一列：站內有的進詳情頁，沒有的連到金石堂商品頁
  function rankLi(r, hasPrev) {
    var m = r.book;
    var url = m ? bookHref(m) : chartURL(r.url);
    var attrs = (url ? ' href="' + esc(url) + '"' : '') + (m ? '' : ' target="_blank" rel="noopener"');
    return '<li><a class="card"' + attrs + '>' +
      coverHTML(m || { title: r.title, author: '' }, 'sm') +
      '<span class="card-body">' +
      '<span class="card-head"><span class="rank">' + r.rank + '</span>' + (hasPrev ? diffHTML(r.diff) : '') +
      '<span class="score">原榜第 ' + r.chartRank + ' 名</span></span>' +
      '<b>' + esc(m ? m.title : r.title) + '</b>' +
      (m ? '<small>' + esc(m.author) + ' · ' + m.genre.map(esc).join(' / ') + '</small>' +
        '<span class="syn">' + esc(m.synopsis.slice(0, 40)) + '…</span>'
        : '<small>本站未收錄</small><span class="syn">到金石堂看這本書</span>') +
      '</span></a></li>';
  }

  // 榜單依據要寫在畫面上，不然使用者無從判斷這個排名是怎麼來的
  function renderRankNote(chart) {
    var el = document.getElementById('rankNote');
    if (!chart) {
      el.textContent = '榜單暫時讀不到，請稍後再來看。';
      return;
    }
    var url = chartURL(chart.sourceUrl);
    el.innerHTML = '依' + (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(chart.source) + '</a>' : esc(chart.source)) +
      '整理，資料日期 ' + esc(chart.date) + '。同系列的不同集數與版本合併，只取最前面的名次；已排除限制級與未標分級的書。';
  }

  // 全球榜：AniList trending 前 10，不限本站書池，所以純展示不可點
  function renderGlobal(live) {
    var box = document.getElementById('globalList');
    var rows = live && live.global && live.global.list;
    if (!rows || !rows.length) {
      box.innerHTML = '<li class="global-empty">全球榜資料暫時無法載入。</li>';
      return;
    }
    // 舊檔沒有 fetchedAt，退回整份檔的產生日期
    var day = live.global.fetchedAt || String(live.generatedAt || '').slice(0, 10);
    setText('globalNote', 'AniList trending 前 10，資料日期 ' + day + '。涵蓋日本、韓國、中國等各地作品，不限本站收錄範圍，因此僅供對照、不提供劇情頁。');
    var COUNTRY = { JP: '日本', KR: '韓國', CN: '中國', TW: '台灣' };
    box.innerHTML = rows.map(function (m) {
      // 有繁中譯名就當主標，原文退為副標；沒有就照原文顯示，不阻擋當日榜單
      var main = m.titleZh || m.title;
      var alt = m.titleZh ? m.title : (m.romaji !== m.title ? m.romaji : '');
      // 類型優先用人工譯過的繁中，沒有才退回 AniList 的英文分類
      var tags = (m.genreZh && m.genreZh.length ? m.genreZh : (m.genres || [])).slice(0, 3);
      var sub = [COUNTRY[m.country] || m.country].concat(tags).filter(Boolean).join(' · ');
      var body = m.synopsisZh
        ? '<span class="g-syn">' + esc(m.synopsisZh) + '</span>'
        : '<span class="g-syn pending">中文簡介準備中</span>';
      // ranking.json 的內容源自外部 API，數值欄位一律轉數字再輸出，不直接拼進 HTML
      return '<li><span class="g-head"><span class="g-rank">' + (Number(m.rank) || 0) + '</span>' +
        '<span class="g-heat">' + (Number(m.trending) || 0) + '</span></span>' +
        '<span class="g-body"><b>' + esc(main) + '</b>' +
        (alt ? '<small>' + esc(alt) + '</small>' : '') +
        '<small class="g-tags">' + esc(sub) + (m.authorZh ? ' · ' + esc(m.authorZh) : '') + '</small>' +
        body + '</span></li>';
    }).join('');
  }

  // 從別頁點「全球榜」進來時，瀏覽器當下找不到內容可停（榜單還沒畫），所以畫完再捲一次。
  // 停的位置要露出標題與說明，又不能被固定頁首蓋住；頁首在手機會換行變高，只能現場量
  function scrollToGlobal() {
    if (page !== 'index') return;
    var list = document.getElementById('globalList');
    function setMargin() {
      var above = list.getBoundingClientRect().top - document.querySelector('.global-section').getBoundingClientRect().top;
      list.style.scrollMarginTop = above + document.querySelector('.site-header').offsetHeight + 'px';
    }
    setMargin();
    window.addEventListener('resize', setMargin);
    if (location.hash === '#globalList') list.scrollIntoView({ behavior: 'instant' });
  }

  // 固定收藏分頁：不看排行，按 fixedRank 排成一面書牆。
  // 必讀經典頁多併入書池的完結書（接在固定收藏後面，連結不帶 src、不顯示名次）
  function renderFixed(books, key) {
    document.getElementById('fixedList').innerHTML = books.slice().sort(function (a, b) {
      return (a.fixedRank || 9999) - (b.fixedRank || 9999);
    }).map(function (m, i) {
      var inPool = m.src === 'manga';
      var href = inPool ? bookHref(m) + '&from=essentials' : 'manga.html?id=' + m.id + '&src=' + key;
      return '<li style="--i:' + i + '"><span class="fixed-rank">' + (inPool ? '' : '<span class="rank">' + m.fixedRank + '</span>') + '</span>' +
        cardHTML(m, href, key) + '</li>';
    }).join('');
  }

  // 書庫頁：三檔合併，搜尋 → 類型／完結篩選。合併與排序全交給 library.js，這裡只做 DOM 與事件
  function renderLibrary(all) {
    var searchEl = document.getElementById('libSearch');
    var chipsEl = document.getElementById('libChips');
    var statusEl = document.getElementById('libStatus');
    var countEl = document.getElementById('libCount');
    var listEl = document.getElementById('libList');
    var state = { q: qs('q') || '', genre: '全部', status: 'all' };
    if (searchEl) searchEl.value = state.q;

    // 狀態依來源：書池看 ended、必讀經典一律完結、有生之年一律未完結
    function libMode(b) {
      return b.src === 'essentials' ? 'essentials' : (b.src === 'classics' ? 'classics' : 'pool');
    }
    function renderControls() {
      var genres = ['全部'].concat(genreCounts(all).map(function (c) { return c.genre; }));
      chipsEl.innerHTML = genres.map(function (g) {
        return '<button type="button" class="chip" data-g="' + esc(g) + '" aria-pressed="' + (g === state.genre) + '">' + esc(g) + '</button>';
      }).join('');
      var opts = [['all', '全部'], ['ended', '已完結'], ['ongoing', '未完結']];
      statusEl.innerHTML = opts.map(function (o) {
        return '<button type="button" class="chip" data-s="' + o[0] + '" aria-pressed="' + (o[0] === state.status) + '">' + o[1] + '</button>';
      }).join('');
    }
    function paintList() {
      var hit = filterBooks(searchBooks(all, state.q), { genre: state.genre, status: state.status });
      if (hit.length) {
        countEl.textContent = '共 ' + hit.length + ' 本';
        listEl.innerHTML = hit.map(function (b, i) {
          return '<li style="--i:' + i + '">' + cardHTML(b, bookHref(b), libMode(b)) + '</li>';
        }).join('');
      } else {
        // textContent 不經 HTML 解析所以安全；進 innerHTML 的查詢字串一定要 esc()
        countEl.textContent = state.q ? '找不到與「' + state.q + '」相關的書' : '找不到符合條件的書';
        listEl.innerHTML = '<li><div class="error"><p>找不到' +
          (state.q ? '與「' + esc(state.q) + '」相關的書' : '符合條件的書') +
          '，換個關鍵字或篩選條件試試。</p></div></li>';
      }
    }
    // 網址只是方便分享與重整：Safari 限制短時間內的寫入次數、超過會丟例外，所以停筆才寫，失敗就算了
    var urlTimer = 0;
    function syncURL() {
      clearTimeout(urlTimer);
      urlTimer = setTimeout(function () {
        try {
          history.replaceState(null, '', state.q ? 'library.html?q=' + encodeURIComponent(state.q) : 'library.html');
        } catch (e) { /* 搜尋結果已經畫好，不受影響 */ }
      }, 300);
    }
    searchEl.addEventListener('input', function () {
      state.q = searchEl.value;
      paintList();
      syncURL();
    });
    // 事件委派：重畫後按鈕換過一輪，監聽器留在容器上才不會掉
    chipsEl.addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      state.genre = btn.getAttribute('data-g');
      renderControls();
      paintList();
    });
    statusEl.addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      state.status = btn.getAttribute('data-s');
      renderControls();
      paintList();
    });
    renderControls();
    paintList();
  }

  // 詳情頁（帶 src 時讀固定收藏，顯示固定名次；上了金石堂榜的再加上榜單名次）
  function renderManga(sets, chart) {
    var from = sourceInfo();
    var cfg = from.cfg;
    var dataset = sets[from.key || 'manga'];
    var m = dataset.find(function (x) { return x.id === qs('id'); });
    var detail = document.getElementById('detail');
    var chList = document.getElementById('chList');
    var home = document.getElementById('crumbHome');
    home.href = from.home;
    home.textContent = from.text;
    markNav(from.nav);
    if (!m) {
      document.getElementById('crumbTitle').textContent = '找不到';
      detail.innerHTML = errBox('找不到這本漫畫，回到首頁看看今日榜單吧。');
      chList.innerHTML = '';
      return;
    }
    document.title = m.title + '｜' + (cfg ? cfg.text : '台漫榜');
    var hit = chart && chart.list.find(function (r) { return r.book && r.book.id === m.id && r.book.src === (from.key || 'manga'); });
    var rankLine = hit ? '金石堂漫畫月排行第 ' + hit.rank + ' 名（' + chart.date + '）' : '';
    if (cfg) {
      rankLine = cfg.rankWord + '第 ' + m.fixedRank + ' 名，共 ' + dataset.length + ' 本。' + cfg.chapterWord + (rankLine ? '。' + rankLine : '');
    } else if (!hit) {
      rankLine = chart ? '未進入金石堂漫畫月排行前 ' + chart.list.length + ' 部（' + chart.date + '）' : '榜單暫時讀不到';
    }
    document.getElementById('crumbTitle').textContent = m.title;
    detail.innerHTML = '<div class="detail-top">' + coverHTML(m, 'big') +
      '<div><h1>' + esc(m.title) + '</h1>' +
      '<p class="meta">' + esc(m.author) + ' · ' + m.genre.map(esc).join(' / ') + '</p>' +
      '<p class="meta rankline">' + esc(rankLine) + '</p>' +
      '<p class="synopsis">' + esc(m.synopsis) + '</p>' +
      (m.status ? '<p class="synopsis status"><b>作品現況</b>' + esc(m.status) + '</p>' : '') +
      '</div></div>';
    var chs = m.chapters.slice().sort(function (a, b) { return a.num - b.num; });
    chList.innerHTML = chs.map(function (c, i) {
      var prev = i ? chs[i - 1].num : c.num - 1;
      var gap = c.num - prev > 1
        ? '<li class="ch-gap">中間第 ' + (prev + 1) + ' 到 ' + (c.num - 1) + ' 話未收錄</li>' : '';
      return gap + '<li><a href="chapter.html?id=' + esc(m.id) + '&ch=' + c.num + from.suffix + '">' +
        '<span class="ch-num">第 ' + c.num + ' 話</span><span class="ch-title">' + esc(c.title) + '</span></a></li>';
    }).join('');
  }

  // 章節頁（帶 src 時讀固定收藏，連結帶回來源）
  function renderChapter(sets) {
    var from = sourceInfo();
    var suffix = from.suffix;
    var m = sets[from.key || 'manga'].find(function (x) { return x.id === qs('id'); });
    var home = document.getElementById('crumbHome');
    home.href = from.home;
    home.textContent = from.text;
    markNav(from.nav);
    var box = document.getElementById('chapter');
    var nav = document.getElementById('chNav');
    var ch = parseInt(qs('ch'), 10);
    if (!m || !ch) {
      box.innerHTML = errBox('找不到這一話，回到首頁或章節列表吧。');
      nav.innerHTML = '<a class="btn" href="index.html">回到首頁</a>';
      return;
    }
    var c = m.chapters.find(function (x) { return x.num === ch; });
    if (!c) {
      document.getElementById('crumbBook').textContent = m.title;
      document.getElementById('crumbBook').href = 'manga.html?id=' + encodeURIComponent(m.id) + suffix;
      box.innerHTML = errBox('沒有第 ' + ch + ' 話。');
      nav.innerHTML = '<a class="btn" href="manga.html?id=' + esc(m.id) + suffix + '">回章節列表</a>';
      return;
    }
    document.title = '第 ' + c.num + ' 話 ' + c.title + '｜' + m.title;
    var cb = document.getElementById('crumbBook');
    cb.textContent = m.title;
    cb.href = 'manga.html?id=' + encodeURIComponent(m.id) + suffix;
    document.getElementById('crumbCh').textContent = '第 ' + c.num + ' 話';
    box.innerHTML = '<p class="book-label">' + esc(m.title) + '</p>' +
      '<h1><span class="ch-num">第 ' + c.num + ' 話</span>' + esc(c.title) + '</h1>' +
      '<p class="plot">' + esc(c.plot || '這一話的劇情還在查證，先不提供摘要。') + '</p>' +
      '<p class="disclaimer">本頁為劇情介紹，非漫畫原文，支持正版。</p>';
    var nums = m.chapters.map(function (x) { return x.num; }).sort(function (a, b) { return a - b; });
    var i = nums.indexOf(ch);
    var prev = i > 0 ? nums[i - 1] : null;
    var next = i < nums.length - 1 ? nums[i + 1] : null;
    // 收錄的話號中間有斷，寫「下一話」會讓人以為是接著的劇情
    function step(num, word) {
      if (num === null) return '<span class="btn off">' + word + '</span>';
      var text = Math.abs(num - ch) === 1 ? word : '跳到第 ' + num + ' 話';
      return '<a class="btn" href="chapter.html?id=' + esc(m.id) + '&ch=' + num + suffix + '">' + text + '</a>';
    }
    nav.innerHTML = step(prev, '上一話') +
      '<a class="btn ghost" href="manga.html?id=' + esc(m.id) + suffix + '">章節列表</a>' +
      step(next, '下一話');
  }

  // 首頁書列：無縫漂移 + 拖曳慣性。漂移與拖曳只動 <ol> 的 transform，
  // hover 轉正動 .book-obj、鄰居讓位動 <li>，三層各自獨立才不會互相蓋掉。
  // 兩排各呼叫一次（第二排方向相反），暫停、拖曳、循環各自獨立。
  function initShelfMotion(shelf, viewportId, dir) {
    var viewport = document.getElementById(viewportId || 'shelfViewport');
    if (!shelf || !viewport) return;
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // 複製一組接在後面做無縫循環；複製的那組不入無障礙樹也不吃 Tab
    var originals = Array.prototype.slice.call(shelf.children);
    originals.forEach(function (li) {
      var c = li.cloneNode(true);
      c.classList.add('clone');
      c.style.setProperty('--i', String(originals.length + originals.indexOf(li)));
      c.setAttribute('aria-hidden', 'true');
      var a = c.querySelector('a');
      if (a) a.setAttribute('tabindex', '-1');
      shelf.appendChild(c);
    });

    // 一組的寬度用 offsetWidth 量（不含 transform），漂移超過就整組歸位
    var groupW = 0;
    function measure() {
      groupW = originals.reduce(function (sum, li) {
        return sum + li.offsetWidth + parseFloat(getComputedStyle(li).marginRight || 0);
      }, 0);
    }
    measure();
    window.addEventListener('resize', measure);

    var x = 0, vel = (dir || 1) < 0 ? 28 : -28, drift = 0, last = 0;
    var hovering = false, pressed = false, dragging = false, pauseUntil = 0;

    function frame(t) {
      var dt = last ? Math.min((t - last) / 1000, 0.05) : 0;
      last = t;
      if (!pressed) {
        if (Math.abs(drift) > 2) {
          x += drift * dt;                    // 放手後的慣性，約每秒衰減到 5%
          drift *= Math.pow(0.046, dt);
        } else if (!hovering && t > pauseUntil) {
          x += vel * dt;
        }
      }
      if (groupW > 0) {
        while (x <= -groupW) x += groupW;
        while (x > 0) x -= groupW;
      }
      shelf.style.transform = 'translate3d(' + x + 'px,0,0)';
      requestAnimationFrame(frame);
    }
    if (!reduce) requestAnimationFrame(frame);

    viewport.addEventListener('mouseenter', function () { hovering = true; });
    viewport.addEventListener('mouseleave', function () { hovering = false; });
    viewport.addEventListener('focusin', function () { hovering = true; });
    viewport.addEventListener('focusout', function () { hovering = false; });
    // 類型篩選後讓畫面定格一下，看清楚剩哪幾本
    shelf.pauseDrift = function (ms) { pauseUntil = performance.now() + ms; };

    // 拖曳：移動超過 6px 才算，並在那時才 setPointerCapture。
    // 一按下就 capture 的話，click 會被導到外框，滑鼠點書就進不去詳情頁
    var startX = 0, lastX = 0, lastT = 0, dragEndAt = 0;
    viewport.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      pressed = true; drift = 0;
      startX = lastX = e.clientX; lastT = performance.now();
    });
    viewport.addEventListener('pointermove', function (e) {
      if (!pressed) return;
      if (e.buttons === 0) { endDrag(e); return; }   // 還沒 capture 就在框外放開，收不到 pointerup
      if (!dragging) {
        if (Math.abs(e.clientX - startX) <= 6) return;
        dragging = true;
        viewport.setPointerCapture(e.pointerId);
        viewport.classList.add('dragging');
      }
      var dx = e.clientX - lastX;
      var now = performance.now();
      x += dx;
      if (now > lastT) drift = dx / ((now - lastT) / 1000);
      lastX = e.clientX; lastT = now;
    });
    // 書卡是連結，瀏覽器預設會改成「拖走連結」而中斷書架拖曳
    viewport.addEventListener('dragstart', function (e) { e.preventDefault(); });
    function endDrag(e) {
      pressed = false;
      if (!dragging) return;
      dragging = false;
      // 用時間窗而不是留一個旗標，旗標若沒被下一次 click 清掉會誤擋真正的點擊
      dragEndAt = performance.now();
      if (performance.now() - lastT > 120) drift = 0;   // 停手太久就不要甩出去
      viewport.classList.remove('dragging');
      if (viewport.hasPointerCapture(e.pointerId)) viewport.releasePointerCapture(e.pointerId);
    }
    viewport.addEventListener('pointerup', endDrag);
    viewport.addEventListener('pointercancel', endDrag);
    viewport.addEventListener('click', function (e) {
      if (dragEndAt && performance.now() - dragEndAt < 300) { e.preventDefault(); e.stopPropagation(); }
    }, true);
  }

  // 類型 chips：15 種類型全放會排到天邊，只取最常出現的前 6 種（兩排合併統計，同時作用在兩排）
  function renderChips(list, shelf, shelf2) {
    var box = document.getElementById('genreChips');
    var count = {};
    list.forEach(function (m) {
      m.genre.forEach(function (g) { count[g] = (count[g] || 0) + 1; });
    });
    var top = Object.keys(count).sort(function (a, b) {
      return count[b] - count[a] || a.localeCompare(b, 'zh-Hant');
    }).slice(0, 6);

    box.innerHTML = ['全部'].concat(top).map(function (g, i) {
      return '<button type="button" class="chip" data-g="' + esc(g) + '"' +
        ' aria-pressed="' + (i === 0 ? 'true' : 'false') + '">' + esc(g) + '</button>';
    }).join('');

    box.addEventListener('click', function (e) {
      var btn = e.target.closest('.chip');
      if (!btn) return;
      var g = btn.getAttribute('data-g');
      Array.prototype.forEach.call(box.children, function (b) {
        b.setAttribute('aria-pressed', String(b === btn));
      });
      // 只改亮暗，不重排也不動 ranking 結果；兩排各自獨立加減 .dim
      [shelf, shelf2].forEach(function (row) {
        Array.prototype.forEach.call(row.children, function (li) {
          var hit = g === '全部' || (li.getAttribute('data-genre') || '').split('|').indexOf(g) > -1;
          li.classList.toggle('dim', !hit);
        });
        if (row.pauseDrift) row.pauseDrift(1200);
      });
    });
  }

  // 站內分頁亮起目前所在分頁（靜態 aria-current 為主，此為詳情/章節頁的補強）
  function markNav(name) {
    var links = document.querySelectorAll('.site-nav a');
    for (var k = 0; k < links.length; k++) {
      if (links[k].getAttribute('data-nav') === name) links[k].setAttribute('aria-current', 'page');
      else links[k].removeAttribute('aria-current');
    }
  }
})();
