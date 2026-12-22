---
status: complete
---

# Fase 7: vigia diária

## O que foi feito

- `.github/workflows/vigia-seo.yml` roda todo dia às 09:20 UTC (06:20 em São Paulo), lê todas as páginas do sitemap de produção e abre a issue "Alerta de SEO" quando uma regra dá erro. A issue fecha sozinha quando o erro some.
- A regra de tempo fica fora da vigia, porque a máquina do GitHub mede a rede dela, não o site. Uma falha é repetida após 5 minutos antes de virar alerta.

## Conferência em produção (22/12/2026, commit d1f5e789)

- 577 de 577 páginas lidas, zero erro em todas as regras, saída 0.
- Contra a linha de base: 188 títulos, 276 descrições, 4 títulos repetidos, 263 imagens de compartilhamento, 386 páginas com poucos links, 11 grupos lentos e 122 datas de sitemap resolvidos. Nenhum problema novo.
- Avisos aceitos: 130 títulos de matéria ou evento acima de 65 letras, mantidos inteiros porque o corte perderia informação; 32 páginas sem `lastmod` por não terem data confiável; `/agenda` (mediana 890 ms) e `/executivos` (1.734 ms), fora da meta de tempo da spec.
- CLS em celular simulado: 0 em home, notícias, programa, agenda, par e duas matérias; 0,028 em `/campanhas`.
- A execução agendada das 09:20 UTC de 22/12 não aconteceu: o GitHub descarta agendamentos deste repositório. A vigia passou a rodar também depois de cada `monitor-producao`, que acontece de 3 a 5 vezes por dia.
