# Fase 1 · Base de programas (`/programas`)

**Objetivo:** a base comparativa de programas de fidelidade do Brasil, com fonte em cada dado, alimentada pelo Studio e aberta ao público.
**Branch:** `fase-1-programas` · **Flag:** `programas`
**Referências:** `04-dados/modelos.ts` (Brand, Program, Source, SourceLink, ProgramChange, Revisao) · `04-dados/permissoes-e-fluxo-editorial.md` · `02-design/wireframes.md` W1, W2, W3, W7, W8 · `02-design/logos-e-marcas.md` · `04-dados/seo-dados-estruturados.md`

---

## Dados

### LN-1.01 · Modelos e migrações
- **O quê:** criar Brand, Program, Source, SourceLink, ProgramChange e Revisao no banco do projeto, com índices em `slug`, `status_editorial`, `tipo`.
- **Pronto quando:** migração reversível; tipos gerados; `slug` único; restrições (Brand `aprovado` exige `url_origem_logo` e `baixado_em`).
- **Testes:** unitários das restrições.

### LN-1.02 · Proteção contra dado de exemplo
- **O quê:** campo `exemplo`; seeds de desenvolvimento só com `exemplo: true`; consultas públicas e build de produção recusam `exemplo: true`.
- **Testes:** teste que falha se uma consulta pública retornar registro de exemplo.

### LN-1.03 · Camada de acesso público
- **O quê:** funções/endpoint de leitura que retornam só `publicado`, com fontes e `verificado_em`; cache com revalidação ao publicar.
- **Testes:** rascunho, em revisão e despublicado nunca aparecem.

## Studio

### LN-1.04 · Módulo Marcas
- **O quê:** lista em grade de selos de logo com status; filtros (Aprovado, Pendente, Sem arquivo); gaveta de detalhe; upload SVG/PNG com validação (tipo, tamanho, SVG sem script); campos de origem obrigatórios; pré-visualização no claro e no escuro; aprovar (editor) e retirar.
- **Pronto quando:** não aprova sem `url_origem_logo` e `baixado_em`; arquivo salvo em `/public/brands/<slug>/`.
- **Testes:** upload de SVG com `<script>` é recusado; papéis respeitados.

### LN-1.05 · Módulo Programas: lista
- **O quê:** casca do estilo; indicadores (Publicados, Em revisão, Rascunhos, Sem fonte, Desatualizados > 90 dias); abas segmentadas; tabela com selo, nome, tipo, status, atualizado, responsável, ações.
- **Testes:** contagens corretas; filtros por aba.

### LN-1.06 · Módulo Programas: edição
- **O quê:** página por seções (Geral, Clube, Acúmulo, Resgate, Parceiros, Validade, Observações); seletor de marca; seletor de parceiros (outros programas); em cada seção, "Fontes deste bloco" (adicionar URL + título; `verificado_em` automático); autosave de rascunho; pré-visualização da página pública.
- **Pronto quando:** "Enviar para revisão" bloqueado se algum bloco preenchido estiver sem fonte, com a mensagem de `microcopy.md`.
- **Testes:** bloqueio sem fonte; autosave; pré-visualização igual à página pública.

### LN-1.07 · Fluxo de revisão e histórico
- **O quê:** transições do fluxo editorial; devolver com comentário; histórico com diff; editar publicado cria nova versão sem tirar a atual do ar.
- **Testes:** redator não publica; comercial não edita; histórico grava todas as transições.

### LN-1.08 · Mudanças de programa
- **O quê:** dentro do programa, aba "Histórico" para cadastrar ProgramChange (data, categoria, resumo, fonte obrigatória, notícia relacionada opcional com busca nas notícias).
- **Testes:** ordenação por data; fonte obrigatória.

### LN-1.09 · Programa ligado a notícias
- **O quê:** campo de programas relacionados no cadastro de notícias (Fábrica/CMS), com sugestão automática por nome no texto (o redator confirma).
- **Pronto quando:** página do programa lista as notícias marcadas, mais recentes primeiro.

## Site público

### LN-1.10 · `/programas`: cabeçalho e indicadores
- **O quê:** título, subtítulo, "Atualizado em" (data da verificação mais recente), 3 indicadores (programas monitorados, mudaram em 30 dias, campanhas ativas — o terceiro só depois da Fase 2; antes, ocultar).
- **Testes:** números vêm da base, nunca fixos no código.

### LN-1.11 · `/programas`: filtros, busca e ordenação
- **O quê:** segmentado por tipo; chip "Tem clube"; busca por nome (sem acento, tolerante); ordenação (A–Z, mais recentes, com mais campanhas); estado na URL (`?tipo=aerea&clube=1&q=`); contagem com `aria-live`; no celular, gaveta "Filtros (n)".
- **Testes:** URL compartilhada reproduz o filtro; voltar do navegador funciona.

### LN-1.12 · Card de programa e seleção para comparar
- **O quê:** card conforme `design-system.md` §3.5; caixa "Comparar" (máx. 4); barra flutuante com selos e "Comparar agora"; seleção persiste na sessão.
- **Testes:** limite de 4 com mensagem; teclado e leitor de tela.

### LN-1.13 · `/programas/comparar`
- **O quê:** tabela comparativa (`design-system.md` §3.7) com seções recolhíveis, "Mostrar só diferenças", adicionar/remover programa, fontes e "Atualizado em" por coluna; celular com abas; `noindex`.
- **Testes:** 2, 3 e 4 programas; célula sem dado mostra "Não informado".

### LN-1.14 · `/programas/<slug>`
- **O quê:** layout W3: cabeçalho com selo 64 px, tipo, empresa, site oficial; abas (Visão geral, Regras, Parceiros, Histórico, Campanhas — oculta até a Fase 2, Notícias); fonte por bloco; linha do tempo de mudanças; botão "Seguir programa" (oculto até a Fase 3).
- **Testes:** 404 para rascunho; capturas nos dois temas e 3 larguras.

### LN-1.15 · SEO
- **O quê:** metadados, JSON-LD, breadcrumbs e sitemap conforme `seo-dados-estruturados.md`.
- **Testes:** Rich Results Test sem erros; sitemap atualiza ao publicar.

### LN-1.16 · Navegação
- **O quê:** ligar "Programas" no cabeçalho e no rodapé (flag); link a partir das editorias Programas de Fidelidade e Pontos & Milhas.

### LN-1.17 · Market Data
- **O quê:** executar a decisão tomada em LN-0.02 (integrar, manter ou redirecionar com 301).

### LN-1.18 · Carga inicial de marcas
- **O quê:** importar `02-design/marcas-template.csv` como marcas `pendente`; gerar lista de pendências com o link onde procurar o kit oficial de cada uma. **Não baixe logos de fontes não oficiais.**
- **Pronto quando:** lista entregue no relatório; programas sem logo aprovado exibem monograma.

### LN-1.19 · Analytics
- **O quê:** eventos de programas em `analytics-eventos.md`.

### LN-1.20 · Relatório da Fase 1
- Capturas de todas as telas (público e Studio), aceite item a item, métricas, pendências (marcas sem logo, programas ainda sem dados).

---

## Critérios de aceite da fase
- [ ] Todo dado publicado tem fonte e "Atualizado em".
- [ ] Nada em rascunho, revisão ou exemplo aparece no site.
- [ ] Comparação usável em 360 px.
- [ ] Páginas com dados estruturados válidos.
- [ ] Nenhum logo sem origem registrada; monograma onde faltar.
- [ ] Papéis do Studio respeitados (testes).
- [ ] Checklist de UX/acessibilidade preenchido em cada PR.
