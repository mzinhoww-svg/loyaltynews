# Próximo bônus provável: método atual e proposta de cálculo único

Pedido do dono (16/12/2026): um único cálculo de "próximo bônus provável" no site inteiro. Este documento descreve o que existe
hoje, compara com a especificação do pacote (`pacote/04-dados/previsao-campanhas.md`) e propõe a unificação.

## O que existe hoje (três cálculos)

| | 1. Produtos do Intelligence | 2. Radar do Studio | 3. Especificação do pacote |
| --- | --- | --- | --- |
| Onde está | `packages/intelligence/src/campaigns/products.ts` (`nextBonus`, `typicalGap`) | `packages/intelligence/src/campaigns/model.ts` (`next_move`) | `04-dados/previsao-campanhas.md` (ainda não implementado) |
| Onde aparece | `/indicadores` (API pública `campanhas-publicas.ts`: `proximoBonus30d`, `intervaloDias`), briefing B2B, rascunho da newsletter | Tela `/studio/radar` (uso interno) | Seria `/campanhas` e a página de cada programa |
| Chave | Par `pairKey` (tipo + origem + destino) | Grupo do programa | Origem + destino + tipo |
| Janela de histórico | 12 meses | Todo o histórico carregado | 24 meses |
| Duplicadas | Não junta (cada campanha consolidada conta) | Não junta | Inícios a menos de 3 dias contam como uma |
| Mínimo | 3 campanhas em 12 meses | 3 intervalos para a parte empírica | 3 ocorrências |
| Resultado | Chance de ao menos um bônus em 30 dias (Poisson: 1 − e^(−taxa×30)), em faixa baixa/média/alta | Chance em N dias: Poisson misturado com a sobrevivência dos intervalos (leva em conta os dias desde a última) | Janela de datas: última + p25 até última + p75 dos intervalos; medidor "dias desde a última / mediana" |
| Campanha ativa | Mostra a atual ao lado | Não trata | Não mostra previsão, mostra a campanha real |
| Atraso | Não trata | Implícito (sobrevivência) | Mensagem "atrasada em relação ao padrão" |

Problema: o mesmo par pode aparecer com "chance alta em 30 dias" em `/indicadores` e com uma janela que já passou em `/campanhas`,
porque as regras de janela, duplicadas e mínimo são diferentes. O Poisson do item 1 também ignora há quanto tempo foi a última
campanha: um par que acabou de ter bônus recebe a mesma chance de um que está há meses sem.

## Proposta: um módulo, uma regra

Um único arquivo `packages/intelligence/src/campaigns/previsao.ts`, com versão própria (`previsao-v2`), usado por todos:
`/indicadores`, `/campanhas`, página do programa, briefing, newsletter e radar (no radar, só a parte "próximo movimento"; o modelo
de contra-ataque é outra pergunta e continua como está).

`previsao(campanhasDaChave, hoje)` devolve, de uma vez:

1. **Ocorrências**: só publicadas e não exemplo; chave origem + destino + tipo; últimos 24 meses; inícios a menos de 3 dias viram
   uma; datas no fuso de São Paulo. (Regras do pacote, casos T1 a T10.)
2. **Existe previsão?** Só com 3 ou mais ocorrências e sem campanha ativa ou prevista na chave.
3. **Janela**: última + p25 até última + p75 dos intervalos (mínimo e máximo com menos de 4 intervalos); se já passou, "atrasada".
4. **Chance nos próximos 30 dias**, do mesmo conjunto de ocorrências: fração dos intervalos passados maiores que os dias desde a
   última que terminam nos próximos 30 dias (sobrevivência). Com menos de 4 intervalos, usa o Poisson atual sobre as mesmas
   ocorrências. Sai em faixa (baixa, média, alta), nunca como número no site público.
5. **Explicação**: "Baseado em N campanhas desde [mês/ano]" e o selo "Estimativa".

Assim a janela de `/campanhas`, a faixa de `/indicadores` e o destaque da newsletter vêm do mesmo cálculo e nunca se contradizem.

## Efeitos e cuidados

- `/indicadores` muda um pouco: pares com campanha ativa deixam de ter faixa (mostram a ativa), e pares com bônus recente caem de
  faixa. A versão da metodologia muda para `previsao-v2` e a página diz isso.
- Testes: os casos T1 a T10 do pacote, mais "faixa igual nas três telas para o mesmo par" e "campanha ativa some a previsão".
- Feito na Fase 2 (quando `/campanhas` nasce), trocando as chamadas antigas no mesmo PR. Nada muda em produção antes disso.

Decisão pedida ao dono: aprovar esta regra (janela do pacote + chance pela sobrevivência dos intervalos) como o cálculo único.
