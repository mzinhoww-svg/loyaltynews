# Filtros da agenda com eventos reais (17/12/2026)

## Por quê
O dono reprovou o filtro da /agenda no ar: com os 84 eventos reais, "Cidade" virou uma parede de ~60 botões e misturava
lugares com cidades (Pro Magno Centro de Eventos, Distrito Anhembi, RAI, Marina Bay Sands). "Modalidade" mostrava uma
opção só (Presencial). Ele pediu para decidir e publicar sem parar para aprovação.

## Objetivo / fora do escopo
- Objetivo: achar evento por onde, quando e assunto em poucos toques, no celular e no computador, sem resultado vazio.
- Fora: mudar o cadastro do Studio (o local continua texto livre), busca por texto na agenda.
- Anti-objetivo: classificar por palpite (evento sem país/cidade segue só em "Todos").

## Abordagens consideradas
1. Só esconder a cidade e deixar mês/segmento: simples, mas perde a pergunta "tem evento em São Paulo?".
2. **Escolhida**: Onde (Brasil/Exterior) + Quando (mês) + Segmento em chips com contagem; Cidade numa lista de seleção
   agrupada por país (Brasil primeiro); grupo com uma opção só some. Cobre as perguntas reais com 3 linhas de chips.
3. Busca de cidade com autocompletar: mais JS e não funciona sem JavaScript; a lista nativa já resolve 57 cidades.

## Decisões (minhas)
- País = último trecho do local quando é país conhecido, ou Brasil quando há UF; cidade = trecho antes do país/UF.
  Cidade-estado (Singapura) vira a própria cidade; Baha Mar → Nassau.
- Contagem de cada opção já considera os outros filtros; opção com 0 some (exceto a ativa). "Todos" sem número.
- Lista de cidades: formulário GET (funciona sem JS) que aplica ao trocar a opção.

## Revisão dos outros filtros com muitas opções
Executivos (10 segmentos), editorias (10), Market Data (origens com logo, ~10, já rolam numa linha) e programas/
campanhas (listas de seleção) ficam como estão: nenhum passa de uma linha no celular nem mistura tipos de opção.

## Plano / execução
Feito numa tarefa só (agenda-filtros.ts, agenda/page.tsx, SelectFiltro.tsx, Filtros.tsx esconde grupo de uma opção,
testes em lib/agenda-filtros.test.ts). Trabalho pequeno e acoplado: sem agentes paralelos.
