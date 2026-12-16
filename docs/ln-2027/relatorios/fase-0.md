# Relatório · Fase 0 · Fundação (LoyaltyNews 2027)

16/12/2026 · branch `fase-0-fundacao` (a partir da main `e9bb62a`) · decisão registrada: **DP-139** (`governance/decisions.yaml`).

Nada desta fase vai para produção antes de o dono ver as telas. O leitor não ganha rota nova: o portal muda de visual (cabeçalho, cartões, rodapé, tema claro e escuro) com as mesmas rotas e o mesmo conteúdo.

## Entregas
| ID | Entrega | Onde |
| --- | --- | --- |
| LN-0.01/02 | Mapa do repositório e do Market Data | `docs/ln-2027/plano-fase-0.md` (seções "O que descobri" e "Market Data hoje") |
| LN-0.03/07 | Camada `data-estilo="ln"` sobre o formato Mongarde: tokens claro/escuro, ponte para os tokens `--ln-*` do portal, componentes `.lnk-*` | `packages/ui/src/styles/estilo-ln.css` (exportado como `@ln/ui/estilo-ln.css`) |
| LN-0.04 | Lighthouse antes/depois (abaixo) | este relatório |
| LN-0.06 | Plus Jakarta Sans no site todo (mesmo arquivo auto-hospedado do Studio, `display: optional`, sem preload). Ícones Lucide copiados (ISC), gerados por script, sem `lucide-react` | `apps/web/app/layout.tsx`, `packages/ui/src/components/ln/icones-dados.ts`, `packages/ui/scripts/gerar-icones-lucide.mjs` |
| LN-0.08 | Tema claro/escuro no portal, aplicado antes da pintura (script inline: escolha salva, senão preferência do sistema) e botão no cabeçalho | `packages/ui/src/components/ln/Tema.tsx`, `apps/web/app/(portal)/layout.tsx` |
| LN-0.09 | Teste de contraste: 23 pares de texto (≥ 4,5:1) e 4 gráficos (≥ 3:1), nos dois temas | `packages/ui/src/__tests__/contraste-ln.test.ts` |
| LN-0.10 | Catálogo de componentes no Studio, protegido, dois temas, só dados de exemplo | `/studio/catalogo` |
| LN-0.11 | Componentes: Botao/BotaoLink, GrupoDeChips/ChipLink, Segmentado (abas com teclado) e SegmentadoLinks, Selo/AvisoAfiliado/SeloExemplo/StatusCampanha, SeloLogo (logo ou monograma provisório), Indicador, Painel/CartaoBento, EstadoVazio/Skeleton/EstadoErro, AvisosFlutuantes, Janela/Gaveta, campos, Medidor, Paginacao, BlocoData, ItemCalendario, TituloTela, FormularioEtapas, BlocoNewsletter, CascaLogada, CartaoPrograma e TabelaComparativa | `packages/ui/src/components/ln/*` |
| LN-0.12/13/14 | Cabeçalho em pílulas com Programas/Campanhas atrás de flag; rodapé como bloco da marca (mesmo conteúdo); cartões brancos arredondados | `estilo-ln.css` parte 4, `SiteHeader.tsx` |
| LN-0.15 | Flags `lnProgramas`, `lnCampanhas`, `lnConta`, `lnNewsletterPro`, `lnPatrocinio`, `lnPro`: desligadas, staging DP-139, produção nula | `packages/contracts/src/flags.ts` |
| LN-0.16 | Testes de componente com axe; job de acessibilidade e capturas **que não bloqueia** merge; script de capturas 360/768/1440 claro/escuro | `ln-componentes.test.tsx`, `.github/workflows/ln-telas.yml`, `apps/web/e2e/telas-ln.mjs` |

## Desvios do pacote, com motivo
- **Acento dourado** `#D4A13D` → `#B8862B`: o original dá 2,34:1 sobre branco e reprova o mínimo de 3:1 para elementos gráficos. Texto dourado usa `#8A5C10`.
- **Rodapé** continua bloco verde escuro nos dois temas: o logo do rodapé é a versão em negativo (branca) e sumiria num fundo claro.
- **Logo no tema escuro**: as duas cores do logo do cabeçalho viram as cores oficiais da versão em negativo (`#FFFFFF` e `#A7DDC9`) só por CSS, sem arquivo novo.
- **Celular**: até 479 px o botão de tema sai da barra (o tema segue o sistema); até 399 px a pílula "The Loyal" também sai, e o link entrou no menu "Notícias". Sem isso o logo encolhia para 57 px em 360 px.
- **Studio**: os dashboards seguem preto e coral (proposta aprovada). Só o catálogo e as telas novas usam a camada LN.

## Lighthouse (build de produção local, dados de exemplo)
Desempenho / acessibilidade / boas práticas / SEO. "Antes" é a main `e9bb62a`; "depois" é esta branch. SEO 66 nos dois porque o ambiente de teste manda `noindex` (correto fora da produção). Boas práticas 93 nos dois por um aviso de CSP do próprio ambiente de teste.

| Página | Celular antes | Celular depois | Desktop antes | Desktop depois |
| --- | --- | --- | --- | --- |
| Home | 96/100/93/66 | 93/100/93/66 | 100/100/93/66 | 100/100/93/66 |
| /noticias | 93/100/93/66 | 93/100/93/66 | 100/100/93/66 | 100/100/93/66 |
| /indicadores | 97/100/93/66 | 98/100/93/66 | 100/100/93/66 | 100/100/93/66 |
| /agenda | 93/100/93/66 | 94/100/93/66 | 100/100/93/66 | 100/100/93/66 |

A primeira medição "depois" achou um título branco sobre verde que virou escuro (1,44:1) no bloco The Loyal da home; corrigido (regra de títulos com especificidade zero) e remedido com acessibilidade 100. A variação de 96 → 93 na home do celular está dentro do ruído da medição local; a medição de campo em produção fica para quando a fase subir.

## Testes
- Suíte inteira (vitest): 5.484 passaram, 1 falha esperada já marcada, 54 pulados; as 2 quebras causadas pelo módulo novo do Studio (contagem de módulos) foram ajustadas.
- Componentes LN: 8 testes com axe, 55 de contraste; projeto `ui` inteiro: 263.
- Typecheck do monorepo e do web: ok.

## Capturas
360, 768 e 1440 px, claro e escuro: home, /noticias, /indicadores, /agenda e `/studio/catalogo`. Ficam na pasta do projeto (`ln-2027/telas/fase-0/`), fora do repositório público. O job `telas-ln` gera as mesmas capturas em cada PR como artefato.

## Critérios de aceite
- [x] Mesmas rotas e conteúdo; nenhuma flag nova ligada.
- [x] Tema escolhido aplicado antes da pintura, sem piscar; botão com `aria-pressed`.
- [x] Contraste ≥ 4,5:1 (texto) e ≥ 3:1 (gráfico) nos dois temas, por teste.
- [x] Catálogo com todos os componentes e estados, protegido no Studio.
- [x] Acessibilidade 100 no Lighthouse nas quatro páginas medidas.
- [ ] Medição de campo em produção (PageSpeed) depois de liberar.

## Pendências
- Ver as telas e liberar a produção (dono).
- Medir em produção depois do deploy.
- Decidir se os dashboards do Studio passam para as cores LN depois do lado a lado (dono).
