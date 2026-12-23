---
status: complete
---

# Architecture: Redesenho completo

`P` é `apps/web/app/(portal)`; `S` é `apps/web/app/studio`.

## Arquivos por fase
As fases 1 a 4 mexem em arquivos diferentes e podem correr ao mesmo tempo. Cada uma tem a sua folha de estilo, importada no layout da área depois das atuais.

| Fase | Folha nova | Páginas |
|---|---|---|
| 1 Leitura | `P/leitura-ln.css` | busca, noticias, editoria, em-alta, analises, entrevistas, flash, opiniao, podcast, agenda/[slug], [doc], not-found, error, assinante/not-found, `P/_components/ui.tsx` |
| 2 Dados | `P/dados-ln.css` | indicadores/**, programas/[slug], programas/comparar, campanhas/[slug] |
| 3 Pessoas e Pro | `P/pessoas-ln.css` | executivos/**, intelligence/**, moves/**, pro/**, webinars/**, conta/**, the-loyal/**, assinante/[token] |
| 4 Studio | `S/oficina.css` | `S/**` |

- As linhas de `import` das folhas entram antes das fases, com as folhas vazias, para ninguém disputar o layout.
- Vazias: `ln-empty` (de `EmptyState`) e `lnk-vazio` (de `EstadoVazio`) têm a mesma aparência no portal, em `P/vazias-ln.css`, feita antes das fases. Marcação e `data-testid` ficam. Ações vão como botão ou link na propriedade `action`.
- `packages/ui` só muda se a peça for do Studio e do portal; mudança ali não altera outra tela sem ser vista.
- Seletores do portal começam por `.ln-root.pt[data-estilo='ln']`; os do Studio, por `:root .studio[data-estilo='mongarde']`. Cor só por token. Nenhuma biblioteca nova; componente de servidor por padrão.
- Consulta de dados não muda. Se a tela precisa de campo que a API já devolve, usa; se não devolve, a tela não mostra.

## Testes
- Vitest para função nova (plural, agrupamento, cálculo da marca do mês).
- Os e2e existentes seguem; `apps/web/e2e/portal` e `apps/web/e2e/studio-*.spec.ts` são lidos antes de mudar marcação.
- Captura e axe com o verificador local, em 1440 e 390, claro e escuro.

## Volta
Voltar o deploy para `v2.1.0`. Não há migração.
