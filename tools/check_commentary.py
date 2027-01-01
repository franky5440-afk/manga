#!/usr/bin/env python3
"""評論句清理契約（AGENTS.md §10.2 第 3 條）。用法：python3 tools/check_commentary.py classics [manga essentials]

只允許改「基準版含禁用詞的章節」的 plot；清理後不得殘留禁用詞、不得新增情節。
例外清單 tools/commentary_exceptions_<檔名>.json，鍵為 "<id>#<話號>"：
  {"kind": "in-story", "words": ["人氣"], "reason": "..."}   詞本身是劇情事實（角色票選、作中讀者等），可改寫其他句子
  {"kind": "needs-research", "words": [...], "reason": "..."} 不新增情節就補不回字數，該話必須維持原文，留待查證後重寫
  {"kind": "rewritten", "reason": "..."} 2027-01-01 劇情查證重寫過的話（只有 manga）：標題與內文可以整段換掉，
      但仍要過禁用詞、字數與標點；內文是空字串時 reason 要寫查不到的原因。不在清單上的話照舊擋
  {"kind": "renamed", "from": "麥林", "to": "梅琳", "reason": "..."} 只改成台灣正式譯名（只有 manga）：先把基準版的舊譯名
      換掉再比對，其他規則全部照舊，所以除了這個名字以外多改一個字都會被擋
"""
import copy, difflib, json, os, re, subprocess, sys

BASE = '183ec32'  # 清理前基準，固定不隨 commit 移動
WORDS = ['讀者', '這部作品', '本作', '餘韻', '津津樂道', '留白', '經典', '銷量', '人氣', '氣氛', '氛圍']
RANGE = {'manga': (200, 300), 'essentials': (200, 300), 'classics': (150, 250)}
MIN_SIMILARITY = 0.55  # 低於這個比例代表整段重寫，不是刪改
TOKEN = re.compile(r'[0-9０-９]+|[A-Za-z]{2,}|「[^」]+」|《[^》]+》')


def hits(text):
    # 「兩人氣勢」「根本作為」只是字面相鄰，不是禁用詞
    text = re.sub(r'人氣[勢息憤喘力]|根本作|基本作', '', text)
    return [w for w in WORDS if w in text]


def sentences(text):
    return re.findall(r'[^。！？]+[。！？」]*', text)


def without_hits(text):
    return ''.join(x for x in sentences(text) if not hits(x))


def strip_plots(book, rewritten):
    b = copy.deepcopy(book)
    for c in b['chapters']:
        c.pop('plot', None)
        if f"{b['id']}#{c['num']}" in rewritten:
            c.pop('title', None)
    return b


def check(name):
    bad = []
    path = f'data/{name}.json'
    old = json.loads(subprocess.check_output(['git', 'show', f'{BASE}:{path}']))
    new = json.load(open(path, encoding='utf-8'))
    ex_path = f'tools/commentary_exceptions_{name}.json'
    ex = json.load(open(ex_path, encoding='utf-8')) if os.path.exists(ex_path) else {}
    lo, hi = RANGE[name]
    rewritten = {k for k, e in ex.items() if e.get('kind') == 'rewritten' and name == 'manga'}
    if [b['id'] for b in old] != [b['id'] for b in new]:
        return [f'{name}: 書目或順序被改動']
    changed = 0
    residual = 0
    for ob, nb in zip(old, new):
        if strip_plots(ob, rewritten) != strip_plots(nb, rewritten):
            bad.append(f"{ob['id']}: plot 以外的欄位被改動")
            continue
        for oc, nc in zip(ob['chapters'], nb['chapters']):
            key = f"{ob['id']}#{oc['num']}"
            op, np = oc['plot'], nc['plot']
            e = ex.get(key)
            if e and e.get('kind') == 'renamed' and name == 'manga':
                if e.get('from') and e.get('to') and e['from'] in op and e['from'] not in np:
                    op = op.replace(e['from'], e['to'])
                else:
                    bad.append(f'{key}: renamed 要寫對 from／to，且舊譯名要全部換掉')
            elif e and e.get('kind') not in ('in-story', 'needs-research') and key not in rewritten:
                bad.append(f'{key}: 例外 kind 不合法')
            if e and not e.get('reason'):
                bad.append(f'{key}: 例外缺 reason')
            if e and e.get('kind') == 'needs-research' and op != np:
                bad.append(f'{key}: needs-research 必須維持原文')
            if e and e.get('kind') == 'needs-research' and len(without_hits(op)) >= lo:
                bad.append(f'{key}: 整句刪掉含禁用詞的句子後仍有 {len(without_hits(op))} 字，不是 needs-research，應直接清理')
            if op == np:
                left = [w for w in hits(np) if not (e and w in e.get('words', []))]
                if left:
                    residual += 1
                    bad.append(f'{key}: 殘留禁用詞 {left}')
                continue
            changed += 1
            if key in rewritten:
                if np and hits(np):
                    bad.append(f'{key}: 禁用詞 {hits(np)}')
                if np and not lo <= len(np) <= hi:
                    bad.append(f'{key}: 長度 {len(np)} 不在 {lo}~{hi}')
                if re.search('[,;:]', np):
                    bad.append(f'{key}: 半形標點')
                continue
            for x in sentences(op):
                if not hits(x) and x not in np:
                    bad.append(f'{key}: 不含禁用詞的句子不可改動或刪除：{x[:30]}')
            if not hits(op):
                bad.append(f'{key}: 基準版沒有禁用詞，不可改動')
            left = [w for w in hits(np) if not (e and e.get('kind') == 'in-story' and w in e.get('words', []))]
            if left:
                residual += 1
                bad.append(f'{key}: 殘留禁用詞 {left}')
            if not lo <= len(np) <= hi:
                bad.append(f'{key}: 長度 {len(np)} 不在 {lo}~{hi}')
            for c in ',;:':
                if c in np:
                    bad.append(f'{key}: 半形標點 {c}')
            added = [t for t in TOKEN.findall(np) if t not in op]
            if added:
                bad.append(f'{key}: 出現原文沒有的數字／英文／引號內容 {added}')
            sim = difflib.SequenceMatcher(None, op, np, autojunk=False).ratio()
            if sim < MIN_SIMILARITY:
                bad.append(f'{key}: 與原文相似度 {sim:.2f} < {MIN_SIMILARITY}，疑似整段重寫')
    for key in ex:
        bid, _, num = key.partition('#')
        b = next((x for x in old if x['id'] == bid), None)
        c = next((c for c in (b['chapters'] if b else []) if str(c['num']) == num), None)
        if c is None:
            bad.append(f'{key}: 例外指向不存在的章節')
    print(f'{name}: 改動 {changed} 話、殘留 {residual} 話、例外 {len(ex)} 筆、問題 {len(bad)} 條')
    return bad


def main():
    names = sys.argv[1:]
    if not names or any(n not in RANGE for n in names):
        sys.exit('用法：check_commentary.py classics|manga|essentials ...')
    bad = [b for n in names for b in check(n)]
    for b in bad:
        print('FAIL', b)
    print('結果:', 'PASS' if not bad else f'{len(bad)} FAIL')
    sys.exit(1 if bad else 0)


main()
