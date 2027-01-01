// app.js — 各頁 render + 3D 書本封面（排序只用 ranking.js）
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

  // classics 讀得到就用，讀不到不影響 Top 10 首頁
  function loadJSON(url) {
    return fetch(url).then(function (r) { return r.json(); }).catch(function () { return null; });
  }
  Promise.all([loadJSON('data/manga.json'), loadJSON(FIXED.classics.file), loadJSON('data/ranking.json'), loadJSON(FIXED.essentials.file)]).then(function (res) {
    var data = res[0] || [];
    var sets = { classics: res[1] || [], essentials: res[3] || [] };
    var live = res[2];
    // 正式排序用真實瀏覽量；讀不到（例如離線直接開檔）才退回本機 hash 排序
    var rank = getLiveRank(data, live);
    var diff;
    if (rank) {
      diff = liveDiff(rank.list);
    } else {
      rank = getTodayRank(data);
      diff = rankDiff(rank.list, getRankBySeed(data, seedPlus(rank.seed, -1)).list);
    }
    var badge = document.getElementById('dateBadge');
    var fixedKey = page === 'timeless' ? 'classics' : (page === 'essentials' ? 'essentials' : null);
    if (fixedKey) {
      // 必讀經典頁要算合併後的數量；library.js 不在時退回固定收藏本身的數量
      var badgeN = sets[fixedKey].length;
      if (fixedKey === 'essentials' && typeof essentialsList === 'function') {
        badgeN = essentialsList(sets.essentials, data).length;
      }
      if (badge) badge.textContent = FIXED[fixedKey].rankWord + ' ' + badgeN + ' 本';
    } else if (page === 'library') {
      // 書庫頁不顯示熱度榜日期，顯示三檔合併總數；library.js 不在時退回三檔長度相加
      var libN = data.length + sets.essentials.length + sets.classics.length;
      if (typeof allBooks === 'function') {
        libN = allBooks({ manga: data, essentials: sets.essentials, classics: sets.classics }).length;
      }
      if (badge) badge.textContent = '書庫 ' + libN + ' 本';
    } else if (badge) {
      badge.textContent = rank.seed + (rank.live ? ' 熱度榜' : ' 今日排行');
    }
    if (page === 'index') {
      var hd = document.getElementById('heroDate');
      if (hd) hd.textContent = rank.seed;
    }

    if (page === 'index') renderIndex(rank, diff, live, data);
    else if (fixedKey) renderFixed(sets[fixedKey], fixedKey, data);
    else if (page === 'library') renderLibrary(data, sets);
    else if (page === 'manga') renderManga(data, sets, rank);
    else if (page === 'chapter') renderChapter(data, sets);
  }).catch(function () {
    ['shelf', 'rankList', 'globalList', 'fixedList', 'libList', 'detail', 'chList', 'chapter', 'chNav'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.innerHTML = errBox('資料載入失敗，請確認已用 http.server 開站後重整。');
    });
  });

  // 與昨日相比的升降標示（正=上升）
  function diffHTML(d) {
    if (d === null || d === undefined) return '<span class="diff flat">新進榜</span>';
    if (d > 0) return '<span class="diff up">▲' + d + '</span>';
    if (d < 0) return '<span class="diff down">▼' + (-d) + '</span>';
    return '<span class="diff flat">持平</span>';
  }

  // 真實榜顯示瀏覽次數，fallback 才是算出來的分數 — 兩者意義不同，文字不能共用
  function scoreText(m) {
    if (m.views === undefined) return m.todayScore + ' 分';
    return (Number(m.views) || 0).toLocaleString('zh-Hant') + ' 次';
  }

  // 首頁：兩排書架 hero + 完整榜單
  function renderIndex(res, diff, live, pool) {
    var shelf = document.getElementById('shelf');
    shelf.innerHTML = res.list.map(function (m, i) {
      return '<li style="--i:' + i + '" data-genre="' + esc(m.genre.join('|')) + '">' +
        '<span class="shelf-rank"><span class="rank">' + m.rank + '</span>' + diffHTML(diff[m.id]) + '</span>' +
        cardHTML(m, 'manga.html?id=' + m.id, 'pool') + '</li>';
    }).join('');
    // 第二排「書庫精選」：書池中不在今天前 10 名的 10 本，不顯示名次與升降
    var row1Ids = res.list.map(function (m) { return m.id; });
    var picks = [];
    var shelf2 = document.getElementById('shelf2');
    if (shelf2 && pool && typeof dailyPicks === 'function') {
      picks = dailyPicks(pool, row1Ids, res.seed, 10);
      shelf2.innerHTML = picks.map(function (m, i) {
        return '<li style="--i:' + i + '" data-genre="' + esc(m.genre.join('|')) + '">' +
          cardHTML(m, bookHref(m), 'pool') + '</li>';
      }).join('');
    }
    var list = document.getElementById('rankList');
    list.innerHTML = res.list.map(function (m) {
      return '<li><a class="card" href="manga.html?id=' + esc(m.id) + '">' +
        coverHTML(m, 'sm') +
        '<span class="card-body">' +
        '<span class="card-head"><span class="rank">' + m.rank + '</span>' + diffHTML(diff[m.id]) + '<span class="score">' + scoreText(m) + '</span></span>' +
        '<b>' + esc(m.title) + '</b>' +
        '<small>' + esc(m.author) + ' · ' + m.genre.map(esc).join(' / ') + '</small>' +
        '<span class="syn">' + esc(m.synopsis.slice(0, 40)) + '…</span></span></a></li>';
    }).join('');
    initShelfMotion(shelf, 'shelfViewport', 1);
    initShelfMotion(shelf2, 'shelfViewport2', -1);
    renderChips(res.list.concat(picks), shelf, shelf2);
    renderRankNote(res);
    renderGlobal(live);
  }

  // 榜單依據要寫在畫面上，不然使用者無從判斷這個排名是怎麼來的
  function renderRankNote(res) {
    var el = document.getElementById('rankNote');
    if (!el) return;
    el.textContent = res.live
      ? '依中文維基百科 ' + res.seed + ' 單日條目瀏覽量排序，資料來自 Wikimedia 官方 API，每日自動更新。'
      : '離線模式：讀不到 data/ranking.json，暫以本機演算法排序，非真實熱度。';
  }

  // 全球榜：AniList trending 前 10，不限本站書池，所以純展示不可點
  function renderGlobal(live) {
    var box = document.getElementById('globalList');
    if (!box) return;
    var rows = live && live.global && live.global.list;
    if (!rows || !rows.length) {
      box.innerHTML = '<li class="global-empty">全球榜資料暫時無法載入。</li>';
      return;
    }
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

  // 固定收藏分頁：不經 ranking.js，直接按 fixedRank 排成一面書牆。
  // 必讀經典頁多併入書池的完結書（固定收藏在前、書池完結書在後，連結不帶 src、不顯示名次）。
  // 為什麼留舊路徑：library.js 若載入失敗，必讀經典仍顯示固定收藏，不白屏
  function renderFixed(books, key, pool) {
    var list = document.getElementById('fixedList');
    if (key === 'essentials' && typeof essentialsList === 'function' && typeof bookHref === 'function') {
      var merged = essentialsList(books, pool);
      if (!merged.length) {
        list.innerHTML = errBox('固定收藏載入失敗，請確認已用 http.server 開站後重整。');
        return;
      }
      list.innerHTML = merged.map(function (m, i) {
        var rankSpan = m.src === 'manga'
          ? '<span class="fixed-rank"></span>'
          : '<span class="fixed-rank"><span class="rank">' + m.fixedRank + '</span></span>';
        return '<li style="--i:' + i + '">' + rankSpan + cardHTML(m, bookHref(m), 'essentials') + '</li>';
      }).join('');
      return;
    }
    if (!books.length) {
      list.innerHTML = errBox('固定收藏載入失敗，請確認已用 http.server 開站後重整。');
      return;
    }
    var ordered = books.slice().sort(function (a, b) { return a.fixedRank - b.fixedRank; });
    var mode = key === 'essentials' ? 'essentials' : 'classics';
    list.innerHTML = ordered.map(function (m, i) {
      return '<li style="--i:' + i + '"><span class="fixed-rank"><span class="rank">' + m.fixedRank + '</span></span>' +
        cardHTML(m, 'manga.html?id=' + m.id + '&src=' + key, mode) + '</li>';
    }).join('');
  }

  // 書庫頁：三檔合併，搜尋 → 類型／完結篩選。合併與排序全交給 library.js，這裡只做 DOM 與事件
  function renderLibrary(data, sets) {
    var all = allBooks({ manga: data, essentials: sets.essentials, classics: sets.classics });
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

  // 詳情頁（src=classics 時讀固定收藏，顯示固定名次，不顯示今日分數）
  function renderManga(data, sets, res) {
    // 網址只是方便分享與重整：Safari 限制短時間內的寫入次數、超過會丟例外，所以停筆才寫，失敗就算了
    var urlTimer = 0;
    var key = srcKey();
    var cfg = key ? FIXED[key] : null;
    var dataset = cfg ? sets[key] : data;
    var m = dataset.find(function (x) { return x.id === qs('id'); });
    var detail = document.getElementById('detail');
    var chList = document.getElementById('chList');
    var home = document.getElementById('crumbHome');
      syncURL();
    var suffix = cfg ? '&src=' + key : '';
    if (home) { home.href = cfg ? cfg.home : 'index.html'; home.textContent = cfg ? cfg.text : '首頁'; }
    // 站內分頁亮起目前所在的分頁
    markNav(cfg ? cfg.page : 'index');
    if (!m) {
      document.getElementById('crumbTitle').textContent = '找不到';
      detail.innerHTML = errBox('找不到這本漫畫，回到首頁看看今日榜單吧。');
      chList.innerHTML = '';
      return;
    }
    var rankLine;
    if (cfg) {
      document.title = m.title + '｜' + cfg.text;
      rankLine = cfg.rankWord + '第 ' + m.fixedRank + ' 名，共 ' + dataset.length + ' 本。' + cfg.chapterWord;
    } else {
      var ranked = res.list.find(function (x) { return x.id === m.id; });
      document.title = m.title + '｜台漫榜 Top 10';
      rankLine = ranked
        ? '今日第 ' + ranked.rank + ' 名，共 ' + res.list.length + ' 本。' + scoreText(ranked)
        : '本日未進入前 ' + res.list.length + ' 名';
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
    chList.innerHTML = chs.map(function (c) {
      return '<li><a href="chapter.html?id=' + esc(m.id) + '&ch=' + c.num + suffix + '">' +
        '<span class="ch-num">第 ' + c.num + ' 話</span><span class="ch-title">' + esc(c.title) + '</span></a></li>';
    }).join('');
  }

  // 章節頁（src=classics 時讀固定收藏，連結帶回 src）
  function renderChapter(data, sets) {
    var key = srcKey();
    var cfg = key ? FIXED[key] : null;
    var dataset = cfg ? sets[key] : data;
    var suffix = cfg ? '&src=' + key : '';
    var m = dataset.find(function (x) { return x.id === qs('id'); });
    var home = document.getElementById('crumbHome');
    if (home) {
      home.href = cfg ? cfg.home : 'index.html';
      home.textContent = cfg ? cfg.text : '首頁';
    }
    markNav(cfg ? cfg.page : 'index');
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
      '<p class="plot">' + esc(c.plot) + '</p>' +
      '<p class="disclaimer">本頁為劇情介紹，非漫畫原文，支持正版。</p>';
    var nums = m.chapters.map(function (x) { return x.num; }).sort(function (a, b) { return a - b; });
    var i = nums.indexOf(ch);
    var prev = i > 0 ? nums[i - 1] : null;
    var next = i < nums.length - 1 ? nums[i + 1] : null;
    nav.innerHTML =
      (prev ? '<a class="btn" href="chapter.html?id=' + esc(m.id) + '&ch=' + prev + suffix + '">上一話</a>' : '<span class="btn off">上一話</span>') +
      '<a class="btn ghost" href="manga.html?id=' + esc(m.id) + suffix + '">章節列表</a>' +
      (next ? '<a class="btn" href="chapter.html?id=' + esc(m.id) + '&ch=' + next + suffix + '">下一話</a>' : '<span class="btn off">下一話</span>');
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
      if (!dragging) return;
      var dx = e.clientX - lastX;
      var now = performance.now();
      x += dx;
      moved = Math.max(moved, Math.abs(e.clientX - startX));
      if (now > lastT) drift = dx / ((now - lastT) / 1000);
      lastX = e.clientX; lastT = now;
    });
    function endDrag(e) {
      if (!pressed) return;
      if (e.buttons === 0) { endDrag(e); return; }   // 還沒 capture 就在框外放開，收不到 pointerup
      if (!dragging) {
        if (Math.abs(e.clientX - startX) <= 6) return;
        dragging = true;
        viewport.setPointerCapture(e.pointerId);
        viewport.classList.add('dragging');
      }
      dragging = false;
      // 用時間窗而不是留一個旗標，旗標若沒被下一次 click 清掉會誤擋真正的點擊
      dragEndAt = performance.now();
      if (performance.now() - lastT > 120) drift = 0;   // 停手太久就不要甩出去
      viewport.classList.remove('dragging');
      if (e && e.pointerId !== undefined && viewport.hasPointerCapture(e.pointerId)) {
        viewport.releasePointerCapture(e.pointerId);
      }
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
    if (!box) return;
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
      pressed = false;
      var g = btn.getAttribute('data-g');
      Array.prototype.forEach.call(box.children, function (b) {
        b.setAttribute('aria-pressed', String(b === btn));
      });
      // 只改亮暗，不重排也不動 ranking 結果；兩排各自獨立加減 .dim
      var rows = shelf2 ? [shelf, shelf2] : [shelf];
      rows.forEach(function (row) {
        Array.prototype.forEach.call(row.children, function (li) {
          var hit = g === '全部' || (li.getAttribute('data-genre') || '').split('|').indexOf(g) > -1;
          li.classList.toggle('dim', !hit);
        });
        if (row.pauseDrift) row.pauseDrift(1200);
      });
    });
  }

  // 頁首在黑舞台上是透明的，捲出 hero 後才變成實底，不然榜單區沒有導覽可用
  if (page === 'index') {
    var header = document.querySelector('.site-header');
    var hero = document.querySelector('.hero');
    var onScroll = function () {
      var edge = (hero ? hero.offsetHeight : window.innerHeight) - header.offsetHeight;
      header.classList.toggle('solid', window.scrollY > edge);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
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
