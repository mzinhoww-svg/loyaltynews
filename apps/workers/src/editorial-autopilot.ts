// Fábrica AUTÔNOMA em produção (decisão do proprietário, 05/12/2026): coleta → runFactory (triagem, rascunho, checagem de fatos por OUTRO
// provedor, revisão) → publicação pelas rotas de SERVIÇO do web (trigger 'worker'), sem revisão humana quando todas as regras automáticas passam.
// Nada aqui afrouxa regra: o gate determinístico, a checagem em provedor distinto com todos os claims `pass`, o bloqueio de conteúdo SIMULADO,
// o bloqueio de conteúdo sensível e a conferência do hash do recibo continuam no pipeline, em publishApproved E no servidor.
//
// Liga só com as quatro flags do resolvedor (ADR-022): editorialCollector + editorialPipeline + modelosHabilitados + publicacaoAutonoma
// (publicacaoPortal, já ligada em produção, também é exigida pela publicação: sem ela a rodada nem gasta modelo).
// Fontes: as HABILITADAS no CMS (estado das fontes no banco, o mesmo que o Studio edita); nada é habilitado nem desabilitado aqui.
// Controles de operação (ambiente do worker):
//   LN_FACTORY_PAUSED=1          parada de emergência: a rodada não roda (lido a cada rodada)
//   LN_FACTORY_MAX_DAILY=4       teto de PUBLICAÇÕES por dia (dia de São Paulo), contado no banco (trilha editorial), nunca em memória
//   LN_FACTORY_MAX_DAILY_ATTEMPTS teto de matérias que entram no pipeline (gastam modelo) por dia; padrão 3 × LN_FACTORY_MAX_DAILY
//   LN_FACTORY_INTERVAL_MIN=120  intervalo entre rodadas; LN_FACTORY_FIRST_DELAY_MIN=10 espera depois da subida
//   LN_MODEL_POLICY              caminho de outra política (padrão: @ln/modelops/policy-producao)
//   ANTHROPIC_API_KEY            texto na API da Anthropic (padrão quando presente): triagem/contexto em LN_MODEL_TRIAGE (padrão
//                                claude-haiku-5-5), rascunho em LN_MODEL_DRAFT (padrão claude-opus-5-5); mesmo BudgetGate/ledger PostgreSQL
//   OPENROUTER_API_KEY           provedor INDEPENDENTE para checagem de fatos e revisão (regra: provedor distinto do redator), com portão de
//                                saldo; sem ele (ou sem saldo) a rodada não redige nada. Sem ANTHROPIC_API_KEY, o OpenRouter faz tudo (como antes)
//   LN_FABRICA_API_URL           URL base do web (ex.: https://loyaltynews.com.br) para as rotas de serviço
//   LN_FABRICA_SERVICE_TOKEN     segredo do serviço (o web guarda só o SHA-256 em LN_FABRICA_SERVICE_TOKEN_SHA256)
//   NEXT_PUBLIC_SITE_URL / LN_SITE_URL  URL pública do Portal (URL da matéria)
// Duas instâncias do worker: trava consultiva de sessão no PostgreSQL; quem não pega a trava pula a rodada.
import type { Db } from '@ln/auth';
import type { FlagName, FlagState } from '@ln/contracts';
import {
  createServicePublishingPort, isSimulatedContent, publishApproved, purgeRawText, runDeterministicChecks, type ArticleRecord, type Collector, type EditorialStore, type HttpTransport, type ModelGateway as EditorialModelGateway,
  type ChatTransport, type PublishingPort, type PublishRow, type SourceRegistry,
} from '@ln/editorial';
import policyRaw from '@ln/modelops/policy-producao';
import {
  ANTHROPIC_PRICES, BudgetGate, DEFAULT_DRAFT_MODEL, DEFAULT_TRIAGE_MODEL, PostgresLedgerStore, buildModelGateway, createAnthropicMessages, createOpenRouterCreditsReader, gateConfigFromPolicy,
  loadPolicyFile, reverifyPolicy, validatePolicy, type AnthropicMessagesApi, type ModelPolicy, type SqlDatabase,
} from '@ln/modelops';
import { PgEditorialStore } from './editorial-store';
import { createModelopsTransport, runEditorialFactory, type AnthropicTransportOptions, type ModelopsTransportOptions } from './editorial-factory';

export const AUTOPILOT_FLAGS = ['editorialCollector', 'editorialPipeline', 'modelosHabilitados', 'publicacaoAutonoma'] as const satisfies readonly FlagName[];
export const AUTOPILOT_ARTICLE_ACTION = 'factory.autopilot.article';
export const AUTOPILOT_PUBLISH_SLOT_ACTION = 'factory.autopilot.publish_slot';
export const AUTOPILOT_TARGET = 'factory-autopilot';
/** Trava consultiva de sessão (pg_try_advisory_lock): uma rodada por vez entre instâncias. */
export const AUTOPILOT_LOCK_KEY = 7_010_101;
export const DEFAULT_MAX_DAILY = 4;
export const DEFAULT_INTERVAL_MIN = 120;
export const DEFAULT_FIRST_DELAY_MIN = 10;
/** Brasil sem horário de verão desde 2019: o dia editorial começa às 03:00 UTC. */
const SAO_PAULO_OFFSET_MS = 3 * 3_600_000;

type Env = Record<string, string | undefined>;

export interface AutopilotHooks {
  /** Depois da aprovação, antes da publicação (ex.: ilustração). Erro é registrado e a publicação segue sem ela. */
  illustrate?: (article: ArticleRecord) => Promise<void>;
  /** Depois da publicação confirmada no registro editorial (ex.: redes sociais). Erro é só registrado. */
  onPublished?: (article: ArticleRecord, row: PublishRow) => Promise<void>;
}

export interface AutopilotLock { tryAcquire(): Promise<null | (() => Promise<void>)> }

/** Trava com conexão dedicada do pool (a trava de sessão precisa da MESMA conexão para soltar). */
export function pgAdvisoryLock(pool: { connect(): Promise<{ query(sql: string, params?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>; release(): void }> }, key = AUTOPILOT_LOCK_KEY): AutopilotLock {
  return {
    async tryAcquire() {
      const client = await pool.connect();
      try {
        const r = await client.query('select pg_try_advisory_lock($1) as ok', [key]);
        if (r.rows[0]?.['ok'] !== true) { client.release(); return null; }
      } catch (e) { client.release(); throw e; }
      return async () => {
        try { await client.query('select pg_advisory_unlock($1)', [key]); } finally { client.release(); }
      };
    },
  };
}

export interface AutopilotConfig {
  paused: boolean; maxDaily: number; maxDailyAttempts: number; intervalMs: number; firstDelayMs: number;
  apiUrl: string | null; serviceToken: string | null; siteBaseUrl: string | null;
}

const posInt = (v: string | undefined, dflt: number, name: string): number => {
  if (v === undefined || v.trim() === '') return dflt;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${name} inválido: precisa ser inteiro >= 0`);
  return n;
};

export function autopilotConfig(env: Env): AutopilotConfig {
  const maxDaily = posInt(env['LN_FACTORY_MAX_DAILY'], DEFAULT_MAX_DAILY, 'LN_FACTORY_MAX_DAILY');
  return {
    paused: env['LN_FACTORY_PAUSED'] === '1' || env['LN_FACTORY_PAUSED']?.toLowerCase() === 'true',
    maxDaily,
    maxDailyAttempts: posInt(env['LN_FACTORY_MAX_DAILY_ATTEMPTS'], maxDaily * 3, 'LN_FACTORY_MAX_DAILY_ATTEMPTS'),
    intervalMs: Math.max(1, posInt(env['LN_FACTORY_INTERVAL_MIN'], DEFAULT_INTERVAL_MIN, 'LN_FACTORY_INTERVAL_MIN')) * 60_000,
    firstDelayMs: posInt(env['LN_FACTORY_FIRST_DELAY_MIN'], DEFAULT_FIRST_DELAY_MIN, 'LN_FACTORY_FIRST_DELAY_MIN') * 60_000,
    apiUrl: env['LN_FABRICA_API_URL']?.trim().replace(/\/+$/, '') || null,
    serviceToken: env['LN_FABRICA_SERVICE_TOKEN']?.trim() || null,
    siteBaseUrl: (env['NEXT_PUBLIC_SITE_URL'] ?? env['LN_SITE_URL'])?.trim().replace(/\/+$/, '') || null,
  };
}

/** Início do dia de São Paulo (ms UTC) que contém `now`. */
export function saoPauloDayStart(now: Date): number {
  const local = new Date(now.getTime() - SAO_PAULO_OFFSET_MS);
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) + SAO_PAULO_OFFSET_MS;
}

/** Contagem no banco (trilha editorial) desde `sinceMs`. */
async function countSince(store: EditorialStore, action: string, sinceMs: number): Promise<{ count: number; targets: Set<string> }> {
  const targets = new Set<string>();
  let count = 0;
  for (const a of await store.listAudit()) {
    if (a.action !== action) continue;
    targets.add(a.target);
    if (Date.parse(a.at) >= sinceMs) count++;
  }
  return { count, targets };
}

/** Transporte HTTP para as rotas de serviço do web (Bearer de servidor; nunca sessão humana). */
export function serviceHttpTransport(apiUrl: string, token: string, fetchImpl: typeof fetch = fetch): HttpTransport {
  return async (r) => {
    const res = await fetchImpl(`${apiUrl}${r.path}`, {
      method: r.method,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json' },
      ...(r.body !== undefined ? { body: JSON.stringify(r.body) } : {}),
      signal: AbortSignal.timeout(30_000),
    });
    const body: unknown = await res.json().catch(() => null);
    return { status: res.status, body };
  };
}

export function loadProductionPolicy(env: Env): ModelPolicy {
  const check = env['LN_MODEL_POLICY'] ? loadPolicyFile(env['LN_MODEL_POLICY']) : validatePolicy(policyRaw);
  if (!check.ok) throw new Error(`política de modelos inválida: ${check.errors.join('; ')}`);
  return check.policy as ModelPolicy;
}

export interface AutopilotTickReport {
  ran: boolean;
  skipped?: 'paused' | 'locked' | 'daily_cap' | 'portal_flag_off' | 'not_configured' | 'simulated_client' | 'no_independent_provider' | 'busy';
  detail?: string;
  articles: Array<{ articleId: string; sourceId: string; status: string; publication: PublishRow['outcome'] | 'not_attempted'; code?: string; url?: string }>;
  haltedBy?: string | null;
}

export interface EditorialAutopilotOptions {
  db: Db;
  flags: (f: FlagName) => boolean;
  env?: Env;
  hooks?: AutopilotHooks;
  /** Trava entre instâncias. Padrão do main: pgAdvisoryLock(pool). Ausente = sem trava (só teste ou instância única). */
  lock?: AutopilotLock;
  log?: (line: string) => void;
  now?: () => Date;
  fetchImpl?: typeof fetch;
  // ---- injeções de teste (o main não passa nenhuma) ----
  store?: EditorialStore;
  /** Gateway pronto do Editorial (teste). Em produção: modelops real (política reverificada + ledger PostgreSQL + portão de saldo). */
  modelGateway?: EditorialModelGateway;
  port?: PublishingPort;
  /** SDK da Anthropic falso (teste). Produção: `new Anthropic()` (ANTHROPIC_API_KEY). */
  anthropicMessages?: AnthropicMessagesApi;
  /** Transporte de outro provedor para checagem/revisão (teste). Produção: OpenRouter com chave e saldo. */
  independent?: ChatTransport;
  collector?: Collector;
  registry?: SourceRegistry;
}

export interface EditorialAutopilot { tick(): Promise<AutopilotTickReport>; stop(): void }

/** Gateway do OpenRouter (política reverificada contra a listagem pública, cliente real, portão de saldo, ledger PostgreSQL). */
async function openRouterGateway(o: EditorialAutopilotOptions, env: Env, now: Date): Promise<{ gateway?: ModelopsTransportOptions; problem?: string }> {
  if (!env['OPENROUTER_API_KEY']?.trim()) return { problem: 'OPENROUTER_API_KEY ausente' };
  const verified = await reverifyPolicy(loadProductionPolicy(env), o.fetchImpl ?? fetch, now);
  for (const p of verified.problems) (o.log ?? console.log)(`[workers] fábrica autônoma: política: ${p}`);
  if (!verified.zdrVerifiedModelIds.length) return { problem: 'nenhum modelo com ZDR verificado na listagem pública agora' };
  const built = buildModelGateway({ OPENROUTER_API_KEY: env['OPENROUTER_API_KEY'] }, {
    policy: verified.policy, db: o.db as unknown as SqlDatabase, flags: { modelosHabilitados: true }, mode: 'production', ...(o.fetchImpl ? { fetchImpl: o.fetchImpl } : {}),
  });
  // nunca roda com o cliente simulado: o texto SIMULADO seria bloqueado de qualquer forma, mas aqui nem se gasta a rodada
  if (!built.real) return { problem: 'cliente do OpenRouter não é o real (política sem production_enabled ou sem chave)' };
  // saldo conferido ANTES de redigir: sem saldo a checagem independente falharia depois do rascunho já pago
  const balance = await createOpenRouterCreditsReader(env['OPENROUTER_API_KEY']!.trim(), o.fetchImpl ?? fetch)().catch(() => null);
  if (balance === null || balance < MIN_OPENROUTER_BALANCE_USD) return { problem: `saldo do OpenRouter ${balance === null ? 'ilegível' : `US$ ${balance.toFixed(2)}`} abaixo de US$ ${MIN_OPENROUTER_BALANCE_USD}` };
  return { gateway: { deps: built.deps, mode: 'production', qualifiedModelIds: verified.qualifiedModelIds, zdrVerifiedModelIds: verified.zdrVerifiedModelIds, now: () => new Date() } };
}

/** Saldo mínimo do OpenRouter para a checagem independente de uma rodada (centavos bastam com os modelos baratos da política). */
export const MIN_OPENROUTER_BALANCE_USD = 0.5;

type Composition = { anthropic?: AnthropicTransportOptions; gateway?: ModelopsTransportOptions; problem?: string; skip?: 'simulated_client' | 'no_independent_provider' };

/**
 * Composição de produção dos modelos de texto. Com ANTHROPIC_API_KEY: rascunho/triagem na Anthropic (LN_MODEL_DRAFT, LN_MODEL_TRIAGE) e
 * checagem/revisão em OUTRO provedor (OpenRouter, se houver chave e saldo). Sem provedor independente a rodada NÃO redige (o rascunho pago
 * seria bloqueado na checagem): a regra de checagem por provedor distinto não afrouxa. Sem ANTHROPIC_API_KEY: só OpenRouter, como antes.
 */
async function productionComposition(o: EditorialAutopilotOptions, env: Env, now: Date): Promise<Composition> {
  const policy = loadProductionPolicy(env);
  const independentReady = async (): Promise<{ transport?: ChatTransport; problem?: string }> => {
    if (o.independent) return { transport: o.independent };
    const g = await openRouterGateway(o, env, now);
    return g.gateway ? { transport: createModelopsTransport(g.gateway) } : { problem: g.problem ?? 'sem provedor independente' };
  };
  if (env['ANTHROPIC_API_KEY']?.trim() || o.anthropicMessages) {
    const draftModel = env['LN_MODEL_DRAFT']?.trim() || DEFAULT_DRAFT_MODEL;
    const triageModel = env['LN_MODEL_TRIAGE']?.trim() || DEFAULT_TRIAGE_MODEL;
    for (const m of [draftModel, triageModel]) if (!ANTHROPIC_PRICES[m]) return { problem: `modelo ${m} sem preço conhecido (LN_MODEL_DRAFT/LN_MODEL_TRIAGE)`, skip: 'simulated_client' };
    const ind = await independentReady();
    if (!ind.transport) return { problem: `checagem de fatos exige provedor distinto da Anthropic: ${ind.problem}`, skip: 'no_independent_provider' };
    const gate = new BudgetGate(gateConfigFromPolicy(policy), new PostgresLedgerStore(o.db as unknown as SqlDatabase));
    return { anthropic: { deps: { messages: o.anthropicMessages ?? createAnthropicMessages(), gate }, draftModel, triageModel, independent: ind.transport } };
  }
  const g = await openRouterGateway(o, env, now);
  return g.gateway ? { gateway: g.gateway } : { problem: g.problem ?? 'sem gateway', skip: 'simulated_client' };
}

/**
 * Liga a Fábrica autônoma. Devolve null quando alguma das quatro flags está desligada (nada é agendado).
 * Cada rodada: parada de emergência → trava → teto diário (banco) → política/gateway → runFactory (produção, sem assertFactoryEnvironment:
 * este é o caminho de produção do worker; o CLI avulso segue restrito ao staging) → publicação das aprovadas, uma a uma, com vaga no banco.
 */
export function startEditorialAutopilot(o: EditorialAutopilotOptions, schedule = true): EditorialAutopilot | null {
  if (!AUTOPILOT_FLAGS.every((f) => o.flags(f))) return null;
  const env = o.env ?? process.env;
  const log = o.log ?? ((l: string) => console.log(l));
  const now = o.now ?? (() => new Date());
  const store = o.store ?? new PgEditorialStore(o.db);
  let running = false;
  let stopped = false;
  let first: ReturnType<typeof setTimeout> | null = null;
  let interval: ReturnType<typeof setInterval> | null = null;

  const tick = async (): Promise<AutopilotTickReport> => {
    if (running || stopped) return { ran: false, skipped: 'busy', articles: [] };
    running = true;
    try {
      const cfg = autopilotConfig(env);
      if (cfg.paused) { log('[workers] fábrica autônoma: PAUSADA (LN_FACTORY_PAUSED=1); rodada não executada'); return { ran: false, skipped: 'paused', articles: [] }; }
      if (!o.flags('publicacaoPortal')) { log('[workers] fábrica autônoma: publicacaoPortal desligada; rodada não executada (nada seria publicado)'); return { ran: false, skipped: 'portal_flag_off', articles: [] }; }
      const missing = [!cfg.siteBaseUrl && 'NEXT_PUBLIC_SITE_URL/LN_SITE_URL', !o.port && !cfg.apiUrl && 'LN_FABRICA_API_URL', !o.port && !cfg.serviceToken && 'LN_FABRICA_SERVICE_TOKEN'].filter(Boolean);
      if (missing.length) { log(`[workers] fábrica autônoma: configuração ausente (${missing.join(', ')}); rodada não executada`); return { ran: false, skipped: 'not_configured', detail: missing.join(','), articles: [] }; }
      const release = o.lock ? await o.lock.tryAcquire() : async () => {};
      if (!release) { log('[workers] fábrica autônoma: outra instância está na rodada; pulando'); return { ran: false, skipped: 'locked', articles: [] }; }
      try {
        return await round(cfg);
      } finally {
        await release();
      }
    } catch (e) {
      log(`[workers] fábrica autônoma: rodada falhou: ${e instanceof Error ? e.message : String(e)}`);
      return { ran: false, detail: e instanceof Error ? e.message : String(e), articles: [] };
    } finally {
      await purgeRawText(store, now()).catch(() => undefined); // prazo do texto bruto (a coleta contínua não roda junto com esta)
      running = false;
    }
  };

  const round = async (cfg: AutopilotConfig): Promise<AutopilotTickReport> => {
    const t = now();
    const dayStart = saoPauloDayStart(t);
    const published = await countSince(store, AUTOPILOT_PUBLISH_SLOT_ACTION, dayStart);
    const attempts = await countSince(store, AUTOPILOT_ARTICLE_ACTION, dayStart);
    const remaining = Math.min(cfg.maxDaily - published.count, cfg.maxDailyAttempts - attempts.count);
    const report: AutopilotTickReport = { ran: true, articles: [] };
    // 1) aprovadas de rodadas anteriores que não chegaram a publicar (web fora do ar, p. ex.): tenta antes de redigir novas
    const pending = (await store.listArticles()).filter((a) => a.status === 'aprovado' && attempts.targets.has(a.articleId)).map((a) => a.articleId);
    // 2) novas matérias, dentro do teto do dia
    const fresh: Array<{ articleId: string; sourceId: string; status: string }> = [];
    if (remaining > 0) {
      let comp: Composition = {};
      if (!o.modelGateway) {
        comp = await productionComposition(o, env, t);
        if (!comp.gateway && !comp.anthropic) {
          log(`[workers] fábrica autônoma: sem modelos de texto: ${comp.problem}; nada redigido nesta rodada`);
          report.skipped = comp.skip ?? 'simulated_client'; report.detail = comp.problem;
        }
      }
      const { gateway, anthropic } = comp;
      if (gateway || anthropic || o.modelGateway) {
        const flags: Partial<FlagState> = { editorialCollector: true, editorialPipeline: true, modelosHabilitados: true, publicacaoPortal: true, publicacaoAutonoma: true };
        const fr = await runEditorialFactory({
          db: o.db, flags, dryRun: false, options: { maxArticles: remaining },
          ...(anthropic ? { anthropic } : gateway ? { gateway } : { modelGateway: o.modelGateway!, persistentLedger: true }),
          ...(o.collector ? { collector: o.collector } : {}), ...(o.registry ? { registry: o.registry } : {}), ...(o.now ? { now: o.now } : {}),
        });
        report.haltedBy = fr.haltedBy;
        for (const a of fr.articles) {
          await store.appendAudit({ at: now().toISOString(), userId: null, action: AUTOPILOT_ARTICLE_ACTION, target: a.articleId, detail: `${a.status}; fonte ${a.sourceId}` });
          fresh.push({ articleId: a.articleId, sourceId: a.sourceId, status: a.status });
        }
        if (fr.haltedBy) log(`[workers] fábrica autônoma: rodada interrompida pelo pipeline: ${fr.haltedBy}`);
        if (fr.deferred.length) log(`[workers] fábrica autônoma: ${fr.deferred.length} item(ns) coletado(s) ficam para a próxima rodada`);
      }
    } else {
      report.skipped = 'daily_cap';
      log(`[workers] fábrica autônoma: teto diário atingido (publicadas ${published.count}/${cfg.maxDaily}, tentativas ${attempts.count}/${cfg.maxDailyAttempts}); nada novo redigido`);
    }
    const port = o.port ?? createServicePublishingPort(serviceHttpTransport(cfg.apiUrl!, cfg.serviceToken!, o.fetchImpl));
    const candidates = [...pending.map((articleId) => ({ articleId, sourceId: '-', status: 'aprovado' })), ...fresh];
    for (const c of candidates) {
      const row: AutopilotTickReport['articles'][number] = { ...c, publication: 'not_attempted' };
      report.articles.push(row);
      const rec = await store.getArticle(c.articleId);
      if (rec?.status === 'aprovado') {
        if (c.sourceId === '-') row.sourceId = rec.evidences[0]?.sourceId ?? '-';
        // vaga de publicação reservada no banco (trava + contagem na mesma transação): o teto vale entre instâncias e reinícios
        const slot = await store.reserveRead({ action: AUTOPILOT_PUBLISH_SLOT_ACTION, target: AUTOPILOT_TARGET, atMs: now().getTime(), max: cfg.maxDaily, windowMs: now().getTime() - dayStart + 1 });
        if (!slot.allowed) { row.code = 'daily_cap'; log(line(row)); continue; }
        if (o.hooks?.illustrate) await illustrateSafely(store, rec, o.hooks.illustrate, log);
        const pub = await publishApproved({ store, port, siteBaseUrl: cfg.siteBaseUrl!, flags: { publicacaoPortal: true, publicacaoAutonoma: true }, trigger: 'worker' }, { onlyIds: [c.articleId] });
        const pr = pub.rows[0];
        if (pr) {
          row.publication = pr.outcome; if (pr.code) row.code = pr.code; if (pr.url) row.url = pr.url;
          if (pr.outcome === 'published' && o.hooks?.onPublished) {
            const after = await store.getArticle(c.articleId);
            try { await o.hooks.onPublished(after ?? rec, pr); } catch (e) { log(`[workers] fábrica autônoma: onPublished falhou para ${c.articleId}: ${e instanceof Error ? e.message : String(e)}`); }
          }
        }
        if (pub.haltedBy) { log(line(row)); log(`[workers] fábrica autônoma: publicação interrompida: ${pub.haltedBy}`); report.haltedBy = pub.haltedBy; break; }
      }
      log(line(row));
    }
    await store.appendAudit({ at: now().toISOString(), userId: null, action: 'factory.autopilot.run', target: AUTOPILOT_TARGET, detail: `${report.articles.length} matéria(s); publicadas: ${report.articles.filter((a) => a.publication === 'published').length}; parada: ${report.haltedBy ?? 'não'}` });
    return report;
  };

  if (schedule) {
    const cfg = autopilotConfig(env); // valida os números já na subida
    first = setTimeout(() => {
      void tick();
      interval = setInterval(() => void tick(), cfg.intervalMs);
    }, cfg.firstDelayMs);
  }
  return {
    tick,
    stop() {
      stopped = true;
      if (first) clearTimeout(first);
      if (interval) clearInterval(interval);
    },
  };
}

/**
 * Ilustração NUNCA bloqueia a publicação: se o gancho falha (ex.: OpenRouter/flux 402) ou deixa o rascunho reprovável no gate
 * (ilustração gerada sem a conferência humana dos limites de uso, ADR-018), o registro volta ao que era antes. Sem imagem própria,
 * o Portal mostra a ilustração conceitual da biblioteca do Brandkit por editoria (só exibição; nada gravado na matéria).
 */
export async function illustrateSafely(store: EditorialStore, before: ArticleRecord, illustrate: (a: ArticleRecord) => Promise<void>, log: (l: string) => void): Promise<'illustrated' | 'reverted' | 'unchanged'> {
  const restore = async (why: string) => {
    await store.putArticle(before);
    log(`[workers] fábrica autônoma: ilustração descartada para ${before.articleId} (${why}); segue com a ilustração padrão do Brandkit`);
    return 'reverted' as const;
  };
  try {
    await illustrate(before);
  } catch (e) {
    const now = await store.getArticle(before.articleId);
    if (now && JSON.stringify(now) !== JSON.stringify(before)) return restore(`falhou: ${e instanceof Error ? e.message : String(e)}`);
    log(`[workers] fábrica autônoma: ilustração falhou para ${before.articleId} (segue com a ilustração padrão do Brandkit): ${e instanceof Error ? e.message : String(e)}`);
    return 'unchanged';
  }
  const after = await store.getArticle(before.articleId);
  if (!after?.draft || JSON.stringify(after) === JSON.stringify(before)) return 'unchanged';
  if (after.status !== 'aprovado' || isSimulatedContent(after.draft)) return restore('status ou conteúdo alterado');
  const chk = runDeterministicChecks(after.draft, after.evidences, { notices: after.notices?.map((n) => n.text) ?? [] });
  if (chk.verdict !== 'pass') return restore(`gate: ${chk.findings.map((f) => f.code).join(',')}`);
  return 'illustrated';
}

/** Uma linha por matéria, sem texto da matéria: id, fonte, status editorial, resultado da publicação. */
export const line = (r: AutopilotTickReport['articles'][number]): string =>
  `[workers] fábrica autônoma: ${r.articleId} fonte=${r.sourceId} status=${r.status} publicação=${r.publication}${r.code ? ` código=${r.code}` : ''}${r.url ? ` url=${r.url}` : ''}`;
