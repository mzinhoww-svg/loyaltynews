# Relatório · Fase 2 · Calendário de campanhas (LoyaltyNews 2027)

16/12/2026 · branch `fase-2-campanhas`, empilhada em `fase-1-programas` · PR #214 (rascunho) · decisão registrada: **DP-139**.

Tudo desta fase fica atrás da flag `lnCampanhas` (desligada em produção, ligada no staging pela DP-139). Com a flag desligada, `/campanhas` responde 404, a Agenda e a home ficam iguais às de hoje e `/indicadores` continua com o cálculo antigo. Nada vai para produção antes de o dono ver as telas.

## Entregas
| ID | Entrega | Onde |
| --- | --- | --- |
| LN-2.01 | Curadoria por cima de `loyalty_campaigns` (a base do motor do Intelligence e de `/indicadores`), sem copiar dado: `ln_campaign_curation` com estado (para verificar, verificada, descartada), slug único, condições, link oficial, segmentos e patrocínio. CHECKs: verificada exige data e pessoa; patrocinada exige marca e status; `fim` ≥ `inicio` validado no registro. `ln_programs.motor_program_id` liga o programa da Fase 1 ao motor | `packages/db/src/schema/ln-campanhas.ts`, migração `0058_ln_campanhas` (com `down`) |
| LN-2.02 | `statusCampanha()` no fuso de São Paulo, calculado na leitura, nunca salvo | `packages/intelligence/src/campaigns/previsao.ts`, testes de limite e virada de dia |
| LN-2.03 | Cálculo único do "próximo bônus provável" (`previsao-v2`), conforme a proposta de unificação: chave origem + destino + tipo, 24 meses, janela p25 a p75 dos intervalos, "atrasada" quando a janela passou, chance por sobrevivência (4+ intervalos) ou Poisson. Casos T1 a T10 | `previsao.ts`, `tests/previsao.test.ts` (15) |
| LN-2.04 | Studio > **Promoções dos programas** (nome pedido pelo dono): indicadores Ativas, Próximas, Para verificar, Encerradas na semana; abas; tabela com tipo, bônus, período, status calculado e conferência | `/studio/promocoes` |
| LN-2.05 | Registrar campanha (programas do motor, tipo, bônus, datas, fonte https obrigatória, condições, segmentos), "Duplicar para nova campanha", aviso de campanha na mesma chave e período (409, com confirmação). Comercial só marca patrocínio; editor-chefe aprova o selo | `/studio/promocoes/nova`, `/studio/promocoes/[id]`, RBAC `promocoes` |
| LN-2.06 | `/campanhas`: abas Ativas agora, Próximas (com contagem) e Histórico; ordem por fim, por início e por início decrescente; a aba muda sozinha com a data | `apps/web/app/(portal)/campanhas/page.tsx`, `lib/ln/campanhas.ts` |
| LN-2.07 | Filtros programa, tipo e segmento na URL; no celular ficam numa gaveta "Filtros (n)"; chips dos filtros ativos com "Limpar filtros" | idem, `GavetaFiltros.tsx` |
| LN-2.08 | Visão Mês (grade domingo a sábado, hoje marcado, navegação de mês por links) só a partir de 768 px; no celular a mesma visão vira lista | idem |
| LN-2.09 | `/campanhas/<slug>` no layout W5: tipo, título, status e prazo, bônus e período, origem e destino ligados ao programa, condições, como participar (link oficial), fonte, "Verificada em", histórico da mesma combinação, previsão, selo Patrocinado só com aprovação | `campanhas/[slug]/page.tsx` |
| LN-2.10 | Medidor de previsão com selo "Estimativa", "Próxima janela provável", aviso de atraso e "Baseado em N campanhas desde [mês] de [ano]"; versão compacta. O público vê só a faixa (baixa, média, alta), nunca o número | `campanhas/_components/Campanhas.tsx`, testes em `lib/ln/campanhas-componentes.test.ts` |
| LN-2.11 | Bloco "Campanhas ativas" na home (até 4, "Ver calendário"), na página do programa (aba e painel, com previsões da chave) e indicador "Campanhas ativas" em `/programas` | `page.tsx`, `PaginaPrograma.tsx`, `CampanhasHome.tsx` |
| LN-2.12 | Agenda no visual LN com a flag ligada: cabeçalho, chips, item com bloco de data, estados vazio e de erro. URLs, filtros, ordem, textos e `data-testid` são os mesmos | `agenda/page.tsx` |
| LN-2.13 | Metadados conforme `seo-dados-estruturados.md`, JSON-LD só `WebPage` com `about` (fora do exemplo), `noindex` com filtro, encerradas indexáveis, campanhas no sitemap | `campanhas/*`, `sitemap.ts` |
| LN-2.14 | "Campanhas" no cabeçalho e no rodapé (Fase 0, atrás da flag); eventos `campanhas_lista_vista`, `campanha_aberta`, `campanhas_filtro_aplicado`, só com consentimento | `lib/ln/eventos.ts` |

`/indicadores` usa o mesmo cálculo para a faixa do próximo bônus quando `lnCampanhas` está ligada, e o worker tira dali as campanhas descartadas pela redação. É a regra do dono: um único cálculo no site inteiro.

## Desvios do pacote, com motivo
- **Modelo:** em vez de uma tabela `Campaign` nova, a curadoria fica por cima de `loyalty_campaigns`. Motivo: o dono pediu que `/campanhas` e `/indicadores` leiam a mesma base; copiar as campanhas criaria duas verdades.
- **Recalcular a previsão:** o pacote pede recálculo ao publicar e em rotina diária. Aqui a previsão é calculada na leitura (sempre atual, sem tabela de cache). Se o volume crescer, entra um cache curto.
- **Visão Mês:** o clique abre a página da campanha, não uma gaveta. Motivo: a página já tem tudo e o link funciona sem JavaScript.
- **"Criar alerta":** fica para a Fase 3 (Conta LN), que é onde existe a pessoa a avisar.
- **Campanha registrada pela redação:** entra em `loyalty_campaigns` com id `red-…`. Se o motor ler a mesma campanha depois, ela aparece duas vezes até alguém descartar uma; a unificação automática fica como pendência.

## Testes
- `npx vitest run` na raiz: **5.570 passando**, 0 falhas (54 ignorados, 1 falha esperada já existente).
- Novos: previsão (15), regras de campanhas (7), API pública e do Studio (8), componentes do medidor e do item (6), RBAC `promocoes`, inventários de dados internos, cache e origem.
- `tsc --noEmit` limpo em `apps/web`; eslint limpo nos arquivos tocados.

## Capturas
360, 768 e 1440 px, tema claro e escuro, em `/mnt/project-files/ln-2027/telas/fase-2/`:
- `portal/`: `/campanhas` (Ativas, Próximas, Mês), uma campanha ativa com histórico, uma encerrada com previsão, página de programa com o bloco, `/programas`, home e `/agenda`. Dados fictícios com selo de exemplo.
- `studio/`: lista, conferência de uma campanha e registro, com campanhas de teste no banco local.

## Critérios de aceite
- [x] Status muda sozinho com a data (teste com relógio simulado).
- [x] Encerrada sai dos destaques e da aba "Ativas agora".
- [x] Previsão só com 3+ ocorrências, sempre "Estimativa" e explicada.
- [x] Filtros funcionam no celular e ficam na URL.
- [x] Agenda com as mesmas URLs, filtros e conteúdo.

## Pendências
- Dono: aprovar a proposta de unificação (`docs/ln-2027/previsao-unificacao.md`) antes de ligar `lnCampanhas` em produção.
- Unificar campanha registrada pela redação com a mesma campanha lida depois pelo motor.
- Capturas com o conteúdo real de produção (somente leitura) numa rodada do ambiente que alcança o site.
