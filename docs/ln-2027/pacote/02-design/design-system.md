# Design system LN 2027: formato Mongarde com as cores da LN

As funções novas da LN seguem o **formato** do estilo Mongarde (já aplicado nos dashboards do Studio) com as **cores** da LN. Estilo de Matheus Mongarde (ZapFlow OS), licença MIT. Referência visual em `05-referencias/estilo-mongarde/`.

> **Regra zero:** os arquivos do estilo e os tokens que já estão no código dos dashboards são a fonte da verdade. Este documento descreve a intenção; o código existente manda nos valores.

---

## 1. Princípios

1. **Cor é informação.** Base neutra (branco, cinzas, tinta escura). Cor só para ação (verde-petróleo LN), estado (verde, laranja, vermelho, azul) e acento de medidor (progresso, "agora", pico).
2. **Número primeiro.** O dado grande, com o contexto pequeno e cinza ao lado: "R$ 42 mil" + "18 títulos"; "12 programas" + "mudaram neste mês".
3. **Uma ação principal por tela**, em pílula, na cor de ação.
4. **Respiro generoso.** Grade de 8 px, vãos de 12 a 16 px entre cartões, coluna central de até 1280 px.
5. **Linha antes de cartão.** Conjuntos de itens iguais são listas separadas por uma linha; cartão só para um bloco isolado. Cartão parado não tem sombra: sombra só no que flutua (menu, janela, aviso). Nada de neon, brilho ou degradê decorativo. (Decisão do dono, 23/12/2026.)
6. **Dado sempre com origem.** Todo dado factual mostra "Atualizado em [data]" e a fonte.
7. **Transparência comercial visível.** Patrocinado e afiliado sempre sinalizados, com o mesmo selo em todo o site.

---

## 2. Tokens

### 2.1 Cores (camada `data-estilo="ln"`, arquivo `packages/ui/src/styles/estilo-ln.css`)

| Papel | Token | Claro | Escuro | Onde usar |
| --- | --- | --- | --- | --- |
| Ação | `--acao` | #153C3C | #7FD1C7 | Botão principal, aba ativa do segmentado, item ativo do menu lateral |
| Ação hover | `--acao-hover` | #1E4F4F | #A7E3DB | Hover/pressionado da ação |
| Ação suave | `--acao-suave` | #E7EFEE | #16302E | Chip ativo suave, linha selecionada, fundo de item escolhido |
| Texto sobre ação | `--acao-texto` | #FFFFFF | #111215 | Texto e ícone dentro do botão de ação |
| Marca | `--ln-marca` | #153C3C | #7FD1C7 | Logo LN, links de destaque |
| Foco | `--ln-foco` | #2E6B66 | #7FD1C7 | Contorno de foco do teclado (2 px, offset 2 px); nunca em texto, que usa `--acao` |
| Acento | `--ci-acento` | #B8862B | #E2B65A | Só em medidores: progresso, "agora", pico (substitua pelo acento dos dashboards, se houver) |
| Acento claro | `--ci-acento-claro` | #F1DDB0 | #5A4520 | Ponta clara de gradiente do medidor |
| Destaque em texto | `--ln-destaque-texto` | #774F0E | #E2B65A | Raro: número-chave que precisa de destaque sem ser ação |
| Fundo | `--fundo` | #FFFFFF | (do estilo) | Fundo da página |
| Neutros | `--superficie`, `--rebaixo`, `--hover`, `--linha`, `--linha-forte`, `--tinta-1/2/3` | do estilo | do estilo | Cartões, áreas rebaixadas, bordas, textos |
| Estados | `--ok`, `--alerta`, `--erro`, `--info` e `*-suave` | do estilo | do estilo | Selos de estado, mensagens. Sempre com texto |
| Pastéis | `--pastel-*` | do estilo | do estilo | Selos "Patrocinado" (sol), "Afiliado" (lilás), "Estimativa" (azul). Poucos por tela |

**Contrastes verificados:** branco sobre #153C3C 12,0:1 · #153C3C sobre #E7EFEE 10,3:1 · #111215 sobre #7FD1C7 10,6:1 · #B8862B (medidor) sobre branco 3,2:1, só para gráfico · #774F0E sobre branco 7,2:1. O teste `contraste-ln.test.ts` cobra 7:1 no texto e 3:1 em ícone, borda e medidor. Refaça a conta se trocar algum valor.

### 2.2 Tipografia

- Família: **Plus Jakarta Sans** (variável) em toda a interface, na linha fina e no corpo das matérias (`--fonte-ln`). **Source Serif 4** (variável) só nos títulos do portal (`--fonte-titulo`), nunca em texto corrido, botões, números ou no Studio (decisão do dono, 23/12/2026). Código de verdade (JSON, config) em IBM Plex Mono.
- Números: sempre `font-variant-numeric: tabular-nums` (classe `.num` do estilo).

| Uso | Tamanho | Peso | Espaçamento | Altura de linha |
| --- | --- | --- | --- | --- |
| Título de tela no portal (`.pt-pagehead h1`, serifa) | 32–36 px desktop · 28 px celular | 650 | −0,01em | 1,15 |
| Título de tela no Studio (`.lnk-titulo-tela`) | 28–40 px | 400 | −0,02em | 1,1 |
| Título de matéria (`.pt-article h1`, serifa) | 32–46 px | 650 | −0,02em | 1,1 |
| Número grande de indicador | 32–44 px | 400 | −0,02em | 1 |
| Título de seção/painel no portal (serifa) | 20–24 px | 600 (700 nas seções de notícia) | −0,01em | 1,25 |
| Título de item de dados (programa, campanha) | 17 px | 600 | 0 | 1,3 |
| Título de notícia (serifa) | 19–20 px · principal da seção 26 px · manchete até 52 px | 600 (manchete 700) | −0,01em | 1,25 (manchete 1,06) |
| Texto corrido (artigo) | 18 px desktop · 16 px celular | 400 | 0 | 1,6 |
| Texto de interface | 14–15 px | 400–500 | 0 | 1,45 |
| Rótulo, legenda, contexto | 12–13 px | 500 | 0 | 1,4 |
| Cabeçalho de tabela | 12 px, maiúsculas | 600 | 0,06em | 1,3 |

### 2.3 Espaço, forma e camadas

- Espaçamentos: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64.
- Raios: controles `--raio-controle` 8 px · cartões `--raio-card` 12 px (16 px nos grandes, `--raio-painel`) · pílulas `--raio-pilula` 999 px · selo de logo 8 px.
- Sombras: `--sombra-card` vazia (cartão parado usa borda) · `--sombra-elevada` em menus e popovers · `--sombra-flutuante` em janelas e gavetas.
- Larguras: coluna de dados até 1280 px · coluna de leitura até 720 px · menu lateral 274 px (aberto) e trilho recolhido.
- Pontos de quebra: 360 (base), 768, 1024, 1280, 1440.

### 2.4 Movimento

- Controles (hover, pressionar, abrir menu): 120–200 ms, `ease-out`.
- Medidores e barras: ~700 ms, `cubic-bezier(0.2, 0.8, 0.2, 1)`.
- Entrada animada da casca: só no primeiro carregamento (classe `.entra` por 1,5 s).
- `prefers-reduced-motion`: desliga tudo (já no `estilo-ln.css`).

### 2.5 Ícones

- Lucide (`lucide-react`), traço 1,75–2 px, tamanhos 14 (abas, chips), 16 (botões), 18–20 (cabeçalho de painel, menu), 24 (vazios), 40 (vazio grande).
- Em cabeçalho de painel e indicador: dentro de um círculo neutro (`--rebaixo`) de 36–40 px.
- Nunca emoji nem caractere no lugar de ícone. Ícone sozinho precisa de `aria-label`.
- Mapa sugerido: programas `Award` · campanhas `CalendarClock` · agenda `CalendarDays` · newsletter `Mail` · conta `UserRound` · alertas `BellRing` · comparar `Columns3` · fonte `Link2` · atualizado `History` · previsão `TrendingUp` · patrocinado `Megaphone` · marcas `BadgeCheck` · Studio `LayoutDashboard`.

---

## 3. Componentes

Para cada componente: anatomia, variações, estados e regras. Todos com versão clara e escura.

### 3.1 Casca logada (Studio, Conta LN, LN Pro)
- **Anatomia:** `.app-shell` > `.sidebar` (marca LN, grupos de navegação, contadores à direita, rodapé com usuário) + `.main-area` > `header.moldura` (título grande, data em chip, botões redondos, ação principal) + `.miolo`.
- **Variações:** menu aberto · recolhido (`.sidebar-mini`, só ícones e ponto de aviso) · gaveta no celular (`.menu-aberto` + `.menu-fundo`).
- **Regras:** item ativo é um bloco inteiro na cor de ação. Contadores só quando há algo a fazer. Botão de tema claro/escuro na barra de cima (`.topbar-theme-pill`).

### 3.2 Cabeçalho público
- **Anatomia:** logo LN · menu Notícias (10 editorias) · Programas · Campanhas · Agenda · Market Data (enquanto existir) · Entrevistas · The Loyal · busca (ícone que abre campo) · Entrar/avatar.
- **Celular:** logo + busca + botão de menu que abre gaveta com tudo.
- **Regras:** fixo ao rolar só no celular, com altura reduzida. Item da seção atual marcado com `aria-current="page"`.

### 3.3 Indicador (KPI)
- `.k-kpi` com ícone em círculo, rótulo, número grande, contexto pequeno. Variação com seta (`.bento-card`) quando leva a outra tela.
- Estados: carregando (skeleton do número), sem dado ("—" + "Ainda sem dados"), erro (texto + "Tentar de novo").

### 3.4 Painel
- `.k-painel` com cabeçalho (ícone em círculo, título, subtítulo, ações à direita) e corpo (lista, tabela ou formulário).

### 3.5 Card de programa
- **Forma:** uma linha por programa, separada por borda (nome à esquerda, fatos no meio, "Comparar" à direita); no celular os fatos descem para baixo do nome.
- **Anatomia:** selo de logo (40 px) · nome · tipo (texto pequeno) · 2 a 3 fatos curtos (ex.: "Clube: sim", "Transfere para 4 aéreas") · campanhas ativas (número, se > 0) · caixa "Comparar".
- **Estados:** padrão · hover (fundo `--hover`) · selecionado para comparar (fundo `--acao-suave`, faixa de 3 px em `--acao` à esquerda e caixa marcada) · desabilitado ao atingir 4 selecionados (com dica "Máximo de 4 programas").

### 3.6 Selo de logo
- Ver `logos-e-marcas.md`. Classe `.ln-selo-logo` (40 px) e `.is-grande` (64 px), fundo branco nos dois temas, borda `--linha`, raio 8 px. Monograma `.is-monograma` quando não há arquivo aprovado.

### 3.7 Tabela comparativa
- Primeira coluna (atributo) fixa ao rolar na horizontal; cabeçalho de colunas com selo de logo + nome + botão remover.
- Linhas agrupadas por seção (Visão geral, Clube, Acúmulo, Resgate, Parceiros, Validade, Fontes).
- Célula sem dado: "Não informado" em `--tinta-3`, nunca vazio.
- Diferenças destacadas opcionalmente (toggle "Mostrar só diferenças").
- Celular: abas por programa ou rolagem horizontal com sombra indicando que há mais conteúdo.

### 3.8 Item de campanha
- **Anatomia:** bloco de data (dia grande, mês e dia da semana pequenos) · selo de logo (origem → destino, quando houver) · título · bônus ("até 80%") · condições em uma linha · status (`.ln-status`) · prazo ("termina em 2 dias") · selo "Patrocinado" se for o caso.
- **Variações:** lista (padrão), compacto (home e página de programa), célula de calendário mensal (`.cal-*` do estilo, só ponto + nome curto).

### 3.9 Medidor de previsão
- Medidor do estilo (vidro) com o acento, mostrando "dias desde a última campanha" contra o intervalo mediano. Texto: "Próxima janela provável: 10 a 20/jan" + selo "Estimativa" + "Baseado em N campanhas desde [mês/ano]". Só aparece com 3 ou mais ocorrências.

### 3.10 Abas segmentadas, chips e filtros
- Abas: `.segmentado`, ícone 14 px + rótulo + contagem entre parênteses. Ativa na cor de ação.
- Chips: `.chip` e `.chip.active`; vários selecionáveis; botão "Limpar filtros" quando houver algum ativo.
- Filtros no celular: botão "Filtros (n)" que abre gaveta inferior com os chips e botão "Ver resultados".

### 3.11 Selos
- `.ln-selo.is-patrocinado`, `.is-afiliado`, `.is-estimativa`, `.is-atualizado`. Sempre com texto. Texto exato em `microcopy.md`.

### 3.12 Bloco de newsletter
- Versão consumidor (The Loyal) e profissional (The Loyal Pro), com o que a pessoa recebe e a frequência. Campo de e-mail + botão de ação + link "Ver uma edição". Estado de sucesso inline.

### 3.13 Formulário em etapas
- Indicador de progresso (etapa X de N), uma pergunta principal por etapa, botões "Voltar" e "Continuar", validação no blur, mensagem de erro abaixo do campo.

### 3.14 Estados vazio, carregando e erro
- Vazio: `.k-vazio` com ícone 40 px, uma frase e, se fizer sentido, uma ação.
- Carregando: skeleton com a forma do conteúdo final, nunca spinner solto em página inteira.
- Erro: frase em português claro + "Tentar de novo". Nunca código de erro cru para o leitor.

### 3.15 Feedback
- Aviso flutuante (`.aviso-flutuante`) para confirmações curtas ("Programa adicionado aos favoritos"), 4 s, com "Desfazer" quando possível.
- Janela (`.pn-modal`) só para ações destrutivas ou que exigem decisão.
- Gaveta (`.gaveta-direita`) para detalhes e edição rápida no Studio.

### 3.16 Seções de dados (Campanhas, Campanhas Pro, Programas, Transferências e Agenda)
- **Ordem única:** topo (título à esquerda, data e selos à direita), abertura, controles, gráfico quando houver, lista. Peças em `app/(portal)/_components/secao/Secao.tsx`, estilo em `secoes-ln.css`.
- **Controles:** a escolha principal em abas (cada aba é um link, com a contagem) e os campos num formulário GET com um só botão "Aplicar". No celular os campos ficam em "Filtros (n)". Funciona sem JavaScript.
- **Linha:** logos (128 px), texto, gráfico (280 px) e número (104 px), nas mesmas colunas em Campanhas e Transferências. Sem cartão por item.
- **Gráficos em CSS, sem biblioteca:** colunas por mês (cada coluna abre o mês), linha do tempo da campanha (janela de 30 dias, com hoje marcado; sem fim informado a barra se apaga) e ritmo do par (o traço é o intervalo típico; a parte hachurada passou dele). O número está sempre escrito.
- **Abertura:** uma linha escura e baixa (cerca de 100 px no computador): à esquerda a resposta da página (o maior bônus no ar, o próximo evento, quantos programas), ao lado os números de apoio em colunas com fio entre elas. Números em serifa, rótulos em 13 px. Peça `Abertura` em `Secao.tsx`, estilo em `destaque-ln.css`.
- **Movimento:** até 360 ms, só `transform` e `opacity`, entrada das barras e passagem da aba ativa entre páginas (`@view-transition`). Nada com `prefers-reduced-motion`.

### 3.17 Painel do mercado (capa)
- **Lugar:** colado ao menu, antes da manchete, com a cor até as bordas da janela. Cerca de 105 px de altura no computador e 95 px no celular.
- **Conteúdo:** uma linha com cinco colunas, uma por seção (Transferências, Campanhas, Programas, Agenda, Campanhas Pro). Cada coluna é um link com rótulo, um número em serifa e uma linha de apoio. No celular a linha rola de lado. Só dado publicado; sem dado, a coluna some.
- **Cor:** a única faixa escura da capa. Dourado só na distância do bônus para a média.
- **Manchete:** com foto, texto e foto na mesma altura; sem foto, só o texto em largura cheia, sem placa no lugar.
- **Últimas:** três com foto e as outras em lista de títulos.

---

### 3.18 Listas, vazias e formulários do portal (2.2.0)
- Lista em linhas separadas por um fio de 1 px, sem cartão nem sombra: título em serifa, apoio em Jakarta e miniatura à direita. Folhas: `leitura-ln.css`, `dados-ln.css` e `pessoas-ln.css`, carregadas por último em `app/(portal)/layout.tsx`.
- Tela vazia (`vazias-ln.css`): título, uma frase e até dois caminhos de saída, alinhados à esquerda, sem ilustração nem altura mínima.
- Formulário curto ao lado do texto no computador e abaixo dele no celular, com campo e botão de 44 px.

### 3.19 Studio num estilo só (2.2.0)
- `app/studio/oficina.css` é a última folha do Studio e cobre as três famílias de peças (`st-*`, `lnk-*`, `lx-*`) com as mesmas medidas.
- Títulos em Jakarta (a serifa é só do portal), números numa faixa única, tabela com texto de 14 px, 8 px de respiro e cabeçalho de 12 px.
- Cadastro secundário fica recolhido (`.st-recolhe`) e abre sozinho quando a lista está vazia ou quando o envio é recusado.
- O tema escuro do Studio é `data-studio-tema='dark'` no `<html>`; o do portal é `data-theme='dark'`. Um não muda o outro.

## 4. Telas e layout

Ver `wireframes.md` para o esqueleto de cada tela em desktop e celular.
