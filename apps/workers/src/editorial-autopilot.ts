// Fábrica AUTÔNOMA em produção (decisão do proprietário, 05/12/2026): coleta → runFactory (triagem, rascunho, checagem de fatos por OUTRO
// MODELO — DP-116 —, revisão) → publicação pelas rotas de SERVIÇO do web (trigger 'worker'), sem revisão humana quando todas as regras automáticas passam.
// Nada aqui afrouxa regra: o gate determinístico, a checagem por modelo distinto do redator com todos os claims `pass`, o bloqueio de conteúdo SIMULADO,
// o bloqueio de conteúdo sensível e a conferência do hash do recibo continuam no pipeline, em publishApproved E no servidor.
//
// Liga só com as quatro flags do resolvedor (ADR-022): editorialCollector + editorialPipeline + modelosHabilitados + publicacaoAutonoma
// (publicacaoPortal, já ligada em produção, também é exigida pela publicação: sem ela a rodada nem gasta modelo).
// Fontes: as HABILITADAS no CMS (estado das fontes no banco, o mesmo que o Studio edita); nada é habilitado nem desabilitado aqui.
// Controles de operação (ambiente do worker):
//   LN_FACTORY_PAUSED=1          parada de emergência: a rodada não roda (lido a cada rodada)
//   LN_FACTORY_MAX_DAILY=4       teto de PUBLICAÇÕES por dia (dia de São Paulo), contado no banco (trilha editorial), nunca em memória
//   LN_FACTORY_MAX_DAILY_ATTEMPTS teto de matérias que entram no pipeline (gastam modelo) por dia; padrão 3 × LN_FACTORY_MAX_DAILY
//   LN_FACTORY_MAX_AGE_DAYS=7    item publicado na fonte há mais dias que isto não vira matéria (0 desliga)
//   LN_FACTORY_INTERVAL_MIN=120  intervalo entre rodadas; LN_FACTORY_FIRST_DELAY_MIN=10 espera depois da subida
//   LN_MODEL_POLICY              caminho de outra política (padrão: @ln/modelops/policy-producao)
//   ANTHROPIC_API_KEY            OBRIGATÓRIA: todo o texto na API da Anthropic (DP-116). Ausente = log `no_provider` e nada é redigido.
//                                OpenRouter não é usado nem consultado (sem pré-checagem de saldo).
//   LN_MODEL_DRAFT               rascunho (padrão claude-sonnet-5-5)
//   LN_MODEL_CHECK               checagem de fatos e revisão (padrão claude-opus-5-5); precisa ser MODELO diferente do redator
//   LN_MODEL_TRIAGE              triagem e contexto (padrão claude-haiku-5-5)
//                                Orçamento: BudgetGate com ledger PostgreSQL (teto US$ 50/mês, verba anthropic 42; o Opus da checagem/revisão
//                                conta na verba anthropic, não no sublimite de escalonamento de US$ 5), parada persistida e idempotência.
//   LN_FABRICA_API_URL           URL base do web (ex.: https://loyaltynews.com.br) para as rotas de serviço
//   LN_FABRICA_SERVICE_TOKEN     segredo do serviço (o web guarda só o SHA-256 em LN_FABRICA_SERVICE_TOKEN_SHA256)
//   NEXT_PUBLIC_SITE_URL / LN_SITE_URL  URL pública do Portal (URL da matéria)
// Duas instâncias do worker: trava consultiva de sessão no PostgreSQL; quem não pega a trava pula a rodada.
import type { Db } from '@ln/auth';
import type { FlagName, FlagState } from '@ln/contracts';
import { EDITORIAS } from '@ln/contracts';
import {
  createServicePublishingPort, isSimulatedContent, normalizeModelId, publishApproved, purgeRawText, runDeterministicChecks, type ArticleRecord, type Collector, type EditorialStore, type HttpTransport, type ModelGateway as EditorialModelGateway,
  type PublishingPort, type PublishRow, type ReaderPort, type SourceRegistry, BODY_MIN_WORDS,
  auditWhere, articlesWhere, recordRound, type Editoria, type Evidence,
} from '@ln/editorial';
import policyRaw from '@ln/modelops/policy-producao';
import {
  ANTHROPIC_PRICES, BudgetGate, DEFAULT_CHECK_MODEL, DEFAULT_DRAFT_MODEL, DEFAULT_TRIAGE_MODEL, PostgresLedgerStore, createAnthropicMessages, gateConfigFromPolicy,
  loadPolicyFile, monthKey, readMonthSpend, validatePolicy, type AnthropicMessagesApi, type ModelPolicy, type SqlDatabase,
} from '@ln/modelops';
import { PgEditorialStore } from './editorial-store';
import { APPROVED_ACTION, PUBLISHED_ACTION, factoryHealth, RUN_ACTION, runDetail, SKIP_ACTION, skipDetail, type SkipReason } from './factory-health';
import { ehModeloOpenCode, runEditorialFactory, type AnthropicTransportOptions } from './editorial-factory';
import { providerChainFromEnv } from './provider-reader';
import { aprovadasParaReentrada, interrompidasParaReentrada, limiteReentrada, marcarReentrada } from './reavaliacao-editorial';
import { restaurarPublicadas } from './publicada-regredida';
import { acervoConfig, FRANQUIA_ESGOTADA, contarElegiveisAcervo, decidirAcervo, gastoDoAcervo, montarLoteAcervo, podeGastar, type LerUsoOrcamento } from './acervo-retroativo';

/** Espera do acervo depois que a franquia do modelo acaba (a do OpenCode Go renova em janelas de 5 h). */
export const ACERVO_ESPERA_FRANQUIA_MS = 60 * 60_000;

const EDITORIA_SLUGS: ReadonlySet<string> = new Set(EDITORIAS.map((e) => e.slug));

/**
 * Qual sub-checagem de cópia barrou (campo e tamanho/taxa), para diagnóstico pelo log. Só mensagens do gate no formato fixo, que
 * trazem números e o id da fonte; nenhum texto da matéria ou da fonte passa por aqui.
 */
const COPY_MSG = /^(resumo copia trecho|subtitulo copia trecho|titulo copia trecho|\d+ palavras consecutivas idênticas|\d+% dos 5-gramas coincidem)/;
export function copyDetail(findings: ReadonlyArray<{ code: string; message: string }> | undefined): string {
  const parts = (findings ?? []).filter((f) => f.code === 'copy_literal' && COPY_MSG.test(f.message))
    .map((f) => f.message.replace(/ copia trecho da fonte .*$/, ':titulo_resumo').replace(/^(\d+) palavras consecutivas.*$/, 'seq=$1').replace(/^(\d+)% dos 5-gramas.*$/, 'taxa5=$1%'))
    .map((x) => x.replace(/^(resumo|subtitulo|titulo):titulo_resumo$/, '$1'));
  return parts.length ? ` cópia=[${[...new Set(parts)].join(';')}]` : '';
}

/**
 * Motivo da recusa do revisor (achados `editor_rejected`), para diagnóstico pelo log: até 4 motivos (e o total), uma linha cada, cortados em 160 caracteres.
 * O texto é a justificativa do revisor (não o corpo da matéria); quebras de linha e aspas saem para manter o log em uma linha.
 */
/** ` título="..."` (até 100 caracteres, uma linha) e ` motivo=antiga|fora_editorias|triagem` para itens barrados como fora do tema. */
export function offTopicDetail(title: string | undefined, findings: ReadonlyArray<{ code: string }> | undefined): string {
  const codes = new Set((findings ?? []).map((f) => f.code));
  const motivo = codes.has('stale_source') ? 'antiga' : codes.has('off_topic') ? 'fora_editorias' : 'triagem';
  const t = (title ?? '').replace(/\s+/g, ' ').replace(/"/g, "'").trim();
  return ` motivo=${motivo}${t ? ` título="${t.length > 100 ? `${t.slice(0, 99)}…` : t}"` : ''}`;
}

/** DP-131: origem pública (título + URL da fonte) de itens não publicados, para o proprietário auditar o que foi vetado. Nunca o texto. */
export function originDetail(ev: { title?: string; url?: string } | undefined): string {
  if (!ev) return '';
  const t = (ev.title ?? '').replace(/\s+/g, ' ').replace(/"/g, "'").trim();
  const u = (ev.url ?? '').trim();
  return `${t ? ` título="${t.length > 100 ? `${t.slice(0, 99)}…` : t}"` : ''}${/^https?:\/\/\S+$/.test(u) ? ` origem=${u}` : ''}`;
}

/**
 * Por que a checagem barrou (11/12/2026, pedido do proprietário de rever os barrados): códigos dos achados com contagem, sem texto da
 * matéria ou da fonte nem números. Ex.: ` achados=[veredito_fail:2;unsupported_metric:1]`.
 */
export function claimDetail(findings: ReadonlyArray<{ code: string; message: string }> | undefined): string {
  const cont = new Map<string, number>();
  for (const f of findings ?? []) {
    if (f.code === 'copy_literal' || f.code === 'editor_rejected' || f.code === 'not_relevant' || f.code === 'off_topic' || f.code === 'stale_source') continue;
    const m = /^veredito (fail|inconclusive)$/.exec(f.message);
    const k = (m ? `veredito_${m[1]}` : f.code).replace(/[^a-z0-9_]/gi, '').slice(0, 40);
    if (k) cont.set(k, (cont.get(k) ?? 0) + 1);
  }
  return cont.size ? ` achados=[${[...cont].map(([k, n]) => `${k}:${n}`).join(';')}]` : '';
}

/** O que a publicação precisa saber da matéria que saiu da Fábrica; `stages` e `numeroRetirado` dizem se ela foi corrigida. */
type Candidata = { articleId: string; sourceId: string; status: string; stages?: readonly string[]; numeroRetirado?: boolean };
/** Até 24/12/2026 os estágios se perdiam aqui, e a linha do log nunca mostrava que uma matéria tinha sido corrigida. */
const candidata = (a: Candidata): Candidata =>
  ({ articleId: a.articleId, sourceId: a.sourceId, status: a.status, ...(a.stages ? { stages: a.stages } : {}), ...(a.numeroRetirado ? { numeroRetirado: true } : {}) });

export function editorDetail(findings: ReadonlyArray<{ code: string; message: string }> | undefined): string {
  const todos = (findings ?? []).filter((f) => f.code === 'editor_rejected' && f.message.trim());
  const parts = todos.slice(0, 4)
    .map((f) => { const t = f.message.replace(/["[\]\s]+/g, ' ').trim(); return t.length > 160 ? `${t.slice(0, 159)}…` : t; });
  return parts.length ? ` revisor_motivos=${todos.length} revisor=[${parts.join(' | ')}]` : '';
}

export const AUTOPILOT_FLAGS = ['editorialCollector', 'editorialPipeline', 'modelosHabilitados', 'publicacaoAutonoma'] as const satisfies readonly FlagName[];
export const AUTOPILOT_ARTICLE_ACTION = 'factory.autopilot.article';
/** Item barrado antes de qualquer chamada de modelo (blog sem âncora primária): registrado, mas não conta como tentativa do dia. */
/** Bloqueio de triagem (antes da redação): `bloqueio:` só com not_relevant e/ou unanchored. */
export function isTriageBlock(code: string | undefined): boolean {
  const m = /^bloqueio:([a-z_,]+)/.exec(code ?? '');
  if (!m) return false;
  return (m[1] ?? '').split(',').every((b) => b === 'not_relevant' || b === 'unanchored');
}

export const AUTOPILOT_PREMODEL_ACTION = 'factory.autopilot.premodel';
export const AUTOPILOT_PUBLISH_SLOT_ACTION = 'factory.autopilot.publish_slot';
export const AUTOPILOT_TARGET = 'factory-autopilot';
/** Trava consultiva de sessão (pg_try_advisory_lock): uma rodada por vez entre instâncias. */
export const AUTOPILOT_LOCK_KEY = 7_010_101;
/** Trava própria do lote do acervo (21/12/2026): roda em paralelo à rodada da Fábrica, que dura mais que o intervalo do acervo. */
export const ACERVO_LOCK_KEY = 7_010_102;
export const DEFAULT_MAX_DAILY = 4;
export const DEFAULT_INTERVAL_MIN = 120;
export const DEFAULT_FIRST_DELAY_MIN = 10;
/** Atualidade: item publicado na fonte há mais que isto (dias) não vira matéria; 0 desliga o filtro. */
export const DEFAULT_MAX_AGE_DAYS = 7;
/** Brasil sem horário de verão desde 2019: o dia editorial começa às 03:00 UTC. */
const SAO_PAULO_OFFSET_MS = 3 * 3_600_000;

type Env = Record<string, string | undefined>;

export interface AutopilotHooks {
  /** Depois da aprovação, antes da publicação (ex.: ilustração). Erro é registrado e a publicação segue sem ela. */
  illustrate?: (article: ArticleRecord) => Promise<void>;
  /** Depois da publicação confirmada no registro editorial (ex.: redes sociais). Erro é só registrado. */
  onPublished?: (article: ArticleRecord, row: PublishRow) => Promise<void>;
  /**
   * DP-126: réplicas da rodada (a mesma história em outra fonte). Devolve as matérias que viraram "das mais replicadas"; as já
   * publicadas hoje passam de novo pelo onPublished (o LinkedIn é idempotente por matéria).
   */
  onDuplicates?: (dups: ReadonlyArray<{ of: string; sourceId?: string; reason: string }>, origemDe: (articleId: string) => Promise<string | undefined>) => Promise<string[]>;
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
  paused: boolean; maxDaily: number; maxDailyAttempts: number; intervalMs: number; firstDelayMs: number; maxAgeDays: number; minBodyWords: number;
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
    maxAgeDays: posInt(env['LN_FACTORY_MAX_AGE_DAYS'], DEFAULT_MAX_AGE_DAYS, 'LN_FACTORY_MAX_AGE_DAYS'),
    // DP-128 (proprietário, 07/12/2026): matéria com corpo de pelo menos 180 palavras (0 desliga)
    minBodyWords: posInt(env['LN_BODY_MIN_WORDS'], BODY_MIN_WORDS, 'LN_BODY_MIN_WORDS'),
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
/**
 * Fontes com problema na rodada, pelo nome (pedido do proprietário, 07/12/2026): toda fonte que não foi lida ou que teve página pulada,
 * com o estado e os códigos de pulo (`id:estado:codigo=n|codigo=n`). Só ids e códigos, nunca texto. Sem problema, nenhuma linha.
 */
export function collectProblemsLine(sources: Array<{ sourceId: string; status: string; evidences: number; skipped: Array<{ code: string }> }>): string | null {
  const rows = sources.filter((x) => x.status !== 'collected' || x.skipped.length > 0).map((x) => {
    const codes = new Map<string, number>();
    for (const k of x.skipped) codes.set(k.code, (codes.get(k.code) ?? 0) + 1);
    return `${x.sourceId}:${x.status}${codes.size ? `:${[...codes].map(([c, n]) => `${c}=${n}`).join('|')}` : ''}`;
  });
  return rows.length ? `[workers] fábrica autônoma: coleta fontes_com_problema=${rows.length} ${rows.join(',')}` : null;
}

/** Uma linha por rodada: quantas fontes foram lidas, o que veio novo, o que já era conhecido e os motivos de pulo mais frequentes. */
export function collectSummaryLine(sources: Array<{ sourceId: string; status: string; evidences: number; skipped: Array<{ code: string }>; known?: number }>, novos: number, duplicadas: number): string {
  const by = (st: string) => sources.filter((x) => x.status === st).length;
  const codes = new Map<string, number>();
  for (const x of sources) for (const k of x.skipped) codes.set(k.code, (codes.get(k.code) ?? 0) + 1);
  const top = [...codes].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c, n]) => `${c}=${n}`).join(',') || '-';
  const comItens = sources.filter((x) => x.evidences > 0).map((x) => `${x.sourceId}:${x.evidences}`).join(',') || '-';
  const conhecidas = sources.reduce((n, x) => n + (x.known ?? 0), 0);
  return `[workers] fábrica autônoma: coleta fontes=${sources.length} lidas=${by('collected')} erro=${by('error')} inelegiveis=${by('not_eligible')} paginas_lidas=${sources.reduce((n, x) => n + x.evidences - (x.known ?? 0), 0)} novas=${novos} conhecidas_sem_leitura=${conhecidas} duplicadas=${duplicadas} pulos=${top} com_paginas=${comItens}`;
}

/** Causa de um erro embrulhado (o erro de consulta do Drizzle esconde a mensagem do Postgres em `cause`). */
export function causeDetail(e: unknown): string {
  const c = e instanceof Error ? (e as Error & { cause?: unknown }).cause : undefined;
  if (!c) return '';
  const code = (c as { code?: unknown }).code;
  return ` | causa: ${c instanceof Error ? c.message : String(c)}${typeof code === 'string' ? ` (${code})` : ''}`.slice(0, 400);
}

async function countSince(store: EditorialStore, action: string, sinceMs: number): Promise<{ count: number; targets: Set<string> }> {
  const targets = new Set<string>();
  let count = 0;
  for (const a of await auditWhere(store, { actions: [action] })) {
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
      signal: AbortSignal.timeout(90_000), // 09/12: publicação com imagem passou de 30 s no web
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
  skipped?: 'paused' | 'locked' | 'daily_cap' | 'portal_flag_off' | 'not_configured' | 'no_provider' | 'bad_model_config' | 'no_independent_provider' | 'busy';
  detail?: string;
  articles: Array<{ articleId: string; sourceId: string; status: string; publication: PublishRow['outcome'] | 'not_attempted'; code?: string; url?: string; origin?: string; formato?: string; palavras?: number; palavrasFonte?: number; fontes?: number; /** vezes que a revisão devolveu a matéria para corrigir o texto */ correcoes?: number; /** a redação voltou para retirar número que a fonte não tem */ numeroRetirado?: boolean }>;
  haltedBy?: string | null;
}

export interface EditorialAutopilotOptions {
  db: Db;
  flags: (f: FlagName) => boolean;
  env?: Env;
  hooks?: AutopilotHooks;
  /** Trava entre instâncias. Padrão do main: pgAdvisoryLock(pool). Ausente = sem trava (só teste ou instância única). */
  lock?: AutopilotLock;
  /** Trava do lote do acervo (outra chave): sem ela o acervo usa `lock` e só roda fora da rodada da Fábrica. */
  acervoLock?: AutopilotLock;
  log?: (line: string) => void;
  now?: () => Date;
  fetchImpl?: typeof fetch;
  /** Só teste: rede do OpenCode Go (acervo). */
  opencodeFetch?: typeof fetch;
  // ---- injeções de teste (o main não passa nenhuma) ----
  store?: EditorialStore;
  /** Gateway pronto do Editorial (teste). Em produção: Anthropic (SDK oficial) + BudgetGate com ledger PostgreSQL. */
  modelGateway?: EditorialModelGateway;
  port?: PublishingPort;
  /** SDK da Anthropic falso (teste). Produção: `new Anthropic()` (ANTHROPIC_API_KEY). */
  anthropicMessages?: AnthropicMessagesApi;
  collector?: Collector;
  registry?: SourceRegistry;
  /** Serviço de leitura falso (teste). Produção: TavilyReader com LN_TAVILY_API_KEYS / LN_TAVILY_API_KEY. */
  reader?: ReaderPort;
  /** Fração do teto mensal usada (teste). Produção: ledger do mês (budget_reservations + OpenBot) sobre o teto da política. */
  usoOrcamento?: LerUsoOrcamento;
}

/**
 * DP-127 (proprietário, 07/12/2026): fontes com acesso 'via-provedor' (sites dos programas com robots.txt barrado para IP de nuvem ou sem
 * feed) são lidas pela cadeia de serviços (Tavily, reserva Firecrawl) quando há chave no ambiente (nunca no repositório).
 * Uma busca por fonte a cada LN_PROVEDOR_DESCOBERTA_H horas (padrão 12) e até 5 páginas por host por dia: cabe no plano gratuito.
 */
export function providerReading(env: NodeJS.ProcessEnv, injected?: ReaderPort): { reader?: ReaderPort; collectorOptions?: { dp31DiscoverEveryMs: number } } {
  const h = Number(env.LN_PROVEDOR_DESCOBERTA_H ?? '12');
  const collectorOptions = { dp31DiscoverEveryMs: (Number.isFinite(h) && h >= 0 ? h : 12) * 3_600_000 };
  if (injected) return { reader: injected, collectorOptions };
  const reader = providerChainFromEnv(env);
  return reader ? { reader, collectorOptions } : {};
}

export interface EditorialAutopilot { tick(): Promise<AutopilotTickReport>; /** Só o lote do acervo, fora da rodada (subida do worker). */ acervoAgora(): Promise<boolean>; stop(): void }

type Composition = { anthropic?: AnthropicTransportOptions; problem?: string; skip?: 'no_provider' | 'bad_model_config' | 'no_independent_provider' };

/**
 * Composição de produção dos modelos de texto (DP-116): tudo na Anthropic. Rascunho em LN_MODEL_DRAFT (Sonnet), checagem e revisão em
 * LN_MODEL_CHECK (Opus: modelo distinto = independente), triagem em LN_MODEL_TRIAGE (Haiku). Sem ANTHROPIC_API_KEY: `no_provider`, nada é
 * redigido. Modelo de checagem igual ao de rascunho: `no_independent_provider` (a checagem seria recusada depois do rascunho pago).
 */
export function productionComposition(o: Pick<EditorialAutopilotOptions, 'db' | 'anthropicMessages'>, env: Env): Composition {
  if (!env['ANTHROPIC_API_KEY']?.trim() && !o.anthropicMessages) return { problem: 'ANTHROPIC_API_KEY ausente', skip: 'no_provider' };
  const draftModel = env['LN_MODEL_DRAFT']?.trim() || DEFAULT_DRAFT_MODEL;
  const checkModel = env['LN_MODEL_CHECK']?.trim() || DEFAULT_CHECK_MODEL;
  const triageModel = env['LN_MODEL_TRIAGE']?.trim() || DEFAULT_TRIAGE_MODEL;
  // OpenCode Go (proprietário, 21/12/2026: "use modelo melhor lá, glm"): modelo fora da Anthropic roda na assinatura, se houver a chave
  const opencodeKey = env['LN_OPENCODE_API_KEY']?.trim();
  for (const m of [draftModel, checkModel, triageModel]) {
    if (ehModeloOpenCode(m) ? !opencodeKey : !ANTHROPIC_PRICES[m]) {
      return { problem: `modelo ${m} sem preço conhecido ou sem LN_OPENCODE_API_KEY (LN_MODEL_DRAFT/LN_MODEL_CHECK/LN_MODEL_TRIAGE)`, skip: 'bad_model_config' };
    }
  }
  if (normalizeModelId(checkModel) === normalizeModelId(draftModel)) {
    return { problem: `LN_MODEL_CHECK (${checkModel}) igual a LN_MODEL_DRAFT: a checagem precisa de modelo distinto do redator`, skip: 'no_independent_provider' };
  }
  const gate = new BudgetGate(gateConfigFromPolicy(loadProductionPolicy(env), new Date()), new PostgresLedgerStore(o.db as unknown as SqlDatabase));
  const usaOpenCode = [draftModel, checkModel, triageModel].some(ehModeloOpenCode);
  return {
    anthropic: {
      deps: { messages: o.anthropicMessages ?? createAnthropicMessages(), gate }, draftModel, checkModel, triageModel,
      ...(usaOpenCode && opencodeKey ? { opencode: { apiKey: opencodeKey, session: 'ln-fabrica' } } : {}),
    },
  };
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
  /** Lote do acervo em curso (21/12/2026: separado de `running` para não esperar a rodada da Fábrica, que leva mais de 1 h). */
  let acervoRodando = false;
  /** Franquia do modelo esgotada (22/12/2026): até este instante nenhum lote do acervo começa. */
  let acervoEsperaAte = 0;
  /**
   * Matérias em tratamento agora pelo lote do acervo ou pela rodada da Fábrica (22/12/2026). Os dois andam juntos: sem isto, um publicava a
   * mesma aprovada enquanto o outro escolhia a foto, e a gravação atrasada devolvia a publicada a 'aprovado'.
   */
  const comAcervo = new Set<string>();
  const comFabrica = new Set<string>();
  let stopped = false;
  let first: ReturnType<typeof setTimeout> | null = null;
  let interval: ReturnType<typeof setInterval> | null = null;

  /** Registro do pulo na trilha (só o código do motivo): a sonda pública diz POR QUE a Fábrica não roda. Falha ao gravar só vai ao log. */
  const recordSkip = async (reason: SkipReason): Promise<void> => {
    await store.appendAudit({ at: now().toISOString(), userId: null, action: SKIP_ACTION, target: AUTOPILOT_TARGET, detail: skipDetail(reason) })
      .catch((e: unknown) => log(`[workers] fábrica autônoma: registro do pulo falhou: ${e instanceof Error ? e.message : String(e)}`));
  };

  /** Registro operacional na trilha que nunca derruba a rodada: falha ao gravar só vai ao log. */
  const recordSafely = async (action: string, target: string, detail: string): Promise<void> => {
    await store.appendAudit({ at: now().toISOString(), userId: null, action, target, detail })
      .catch((e: unknown) => log(`[workers] fábrica autônoma: registro ${action} falhou: ${e instanceof Error ? e.message : String(e)}`));
  };

  /** Vigia de dentro do processo (L-11): a mesma regra da rota /api/status/fabrica, sobre a trilha; alerta vai ao log do worker. */
  const watch = async (): Promise<void> => {
    try {
      const h = factoryHealth(await auditWhere(store, { actions: [RUN_ACTION, SKIP_ACTION, PUBLISHED_ACTION] }), now(), null);
      const graves = h.motivos.filter((m) => m !== 'pausada');
      if (graves.length) log(`[workers] ALERTA fábrica: estado=${h.estado} motivos=${graves.join(',')} rodadasSeguidasTodasBloqueadas=${h.rodadasSeguidasTodasBloqueadas} ultimaRodadaOkEm=${h.ultimaRodadaOkEm ?? 'nenhuma'}`);
    } catch (e) {
      log(`[workers] fábrica autônoma: vigia falhou: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  /** Acervo retroativo: um lote por rodada, depois das novas, só abaixo do limite de uso do orçamento. */
  const acervo = async (cfg: ReturnType<typeof autopilotConfig>): Promise<void> => {
    const ac = acervoConfig(env, monthKey(now()));
    if (!ac.ligado || now().getTime() < acervoEsperaAte) return;
    const uso: LerUsoOrcamento = o.usoOrcamento ?? (async () => {
      const cap = gateConfigFromPolicy(loadProductionPolicy(env), now()).capMicro;
      const s = await readMonthSpend(o.db as unknown as SqlDatabase, monthKey(now()));
      return cap > 0 ? s.totalMicro / cap : null;
    });
    // aprovadas do acervo que não chegaram ao ar numa rodada anterior (web fora do ar, p. ex.): publicar não gasta modelo
    const port = o.port ?? createServicePublishingPort(serviceHttpTransport(cfg.apiUrl!, cfg.serviceToken!, o.fetchImpl));
    for (const a of (await articlesWhere(store, { statuses: ['aprovado'] })).filter((x) => x.retroativa && !comFabrica.has(x.articleId))) {
      comAcervo.add(a.articleId);
      try { await publishApproved({ store, port, siteBaseUrl: cfg.siteBaseUrl!, flags: { publicacaoPortal: true, publicacaoAutonoma: true }, trigger: 'worker' }, { onlyIds: [a.articleId] }); }
      catch (e) { log(`[workers] acervo retroativo: nova tentativa de publicação falhou para ${a.articleId}: ${e instanceof Error ? e.message : String(e)}`); }
      finally { comAcervo.delete(a.articleId); }
    }
    // OpenCode Go (assinatura): sem custo marginal, o limite é a franquia do plano (429 para o lote como budget_exhausted)
    const verba = ac.gratis ? { ok: true, usoPct: null as number | null } : await podeGastar(ac, uso);
    if (!verba.ok) { log(`[workers] acervo retroativo: parado pelo orçamento (uso ${verba.usoPct ?? '?'}%, limite ${ac.paraEmPct}%)`); return; }
    const gasto = await gastoDoAcervo(o.db as never, monthKey(now()));
    const media = gasto.materias ? ` (média US$ ${(gasto.micro / gasto.materias / 1_000_000).toFixed(3)} por matéria)` : '';
    if (!ac.gratis && gasto.micro >= ac.tetoMesMicro) { log(`[workers] acervo retroativo: verba do mês esgotada (US$ ${(gasto.micro / 1_000_000).toFixed(2)} de ${(ac.tetoMesMicro / 1_000_000).toFixed(2)}, ${gasto.materias} matéria(s)${media})`); return; }
    let anthropic: AnthropicTransportOptions | undefined;
    if (!o.modelGateway) {
      const comp = productionComposition(o, env);
      if (!comp.anthropic) { log(`[workers] acervo retroativo: ${comp.skip ?? 'no_provider'}; nada redigido`); return; }
      const opencodeKey = env['LN_OPENCODE_API_KEY']?.trim();
      const conhecido = (m: string): boolean => (ehModeloOpenCode(m) ? !!opencodeKey : !!ANTHROPIC_PRICES[m]);
      if (!conhecido(ac.draftModel) || !conhecido(ac.checkModel) || (ac.triageModel && !conhecido(ac.triageModel)) || normalizeModelId(ac.draftModel) === normalizeModelId(ac.checkModel)) {
        log('[workers] acervo retroativo: bad_model_config (LN_ACERVO_MODEL_DRAFT/LN_ACERVO_MODEL_CHECK sem preço, sem chave do OpenCode ou iguais); nada redigido'); return;
      }
      anthropic = {
        ...comp.anthropic, draftModel: ac.draftModel, checkModel: ac.checkModel, ...(ac.triageModel ? { triageModel: ac.triageModel } : {}),
        ...(opencodeKey ? { opencode: { apiKey: opencodeKey, session: 'ln-acervo', log, ...(o.opencodeFetch ? { fetchImpl: o.opencodeFetch } : {}) } } : {}),
      };
    }
    const lote = await montarLoteAcervo({
      db: o.db as never, cfg: ac,
      getEvidences: async (id) => { const r = comFabrica.has(id) ? undefined : await store.getArticle(id); return r?.status === 'bloqueado' && r.evidences.length ? r.evidences : null; },
    });
    for (const r of lote.repetidas) await decidirAcervo(o.db as never, r.articleId, 'recusar', r.motivo, now());
    for (const r of lote.semAncora) await decidirAcervo(o.db as never, r.articleId, 'recusar', 'acervo: fonte secundária sem âncora autorizada', now());
    if (!lote.retomar.length) { if (lote.repetidas.length || lote.semAncora.length) log(`[workers] acervo retroativo: 0 no lote (${lote.repetidas.length} repetida(s), ${lote.semAncora.length} sem âncora)`); return; }
    for (const r of lote.retomar) comAcervo.add(r.articleId);
    for (const r of lote.retomar) {
      const rec = await store.getArticle(r.articleId);
      if (rec) await store.putArticle({ ...rec, retroativa: { dataOriginal: r.dataOriginal, origem: 'acervo' } });
    }
    const flags: Partial<FlagState> = { editorialCollector: true, editorialPipeline: true, modelosHabilitados: true, publicacaoPortal: true, publicacaoAutonoma: true };
    const fr = await runEditorialFactory({
      db: o.db, flags, dryRun: false,
      options: {
        semColeta: true, maxArticles: lote.retomar.length, ...(cfg.minBodyWords > 0 ? { minBodyWords: cfg.minBodyWords } : {}),
        retomar: lote.retomar.map((r) => ({ articleId: r.articleId, editoria: (EDITORIA_SLUGS.has(r.editoria) ? r.editoria : 'pontos') as Editoria, evidences: r.evidences })),
      },
      ...(anthropic ? { anthropic } : { modelGateway: o.modelGateway!, persistentLedger: true }),
      ...(o.registry ? { registry: o.registry } : {}), ...(o.now ? { now: o.now } : {}),
    });
    let publicadas = 0;
    for (const a of fr.articles.filter((x) => x.retomada)) {
      let resultado = a.status;
      if (a.status === 'aprovado') {
        const rec = await store.getArticle(a.articleId);
        if (rec && o.hooks?.illustrate) await illustrateSafely(store, rec, o.hooks.illustrate, log);
        try {
          const pub = await publishApproved({ store, port, siteBaseUrl: cfg.siteBaseUrl!, flags: { publicacaoPortal: true, publicacaoAutonoma: true }, trigger: 'worker' }, { onlyIds: [a.articleId] });
          const pr = pub.rows[0];
          resultado = pr?.outcome === 'published' ? 'publicado' : `aprovado; publicação ${pr?.outcome ?? 'sem_resultado'}${pr?.code ? ` ${pr.code}` : ''}`;
          if (pr?.outcome === 'published') { publicadas++; log(`[workers] acervo retroativo: publicada ${pr.url ?? pr.slug ?? a.articleId} (data original ${lote.retomar.find((x) => x.articleId === a.articleId)?.dataOriginal ?? '?'})`); }
        } catch (e) { resultado = `aprovado; publicacao_falhou:${(e instanceof Error ? e.message : String(e)).slice(0, 120)}`; }
      }
      await store.appendAudit({ at: now().toISOString(), userId: null, action: 'factory.acervo', target: a.articleId, detail: `${resultado}; estágios ${a.stages.join('>') || '-'}` });
      await decidirAcervo(o.db as never, a.articleId, a.stages.length ? 'reentrou' : 'reentrada_falhou', `acervo: ${resultado}; estágios ${a.stages.join('>') || '-'}`, now());
    }
    if (fr.haltedBy === FRANQUIA_ESGOTADA) {
      acervoEsperaAte = now().getTime() + ACERVO_ESPERA_FRANQUIA_MS;
      log(`[workers] acervo retroativo: franquia do modelo esgotada; próximo lote só depois de ${new Date(acervoEsperaAte).toISOString()} (a interrompida continua na fila)`);
    }
    const bloqueadas = fr.articles.filter((x) => x.retomada && x.status === 'bloqueado').map((x) => `${x.blockers[0] ?? 'sem_codigo'}@${x.stages[x.stages.length - 1] ?? '-'}`);
    log(`[workers] acervo retroativo: lote ${lote.retomar.length}, publicadas ${publicadas}, bloqueadas ${bloqueadas.length}${bloqueadas.length ? ` (${Object.entries(bloqueadas.reduce<Record<string, number>>((m, b) => ({ ...m, [b]: (m[b] ?? 0) + 1 }), {})).map(([b, n]) => `${b} x${n}`).join(', ')})` : ''}, repetidas ${lote.repetidas.length}, sem âncora ${lote.semAncora.length}; uso do orçamento antes ${verba.usoPct}%, acervo no mês antes US$ ${(gasto.micro / 1_000_000).toFixed(2)}${media}${fr.haltedBy ? `; parada ${fr.haltedBy}` : ''}`);
  };

  const tick = async (): Promise<AutopilotTickReport> => {
    if (running || stopped) return { ran: false, skipped: 'busy', articles: [] };
    running = true;
    try {
      const cfg = autopilotConfig(env);
      if (cfg.paused) { log('[workers] fábrica autônoma: PAUSADA (LN_FACTORY_PAUSED=1); rodada não executada'); await recordSkip('pausada'); return { ran: false, skipped: 'paused', articles: [] }; }
      if (!o.flags('publicacaoPortal')) { log('[workers] fábrica autônoma: publicacaoPortal desligada; rodada não executada (nada seria publicado)'); await recordSkip('portal_desligado'); return { ran: false, skipped: 'portal_flag_off', articles: [] }; }
      const missing = [!cfg.siteBaseUrl && 'NEXT_PUBLIC_SITE_URL/LN_SITE_URL', !o.port && !cfg.apiUrl && 'LN_FABRICA_API_URL', !o.port && !cfg.serviceToken && 'LN_FABRICA_SERVICE_TOKEN'].filter(Boolean);
      if (missing.length) { log(`[workers] fábrica autônoma: configuração ausente (${missing.join(', ')}); rodada não executada`); await recordSkip('nao_configurada'); return { ran: false, skipped: 'not_configured', detail: missing.join(','), articles: [] }; }
      const release = o.lock ? await o.lock.tryAcquire() : async () => {};
      if (!release) { log('[workers] fábrica autônoma: outra instância está na rodada; pulando'); return { ran: false, skipped: 'locked', articles: [] }; }
      try {
        const r = await round(cfg);
        await watch();
        return r;
      } finally {
        await release();
      }
    } catch (e) {
      log(`[workers] fábrica autônoma: rodada falhou: ${e instanceof Error ? e.message : String(e)}${causeDetail(e)}`);
      await recordSkip('falha');
      await watch();
      return { ran: false, detail: e instanceof Error ? e.message : String(e), articles: [] };
    } finally {
      await purgeRawText(store, now()).catch(() => undefined); // prazo do texto bruto (a coleta contínua não roda junto com esta)
      comFabrica.clear();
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
    // a tentativa só é registrada no FIM do pipeline; a aprovação, na hora: sem ela, uma queda no meio da rodada deixava a aprovada esquecida
    const approvedByFactory = await countSince(store, APPROVED_ACTION, dayStart);
    try { await restaurarPublicadas({ db: o.db, store, siteBaseUrl: cfg.siteBaseUrl!, now, log }); }
    catch (e) { log(`[workers] fábrica autônoma: conferência das publicadas falhou: ${e instanceof Error ? e.message : String(e)}`); }
    // 1) aprovadas de rodadas anteriores que não chegaram a publicar (web fora do ar, p. ex.): tenta antes de redigir novas
    const pending = (await articlesWhere(store, { statuses: ['aprovado'] })).filter((a) => attempts.targets.has(a.articleId) || approvedByFactory.targets.has(a.articleId)).map((a) => a.articleId);
    const port = o.port ?? createServicePublishingPort(serviceHttpTransport(cfg.apiUrl!, cfg.serviceToken!, o.fetchImpl));
    /** Matérias já tratadas pelo caminho rápido (publicadas assim que aprovadas, durante a rodada). */
    const handled = new Set<string>();
    let publishHalted = false;
    const handle = async (c: Candidata): Promise<void> => {
      handled.add(c.articleId);
      if (comAcervo.has(c.articleId)) return; // o lote do acervo está com ela e publica
      comFabrica.add(c.articleId);
      try { await tratar(c); } finally { comFabrica.delete(c.articleId); }
    };
    const tratar = async (c: Candidata): Promise<void> => {
      const row: AutopilotTickReport['articles'][number] = { articleId: c.articleId, sourceId: c.sourceId, status: c.status, publication: 'not_attempted' };
      const correcoes = (c.stages ?? []).filter((s) => s === 'review').length - 1;
      if (correcoes > 0) row.correcoes = correcoes;
      if (c.numeroRetirado) row.numeroRetirado = true;
      report.articles.push(row);
      const rec = await store.getArticle(c.articleId);
      // formato e tamanho (contagens, nunca texto): mostra no log se os formatos por tamanho estão agindo
      if (rec?.draft) { row.palavras = contarPalavras(rec.draft.body); if (rec.draft.formato) row.formato = rec.draft.formato; }
      if (rec?.evidences?.length) { row.palavrasFonte = rec.evidences.reduce((n, e) => n + contarPalavras(e.text ?? ''), 0); row.fontes = new Set(rec.evidences.map((e) => e.sourceId)).size; }
      // só os códigos dos bloqueios (nunca texto da matéria ou da fonte): diagnóstico operacional pelo log
      if (rec?.status === 'bloqueado') row.code = `bloqueio:${(rec.blockers ?? []).join(',') || 'sem_codigo'}${copyDetail(rec.findings)}${editorDetail(rec.findings)}${claimDetail(rec.findings)}`;
      // fora do tema: o TÍTULO público da fonte entra no log para auditar a triagem (pedido do proprietário, 07/12/2026); nunca o texto
      if (rec?.status === 'bloqueado' && (rec.blockers ?? []).includes('not_relevant')) row.code += offTopicDetail(undefined, rec.findings);
      if (rec && rec.status !== 'aprovado' && rec.status !== 'publicado') row.origin = originDetail(rec.evidences[0]);
      if (rec?.status === 'aprovado' && !publishHalted) {
        if (c.sourceId === '-') row.sourceId = rec.evidences[0]?.sourceId ?? '-';
        // vaga de publicação reservada no banco (trava + contagem na mesma transação): o teto vale entre instâncias e reinícios
        const slot = await store.reserveRead({ action: AUTOPILOT_PUBLISH_SLOT_ACTION, target: AUTOPILOT_TARGET, atMs: now().getTime(), max: cfg.maxDaily, windowMs: now().getTime() - dayStart + 1 });
        if (!slot.allowed) { row.code = 'daily_cap'; log(line(row)); return; }
        if (o.hooks?.illustrate) await illustrateSafely(store, rec, o.hooks.illustrate, log);
        // Incidente de 09/12: uma demora do web (timeout) numa matéria derrubava a rodada inteira e as demais aprovadas não saíam.
        // Agora a falha fica só nesta matéria (segue aprovada e é tentada de novo na próxima rodada) e o lote continua.
        let pub: Awaited<ReturnType<typeof publishApproved>>;
        try {
          pub = await publishApproved({ store, port, siteBaseUrl: cfg.siteBaseUrl!, flags: { publicacaoPortal: true, publicacaoAutonoma: true }, trigger: 'worker' }, { onlyIds: [c.articleId] });
        } catch (e) {
          row.code = `publicacao_falhou:${(e instanceof Error ? e.message : String(e)).slice(0, 120)}`;
          log(line(row));
          return;
        }
        const pr = pub.rows[0];
        if (pr) {
          row.publication = pr.outcome; if (pr.code) row.code = pr.code; if (pr.url) row.url = pr.url;
          if (pr.outcome === 'published' && !rec.retroativa) await recordSafely(PUBLISHED_ACTION, c.articleId, 'no ar');
          if (pr.outcome === 'published' && o.hooks?.onPublished && !rec.retroativa) {
            const after = await store.getArticle(c.articleId);
            try { await o.hooks.onPublished(after ?? rec, pr); } catch (e) { log(`[workers] fábrica autônoma: onPublished falhou para ${c.articleId}: ${e instanceof Error ? e.message : String(e)}`); }
          }
        }
        if (pub.haltedBy) { log(line(row)); log(`[workers] fábrica autônoma: publicação interrompida: ${pub.haltedBy}`); report.haltedBy = pub.haltedBy; publishHalted = true; return; }
      }
      log(line(row));
    };
    // 1b) as pendentes vão ao ar JÁ, antes de redigir as novas (21/12/2026, pedido do proprietário): a rodada leva ~1 h e,
    // no fim do lote, uma aprovada que falhou na rodada anterior esperava mais de uma hora para sair
    for (const articleId of pending) {
      if (publishHalted) break;
      try { await handle({ articleId, sourceId: '-', status: 'aprovado' }); } catch (e) { handled.delete(articleId); log(`[workers] fábrica autônoma: publicação da pendente falhou para ${articleId}: ${e instanceof Error ? e.message : String(e)}`); }
    }
    // 2) novas matérias, dentro do teto do dia
    const fresh: Candidata[] = [];
    if (remaining > 0) {
      let comp: Composition = {};
      if (!o.modelGateway) {
        comp = productionComposition(o, env);
        if (!comp.anthropic) {
          log(`[workers] fábrica autônoma: ${comp.skip ?? 'no_provider'}: ${comp.problem}; nada redigido nesta rodada`);
          report.skipped = comp.skip ?? 'no_provider'; report.detail = comp.problem;
        }
      }
      const { anthropic } = comp;
      if (anthropic || o.modelGateway) {
        const flags: Partial<FlagState> = { editorialCollector: true, editorialPipeline: true, modelosHabilitados: true, publicacaoPortal: true, publicacaoAutonoma: true };
        // recuperação de barradas (17/12/2026): as aprovadas por pessoa na fila de reavaliação voltam primeiro, dentro do teto
        const retomar: Array<{ articleId: string; editoria: Editoria; evidences: Evidence[] }> = [];
        try {
          for (const p of await aprovadasParaReentrada(o.db as never, Math.min(limiteReentrada(env), remaining))) {
            if (comAcervo.has(p.articleId)) continue;
            comFabrica.add(p.articleId);
            const rec = await store.getArticle(p.articleId);
            if (rec?.status === 'bloqueado' && rec.evidences.length) {
              // fato antigo aprovado por pessoa: vai ao ar com a data original, sem LinkedIn (acervo retroativo, 17/12/2026)
              const t = Date.parse(rec.evidences[0]?.publishedAt ?? '');
              if (cfg.maxAgeDays > 0 && Number.isFinite(t) && now().getTime() - t > cfg.maxAgeDays * 86_400_000 && !rec.retroativa) {
                await store.putArticle({ ...rec, retroativa: { dataOriginal: new Date(t).toISOString(), origem: 'reentrada' } });
              }
              retomar.push({ articleId: p.articleId, editoria: (EDITORIA_SLUGS.has(p.editoria) ? p.editoria : rec.editoria) as Editoria, evidences: rec.evidences });
            }
            else await marcarReentrada(o.db as never, p.articleId, 'reentrada_falhou', `status ${rec?.status ?? 'ausente'}`, now());
          }
        } catch (e) { log(`[workers] fábrica autônoma: leitura da fila de reavaliação falhou: ${e instanceof Error ? e.message : String(e)}`); }
        // as barradas só porque o modelo parou numa rodada anterior voltam sozinhas, nas vagas de reentrada que sobrarem (26/12/2026)
        try {
          const dias = cfg.maxAgeDays > 0 ? cfg.maxAgeDays : 7;
          const desde = now().getTime() - dias * 86_400_000;
          let voltaram = 0;
          for (const p of await interrompidasParaReentrada(o.db as never, Math.min(limiteReentrada(env), remaining) - retomar.length, new Date(desde).toISOString())) {
            if (comAcervo.has(p.articleId) || retomar.some((r) => r.articleId === p.articleId)) continue;
            const rec = await store.getArticle(p.articleId);
            const t = Date.parse(rec?.evidences[0]?.publishedAt ?? '');
            if (rec?.status !== 'bloqueado' || !rec.evidences.length || (Number.isFinite(t) && t < desde)) continue;
            comFabrica.add(p.articleId);
            retomar.push({ articleId: p.articleId, editoria: rec.editoria, evidences: rec.evidences });
            voltaram++;
          }
          if (voltaram) log(`[workers] fábrica autônoma: ${voltaram} interrompida(s) por parada do modelo voltam nesta rodada`);
        } catch (e) { log(`[workers] fábrica autônoma: leitura das interrompidas falhou: ${e instanceof Error ? e.message : String(e)}`); }
        const fr = await runEditorialFactory({
          db: o.db, flags, dryRun: false, options: {
            ...(retomar.length ? { retomar } : {}),
            maxArticles: remaining, ...(cfg.maxAgeDays > 0 ? { maxAgeDays: cfg.maxAgeDays } : {}), ...(cfg.minBodyWords > 0 ? { minBodyWords: cfg.minBodyWords } : {}),
            // a coleta de produção é a da Fábrica: sem este registro /api/status/coleta dizia `nunca` com as fontes lidas (21/12/2026)
            onCollected: async (sources) => {
              // o motivo de cada fonte que não rendeu sai logo depois da leitura: no fim da rodada (mais de 1 h) um reinício o apagava (21/12/2026)
              const problemas = collectProblemsLine(sources); if (problemas) log(problemas);
              const at = now().toISOString();
              const round = { startedAt: t.toISOString(), finishedAt: at, saved: [], duplicates: sources.reduce((n, x) => n + (x.known ?? 0), 0), sources: sources.map((x) => ({ ...x, saved: x.evidences - (x.known ?? 0) })) };
              try { await recordRound(store, round); } catch (e) { log(`[workers] fábrica autônoma: registro da coleta falhou: ${e instanceof Error ? e.message : String(e)}`); }
            },
            // caminho rápido (10/12/2026): a aprovada vai ao ar na hora, sem esperar o fim do lote (a rodada leva ~1 h)
            onArticle: async (a) => {
              if (a.status !== 'aprovado') return;
              await recordSafely(APPROVED_ACTION, a.articleId, `fonte ${a.sourceId}`);
              try { await handle(candidata(a)); } catch (e) { handled.delete(a.articleId); log(`[workers] fábrica autônoma: publicação imediata falhou para ${a.articleId}: ${e instanceof Error ? e.message : String(e)}`); }
            },
          },
          ...(anthropic ? { anthropic } : { modelGateway: o.modelGateway!, persistentLedger: true }),
          ...(o.collector ? { collector: o.collector } : {}), ...(o.registry ? { registry: o.registry } : {}), ...(o.now ? { now: o.now } : {}),
          ...providerReading(env, o.reader),
        });
        report.haltedBy = fr.haltedBy;
        for (const r of retomar) comFabrica.delete(r.articleId);
        for (const a of fr.articles.filter((x) => x.retomada)) {
          try { await marcarReentrada(o.db as never, a.articleId, 'reentrou', `${a.status}; estágios ${a.stages.join('>') || '-'}`, now()); } catch { /* fica aprovada e volta na próxima */ }
        }
        if (retomar.length) log(`[workers] fábrica autônoma: ${fr.articles.filter((x) => x.retomada).length} de ${retomar.length} recuperada(s) da reavaliação voltaram à Fábrica`);
        for (const a of fr.articles) {
          await store.appendAudit({ at: now().toISOString(), userId: null, action: a.stages.length ? AUTOPILOT_ARTICLE_ACTION : AUTOPILOT_PREMODEL_ACTION, target: a.articleId, detail: `${a.status}; fonte ${a.sourceId}` });
          fresh.push(candidata(a));
        }
        if (fr.haltedBy) log(`[workers] fábrica autônoma: rodada interrompida pelo pipeline: ${fr.haltedBy}`);
        if (o.hooks?.onDuplicates && fr.duplicates?.length) {
          try {
            const subiram = await o.hooks.onDuplicates(fr.duplicates, async (id) => (await store.getArticle(id))?.evidences[0]?.sourceId);
            for (const id of subiram) {
              const a = await store.getArticle(id);
              if (a?.status !== 'publicado' || !a.publication || Date.parse(a.publication.publishedAt) < dayStart || !o.hooks.onPublished) continue;
              log(`[workers] fábrica autônoma: ${id} virou das mais replicadas; LinkedIn reavalia`);
              try { await o.hooks.onPublished(a, { articleId: id, slug: a.publication.slug ?? null, outcome: 'published' }); } catch (e) { log(`[workers] fábrica autônoma: onPublished falhou para ${id}: ${e instanceof Error ? e.message : String(e)}`); }
            }
          } catch (e) { log(`[workers] fábrica autônoma: registro de réplicas falhou: ${e instanceof Error ? e.message : String(e)}`); }
        }
        if (fr.sources?.length) { log(collectSummaryLine(fr.sources, fr.articles.length, fr.duplicates?.length ?? 0)); }
        if (fr.offTopic?.length) log(`[workers] fábrica autônoma: ${fr.offTopic.length} item(ns) de fonte secundária fora das editorias barrado(s) sem redação (DP-117)`);
        if (fr.stale?.length) log(`[workers] fábrica autônoma: ${fr.stale.length} item(ns) publicado(s) na fonte há mais de ${cfg.maxAgeDays} dias descartado(s) sem redação`);
        if (fr.deferred.length) log(`[workers] fábrica autônoma: ${fr.deferred.length} item(ns) coletado(s) ficam para a próxima rodada`);
      }
    } else {
      report.skipped = 'daily_cap';
      log(`[workers] fábrica autônoma: teto diário atingido (publicadas ${published.count}/${cfg.maxDaily}, tentativas ${attempts.count}/${cfg.maxDailyAttempts}); nada novo redigido`);
    }
    const candidates: Candidata[] = [...pending.map((articleId) => ({ articleId, sourceId: '-', status: 'aprovado' })), ...fresh];
    for (const c of candidates) {
      if (handled.has(c.articleId)) continue;
      if (publishHalted) break;
      await handle(c);
    }
    // 3) acervo retroativo (17/12/2026): barradas antigas de nota alta, com Haiku na redação, data original e sem LinkedIn
    if (!publishHalted && !report.haltedBy && !acervoRodando && !o.acervoLock) {
      try { await acervo(cfg); } catch (e) { log(`[workers] acervo retroativo: falhou: ${e instanceof Error ? e.message : String(e)}${causeDetail(e)}`); }
      finally { comAcervo.clear(); }
    }
    // contagens em formato fixo (lidas pela sonda /api/status/fabrica e pelo vigia): só números e códigos, nunca texto de matéria
    const counts = {
      articles: report.articles.length,
      approved: report.articles.filter((a) => a.status === 'aprovado').length,
      published: report.articles.filter((a) => a.publication === 'published').length,
      blocked: report.articles.filter((a) => a.status === 'bloqueado').length,
      filtered: report.articles.filter((a) => a.status === 'bloqueado' && isTriageBlock(a.code)).length,
      halted: !!report.haltedBy,
      ...(report.skipped ? { reason: report.skipped } : {}),
    };
    await store.appendAudit({ at: now().toISOString(), userId: null, action: RUN_ACTION, target: AUTOPILOT_TARGET, detail: runDetail(counts, report.haltedBy ?? null) });
    return report;
  };

  /**
   * Lote do acervo sozinho, sem coleta nem notícias novas (pedido do dono 17/12 "rode agora"): roda logo depois da subida, antes da
   * primeira rodada da Fábrica, com as mesmas guardas (pausa, flag do portal, configuração, trava entre instâncias) e a mesma verba.
   */
  const acervoAgora = async (): Promise<boolean> => {
    // com trava própria (acervoLock) o lote anda junto com a rodada da Fábrica; sem ela, espera a rodada acabar (comportamento antigo)
    const proprio = !!o.acervoLock;
    if (stopped || acervoRodando || (!proprio && running)) {
      if (acervoRodando || running) log(`[workers] acervo retroativo: lote pulado (${acervoRodando ? 'lote anterior ainda em curso' : 'rodada da Fábrica em curso'})`);
      return false;
    }
    acervoRodando = true;
    if (!proprio) running = true;
    try {
      const cfg = autopilotConfig(env);
      if (cfg.paused || !o.flags('publicacaoPortal')) { log('[workers] acervo retroativo: lote pulado (Fábrica pausada ou publicação do portal desligada)'); return false; }
      if (!cfg.siteBaseUrl || (!o.port && (!cfg.apiUrl || !cfg.serviceToken))) { log('[workers] acervo retroativo: lote pulado (configuração ausente)'); return false; }
      const trava = o.acervoLock ?? o.lock;
      const release = trava ? await trava.tryAcquire() : async () => {};
      if (!release) { log('[workers] acervo retroativo: lote pulado (outra instância com a trava)'); return false; }
      try { await acervo(cfg); return true; } finally { comAcervo.clear(); await release(); }
    } catch (e) {
      log(`[workers] acervo retroativo: falhou: ${e instanceof Error ? e.message : String(e)}${causeDetail(e)}`);
      return false;
    } finally {
      acervoRodando = false;
      if (!proprio) running = false;
    }
  };

  let acervoFirst: ReturnType<typeof setTimeout> | null = null;
  let acervoInterval: ReturnType<typeof setInterval> | null = null;
  if (schedule) {
    const cfg = autopilotConfig(env); // valida os números já na subida
    first = setTimeout(() => {
      void tick();
      interval = setInterval(() => void tick(), cfg.intervalMs);
    }, cfg.firstDelayMs);
    // quantas barradas cada decisão da régua liberaria (21/12/2026): base para o dono escolher LN_ACERVO_DECISOES; só contagens
    if (o.db) setTimeout(() => {
      contarElegiveisAcervo(o.db as never).then((c) => {
        const ac = acervoConfig(env, monthKey(now()));
        log(`[workers] acervo retroativo: elegíveis por decisão e nota ${c.map((x) => `${x.decisao}/${x.faixa}=${x.n}`).join(' ') || 'nenhuma'}; em uso decisões=${ac.decisoes.join(',')} nota>=${ac.notaMin} lote=${ac.porRodada}${ac.ligado ? '' : ' (desligado)'}`);
      }).catch((e) => log(`[workers] acervo retroativo: contagem falhou: ${e instanceof Error ? e.message : String(e)}`));
    }, 20_000).unref?.();
    // LN_ACERVO_NA_SUBIDA=off desliga; LN_ACERVO_SUBIDA_MIN (padrão 1) é a espera depois da subida
    if (env['LN_ACERVO_NA_SUBIDA'] !== 'off' && acervoConfig(env, monthKey(now())).ligado) {
      const espera = Math.max(0, Number(env['LN_ACERVO_SUBIDA_MIN'] ?? 1) || 0) * 60_000;
      if (espera < cfg.firstDelayMs) acervoFirst = setTimeout(() => { log('[workers] acervo retroativo: lote da subida'); void acervoAgora(); }, espera);
    }
    // lote próprio do acervo em intervalo (padrão 20 min no OpenCode Go): não depende da rodada da Fábrica, que para no degrau do orçamento
    const acIntervalo = acervoConfig(env, monthKey(now())).intervaloMin;
    if (acIntervalo > 0) acervoInterval = setInterval(() => void acervoAgora(), acIntervalo * 60_000);
  }
  return {
    tick,
    acervoAgora,
    stop() {
      stopped = true;
      if (first) clearTimeout(first);
      if (acervoFirst) clearTimeout(acervoFirst);
      if (acervoInterval) clearInterval(acervoInterval);
      if (interval) clearInterval(interval);
    },
  };
}

/**
 * Imagem NUNCA bloqueia a publicação: se o gancho (hoje o banco de imagens, image-bank.ts) falha ou deixa o rascunho reprovável no gate,
 * o registro volta ao que era antes. Sem imagem própria, o Portal mostra a imagem padrão da editoria (só exibição; nada gravado na matéria).
 */
export async function illustrateSafely(store: EditorialStore, before: ArticleRecord, illustrate: (a: ArticleRecord) => Promise<void>, log: (l: string) => void): Promise<'illustrated' | 'reverted' | 'unchanged'> {
  const restore = async (why: string) => {
    // publicada enquanto a foto era escolhida: a cópia antiga não volta por cima (22/12/2026)
    const atual = await store.getArticle(before.articleId);
    if (before.status === 'aprovado' && (atual?.status === 'publicado' || atual?.status === 'corrigido')) { log(`[workers] fábrica autônoma: ilustração descartada para ${before.articleId} (registro já em ${atual.status})`); return 'unchanged' as const; }
    await store.putArticle(before);
    log(`[workers] fábrica autônoma: ilustração descartada para ${before.articleId} (${why}); segue com a imagem padrão da editoria`);
    return 'reverted' as const;
  };
  try {
    await illustrate(before);
  } catch (e) {
    const now = await store.getArticle(before.articleId);
    if (now && JSON.stringify(now) !== JSON.stringify(before)) return restore(`falhou: ${e instanceof Error ? e.message : String(e)}`);
    log(`[workers] fábrica autônoma: ilustração falhou para ${before.articleId} (segue com a imagem padrão da editoria): ${e instanceof Error ? e.message : String(e)}`);
    return 'unchanged';
  }
  const after = await store.getArticle(before.articleId);
  if (!after?.draft || JSON.stringify(after) === JSON.stringify(before)) return 'unchanged';
  if (after.status !== 'aprovado' || isSimulatedContent(after.draft)) return restore('status ou conteúdo alterado');
  const chk = runDeterministicChecks(after.draft, after.evidences, { notices: after.notices?.map((n) => n.text) ?? [] });
  if (chk.verdict !== 'pass') return restore(`gate: ${chk.findings.map((f) => f.code).join(',')}`);
  return 'illustrated';
}

const contarPalavras = (t: string): number => t.split(/\s+/).filter(Boolean).length;

/** Uma linha por matéria, sem texto da matéria: id, fonte, status editorial, resultado da publicação. */
export const line = (r: AutopilotTickReport['articles'][number]): string =>
  `[workers] fábrica autônoma: ${r.articleId} fonte=${r.sourceId} status=${r.status} publicação=${r.publication}${r.formato ? ` formato=${r.formato}` : ''}${r.palavras !== undefined ? ` palavras=${r.palavras}` : ''}${r.palavrasFonte !== undefined ? ` palavras_fonte=${r.palavrasFonte}` : ''}${r.fontes !== undefined ? ` fontes=${r.fontes}` : ''}${r.correcoes ? ` correcoes=${r.correcoes}` : ''}${r.numeroRetirado ? ' numero_retirado=sim' : ''}${r.code ? ` código=${r.code}` : ''}${r.url ? ` url=${r.url}` : ''}${r.origin ?? ''}`;
