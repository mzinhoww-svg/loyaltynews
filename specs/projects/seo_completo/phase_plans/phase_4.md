---
status: complete
---

# Phase 4: Títulos, descrições e dados estruturados

## Overview

Cumpre R4 e R5: todo `<title>` do sitemap com até 65 letras e único, toda descrição entre 70 e 160, e dados estruturados em todos os tipos de página, só com o que a página mostra. O h1, o og:title, o headline e o título do sitemap de notícias não mudam.

## Steps

1. `_lib/corte-texto.ts` (novo, puro): `tituloCurtoMateria(titulo, max?)`, `primeiroQueCabe(versoes, max?)` e `descricaoSeo(texto, complemento?)`.
   - Título: primeiro abrevia sem perder dado ("22 de dezembro" vira "22/12"); depois corta em separador ou antes de complemento; por último, na última palavra inteira. Atribuição ("diz blog") fica.
   - Descrição: frases inteiras até 160; sem isso, corte de frase; sem isso, última palavra. Texto curto recebe outro fato da página.
2. `_lib/seo-textos.ts`: `tituloCampanha(c, irmas)` abrevia o mês quando não cabe e troca o mês pelo dia de início quando outra campanha da combinação teria o mesmo título; descrição do par com versão curta.
3. `_lib/events.ts`: `tituloEvento` com versões mais curtas e `descricaoEvento`.
4. Metadados: matéria, campanha, evento, par, programa, indicador de programa, `/programas`, `/campanhas/pro`, editorias, institucionais, The Loyal e perfil de executivo.
5. `_lib/seo.ts`: `autorLd`, `paginaLd`, `colecaoLd` e `datasetLd`. `_components/PaginaLd.tsx` emite página e trilha por `jsonLdString`.
6. Marcação: listas (`Listing`, agenda, em alta) como `CollectionPage` com `ItemList` dos itens visíveis; executivos e índices do Market Data sem itens; institucionais como `AboutPage`, `ContactPage` ou `WebPage`; demais páginas sem marcação como `WebPage`; trilha onde a página a mostra; `Dataset` só na página do par, onde cada campanha tem data, bônus e link da fonte.
7. `infra/scripts/seo-regras.mjs`: regra `json-ld-tipos`, com os `@type` esperados por tipo de página.

## Tests

- título: casos reais difíceis, limite, número preservado, atribuição, condição, enumeração, repetição entre matérias.
- descrição: frases, abreviaturas, complemento, corte sem preposição.
- campanha: mês abreviado e dia de início quando repetiria; evento, par e institucionais dentro dos limites.
- dados estruturados: autor com url, itens iguais aos visíveis, trilha igual à da página, `Dataset` só com campanhas.
- verificador: `@type` ausente reprova, `@graph` e lista contam, tipo sem expectativa passa.
