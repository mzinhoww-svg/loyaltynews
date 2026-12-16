# Fase 0 · Fundação

**Objetivo:** entender o código, medir o ponto de partida e criar a base visual (tema LN sobre o estilo Mongarde e catálogo de componentes) sem mudar o que o leitor faz hoje.
**Branch:** `fase-0-fundacao` · **Entrega:** PRs pequenos, um por tarefa ou grupo pequeno de tarefas.
**Não faz parte:** nenhuma tela nova para o leitor, nenhum modelo de dados novo.

Formato de cada tarefa: **O quê** · **Pronto quando** · **Testes** · **Depende de**.

---

### LN-0.01 · Mapa do repositório
- **O quê:** relatório `docs/ln-2027/relatorios/fase-0-mapa.md` com stack e versões, estrutura de pastas, roteamento, renderização (SSR/SSG/ISR), banco/ORM/CMS, autenticação, papéis do Studio, estilos (Tailwind? CSS?), biblioteca de componentes, testes existentes, CI/CD, ambientes, variáveis de ambiente necessárias (só nomes), ferramenta de analytics, ferramenta de e-mail/newsletter.
- **Pronto quando:** cada item tem resposta ou "não existe"; lista de riscos para o plano.
- **Testes:** —
- **Depende de:** —

### LN-0.02 · Investigar o Market Data
- **O quê:** descrever o que a página mostra, de onde vêm os dados (tabela, API, planilha, manual), frequência de atualização, tráfego (se houver analytics) e links que apontam para ela.
- **Pronto quando:** recomendação escrita: integrar à base de programas, manter como está ou redirecionar. **Decisão minha.**
- **Depende de:** LN-0.01

### LN-0.03 · Inventário do estilo Mongarde já aplicado
- **O quê:** localizar `styles.css`, `kit.css` (ou equivalentes), componentes copiados, tokens de cor da LN já aplicados nos dashboards. Montar tabela "papel → token → valor atual".
- **Pronto quando:** tabela comparando os valores atuais com `02-design/tema-ln.css`; divergências listadas; proposta de ajuste do `tema-ln.css` para bater com os dashboards.
- **Depende de:** LN-0.01

### LN-0.04 · Medição de base (desempenho, acessibilidade, SEO)
- **O quê:** Lighthouse mobile e desktop + axe em: home, uma editoria, uma notícia, `/agenda`, Market Data, `/busca`. Guardar JSON e resumo em `docs/ln-2027/relatorios/fase-0-base.md`.
- **Pronto quando:** tabela com LCP, CLS, INP (ou TBT), notas de acessibilidade e SEO, nº de violações axe por severidade.
- **Depende de:** —

### LN-0.05 · Inventário de rotas e SEO
- **O quê:** listar todas as rotas públicas, sitemap atual, canônicas, redirecionamentos existentes e dados estruturados em uso.
- **Pronto quando:** arquivo `fase-0-rotas.md` com a lista; nenhuma rota nova do plano conflita com rota existente.
- **Depende de:** LN-0.01

### LN-0.06 · Fontes e ícones
- **O quê:** garantir Plus Jakarta Sans (variável, subset latino, `font-display: swap`) e `lucide-react` no site público e no Studio, reaproveitando o que os dashboards já usam.
- **Pronto quando:** fonte carregando sem CLS perceptível; nenhum pacote duplicado.
- **Testes:** Lighthouse da home sem piora de CLS.
- **Depende de:** LN-0.03

### LN-0.07 · Camada de tema `data-estilo="ln"`
- **O quê:** adicionar `tema-ln.css` (ajustado em LN-0.03) depois do CSS do estilo; ativar `data-estilo="ln"` no `<html>` do Studio e das páginas novas; suporte a `data-theme="dark"`.
- **Pronto quando:** ação, acento e foco seguem a LN nos dois temas; dashboards existentes não mudam de aparência sem minha aprovação.
- **Testes:** captura dos dashboards antes/depois (devem ser iguais ou aprovados).
- **Depende de:** LN-0.03, LN-0.06

### LN-0.08 · Tema no site público
- **O quê:** tema claro como padrão no site público; escuro opcional seguindo `prefers-color-scheme` e um botão de alternância (`.topbar-theme-pill` ou equivalente) que salva a escolha.
- **Pronto quando:** alternância sem piscar a tela no carregamento (tema aplicado antes da pintura).
- **Depende de:** LN-0.07

### LN-0.09 · Verificação de contraste
- **O quê:** script ou teste que calcula o contraste dos pares de tokens usados (texto/fundo, ação/texto, selos) nos dois temas.
- **Pronto quando:** todos ≥ 4,5:1 (texto) e ≥ 3:1 (texto grande, ícones); resultado no relatório.
- **Depende de:** LN-0.07

### LN-0.10 · Catálogo de componentes
- **O quê:** rota interna protegida (ex.: `/studio/catalogo`) mostrando cada componente em todos os estados, nos dois temas, com o código de uso.
- **Pronto quando:** inclui todos os itens da lista em `02-design/design-system.md` §3.
- **Depende de:** LN-0.07

### LN-0.11 · Componentes base
Criar (ou adaptar do estilo) com tipos, estados e acessibilidade, cada um no catálogo:
- [ ] LN-0.11a `Botao` (acao, quieto, perigo, só ícone; carregando; desabilitado)
- [ ] LN-0.11b `Chip` e `GrupoDeChips` (seleção múltipla, limpar)
- [ ] LN-0.11c `Segmentado` (abas em pílula com ícone e contagem; teclado com setas)
- [ ] LN-0.11d `Selo` (patrocinado, afiliado, estimativa, atualizado) com dica acessível
- [ ] LN-0.11e `StatusCampanha` (ativa, prevista, encerrada)
- [ ] LN-0.11f `SeloLogo` (40/64 px, monograma, alt)
- [ ] LN-0.11g `Indicador` (KPI e variação bento com seta; skeleton; sem dado)
- [ ] LN-0.11h `Painel` (cabeçalho com ícone, título, subtítulo, ações)
- [ ] LN-0.11i `EstadoVazio`, `Skeleton`, `EstadoErro`
- [ ] LN-0.11j `AvisoFlutuante` (com desfazer; `aria-live`)
- [ ] LN-0.11k `Janela` e `Gaveta` (foco preso, Esc, retorno do foco)
- [ ] LN-0.11l `CampoTexto`, `Selecao`, `Caixa`, `Radio` com rótulo, ajuda e erro
- **Pronto quando:** cada um no catálogo, com teste de componente e zero violações axe.
- **Depende de:** LN-0.10

### LN-0.12 · Cabeçalho público novo
- **O quê:** desktop e celular conforme `design-system.md` §3.2, com itens novos ocultos atrás de flag até as fases correspondentes (Programas na Fase 1, Campanhas na Fase 2).
- **Pronto quando:** mesmas rotas de hoje; menu de editorias acessível por teclado; gaveta no celular.
- **Testes:** navegação por teclado; capturas em 360/768/1440.
- **Depende de:** LN-0.11

### LN-0.13 · Rodapé novo
- **O quê:** mesmo conteúdo de hoje (editorias, conteúdo, institucional, contato, cookies) no visual novo; espaço reservado para "Política de uso de marcas".
- **Depende de:** LN-0.11

### LN-0.14 · Card de notícia (3 variações)
- **O quê:** destaque, padrão, compacto; aplicar na home e nas editorias sem mudar ordem nem conteúdo.
- **Pronto quando:** LCP e CLS da home iguais ou melhores que LN-0.04.
- **Depende de:** LN-0.11

### LN-0.15 · Flags de funcionalidade
- **O quê:** mecanismo simples (variável de ambiente ou tabela) para ligar `programas`, `campanhas`, `conta`, `newsletter_pro`, `patrocinio`, `pro` por ambiente.
- **Pronto quando:** cada fase pode ir para produção desligada e ser ligada sem deploy novo (ou com deploy trivial).

### LN-0.16 · Testes de base
- **O quê:** configurar (ou reaproveitar) testes unitários, de componente, axe automatizado e capturas visuais (Playwright) em 360/768/1440 e nos dois temas.
- **Pronto quando:** rodam no CI e falham o PR em violação séria de acessibilidade.

### LN-0.17 · Relatório da Fase 0
- **O quê:** relatório no formato do prompt mestre §6, com: mapa, Market Data, tokens, base de métricas, catálogo (link), capturas antes/depois, pendências e decisões que preciso tomar.

---

## Critérios de aceite da fase
- [ ] Catálogo publicado com todos os componentes e estados, nos dois temas.
- [ ] Nenhuma rota quebrada; nenhum conteúdo alterado.
- [ ] Métricas iguais ou melhores que a base (LN-0.04).
- [ ] Contraste AA verificado em todos os pares.
- [ ] Dashboards do Studio sem mudança visual não aprovada.
