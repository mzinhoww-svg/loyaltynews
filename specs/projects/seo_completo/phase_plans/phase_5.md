---
status: complete
---

# Phase 5: Imagens de compartilhamento

## Overview

Campanha, evento, par, programa e indicador saem hoje com a imagem padrão do site. Cada página passa a ter um card próprio de 1200 por 630, com nome e número principal, tirado só do que a página mostra (R6). A foto principal da matéria passa a carregar com prioridade.

## Steps

1. `apps/web/lib/og-pagina.ts`: função pura, no molde de `og-card.ts`. `DadosOg` (tipo, rótulo, título, situação, número, detalhe, seção), `textoSeguro` (só caracteres que a fonte do card tem, para o gerador nunca buscar fonte na rede), `planejarOgPagina(dados)` (quebra e tamanho sem reticências) e `versaoOg(dados)` (resumo do que aparece no card).
2. `apps/web/lib/og-render.ts`: leitura das fontes (tirada de `og/noticia`), `gerarPng(elemento, chave?)` com no máximo 2 desenhos ao mesmo tempo, fila de 8, pedido igual compartilhado e 24 PNGs guardados. Fila cheia lança `FilaDeOgCheia`.
3. `apps/web/app/(portal)/_lib/og-dados.ts`: `ogDaCampanha`, `ogDoEvento`, `ogDoPar`, `ogDoPrograma`, `ogDoIndicador` (dados da página para `DadosOg`), `ogImagemDaPagina(tipo, slug, dados)` com `?v=` e `compartilhar(...)` (bloco `openGraph`/`twitter`; título e descrição vêm da própria página, por herança do Next).
4. `apps/web/app/og/[tipo]/[slug]/route.tsx`: lista fechada; tipo ou slug desconhecido 404; falha, 302 para `/og/padrao.png` por 1 minuto; fila cheia, 302 sem cache; `v` atual, cache público de um dia; `v` ausente ou antigo, 5 minutos.
5. `og/noticia/[slug]` usa a mesma fila (o limite é do processo).
6. Páginas: uma chamada por `generateMetadata`. A leitura do programa no Market Data sai da página para `_lib/programa-indicador.ts`, para a rota usar a mesma.
7. Matéria: foto principal com `fetchPriority="high"`, largura e altura; anúncios sob demanda.

## Tests

- plano: nomes longos e em maiúsculas cabem; palavra maior que a linha é partida; nada de reticências; caracteres fora da fonte trocados.
- dados: campanha encerrada traz situação e período e nunca o destaque de ativa; próxima, evento cancelado e passado, par com e sem bônus no ar, programa sem parceiros, indicador sem campanha.
- versão: muda com a situação, igual para o mesmo dado.
- fila: 2 por vez, excesso recusado, pedido igual compartilhado, falha libera a vaga.
- rota: PNG 1200 por 630 por tipo, 404, falha, fila cheia, cache por versão; `noticia` e `foto` seguem com as próprias rotas.
- páginas: `og:image` e `twitter:image` próprias em cada tipo; foto da matéria com prioridade.
