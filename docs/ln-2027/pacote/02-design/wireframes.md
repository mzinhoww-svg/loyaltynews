# Wireframes (esqueleto das telas)

Esqueletos em texto para orientar a composição. Proporções aproximadas; o visual final segue `design-system.md` e as telas de referência do estilo em `05-referencias/estilo-mongarde/previews/`.

Legenda: `[ ]` cartão branco · `( )` pílula/botão · `<>` chip · `▣` selo de logo · `●` status

---

## W1. `/programas` (pública, desktop 1440)

```
┌ Cabeçalho público ───────────────────────────────────────────────────────────┐
│ LN logo   Notícias▾  Programas  Campanhas  Agenda  Entrevistas  The Loyal  🔍  (Entrar) │
└──────────────────────────────────────────────────────────────────────────────┘
 Programas de fidelidade                                  [Atualizado em 16/12]
 Todos os programas brasileiros, com regras, parceiros e histórico.

 [ ◯ Programas monitorados ] [ ◯ Mudaram em 30 dias ] [ ◯ Campanhas ativas ]
 [   48   programas       ] [   7   programas      ] [   12  agora          ]

 ( Todos ) ( Aéreas ) ( Bancos ) ( Coalizão ) ( Varejo ) ( Hotelaria )   <Tem clube>  Ordenar ▾  [🔍 Buscar programa ]

 [ ▣ Livelo        →]  [ ▣ Esfera        →]  [ ▣ Smiles        →]  [ ▣ LATAM Pass    →]
 [ Coalizão          ]  [ Banco            ]  [ Aérea            ]  [ Aérea            ]
 [ Clube: sim        ]  [ Clube: sim       ]  [ Clube: sim       ]  [ Clube: sim       ]
 [ 2 campanhas ativas]  [ —                ]  [ 1 campanha ativa ]  [ —                ]
 [ ☐ Comparar        ]  [ ☐ Comparar       ]  [ ☑ Comparar       ]  [ ☑ Comparar       ]
 ...

 ┌ Barra flutuante (aparece com 2+ selecionados) ────────────────────────────┐
 │ ▣ ▣  2 programas selecionados        (Limpar)     ( Comparar agora → )     │
 └───────────────────────────────────────────────────────────────────────────┘
```
Os números e "Clube: sim" acima são só de layout. Os dados reais vêm do Studio.

**Celular (360):** título + indicadores em carrossel horizontal (1 por vez, com indicação de que há mais) · botão "Filtros (n)" + busca · cards em 1 coluna · barra de comparar fixa no rodapé.

---

## W2. `/programas/comparar`

```
 Comparar programas                                   ( + Adicionar programa )
 <Mostrar só diferenças>

            │ ▣ Smiles      ✕ │ ▣ LATAM Pass  ✕ │ ▣ Azul Fid.  ✕ │
 ───────────┼─────────────────┼─────────────────┼────────────────┤
 VISÃO GERAL
 Tipo       │ Aérea           │ Aérea           │ Aérea          │
 Empresa    │ ...             │ ...             │ ...            │
 CLUBE
 Tem clube  │ ...             │ ...             │ ...            │
 ...
 FONTES     │ 🔗 3 fontes     │ 🔗 2 fontes     │ 🔗 2 fontes    │
 Atualizado │ 12/12/2026      │ 02/12/2026      │ 15/12/2026     │
```
Primeira coluna fixa. Seções recolhíveis. Célula sem dado: "Não informado".
**Celular:** abas no topo com o nome de cada programa; cada aba mostra a coluna inteira; botão "Ver lado a lado" que gira para rolagem horizontal.

---

## W3. `/programas/<slug>`

```
 ▣(64)  Smiles                                         ( ☆ Seguir programa )
        Aérea · Empresa responsável · site oficial ↗    [Atualizado em 12/12]

 ( Visão geral ) ( Regras ) ( Parceiros ) ( Histórico ) ( Campanhas ) ( Notícias )

 [ Resumo em 3 linhas                                    ] [ Campanhas ativas      ]
 [                                                       ] [ ● Ativa  Bônus de ... ]
 [ Clube   ...                              🔗 fonte     ] [ Previsão              ]
 [ Acúmulo ...                              🔗 fonte     ] [ ◔ medidor  Estimativa ]
 [ Resgate ...                              🔗 fonte     ] [                       ]

 Linha do tempo de mudanças
 ── 12/12/2026  Regras   Resumo da mudança ............ 🔗  Notícia relacionada →
 ── 03/11/2026  Clube    ...
```
**Celular:** cabeçalho compacto, abas roláveis, coluna lateral desce para depois do resumo.

---

## W4. `/campanhas`

```
 Calendário de campanhas                                      [Atualizado agora]
 Promoções de fidelidade com data, histórico e próxima janela prevista.

 ( Ativas agora (12) ) ( Próximas (4) ) ( Histórico )        ( Lista | Mês )
 <Programa ▾> <Tipo ▾> <Segmento ▾>   (Limpar)    ( 🔔 Criar alerta )

 [ 16  │ ▣→▣  Bônus de transferência            até 80%   ● Ativa     termina em 2 dias ]
 [ QUA │      Origem → Destino · condições em 1 linha                        Patrocinado? ]
 [ 18  │ ▣    Compra de pontos com desconto      até 50%   ● Prevista  começa em 2 dias  ]
 ...
```
**Visão Mês:** grade `.cal-*` com pontos coloridos + nome curto; clique abre a gaveta com o item.
**Celular:** só visão Lista; abas roláveis; filtros na gaveta inferior; botão de alerta fixo no rodapé.

---

## W5. `/campanhas/<slug>`

```
 ▣→▣  Bônus de transferência Origem → Destino            ● Ativa · termina em 2 dias
      até 80% · 16/12 a 18/12                           [Fonte 🔗] [Verificado em 16/12]

 [ Condições (lista curta)                    ] [ Previsão desta combinação      ]
 [                                            ] [ ◔ medidor   Estimativa         ]
 [ Como participar (passos oficiais + link)   ] [ Baseado em 6 campanhas desde.. ]

 Histórico desta combinação
 ── nov/2026  até 70%   3 dias
 ── set/2026  até 80%   2 dias
```

---

## W6. Conta LN: cadastro em etapas

```
 Etapa 1 de 4 ━━━━○○○
 Crie sua conta na LN
 Receba alertas das campanhas dos seus programas e as newsletters que escolher.
 [ E-mail                 ]
 ( Continuar com link mágico )   ou  ( Usar senha )

 Etapa 2 de 4
 Como você acompanha fidelidade?
 [ ◯ Como consumidor — acumulo e uso pontos e milhas ]
 [ ◯ Como profissional — trabalho com programas, marcas ou fornecedores ]

 Etapa 3 de 4 (só profissional)
 [ Cargo ] [ Empresa ] [ Área ▾ ]

 Etapa 4 de 4
 Quais programas você quer acompanhar?   [🔍]  ▣ ▣ ▣ ▣ (seleção múltipla)
 Newsletters: ☐ The Loyal (diária)  ☐ The Loyal Pro (semanal, para profissionais)
 Consentimentos (cada um separado, nenhum pré-marcado)
 ( Concluir )
```

---

## W7. Studio: módulo Programas (casca logada)

```
┌ Menu lateral ┐  Programas   [16 de dez.]        ◐☀   🔔  ( + Novo programa )
│ LN Studio     │
│ Banco fontes  │  [ Publicados 48 ] [ Em revisão 3 ] [ Rascunhos 5 ] [ Sem fonte 2 ]
│ Fábrica       │
│ Agenda        │  ( Todos ) ( Em revisão ) ( Rascunhos ) ( Desatualizados >90 dias )
│ ▶ Programas 3 │
│ Campanhas  1  │  [ PROGRAMA     TIPO      STATUS        ATUALIZADO   RESPONSÁVEL    ]
│ Marcas     2  │  [ ▣ Livelo     Coalizão  ● Publicado   12/12        Fulano      ⋯  ]
│ Newsletter    │  [ ▣ ...        ...       ● Em revisão  ...                          ]
└───────────────┘
```
Clique na linha abre a edição em página própria, com seções e campo de fonte obrigatório em cada bloco; barra inferior fixa com "Salvar rascunho", "Enviar para revisão" ou "Publicar" (conforme o papel).

---

## W8. Studio: módulo Campanhas e módulo Marcas
- **Campanhas:** mesma casca; indicadores (Ativas, Próximas, Para verificar, Expiradas sem encerrar); lista com filtros; formulário com origem, destino, tipo, bônus, datas, condições, fonte, "verificado por".
- **Marcas:** grade de selos de logo com status (Aprovado, Pendente, Sem arquivo); gaveta de detalhe com variantes, URL de origem, data, regras de uso do manual, pré-visualização no claro e no escuro.
