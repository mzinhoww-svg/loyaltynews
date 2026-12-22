---
status: complete
---

# Functional Spec: SEO completo

Cada requisito traz o comportamento e a prova. "Conteúdo" quer dizer `<main>`, sem menu e rodapé.

## R1. Medição

- Propriedade `https://www.loyaltynews.com.br/` verificada no Search Console por arquivo HTML, com `sitemap.xml` e `news-sitemap.xml` enviados.
- Bing Webmaster: importar do Search Console. Exige autorização do dono na tela da Microsoft.
- Linha de base em 28 dias: páginas indexadas, impressões, cliques, consultas e Core Web Vitals.
- Prova: as duas telas mostram os sitemaps como lidos, sem erro.

## R2. Velocidade

- Tempo total do HTML: mediana até 800 ms e p95 até 1.500 ms em campanhas, pares, programas, home e `/noticias`.
- Dado compartilhado entre visitantes tem até 60 s de atraso em página visitada. Na primeira visita depois de um período parado, até 10 minutos. Lista com pessoas nunca passa de 60 s. Página com dado de pessoa ou de conta nunca entra em cache compartilhado.
- Campanha vencida não aparece como ativa por causa do cache: o status é calculado na hora de mostrar.
- Se a leitura do banco falhar, serve-se o último dado bom por até 10 minutos. Falha não é guardada.
- CLS até 0,10 e LCP até 2,5 s no celular.

## R3. Links internos

- Toda matéria, campanha e programa do sitemap recebe ao menos 3 links vindos do conteúdo de outras páginas. Evento recebe ao menos 2.
- Matéria mostra até 6 relacionadas: 3 por relevância e 3 pela posição no acervo, que garantem o mínimo para todas. Por relevância, primeiro as que citam o mesmo programa, depois as de mesma tag, depois as da editoria. Dentro de cada grupo, as com menos links recebidos têm preferência.
- Matéria mostra a anterior e a próxima da mesma editoria. Isso garante caminho para o acervo antigo.
- Campanha mostra as irmãs da mesma combinação e as vigentes do mesmo programa. Programa mostra matérias, campanhas e pares dele. Evento mostra os próximos eventos e as matérias relacionadas.
- Nunca se mostra bloco vazio, link repetido, link para a própria página ou para página fora do índice.

## R4. Títulos e descrições

- `<title>` até 65 letras e único no site. O `h1` publicado não muda.
- Título longo de matéria ou evento só é abreviado quando nenhum dado se perde ("até 24 de dezembro" vira "até 24/12"). Se nem assim couber, sai inteiro, e o verificador registra aviso, não erro. Cortar a manchete foi testado em 257 títulos reais e tirou condição, prazo ou número de mais de 30.
- Descrição entre 70 e 160 letras: as frases inteiras que cabem; se nem a primeira couber, o começo dela com reticências.
- Os 2 títulos repetidos de campanhas (Esfera e Azul, dez/2026) passam a incluir o que os distingue.

## R5. Dados estruturados

- Matéria: `author` continua sendo a organização "Redação Loyalty News" e ganha `url` para a página da redação. Não se cria pessoa fictícia.
- Indicadores: `BreadcrumbList` e `Dataset`, este só onde há série pública e fonte declarada.
- Listas (`/noticias`, agenda, análises, executivos): `CollectionPage` com `ItemList`. Institucionais: `AboutPage` ou `WebPage`.
- O que está marcado sempre está visível na página.
- Prova: JSON válido em 100% e amostra de cada tipo sem erro no teste de resultados avançados do Google.

## R6. Imagens

- Toda imagem de conteúdo reserva espaço antes de carregar.
- Campanha, evento, par, programa e indicador têm imagem de compartilhamento própria, 1200 por 630, com nome e número principal. Falha ao gerar devolve a imagem padrão.
- A foto principal da matéria carrega com prioridade alta; as demais, sob demanda.

## R7. Índice e sitemap

- `lastmod` em eventos, indicadores de programa, editorias, home e listas, sempre com a data real da última mudança. Sem data confiável, o campo fica de fora.
- `/executivos/*` (263 páginas ligadas, indexáveis e fora do sitemap): só perfis completos (nome, cargo atual já confirmado, empresa e fonte; em 22/12 eram 20 de 1.233) ficam no índice e entram no sitemap. Os demais recebem `noindex, follow` e continuam abertos ao leitor.
- Os 52 links para pares fora do sitemap continuam, com `noindex, follow`.
- Prova: nenhuma página do sitemap com noindex, redirecionamento, canônica diferente ou erro.

## R8. Vigia

- O verificador roda todo dia sobre produção (`.github/workflows/vigia-seo.yml`), no próprio agendamento e depois de cada execução do monitor de produção, porque o GitHub descarta agendamentos, e abre a issue "Alerta de SEO". No CI rodam os testes das regras e o teste do sitemap contra as páginas: o portal de teste tem sitemap vazio.
- O tempo de resposta fica fora da vigia diária, porque é lido de outro país; é medido depois de cada publicação.
- Falha com código de saída diferente de zero quando R2 a R7 são violados. Lista a página, a regra e o valor.
- Tolera falha isolada de rede: só acusa após 3 tentativas. Limite de 4 pedidos por vez, para não pesar no site.

## R9. Conteúdo guiado por dados

- Depois de 28 dias de Search Console: páginas entre a 5ª e a 20ª posição recebem revisão de título, abertura e links; consultas sem página viram pauta quando há fonte e utilidade para o leitor; páginas sem impressão em 90 dias são melhoradas, unificadas ou retiradas do índice.
- Risco acompanhado: a política do Google contra conteúdo em escala vale para qualquer método de produção e olha o valor acrescentado. Se menos de 70% das matérias enviadas estiverem indexadas após 60 dias, o caso vai ao dono com dados, antes de qualquer mudança de ritmo.

## Decisões

Em 22/12/2026 o dono pediu a execução de todas as fases sem novas consultas.

1. Perfis de executivos no índice: só os completos. É reversível por `LN_SEO_EXECUTIVOS`.
2. Bing Webmaster: exige o dono na tela de autorização da Microsoft. Fica fora da execução automática.
3. `http://www` na porta 80 não responde. A correção é na hospedagem.
