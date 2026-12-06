# Backup e restauração (ADR-012) — frente 01
Estado (06/12/2026): **scripts revisados para a Postgres da Vertra e testados sem servidor; ensaio real pendente** (staging). ADR-012 é proposta, não aceita. Alvo a comprovar: **RPO 6 h, RTO 4 h**. Nada deste documento roda contra produção: o ensaio é só em staging, num banco descartável.

## Camadas
1. **Vertra, diário** (plano Pro, só bancos): o mais recente de cada banco fica 30 dias, os anteriores 7 dias; snapshot manual com no máximo 1 a cada 3 min por recurso; o snapshot pode ser baixado como ZIP. Sem evidência de PITR; tempo de restauração não documentado (R0-07): o ensaio do caminho A mede.
2. **Externo, a cada 6 h** (`backup-pg.mjs`): `pg_dump -Fc` → cifra com **chave pública GnuPG** → destino **fora da Vertra** (pasta montada ou `s3://`). A chave privada nunca fica no repositório nem no executor do backup; só quem restaura a tem. Destino e custo: decisão do proprietário (fora do teto de API); **nenhum bucket foi criado nem contratado**.
3. **Redis não entra** (reconstruído pelo reconciliador da ADR-002). **Blob não tem backup na Vertra**: fora da ADR-012; decisão do proprietário.

## Scripts (`infra/scripts/`)
| Script | O que faz |
|---|---|
| `backup-pg.mjs [--stats]` | confere pg_dump ≥ versão major do servidor (via psql) → dump → SHA-256 → cifra → manifesto (hashes, versão do pg_dump, `serverVersionNum`, estatísticas por tabela se `--stats`) → envia dump, manifesto e por último `latest-<env>.json` |
| `backup-freshness.mjs --env <env> [--verify-object]` | confere `latest` x manifesto, ambiente, **banco de origem (host e nome) contra `bindings.json`**, data (não futura, <= 375 min), existência e tamanho do objeto e, com `--verify-object`, o SHA-256. Código 1 = alertar/recusar. **Roda a cada 15 min por rotina externa** e é a barreira de `migrate.mjs` |
| `pg-stats.mjs --env staging --out <foto.json>` | **novo.** Fotografia da origem para o caminho A: contagem e MD5 por tabela e `serverVersionNum`. Só SELECT, mas lê todas as linhas: recusa qualquer ambiente que não seja staging; o banco tem de ser o registrado em `bindings.json`; o arquivo sai com permissão 0600 |
| `restore-check.mjs --env <env> --scratch` | caminho B: baixa, confere hash do cifrado e do decifrado, confere a versão do alvo e do pg_restore, restaura em instância **nova e vazia**, recalcula contagem e MD5 por tabela, compara com o manifesto e mede contra o RTO |
| `restore-check.mjs --env <env> --scratch --already-restored --stats-file <foto.json> [--started-at <ISO>]` | caminho A: não baixa nem restaura; confere que o banco restaurado não está vazio e não é de versão mais velha que a origem, compara com a fotografia e mede o tempo desde `--started-at` |

Nos dois modos, `restore-check.mjs` recusa alvo que seja banco registrado em `bindings.json` ou o mesmo servidor de `DATABASE_URL`.

Segurança: segredos só por variável de ambiente (PEM gravado em arquivo 0600 temporário e apagado); nada em argv; plaintext só em pasta temporária removida ao final; `BACKUP_TEST_DUMP_FILE` (gancho de teste) é proibido com `BACKUP_ENV=production`.

## Postgres da Vertra: o que o cliente precisa
| Exigência | Como os scripts tratam |
|---|---|
| TLS `verify-full` com certificado de cliente | `pgEnv` (`infra/scripts/lib/pg.mjs`) exporta `PGSSLMODE=verify-full`, `PGSSLROOTCERT`, `PGSSLCERT` e `PGSSLKEY` a partir de `DB_SSL_CA_PEM`, `DB_SSL_CERT_PEM`, `DB_SSL_KEY_PEM` (ou `RESTORE_DB_SSL_*`), em arquivos 0600 (a libpq recusa chave legível por outros) |
| PEM no formato que o painel entrega | `normalizarPem` segue a mesma regra do runtime (`normalizePem` em `packages/db/src/tls.ts`): aceita PEM normal, uma linha com `\n` escapado, PEM achatado com espaços, base64 do PEM inteiro e valor entre aspas |
| Senha | só em `PGPASSWORD` no ambiente do processo filho, nunca em argv |
| Versão | PostgreSQL 18: `pg_dump`, `pg_restore` e `psql` precisam ser da major 18 ou mais nova (`postgresql-client-18`). `backup-pg.mjs` recusa pg_dump mais velho que o servidor; `restore-check.mjs` recusa pg_restore ou alvo mais velhos que a origem (`toolVersionProblem`, `pgMajor`) |
| Binários fora do PATH | `PG_DUMP_BIN`, `PG_RESTORE_BIN`, `PSQL_BIN` |

**Bug corrigido nesta revisão:** `restore-check.mjs` chamava `pg_restore` sem o arquivo do dump; o pg_restore lia a entrada padrão vazia e o ensaio falharia. Agora o arquivo decifrado é o último argumento, e o teste (`infra/tests/fixtures/fake-pg.mjs`) recusa a chamada sem arquivo.

## Limites da Vertra para snapshot e restauração
- `restore_snapshot` **sobrescreve o recurso de origem** se `target_id` for omitido. No ensaio, `target_id` é **obrigatório** e aponta para o banco descartável. Nunca use o ID de `ln-prod-db` em nenhum campo.
- A restauração roda em segundo plano (202 com `job_id`); acompanhe com `get_snapshot_job` (`resource_id` = o banco de destino, `wait_seconds` até 25). Enquanto roda, escritas no destino respondem 409 `RESTORE_IN_PROGRESS`.
- Restaurações são espaçadas: 120 s por banco e 60 s por usuário (429 `RESTORE_COOLDOWN` com `details.retry_after`).
- `create_snapshot`: no máximo 1 a cada 3 min por recurso (429 com `retry_after`); se não terminar em cerca de 90 s, responde 202 com `job_id`.
- Falhas possíveis do job: `SNAPSHOT_EXCEEDS_STORAGE` (o destino precisa de disco e RAM suficientes), `SNAPSHOT_VERSION_NEWER` (destino com Postgres mais velho), `SNAPSHOT_ENGINE_MISMATCH`, `SNAPSHOT_IMPORT_FAILED`, `SNAPSHOT_CORRUPTED`, `SNAPSHOT_TIMEOUT`.

## Execução
- Agendamento: `infra/github-workflows/backup.yml` (modelo; cron a cada 6 h, **inativo** enquanto as Actions do produto estiverem desligadas), ou rotina OpenBot local equivalente. O GitHub desativa agendamentos de repositório público após 60 dias sem atividade e pode atrasar: **não confiar só nele**, por isso a sonda de frescor.
- Migração de produção só roda com backup fresco (`migrate.mjs` chama a sonda).

## Critérios da ADR-012 e situação
| Critério | Situação |
|---|---|
| Dump não abre sem a chave (teste negativo) | **Testado** com chave GPG descartável (`infra/tests/backup.test.mjs`) |
| Cliente certo para a Vertra (verify-full, PEM 0600, PEM do painel, versão, arquivo do dump no pg_restore) | **Testado sem servidor** com psql, pg_dump e pg_restore falsos que exigem essas condições (`infra/tests/backup-vertra.test.mjs`) |
| Falha do job gera alerta em até 15 min (falha forçada) | **Lógica testada** (backup velho, ausente e adulterado reprovam); falta ligar a rotina de 15 min e provar o alerta ponta a ponta |
| Ensaio em homologação: restaurar em instância nova; contagens e checksums iguais; tempo ≤ RTO | **Não executado.** Runbook abaixo |
| RPO 6 h / RTO 4 h | **a comprovar** no ensaio; sem número medido não há compromisso |

## Runbook do ensaio de restauração (só staging)

### Pré-requisitos
- Máquina do operador com Node 22+, `postgresql-client-18` (`psql --version` mostra 18.x) e o repositório na raiz.
- Variáveis do banco de **staging**: `DATABASE_URL`, `DB_SSL_CA_PEM`, `DB_SSL_CERT_PEM`, `DB_SSL_KEY_PEM` (o banco registrado para `staging` em `infra/vertra/bindings.json`).
- Chave Vertra com `snapshots:read`, `snapshots:write`, `databases:read` e permissão de criar e remover **um** banco descartável no workspace de staging.
- Um registro do ensaio (data, operador, IDs usados, horários) para a evidência.
- Conferir os IDs duas vezes: o do banco de staging e o do descartável. **Se algum ID for o de `ln-prod-db`, pare.**

### Caminho A: snapshot da Vertra → banco descartável
1. **Congelar escritas no staging:** `LN_FACTORY_PAUSED=1` e `LN_SOCIAL_PAUSED=1` nos workers de staging (ou `stop_app` no worker de staging) e nenhuma publicação manual durante o ensaio. A fotografia e o snapshot só batem sem escrita concorrente.
2. **Fotografar a origem:** `node infra/scripts/pg-stats.mjs --env staging --out <pasta-segura>/foto-staging.json`. Guarde `tabelas` e `serverVersionNum` da saída.
3. **Tirar o snapshot:** `create_snapshot { scope: "databases", resource_id: "<id do banco de staging>" }`. Se vier 202, acompanhe com `get_snapshot_job { resource_id: "<id do banco de staging>", job_id, wait_seconds: 25 }` até `ready`. Anote o `snapshot_id` (`list_snapshots`) e o horário.
4. **Criar o banco descartável:** PostgreSQL 18 **novo e vazio**, no workspace de staging, com disco e RAM pelo menos iguais aos do staging (senão `SNAPSHOT_EXCEEDS_STORAGE`). Nome sugerido: `ln-restore-ensaio-<AAAAMMDD>`. Anote o ID.
5. **Restaurar no descartável:** anote o horário (ISO, UTC) e chame `restore_snapshot { scope: "databases", resource_id: "<id do banco de staging>", snapshot_id: "<snapshot_id>", target_id: "<id do descartável>" }`. **`target_id` nunca pode faltar**: sem ele a Vertra sobrescreve o banco de origem.
6. **Acompanhar:** `get_snapshot_job { resource_id: "<id do descartável>", job_id, wait_seconds: 25 }`, repetindo até `ready`. Em `failed`, registre `reason` e `details` e pare (códigos em "Limites da Vertra").
7. **Conferir:** com as credenciais do **descartável** em `RESTORE_DATABASE_URL`, `RESTORE_DB_SSL_CA_PEM`, `RESTORE_DB_SSL_CERT_PEM` e `RESTORE_DB_SSL_KEY_PEM` (de `get_connection_info` do descartável), rode
   `node infra/scripts/restore-check.mjs --env staging --scratch --already-restored --stats-file <pasta-segura>/foto-staging.json --started-at <horário do passo 5>`.
   `ok: true` = contagens e MD5 iguais, versão compatível e tempo dentro do RTO; `diffs` lista as tabelas que diferem.
8. **Registrar:** RTO = `minutes` da saída do passo 7; RPO = idade do snapshot diário mais recente no momento do ensaio (o snapshot manual do passo 3 mede só o procedimento). Anexe a saída JSON ao registro.
9. **Limpar:** remover o banco descartável (só o ID do descartável, conferido de novo), apagar a fotografia e descongelar o staging.

### Caminho B: pg_dump cifrado → banco descartável
Precisa de um destino para o dump. Enquanto o destino externo não for contratado, use uma **pasta local** do operador como `BACKUP_DEST` (vale só para o ensaio, não como backup externo).
1. **Congelar escritas no staging** (passo A1).
2. **Backup:** `BACKUP_ENV=staging BACKUP_DEST=<pasta ou s3://...> BACKUP_GPG_PUBKEY_PEM=<chave pública> node infra/scripts/backup-pg.mjs --stats`, com `DATABASE_URL` e `DB_SSL_*` do staging. Anote o horário.
3. **Banco descartável:** criar um PostgreSQL 18 novo e vazio (passo A4) e exportar `RESTORE_DATABASE_URL` e `RESTORE_DB_SSL_*` dele.
4. **Restaurar e conferir:** `GNUPGHOME=<chaveiro com a chave privada> BACKUP_DEST=<o mesmo do passo 2> node infra/scripts/restore-check.mjs --env staging --scratch`. O script confere os hashes, a versão do alvo e do pg_restore e que o alvo está vazio; restaura, compara com o manifesto e mede o tempo.
5. **Registrar:** RTO = `minutes` da saída mais o tempo de criar o descartável (anotado à parte); RPO = intervalo do agendamento (6 h) mais o atraso observado pela sonda de frescor.
6. **Teste negativo:** tentar decifrar o dump num chaveiro sem a chave privada e confirmar que falha.
7. **Limpar:** remover o descartável, apagar o dump local e o chaveiro temporário, descongelar o staging.

### Depois do ensaio
- Atualizar a tabela "Critérios da ADR-012" com os números medidos e a data.
- Se o RTO medido passar de 4 h, levar ao Founder (banco maior, snapshot da Vertra como caminho principal, ou alvo revisto).

## Não verificado
`pg_dump`/`pg_restore`/`psql` reais contra a Vertra (não há PostgreSQL nesta máquina; os testes usam binários falsos que conferem TLS, PEM e argumentos); cifra de dumps grandes; custo e provedor do destino; comportamento do `aws s3` (CLI não testada); PITR e tempo de restauração da Vertra.

## Vínculo ambiente/banco e integridade (parecer do QA, ft-infra-ci-staging.md)
O QA bloqueou três pontos; tratamento (testes em `infra/tests/backup.test.mjs`):
1. **Migração e backup ligados ao destino real.** `infra/vertra/bindings.json` registra, por ambiente, o host e o nome do banco (dados não secretos; o host da Vertra contém o ID do banco). `migrate.mjs` exige `--env` **e** `APP_ENV` iguais **e** `DATABASE_URL` apontando para o banco registrado; `backup-pg.mjs` recusa banco diferente do registrado; o manifesto grava `source.host/database`. Ambiente sem vínculo (valores nulos) é **recusado**. Preencher por PR no provisionamento.
2. **Objeto íntegro, não só a data do ponteiro.** A sonda confere `latest` x manifesto, ambiente, banco de origem, data no futuro, tamanho do objeto e, na migração de produção, o **SHA-256 do objeto cifrado**. Ponteiro recente sem dump, dump de outro banco, objeto truncado ou adulterado: reprovam.
3. **CI não fica verde sem migrar.** `ci.yml`: `npm run migrate -w @ln/db` **sem `--if-present`**, seguido de `verify-migrations.mjs` (migrações aplicadas == journal do repositório). `checks` e `migrations` precisam ser **checagens obrigatórias** no ruleset de `main` (`main-required-checks.json`, arquivo do Security/R0-03: pedido registrado). Os dois workflows só rodam com a variável de repositório `LN_ACTIONS_ENABLED == 'true'`, além de as Actions estarem desligadas.
Ainda **não verificado**: nada disso contra um PostgreSQL ou bucket reais. `restore-check.mjs` também recusa como alvo qualquer banco registrado em `bindings.json`.
