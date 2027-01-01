// check_shelves.mjs — 書櫃一本都不能少：node tools/check_shelves.mjs
// shelfBay() 放不下會停，排法一改就可能安靜地掉書，所以三個書櫃頁各寬度都要數一遍；
// 搜尋會剩下任意本數，再用 0 本到全部逐一排，確認不掉書、不重疊、不多留空層。
// --break＝故意讓每一頁少排一格，這時一定要紅。
import vm from 'node:vm';
import { read, render, booksIn, SCRIPTS } from './render_page.mjs';

const broken = process.argv.includes('--break');
const source = (text, file) => broken && file.endsWith('/shelf.js')
  ? text.replace("  while (flat.length % fit.bays) flat.push", "  flat[flat.length - 1].items = [];\n  while (flat.length % fit.bays) flat.push") : text;
if (broken && source(read('assets/js/shelf.js'), '/shelf.js') === read('assets/js/shelf.js')) throw new Error('--break 沒有改到程式');
let failed = 0;
async function test(name, fn) {
  try { await fn(); console.log('PASS', name); }
  catch (e) { failed++; console.log('FAIL', name, '\n   ', e.message); }
}
function ok(cond, msg) { if (!cond) throw new Error(msg); }
const load = (f) => JSON.parse(read('data/' + f + '.json'));
const ids = (list) => list.map((b) => b.id);
const manga = load('manga'), essentials = load('essentials'), classics = load('classics');
// 條漫到了上架日（台灣日期）才算進書庫
const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
const webtoons = load('webtoons').filter((b) => b.releaseDate <= today);
const WANT = {
  library: ['libList', ids([...manga, ...essentials, ...classics, ...webtoons])],
  essentials: ['fixedList', ids([...essentials, ...manga.filter((b) => b.ended)])],
  timeless: ['fixedList', ids(classics)]
};

for (const [page, [box, want]] of Object.entries(WANT)) for (const width of [320, 390, 820, 1440, 2560]) {
  await test(`${page} ${width} 寬：${want.length} 本全部在書架上，沒有重複`, async () => {
    const got = booksIn((await render(page, '', { width, source }))[box].innerHTML).map((b) => b.id);
    const lost = want.filter((id) => !got.includes(id));
    ok(!lost.length, `少了 ${lost.length} 本：` + lost.join('、'));
    ok(got.length === want.length, `排了 ${got.length} 本`);
  });
}

const ctx = vm.createContext({});
vm.runInContext(SCRIPTS.slice(0, 4).map((f) => source(read(f), f)).join('\n'), ctx);
const all = WANT.library[1].map((id) => ({ id }));
const props = [{ name: 'candle', w: 100 }, { name: 'hourglass', w: 74 }];
for (const width of [320, 820, 1440]) {
  await test(`${width} 寬：剩 0～${all.length} 本都排得下、不重疊、不多留空層，重排結果一樣`, () => {
    const fit = ctx.shelfFit(width), inner = ctx.shelfInner(fit.kind), art = ctx.SHELF_ART.books;
    for (let n = 0; n <= all.length; n++) {
      const list = all.slice(all.length - n);
      const rows = ctx.shelfWall(list, fit, art, props, '2027-01-01');
      const bays = rows.flat();
      ok(rows.length && rows.every((r) => r.length === fit.bays), n + ' 本：有一層格數不足');
      const placed = bays.flatMap((b) => b.items.map((it) => list[b.offset + it.index].id));
      ok(JSON.stringify(placed) === JSON.stringify(ids(list)), n + ' 本：排了 ' + placed.length + ' 本或順序不對');
      ok(rows.length === 1 || rows.every((r) => r.some((b) => b.items.length)), n + ' 本：有空的一層');
      for (const b of bays) b.items.forEach((it, i) => {
        const end = it.x + ctx.shelfSize(art, it.id, it.kind).adv;
        ok(end <= (b.items[i + 1] ? b.items[i + 1].x : inner) + .5, n + ' 本：' + it.id + ' 疊到右邊');
      });
      ok(JSON.stringify(rows) === JSON.stringify(ctx.shelfWall(list, fit, art, props, '2027-01-01')), n + ' 本：重排結果不同');
    }
  });
}
console.log(failed ? `\n${failed} FAIL` : '\nALL PASS');
process.exit(failed ? 1 : 0);
