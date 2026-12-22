---
status: complete
---

# Phase 6: Índice e sitemap

## Overview

O sitemap passa a dizer a data real da última mudança onde ela existe, os perfis de executivos entram no índice e no sitemap pela mesma regra e nada que a página marca como noindex ou redireciona pode aparecer no sitemap (R7).

## Steps

1. `apps/web/lib/executivos-indice.ts`: `completo(perfil)`, `modoExecutivos(env)` (`LN_SEO_EXECUTIVOS=todos|completos|nenhum`, padrão `completos`), `executivoIndexavel(perfil)` e `executivoNoSitemap(perfil)`. `todos` repete o estado anterior: no índice e fora do sitemap.
2. `P/executivos/[id]/page.tsx`: perfil fora da regra recebe `noindex, follow`. Continua aberto e `no-store`.
3. `P/sitemap.ts`: executivos saem da parte guardada por até 10 min e são somados a cada pedido, da lista pública de 60 s sem dado velho. Pessoa removida sai em até 60 s, e o resto do mapa segue rápido.
4. `P/_lib/data-lista.ts`: `maisRecente(datas, agora)`, a maior data válida e não futura; sem data, `undefined`.
5. `P/sitemap.ts`, `lastmod`: home, notícias, formatos, editorias e em alta pela matéria mais nova; agenda e eventos pelo carimbo público do evento; pares, programas do Market Data e suas listas pela última campanha; milheiro pelo dia da foto; cartões pela última conferência; programas, campanhas e estudos pelos itens. Páginas institucionais, metodologia, mídia kit, The Loyal, Pro e executivos ficam sem data.
6. `P/_lib/api-source.ts` e `types.ts`: `EventItem.updatedAt`; `getTrending(janela, { exigir: true })` lança na falha da API. Empresas vêm de `getCompanyDirectory`, que informa a falha. `lista-vazia-fonte.ts` separa "tem matéria" de "leitura falhou". Falhas contam como sitemap incompleto.
7. Regras iguais às das páginas: milheiro e cartões só entram com dado publicável; endereço com redirecionamento do Studio fica fora (a matéria unificada já sai na API).

## Tests

- executivos-indice: cada campo ausente derruba o completo; os três modos; valor desconhecido vale o padrão.
- página do executivo: incompleto recebe `noindex, follow`; completo herda o layout; `todos` e `nenhum`.
- maisRecente: maior data entre formatos diferentes; vazia, inválida e futura ignoradas.
- sitemap, executivos: removido sai em 60 s com o resto ainda guardado; falha da lista não derruba o mapa.
- sitemap, lastmod: uma página de cada tipo com a data esperada; sem data, sem campo.
- sitemap incompleto: falha do ranking, dos formatos e das empresas não fica guardada.
- sitemap contra páginas: para cada endereço, a página não responde noindex e a canônica é o próprio endereço; milheiro e cartões vazios e endereço redirecionado ficam fora.
