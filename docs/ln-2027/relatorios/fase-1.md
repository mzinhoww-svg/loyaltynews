# Relatório · Fase 1 · Base de programas (LoyaltyNews 2027)

16/12/2026 · branch `fase-1-programas`, empilhada em `fase-0-fundacao` · decisão registrada: **DP-139**.

Tudo desta fase fica atrás da flag `lnProgramas` (desligada em produção, staging DP-139). Com a flag desligada, nenhuma rota nova responde e o site fica igual ao da Fase 0. Nada vai para produção antes de o dono ver as telas.

## Entregas
| ID | Entrega | Onde |
| --- | --- | --- |
| LN-1.01 | Tabelas `ln_brands`, `ln_programs`, `ln_sources`, `ln_source_links`, `ln_program_changes`, `ln_revisions`, `ln_program_news`; `slug` único; marca `aprovado` exige arquivo, origem e data do download (CHECK no banco) | `packages/db/src/schema/ln-programas.ts`, migração `0057_ln_programas` (com `down`) |
| LN-1.02 | Campo `example`: leitura pública e sitemap recusam registro de exemplo | `apps/web/app/api/_lib/ln-programas.ts`, testes em `ln-programas.test.ts` |
| LN-1.03 | Leitura pública só do que está publicado, com fontes e "Atualizado em" | `GET /api/publico/programas`, `GET /api/publico/programas/[slug]` |
| LN-1.04 | Studio > Marcas e logos: grade, filtros (Aprovadas, Pendentes, Sem arquivo, Retiradas), detalhe com prévia no claro e no escuro, envio de SVG/PNG (SVG com script recusado), origem obrigatória, aprovar e retirar | `/studio/marcas`, arquivos servidos em `/brands/<slug>/` |
| LN-1.05 | Studio > Programas: indicadores (Publicados, Em revisão, Rascunhos, Sem fonte, Desatualizados > 90 dias), abas e tabela | `/studio/programas` |
| LN-1.06 | Edição por seções, fontes por bloco, rascunho salvo sozinho (1,5 s), prévia da página pública com o mesmo componente do portal; "Enviar para revisão" recusado com bloco sem fonte | `/studio/programas/[id]`, `/studio/programas/[id]/previa` |
| LN-1.07 | Fluxo rascunho → revisão → publicado (devolver com comentário, despublicar, reabrir); histórico com diff; editar o publicado cria nova versão e a atual segue no ar | aba Revisões; permissões em `packages/auth/src/rbac.ts` |
| LN-1.08 | Mudanças do programa com data, categoria, resumo e fonte obrigatória | aba Mudanças |
| LN-1.09 | Notícias ligadas ao programa, com sugestão pelo nome no texto (o redator confirma) | aba Notícias |
| LN-1.10 a 1.14 | `/programas` (indicadores, filtros por tipo, chip "Tem clube", busca, ordenação, estado na URL), cartão com "Comparar" (até 4), `/programas/comparar` (só diferenças, `noindex`), `/programas/<slug>` (abas, fonte por bloco, linha do tempo) | `apps/web/app/(portal)/programas/*` |
| LN-1.15 | Metadados, JSON-LD (fora do exemplo), breadcrumbs e sitemap | `programas/[slug]/page.tsx`, `sitemap.ts` |
| LN-1.16 | "Programas" no cabeçalho (Fase 0) e no rodapé; atalho nas editorias de programas e de pontos | `SiteFooter.tsx`, `editoria/[slug]/page.tsx` |
| LN-1.17 | Market Data: mantido em `/indicadores` (decisão do dono, 16/12); `/programas` e `/campanhas` leem a mesma base | sem mudança de rota |
| LN-1.18 | Carga das 5 marcas iniciais como `pendente`, sem site nem logo (botão no Studio). Nenhum logo baixado | lista abaixo |
| LN-1.19 | Eventos de `analytics-eventos.md`, só depois do consentimento, sem dado pessoal (lista fechada de chaves, texto cortado em 100 caracteres) | `apps/web/lib/ln/eventos.ts` |

## Marcas pendentes (LN-1.18)
Nenhuma tem arquivo. Até a chefia enviar o logo do kit oficial e registrar a origem, o site mostra o monograma.

| Marca | Onde procurar |
| --- | --- |
| Livelo | área de imprensa do site oficial da Livelo |
| Esfera | área de imprensa do site oficial da Esfera (Santander) |
| Smiles | área de imprensa do site oficial da Smiles |
| LATAM Pass | sala de imprensa da LATAM |
| Azul Fidelidade | sala de imprensa da Azul |

## Desvios do pacote, com motivo
- **Migração 0057**, não 0056: a 0056 ficou com os executivos (PR 207, já na main).
- **Indicador "campanhas ativas"** e a aba Campanhas ficam ocultos até a Fase 2; "Seguir programa" até a Fase 3, como pede o pacote.
- **Erro de leitura** em `/programas` com a flag ligada mostra um estado de erro, não 404, para não sumir da busca por uma falha passageira.

## Testes
- Regras de programas e marcas (`lib/ln`): 14; eventos: 4; API de programas e marcas: 12; módulos e migalhas do Studio: ok; classificação de dados do banco: ok (113 tabelas, 1.001 campos).
- Pacotes `ui`, `auth`, `contracts` e Studio juntos: 810 testes, todos passando.
- Typecheck do web: ok.

## Capturas
360, 768 e 1440 px, claro e escuro, na pasta do projeto (`ln-2027/telas/fase-1/`), fora do repositório:
- portal: `/programas`, `/programas/<slug>`, `/programas/comparar` com e sem "só diferenças";
- Studio: lista de Programas, edição, aba Mudanças, prévia, Marcas e detalhe da marca.
Todos os dados das capturas são de exemplo e marcados como tal.

## Critérios de aceite
- [x] Todo dado publicado tem fonte e "Atualizado em" (envio para revisão recusado sem fonte).
- [x] Nada em rascunho, revisão ou exemplo aparece no site (testes da API pública; o sitemap usa a mesma leitura pública).
- [x] Comparação usável em 360 px (capturas).
- [x] Dados estruturados na página do programa (fora do exemplo). Falta passar no Rich Results Test com um programa real publicado.
- [x] Nenhum logo sem origem registrada; monograma onde faltar.
- [x] Papéis do Studio respeitados (testes de permissão).
- [ ] Checklist de UX e acessibilidade preenchido no PR.

## Pendências
- Logos oficiais das 5 marcas (chefia).
- Programas reais: a base começa vazia; a redação cadastra com fonte.
- Rich Results Test e medição de campo depois de ligar a flag.
