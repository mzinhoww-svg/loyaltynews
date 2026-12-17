# Toda data de fim precisa aparecer no texto de algum post da campanha (dia/mês, "dia (N)", hoje/amanhã); senão vira n/c.
import json, glob, gzip, re, html
T = {}
for f in glob.glob('/home/user/cp/raw/*.jsonl.gz'):
    try:
        for l in gzip.open(f, 'rt'):
            p = json.loads(l); T[p['link']] = (html.unescape(p['title']) + ' ' + html.unescape(re.sub(r'<[^>]+>', ' ', p['content']))).lower()
    except EOFError: pass
MES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro']
C = json.load(open('/home/user/cp/work/revisadas.json'))
tirados = 0
for c in C:
    if not c['fim']: continue
    y, m, d = c['fim'].split('-'); d, m = int(d), int(m)
    pats = [rf'\b0?{d}/0?{m}\b', rf'\b0?{d}º? de {MES[m-1]}', rf'\b0?{d}º?\s*(?:de\s+)?{MES[m-1][:3]}', rf'\(\s*0?{d}\s*\)', rf'dia 0?{d}\b',
            r'\bhoje\b', r'\bamanh', r'\b(meia-noite|23h59)\b', rf'\b0?{d}\.0?{m}\b', rf'\b0?{d}-0?{m}\b']
    if not any(re.search(x, T.get(p['url'], '')) for p in c['posts'] for x in pats):
        c['fim'] = None; tirados += 1
json.dump(C, open('/home/user/cp/work/revisadas.json', 'w'), ensure_ascii=False)
print('fins sem evidência viraram n/c:', tirados, 'de', len(C))
