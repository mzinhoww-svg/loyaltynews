# Plano de fechamento do Loyalty News em 100%

Versão de 08/12/2026. Substitui o `PLANO-FECHAMENTO-2026-12-08.md` do Program Manager. Versão comentada: https://claude.ai/artifact/ECovJxzkrXsNVSNJoQguk1

## Regra de ouro (DP-135)

As regras atuais de produção são as principais. Nenhuma fase cria bloqueio, limite ou portão novo sobre o que já funciona. Tudo que for novo entra desligado e só liga por decisão do proprietário. Gate de governança é registro e prova: não entra em CI, deploy nem publicação.

## Regras em vigor que nenhum agente altera

- Fábrica publica sozinha, sem teto diário de matérias (DP-123); freio pelo custo: US$ 50/mês no total e US$ 5/mês de modelo no Intelligence.
- Sem rótulo nem menção a IA ao leitor (DP-115).
- Trecho copiado não barra matéria; duas reescritas guiadas e segue (DP-129). Texto 100% da redação, sem citar veículo-fonte (DP-128).
- Toda matéria com imagem real; a etapa de imagem nunca trava a publicação.
- LinkedIn só com as principais do dia, sem teto numérico (DP-126).
- Market Data ligado; The Loyal com inscrição aberta e envio desligado; sem área de assinante nem cobrança (DP-132).

## Diferenças para o plano do PM

| Ponto do PM | Como fica |
|---|---|
| Reverter a DP-129 (voltar a barrar cópia acima de 15 palavras) | DP-129 ratificada como está; risco registrado na R0-10 |
| Robô aprovador com poder de parar a Fábrica | Robô observador; parada atrás de flag, desligada |
| Redação do OpenBot como principal e worker de API como reserva | Fábrica segue principal; OpenBot é caminho adicional, desligado por padrão |
| Gate R0 como pré-condição | Gate é só registro e prova |
| `F-B32-A4` (ativação de conta) | Reprovado pela Security; fora do 100% |

## Fases

| Fase | O quê | Pronto quando |
|---|---|---|
| 0 | Registrar a DP-135 e este plano | PR mesclado, sem código de produto |
| 1 | Troca de chaves do verificador (P7) com alvo congelado; inventário; ratificação única | `trust.json` novo conferido e ratificação assinada |
| 2 | Gate R0: R0-06, R0-02, R0-08 e R0-10, R0-11, R0-12 | `gov_gate_report R0` com `accepted: true` |
| 3 | Robô aprovador em modo observador | Linha `[robo]` no resumo do dia, Fábrica no mesmo ritmo |
| 4 | Ondas R1 a R6 por prova; limpeza da fila | Nenhuma tarefa por fazer, ou exceção assinada |
| 5 | Redação do OpenBot em produção como adicional (L-05, L-10, L-04b) | Uma matéria do OpenBot publicada, com a flag reversível |
| 6 | Bateria final e ata | Ata gravada |

## Só o proprietário faz

| Fase | O quê |
|---|---|
| 1 | Sessão no Mac: troca de chaves e assinatura da ratificação |
| 3 | Assinatura da lista de regras do robô |
| 4 | Dados da pessoa jurídica e do responsável legal (R1-01) |
| 5 | Gravar o segredo HMAC de produção na Vertra e ligar a flag |

## Fora do alcance do executor no GitHub

Pacote de troca de chaves, repositório do verificador, pasta `r0-preparacao/`, pareceres de QA e Security e o commit `da8914c0` do robô aprovador ficam na máquina do OpenBot.
