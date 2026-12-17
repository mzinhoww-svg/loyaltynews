import json, glob, gzip, re, html
T = {}
for f in glob.glob('/home/user/cp/raw/*.jsonl.gz'):
    try:
        for l in gzip.open(f, 'rt'):
            p = json.loads(l); T[p['link']] = (html.unescape(p['title']) + ' ' + html.unescape(re.sub(r'<[^>]+>', ' ', p['content']))).lower()
    except EOFError: pass
C = json.load(open('/home/user/cp/work/revisadas.json'))
sem = []
for c in C:
    if c['pct'] is None: continue
    if not any(re.search(rf'(?<![\d,.]){c["pct"]}(?:[,.]\d+)?\s?%', T.get(p['url'], '')) for p in c['posts']): sem.append(c)
print(len(sem), 'de', sum(1 for c in C if c['pct'] is not None))
for c in sem[:15]: print(c['tipo'], c['origem'], c['destino'], c['pct'], c['posts'][0]['titulo'][:90])
if len(__import__('sys').argv) > 1:
    for c in sem: c['pct'] = None; c['pctTipo'] = None
    json.dump(C, open('/home/user/cp/work/revisadas.json', 'w'), ensure_ascii=False)
