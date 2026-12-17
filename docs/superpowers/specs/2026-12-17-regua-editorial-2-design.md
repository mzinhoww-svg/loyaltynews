# Régua editorial 2.0 (PROMPT MASTER do proprietário, 17/12/2026)

## Intenção
Trocar o mecanismo que decide o que vira matéria: separar relevância, atualidade, fonte, evidência, formato e necessidade de atualização;
deixar de descartar por antiguidade; não aprovar por nota alta sem ligação com loyalty. Mesma régua para o acervo de 7.538 barradas e para
as barradas novas de cada rodada.

## Abordagens consideradas
1. **Classificar com modelo (Haiku/OpenRouter) os 7.538 registros.** Mais semântico, mas custa verba de modelo num mês já em 80% do teto,
   e OpenRouter/OpenCode não estão configurados no worker (só ANTHROPIC_API_KEY). Descartada.
2. **Régua determinística nova sobre a 1.0, sem modelo (escolhida).** Custo zero, auditável, roda nos 7.538 em minutos e em cada barrada nova.
   A semântica fina fica com a triagem da Fábrica (Haiku), que continua sendo um gate antes de qualquer publicação.
3. **Substituir a triagem da Fábrica pela régua.** Arriscado (regra de ouro: não barrar o que funciona). Descartada.

## Desenho
- `packages/editorial/src/rules/nota-editorial-2.ts`: pesos A30/B20/C15/D15/E10/F10, 7 gates, decisão (6 valores), prioridade P0–P4,
  tipo de conteúdo, atualidade, confiança, risco, validação oficial. Sem ligação com loyalty, B/C/D valem metade e o gate 1 reprova.
  Publicar já: nota 85+, ou 75+ com loyalty 24+/30. Antiga com regra/condição/regulatório (>30 dias): após atualização. Oferta vencida: rejeita.
- `NOTA_VERSAO` (exportado por @ln/editorial) passa a ser a 2.0; a 1.0 vira `NOTA_VERSAO_1`. Tabela somente-acréscimo: linhas 1.0 ficam.
- Worker (`reavaliacao-editorial.ts`) reavalia todas as barradas com a 2.0 na subida e a cada 6 h e grava a planilha operacional
  (`exports/barradas-reavaliadas.csv`), com score anterior, estado de publicação e link.
- Acervo retroativo (`acervo-retroativo.ts`): seleciona por decisão `PUBLICAR_IMEDIATAMENTE` (qualquer motivo menos duplicata), com a data
  original, dentro da verba do acervo (US$ 2 em dez/2026, US$ 30 em jan/2027) e do limite de 82% do teto geral. Passa por triagem, checagem,
  revisão, anti-cópia e recibo.
- Novas capturas: a Fábrica segue barrando como hoje (inclusive >7 dias); toda barrada entra na régua 2.0 em até 6 h e, se for P0, volta pelo
  acervo com a data original. Assim nenhuma é descartada só por idade.

## Testes de regressão
`packages/editorial/src/tests/nota-editorial-2.test.ts`: 6 positivos e 8 negativos do item 8.2 do PROMPT MASTER.

## Rollback
`LN_REAVALIACAO_EDITORIAL=off` para a reavaliação; `LN_ACERVO_RETROATIVO=off` para a publicação. Linhas 1.0 seguem na tabela.
