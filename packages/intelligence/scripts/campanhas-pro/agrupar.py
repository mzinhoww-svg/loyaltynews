# Agrupa leituras do mesmo movimento (entre blogs e lembretes) e gera lotes mensais para revisão.
import json, sys, datetime as dt, collections, os, re
L = [json.loads(l) for l in open('/home/user/cp/work/leituras.jsonl')]
for r in L: r['t'] = dt.datetime.fromisoformat(r['publicado'])
L.sort(key=lambda r: r['t'])
def chave(r):
    if r['tipo'] == 'transfer_bonus': return (r['tipo'], r['origem'], r['destino'])
    if r['tipo'] == 'revisar': return (r['tipo'], tuple(r['programas'][:2]))
    return (r['tipo'], r['destino'])
STOP=set('de da do das dos a o as os e em na no nas nos para com por ate que se um uma ao aos sua seu seus suas mais'.split())
import unicodedata
def tok(t):
    t=''.join(c for c in unicodedata.normalize('NFD',t.lower()) if unicodedata.category(c)!='Mn')
    return {w for w in re.findall(r'[a-z0-9%]+',t) if w not in STOP and len(w)>1}
def jac(a,b):
    A,B=tok(a),tok(b); return len(A&B)/max(1,len(A|B))
abertos = {}; grupos = []
for r in L:
    k = chave(r); g = abertos.get(k)
    if g:
        ult = g['ult']; prim = g['prim']
        fim = max([dt.date.fromisoformat(x['fim']) for x in g['l'] if x.get('fim')], default=None)
        mesmo = (r['t'] - ult) <= dt.timedelta(hours=48) \
            or (fim and r['t'].date() <= fim and (r['t'] - prim) <= dt.timedelta(days=31) and (r['pct'] in (None, g['pct']) or r['lembrete'])) \
            or ((r['lembrete'] or (r['pct'] is not None and r['pct'] == g['pct'])) and (r['t'] - prim) <= dt.timedelta(days=6))
        # bônus diferente e fim declarado diferente = campanha nova
        if mesmo and r.get('fim') and fim and r['pct'] not in (None, g['pct']) and not r['lembrete'] and (r['t'] - ult) > dt.timedelta(hours=20):
            mesmo = False
        if (r['t'] - prim) > dt.timedelta(days=21): mesmo = False
        if mesmo and r['tipo'] != 'transfer_bonus':
            sim = max(jac(r['titulo'], x['titulo']) for x in g['l'])
            if sim < 0.25 or (r['pct'] is not None and g['pct'] is not None and r['pct'] != g['pct'] and not r['lembrete']): mesmo = False
        if mesmo:
            g['l'].append(r); g['ult'] = r['t']
            if r['pct'] is not None and (g['pct'] is None or r['pct'] > g['pct']): g['pct'] = r['pct']
            continue
    g = {'k': k, 'l': [r], 'prim': r['t'], 'ult': r['t'], 'pct': r['pct']}
    abertos[k] = g; grupos.append(g)
os.makedirs('/home/user/cp/work/lotes', exist_ok=True)
por_mes = collections.defaultdict(list)
for i, g in enumerate(grupos):
    l = g['l']; r0 = l[0]
    def moda(c):
        v = [x[c] for x in l if x.get(c)]
        return collections.Counter(v).most_common(1)[0][0] if v else None
    item = {'cid': 'c' + r0['id'], 'tipo': r0['tipo'], 'origem': moda('origem'), 'destino': moda('destino'),
            'pct': g['pct'], 'pctTipo': moda('pctTipo'), 'inicio_texto': min([x['inicio'] for x in l if x.get('inicio')], default=None),
            'fins_texto': sorted({x['fim'] for x in l if x.get('fim')}), 'primeira_pub': r0['publicado'][:16],
            'posts': [{'id': x['id'], 'blog': x['blog'], 'pub': x['publicado'][:16], 'titulo': x['titulo'][:160], 'evid': (x.get('evidencia') or '')[:220]} for x in l]}
    por_mes[f"{r0['t']:%Y-%m}"].append(item)
for m, it in por_mes.items():
    with open(f'/home/user/cp/work/lotes/{m}.json', 'w') as f: json.dump(it, f, ensure_ascii=False, indent=0)
print(len(grupos), 'grupos;', {m: len(v) for m, v in sorted(por_mes.items())})
