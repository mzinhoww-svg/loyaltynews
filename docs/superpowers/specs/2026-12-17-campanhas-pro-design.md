# Campanhas Pro: histórico mês a mês desde jan/2022 (design)

## Intenção
O dono vende inteligência de fidelidade. Quer um submenu **Campanhas Pro** em /campanhas com a visão de mês das campanhas atuais e
de todos os meses desde jan/2022, cobrindo todas as promoções (transferência bonificada, compra de pontos, clube, acúmulo turbinado,
resgate com desconto etc.), com contra-ataque marcado. Exaustivo, mês a mês, sem amostragem, nada inventado.

## Metas / não-metas / anti-metas
- Metas: cada campanha com início, fim, % (quando houver), origem, destino, fontes com link; deduplicada entre Passageiro de Primeira,
  Pontos pra Voar e Mestre das Milhas; contra-ataque pelo motor que já existe (`detectCounterMoves`); cobertura por mês e por programa.
- Não-metas: regras e mudanças permanentes dos programas (ficam com a thread "Preencher a base de programas"); cobrança, preço, checkout.
- Anti-metas: data inventada (sem data confirmada = `n/c`); texto copiado dos blogs (DP-128: títulos e resumos são da redação LN,
  gerados por modelo de frase fixa a partir dos campos); quebrar /campanhas atual.

## Abordagens consideradas
1. **Carga no banco pelo worker** (radar.retroativa ampliada): reaproveita loyalty_campaigns, mas a consolidação de 15 min reescreve tudo
   pelas regras de título, sem a conferência, e depende de deploy do worker. Descartada para o histórico.
2. **Arquivo curado versionado + página que lê o arquivo** (escolhida): pipeline offline lê o arquivo dos blogs pela API pública do
   WordPress, extrai pelo corpo do post (datas "válida até", "de X a Y"), deduplica, roda o motor de contra-ataque e passa por revisão
   em paralelo (agentes por período). Sai `packages/intelligence/data/campanhas-pro.v1.json`. A página Pro lê o arquivo e soma, no mês
   corrente, as campanhas ao vivo do motor que o arquivo ainda não tem. Deploy só do web.
3. Extração só por modelo pago em produção: fora do teto e sem conferência. Descartada.

## Decisões
- Rota: `/campanhas/pro` (submenu ao lado de Lista/Mês), mesma flag `lnCampanhas`; selo Premium com ponto de corte desligado.
- Início: data do texto quando a fonte declara; senão, data da 1ª publicação, marcada como "pela 1ª publicação". Fim: só do texto; sem
  ele, `n/c`.
- Contra-ataque: `fitModel` + `detectCounterMoves` do pacote sobre o histórico inteiro; mostra probabilidade e o gatilho.
- Repo público: o arquivo contém só fatos curtos, links e frases LN (o mesmo que a página aberta mostra).
