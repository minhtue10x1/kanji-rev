import json, os, re

DATA = r'd:\Projects\kanji-rev\data'
OUT = os.path.join(DATA, 'kanji-vocab-index.json')
kanji_re = re.compile(r'[\u4e00-\u9fff]')

all_kanji = {}
for lvl in ('N5', 'N4', 'N3', 'N2', 'N1'):
    arr = json.load(open(f'{DATA}/kanji-{lvl.lower()}.json', encoding='utf-8'))
    for k in arr:
        all_kanji[k['kanji']] = lvl

pool = []

def add_word(w, r, m, tag, prio):
    w = (w or '').strip()
    r = (r or '').strip()
    m = (m or '').strip()
    # Clean trailing punctuation / parenthetical noise in word
    w = re.sub(r'[（(][^）)]*[）)]', '', w).strip()
    if not w or not m or not kanji_re.search(w):
        return
    if len(w) > 10 or any(ch in w for ch in ('。', '、', '？', '?', '!', '！', '＝', '=', '/', '／', '\n')):
        return
    pool.append((w, r, m, tag, prio))

# 1. All kanji-n5..n1 examples & special-n5..n1
for lvl, prio in [('N5', 1), ('N4', 2), ('N3', 3), ('N2', 4), ('N1', 5)]:
    arr = json.load(open(f'{DATA}/kanji-{lvl.lower()}.json', encoding='utf-8'))
    for k in arr:
        for ex in k.get('examples', []):
            add_word(ex.get('word') or ex.get('w'), ex.get('reading') or ex.get('r'), ex.get('meaning') or ex.get('m'), lvl, prio)
    sp_fp = f'{DATA}/special-{lvl.lower()}.json'
    if os.path.exists(sp_fp):
        sp = json.load(open(sp_fp, encoding='utf-8'))
        for item in (sp if isinstance(sp, list) else sp.get('items', [])):
            add_word(item.get('word') or item.get('kanji'), item.get('reading'), item.get('meaning') or item.get('vi'), lvl, prio)

# 2. Mimikara N2 & N1
for fname, tag, prio in [('mimi-vocab-n2.json', 'N2', 4), ('mimi-vocab-n1.json', 'N1', 5)]:
    fp = f'{DATA}/{fname}'
    if os.path.exists(fp):
        raw = json.load(open(fp, encoding='utf-8'))
        for it in raw.get('words', []):
            add_word(it.get('word'), it.get('reading'), it.get('meaning') or it.get('vi'), tag, prio)

# 3. BJT Business Vocab
bjt = json.load(open(f'{DATA}/bjt-prep.json', encoding='utf-8'))
for v in bjt.get('businessVocab', []):
    add_word(v.get('word'), v.get('reading'), v.get('vi'), 'BJT', 6)

# 4. BrSE Handbook (daily5 + dictionary)
brse_fp = f'{DATA}/brse-handbook.json'
if os.path.exists(brse_fp):
    brse = json.load(open(brse_fp, encoding='utf-8'))
    for v in brse.get('daily5', []):
        add_word(v.get('word'), v.get('reading'), v.get('vi'), 'BrSE', 7)
    for v in brse.get('dictionary', []):
        add_word(v.get('word'), v.get('reading'), v.get('vi'), 'BrSE', 8)

# 5. IT Japanese units vocab
it_fp = f'{DATA}/it-japanese.json'
if os.path.exists(it_fp):
    itd = json.load(open(it_fp, encoding='utf-8'))
    for u in itd.get('units', []):
        for v in u.get('vocab', []):
            add_word(v.get('word') or v.get('ja'), v.get('reading') or v.get('kana'), v.get('vi') or v.get('meaning'), 'IT', 7)

# 6. IT Passport glossary
itpp_fp = f'{DATA}/it-passport.json'
if os.path.exists(itpp_fp):
    itpp = json.load(open(itpp_fp, encoding='utf-8'))
    for g in itpp.get('glossary', []):
        add_word(g.get('term'), g.get('reading'), g.get('vi'), 'ITPP', 9)

# Build deduplicated index per kanji: { char: [[word, reading, meaning, tag], ...] }
raw_idx = {}
for w, r, m, tag, prio in pool:
    for ch in set(kanji_re.findall(w)):
        if ch not in all_kanji:
            continue
        bucket = raw_idx.setdefault(ch, {})
        if w not in bucket or (prio < bucket[w][3]) or (prio == bucket[w][3] and not bucket[w][0] and r):
            bucket[w] = (r, m, tag, prio)

final_idx = {}
for ch, bucket in raw_idx.items():
    # Sort by priority (N5..N1 -> BJT -> BrSE/IT -> ITPP), then shorter words first
    sorted_items = sorted(bucket.items(), key=lambda kv: (kv[1][3], len(kv[0]), kv[0]))[:40]
    final_idx[ch] = [[w, r, m, tag] for w, (r, m, tag, _) in sorted_items]

json.dump(final_idx, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
counts = [len(v) for v in final_idx.values()]
sz_kb = os.path.getsize(OUT) / 1024
print(f'Built {OUT} ({sz_kb:.1f} KB)')
print(f'Kanji covered: {len(final_idx)}/{len(all_kanji)} | total entries: {sum(counts)} | avg/kanji: {sum(counts)/len(counts):.1f} | median: {sorted(counts)[len(counts)//2]}')
print('Sample 起:', len(final_idx.get('起', [])), final_idx.get('起', [])[:8])
print('Sample 決:', len(final_idx.get('決', [])), final_idx.get('決', [])[:8])
