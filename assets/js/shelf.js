// shelf.js — 排書的計算：哪本放哪一格、露書背還是正面、哪裡斜靠、剩的空位放什麼擺設。
// 只算數字，不碰資料檔也不碰畫面；同樣的輸入一定排出同樣的結果。
// 單位是「格 px」：書櫃素材的 1 CSS px。實際大小由畫面乘上 shelfFit() 給的 unit。
var SHELF = {
  row: 242.62,    // 一層的高度
  floor: 222.8,   // 層板頂的前緣離這一層上緣多遠，書與擺設都站在這條線上
  desk: { bay: 720, post: 34, head: 168.5 },
  phone: { bay: 476, post: 21, head: 267.5 }
};

// 依可用寬度決定用哪一種書櫃、幾格、放大幾倍。寬螢幕是整座放大，不是加更多格，才不會右邊空一塊
function shelfFit(width) {
  var kind = width < 1100 ? 'phone' : 'desk';
  var bays = kind === 'phone' ? (width < 700 ? 1 : 2) : Math.max(2, Math.round(width / 1280));
  return { kind: kind, bays: bays, unit: width / (bays * SHELF[kind].bay) };
}

// 一格裡面可以放東西的寬度
function shelfInner(kind) {
  return SHELF[kind].bay - SHELF[kind].post - 6;
}

// 每本書的尺寸 [寬, 高, 原點x, 原點y, 佔寬, 書高]；還沒算圖的書給一個由 id 決定的預設大小
function shelfSize(art, id, kind) {
  var a = art[id] && art[id][kind];
  if (a) return { w: a[0], h: a[1], ax: a[2], ay: a[3], adv: a[4], tall: a[5] };
  var w = 48 + xfnv1a(id) % 15;
  return { w: w + 8, h: 205, ax: 4, ay: 202, adv: w, tall: 180 };
}

// 排一格。books：[{ id, plain }]，plain＝素面書，只有書背。
// o：{ width, art, seed, props: [{ name, w }]（空位夠才放，照順序試）, gap, spread, maxFaces }，spread＝榜單每本至少佔多寬
// 回傳 { items: [{ id, index, kind, x, rot }], props: [{ name, x }], count }，x 從這一格內緣起算
function shelfBay(books, o) {
  var gap = o.gap === undefined ? 1 : o.gap;
  var items = [], used = 0, i;
  // 榜單每本底下都掛名次牌，位子至少要跟牌子一樣寬（o.spread），書站在位子中間
  var slot = o.spread || 0;
  for (i = 0; i < books.length; i++) {
    var adv = Math.max(slot, shelfSize(o.art, books[i].id, 'spine').adv);
    if (used + adv > o.width) break;
    items.push({ id: books[i].id, index: i, kind: 'spine', adv: adv, rot: 0 });
    used += adv + gap;
  }
  var count = items.length;
  var left = o.width - used + gap;
  var props = [];
  function addProp(room) {
    var all = o.props || [];
    for (var p = 0; p < all.length; p++) {
      if (props.indexOf(all[p]) === -1 && left - room >= all[p].w + 12) {
        props.push(all[p]);
        left -= all[p].w + 12;
        return true;
      }
    }
    return false;
  }
  // 有空位就把幾本轉成正面，順序由 id 與日期決定；兩本正面不相鄰，真的還很空才允許
  var order = items.filter(function (it) { return !books[it.index].plain && o.art[it.id] && o.art[it.id].face; })
    .sort(function (a, b) { return xfnv1a(a.id + o.seed) - xfnv1a(b.id + o.seed) || a.index - b.index; });
  var faces = 0;
  [false, true].forEach(function (adjacent) {
    order.forEach(function (it) {
      if (it.kind === 'face' || faces >= (o.maxFaces || 99)) return;
      var near = [items[it.index - 1], items[it.index + 1]].some(function (n) { return n && n.kind === 'face'; });
      var face = shelfSize(o.art, it.id, 'face').adv + 5;
      if (near !== adjacent || left < face - it.adv) return;
      left -= face - it.adv;
      it.kind = 'face';
      it.adv = face;
      faces++;
    });
  });
  if (slot) addProp(0);               // 榜單只放一件，其餘的空位平均留在書與書之間
  else while (addProp(6));
  var x = 0, extra = slot && count ? Math.min(44, left / count) : 0;
  items.forEach(function (it, n) {
    var own = shelfSize(o.art, it.id, it.kind).adv;
    it.x = x + extra / 2 + (slot ? (it.adv - own) / 2 : 0);
    // 最後一本斜靠在前一本上，把剩的縫用掉
    if (!slot && n === count - 1 && n > 2 && it.kind === 'spine' && items[n - 1].kind === 'spine' && left > 16) {
      var tall = shelfSize(o.art, it.id, 'spine').tall;
      var lean = Math.min(left - 4, tall * .15);
      it.rot = -Math.round(Math.asin(lean / tall) * 5730) / 100;
      it.x += lean;
      x += lean;
    }
    x += it.adv + gap + extra;
  });
  // 擺設靠右站
  var px = o.width;
  var placed = props.slice().reverse().map(function (p) {
    px -= p.w + 6;
    return { name: p.name, x: Math.max(px, x) };
  }).reverse();
  return { items: items, props: placed, count: count };
}

// 一格放幾本比較好看：全塞書背會看不到正面，所以留一本正面的位置
function shelfPerBay(width) {
  return Math.floor((width - 140) / 50) + 1;
}

// 首頁：sections 依序是 { key, books, bays }，排成一層一層，每層 fit.bays 格。
// 回傳 [[{ key, first, offset, items, props }…]…]，offset＝這一格第一本在該區書單裡的位置
function shelfHome(sections, fit, art, props, seed) {
  var width = shelfInner(fit.kind);
  var list = sections.filter(function (s) { return s.books.length; });
  var total = list.reduce(function (n, s) { return n + s.bays; }, 0);
  var bays = list.map(function (s) { return s.bays; });
  // 最後一層要排滿：不足的格數補給書最多的區
  for (; total % fit.bays; total++) {
    var big = 0;
    list.forEach(function (s, i) { if (s.books.length / bays[i] > list[big].books.length / bays[big]) big = i; });
    bays[big]++;
  }
  var flat = [];
  list.forEach(function (s, i) {
    var from = 0;
    for (var b = 0; b < bays[i]; b++) {
      var n = Math.ceil((s.books.length - from) / (bays[i] - b));
      if (!s.rank) n = Math.min(n, shelfPerBay(width));
      var turn = flat.length % 2 ? props.slice().reverse() : props;
      var bay = shelfBay(s.books.slice(from, from + n), {
        width: width, art: art, seed: seed, props: turn, spread: s.rank ? 68 : 0, maxFaces: s.rank ? 2 : 0
      });
      flat.push({ key: s.key, first: b === 0, offset: from, items: bay.items, props: bay.props });
      from += bay.count;
    }
  });
  var rows = [];
  for (var r = 0; r < flat.length; r += fit.bays) rows.push(flat.slice(r, r + fit.bays));
  return rows;
}

// 書庫、必讀經典、有生之年：整份書單依序排滿一面書櫃，一本都不能少。
// minRows＝至少排幾層：書少的頁面攤開一點，多幾本露出封面。
// shelfBay 放不下會停，所以每一格從上一格停下的地方接著排；排到最後還有剩就多給一層重來。
// 回傳 [[{ offset, items, props }…]…]，offset＝這一格第一本在書單裡的位置
function shelfWall(books, fit, art, props, seed, minRows) {
  var width = shelfInner(fit.kind);
  var need = Math.max(1, Math.ceil(books.length / shelfPerBay(width)), (minRows || 0) * fit.bays);
  // 超過一層就把每層都排滿；一層以內靠左排緊，右邊空著的格子只放擺設
  var used = need > fit.bays ? Math.ceil(need / fit.bays) * fit.bays : need;
  for (;; used = Math.ceil((used + 1) / fit.bays) * fit.bays) {
    var flat = [], from = 0;
    for (var b = 0; b < used; b++) {
      var bay = shelfBay(books.slice(from, from + Math.ceil((books.length - from) / (used - b))), {
        width: width, art: art, seed: seed, props: flat.length % 2 ? props.slice().reverse() : props
      });
      flat.push({ offset: from, items: bay.items, props: bay.props });
      from += bay.count;
    }
    if (from >= books.length) break;
  }
  while (flat.length % fit.bays) flat.push({ offset: from, items: [], props: shelfBay([], { width: width, art: art, seed: seed, props: props }).props });
  var rows = [];
  for (var r = 0; r < flat.length; r += fit.bays) rows.push(flat.slice(r, r + fit.bays));
  return rows;
}
