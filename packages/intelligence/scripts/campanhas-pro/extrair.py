# Extrai leituras de campanha (formato CampaignSignal do pacote) dos posts baixados. Sem copiar texto: só fatos e trechos curtos de evidência
# (evidência fica fora do repo, só para a revisão).
import gzip, json, re, html, sys, glob, unicodedata, hashlib, datetime as dt

def fold(s):
    return ''.join(c for c in unicodedata.normalize('NFD', s) if unicodedata.category(c) != 'Mn').lower()

def texto(h):
    h = re.sub(r'(?is)<(script|style|figure|table)[^>]*>.*?</\1>', ' ', h)
    h = re.sub(r'(?i)</(p|li|h\d|div|br)>|<br\s*/?>', '\n', h)
    t = html.unescape(re.sub(r'<[^>]+>', ' ', h))
    return re.sub(r'[ \t\xa0]+', ' ', t)

# id, nome, papel, grupo, apelidos (regex sobre texto dobrado)
P = [
 ('latampass','LATAM Pass','airline','latam',[r'\blatam ?pass\b',r'\blatam\b']),
 ('smiles','Smiles','airline','gol',[r'\bsmiles\b',r'\bgol\b']),
 ('azul','Azul Fidelidade','airline','azul',[r'\bazul fidelidade\b',r'\btudo ?azul\b',r'\bazul\b']),
 ('tap','TAP Miles&Go','airline',None,[r'\bmiles ?& ?go\b',r'\bmiles and go\b',r'\btap\b']),
 ('iberia','Iberia Plus (Avios)','airline',None,[r'\biberia\b']),
 ('ba','British Airways (Avios)','airline',None,[r'\bbritish\b',r'\bexecutive club\b']),
 ('qatar','Qatar Privilege Club (Avios)','airline',None,[r'\bqatar\b',r'\bprivilege club\b']),
 ('aadvantage','AAdvantage','airline',None,[r'\baadvantage\b',r'\bamerican airlines\b']),
 ('flyingblue','Flying Blue','airline',None,[r'\bflying blue\b',r'\bair france\b',r'\bklm\b']),
 ('connectmiles','ConnectMiles','airline',None,[r'\bconnectmiles\b',r'\bcopa airlines\b']),
 ('lifemiles','LifeMiles','airline',None,[r'\blifemiles\b',r'\bavianca\b']),
 ('aeromexico','Aeroméxico Rewards','airline',None,[r'\baeromexico\b',r'\bclub premier\b']),
 ('united','United MileagePlus','airline',None,[r'\bmileageplus\b',r'\bunited\b']),
 ('emirates','Emirates Skywards','airline',None,[r'\bskywards\b',r'\bemirates\b']),
 ('etihad','Etihad Guest','airline',None,[r'\betihad\b']),
 ('aerolineas','Aerolíneas Plus','airline',None,[r'\baerolineas\b']),
 ('alaska','Alaska Mileage Plan','airline',None,[r'\balaska\b']),
 ('delta','Delta SkyMiles','airline',None,[r'\bskymiles\b',r'\bdelta\b']),
 ('turkish','Turkish Miles&Smiles','airline',None,[r'\bturkish\b']),
 ('ihg','IHG One Rewards','other',None,[r'\bihg\b']),
 ('marriott','Marriott Bonvoy','other',None,[r'\bmarriott\b',r'\bbonvoy\b']),
 ('hilton','Hilton Honors','other',None,[r'\bhilton\b']),
 ('hyatt','World of Hyatt','other',None,[r'\bhyatt\b']),
 ('wyndham','Wyndham Rewards','other',None,[r'\bwyndham\b']),
 ('pagol','PaGol','other',None,[r'\bpagol\b']),
 ('livelo','Livelo','hub',None,[r'\blivelo\b']),
 ('esfera','Esfera','hub',None,[r'\besfera\b']),
 ('dotz','Dotz','hub',None,[r'\bdotz\b']),
 ('kmv','KM de Vantagens','hub',None,[r'\bkm de vantagens\b',r'\bkmv\b']),
 ('all','ALL Accor','other',None,[r'\ball accor\b',r'\baccor\b']),
 ('itau','Itaú (Pontos Itaú / Iupp)','bank',None,[r'\bitau\b',r'\biupp\b']),
 ('c6','C6 Átomos','bank',None,[r'\bc6\b',r'\batomos\b']),
 ('inter','Inter Loop','bank',None,[r'\binter loop\b',r'\bloop\b',r'\bbanco inter\b']),
 ('nubank','Nubank / NuPay','bank',None,[r'\bnubank\b',r'\bnupay\b',r'\bultravioleta\b']),
 ('xp','XP','bank',None,[r'\bxp\b']),
 ('btg','BTG Pactual','bank',None,[r'\bbtg\b']),
 ('santander','Santander','bank',None,[r'\bsantander\b']),
 ('bradesco','Bradesco','bank',None,[r'\bbradesco\b']),
 ('bb','Banco do Brasil','bank',None,[r'\bbanco do brasil\b',r'\bbb\b',r'\bourocard\b']),
 ('caixa','UAU (Caixa)','bank',None,[r'\buau\b',r'\bcaixa\b']),
 ('brb','BRB','bank',None,[r'\bbrb\b',r'\bcurtai\b']),
 ('pagbank','PagBank','bank',None,[r'\bpagbank\b',r'\bpagseguro\b']),
 ('sicredi','Sicredi','bank',None,[r'\bsicredi\b']),
 ('sicoob','Sicoob','bank',None,[r'\bsicoob\b',r'\bcoopera\b']),
 ('porto','Porto Bank','bank',None,[r'\bporto (bank|seguro|plus)\b',r'\bporto\b']),
 ('mercadopago','Mercado Pago','bank',None,[r'\bmercado pago\b']),
 ('amex','American Express (Membership Rewards)','bank',None,[r'\bamex\b',r'\bamerican express\b',r'\bmembership rewards\b']),
 ('banrisul','Banrisul','bank',None,[r'\bbanrisul\b']),
 ('safra','Safra','bank',None,[r'\bsafra\b']),
 ('digio','Digio','bank',None,[r'\bdigio\b']),
 ('will','Will Bank','bank',None,[r'\bwill bank\b']),
 ('picpay','PicPay','bank',None,[r'\bpicpay\b']),
 ('neon','Neon','bank',None,[r'\bneon\b']),
 ('credicard','Credicard','bank',None,[r'\bcredicard\b']),
 ('meliuz','Méliuz','other',None,[r'\bmeliuz\b']),
 ('ame','Ame Digital','other',None,[r'\bame digital\b']),
 ('shell','Shell Box','other',None,[r'\bshell box\b']),
 ('ipiranga','Km de Vantagens','hub',None,[r'\bipiranga\b']),
]
PROG = {p[0]: p for p in P}
COMP = [(p[0], [re.compile(a) for a in p[4]]) for p in P]

def progs(t):
    hits = []
    for pid, res in COMP:
        best = None
        for r in res:
            m = r.search(t)
            if m and (best is None or m.start() < best): best = m.start()
        if best is not None: hits.append((best, pid))
    hits.sort()
    out = []
    for _, pid in hits:
        if pid == 'ipiranga': pid = 'kmv'
        if pid not in out: out.append(pid)
    return out

NAO = re.compile(r'\bresumo\b|\bradar\b|\bconfira (as |os )?(\d+ |duas |tres )?(ofertas|promocoes|campanhas)\b|\bpromocoes (vigentes|ativas|do dia|da semana)\b|\bpontos ?\+ ?dinheiro\b|\bmelhores (promocoes|ofertas)\b|\bagenda de promocoes\b|\bretrospectiva\b|\bpromocoes de pontos vigentes\b|\bganhadores?\b|\bsorteio\b|\bconcorra\b|\bresultado\b')

def tipo_de(t):
    if re.search(r'\bclube\b', t) and not re.search(r'transfer', t): return 'club'
    if re.search(r'transf(er|ir)|\bconver(sao|ta|ter)\b|\benvie? (seus )?pontos\b', t): return 'transfer_bonus'
    if re.search(r'\b(compra|comprar|compre|venda|vende|adquira) (de |seus |suas |com |os |as )?(pontos|milhas|avios|dotz|pontos livelo|milhas smiles)|(pontos|milhas|avios) (com|em) (ate )?(\d+% de )?desconto|desconto (de ate \d+% )?na compra|milheiro (a partir|por|a) |\bbuy miles\b|\bpontos (mais )?baratos\b|\bmilhas (mais )?baratas\b', t): return 'points_purchase'
    if re.search(r'\bclube\b', t): return 'club'
    if re.search(r'\btroca de (pontos|milhas) por|\btroque (seus )?(pontos|milhas)|(pontos|milhas) de volta|\bresgate|\bresgatar|(passagens?|trechos?|voos?|emissoes?) (a partir de|por|com|desde) (apenas )?[\d.,]+ ?(mil )?(milhas|pontos|avios)|(milhas|pontos|avios) (pela metade|com desconto em passagens)|desconto (de ate \d+% )?(em|nas|no) (passagens|resgates?|emissoes|trechos)|tarifas? (promocionais )?(em|com) (milhas|pontos)|promocao de (passagens|trechos) (com|em) (milhas|pontos)|\bsaldao\b.*(milhas|pontos)', t): return 'award_sale'
    if re.search(r'(pontos|milhas|dotz|avios|atomos) por (real|dolar|r\$|us\$)|\bacumul|\bturbin|\bem dobro\b|\bem triplo\b|\b\d+x (mais )?(pontos|milhas)|\bpontos extras?\b|\bmilhas extras?\b|\bpontos bonus\b|\bmilhas bonus\b|\bbonus de (pontos|milhas)\b|\bganhe (ate )?[\d.]+ ?(mil )?(pontos|milhas|avios)|\bpontuacao (dobrada|turbinada|extra)|(pontos|milhas) (em|na|nas|no) (compras|abastecimento|parceiros|shopping)|\bbateu,? ganhou\b|\bmetas?\b.*(pontos|milhas)|\bmatch\b.*status|(milhas|pontos) do \w+ por dolar|\bshopping\b|\bcashback\b.*(pontos|milhas)|\bcartao\b.*(pontos|milhas)|(pontos|milhas).*\bcartao\b', t): return 'accrual'
    return None

def pct(t):
    best = None; kind = None
    for m in re.finditer(r'(\d{1,3})(?:[.,]\d+)? ?%', t):
        v = int(m.group(1)); ctx = t[m.end():m.end()+30]; pre = t[max(0,m.start()-25):m.start()]
        k = 'desconto' if re.search(r'desconto|off\b|mais barat', ctx + ' ' + pre[-12:]) else 'bonus' if re.search(r'bonus|bonific|a mais|extra', ctx + ' ' + pre) else None
        if v < 5 or v > 500: continue
        if best is None or (k and not kind) or (k == kind and v > best) or (kind is None and v > best):
            best, kind = v, k or kind
    return best, kind

MESES = {'janeiro':1,'fevereiro':2,'marco':3,'abril':4,'maio':5,'junho':6,'julho':7,'agosto':8,'setembro':9,'outubro':10,'novembro':11,'dezembro':12}
MES_RE = '(' + '|'.join(MESES) + ')'

def ano_para(mes, ref, yy=None):
    if yy: return int(yy) + (2000 if len(yy) == 2 else 0)
    y = ref.year
    if mes < ref.month - 6: y += 1
    elif mes > ref.month + 6: y -= 1
    return y

def mkd(y, m, d):
    try: return dt.date(y, m, d)
    except ValueError: return None

D1 = r'(\d{1,2})(?:º|o)?/(\d{1,2})(?:/(\d{2,4}))?'
D2 = r'(\d{1,2})(?:º|o)? de ' + MES_RE + r'(?: de (\d{4}))?'
CTX_BOM = re.compile(r'valid|vigen|vigor|period|promoc|campanha|oferta|bonific|prazo|participa|transfer|compra|acontece|disponive|dura|termina|encerra|acaba|vai ate|segue|ate as \d|ate o dia|ate dia|ate \d')
CTX_RUIM = re.compile(r'credit|validade d|expira|vencimento|fatura|pagamento|pago|anuidade|viagens? (entre|de|ate|ate o)|voos? (entre|de|ate)|embarque|periodo de viagem|para viajar|datas de (ida|volta|viagem)|cancel|reembolso|estorno|carencia|ultima atualizacao|atualizado|publicado|cadastr.*ate|inscri.*ate|uso ate|utiliz')

def datas(txt, ref):
    """Procura vigência: (inicio, fim, trecho). ref = data de publicação."""
    t = fold(txt)
    frases = re.split(r'(?<=[.!?\n])\s+', t)
    cand = []
    for i, f in enumerate(frases):
        if len(f) > 400: f = f[:400]
        if not CTX_BOM.search(f) or CTX_RUIM.search(f): continue
        ini = fim = None
        m = re.search(r'(?:de|entre|do dia|dos dias|desde)\s+(?:o dia |os dias )?' + D1 + r'\s*(?:a|ate|e|-)\s*(?:o dia |as \d+h\d* do dia |\d+h\d* do dia |\d+h\d* de )?' + D1, f)
        if m:
            ini = mkd(ano_para(int(m.group(2)), ref, m.group(3) or m.group(6)), int(m.group(2)), int(m.group(1)))
            fim = mkd(ano_para(int(m.group(5)), ref, m.group(6)), int(m.group(5)), int(m.group(4)))
        if not m:
            m = re.search(r'(?:de|entre|do dia|dos dias|desde)\s+(?:o dia |os dias )?(\d{1,2})(?:º|o)?(?: de ' + MES_RE + r')?(?: de (\d{4}))?\s*(?:a|ate|e)\s*(?:o dia |as \d+h\d* do dia |\d+h\d* do dia )?' + D2, f)
            if m:
                mf = MESES[m.group(5)]; yf = ano_para(mf, ref, m.group(6))
                mi = MESES[m.group(2)] if m.group(2) else mf
                yi = int(m.group(3)) if m.group(3) else (yf if mi <= mf else yf - 1)
                ini = mkd(yi, mi, int(m.group(1))); fim = mkd(yf, mf, int(m.group(4)))
        if not m:
            m = re.search(r'\bate\s+(?:as \d+h\d*(?:min)? (?:do dia |de )?|o dia |o proximo dia |dia |a meia-noite d[eo] (?:dia )?|\d+h\d* do dia |\d+h\d* de |o final do dia )?(?:' + D1 + '|' + D2 + ')', f)
            if m:
                if m.group(1): fim = mkd(ano_para(int(m.group(2)), ref, m.group(3)), int(m.group(2)), int(m.group(1)))
                else:
                    mm = MESES[m.group(5)]; fim = mkd(ano_para(mm, ref, m.group(6)), mm, int(m.group(4)))
        if not fim and re.search(r'\b(valida|vale|acontece|disponivel|termina|encerra|acaba)\w* (somente |apenas |so )?(ate )?hoje\b|\bso hoje\b|\bapenas hoje\b|\bsomente hoje\b|\bultimo dia\b', f):
            fim = ref; m = True
        if not fim and re.search(r'\b(valida|vale|termina|encerra|acaba)\w* (ate )?amanha\b', f):
            fim = ref + dt.timedelta(days=1); m = True
        if fim:
            if ini is None:
                mi = re.search(r'a partir d[eo] (?:hoje|' + D1 + '|' + D2 + ')', f)
                if mi and 'hoje' in mi.group(0): ini = ref
                elif mi and mi.group(1): ini = mkd(ano_para(int(mi.group(2)), ref, mi.group(3)), int(mi.group(2)), int(mi.group(1)))
                elif mi and mi.group(4): ini = mkd(ano_para(MESES[mi.group(5)], ref, mi.group(6)), MESES[mi.group(5)], int(mi.group(4)))
            # sanidade: fim entre 2 dias antes e 120 dias depois da publicação
            if fim < ref - dt.timedelta(days=2) or fim > ref + dt.timedelta(days=120): continue
            if ini and (ini > fim or ini < ref - dt.timedelta(days=60)): ini = None
            peso = (3 if re.search(r'valid|vigen|vigor|periodo|campanha|promocao|oferta', f) else 1) + (1 if i < 60 else 0)
            cand.append((peso, -i, ini, fim, f.strip()[:260]))
    if not cand: return None, None, None
    cand.sort(key=lambda x: (-x[0], -x[1]))
    return cand[0][2], cand[0][3], cand[0][4]

def papeis(tt, ps, tipo):
    if not ps: return None, None
    if tipo == 'transfer_bonus':
        # "X para Y" / "X → Y"
        m = re.search(r'(.*?)\s(?:para|pra|->|→|rumo a|no|na)\s(?:o |a |os |as )?(.*)', tt)
        orig = dest = None
        if m:
            a, b = progs(m.group(1)), progs(m.group(2))
            # "transferência para a Smiles" sem origem antes
            orig = next((p for p in a if PROG[p][2] in ('hub','bank','other')), None)
            dest = next((p for p in b if p != orig), None)
            if dest and PROG[dest][2] in ('hub','bank') and orig is None:
                # "Smiles com bônus para clientes Livelo" raramente; inverter se só houver aérea antes
                air = next((p for p in a if PROG[p][2] == 'airline'), None)
                if air: orig, dest = dest, air
            if dest is None: dest = next((p for p in a if PROG[p][2] == 'airline'), None)
        if orig is None: orig = next((p for p in ps if PROG[p][2] in ('hub','bank')), None)
        if dest is None: dest = next((p for p in ps if p != orig and PROG[p][2] in ('airline','other','hub')), None)
        return orig, dest
    dono = ps[0]
    if tipo == 'club':
        m = re.search(r'clube (?:de pontos |de milhas )?(?:do |da )?(\w+(?: \w+)?)', tt)
        if m:
            c = progs(m.group(1))
            if c: dono = c[0]
    if tipo in ('points_purchase','award_sale','revisar'):
        air = [p for p in ps if PROG[p][2] in ('airline','hub') or p in ('ihg','marriott','hilton','hyatt','wyndham','all')]
        if air: dono = air[0]
    return None, dono

PROMO_HINT = re.compile(r'bonus|bonific|desconto|promoc|campanha|oferta|ganhe|turbin|dobro|acumul|transfer|clube|resgate|milheiro|compra de (pontos|milhas)|por real|por dolar')

def main():
    out = open(sys.argv[2], 'w'); vistos = set()
    for f in sorted(glob.glob(sys.argv[1] + '/*.jsonl.gz')):
        blog = 'mm' if '/mm' in f else 'ppv' if '/ppv' in f else 'pp'
        linhas = []
        try:
            for x in gzip.open(f, 'rt'): linhas.append(x)
        except (EOFError, OSError):
            pass
        for l in linhas:
            try: p = json.loads(l)
            except Exception: continue
            if p['link'] in vistos: continue
            vistos.add(p['link'])
            titulo = html.unescape(p['title']).strip()
            tt = fold(titulo)
            pub = dt.datetime.fromisoformat(p['date'])
            reg = {'blog': blog, 'url': p['link'], 'titulo': titulo, 'publicado': p['date'], 'id': hashlib.sha1(p['link'].encode()).hexdigest()[:12]}
            if NAO.search(tt) or not PROMO_HINT.search(tt):
                continue
            tipo = tipo_de(tt)
            ps = progs(tt)
            corpo = texto(p['content'])
            if not ps: ps = progs(fold(corpo[:600]))
            if not ps:
                continue
            if tipo is None: tipo = 'revisar'
            v, vk = pct(tt)
            if v is None: v, vk = pct(fold(corpo[:700]))
            orig, dest = papeis(tt, ps, tipo)
            ini, fim, ev = datas(corpo, pub.date())
            lembrete = bool(re.search(r'\b(acaba|termina|encerra)m? (hoje|amanha)\b|\bultimas horas\b|\bultimo dia\b|\bsegue valendo\b|\bainda d[ae]\b|\bprorrog|\bainda (vale|da tempo)\b|\bvoltou\b|\bvolta\b', tt))
            reg.update(tipo=tipo, origem=orig, destino=dest, programas=ps, pct=v, pctTipo=vk, inicio=ini.isoformat() if ini else None, fim=fim.isoformat() if fim else None,
                       evidencia=ev, lembrete=lembrete,
                       todos=bool(re.search(r'\btodos os (cartoes|bancos|parceiros|programas)\b|\bqualquer (cartao|banco|parceiro)\b', tt)),
                       relampago=bool(re.search(r'\brelampago\b|\b(so|apenas|somente) hoje\b|\bpor (poucas|\d{1,2}) horas\b|\b24 ?h(oras)?\b', tt)))
            out.write(json.dumps(reg, ensure_ascii=False) + '\n')
main()
