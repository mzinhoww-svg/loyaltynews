---
status: complete
---
# Especificação funcional

## Auditoria de partida (22/12/2026, site em 714ab4b)

| Área | Estado | Achado |
|---|---|---|
| Rastreio (robots, bots de busca e de IA) | ok | todos recebem 200; dois sitemaps declarados |
| Redirecionamentos | falha parcial | `http://www` (porta 80) não responde: é da hospedagem |
| Soft-404 | ok | endereço inventado devolve 404 |
| Canonical, H1 único, alt | ok | nas 55 páginas da amostra |
| Títulos | falha | 877 campanhas com 230 títulos distintos; matérias com 78 a 85 caracteres; páginas-mãe genéricas ("Agenda", "Análises") |
| Páginas de transferência | falha | cerca de 30 dos 50 pares com o nome errado ("todos os parceiros") e fora do sitemap |
| Links internos | falha | nenhum link no corpo das matérias |
| Listas vazias | falha | /em-alta, /flash, /entrevistas e /opiniao vazias, indexáveis e no sitemap |
| Agenda | falha parcial | endereço é um código, sem o nome do evento |
| llms.txt | ausente | |
| Dados do Search Console | sem acesso | posições, cliques e cobertura não medidos |

## Comportamentos

1. **Nome do par.** Origem, destino e rótulo saem da chave do par, nunca da foto gravada. `livelo-smiles` é "Livelo → Smiles" na API, no título, no H1 e nos cartões.
2. **Página do par.** Título "Transferir pontos Livelo para Smiles: bônus e histórico"; parágrafo de abertura que responde se há bônus agora, qual a média
   e quando houve o último; bloco de perguntas com respostas tiradas só dos números da página; BreadcrumbList. Valor ausente = a frase some.
3. **Índice dos pares.** Entram no sitemap os pares com 3 ou mais campanhas próprias e os de "todos os parceiros". Os demais repetem o histórico geral:
   `noindex, follow`, fora do sitemap.
4. **Campanhas.** Título e descrição com mês e ano; link para a página do par. Encerradas continuam indexáveis e no sitemap.
   A alternativa (só a mais recente de cada combinação no índice) fica pronta e desligada (`LN_SEO_CAMPANHAS_REPETIDAS=noindex`).
5. **Matérias.** A primeira menção de até 4 programas da base vira link para a página do programa; regra do Studio vence; nunca em título ou citação.
   O sufixo " | Loyalty News" sai do `<title>` quando o total passa de 65 caracteres.
6. **Páginas-mãe.** Títulos com o termo que se busca; o H1 visível continua o mesmo.
7. **Listas vazias.** `noindex, follow` e fora do sitemap com zero itens; voltam sozinhas com o primeiro. API fora do ar não tira do índice.
8. **Agenda.** Endereço `/agenda/<nome>-<ano>-<8 do código>`; o antigo redireciona (308) e o `.ics` aceita os dois. Título com ano e cidade.
9. **Filtros.** `/executivos?…`, `/agenda?…`, `/em-alta?janela=` e `/indicadores/transferencias?…` ficam `noindex, follow`; a paginação `?page=` continua como está.
10. **/llms.txt** gerado do site: seções, programas, pares e páginas institucionais. Segue o bloqueio de indexação do ambiente.
11. **Organização.** Dados estruturados com logo e o LinkedIn oficial mesmo sem SEO publicado no Studio.
12. **Programas.** Tabela-resumo com os fatos já conferidos da ficha.

## Fora do escopo (e por quê)

- Compra de links, guest posts pagos, PBN, cliques falsos, contas falsas no Reddit, site "neutro" que se elege o melhor, indexadores por robô,
  imagem espelhada, troca de data sem mudança real: pagos ou enganosos, contra as políticas do Google.
- Seções de negócio local e de loja/Amazon: não se aplicam.
- Ritmo da fábrica (cerca de 12 matérias por dia): o playbook trata mais de uma por dia como risco; o teto foi retirado pelo proprietário. Fica como decisão dele.
- Rotinas com dados do Search Console: dependem de o proprietário conectar a conta.
