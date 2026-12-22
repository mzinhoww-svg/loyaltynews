---
status: complete
---

# Architecture: SEO completo

Documento único. Não há tabela nova, dependência nova nem gasto novo. Caminhos relativos a `apps/web`; `P` é `app/(portal)`.

## 1. Cache de leitura (R2)

O primeiro byte sai em cerca de 140 ms e o corpo termina entre 1,3 e 2,7 s: o tempo está na leitura de dados, não na rede. A borda responde `DYNAMIC` e não guarda HTML, por isso a solução fica no servidor.

`lib/cache-leitura.ts`:

    comCache<T>(chave: string, ler: () => Promise<T | null>, o?: { ttlMs?: number; velhoMs?: number; agora?: () => number }): Promise<T | null>

- Mapa em memória do processo, com no máximo 500 chaves (sai a usada há mais tempo).
- Até `ttlMs` (60 s): devolve o guardado. Até `velhoMs` (10 min): devolve o guardado e atualiza em segundo plano. Depois disso: espera a leitura.
- Pedidos simultâneos da mesma chave compartilham uma única leitura. `null` e exceção não são guardados.
- Usado no gerador do `sitemap.xml` (6 s hoje), em `lerListaProgramas`, `lerListaCampanhas`, `lerDetalheCampanha`, lista e detalhe de pares. Nunca em função que receba sessão, cookie ou conta.
- O web tem 1024 MB e já caiu por memória: medir a memória antes e depois. Desliga por `LN_CACHE_LEITURA=off`.
- Status de campanha é recalculado pelas datas depois de sair do cache.

Antes de aplicar, medir cada leitura para confirmar qual domina. Se a lentidão for de processamento e não de banco, o alvo passa a ser o cálculo.

## 2. Relacionadas (R3)

O mínimo de links vem de um anel (`P/_lib/anel.ts`): cada coleção é ordenada e cada página aponta para as seguintes, dando a volta. A relevância entra por cima, em `P/_lib/relacionadas.ts`; a leitura leve do acervo fica em `P/_lib/acervo.ts`.

Desenho original, mantido na pontuação:

    escolherRelacionadas(atual, candidatas, recebidos: Map<string, number>, limite = 6)

Pontuação: programa em comum 4, tag em comum 2, mesma editoria 1. Desempate: menos links recebidos, depois mais recente. `recebidos` vem do mesmo cálculo aplicado ao acervo, guardado por 10 minutos com `comCache`. O acervo é lido em lotes de campos leves (slug, título, tags, editoria, data), nunca com o corpo.

`vizinhas(atual, lista)` devolve anterior e próxima da editoria por data e slug. `getRelated` em `P/_lib/api-source.ts` passa a usar as duas; se a leitura leve falhar, vale a regra atual.

## 3. Textos (R4)

`P/_lib/corte-texto.ts`: `tituloCurtoMateria(titulo)` aplica abreviações sem perda, uma a uma, até caber em 65; se não couber, devolve o original. `descricaoSeo(texto, complemento)` fecha na última frase até 160 ou corta em palavra com reticências. `tituloCampanha` compara com a lista de campanhas e, na repetição, mostra o dia de início.

## 4. Dados estruturados (R5)

`P/_lib/seo.ts` ganha `colecaoLd`, `datasetLd` e `AUTOR_LD` (organização com `url` da página da redação). Saída sempre por `jsonLdString`.

## 5. Imagens (R6)

`app/og/[tipo]/[slug]/route.tsx`, no molde de `app/og/noticia/[slug]`, com `tipo` em lista fechada: campanha, evento, par, programa, indicador. Tipo ou slug inválido devolve 404; erro de geração redireciona para `/og/padrao.png`. Cache público de um dia. As molduras de foto usam `aspect-ratio` no CSS e `width`/`height` no HTML. A causa do CLS da matéria e da home é medida antes de mexer.

## 6. Sitemap (R7)

Data de lista é a maior data dos itens dela. Data de evento e de indicador vem do registro de origem. `completo(perfil)` em `lib/executivos-indice.ts` decide robots e sitemap pela mesma função, atrás de `LN_SEO_EXECUTIVOS=todos|completos|nenhum`, padrão `completos`; `todos` volta ao estado anterior.

## 7. Vigia (R8)

`infra/scripts/verificar-seo.mjs --base <url> [--amostra N]`, sem dependências. Lê o sitemap, baixa as páginas e aplica regras puras de `infra/scripts/seo-regras.mjs`, testadas com HTML de exemplo. Produção é lida inteira, uma vez por dia, por `.github/workflows/vigia-seo.yml`.

## Testes

- Vitest: cache (validade, dado velho, leitura única, falha não guardada, limite), relacionadas (ordem, sem repetição, sem a própria), textos (limites, número preservado), regras do verificador.
- Playwright: um caso por tipo de página para robots, JSON-LD, relacionadas e imagem.
- Produção: rodar o verificador antes e depois de cada fase e guardar os dois resultados.

## Publicação e volta

Um PR por fase. Antes de publicar, avisar a thread de auditoria. O worker não é tocado. Se a saúde ou o verificador piorar, volta-se a fase por env ou pela versão anterior.
