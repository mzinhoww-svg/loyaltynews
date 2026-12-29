"""Lista vagas de fidelidade abertas na Gupy. Sem custo. Uso: python3 coletar.py  (revisar à mão: o recorte está em spec/spec.md)"""
import re,json,subprocess,urllib.parse,datetime
TERMOS=["loyalty","fidelidade","fidelização","programa de fidelidade","programa de pontos","milhas","smiles","livelo","dotz","stix","cashback"]
def pagina(u):
    h=subprocess.run(["curl","-sL","-m","30",u],capture_output=True,text=True).stdout
    m=re.search(r'__NEXT_DATA__"[^>]*>(.*?)</script>',h,re.S); return json.loads(m[1])["props"]["pageProps"] if m else {}
vagas={}
for t in TERMOS:
    for j in (pagina("https://portal.gupy.io/job-search/term="+urllib.parse.quote(t)).get("initialJobList") or {}).get("data",[]): vagas[j["id"]]=j
hoje=datetime.date.today().isoformat()
for i,j in vagas.items():
    u=j["jobUrl"].split("/job/")[0]+f"/jobs/{i}"; v=pagina(u).get("job") or {}
    if v.get("status")=="published" and (v.get("registerEndDate") or "9999")>=hoje:
        print(v.get("registerEndDate"),"|",j["name"].strip(),"|",j["careerPageName"],"|",v.get("addressCity"),"|",v.get("workplaceType"),"|",u)
