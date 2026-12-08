# Ata de estado do fechamento, 08/12/2026

Não é a ata de encerramento. Registra o que o executor fechou no GitHub nesta data e o que continua aberto, com o dono de cada pendência.

## Feito nesta data

| Fase | Entrega | Prova |
|---|---|---|
| 0 | DP-135 (regra de ouro e autorização de execução) e plano | PR #178, `governance/decisions.yaml`, `docs/fechamento/PLANO-FECHAMENTO-100.md` |
| 0 | Registro retroativo das DP-127, DP-128 e DP-131, que valiam no código e faltavam no arquivo | PR #178 |
| 1 | Inventário de 85 entradas na `main` desde `e2f7dd24` (36 tocam caminho protegido, 2 commits diretos sem PR) e 21 decisões com hash | `docs/fechamento/inventario-atos-20261208.md` |
| 1 | Pacote único de ratificação, pronto para a assinatura raiz | `docs/fechamento/ratificacao-dp115-dp135-20261208.md` |
| 2 | Rascunho da R0-10 (10 pontos jurídicos) e teste da R0-11 | `docs/fechamento/preparo-r0/` |
| 4 | Triagem das 73 tarefas R1 a R6 | PR #179, `docs/fechamento/triagem-r1-r6-20261208.md` |
| 5 | L-10 encerrada por decisão, L-16 e L-17 resolvidas, desenho da L-05 | `docs/openbot-handover/lacunas.md`, `docs/fechamento/desenho-l05-openbot-producao.md` |
| 6 | Bateria completa na `main` (`dea9e391`) | abaixo |

## Bateria de testes na main (`dea9e391`)

- `npx vitest run`: 533 arquivos, 5.397 testes. 5.341 passaram, 54 pulados, 1 falha esperada, **1 falhou**.
- A falha: `apps/web/app/api/escrita-origem.test.ts`. O teste varre toda rota de escrita e não conhecia as duas rotas públicas da The Loyal criadas no PR #172 (`POST /api/publico/the-loyal` e `/cancelar`). Não é defeito do produto: sem a flag as rotas respondem 404 e o banco não muda. Corrigido no inventário do teste; o arquivo passou a 5 de 5.
- `tsc -p tsconfig.json --noEmit`: sem erro.
- Não rodados: e2e (Playwright), build do Next e smoke de produção. O ambiente do executor não alcança o site.

## Triagem R1 a R6

| Classe | Quantidade |
|---|---|
| A: já em produção, falta só a evidência | 20 |
| B: parcial | 30 |
| C: não feita | 5 |
| D: depende do proprietário ou de terceiro | 3 |
| E: exceção a registrar (critério contraria regra em vigor) | 10 |
| Gates | 5 |

## Achados

1. `R1-03` depende de `R2-01`, de onda posterior. Corrigir na R0-11.
2. As DP-127, DP-128 e DP-131 não estavam em `governance/decisions.yaml`.
3. Dois commits entraram direto na `main`, sem PR: `023057e5` (30/11) e `1e5b9b8a` (06/12).
4. O teste de varredura de escrita estava vermelho na `main` desde o PR #172, sem ninguém ver, porque a CI está desligada.
5. O commit do robô aprovador (`da8914c0`) não existe no GitHub.

## O que continua aberto, e com quem

| Pendência | Quem | Por quê |
|---|---|---|
| Troca de chaves do verificador e assinatura da ratificação | Proprietário, no Mac | Chave raiz só com ele |
| Revisão do pacote de chaves com alvo congelado | Security, na máquina do OpenBot | Pacote fora do GitHub |
| Aceites R0-02 e R0-06, e depois R0-08, R0-10, R0-11 e o Gate R0 | Verificador | O MCP recusa começar tarefa com dependência sem aceite |
| Robô observador (Fase 3) | OpenBot publica a branch; depois o executor | Código só existe na máquina do OpenBot |
| Redação do OpenBot em produção (Fase 5, L-05) | Executor, depois do robô e de um ciclo no staging | Não se ensaia daqui; ver o desenho |
| Evidências das ondas R1 a R6 | Executor, depois do Gate R0 | Todas dependem de `R0-12` |
| CNPJ e responsável legal | Proprietário | R1-01 |

## Regras de produção

Nenhuma regra em vigor foi alterada. Nenhum código de produto foi alterado: a única mudança fora de documento é uma linha no inventário de um teste.
