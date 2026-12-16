# Pacote LN 2027 · contexto e plano de implementação do LoyaltyNews

Tudo o que o Claude do projeto precisa para levar o LoyaltyNews de portal de notícias a referência de dados de fidelidade do Brasil, em seis fases, no formato visual do estilo Mongarde com as cores da LN.

Gerado em 16/12/2026.

## Como usar
1. Copie esta pasta para o repositório em `docs/ln-2027/`.
2. No Claude do projeto, peça: **"Leia `docs/ln-2027/00-PROMPT-MESTRE.md` e siga."**
3. Ele vai mapear o código, medir o ponto de partida e voltar com o **plano da Fase 0** para você aprovar. Nada de produção muda antes disso.
4. Ao fim de cada fase ele para e entrega um relatório. Você aprova para seguir.

## O que tem aqui
| Pasta/arquivo | Conteúdo |
| --- | --- |
| `00-PROMPT-MESTRE.md` | O prompt: missão, ordem de leitura, regras, protocolo por fase, modelos de plano, relatório e PR, decisões que são suas |
| `BACKLOG.md` | As 82 tarefas e 16 subtarefas, na ordem, para marcar |
| `01-contexto/` | Site atual, estratégia em uma página, plano de implementação, benchmark dos 9 portais e aprofundamento B2B |
| `02-design/` | Design system, `tema-ln.css` (camada de cor da LN sobre o Mongarde), wireframes, microcopy, regras de logos, modelo de planilha de marcas, checklist de UX/acessibilidade |
| `03-fases/` | Uma especificação por fase, com tarefas numeradas (LN-N.XX), critério de pronto e testes de cada uma |
| `04-dados/` | Modelos em TypeScript, regra de previsão de campanhas com casos de teste, permissões e fluxo editorial, LGPD, analytics e SEO |
| `05-referencias/` | Parte do repositório estilo-mongarde (prévias, telas, regras, licença) e links |

## O que ainda depende de você
- Confirmar o que o Market Data mostra e decidir o destino dele.
- Lista final de programas e marcas, e a busca dos logos oficiais pendentes.
- Textos jurídicos: privacidade, consentimentos, política de publicidade e de uso de marcas.
- Preços de patrocínio, webinar, membership e planos Pro, e a forma de cobrança.

## Créditos
O formato visual é o estilo de Matheus Mongarde (ZapFlow OS), distribuído sob licença MIT pelo pacote estilo-mongarde. As cores e as regras de produto são da LN.
