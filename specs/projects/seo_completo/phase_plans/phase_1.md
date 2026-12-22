---
status: complete
---

# Phase 1: Verificador de SEO e linha de base

## Overview

Mede no site publicado o que R2 a R7 exigem, página a página do sitemap. Serve de linha de base para as fases seguintes e de vigia na fase 7. Só faz GET e não tem dependência nova.

## Steps

1. `infra/scripts/seo-regras.mjs`, só funções puras:
   - `lerSitemap(xml)`, `tipoDaPagina(caminho)`, `escolherAmostra(entradas, n)`.
   - `extrairPagina(html, { url, css })`: monta uma árvore leve do HTML, recoloca os trechos que o React envia depois (`$RC`, `$RS`) e devolve título, descrição, robots, canônica, og:image, h1, JSON-LD, imagens e links do conteúdo. Conteúdo é `<main>`; sem `<main>`, é o corpo sem cabeçalho, rodapé e menus.
   - `lerRegrasCss(css)`: seletores com `aspect-ratio` ou altura fixa, para saber se a imagem sem `width`/`height` tem espaço reservado. Dúvida vira aviso.
   - `aplicarRegras({ paginas, completo, soRegras })` devolve `{ achados, naoAplicadas }`.
   - `compararComBase(atual, anterior)` devolve novos e resolvidos por regra.
2. `infra/scripts/verificar-seo.mjs`: argumentos, leitura com 4 pedidos por vez e até 3 tentativas, sem seguir redirecionamento, resumo por regra e JSON. Código 0 sem erro, 1 com erro, 2 para uso errado.
   - Tipo com menos de 3 páginas é medido até somar 3 tempos, para uma leitura só não decidir a mediana.
   - Links recebidos só valem com o site inteiro lido.
3. Rodar em produção e gravar `/tmp/v/base-fase1.json`.

## Tests

Em `infra/tests/verificar-seo.test.mjs` (`node:test`, onde ficam os testes de infra):

- sitemap: entidades, data ausente e endereço repetido.
- tipo de página e amostra: todos os tipos presentes, resultado estável.
- extração: streaming fora do `<main>`, cabeçalho e rodapé fora da contagem, título de SVG ignorado.
- cada regra: um caso que passa e um que falha, com os limites exatos.
- imagens: atributos, proporção no CSS, dúvida vira aviso, sem reserva vira erro.
- links recebidos: origens distintas, a própria página não conta, não se aplica com amostra ou leitura incompleta.
- leitura: nova tentativa em falha de rede, três falhas acusam, no máximo 4 pedidos, redirecionamento não seguido.
- comparação com a linha de base e códigos de saída.
