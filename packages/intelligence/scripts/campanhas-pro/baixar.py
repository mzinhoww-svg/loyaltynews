import json, sys, time, urllib.request, gzip, os
host, tag = sys.argv[1], sys.argv[2]
Y0=int(sys.argv[3]) if len(sys.argv)>3 else 2022; Y1=int(sys.argv[4]) if len(sys.argv)>4 else 2026
out = f"/home/user/cp/raw/{tag}.jsonl.gz"
seen=set()
if os.path.exists(out):
    with gzip.open(out,'rt') as f:
        for l in f: seen.add(json.loads(l)['id'])
fo = gzip.open(out,'at')
# month by month to keep pages small
import datetime
y,m=Y0,1
end=min(datetime.date(2026,12,18),datetime.date(Y1,12,31))
while datetime.date(y,m,1)<=end:
    ny,nm=(y+1,1) if m==12 else (y,m+1)
    page=1
    while True:
        url=(f"https://{host}/wp-json/wp/v2/posts?per_page=100&page={page}&orderby=date&order=asc"
             f"&after={y}-{m:02d}-01T00:00:00&before={ny}-{nm:02d}-01T00:00:00"
             "&_fields=id,date,modified,link,title,content,excerpt,categories,tags")
        for a in range(5):
            try:
                req=urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0 (compatible; LNArquivo/1.0)'})
                with urllib.request.urlopen(req,timeout=90) as r:
                    data=json.load(r); tp=int(r.headers.get('X-WP-TotalPages','1')); break
            except urllib.error.HTTPError as e:
                if e.code==400: data=[];tp=0;break
                time.sleep(5*(a+1))
            except Exception as e:
                time.sleep(5*(a+1))
        else:
            print("FALHOU",url,flush=True); data=[];tp=0
        for p in data:
            if p['id'] in seen: continue
            seen.add(p['id'])
            fo.write(json.dumps({'id':p['id'],'date':p['date'],'link':p['link'],'title':p['title']['rendered'],
              'content':p['content']['rendered'],'categories':p.get('categories'),'tags':p.get('tags')},ensure_ascii=False)+"\n")
        fo.flush()
        print(tag,y,m,page,tp,len(data),flush=True)
        if page>=tp or not data: break
        page+=1; time.sleep(1)
    y,m=ny,nm
fo.close(); print("FIM",tag,len(seen))
