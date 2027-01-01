// check_pages.mjs — 無瀏覽器渲染冒烟測試（僅本機執行）：
/// 用 node:vm 載入 ranking.js / library.js / app.js，stub 最小 DOM + fetch，檢查各頁 render。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const rankingSrc = fs.readFileSync(path.join(root, 'assets/js/ranking.js'), 'utf8');
const librarySrc = fs.readFileSync(path.join(root, 'assets/js/library.js'), 'utf8');
const appSrc = fs.readFileSync(path.join(root, 'assets/js/app.js'), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function makeEls() {
  const els = {};
  const ids = ['dateBadge', 'heroDate', 'shelf', 'shelf2', 'rankNote', 'genreChips', 'globalList', 'globalNote', 'rankList', 'fixedList', 'detail',
    'chList', 'chapter', 'chNav', 'crumbTitle', 'crumbCh', 'crumbHome', 'crumbBook'];
  for (const id of ids) els[id] = { textContent: '', innerHTML: '', href: '', style: {}, addEventListener: () => {}, getBoundingClientRect: () => ({ top: 0 }) };
  return els;
}

async function runCase(name, page, search, check, patch = (d) => d) {
  const els = makeEls();
  const sandbox = {
    console,
    URLSearchParams,
    document: {
      body: { getAttribute: () => page, setAttribute: () => {} },
      getElementById: (id) => els[id] || null,
      querySelectorAll: () => [],
      querySelector: () => ({ classList: { toggle: () => {} }, offsetHeight: 0, getBoundingClientRect: () => ({ top: 0 }) }),
      title: '',
    },
    location: { search, pathname: '/' + page + '.html' },
    window: { addEventListener: () => {}, scrollY: 0, matchMedia: () => ({ matches: true }) },
    fetch: (url) => {
      const p = path.join(root, url);
      return Promise.resolve({ ok: true, json: () => Promise.resolve(patch(JSON.parse(fs.readFileSync(p, 'utf8')), url)) });
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(rankingSrc + '\n' + librarySrc + '\n' + appSrc, sandbox);
  await sleep(50);
  check(els);
  console.log('PASS', name);
}

const count = (html, tag) => (html.match(new RegExp('<' + tag, 'g')) || []).length;

await runCase('timeless 列出 18 本', 'timeless', '', (els) => {
  if (count(els.fixedList.innerHTML, 'li') !== 18) throw new Error('fixedList 筆數=' + count(els.fixedList.innerHTML, 'li'));
  if (!els.fixedList.innerHTML.includes('src=classics')) throw new Error('缺少 src=classics 連結');
  if (!els.dateBadge.textContent.includes('18')) throw new Error('badge 未顯示 18 本：' + els.dateBadge.textContent);
});
await runCase('essentials 分頁可渲染', 'essentials', '', (els) => {
  const n = count(els.fixedList.innerHTML, 'li');
  if (n === 0) throw new Error('essentials 是空的');
  if (!els.fixedList.innerHTML.includes('src=essentials')) throw new Error('缺少 src=essentials 連結');
});
await runCase('index 維持 10 本', 'index', '', (els) => {
  if (count(els.rankList.innerHTML, 'li') !== 10) throw new Error('rankList 筆數=' + count(els.rankList.innerHTML, 'li'));
});
await runCase('manga 無 src 讀不到 classics 書', 'manga', '?id=berserk', (els) => {
  if (!els.detail.innerHTML.includes('找不到這本漫畫')) throw new Error('預期友善錯誤');
});
await runCase('manga classics 詳情', 'manga', '?id=berserk&src=classics', (els) => {
  if (!els.detail.innerHTML.includes('固定收藏第 2 名')) throw new Error('缺少固定名次：' + els.detail.innerHTML.slice(0, 120));
  if (!els.chList.innerHTML.includes('src=classics')) throw new Error('章節連結未帶 src');
});
await runCase('chapter classics 導覽', 'chapter', '?id=kingdom&src=classics&ch=886', (els) => {
  if (!els.chNav.innerHTML.includes('src=classics')) throw new Error('上下話未帶 src');
  if (!els.chapter.innerHTML.includes('支持正版')) throw new Error('缺少正版聲明');
});
await runCase('chapter 末話下一話置灰', 'chapter', '?id=nana&src=classics&ch=84', (els) => {
  if (!els.chNav.innerHTML.includes('btn off')) throw new Error('末話應置灰');
});
await runCase('無效 id/ch 友善錯誤', 'chapter', '?id=nope&ch=999', (els) => {
  if (!els.chapter.innerHTML.includes('找不到')) throw new Error('預期友善錯誤');
});
const blankFirst = (d, url) => {
  if (url.includes('manga.json')) d.find((b) => b.id === 'one-piece').chapters[0].plot = '';
  return d;
};
await runCase('劇情留空時說明還在查證', 'chapter', '?id=one-piece&ch=1', (els) => {
  if (!els.chapter.innerHTML.includes('<p class="plot">這一話的劇情還在查證，先不提供摘要。</p>')) throw new Error('沒有說明：' + els.chapter.innerHTML);
}, blankFirst);
await runCase('有劇情的話不顯示查證說明', 'chapter', '?id=one-piece&ch=2', (els) => {
  if (els.chapter.innerHTML.includes('還在查證')) throw new Error('不該出現查證說明');
}, blankFirst);
console.log('ALL PASS');
