# Carga inicial de cartões e milheiro (08/12/2026)

Migração `0054_carga_cartoes_milheiro` (com `down/`). Roda sozinha no boot do worker. Usa `ON CONFLICT DO NOTHING`, então nada que a redação já tenha gravado no Studio é sobrescrito. Depois da carga, qualquer ajuste é feito no Studio (`/studio/radar/produtos`, auditado).

## Como os dados foram levantados

- Os rankings públicos de dois blogs do setor serviram só de lista de candidatos. Nada do texto, da ordem ou da estrutura deles foi guardado. Os dois `robots.txt` permitem leitura (um deles marca `use=reference` e veda treino de IA, que não é o caso).
- Cada número de cartão foi conferido na página oficial do emissor, que é o link gravado em `source_url`. A data de conferência é 08/12/2026, então a linha vence em 90 dias (regra do benchmark) e sai da visão pública até nova conferência.
- `points_per_usd` é a taxa base em compras no Brasil. Quando a página traz faixas, foi usada a menor. Exterior, clubes e bônus estão em `perks`.
- `program` é onde caem os pontos: Livelo (Bradesco e BB), Esfera (Santander), Pontos Itaú, C6 Átomos, BRB, UAU Caixa, ou o programa aéreo nos cartões co-branded.
- Nenhum link de afiliado. Os links são as páginas dos emissores.

## Cartões carregados (17)

BRB DUX Visa Infinite, Caixa Ícone Visa Infinite, Caixa Elo Diners Club, Bradesco Aeternum Visa Infinite, Bradesco Amex Centurion, Bradesco Amex Platinum, BB Altus Visa Infinite, BB GOL Smiles Visa Infinite, BB GOL Smiles Platinum, Itaú Personnalité The One, Itaú LATAM Pass Visa Infinite, Itaú Azul Visa Infinite, Itaú Azul Visa Platinum, Santander Unlimited, Santander Unique Black Pontos, C6 Graphene, C6 Carbon.

Ressalvas registradas:
- Caixa Ícone: a página do emissor cita 4 e 5 pontos por dólar no Brasil em trechos diferentes. Gravado 4.
- Bradesco Aeternum, Centurion e Platinum, e Itaú Azul Infinite e Azul Platinum: a página do emissor não mostra o valor da anuidade. Ficou em branco.
- BB Altus: a página confirma os pontos mas não nomeia o programa. Gravado Livelo, que é o programa dos cartões BB.

## Não carregados (sem conferência no emissor)

- Itaú Personnalité World Legend: a página só traz "até 5" no exterior, sem taxa no Brasil nem anuidade.
- Inter Win: pontua por real (1 ponto a cada R$ 2), não por dólar. Converter seria estimativa.
- Bradesco Principal Visa Infinite e BB Ourocard Visa Infinite: a página oficial não mostrou a pontuação completa.
- Bradesco GOL Smiles: a página não deixa claro a qual variante cada número se refere.
- Cartões ultra private (Santander Private, BB Private, Itaú Private): sem página pública com os números.
- Cartões de emissores cujo programa ainda não está no catálogo do radar (XP, Sisprime, Unicred, Porto Bank, Sicoob, Sicredi, Banestes, BTG, Revolut, PicPay, Safra, BIB). Entram quando o catálogo `CARD_PROGRAMS` ganhar esses programas.

## Milheiro (8 cotações)

Custo por mil publicado pela fonte (`kind = custo_campanha`), com link e data de publicação, entre 11/11 e 06/12/2026: Azul Fidelidade 4, LATAM Pass 2, Livelo 2. É preço citado em oferta, não cotação do programa. Não há como conferir no programa porque cada valor depende de uma campanha já encerrada.

O Termômetro só publica um programa com 5 ou mais citações em 30 dias, então a página pública de milheiro continua vazia com esta carga. Ela enche quando a coleta automática (extração de preço nas pautas) voltar a gravar cotações.
