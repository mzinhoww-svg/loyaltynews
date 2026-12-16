# Fase 2 · Calendário de campanhas (`/campanhas`)

**Objetivo:** o calendário de promoções de fidelidade (transferência bonificada, compra de pontos, clubes etc.), com histórico e previsão honesta. Nenhum dos 9 portais de referência tem isso.
**Branch:** `fase-2-campanhas` · **Flag:** `campanhas`
**Referências:** `04-dados/modelos.ts` (Campaign, PrevisaoCampanha) · `04-dados/previsao-campanhas.md` · `02-design/wireframes.md` W4, W5, W8 · padrão de curadoria e filtros da `/agenda` atual

---

## Dados e regras

### LN-2.01 · Modelo Campaign e migração
- **Pronto quando:** fonte e verificação obrigatórias; `patrocinador_brand_id` obrigatório se `patrocinado`; `fim` ≥ `inicio`; índices por origem, destino, tipo, datas.

### LN-2.02 · Status calculado
- **O quê:** `statusCampanha()` no fuso America/Sao_Paulo; nunca salvo à mão.
- **Testes:** limites exatos de início e fim; virada de dia no fuso.

### LN-2.03 · Cálculo de previsão
- **O quê:** implementar `04-dados/previsao-campanhas.md`; recalcular ao publicar/editar/despublicar e em rotina diária.
- **Testes:** T1 a T10 da tabela.

## Studio

### LN-2.04 · Módulo Campanhas: lista
- **O quê:** indicadores (Ativas, Próximas, Para verificar, Encerradas na semana); abas; tabela com origem→destino, tipo, bônus, datas, status calculado, verificado em.

### LN-2.05 · Módulo Campanhas: formulário
- **O quê:** origem e destino (busca nos programas), tipo, bônus mín./máx., datas com fuso explícito, condições, fonte, segmentos; "Duplicar de campanha anterior" para agilizar; aviso se já existir campanha na mesma chave e período.
- **Pronto quando:** comercial só marca patrocínio (editor aprova); demais regras do fluxo editorial valem.

## Site público

### LN-2.06 · `/campanhas`: abas e lista
- **O quê:** segmentado "Ativas agora", "Próximas", "Histórico" com contagens; item conforme `design-system.md` §3.8; ordenação: ativas por fim mais próximo, próximas por início, histórico por início decrescente.
- **Testes:** campanha muda de aba sozinha com a data (teste com relógio simulado).

### LN-2.07 · Filtros
- **O quê:** programa, tipo, segmento (os mesmos da Agenda); estado na URL; gaveta no celular.

### LN-2.08 · Visão Mês
- **O quê:** calendário do estilo (`.cal-*`) só no desktop/tablet; clique abre gaveta com o item; navegação de mês por teclado.

### LN-2.09 · `/campanhas/<slug>`
- **O quê:** layout W5: título, status e prazo, bônus e datas, fonte e verificado em, condições, como participar (link oficial), histórico da mesma chave, previsão; selo "Patrocinado" quando for o caso.

### LN-2.10 · Medidor de previsão
- **O quê:** componente do estilo com o acento LN (`design-system.md` §3.9), selo "Estimativa", texto "Baseado em N campanhas desde [mês/ano]"; versão compacta para a página do programa.
- **Testes:** não renderiza com menos de 3 ocorrências; mensagem de atraso quando a janela passou.

### LN-2.11 · Blocos de integração
- **O quê:** "Campanhas ativas" na página do programa (aba e coluna lateral) e na home (compacto, até 4 itens, link "Ver calendário"); indicador "Campanhas ativas" em `/programas`.

### LN-2.12 · Agenda no visual novo
- **O quê:** aplicar cabeçalho, chips, item com selo de data e estados à `/agenda`, **sem** mudar URLs, filtros, ordem nem conteúdo.
- **Testes:** todas as URLs da Agenda respondem 200; capturas antes/depois.

### LN-2.13 · SEO
- **O quê:** slugs, metadados, JSON-LD (só `WebPage`, ver arquivo), sitemap de campanhas; encerradas continuam indexáveis.

### LN-2.14 · Navegação e analytics
- **O quê:** ligar "Campanhas" no cabeçalho; eventos de campanhas em `analytics-eventos.md`.

### LN-2.15 · Relatório da Fase 2

---

## Critérios de aceite da fase
- [ ] Status muda sozinho com a data.
- [ ] Encerrada sai dos destaques e da aba "Ativas agora".
- [ ] Previsão só com 3+ ocorrências, sempre "Estimativa" e explicada.
- [ ] Filtros funcionam no celular e ficam na URL.
- [ ] Agenda migrada sem nenhuma URL quebrada.
