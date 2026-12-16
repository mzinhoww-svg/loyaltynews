# SEO e dados estruturados

## URLs e metadados
| Página | URL | `title` (modelo) | `description` (modelo) |
| --- | --- | --- | --- |
| Lista de programas | `/programas` | Programas de fidelidade no Brasil: compare regras e parceiros · LoyaltyNews | Compare os programas de fidelidade brasileiros: clubes, regras de acúmulo e resgate, parceiros e histórico de mudanças. |
| Programa | `/programas/<slug>` | [Nome]: regras, clube, parceiros e mudanças · LoyaltyNews | Tudo sobre o [Nome]: clube, acúmulo, resgate, parceiros de transferência e o histórico de mudanças, com fontes oficiais. |
| Comparação | `/programas/comparar?p=a,b` | Comparar [A] e [B] · LoyaltyNews | — · `noindex`, canônica para `/programas` (combinações infinitas) |
| Lista de campanhas | `/campanhas` | Calendário de campanhas de pontos e milhas · LoyaltyNews | Bônus de transferência, compra de pontos com desconto e clubes: campanhas ativas, próximas e o histórico de cada programa. |
| Campanha | `/campanhas/<slug>` | [Título] de [Origem] para [Destino] · LoyaltyNews | [Bônus], de [início] a [fim]. Condições, fonte oficial e histórico desta campanha. |

- Slug de campanha: `<origem>-<destino>-<tipo>-<aaaa-mm-dd>` (ex.: `livelo-smiles-transferencia-2026-12-16`).
- Campanhas encerradas continuam no ar (histórico tem valor de busca), com status "Encerrada" bem visível.
- Sitemap separado para programas e campanhas, atualizado na publicação.
- Breadcrumbs em todas as páginas novas.

## Dados estruturados (JSON-LD)
- Lista de programas: `ItemList` com cada programa (`ListItem` → `url`, `name`).
- Programa: `WebPage` com `about` → `Organization` (`name`, `url` oficial, `logo` só se aprovado) e `dateModified` = `verificado_em`.
- Campanha: `Event` **não** é adequado (não é evento presencial). Usar `WebPage` com `about` (as duas organizações) e `dateModified`; opcionalmente `Offer` **só** se a revisão de SEO confirmar que não gera rich result enganoso. Na dúvida, só `WebPage`.
- Breadcrumb: `BreadcrumbList`.
- Notícias continuam com o `NewsArticle` que já existir.

Valide no Rich Results Test e no validador do schema.org antes do aceite.
