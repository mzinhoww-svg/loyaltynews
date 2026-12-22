---
status: complete
---

# Phase 3: Links internos

## Overview

Hoje 217 matérias, 78 campanhas, 79 eventos e 12 programas do sitemap recebem menos links que o mínimo de R3. A garantia vem da forma do grafo, não da sorte de cada página: cada coleção vira um anel ordenado e cada página aponta para as N seguintes. Com mais de N itens, todo item recebe N links, qualquer que seja o tamanho da coleção ou da editoria. A relevância decide os demais links.

## Steps

1. `P/_lib/anel.ts`: `seguintesNoAnel(ordenada, atual, ordem, id, n)`. Item fora da coleção (acabou de entrar, já terminou ou é noindex) entra na posição que teria.
2. `app/api/_lib/articles.ts`: `GET /api/publico/materias` aceita `campos=leves` (slug, título, resumo, editoria, data e patrocínio, sem corpo, até 5.000) e `slugs=a,b` (cartões escolhidos, até 12). Mesmo filtro público da lista.
3. `P/_lib/types.ts` e fontes: `listAcervo()` e `getCards(slugs)`; `null` quando falha.
4. `P/_lib/relacionadas.ts` (puro): programas e assuntos de cada matéria, `escolherRelacionadas`, `vizinhas`, `distribuir` (escolha do acervo inteiro contando os links recebidos).
5. `P/_lib/acervo.ts`: acervo em cache por 60 s, sem dado velho; distribuição por 10 min, sempre conferida com o acervo atual; `linksDaMateria`, `materiasDoPrograma`, `materiasDoEvento`.
6. Matéria: cartões por relevância, lista "Mais desta editoria" (anel) e anterior e próxima. Sem acervo, vale `getRelated`.
7. Campanha: "Outras campanhas", com as vigentes do mesmo programa e o anel das indexáveis (`campanhasNoIndice`).
8. Evento: "Outros eventos" (anel por data) e matérias que citam o evento.
9. Programa: "Outros programas" (anel por tipo e nome) e, em "Notícias", as matérias que citam o programa depois das confirmadas pela redação.

## Tests

- anel: mínimo garantido, uma volta só, sem repetir e sem a própria; item ausente.
- relacionadas: programa antes de assunto antes de editoria; menos recebidos e mais recente no empate; limite; patrocinada fora dos cartões.
- grafo sintético: 600 matérias em editorias desiguais (uma com 1 e outra com 2), 83 eventos, 870 campanhas com repetidas em noindex, 37 programas; conta os links recebidos e confere que nenhum sai do índice, repete ou aponta para a própria página; o mesmo ao crescer.
- API: `campos=leves` sem corpo e só com publicadas; `slugs` só devolve as pedidas e publicadas.
- cache: matéria despublicada some em até 60 s, mesmo com a distribuição guardada; falha não é guardada e a página volta à regra atual.
- páginas renderizadas: matéria, campanha, evento e programa com os blocos, sem bloco vazio e sem link repetido entre os blocos novos.
