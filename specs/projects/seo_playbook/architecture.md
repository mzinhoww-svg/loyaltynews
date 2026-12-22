---
status: complete
---
# Arquitetura

Só `apps/web`; sem migração, sem worker, sem dependência nova.

- `app/api/_lib/campanhas-publicas.ts`: `identidadeDoPar(chave)` (origem, destino, rótulo) usada na lista e no detalhe; `proprias` por par
  (motor + histórico mesclados, sem as de "todos os parceiros").
- `app/(portal)/_lib/seo-textos.ts` (puro): `tituloSeo` (sufixo só se couber), `nomeCurtoPrograma`, `textosDoPar`, `parIndexavel`,
  `tituloCampanha`, `campanhasNoIndice`.
- `app/(portal)/_lib/links-materia.ts` (puro): regras de link a partir dos programas citados.
- `lib/agenda-slug.ts` (puro): `slugEvento(id, titulo, inicio)` e `idCurtoDoSlug(slug)`. Identificador que não é UUID continua como endereço.
  `publicGetAgenda` aceita o id completo ou o endereço legível: procura pelos 8 primeiros caracteres; se o título mudou, a página redireciona ao endereço atual.
- `app/(portal)/_lib/lista-vazia.ts`: `robotsDaListagem` lê o total da fonte; `unavailable` não vira noindex.
- `app/(portal)/llms.txt/route.ts`: texto dinâmico, mesma regra de bloqueio do robots.
- Páginas consomem esses módulos; JSON-LD sempre por `jsonLdString`.

Risco e volta atrás: tudo é leitura e apresentação; reverter o PR desfaz. O redirecionamento da agenda mantém o endereço antigo funcionando.
