---
status: complete
---

# Functional Spec: Redesenho completo

Nada muda em dados, rotas, permissões, textos legais, SEO (título, descrição, JSON-LD, canônico) nem em nomes de campos. Muda a apresentação. Todo `data-testid`, `id` de formulário e nome acessível usado nos testes continua valendo.

## R1. Portal: leitura
- **Busca** (`/busca`): campo e botão numa linha; resultados em lista (foto pequena à direita, editoria, título, resumo de uma linha, data), não em grade de cartões; programas encontrados numa linha com logo acima da lista; contagem com plural certo ("20 resultados para livelo", "1 resultado"). Sem termo: editorias como atalhos. Sem resultado: diz o que foi buscado e oferece as editorias e as mais lidas.
- **Listas** (`/noticias`, `/editoria/*`, `/analises`, `/entrevistas`, `/flash`, `/opiniao`): editorias numa faixa de uma linha que rola de lado; a primeira matéria em destaque; as outras em lista ou grade sem placa verde repetida no lugar de foto.
- **Em alta**: número, título, editoria e data numa linha por item.
- **Vazias e erros** (peça única): sem caixa verde-clara; título curto em serifa, uma frase e até duas ações. Vale para listas sem item, busca sem resultado, 404, erro, link de assinante inativo, podcast.
- **Evento**: quando, onde e fonte numa faixa só; ações ao lado; outros eventos na mesma linha da Agenda.
- **Institucionais** (sobre, política, correções, contato, privacidade, termos, publicidade): mesma coluna de leitura da matéria, com índice das partes quando houver cinco ou mais.

## R2. Portal: dados
- **Página do par** (`/indicadores/transferencias/[par]`): topo com os dois logos e o título; a abertura escura de uma linha das seções (bônus agora ou "Sem bônus", com a média, o maior e o intervalo típico); uma só faixa de números juntando 12 meses e desde 2022; gráfico das últimas campanhas em largura cheia; tabela do histórico; pedido de aviso numa coluna que não empurra o gráfico. A frase de resposta para o leitor e para o buscador continua no HTML.
- **Market Data** (`/indicadores`): abertura no padrão das seções; melhores pares e "podem voltar" em linhas, como em Transferências; sem cartão sozinho ocupando meia tela.
- **Cartões**: tabela em linhas (posição, logo, cartão, pontos por dólar, anuidade, renda mínima, conferência), com a observação embaixo; no celular, linha empilhada.
- **Milheiro**: uma linha por programa com valor, faixa e tendência; sem valor, "Sem citação nos últimos 7 dias" no lugar do traço.
- **Metodologia, programa, comparar e campanha**: alinhar títulos, faixas, listas e tabela ao padrão. Em Comparar no celular, a coluna do atributo não toma mais de 35% da largura.

## R3. Portal: pessoas, Pro e conta
- **Executivos**: busca e filtros no padrão das seções; empresas em lista de grupos (logo e nome da empresa, pessoas em linhas de duas ou três colunas), sem cartão com altura vazia; foto de 40 px; quem não tem foto mostra iniciais, nunca círculo vazio.
- **Executivo**: topo com foto, nome, cargo e empresa numa linha; trajetória em linha do tempo; notícias em lista; sem cartão para cada bloco.
- **Pro, Conteúdo Pro, Estudos, Fornecedores, Webinars**: produtos em lista com fio, não seis cartões; aviso "aberto por enquanto" discreto; vazias pela peça única.
- **Conta, entrar, cadastro, descadastro, The Loyal, assinante**: formulário e benefício lado a lado no computador, sem meia tela vazia.

## R4. Studio
- **Um estilo só**: hoje há duas famílias (`st-*` sobre fundo cinza e `lnk-*` sobre branco com título de 36 px). As duas passam a ter o mesmo título (28 px, peso 600), texto de apoio de uma linha, faixa de números com fio entre colunas, botões de raio 8 px na largura do texto, vazia compacta (até 96 px de altura) e quadro de tabela igual.
- **CRM**: oportunidades em faixa com as seis etapas lado a lado; cadastro de lead e de anunciante recolhido em "Registrar lead" e "Novo anunciante" quando há itens, aberto quando não há; listas antes dos formulários.
- **FinOps**: teto, consumo, projeção, matérias e custo por matéria numa faixa; uso do teto numa barra com marca do ponto do mês; gráfico diário de até 220 px, e uma linha de texto no lugar dele quando não há gasto; verbas em tabela.
- **Formulários longos** (mídia, SEO, matéria, agenda, fontes, campanha, webinar, planos): campos com largura do conteúdo esperado, grupos com título, áreas de texto de três linhas, caixas de seleção em colunas; barra de ação fixa nunca cobre campo.
- **Listas de cadastro** (fontes da Fábrica, entidades, pilotos, violações): uma linha por item, com as ações à direita e o detalhe recolhido.
- **Celular**: nenhuma rolagem lateral da página (hoje há em `/studio/piloto/importar`), caixa de seleção de 24 px dentro de alvo de 44 px, faixa de números em duas colunas, tabela que rola dentro do quadro e recebe foco.
- **Página não encontrada** do Studio dentro da moldura do Studio, não a do portal.

## R5. Versão
- `package.json` da raiz e de `apps/web` passam a 2.2.0. `CHANGELOG.md` na raiz descreve a versão em linguagem simples. Depois da mesclagem, a marca `v2.2.0` aponta para o commit publicado; a marca `v2.1.0` aponta para o commit que estava no ar antes (705e6657), para a volta.
- Um deploy só, do web. O worker não muda.

## Aceite
- axe (WCAG 2 A e AA, 2.2 AA) sem falha e sem rolagem lateral em 1440 e 390, claro e escuro, em todas as rotas do portal e do Studio.
- Tipos, lint e testes verdes; nenhum teste pulado. Teste que fixava aparência antiga muda junto, com o motivo.
- Conferência em produção depois do deploy, com as telas de R1 a R4 e a saúde do site.
