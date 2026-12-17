import json, glob, collections, datetime as dt, re, os
L = {json.loads(l)['id']: json.loads(l) for l in open('/home/user/cp/work/leituras.jsonl')}
TIPOS = {'transfer_bonus','points_purchase','club','award_sale','accrual','card','status'}
camp, regra, novos, prob = [], set(), {}, collections.Counter()
for f in sorted(glob.glob('/home/user/cp/work/rev/????-??.json')):
    for o in json.load(open(f)):
        if not o.get('manter'): continue
        ps = [L[p] for p in o.get('posts', []) if p in L]
        if not ps: prob['sem_posts'] += 1; continue
        t = o.get('tipo')
        if t not in TIPOS: prob['tipo:' + str(t)] += 1; continue
        pub0 = min(p['publicado'] for p in ps)[:10]
        ini = o.get('inicio') or pub0
        fim = o.get('fim')
        try:
            dt.date.fromisoformat(ini)
            if fim: dt.date.fromisoformat(fim)
        except Exception: prob['data_invalida'] += 1; fim = None; ini = pub0
        if fim and fim < ini: prob['fim<ini'] += 1; fim = None
        if fim and (dt.date.fromisoformat(fim) - dt.date.fromisoformat(ini)).days > 400: prob['dur>400'] += 1
        pct = o.get('pct')
        if isinstance(pct, float): pct = int(pct)
        if not isinstance(pct, int) or pct <= 0 or pct > 1000: pct = None
        d = o.get('destino') or None; og = o.get('origem') or None
        if d == og and t != 'transfer_bonus': og = None
        camp.append({'lote': f[-12:-5], 'cid': o['cid'], 'tipo': t, 'origem': og, 'destino': d, 'pct': pct, 'pctTipo': o.get('pctTipo') if pct else None,
                     'inicio': ini, 'inicioFonte': o.get('inicioFonte') if o.get('inicioFonte') in ('texto','pub') else 'pub',
                     'fim': fim, 'todos': bool(o.get('todos')), 'relampago': bool(o.get('relampago')),
                     'posts': [{'blog': p['blog'], 'url': p['url'], 'pub': p['publicado'][:16], 'titulo': p['titulo']} for p in ps]})
    ex = f.replace('.json', '.extra.json')
    if os.path.exists(ex):
        e = json.load(open(ex)); regra.update(e.get('regra', [])); novos.update(e.get('novos_programas', {}) or {})
# consolidação entre meses: mesma chave e períodos que se tocam
camp.sort(key=lambda c: c['inicio'])
def fimd(c): return c['fim'] or c['inicio']
out, abertos = [], {}
for c in camp:
    k = (c['tipo'], c['origem'], c['destino'])
    alvo = None
    for o in abertos.get(k, []):
        mesmo_pct = c['pct'] == o['pct'] or c['pct'] is None or o['pct'] is None
        toca = c['inicio'] <= max(fimd(o), o['inicio']) or (dt.date.fromisoformat(c['inicio']) - dt.date.fromisoformat(fimd(o))).days <= 1
        urls = {p['url'] for p in o['posts']} & {p['url'] for p in c['posts']}
        lotes_vizinhos = c['lote'] != o['lote'] and c['lote'] not in o.get('lotes', {o['lote']})
        forte = c['tipo'] in ('transfer_bonus', 'points_purchase')
        igual = (c['pct'] is not None and c['pct'] == o['pct']) or (c['fim'] is not None and c['fim'] == o['fim']) or (forte and mesmo_pct)
        if urls or (lotes_vizinhos and toca and igual and (c['fim'] is None or o['fim'] is None or c['inicio'] <= fimd(o) or c['fim'] == o['fim'])):
            alvo = o; break
    if alvo:
        prob['juntadas'] += 1
        vistos = {p['url'] for p in alvo['posts']}
        alvo['posts'] += [p for p in c['posts'] if p['url'] not in vistos]
        if c['fim'] and (not alvo['fim'] or c['fim'] > alvo['fim']): alvo['fim'] = c['fim']
        if c['pct'] and (not alvo['pct'] or c['pct'] > alvo['pct']): alvo['pct'], alvo['pctTipo'] = c['pct'], c['pctTipo']
        if alvo['inicioFonte'] == 'pub' and c['inicioFonte'] == 'texto' and c['inicio'] <= alvo['inicio']: alvo['inicio'], alvo['inicioFonte'] = c['inicio'], 'texto'
        alvo.setdefault('lotes', {alvo['lote']}).add(c['lote'])
        alvo['todos'] |= c['todos']; alvo['relampago'] |= c['relampago']
        continue
    abertos.setdefault(k, []).append(c); out.append(c)
for c in out:
    c['posts'].sort(key=lambda p: p['pub']); c.pop('lotes', None); c.pop('lote', None)
json.dump(out, open('/home/user/cp/work/revisadas.json', 'w'), ensure_ascii=False)
json.dump(novos, open('/home/user/cp/work/novos.json', 'w'), ensure_ascii=False)
with open('/home/user/cp/work/posts-regras.jsonl', 'w') as f:
    for pid in sorted(regra, key=lambda x: L.get(x, {}).get('publicado', '')):
        if pid in L: f.write(json.dumps({'data': L[pid]['publicado'][:16], 'blog': L[pid]['blog'], 'titulo': L[pid]['titulo'], 'link': L[pid]['url']}, ensure_ascii=False) + '\n')
print(len(camp), '->', len(out), dict(prob), 'regra', len(regra), 'novos', novos)
c = collections.Counter(x['tipo'] for x in out); print(c)
print('com fim', sum(1 for x in out if x['fim']) / len(out), 'ini texto', sum(1 for x in out if x['inicioFonte'] == 'texto') / len(out))
