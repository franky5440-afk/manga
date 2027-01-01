// check_home_picks.mjs — 首頁「書庫精選」契約（spec.md §12.2）
// 執行：node tools/check_home_picks.mjs
// 前半段驗 library.js 的 dailyPicks() 純函式；後半段跑首頁 render，驗精選那一區。
import vm from 'node:vm';
import { read, render, booksIn } from './render_page.mjs';

let failed = 0;
async function test(name, fn) {
  try { await fn(); console.log('PASS', name); }
  catch (e) { failed++; console.log('FAIL', name, '\n   ', e.message); }
}
function ok(cond, msg) { if (!cond) throw new Error(msg); }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ── dailyPicks 純函式 ─────────────────────────────────────
const ctx = vm.createContext({});
vm.runInContext(read('assets/js/ranking.js') + '\n' + read('assets/js/library.js'), ctx);
const pool = JSON.parse(read('data/manga.json'));
const ids = (list) => Array.from(list, (b) => b.id);
// 規格的參考算法：依 xfnv1a(id + seed) 由小到大、同值依 id，排除 excludeIds 後取前 n 本
function expected(list, exclude, seed, n) {
  const ex = new Set(exclude || []);
  return list.filter((b) => !ex.has(b.id))
    .map((b) => ({ id: b.id, h: ctx.xfnv1a(b.id + seed) }))
    .sort((a, b) => a.h - b.h || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, n).map((x) => x.id);
}
const TOP = ['bleach', 'frieren', 'attack-on-titan', 'jujutsu-kaisen', 'demon-slayer', 'one-piece', 'my-hero-academia', 'haikyu', 'naruto', 'chainsaw-man'];

await test('dailyPicks 是 library.js 的全域函式', () => {
  ok(typeof ctx.dailyPicks === 'function', 'library.js 沒有 dailyPicks');
});
await test('dailyPicks：排除前 10 名後依 xfnv1a(id + seed) 取 10 本', () => {
  const got = ids(ctx.dailyPicks(pool, TOP, '2026-09-14', 10));
  ok(same(got, expected(pool, TOP, '2026-09-14', 10)), '實際 ' + got.join(','));
  ok(got.every((id) => !TOP.includes(id)), '混入了前 10 名的書');
});
await test('dailyPicks：同一個 seed 結果固定，換日期會換一批', () => {
  const a = ids(ctx.dailyPicks(pool, TOP, '2026-09-14', 10));
  ok(same(a, ids(ctx.dailyPicks(pool, TOP, '2026-09-14', 10))), '同 seed 兩次結果不同');
  ok(!same(a, ids(ctx.dailyPicks(pool, TOP, '2026-09-15', 10))), '換日期結果完全相同');
});
await test('dailyPicks：回傳複本並帶 src="manga" 與布林 ended，不改動輸入', () => {
  const before = JSON.stringify(pool);
  const got = ctx.dailyPicks(pool, TOP, '2026-09-14', 10);
  ok(Array.from(got).every((b) => b.src === 'manga' && typeof b.ended === 'boolean'), '缺 src 或 ended');
  got[0].title = '被改掉';
  ok(JSON.stringify(pool) === before, '輸入陣列或物件被改動');
});
await test('dailyPicks：可用數量不足 n 時全給；excludeIds 為 null 時不排除；空書池回傳空陣列', () => {
  const small = pool.slice(0, 12);
  ok(ctx.dailyPicks(small, TOP, '2026-09-14', 10).length === small.filter((b) => !TOP.includes(b.id)).length, '數量不足時應全部回傳');
  ok(same(ids(ctx.dailyPicks(pool, null, 'x', 5)), expected(pool, [], 'x', 5)), 'excludeIds 為 null 時結果不符');
  ok(ctx.dailyPicks(null, TOP, 'x', 10).length === 0, '空書池應回傳空陣列');
});

// ── 首頁 render ───────────────────────────────────────────
await test('index render：精選 10 本都是榜外的完結書、順序等於 dailyPicks、不顯示名次；首頁沒有重複的書', async () => {
  const els = await render('index', '');
  const ranked = booksIn(els.rankList.innerHTML).map((b) => b.id).filter(Boolean);
  const row = (els.homeShelf.innerHTML.match(/<ol aria-label="書庫精選">[\s\S]*?<\/ol>/) || [''])[0];
  const picks = booksIn(row).map((b) => b.id);
  const live = JSON.parse(read('data/ranking.json'));
  const seed = ctx.formatDataDate(live.tw.dataDate);
  ok(same(picks, expected(pool.filter((b) => b.ended), ranked, seed, 10)), '精選=' + picks.join(','));
  ok(!els.homeShelf.innerHTML.includes('class="rank"'), '榜單以外不可顯示名次');
  const shown = ranked.concat(booksIn(els.homeShelf.innerHTML).map((b) => b.id));
  ok(new Set(shown).size === shown.length, '有書出現兩次');
});

console.log(failed ? `\n${failed} FAIL` : '\nALL PASS');
process.exit(failed ? 1 : 0);
