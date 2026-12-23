# Checklist de UX, UI, acessibilidade e desempenho

Use em **toda** tela antes de abrir o PR. Cole o checklist preenchido na descrição do PR.

## Visual (formato Mongarde + cores LN)
- [ ] Usa só tokens (`var(--…)`), nenhuma cor solta no código.
- [ ] Uma ação principal por tela, em pílula, na cor `--acao`.
- [ ] Cartões com raio 12 px (16 px nos grandes), controles 8 px, chips em pílula; itens repetidos em lista com linha, não em cartão.
- [ ] Títulos do portal em Source Serif 4, peso 600 a 700; interface, corpo, botões e números em Plus Jakarta Sans (no Studio, tudo em Jakarta); números com `tabular-nums`.
- [ ] Ícones Lucide, nenhum emoji; ícone sozinho tem `aria-label`.
- [ ] Acento (`--ci-acento`) só em progresso, "agora" e pico.
- [ ] Comparada lado a lado com uma tela de referência do estilo (print no PR).
- [ ] Testada no tema claro e no escuro (prints dos dois).

## Layout e responsividade
- [ ] Funciona em 360, 768, 1024 e 1440 px (prints).
- [ ] Nada corta ou estoura horizontalmente no celular, exceto tabela com rolagem intencional e indicada.
- [ ] Alvos de toque de pelo menos 44 × 44 px.
- [ ] Coluna de dados até 1280 px; texto corrido até 720 px.

## Estados
- [ ] Vazio, com frase de `microcopy.md` e ação quando fizer sentido.
- [ ] Carregando, com skeleton no formato do conteúdo.
- [ ] Erro, com "Tentar de novo".
- [ ] Sucesso/confirmação (aviso flutuante) onde há ação do usuário.

## Acessibilidade (WCAG 2.2 AA)
- [ ] HTML semântico: um `h1` por página, hierarquia de títulos, `nav`, `main`, `button` para ações e `a` para navegação.
- [ ] Navegação completa por teclado; ordem de foco lógica; foco visível (`--ln-foco`).
- [ ] Janelas e gavetas prendem o foco e fecham com Esc; o foco volta ao gatilho.
- [ ] Contraste: texto 4,5:1, texto grande e ícones 3:1, nos dois temas.
- [ ] Nenhum estado só por cor (status, selos, gráficos têm texto).
- [ ] Imagens com `alt`; logos com `alt="Logo [nome]"`; decorativas com `alt=""`.
- [ ] Campos com `label`, erros ligados por `aria-describedby`, `aria-invalid` quando inválido.
- [ ] Tabelas com `th` e `scope`; tabela comparativa com cabeçalhos de linha.
- [ ] `aria-live="polite"` em contagens que mudam com filtro e em avisos flutuantes.
- [ ] `prefers-reduced-motion` respeitado.
- [ ] Teste com axe (zero violações sérias ou críticas) e passada manual de teclado.

## Desempenho (orçamento por página principal)
- [ ] LCP < 2,5 s, CLS < 0,1, INP < 200 ms (mobile, Lighthouse e dados de campo quando houver).
- [ ] JS da página nova < 170 KB comprimido além do que já existe.
- [ ] Imagens com `width`/`height`, formatos modernos, `loading="lazy"` abaixo da dobra.
- [ ] Fontes com `font-display: swap`, subset latino, pré-carregamento só do peso principal.
- [ ] Páginas públicas renderizadas no servidor ou estáticas com revalidação; nada de dado essencial só no cliente.

## Conteúdo e confiança
- [ ] Todo dado factual mostra "Atualizado em" e fonte.
- [ ] Patrocinado e afiliado sinalizados com o selo padrão.
- [ ] Nenhum dado inventado (dados de exemplo só em desenvolvimento, marcados `exemplo`).
- [ ] Textos conferidos com `microcopy.md`.

## SEO (páginas públicas)
- [ ] `title` e `meta description` únicos.
- [ ] URL legível, canônica definida.
- [ ] Dados estruturados conforme `04-dados/seo-dados-estruturados.md`.
- [ ] Links internos para notícias relacionadas e para as listas.
