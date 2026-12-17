# Uso: python3 -I ver.py <id-do-post-ou-trecho-da-url>  -> texto limpo do post (só para conferência, não copiar)
import gzip, json, glob, sys, re, html, hashlib
q = sys.argv[1]
for f in glob.glob('/home/user/cp/raw/*.jsonl.gz'):
    try:
        for l in gzip.open(f, 'rt'):
            p = json.loads(l)
            if q in p['link'] or hashlib.sha1(p['link'].encode()).hexdigest()[:12] == q:
                h = re.sub(r'(?is)<(script|style)[^>]*>.*?</\1>', ' ', p['content'])
                h = re.sub(r'(?i)</(p|li|h\d|tr)>|<br\s*/?>', '\n', h)
                t = re.sub(r'[ \t\xa0]+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', h)))
                print(p['date'], p['link']); print(html.unescape(p['title'])); print(re.sub(r'\n\s*\n+', '\n', t)[:int(sys.argv[2]) if len(sys.argv) > 2 else 6000]); sys.exit()
    except EOFError: pass
print('não achado')
