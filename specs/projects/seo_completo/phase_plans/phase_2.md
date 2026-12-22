---
status: complete
---

# Phase 2: Velocidade e CLS

## Overview

O corpo das páginas espera leituras repetidas da base de campanhas (tabela inteira, com cálculo de datas por linha) e leituras em fila. Esta fase tira a repetição, guarda em memória o dado que é igual para todos e corrige a troca de fonte que empurra o texto no celular (R2).

## Steps

1. `apps/web/lib/cache-leitura.ts`: `comCache(chave, ler, { ttlMs, velhoMs, agora })` sobre `globalThis`, 500 chaves, leitura única, `null` e exceção não guardados, `LN_CACHE_LEITURA=off`, desligado em teste e no build de e2e. `esquecerCache(prefixo)` para as escritas do Studio.
2. `app/api/_lib/ln-campanhas.ts`: guardar a base crua (`campanhas:base`), não a página pronta. Lista, status, prazo e previsão são calculados depois do cache, uma vez por base e por dia de São Paulo. Detalhe e bloco do programa saem da mesma base.
3. `app/api/_lib/campanhas-publicas.ts`: guardar as fotos do motor (`mercado:fotos`); campanha vencida sai na hora de mostrar. Par: chave com o dia de São Paulo.
4. `app/api/_lib/ln-programas.ts`: lista e detalhe com cache; consultas em paralelo.
5. `P/_lib`: `cache` do React em detalhe de campanha, programa, par e executivo (metadados e página leem uma vez); lista pública de executivos com no máximo 60 s, sem dado velho.
6. `P/sitemap.ts`: leituras em paralelo e resultado guardado só quando completo.
7. Páginas: `Promise.all` em `/programas`, `/programas/[slug]` e matéria; "Em alta" lido uma vez por página.
8. CLS: `app/fonts/reserva.css` e `app/layout.tsx` com fontes reserva de mesma largura também onde Arial não existe (Android, Linux).

## Tests

- cache: validade; dado velho devolvido e atualizado em segundo plano; leitura única; `null` e falha não guardados; falha serve o velho até 10 min; limite de 500; `off` e teste desligam; esquecer durante leitura em curso.
- campanhas: uma leitura do banco para lista e detalhe; campanha que vence à meia-noite sai de "ativa" com a base guardada.
- mercado: par vencido some com a foto guardada.
- sitemap: resultado incompleto não é guardado.
- fontes: as duas famílias têm reserva para Android e Linux.
