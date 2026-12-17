# Revisão das Campanhas Pro (Loyalty News)

Você revisa, campanha a campanha, os grupos de posts de blogs de milhas (Passageiro de Primeira = pp, Pontos pra Voar = ppv,
Mestre das Milhas = mm) de um mês. O produto vende inteligência: assertividade total. Nada inventado.

## Entrada
`/home/user/cp/work/lotes/AAAA-MM.json`: lista de grupos. Cada grupo tem `cid`, um rascunho dos campos (tipo, origem, destino, pct,
pctTipo, inicio_texto, fins_texto, primeira_pub) e `posts` (id, blog, pub = data e hora de publicação em Brasília, título, evid = trecho
onde o extrator achou a vigência; pode estar errado ou vazio).

Para ler o texto completo de um post: `python3 -I /home/user/cp/scripts/ver.py <id-do-post> [n_caracteres]`.
LEIA o texto (pelo menos os primeiros 4000 caracteres e o trecho de "detalhes"/"regulamento") sempre que: o fim estiver vazio, o tipo
ou os programas não estiverem óbvios pelo título, o % for duvidoso, ou o grupo misturar campanhas diferentes. Não confie no rascunho.

## O que é campanha (manter)
Promoção com prazo de um programa de fidelidade ou para ganhar/usar pontos e milhas:
- `transfer_bonus`: bônus na transferência de pontos (banco/hub → aérea, hotel, outro hub). origem = quem envia, destino = quem recebe.
- `points_purchase`: compra de pontos/milhas com desconto ou bônus (inclui PaGol → Smiles, compra de Avios, IHG, Hilton...). destino = programa dos pontos; origem = null (ou o canal, ex. pagol).
- `club`: clube de assinatura (adesão, upgrade, bônus, desconto, pontos extras para assinantes). destino = programa do clube.
- `award_sale`: resgate/troca de pontos com desconto ou tabela promocional, pontos de volta no resgate. destino = programa.
- `accrual`: acúmulo turbinado: pontos por real/dólar em parceiro ou loja, pontos em dobro, metas de gasto, campanha temática de acúmulo,
  abastecimento, varejo. destino = programa que credita os pontos; origem = parceiro/banco quando for um programa da lista.
- `card`: bônus de pontos/milhas na contratação de cartão de crédito. destino = programa; origem = banco emissor.
- `status`: status match, desafio/upgrade de categoria por tempo limitado. destino = programa.

## O que NÃO é campanha (manter = false)
Notícia, análise, guia, sugestão de resgate, mudança de regra permanente (paridade, validade, tabela, fim de parceria, novo regulamento),
anúncio de parceria sem bônus com prazo, promoção de passagem em dinheiro sem pontos, oferta de produto (Amazon, celular), sorteio,
cashback só em dinheiro, lista/resumo de várias promoções. Se o post for mudança de regra/alteração permanente de programa, liste o id
em `regra` (vai para outra equipe).

## Campos de saída (por campanha)
- `inicio`: AAAA-MM-DD. Se o texto declara o começo, use-o e `inicioFonte: "texto"`. Senão, a data da 1ª publicação do grupo, `inicioFonte: "pub"`.
- `fim`: AAAA-MM-DD só se o texto declara (inclui "só hoje" = dia da publicação, "até amanhã"). Prorrogação declarada: use o novo fim. Sem fim declarado: `null` (= n/c). NUNCA estime.
- `pct`: o maior % anunciado da campanha ("até 100%" = 100), inteiro; `pctTipo`: "bonus" ou "desconto". Sem %: null. Bônus em pontos fixos (ex. 10 mil pontos) não vira %.
- `todos`: true se vale para todos os bancos/parceiros/cartões. `relampago`: true se relâmpago, só hoje, poucas horas.
- IDs de programa: latampass, smiles, azul, tap, iberia, ba, qatar, aadvantage, flyingblue, connectmiles, lifemiles, aeromexico, united,
  emirates, etihad, aerolineas, alaska, delta, turkish, ihg, marriott, hilton, hyatt, wyndham, pagol, livelo, esfera, dotz, kmv, all, itau,
  c6, inter, nubank, xp, btg, santander, bradesco, bb, caixa, brb, pagbank, sicredi, sicoob, porto, mercadopago, amex, banrisul, safra,
  digio, will, picpay, neon, credicard, meliuz, ame, shell. Programa fora da lista: crie id minúsculo sem espaço e informe em `novos_programas`.
- Clube/acúmulo/compra: o "programa" é o que credita pontos (Clube Livelo → livelo; "TudoAzul" → azul; "Latam Pass" → latampass; "GOL/Smiles" → smiles).

## Agrupamento
O grupo deve ser UMA campanha. Se mistura campanhas diferentes (ex.: Livelo → Smiles e Livelo → LATAM; ou duas ofertas de lojas
diferentes), divida: devolva várias campanhas com o mesmo `cid` + sufixo (`cid-a`, `cid-b`) e os `posts` (ids) de cada uma. Se dois grupos
do lote são a mesma campanha (mesmo programa, mesmo mecanismo, mesmas datas; ex.: lembrete "último dia"), junte: uma campanha com os posts
dos dois e `cid` do primeiro. Uma loja diferente na mesma campanha temática ("Dia de 10 pontos por real" com 40 lojas) é UMA campanha.

## Saída
Escreva `/home/user/cp/work/rev/AAAA-MM.json` (JSON válido, lista) com um objeto por campanha mantida ou descartada:
{"cid": "...", "manter": true, "tipo": "...", "origem": "id|null", "destino": "id", "pct": 100, "pctTipo": "bonus",
 "inicio": "AAAA-MM-DD", "inicioFonte": "texto|pub", "fim": "AAAA-MM-DD|null", "todos": false, "relampago": false,
 "posts": ["id", ...], "conferido": "texto|titulo"}
Descartado: {"cid": "...", "manter": false, "posts": [...], "motivo": "curto"}.
Ao final do arquivo de saída não ponha nada além da lista. Também escreva `/home/user/cp/work/rev/AAAA-MM.extra.json` com
{"regra": [ids de posts de mudança de regra], "novos_programas": {"id": "Nome"}}.
Todo post de entrada deve aparecer em exatamente um objeto (mantido ou descartado). Use Python para gerar/validar o JSON se ajudar.
Não copie frases dos blogs para a saída: só campos. Não acesse a internet.

## Notas operacionais
- Use uma pasta temporária SÓ sua: /tmp/rv_<primeiro-mês-do-seu-lote> (há outros revisores em paralelo).
- Campanhas que continuam no mês seguinte: deixe no arquivo do seu lote; a consolidação entre meses é feita depois.
- Posts de listas/resumos de várias lojas: descarte. Campanha temática com muitas lojas (Dia de 10 pontos por real, Festival de Pontos,
  Clube Livelo Day, aniversários): UMA campanha. Desconto em dinheiro (diária, passagem paga) não vira pct de campanha.
- TudoAzul/Azul: % total anunciado (base + bônus de clube), como o programa anuncia.
- Convenções de % já usadas (mantenha): bumerangue = % de bônus anunciado pelo programa (não o total calculado por blog); clube Livelo =
  % de bônus mensal anunciado (não somas como 500%); quando há bônus e desconto na mesma oferta, o maior % com seu tipo; "tempo
  indeterminado" = fim null; data de fim anterior à publicação ou impossível = fim null.
