# Desenho da L-05: redação do OpenBot em produção, como caminho adicional

Versão de 08/12/2026. É desenho, não código. Regra que governa: DP-135.

## Por que ainda não é código

1. A fiação que existe (`apps/workers/src/openbot-wiring.ts`) é a do piloto de 10 matérias: exige `APP_ENV=staging`, `LN_OPENBOT_PILOT=1`, as linhas e o gate do piloto do AgentOps. Ela não serve para produção sem ser reescrita fora do modo piloto.
2. A Fábrica de produção (`apps/workers/src/editorial-autopilot.ts`) chama o modelo direto, com o `BudgetGate`. Trocar a origem do texto mexe no caminho que publica hoje.
3. A prova exige a máquina do OpenBot ligada e um ciclo no staging. Daqui do GitHub não há como rodar esse ciclo, e a máquina ficou desligada de 02 a 08/12.
4. O plano pede que a redação do OpenBot nasça já auditada, depois do robô observador (Fase 3), que depende de um commit que só existe na máquina do OpenBot.

Escrever essa integração às cegas e mesclar na `main` colocaria código não ensaiado dentro do worker que publica. Isso contraria a DP-135.

## O que muda quando for implementar

| Peça | Arquivo | Mudança |
|---|---|---|
| Liberação da flag | `packages/contracts/src/flags.ts` | `FLAG_RELEASES.openbotDispatch.production` recebe o id da decisão. A flag **não** entra em `PRODUCTION_FLAGS_ON`: fica liberada e desligada. |
| Fiação de produção | novo `apps/workers/src/openbot-producao.ts` | `OpenBotModelGateway` sem `deps.pilot`, sobre as mesmas tabelas (`PgLeaseQueue`, `PgCostLedger`, `externalSpendForOpenbot` para o teto único de US$ 50). |
| Reserva | novo `packages/editorial/src/factory/gateway-com-reserva.ts` | Gateway composto: tenta o OpenBot; se a tarefa não for puxada em 20 minutos, cancela o lease e chama o gateway atual da Fábrica. Uma matéria tem um só executor por etapa. |
| Seleção | `apps/workers/src/editorial-autopilot.ts` | Só usa o composto com a flag ligada **e** `LN_OPENBOT_PRODUCAO=1`. Sem as duas, o caminho de hoje fica idêntico, byte a byte. |
| Agente | `packages/openbot/bin/ln-openbot-agent.mjs` | `smoke` continua recusando produção; os demais comandos aceitam o host de produção por allowlist. |
| Lease | variável `LN_OPENBOT_LEASE_MS` | 1.800.000 ms em produção (o piloto mostrou que 120 s é pouco). |

## Regras que não mudam

- A publicação continua só no servidor (`NEVER_DISPATCH_KINDS`).
- Checagem e revisão por modelo diferente do da redação (DP-116).
- Todos os gates, pausas e tetos da Fábrica valem igual para texto vindo do OpenBot.
- Sem rótulo de IA, sem citar veículo-fonte, imagem em toda matéria.

## Testes exigidos antes de mesclar

1. Unidade: com a flag desligada, a Fábrica nunca instancia o gateway do OpenBot (teste que falha se o módulo for importado).
2. Unidade: tarefa não puxada em 20 minutos cai na reserva e não gera dois textos.
3. Unidade: gasto do OpenBot entra no teto único.
4. Staging: um ciclo completo com a máquina do OpenBot.
5. Produção: 3 matérias conferidas uma a uma.

## Quem faz o quê para ligar

- OpenBot: publicar a branch do robô (`da8914c0`) e manter a máquina ligada no ensaio.
- Proprietário: gerar e gravar `OPENBOT_HMAC_SECRET` de produção na Vertra (`ln-prod-web`, `ln-prod-workers`) e no cofre do OpenBot; decidir ligar.
- Executor: implementar as peças acima por PR, com os testes 1 a 3, depois do robô observador.

## Volta atrás

Tirar a flag de `PRODUCTION_FLAGS_ON` (um commit) ou `LN_OPENBOT_PRODUCAO=0` (uma variável). O worker segue publicando como hoje.
