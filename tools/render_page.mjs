// render_page.mjs — 各支 check_*.mjs 共用：不開瀏覽器，用 node:vm 跑一頁的 JS，回傳畫好的各區塊。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
export const SCRIPTS = ['ranking', 'library', 'shelf-data', 'shelf', 'app'].map((n) => 'assets/js/' + n + '.js');
const IDS = ['dateBadge', 'rankNote', 'rankList', 'homeShelf', 'webtoonShelf', 'webtoonNote', 'fixedList', 'libList', 'libCount', 'libChips',
  'libStatus', 'libSearch', 'detail', 'chList', 'chapter', 'chNav', 'crumbTitle', 'crumbCh', 'crumbHome', 'crumbBook'];

// o.width＝視窗寬；o.patch(data, url) 可以改資料；o.source(text, file) 可以改程式，用來確認檢查真的會紅
export async function render(page, search, o = {}) {
  const el = () => ({
    textContent: '', innerHTML: '', className: '', href: '', value: '', style: { setProperty: () => {} },
    addEventListener: () => {}, setAttribute: () => {}, getAttribute: () => null, querySelectorAll: () => [],
    getBoundingClientRect: () => ({ top: 0 }), offsetHeight: 0
  });
  const els = Object.fromEntries(IDS.map((id) => [id, el()]));
  els.libSearch.form = el();
  const sandbox = {
    console, URLSearchParams, setTimeout, clearTimeout,
    document: {
      body: { getAttribute: () => page, setAttribute: () => {} },
      documentElement: { ...el(), clientWidth: o.width || 1440 },
      getElementById: (id) => els[id] || null, querySelectorAll: () => [], querySelector: el, title: ''
    },
    location: { search, pathname: '/' + page + '.html', hash: '' },
    history: { replaceState: () => {} },
    window: { addEventListener: () => {} },
    fetch: (url) => Promise.resolve({ ok: true, json: () => Promise.resolve((o.patch || ((d) => d))(JSON.parse(read(url)), url)) })
  };
  vm.createContext(sandbox);
  vm.runInContext(SCRIPTS.map((f) => (o.source || ((t) => t))(read(f), f)).join('\n'), sandbox);
  await new Promise((r) => setTimeout(r, 50));
  els.pageTitle = sandbox.document.title;
  return els;
}
// 書櫃上的書：[{ id, href, label, html }]，照 HTML 裡的順序
export function booksIn(html) {
  return [...html.matchAll(/<a class="book [^>]*>/g)].map(([tag]) => {
    const at = (n) => (tag.match(new RegExp(' ' + n + '="([^"]*)"')) || [])[1];
    return { id: at('data-id'), href: at('href'), label: at('aria-label'), status: at('data-status'), html: tag };
  });
}
