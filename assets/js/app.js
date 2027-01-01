// app.js — 各頁 render＋書櫃的畫面與操作（名次只用 ranking.js 讀到的榜，位置只用 shelf.js 算好的）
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
  // 出錯或找不到時的紙條。action 是已經組好的按鈕 HTML，不給就是回首頁
  function errBox(msg, action) {
    return '<div class="error"><p>' + esc(msg) + '</p><p>' + (action || '<a class="btn" href="index.html">回到首頁</a>') + '</p></div>';
  }

  // 兩個固定收藏分頁（有生之年／必讀經典）共用同一套詳情與章節邏輯，
  // 差別只有資料檔與返回路徑，所以集中成一張表，不要在各處散寫 if
  var FIXED = {
    classics:   { page: 'timeless',   file: 'data/classics.json',   home: 'timeless.html',   text: '有生之年', chapterWord: '收錄最新 10 話大綱' },
    essentials: { page: 'essentials', file: 'data/essentials.json', home: 'essentials.html', text: '必讀經典', chapterWord: '收錄開場 5 話與結局前 5 話大綱' }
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
  var MAIN_BOX = { index: ['homeShelf'], library: ['libList'], essentials: ['fixedList'], timeless: ['fixedList'], manga: ['detail'], chapter: ['chapter'] };
  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }
  function showLoadError() {
    MAIN_BOX[page].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.innerHTML = onShelf(errBox('資料載入失敗，請稍後重新整理。', '<a class="btn" href="">重新整理</a>'));
    });
    document.body.setAttribute('data-state', 'error');
    ['dateBadge', 'crumbTitle', 'crumbBook'].forEach(function (id) { setText(id, '載入失敗'); });
  }

  // 資料還沒到就先量好書櫃大小，頁首才不會先撐高再縮回去
  if (document.querySelector('.bookcase')) fitCase();

  Promise.all([loadJSON('data/manga.json'), loadJSON(FIXED.classics.file), loadJSON('data/ranking.json'), loadJSON(FIXED.essentials.file),
    page === 'index' || page === 'library' ? loadJSON('data/webtoons.json') : null]).then(function (res) {
    var sets = { manga: res[0], classics: res[1], essentials: res[3] };
    var live = res[2];
    var webtoons = Array.isArray(res[4]) ? releasedWebtoons(res[4], todaySeed()) : null;
    if (!neededSets().every(function (k) { return Array.isArray(sets[k]) && sets[k].length; })) {
      showLoadError();
      if (page === 'index') mountCase(webtoonPainter(webtoons));
      scrollToWebtoon();
      return;
    }
    var books = allBooks(sets);
    var chart = getChart(live, books);
    if (page === 'essentials') setText('dateBadge', FIXED.essentials.text + ' ' + essentialsList(sets.essentials, sets.manga).length + ' 本');
    else if (page === 'timeless') setText('dateBadge', FIXED.classics.text + ' ' + sets.classics.length + ' 本');
    else if (page === 'library') setText('dateBadge', '書庫 ' + (books = books.concat(webtoons || [])).length + ' 本');
    else setText('dateBadge', chart ? chart.date + ' 金石堂月榜' : '榜單暫時讀不到');

    if (page === 'index') renderIndex(chart, sets, webtoonPainter(webtoons));
    else if (page === 'essentials') renderFixed(essentialsList(sets.essentials, sets.manga), 'essentials');
    else if (page === 'timeless') renderFixed(books.filter(function (b) { return b.src === 'classics'; }), 'classics');
    else if (page === 'library') renderLibrary(books, !webtoons);
    else if (page === 'manga') renderManga(sets, chart);
    else if (page === 'chapter') renderChapter(sets);
    scrollToWebtoon();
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
  // ---------- 書櫃 ----------
  // 位置全部由 shelf.js 算好（單位是格 px），這裡只負責變成網頁；實際大小由 CSS 變數 --u 放大
  var ART = SHELF_ART;
  var PROPS = ['candle', 'hourglass'].map(function (n) { return { name: n, w: ART.props[n][4] }; });
  // 排書要用的尺寸：站內的書加上素面書
  var sizes = {};
  Object.keys(ART.books).forEach(function (k) { sizes[k] = ART.books[k]; });
  Object.keys(ART.props).forEach(function (k) { if (k.indexOf('blank-') === 0) sizes[k] = { spine: ART.props[k] }; });
  var loaded = {};          // 載過的書圖；搜尋時整櫃重畫，載過的直接出現、不閃一下
  var cards = [];           // 說明卡的內容，a.book 的 data-k 指到這裡

  function artURL(name) { return 'assets/shelf/' + name + '.webp?v=' + ART.v; }
  function px(n) { return 'calc(var(--u)*' + Math.round(n * 10) / 10 + ')'; }
  function box(x, y, w, h) { return 'left:' + px(x) + ';top:' + px(y) + ';width:' + px(w) + ';height:' + px(h); }

  // 狀態依來源決定：書池看 ended、必讀經典一律完結、有生之年一律未完結
  function statusOf(m) {
    if (m.src === 'classics') return '未完結';
    return m.src === 'essentials' || m.ended === true ? '完結' : '連載中';
  }
  // 榜上沒收錄的書與還沒算圖的書共用的素面書：紙色由書名決定，書名是網頁文字
  function plainURL(key, wide) { return artURL('blank-' + 'abc'.charAt(xfnv1a(key) % 3) + (wide ? 'w' : 'n')); }
  // 素面書的書名要排幾行、字多大：字多就分行，行數以塞得進書背為準
  function titleSize(title, w, h) {
    var len = 0;
    for (var i = 0; i < title.length; i++) len += title.charCodeAt(i) < 256 ? .6 : 1;
    var cols = Math.min(3, Math.ceil(len / 9));
    return Math.min(23, h * .8 / Math.ceil(len / cols + .2), w * .78 / cols / 1.15);   // 兩側轉進暗處，字只用中間八成
  }

  // 一本書。x＝左緣（從這一層最左邊起算），it＝shelf.js 排好的一筆，
  // info：{ id, title, href, external, status, label, lines: [說明卡的幾行字], go }
  function bookHTML(info, it, x) {
    var plain = !info.id;
    var size = shelfSize(sizes, it.id, it.kind);
    var drawn = !plain && ART.books[it.id];
    var rec = (it.kind === 'face' ? 30 : 14) * .139;          // 書比層板前緣縮進去一點
    var style = box(x - size.ax, SHELF.floor - rec - size.ay, size.w, size.h) +
      ';--fs:' + px(titleSize(info.title, size.adv, size.tall)) +
      (it.rot ? ';transform-origin:' + px(size.ax) + ' ' + px(size.ay) + ';transform:rotate(' + it.rot + 'deg)' : '');
    var src = drawn ? artURL('books/' + it.id + '-' + it.kind) : plain ? artURL(it.id) : plainURL(info.id, size.adv > 52);
    cards.push(info);
    return '<a class="book ' + it.kind + (drawn ? '' : ' plain') + (loaded[src] ? ' ok' : '') + '" data-k="' + (cards.length - 1) + '"' +
      (info.id ? ' data-id="' + esc(info.id) + '"' : '') + (info.status ? ' data-status="' + esc(info.status) + '"' : '') +
      (info.href ? ' href="' + esc(info.href) + '"' : ' tabindex="0" role="img"') + (info.external ? ' target="_blank" rel="noopener"' : '') +
      ' data-x="' + Math.round(x) + '" aria-label="' + esc(info.label) + '" style="' + style + '">' +
      '<span class="bk"><img alt="" ' + (loaded[src] ? 'src' : 'data-src') + '="' + esc(src) + '"><span class="bt" aria-hidden="true">' + esc(info.title) + '</span></span></a>';
  }
  function propHTML(p, x) {
    var a = ART.props[p.name];
    return '<span class="prop ' + p.name + '" aria-hidden="true" style="' + box(x + p.x - a[2], SHELF.floor - 4 - a[3], a[0], a[1]) + '">' +
      '<img alt="" data-src="' + esc(artURL(p.name)) + '"></span>';
  }
  // 站內一本書的說明卡內容
  function bookInfo(m, extra) {
    if (m.src === 'webtoon') return webtoonInfo(m);
    var status = statusOf(m);
    var max = Math.max.apply(null, m.chapters.map(function (c) { return c.num; }));
    return {
      id: m.id, title: m.title, href: bookHref(m), status: status,
      label: [m.title, m.author, status].concat(extra || []).join('，'),
      lines: [m.author, m.genre.join('・') + '｜' + status + '，' + (status === '完結' ? '全 ' : '最新 ') + max + ' 話'].concat(extra || []),
      text: m.status ? '作品現況：' + m.status : m.synopsis,
      go: '看章節劇情'
    };
  }

  // 首頁整座書櫃。換寬度時格數可能變，所以整個重排；同一天同一寬度排出來一定一樣
  function renderIndex(chart, sets, paintWebtoons) {
    var seed = chart ? chart.date : todaySeed();
    var ranked = chart ? chart.list : [];
    var onShelf = ranked.filter(function (r) { return r.book; }).map(function (r) { return r.book.id; });
    // 一本書在首頁只出現一次：先榜單，再精選，剩下的回到各自的分類
    function rest(list) { return list.filter(function (m) { return onShelf.indexOf(m.id) === -1; }); }
    var all = allBooks(sets);
    var pool = all.filter(function (m) { return m.src === 'manga'; });
    var ended = pool.filter(function (m) { return m.ended; });
    var picks = dailyPicks(ended, onShelf, seed, 10);
    onShelf = onShelf.concat(picks.map(function (m) { return m.id; }));
    var essentials = all.filter(function (m) { return m.src === 'essentials'; });
    var classics = all.filter(function (m) { return m.src === 'classics'; });
    var groups = {
      picks: { name: '書庫精選', note: '每日更換', href: 'library.html', books: picks },
      ongoing: { name: '連載中', href: 'library.html?status=ongoing', books: rest(pool.filter(function (m) { return !m.ended; })) },
      done: { name: '已完結', href: 'library.html?status=ended', books: rest(ended) },
      essentials: { name: '必讀經典', note: '全部 ' + essentialsList(sets.essentials, sets.manga).length + ' 本', href: 'essentials.html', books: rest(essentials) },
      classics: { name: '有生之年', note: '全部 ' + classics.length + ' 本', href: 'timeless.html', books: rest(classics) }
    };
    var rankInfo = ranked.map(function (r) {
      var place = '金石堂第 ' + r.rank + ' 名';
      if (r.book) return bookInfo(r.book, [place]);
      return {
        title: r.title, href: chartURL(r.url), external: true, go: '到金石堂看這本書',
        label: r.title + '，' + place + '，本站未收錄，連到金石堂（開新分頁）', lines: [place, '本站未收錄']
      };
    });
    // 素面書的寬窄看書名長短
    var rankBooks = ranked.map(function (r) {
      return r.book ? { id: r.book.id } : { id: 'blank-' + 'abc'.charAt(xfnv1a(r.title) % 3) + (r.title.length > 7 ? 'w' : 'n'), plain: true };
    });

    function paint(fit) {
      var sections = [{ key: 'rank', rank: true, books: rankBooks, bays: 2 }].concat(Object.keys(groups).map(function (k) {
        return { key: k, books: groups[k].books, bays: k === 'picks' || k === 'ongoing' ? 1 : 2 };
      }));
      var bayW = SHELF[fit.kind].bay, inset = SHELF[fit.kind].post / 2 + 3;
      var rankRows = [], otherRows = [];
      shelfHome(sections, fit, sizes, PROPS, seed).forEach(function (row, n) {
        var isRank = row[0].key === 'rank';
        // 榜單跨格也是同一個清單，報讀與 Tab 的順序才會是 1 到 10
        var books = '', rest = '';
        row.forEach(function (bay, b) {
          var left = b * bayW + inset;
          var props = bay.props.map(function (p) { return propHTML(p, left); }).join('');
          if (bay.key === 'rank') {
            books += bay.items.map(function (it) { return rankLi(ranked[bay.offset + it.index], rankInfo[bay.offset + it.index], it, left + it.x, chart.hasPrev); }).join('');
            rest += props;
            return;
          }
          var g = groups[bay.key];
          var lis = bay.items.map(function (it) { return '<li>' + bookHTML(bookInfo(g.books[bay.offset + it.index]), it, left + it.x) + '</li>'; }).join('');
          rest += (bay.first ? '<h2 class="shelf-tag" style="left:' + px(left) + ';top:' + px(SHELF.floor) + '"><a href="' + esc(g.href) + '">' + esc(g.name) +
            '<small>' + esc(g.note || '全部') + '</small></a></h2>' : '') + '<ol aria-label="' + esc(g.name) + '">' + lis + '</ol>' + props;
        });
        var html = '<div class="shelf-row r' + (n ? 2 + n % 2 : 1) + '">' +
          (isRank ? '<ol start="' + (row[0].offset + 1) + '" aria-label="金石堂漫畫月排行">' + books + '</ol>' : '') + rest + '</div>';
        (isRank ? rankRows : otherRows).push(html);
      });
      document.getElementById('rankList').innerHTML = rankRows.join('');
      document.getElementById('homeShelf').innerHTML = otherRows.join('');
      paintWebtoons();
    }
    mountCase(paint);
    renderRankNote(chart);
  }

  // 榜單的一本：名次牌掛在層板前緣，升降牌掛在名次牌下面
  function rankLi(r, info, it, x, hasPrev) {
    var w = shelfSize(sizes, it.id, it.kind).adv;
    return '<li>' + bookHTML(info, it, x) +
      (r.book ? '' : '<span class="slip" style="left:' + px(x + w / 2) + '">本站<br>未收錄</span>') +
      '<span class="plate" style="left:' + px(x + w / 2) + ';top:' + px(SHELF.floor - 3) + '">第 <b class="rank">' + r.rank + '</b> 名</span>' +
      (hasPrev ? '<span class="hang" style="left:' + px(x + w / 2) + ';top:' + px(SHELF.floor + 23) + '">' + diffHTML(r.diff) + '</span>' : '') + '</li>';
  }

  // 量寬度、定放大倍率。瀏覽器拍整頁或縮到最小時會短暫變成 1 px，不要為它重排
  var fit;
  function fitCase() {
    var root = document.documentElement;
    if (root.clientWidth < 200) return;
    fit = shelfFit(root.clientWidth);
    root.style.setProperty('--u', fit.unit + 'px');
    root.setAttribute('data-case', fit.kind);
  }
  // 書櫃放進頁面：換寬度時格數變了才重排。回傳的函式給搜尋、篩選用，書單變了就重畫
  function mountCase(paint) {
    var shape = '';
    function draw() {
      if (!fit) return;
      closeCard();
      cards = [];
      paint(fit);
      watchImages();
    }
    function fitAll() {
      fitCase();
      if (!fit || shape === fit.kind + fit.bays) return;
      shape = fit.kind + fit.bays;
      draw();
    }
    fitAll();
    // 排完書可能多出直向捲軸、寬度變窄，再量一次
    fitAll();
    window.addEventListener('resize', function () { closeCard(); fitAll(); });
    return draw;
  }

  // 一整面書櫃的 HTML（書庫、必讀經典、有生之年）。infos＝每本書的說明卡內容，順序就是排書的順序
  function wallHTML(infos, name, seed, minRows) {
    var bayW = SHELF[fit.kind].bay, inset = SHELF[fit.kind].post / 2 + 3;
    return shelfWall(infos, fit, sizes, PROPS, seed, minRows).map(function (row, n) {
      var lis = '', props = '';
      row.forEach(function (bay, b) {
        var left = b * bayW + inset;
        lis += bay.items.map(function (it) {
          var info = infos[bay.offset + it.index], x = left + it.x;
          return '<li>' + bookHTML(info, it, x) +
            (info.isNew ? '<span class="new-tag" style="left:' + px(x + shelfSize(sizes, it.id, it.kind).adv / 2) + '">本月<br>新增</span>' : '') + '</li>';
        }).join('');
        props += bay.props.map(function (p) { return propHTML(p, left); }).join('');
      });
      return '<div class="shelf-row r' + (n ? 2 + n % 2 : 1) + '"><ol start="' + (row[0].offset + 1) + '" aria-label="' + esc(name) + '，第 ' + (n + 1) + ' 層">' + lis + '</ol>' + props + '</div>';
    }).join('');
  }
  // 空的一層書架，中間放一張紙條（載入失敗、找不到）
  function onShelf(html) { return '<div class="shelf-note">' + html + '</div>'; }

  // 圖等那一層快捲到了才載
  var seen = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      seen.unobserve(e.target);
      loadImages(e.target);
    });
  }, { rootMargin: '250px 0px' }) : null;
  function watchImages() {
    if (seen) seen.disconnect();     // 重畫前的那些層已經不在頁面上了
    Array.prototype.forEach.call(document.querySelectorAll('.shelf-row'), function (row) {
      if (seen) seen.observe(row); else loadImages(row);
    });
  }
  function loadImages(row) {
    Array.prototype.forEach.call(row.querySelectorAll('img[data-src]'), function (img) {
      var a = img.closest('a.book');
      // 缺圖：換成素面書加文字書名；連素面書都沒有就只剩底色，書還是在
      if (a) img.onload = function () { a.classList.add('ok'); if (!a.classList.contains('plain')) loaded[img.getAttribute('src')] = true; };
      if (a) img.onerror = function () {
        if (a.classList.contains('plain')) { a.classList.add('bare'); img.remove(); return; }
        a.classList.add('plain');
        img.src = plainURL(a.getAttribute('data-id'), a.classList.contains('face'));
      };
      img.src = img.getAttribute('data-src');
      img.removeAttribute('data-src');
    });
  }

  // ---------- 抽出書與說明卡 ----------
  var opened = null;        // 目前抽出來的那本
  var card = document.getElementById('bookCard');

  function openCard(a, touch) {
    if (opened === a) return;
    if (opened) opened.classList.remove('on');
    opened = a;
    a.classList.add('on');
    pullOut(a);
    var info = cards[a.getAttribute('data-k')];
    card.innerHTML = '<a tabindex="-1"' + (info.href ? ' href="' + esc(info.href) + '"' : '') + (info.external ? ' target="_blank" rel="noopener"' : '') + '>' +
      '<b>' + esc(info.title) + '</b>' + info.lines.map(function (t) { return '<i>' + esc(t) + '</i>'; }).join('') +
      (info.warning ? '<em>內容提醒：' + esc(info.warning) + '</em>' : '') +
      (info.text ? '<span class="bc-text">' + esc(info.text) + '</span>' : '') + (info.href ? '<u>' + esc(info.go) + ' →</u>' : '') + '</a>';
    card.classList.toggle('full', !!info.full);
    card.classList.remove('top');
    card.classList.toggle('sheet', !!touch);
    card.classList.add('show');
    card.style.left = card.style.top = '';
    if (touch) {
      // 說明卡在畫面下方，靠下面的書會被蓋住，往上捲一點讓出來
      var hidden = a.getBoundingClientRect().bottom + 12 - card.getBoundingClientRect().top;
      // 已經在頁面最下面、捲不動了，說明卡改放上面
      if (hidden > document.documentElement.scrollHeight - window.innerHeight - window.pageYOffset) card.classList.add('top');
      else if (hidden > 0) window.scrollBy({ top: hidden, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      return;
    }
    // 卡片放在書的右邊，放不下換左邊；不蓋到書，也不超出畫面下緣
    var r = a.getBoundingClientRect(), root = document.documentElement;
    var pull = a.classList.contains('spine') && a.pullBox ? a.pullBox : { left: r.left, right: r.right };
    var w = card.offsetWidth, h = card.offsetHeight;
    var left = pull.right + 10;
    if (left + w > root.clientWidth - 8) left = Math.min(pull.left, r.left) - w - 10;
    var top = Math.max(8, Math.min(r.top + 6, window.innerHeight - h - 12));
    card.style.left = Math.max(8, left) + window.pageXOffset + 'px';
    card.style.top = top + window.pageYOffset + 'px';
  }
  function closeCard() {
    if (opened) opened.classList.remove('on');
    opened = null;
    if (card) card.classList.remove('show');
  }
  // 抽出來的圖用到才載；靠近書櫃左右邊的書往內挪，不超出畫面
  function pullOut(a) {
    var kinds = ART.books[a.getAttribute('data-id')];
    if (!kinds || !kinds.pull || !a.classList.contains('spine') || a.classList.contains('plain')) return;
    var u = parseFloat(document.documentElement.style.getPropertyValue('--u'));
    var p = kinds.pull, s = kinds.spine, x = Number(a.getAttribute('data-x'));
    var room = document.documentElement.clientWidth / u;
    var left = Math.max(2, Math.min(x - 8 - p[2], room - p[0] - 2));
    a.pullBox = { left: left * u, right: (left + p[0]) * u };
    if (a.querySelector('.pull')) return;
    var img = new Image();
    img.className = 'pull';
    img.alt = '';
    img.style.cssText = box(left - (x - s[2]), s[3] - p[3], p[0], p[1]);
    img.onload = function () { a.classList.add('pulled'); };
    img.src = artURL('books/' + a.getAttribute('data-id') + '-pull');
    a.querySelector('.bk').appendChild(img);
  }

  // 滑鼠：移上去就抽出，點一下進去。觸控：第一下抽出，第二下或點說明卡才進去。鍵盤：Tab 抽出、Enter 進去、Esc 收回
  function bindCard() {
    if (!card) return;
    var touch = false, wasOpen = false, pressedAt = 0;
    function bookOf(e) { return e.target.closest ? e.target.closest('a.book') : null; }
    document.addEventListener('pointerdown', function (e) {
      touch = e.pointerType === 'touch';
      pressedAt = Date.now();
      wasOpen = opened !== null && opened === bookOf(e);
    }, true);
    document.addEventListener('pointerover', function (e) {
      if (e.pointerType === 'touch') return;
      var a = bookOf(e);
      if (a) openCard(a);
      else if (opened && opened !== document.activeElement) closeCard();
    });
    document.addEventListener('focusin', function (e) {
      if (Date.now() - pressedAt < 600) return;      // 手指或滑鼠按下去帶來的焦點不算
      var a = bookOf(e);
      if (a) openCard(a); else closeCard();
    });
    document.addEventListener('click', function (e) {
      var a = bookOf(e);
      var byTouch = touch && Date.now() - pressedAt < 1500;
      if (a && byTouch && !wasOpen) {
        e.preventDefault();
        openCard(a, true);
      } else if (!a && !card.contains(e.target)) closeCard();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeCard(); });
    // 從詳情頁按上一頁回來，書要是收好的
    window.addEventListener('pageshow', closeCard);
  }
  bindCard();

  // 榜單依據要寫在畫面上，不然使用者無從判斷這個排名是怎麼來的
  function renderRankNote(chart) {
    var el = document.getElementById('rankNote');
    if (!chart) {
      el.textContent = '金石堂的榜單暫時讀不到，請稍後再來看。下面的書照常可以翻。';
      return;
    }
    var url = chartURL(chart.sourceUrl);
    el.innerHTML = '依' + (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(chart.source) + '</a>' : esc(chart.source)) +
      '整理，資料日期 ' + esc(chart.date) + '。同系列合併，取最前面的名次；不含限制級與未標分級的書。';
  }

  // ---------- 條漫推薦 ----------
  // 固定精選，不是排名。點書連到官方平台，本站沒有詳情頁
  var WEBTOON_HOME = 20;
  function webtoonInfo(m) {
    var link = m.link || {};
    var shop = String(link.label).match(/^(.+)（(.+)）$/);     // 只有紙本書的寫成「博客來（單行本）」
    var href = /^https:\/\//i.test(link.url) ? String(link.url) : null;     // 資料檔的網址只放行 https
    return {
      id: m.id, title: m.title, href: href, external: true, status: m.state, isNew: m.isNew, full: true,
      label: [m.title, m.author, '條漫', m.state, href && '連到 ' + link.label + '（開新分頁）'].filter(Boolean).join('，'),
      lines: [m.author, [m.genre.join('・'), m.state].filter(Boolean).join('｜'), m.adaptation && '改編：' + m.adaptation].filter(Boolean),
      warning: m.warning, text: m.synopsis, go: shop ? '去' + shop[1] + '看' + shop[2] : '去 ' + link.label + ' 看'
    };
  }
  // list＝已上架的條漫，讀不到是 null。回傳畫書架的函式，首頁重排時一起畫
  function webtoonPainter(list) {
    var box = document.getElementById('webtoonShelf');
    if (!list || !list.length) {
      return function () { box.innerHTML = onShelf('<div class="error"><p>條漫推薦暫時讀不到，請稍後再來看。</p></div>'); };
    }
    document.getElementById('webtoonNote').innerHTML = '固定精選，不是排名。每月更新，<span class="nowrap">上次更新 ' + esc(list[0].releaseDate) + '</span>。' +
      (list.length > WEBTOON_HOME ? '<span class="nowrap">這裡放最新 ' + WEBTOON_HOME + ' 部</span>，<a class="nowrap" href="library.html?status=webtoon">全部 ' + list.length + ' 部在書庫</a>。' : '');
    var infos = list.slice(0, WEBTOON_HOME).map(webtoonInfo);
    return function () { box.innerHTML = wallHTML(infos, '條漫推薦', todaySeed(), 2); };
  }
  // 從別頁點「條漫」進來時書架還沒畫，瀏覽器找不到位置可停，所以畫完再捲一次
  function scrollToWebtoon() {
    if (page === 'index' && location.hash === '#webtoon') document.getElementById('webtoon').scrollIntoView({ behavior: 'instant' });
  }

  // 固定收藏分頁：不看排行，照固定名次排成一面書櫃，名次寫在說明卡與 aria-label，不掛名次牌。
  // 必讀經典多併入書池的完結書：接在後面、沒有名次，連結帶 from 才回得來
  function renderFixed(books, key) {
    var name = FIXED[key].text;
    var infos = books.slice().sort(function (a, b) {
      return (a.fixedRank || 9999) - (b.fixedRank || 9999);
    }).map(function (m) {
      if (m.src !== 'manga') return bookInfo(m, [name + '第 ' + m.fixedRank + ' 名']);
      var info = bookInfo(m);
      info.href += '&from=essentials';
      return info;
    });
    mountCase(function () {
      document.getElementById('fixedList').innerHTML = wallHTML(infos, name, todaySeed(), 2);
    });
  }

  // 書庫頁：三檔合併，搜尋 → 類型／完結篩選。合併與排序全交給 library.js，這裡只做 DOM 與事件
  function renderLibrary(all, noWebtoons) {
    var searchEl = document.getElementById('libSearch');
    var chipsEl = document.getElementById('libChips');
    var statusEl = document.getElementById('libStatus');
    var countEl = document.getElementById('libCount');
    var listEl = document.getElementById('libList');
    var state = { q: qs('q') || '', genre: '全部', status: /^(ended|ongoing|webtoon)$/.test(qs('status')) ? qs('status') : 'all' };
    if (searchEl) searchEl.value = state.q;

    function chip(attr, value, text) { return '<button type="button" class="chip" ' + attr + '="' + esc(value) + '">' + esc(text) + '</button>'; }
    chipsEl.innerHTML = ['全部'].concat(genreCounts(all).map(function (c) { return c.genre; })).map(function (g) { return chip('data-g', g, g === '全部' ? '全部類型' : g); }).join('');
    statusEl.innerHTML = [['all', '全部'], ['ended', '已完結'], ['ongoing', '未完結'], ['webtoon', '條漫']].map(function (o) { return chip('data-s', o[0], o[1]); }).join('');
    // 只改按下的狀態，不重畫按鈕，鍵盤焦點才不會掉
    function markChips() {
      [[chipsEl, 'data-g', state.genre], [statusEl, 'data-s', state.status]].forEach(function (c) {
        Array.prototype.forEach.call(c[0].querySelectorAll('button'), function (b) {
          b.setAttribute('aria-pressed', String(b.getAttribute(c[1]) === c[2]));
        });
      });
    }

    var hit = [], shown = null, draw = null;
    function paintWall() {
      if (hit.length) {
        listEl.innerHTML = wallHTML(hit.map(function (b) { return bookInfo(b); }), '書庫', todaySeed());
        return;
      }
      listEl.innerHTML = onShelf(errBox(state.status === 'webtoon' && noWebtoons ? '條漫資料暫時讀不到，請稍後再來看。' : '找不到' + (state.q ? '與「' + state.q + '」相關的書' : '符合條件的書') + '，換個關鍵字，或把類型與完結條件放寬試試。',
        '<button type="button" class="btn" id="libClear">看全部 ' + all.length + ' 本</button>'));
    }
    function paintList() {
      hit = filterBooks(searchBooks(all, state.q), { genre: state.genre, status: state.status });
      countEl.textContent = hit.length ? '共 ' + hit.length + ' 本' : '找不到符合的書';
      markChips();
      // 多打一個字但結果一樣時不重畫；找不到時紙條上有關鍵字，一定要重畫
      var key = hit.map(function (b) { return b.id; }).join();
      if (key && key === shown) return;
      shown = key;
      if (draw) draw(); else draw = mountCase(paintWall);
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
    function search() {
      state.q = searchEl.value;
      paintList();
      syncURL();
    }
    // 注音、拼音還沒選字時先不搜，不然書架會一直閃「找不到」
    searchEl.addEventListener('input', function (e) { if (!e.isComposing) search(); });
    searchEl.addEventListener('compositionend', search);
    // 邊打邊找，按 Enter 不必重新載入頁面
    searchEl.form.addEventListener('submit', function (e) { e.preventDefault(); });
    chipsEl.addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      state.genre = btn.getAttribute('data-g');
      paintList();
    });
    statusEl.addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      state.status = btn.getAttribute('data-s');
      paintList();
    });
    listEl.addEventListener('click', function (e) {
      if (!e.target.closest('#libClear')) return;
      state.genre = '全部';
      state.status = 'all';
      searchEl.value = '';
      search();
      statusEl.querySelector('button').focus({ preventScroll: true });
    });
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
      detail.innerHTML = onShelf(errBox('找不到這本漫畫，到書庫找找看吧。', '<a class="btn" href="library.html">去書庫找書</a>'));
      chList.innerHTML = '';
      document.body.setAttribute('data-state', 'error');
      return;
    }
    document.title = m.title + '｜' + (cfg ? cfg.text : '台漫榜');
    var hit = chart && chart.list.find(function (r) { return r.book && r.book.id === m.id && r.book.src === (from.key || 'manga'); });
    var rankLine = hit ? '金石堂漫畫月排行第 ' + hit.rank + ' 名（' + chart.date + '）' : '';
    if (cfg) {
      rankLine = cfg.text + '第 ' + m.fixedRank + ' 名，共 ' + dataset.length + ' 本。' + cfg.chapterWord + (rankLine ? '。' + rankLine : '');
    } else if (!hit) {
      rankLine = chart ? '未進入金石堂漫畫月排行前 ' + chart.list.length + ' 部（' + chart.date + '）' : '榜單暫時讀不到';
    }
    document.getElementById('crumbTitle').textContent = m.title;
    detail.innerHTML = stageHTML(m) +
      '<div class="book-sheet"><h1>' + esc(m.title) + '</h1>' +
      '<p class="meta">' + esc(m.author) + ' · ' + m.genre.map(esc).join(' / ') + '</p>' +
      '<p class="meta rankline">' + esc(rankLine).replace(/\d{4}-\d\d-\d\d/g, '<span class="nowrap">$&</span>') + '</p>' +
      '<p class="synopsis">' + esc(m.synopsis) + '</p>' +
      (m.status ? '<p class="synopsis status"><b>作品現況</b>' + esc(m.status) + '</p>' : '') +
      '</div>';
    bindStage(m);
    var chs = m.chapters.slice().sort(function (a, b) { return a.num - b.num; });
    chList.innerHTML = chs.map(function (c, i) {
      var num = Number(c.num) || 0;
      var prev = i ? Number(chs[i - 1].num) || 0 : num - 1;
      var gap = num - prev > 1
        ? '<li class="ch-gap">中間第 ' + (prev + 1) + (num - prev > 2 ? ' 到 ' + (num - 1) : '') + ' 話未收錄</li>' : '';
      return gap + '<li><a href="chapter.html?id=' + esc(m.id) + '&ch=' + num + from.suffix + '">' +
        '<span class="ch-num">第 ' + num + ' 話</span>' +
        // 有些作品原作只有話數、沒有標題，改放劇情開頭（CSS 收成一行）
        (c.title ? '<span class="ch-title">' + esc(c.title) + '</span>' : '<span class="ch-title lead">' + esc((c.plot || '').slice(0, 60)) + '</span>') +
        (c.plot ? '' : '<span class="ch-todo">劇情查證中</span>') + '</a></li>';
    }).join('');
  }

  // 詳情頁的場景：沙漏、立著的書、燭台站在同一層書架上。位置是格 px，放大倍率由 CSS 的 #detail 決定
  function stageHTML(m) {
    var pull = ART.books[m.id] && ART.books[m.id].pull;
    var wide = pull ? Math.max(0, pull[0] - 125) / 2 : 0;      // 厚的書往兩邊讓開，不壓到燭台
    function prop(name, x) {
      var a = ART.props[name];
      return '<img class="prop-img" alt="" src="' + esc(artURL(name)) + '" style="' + box(x - a[2], SHELF.floor - 4 - a[3], a[0], a[1]) + '">';
    }
    return '<div class="stage" aria-hidden="true">' + prop('hourglass', -wide) + prop('candle', 206 + wide) +
      (pull ? '<img class="stand" alt="" src="' + esc(artURL('books/' + m.id + '-pull')) + '" style="' + box(78 - wide, SHELF.floor - 2 - pull[3], pull[0], pull[1]) + '">' : plainStand(m)) + '</div>';
  }
  // 還沒算圖或圖讀不到：素面書加文字書名
  function plainStand(m) {
    var a = ART.props['blank-aw'];
    return '<span class="stand plain" style="' + box(108, SHELF.floor - 2 - a[3], a[0], a[1]) + ';--fs:' + px(titleSize(m.title, a[4], a[5])) + '">' +
      '<img alt="" src="' + esc(plainURL(m.id, true)) + '"><span class="bt">' + esc(m.title) + '</span></span>';
  }
  function bindStage(m) {
    var img = document.querySelector('img.stand');
    if (!img) return;
    function swap() { img.outerHTML = plainStand(m); }
    if (img.complete && !img.naturalWidth) swap(); else img.onerror = swap;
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
      box.innerHTML = onShelf(errBox('找不到這一話，到書庫找找看吧。', '<a class="btn" href="library.html">去書庫找書</a>'));
      ['crumbBook', 'crumbCh'].forEach(function (id) { setText(id, '找不到'); });
      document.body.setAttribute('data-state', 'error');
      return;
    }
    var cb = document.getElementById('crumbBook');
    cb.textContent = m.title;
    cb.href = 'manga.html?id=' + encodeURIComponent(m.id) + suffix;
    document.getElementById('crumbCh').textContent = '第 ' + ch + ' 話';
    var nums = m.chapters.map(function (x) { return Number(x.num) || 0; }).sort(function (a, b) { return a - b; });
    var before = nums.filter(function (n) { return n < ch; });
    var prev = before.length ? before[before.length - 1] : null;
    var next = nums.filter(function (n) { return n > ch; })[0] || null;
    // 收錄的話號中間有斷，寫「下一話」會讓人以為是接著的劇情
    function step(num, word) {
      if (num === null) return '<span class="btn off">' + word + '</span>';
      var text = Math.abs(num - ch) === 1 ? word : '跳到第 ' + num + ' 話';
      return '<a class="btn" href="chapter.html?id=' + esc(m.id) + '&ch=' + num + suffix + '">' + text + '</a>';
    }
    var toBook = 'href="manga.html?id=' + esc(m.id) + suffix + '">';
    var c = m.chapters.find(function (x) { return Number(x.num) === ch; });
    nav.innerHTML = step(prev, '上一話') + (c ? '<a class="btn ghost" ' + toBook + '章節列表</a>' : '') + step(next, '下一話');
    if (!c) {
      document.title = '第 ' + ch + ' 話未收錄｜' + m.title;
      box.innerHTML = onShelf(errBox('《' + m.title + '》的第 ' + ch + ' 話本站沒有收錄。', '<a class="btn" ' + toBook + '看收錄了哪幾話</a>'));
      document.body.setAttribute('data-state', 'error');
      return;
    }
    document.title = '第 ' + ch + ' 話' + (c.title ? ' ' + c.title : '') + '｜' + m.title;
    if (!c.plot) box.className = 'no-plot';
    box.innerHTML = '<p class="book-label">' + esc(m.title) + '</p>' +
      '<h1><span class="ch-num">第 ' + ch + ' 話</span>' + esc(c.title) + '</h1>' +
      '<p class="plot">' + esc(c.plot || '這一話的劇情還在查證，先不提供摘要。') + '</p>' +
      '<p class="disclaimer">本頁為劇情介紹，非漫畫原文，支持正版。</p>';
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
