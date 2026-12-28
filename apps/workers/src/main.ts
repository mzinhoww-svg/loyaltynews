// Processo de workers (build: dist/index.js; `node dist/index.js`). Ambiente: DATABASE_URL, REDIS_URL (obrigatórios).
import { startLinkedInPendencias } from './linkedin-pendencias';
import { drizzle } from 'drizzle-orm/node-postgres';
import IORedis from 'ioredis';
import { Pool } from 'pg';
import { Queue } from 'bullmq';
import { schema } from '@ln/db';
import { anyPemSet, pgPoolConfig, selfCheckPemSet } from '@ln/db/tls';
import { errLine, installOutputFilter, installProcessGuards, onClientError } from '@ln/db/safe-log';
import type { Db } from '@ln/auth';
import { flushAdDelivery, type AdRedis } from './ad-redis';
import { startAttemptRetention } from './attempt-retention';
import { religadasDoAmbiente, startBatimento } from './batimento';
import { startLeadRetention } from './lead-retention';
import { startAuditIpRetention } from './audit-ip-retention';
import { roundLogLine, startEditorialCollector } from './editorial-collector';
import { startAgendaCollector } from './agenda-collector';
import { migrateOnBoot } from './migrate-boot';
import { ACERVO_LOCK_KEY, pgAdvisoryLock, productionComposition, startEditorialAutopilot } from './editorial-autopilot';
import { createAnthropicTransport } from './editorial-factory';
import { createLlmGateway } from '@ln/editorial';
import { providerChainFromEnv, providerChainLine } from './provider-reader';
import { describeHeartbeat, startAdRedisWatch, type HeartbeatRedis } from './ad-redis-watch';
import type { Db as IntelDb } from '@ln/intelligence';
import { createHandlers } from './handlers';
import { handlersForQueues, policyLines, queuePolicyProblems } from './queue-guard';
import { isQueueEnabled, QUEUE_DECISIONS, QUEUE_NAMES, type QueueName } from './queues';
import { redisTlsOptions } from './redis-tls';
import { startIntelligenceAlerts } from './intelligence-alerts';
import { workerFlagResolver } from './worker-flags';
import { startIntelligenceReread } from './intelligence-reread';
import { startIntelligenceDiscovery } from './intelligence-discovery';
import { bootIntelligenceSeed } from './intelligence-seed-boot';
import { bootExecutiveCards, executiveChangesTask } from './executivos';
import { bootParidades } from './paridades-boot';
import { bootProgramas } from './programas-boot';
import { bootEstudos } from './estudos-boot';
import { bootHistoricoProgramas } from './programas-historico-boot';
import { bootReclassificacaoEditorias } from './editorias-reclassificacao';
import { startReavaliacaoEditorial } from './reavaliacao-editorial';
import { BullQueueSink, startReconciler, startWorkers } from './runtime';
import { socialOnPublishedFromEnv } from './social-autopost';
import { PgUploadLedger } from './upload-ledger-pg';
import { PgEditorialStore } from './editorial-store';
import { repararFotosPublicadas } from './foto-publicada-reparo';
import { backfillImageBank, createImageBankHooks, medirFotoCom, ownHostsFrom, PgImageBank } from './image-bank';
import { fetchPhotoBytes, miniaturaJpeg } from '@ln/growth/article-photo';
import { createImageJudge, imageJudgeEnabled } from './image-judge';
import { aplicarAprovacoes } from './fontes-aprovadas';
import { startOpsLog } from './ops-log';
import { MOTOR_SCHEDULE, motorHealthTask, pgMotorLock, startMotor, type MotorTask } from './motor';
import { consolidateCampaignsTask, radarSyncTask } from './campaign-sync';
import { hotLaneTask } from './radar-hot-lane';
import { historicoCurado, intelProductsTask } from './intel-products';
import { backfillTask } from './radar-backfill';
import { ruleWatchTask } from './rule-watch';
import { clientReportsTask } from './client-reports';
import { regulatoryTask } from './regulatory-monitor';
import { GA4_SCHEDULE, ga4MotorTasks } from './ga4-collector';
import { memoryWatchdogConfig, startMemoryWatchdog } from './memory-watchdog';
import { runsFactory, runsIntelligence, workerRole, type WorkerRole } from './worker-role';
import { CHILD_ENV, heapArgFor, RELIGADAS_ENV, runSupervisor, shouldSupervise } from './supervisor';
import { spawn } from 'node:child_process';

// Incidente de 23/11: nenhum erro de conexão pode sair com o objeto inteiro (ca/cert/key do TLS). C4: filtro de PEM na saída; C2: rejeição/exceção sem tratamento sai com 1.
installOutputFilter();
installProcessGuards();

async function main() {
  const { DATABASE_URL, REDIS_URL } = process.env;
  if (!DATABASE_URL || !REDIS_URL) {
    console.error('[workers] DATABASE_URL e REDIS_URL são obrigatórios');
    process.exit(1);
  }
  // ADR-022: flag inválida (nome desconhecido, flag sem decisão para o ambiente) NÃO sobe com tudo desligado:
  // recusa a subida e diz qual flag, como o web. O guard-env no start é a primeira barreira; esta é a do processo.
  let flags: ReturnType<typeof workerFlagResolver>;
  try {
    flags = workerFlagResolver(process.env);
  } catch (e) {
    console.error(errLine('[workers] subida recusada: flags inválidas (ADR-022)', e));
    process.exit(1);
  }

  // Papel do processo (incidente de 08/12): completo (padrão), fabrica (sem o motor do Intelligence) ou motor (só o Intelligence).
  let role: WorkerRole;
  try {
    role = workerRole(process.env);
  } catch (e) {
    console.error(errLine('[workers] subida recusada', e));
    process.exit(1);
  }
  const fab = runsFactory(role);
  const intel = runsIntelligence(role);
  console.log(`[workers] papel: ${role}`);

  // ADR-002: toda fila declarada tem destino (handler `on` ou desligamento `off` com motivo). Fila órfã derruba a subida.
  // DP-118: com a flag intelligencePessoas (produção por commit), as pessoas citadas nas matérias publicadas entram no Intelligence pela fila `entidades`
  const queueHandlers = createHandlers(process.env, flags);
  const queueProblems = queuePolicyProblems(QUEUE_DECISIONS, queueHandlers);
  if (queueProblems.length) {
    console.error(`[workers] subida recusada: política de filas inválida:\n - ${queueProblems.join('\n - ')}`);
    process.exit(1);
  }
  console.log(`[workers] filas: ${policyLines(QUEUE_DECISIONS).join('; ')}`);
  // Confere os PEM de verdade ANTES de conectar e diz QUAL variável falhou (só nomes, classes de erro e fatos estruturais; nunca o conteúdo).
  // Falha = o processo sai com a causa clara em vez de repetir "no start line" a cada tentativa de conexão.
  let tlsOk = true;
  for (const [prefix, active] of [['DB_SSL', anyPemSet(process.env, 'DB_SSL')], ['REDIS_SSL', anyPemSet(process.env, 'REDIS_SSL') || REDIS_URL.startsWith('rediss:')]] as const) {
    if (!active) continue;
    const r = selfCheckPemSet(process.env, prefix);
    for (const l of r.lines) console.log(`[workers] TLS ${r.ok ? '' : 'PROBLEMA: '}${l}`);
    if (!r.ok) tlsOk = false;
  }
  if (!tlsOk) {
    console.error('[workers] TLS inválido: veja as linhas "TLS PROBLEMA" acima (variável, erro e formato recebido)');
    process.exit(1);
  }
  let poolConfig: ReturnType<typeof pgPoolConfig>;
  let redisTls: ReturnType<typeof redisTlsOptions>;
  try {
    poolConfig = pgPoolConfig(process.env, { max: 8 }); // TLS + certificado de cliente (DB_SSL_*_PEM)
    redisTls = redisTlsOptions(process.env); // rediss:// + REDIS_SSL_*_PEM
  } catch (e) {
    console.error(errLine('[workers] configuração de TLS inválida', e));
    process.exit(1);
  }
  const pool = new Pool(poolConfig);
  pool.on('error', onClientError('[workers] pg (conexão ociosa)')); // C1: sem ouvinte o Node imprime o erro inteiro, com o objeto do TLS
  // Incidente de 08/12: cada trava consultiva (Fábrica e 10 tarefas do motor, 12 com as 2 do GA4) segura uma conexão dedicada enquanto o trabalho usa o pool.
  // No mesmo pool (max 8), 8 travas tomavam todas as conexões e o trabalho esperava para sempre: tudo parou sem erro.
  // As travas ficam num pool PRÓPRIO, com folga para todas ao mesmo tempo; o pool de trabalho nunca é consumido por elas.
  const lockPool = new Pool({ ...poolConfig, max: 14 });
  lockPool.on('error', onClientError('[workers] pg (travas, conexão ociosa)'));
  // DP-126: migrações pendentes aplicadas pelo próprio worker quando LN_DB_MIGRATE_ON_BOOT=on (antes de qualquer job usar o banco)
  await migrateOnBoot({ env: process.env, pool, log: (l) => (l.includes('FALHOU') ? console.error(l) : console.log(l)) });
  const db = drizzle(pool, { schema }) as unknown as Db;
  // L-11: alertas, falhas e erros também vão para o banco (`ops.log`), porque a Vertra não exporta logs
  startOpsLog(new PgEditorialStore(db));
  // Fontes aprovadas pelo proprietário (DP-125): habilita só as que nunca tiveram estado no CMS; falha aqui não derruba o worker.
  await aplicarAprovacoes(new PgEditorialStore(db)).then(
    (rows) => { for (const r of rows) console.log(`[fontes] ${r.sourceId}: ${r.outcome}${r.reason ? ` (${r.reason})` : ''}`); },
    (e: unknown) => console.error(`[fontes] aprovações não aplicadas: ${e instanceof Error ? e.message : String(e)}`),
  );
  const connection = new IORedis(REDIS_URL, { maxRetriesPerRequest: null, ...redisTls }); // exigido pelo BullMQ nos workers
  connection.on('error', onClientError('[workers] redis'));

  const sink = new BullQueueSink(connection);
  const workers = fab ? startWorkers({ connection, db, handlers: handlersForQueues(QUEUE_DECISIONS, queueHandlers) }) : null;
  const reconciler = !fab ? null : startReconciler({
    db,
    sink,
    onResult: (r) => console.log('[workers] reconciliador', JSON.stringify(r)),
    onError: (e) => console.error(errLine('[workers] reconciliador falhou', e)),
  });
  // entrega dos anúncios: Redis → ad_delivery_daily a cada minuto (sub-conta em caso de falha, nunca infla)
  const adFlush = !fab ? null : setInterval(() => {
    flushAdDelivery(connection as unknown as AdRedis, db)
      .then((r) => { if (r.rows) console.log('[workers] entrega de anúncios gravada', JSON.stringify(r)); })
      .catch((e) => console.error(errLine('[workers] flush de anúncios falhou', e)));
  }, 60_000);
  // auditoria de perda do Redis do ad server (C1): batida ln:ad:hb a cada minuto + espelho no PostgreSQL; perda/regressão/indisponibilidade abre lacuna.
  // Conexão PRÓPRIA e sem fila offline: com Redis fora, o comando falha rápido (a conexão do BullMQ espera para sempre) e isso conta como indisponibilidade.
  const hbRedis = new IORedis(REDIS_URL, { maxRetriesPerRequest: 1, enableOfflineQueue: false, connectTimeout: 1500, ...redisTls });
  hbRedis.on('error', onClientError('[workers] redis (batida do ad server)'));
  // sem fila offline o comando falha enquanto a conexão não está pronta: espera até 3 s para a subida não parecer indisponibilidade do Redis
  await new Promise<void>((resolve) => { const t = setTimeout(resolve, 3000); hbRedis.once('ready', () => { clearTimeout(t); resolve(); }); });
  const adWatch = !fab ? null : startAdRedisWatch({
    db,
    redis: hbRedis as unknown as HeartbeatRedis,
    onResult: (r) => { if (r.state !== 'healthy') console.log('[workers] auditoria do dedupe de anúncios:', describeHeartbeat(r)); },
    onError: (e) => console.error(errLine('[workers] batida do ad server falhou', e)),
  });
  // retenção do limite de tentativas (auth_attempt): na subida e por hora apaga o que passou de 24 h sem bloqueio vigente (LGPD)
  const attemptRetention = !fab ? null : startAttemptRetention({
    db,
    onResult: (r) => { if (r.antigas) console.log('[workers] retenção de tentativas de login:', JSON.stringify(r)); },
    onError: (e) => console.error(errLine('[workers] retenção de tentativas falhou', e)),
  });
  // retenção do lead comercial (DP-55): não convertido 12 meses após o último contato; descartado 30 dias após o descarte; convertido nunca
  const leadRetention = !fab ? null : startLeadRetention({
    db,
    onResult: (r) => { if (r.naoConvertidos || r.descartados) console.log('[workers] retenção de leads:', JSON.stringify(r)); },
    onError: (e) => console.error(errLine('[workers] retenção de leads falhou', e)),
  });
  // retenção do código de IP do audit_log (decisão do PM 25/11): anula audit_log.ip depois de 12 meses, na subida e por dia; a linha e o resto do registro ficam
  const auditIpRetention = !fab ? null : startAuditIpRetention({
    db,
    onResult: (n) => { if (n) console.log('[workers] retenção do IP da auditoria: anulados', n); },
    onError: (e) => console.error(errLine('[workers] retenção do IP da auditoria falhou', e)),
  });
  // releitura das páginas oficiais de diretoria (Intelligence): DESLIGADA por padrão; só liga com LN_INTELLIGENCE_REREAD=on, LN_REREAD_SEED e a flag intelligencePessoas (ADR-022)
  const intelDbPort = { query: async (sql: string, params?: unknown[]) => ({ rows: (await pool.query(sql, params)).rows }) } as unknown as IntelDb;
  // flags de produto resolvidas na subida (ADR-022): releitura exige intelligencePessoas; reserva por provedor exige leitorViaProvedor
  // DP-118: carga idempotente do conjunto PÚBLICO na subida (só com a flag intelligencePessoas; marcador por versão, trava entre instâncias, conexão única para BEGIN/COMMIT)
  const seedBoot = !intel ? Promise.resolve() : bootIntelligenceSeed({
    flags,
    connect: async () => {
      const c = await pool.connect();
      return { db: { query: async (sql: string, params?: unknown[]) => ({ rows: (await c.query(sql, params)).rows }) } as unknown as IntelDb, release: () => c.release() };
    },
  }).catch((e) => { console.error(errLine('[workers] carga do conjunto do Intelligence falhou', e)); });
  // DP-138: cards de executivos (foto, trajetória, segmento) depois do conjunto público; mesmo padrão de marcador e trava
  void seedBoot.then(() => (!intel ? undefined : bootExecutiveCards({
    flags,
    connect: async () => {
      const c = await pool.connect();
      return { db: { query: async (sql: string, params?: unknown[]) => ({ rows: (await c.query(sql, params)).rows }) } as unknown as IntelDb, release: () => c.release() };
    },
  }))).catch((e) => { console.error(errLine('[workers] carga dos cards de executivos falhou', e)); });
  // DP-141: fichas iniciais de /programas (só cria slug que não existe; o Studio manda depois). Só com a flag lnProgramas.
  // Depois das fichas, o histórico de mudanças desde 2022 (só em programas da carga; idempotente).
  const conectarProgramas = async () => {
    const c = await pool.connect();
    return { db: { query: async (sql: string, params?: unknown[]) => ({ rows: (await c.query(sql, params)).rows }) } as never, release: () => c.release() };
  };
  void bootProgramas({ flags, connect: conectarProgramas })
    .catch((e) => { console.error(errLine('[workers] carga das fichas de programas falhou', e)); })
    .then(() => bootHistoricoProgramas({ flags, connect: conectarProgramas }))
    .catch((e) => { console.error(errLine('[workers] carga do histórico dos programas falhou', e)); });
  // 28/12/2026: estudos em PDF com data marcada (só com LN_ESTUDOS_CHAVE; cria slug que não existe, o portal abre no dia)
  void bootEstudos({ connect: conectarProgramas })
    .catch((e) => { console.error(errLine('[workers] carga dos estudos falhou', e)); });
  // 22/12/2026: paridades com página oficial (carga única; o Studio manda depois). Espera o conjunto do Intelligence, dono da tabela intel_settings
  void seedBoot.then(() => (!intel ? undefined : bootParidades({ connect: conectarProgramas })))
    .catch((e) => { console.error(errLine('[workers] carga das paridades falhou', e)); });
  // 17/12/2026: reclassificação de editorias das matérias já publicadas (só articles.editoria; recibo intacto; idempotente)
  void bootReclassificacaoEditorias({ connect: conectarProgramas })
    .catch((e) => { console.error(errLine('[workers] reclassificação de editorias falhou', e)); });
  // 17/12/2026: limpa NUL (\u0000) já gravado em json do Editorial; com ele, todo ->> da tabela falha (22P05) e a Fábrica para
  void (async () => {
    const { db, release } = await conectarProgramas();
    try {
      for (const t of ['editorial_article', 'editorial_audit']) {
        const r = await (db as unknown as { query: (s: string) => Promise<{ rows: unknown[] }> }).query(`UPDATE ${t} SET record = replace(record::text, '\\u0000', '')::json WHERE strpos(record::text, '\\u0000') > 0 RETURNING 1`) as { rowCount?: number; rows: unknown[] };
        console.log(`[workers] limpeza de NUL em ${t}: ${r.rowCount ?? r.rows.length} linha(s)`);
      }
    } finally { release(); }
  })().catch((e) => { console.error(errLine('[workers] limpeza de NUL falhou', e)); });
  // 17/12/2026: reavaliação NÃO destrutiva das barradas (nota 0–100 sem modelo, fila de revisão do Studio); subida + a cada 6 h
  startReavaliacaoEditorial({ connect: conectarProgramas, onError: (e) => console.error(errLine('[workers] reavaliação editorial falhou', e)) });
  const reread = !intel ? null : startIntelligenceReread({ db: intelDbPort, flags, ready: seedBoot });
  // alertas das watchlists quando um Move é confirmado: DESLIGADO por padrão (LN_INTELLIGENCE_ALERTS=on e a flag intelligencePessoas pelo resolvedor)
  const alerts = !intel ? null : startIntelligenceAlerts({ db: intelDbPort, flags });
  // varredura semanal de pessoas e empresas novas nas evidências oficiais da semana (mesmas chaves da releitura)
  const discovery = !intel ? null : startIntelligenceDiscovery({
    db: intelDbPort, store: new PgEditorialStore(db), flags, ready: seedBoot,
    // modelo de triagem com o MESMO ledger persistente e teto mensal da Fábrica; sem chave/política válida = só regras
    gateway: () => { const c = productionComposition({ db }, process.env); return c.anthropic ? createLlmGateway(createAnthropicTransport(c.anthropic)) : undefined; },
  });
  // Fábrica AUTÔNOMA (decisão do proprietário 05/12/2026): coleta → pipeline → publicação pelas rotas de serviço, só com as flags
  // editorialCollector + editorialPipeline + modelosHabilitados + publicacaoAutonoma; parada: LN_FACTORY_PAUSED=1; teto: LN_FACTORY_MAX_DAILY
  // Redes sociais depois da publicação (DP-115): LinkedIn (página Loyalty News, só channels ['linkedin']) com a flag `linkedin`, MLABS_MCP_TOKEN,
  // LN_SOCIAL_PAUSED e LN_SOCIAL_MAX_DAILY; Instagram só com MLABS_INSTAGRAM_PROFILE_ID. Falha é só registrada: nunca bloqueia nem desfaz a publicação.
  const social = socialOnPublishedFromEnv(process.env, { ledger: new PgUploadLedger(db) });
  // Banco de imagens próprio (pedido do proprietário, 07/12/2026): povoado na subida com as fotos já publicadas; matéria aprovada sem imagem
  // recebe a foto do banco que casa com as etiquetas antes de publicar; cada matéria publicada com foto entra no banco. Nunca trava a publicação.
  const imageBankStore = new PgEditorialStore(db);
  const imageBank = new PgImageBank(db);
  const ownHosts = ownHostsFrom(process.env);
  // Checagem de relevância da foto (17/12/2026): o modelo de triagem recusa banner/arte de evento/foto sem relação e a Fábrica cai no próximo
  // passo (banco → imagem da editoria). Sem chave/política válida ou LN_IMAGE_JUDGE=off: sem juiz, como antes.
  let judgeComp: ReturnType<typeof productionComposition>['anthropic'];
  try { judgeComp = fab && imageJudgeEnabled(process.env) ? productionComposition({ db }, process.env).anthropic : undefined; } catch { judgeComp = undefined; }
  const judge = judgeComp ? createImageJudge({ deps: judgeComp.deps, model: judgeComp.triageModel, baixar: async (u) => miniaturaJpeg(await fetchPhotoBytes(u)) }) : undefined;
  const pequena = medirFotoCom((u) => fetchPhotoBytes(u));
  const bankHooks = createImageBankHooks({ store: imageBankStore, bank: imageBank, ownHosts, pequena, ...(judge ? { judge } : {}) });
  if (fab) console.log(`[workers] relevância da imagem: ${judge ? 'ligada (modelo de triagem)' : 'desligada (sem modelo ou LN_IMAGE_JUDGE=off)'}`);
  if (fab) void backfillImageBank({ db, store: imageBankStore, bank: imageBank, ownHosts })
    .then((r) => console.log(`[workers] banco de imagens: ${r.lidas} foto(s) publicada(s) lida(s), ${r.novas} nova(s) no banco`))
    .catch((e) => console.error(errLine('[workers] banco de imagens: carga das fotos publicadas falhou', e)))
    // 22/12/2026: troca as fotos ruins, repetidas ou ausentes das matérias no ar (só articles.imagem; uma vez por matéria)
    .then(() => repararFotosPublicadas({ connect: conectarProgramas, store: imageBankStore, bank: imageBank, ownHosts, pequena, ...(judge ? { judge } : {}) }))
    .catch((e) => console.error(errLine('[workers] reparo de fotos falhou', e)));
  let autopilot: ReturnType<typeof startEditorialAutopilot> = null;
  if (fab) try {
    autopilot = startEditorialAutopilot({
      db, flags, lock: pgAdvisoryLock(lockPool), acervoLock: pgAdvisoryLock(lockPool, ACERVO_LOCK_KEY),
      hooks: {
        illustrate: bankHooks.illustrate,
        onPublished: async (article) => {
          try { await bankHooks.collect(article); } catch (e) { console.error(errLine('[workers] banco de imagens: guardar a foto publicada falhou', e)); }
          await social.onPublished(article);
        },
        onDuplicates: social.onDuplicates,
      },
    });
  } catch (e) {
    console.error(errLine('[workers] fábrica autônoma NÃO ligada (configuração inválida)', e));
  }
  if (autopilot) console.log(`[workers] fábrica autônoma ligada (coleta das fontes habilitadas no CMS → pipeline → publicação automática); redes depois da publicação: ${social.channels.join(', ')}`);
  if (autopilot) console.log(`[workers] leitura via provedor (DP-127): ${providerChainLine(process.env)}`);
  // matéria publicada que perdeu o gancho (resposta atrasada, reinício) tenta o LinkedIn de novo; toda matéria normal fica com post ou motivo
  const pendencias = autopilot ? startLinkedInPendencias({ store: new PgEditorialStore(db), ledger: new PgUploadLedger(db), postar: social.onPublished }) : null;
  // coleta contínua sem modelo (caixa de pautas): DESLIGADA por padrão; só com a flag editorialCollector do resolvedor (ADR-022).
  // Com a Fábrica autônoma ligada ela NÃO sobe: guardaria os itens novos na caixa sem rascunho e a Fábrica os veria como já coletados.
  const collector = autopilot || !fab ? null : startEditorialCollector({
    db,
    flags,
    onResult: (r) => console.log('[workers] coleta:', roundLogLine(r)),
    onError: (e) => console.error(errLine('[workers] coleta falhou', e)),
    onAlert: (line) => console.error(`[workers] ALERTA coleta: ${line}`),
  });
  if (collector) console.log('[workers] coleta contínua ligada (caixa de pautas, sem modelo)');
  // agenda de eventos (DP-126): semente + Panrotas (só a página de cada evento; a lista deles é vedada pelo robots.txt), uma vez por dia
  const agenda = !fab ? null : startAgendaCollector({
    db,
    flags,
    onResult: (_r, linha) => console.log(`[workers] ${linha}`),
    onError: (e) => console.error(errLine('[workers] agenda falhou', e)),
  });
  if (agenda) console.log('[workers] coleta da agenda de eventos ligada (diária)');
  // batimento: saúde verificável do processo e alerta de falha definitiva (lido por GET /api/status/workers); só lê as filas
  const ligadas = fab ? QUEUE_NAMES.filter(isQueueEnabled) : [];
  const contadas = new Map(ligadas.map((nome) => {
    const q = new Queue(nome, { connection });
    q.on('error', onClientError(`[workers] fila ${nome} (batimento)`));
    return [nome, q] as const;
  }));
  const batimento = !fab || !workers ? null : startBatimento({
    redis: hbRedis,
    ligadas,
    religadas: religadasDoAmbiente(process.env[RELIGADAS_ENV]),
    filas: () => workers!.workers.filter((w) => w.isRunning()).map((w) => w.name),
    falhasDe: async (fila) => {
      const q = contadas.get(fila as QueueName)!;
      const [total, [recente]] = await Promise.all([q.getFailedCount(), q.getFailed(0, 0)]);
      return { total, ultimaEm: recente?.finishedOn ?? null };
    },
    onError: (e) => console.error(errLine('[workers] batimento falhou', e)),
  });
  // Motor do Intelligence (Fase 0): agenda persistente em engine_runs; radar a cada 15 min sem depender de alguém abrir o Studio.
  // Sem modelo nem API tarifada. Parada: LN_MOTOR_PAUSED=1.
  const bootAt = new Date();
  // GA4 (Mídia Kit, cartões de audiência): só com GA4_PROPERTY_ID e GA4_SERVICE_ACCOUNT_JSON; sem elas as tarefas nem entram no motor
  const ga4 = ga4MotorTasks({ db, env: process.env });
  const motorTasks: MotorTask[] = [
    { ...MOTOR_SCHEDULE[0], run: (at) => radarSyncTask(db, at) },
    { ...MOTOR_SCHEDULE[2], run: (at) => consolidateCampaignsTask(db, at) },
    hotLaneTask({ db }),
    { ...MOTOR_SCHEDULE[4], run: (at) => intelProductsTask(db, at, historicoCurado(at)) },
    backfillTask({ db }),
    (() => { const reader = providerChainFromEnv(process.env); return ruleWatchTask({ db, ...(reader ? { reader } : {}) }); })(),
    { ...MOTOR_SCHEDULE[7], run: (at) => clientReportsTask(db, at) },
    { ...MOTOR_SCHEDULE[8], run: (at) => regulatoryTask(db, at) },
    executiveChangesTask({ db: intelDbPort }),
    ...ga4.tasks,
    motorHealthTask({
      db, bootAt, onAlert: (l) => console.error(`[workers] ${l}`),
      watched: () => [...MOTOR_SCHEDULE.filter((t) => t.name !== 'motor.saude'), ...(ga4.tasks.length ? GA4_SCHEDULE : [])],
    }),
  ];
  const motor = !intel ? null : startMotor({ db, tasks: motorTasks, lock: pgMotorLock(lockPool), log: (l) => console.log(`[workers] ${l}`) });
  if (motor) console.log(`[workers] motor do Intelligence ligado: ${motorTasks.map((t) => `${t.name} a cada ${Math.round(t.everyMs / 60_000)} min`).join(', ')}`);
  if (motor) console.log(`[workers] ${ga4.line}`);
  else console.log('[workers] motor do Intelligence NÃO roda neste processo (LN_WORKER_ROLE=fabrica)');
  console.log(`[workers] no ar; filas com handler: ${workers?.workers.length ?? 0}`);

  // Parada calma: a mesma para SIGTERM e para o vigia de memória (que sai com 1 para a Vertra religar).
  let draining: Promise<void> | null = null;
  const drain = () => (draining ??= (async () => {
    reconciler?.stop();
    reread?.stop();
    alerts?.stop();
    discovery?.stop();
    collector?.stop();
    agenda?.stop();
    motor?.stop();
    autopilot?.stop();
    pendencias?.stop();
    if (adFlush) clearInterval(adFlush);
    adWatch?.stop();
    batimento?.stop();
    attemptRetention?.stop();
    leadRetention?.stop();
    auditIpRetention?.stop();
    memoryWatch?.stop();
    hbRedis.disconnect();
    await workers?.close();
    await Promise.all([...contadas.values()].map((q) => q.close()));
    await sink.close();
    connection.disconnect();
    await pool.end();
    await lockPool.end();
  })());
  const memoryWatch = startMemoryWatchdog({ config: memoryWatchdogConfig(process.env), drain, exit: (code) => process.exit(code) });
  const stop = async () => { await drain(); process.exit(0); };
  process.on('SIGTERM', () => void stop());
  process.on('SIGINT', () => void stop());
}

// Supervisor (teste no staging em 10/12/2026: a Vertra não religa o app que sai). O processo da Vertra roda o worker como filho e o religa.
if (shouldSupervise(process.env)) {
  const limitMb = memoryWatchdogConfig(process.env).limitMb;
  const sup = runSupervisor({
    spawnChild: (religadas) => spawn(process.execPath, [heapArgFor(limitMb), ...process.execArgv, process.argv[1]!], { stdio: 'inherit', env: { ...process.env, [CHILD_ENV]: '1', [RELIGADAS_ENV]: religadas.join(',') } }),
  });
  console.log(`[supervisor] worker rodando como processo filho (heap ${heapArgFor(limitMb)}); religa sozinho quando ele sai`);
  process.on('SIGTERM', () => sup.stop('SIGTERM'));
  process.on('SIGINT', () => sup.stop('SIGINT'));
} else {
  void main();
}
