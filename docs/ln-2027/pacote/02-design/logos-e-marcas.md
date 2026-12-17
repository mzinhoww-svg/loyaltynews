# Logos reais de programas e marcas

Objetivo: mostrar os logos oficiais dos programas citados, de forma consistente, sem alterar as marcas e com a origem de cada arquivo registrada.

## 1. Onde buscar (em ordem de preferência)
1. Sala de imprensa ou brand kit oficial da empresa (páginas "Imprensa", "Press", "Brand", "Marca", "Kit de mídia").
2. Manual de marca oficial (PDF) publicado pela empresa.
3. Contato direto com a assessoria de imprensa da marca (a equipe editorial faz).

**Nunca:** redesenhar, vetorizar print, recortar de foto, usar banco de imagens, sites agregadores de logos, Wikipedia/Wikimedia ou arquivos de terceiros.

## 2. Formato e arquivo
- SVG sempre que existir; senão PNG transparente com pelo menos 2x o maior tamanho exibido (128 px de altura).
- Otimizar o SVG (SVGO) **sem** mudar forma, cor ou proporção. Remover scripts e metadados.
- Caminho: `/public/brands/<slug>/logo.svg` · variantes opcionais `logo-negativo.svg` (para fundo escuro, se o manual oferecer) e `logo-mono.svg` (só se o manual permitir monocromia).
- `<slug>` em minúsculas, sem acento, com hífen: `latam-pass`, `azul-fidelidade`.

## 3. Registro no Studio (módulo Marcas)
Campos obrigatórios: nome oficial · slug · URL exata de onde o arquivo foi baixado · data do download · quem baixou · variantes disponíveis · resumo das regras do manual (área de proteção, tamanho mínimo, cores permitidas) · status (`pendente`, `aprovado`, `retirado`).
Somente status `aprovado` aparece no site. Planilha de partida: `marcas-template.csv`.

## 4. Exibição
- Sempre dentro do **selo de logo** (`.ln-selo-logo`): quadrado de 40 px (cards, listas) ou 64 px (página do programa), raio 12 px, fundo **branco nos dois temas**, borda `--linha`, respiro de 15% da altura.
- Logo centralizado, `object-fit: contain`, sem distorcer.
- Sempre acompanhado do nome do programa em texto (ao lado ou abaixo). `alt="Logo [nome oficial]"`.
- Não aplicar filtro, sombra, opacidade, cor ou animação sobre o logo.
- Respeitar a área de proteção e o tamanho mínimo do manual; se o mínimo for maior que 40 px, usar o monograma no card e o logo só na página do programa.

## 5. Uso informativo
- O logo identifica o programa citado numa notícia, comparação ou calendário. Não sugere parceria, patrocínio ou endosso.
- Em conteúdo patrocinado, o logo do patrocinador aparece junto do selo "Patrocinado".
- A política de uso de marcas do site (página institucional) explica isso e dá um canal para pedidos de correção ou retirada. **Texto definido com o jurídico.**

## 6. Sem arquivo oficial
- Monograma neutro (`.ln-selo-logo.is-monograma`): até 2 iniciais em Plus Jakarta Sans 600, fundo `--rebaixo`, texto `--tinta-2`.
- Marca fica `pendente` no Studio e entra na lista de pendências da fase, com o link onde a equipe deve procurar.

## 7. Lista inicial
Cerca de 30 programas em: aéreas, bancos, coalizão, varejo e cashback, hotelaria, cartões. Exemplos: Livelo, Esfera, Smiles, LATAM Pass, Azul Fidelidade. **A lista final é definida pela equipe editorial**, e cada nome oficial é conferido no site da empresa (programas mudam de nome).
