// Coletor do GA4 para o Mídia Kit público (cartões de audiência): grava em `commercial_metrics` a última coleta real de
// ga4_realtime/active_users_30min e ga4_report/{sessions,active_users,page_views}_30d, as mesmas chaves de METRIC_SLOTS.
// Roda como tarefa do motor (agenda persistente em engine_runs, uma instância por vez, log "ok em X ms {...}").
//  - sem dependência nova: conta de serviço Google com JWT RS256 assinado à mão (node:crypto) e trocado por token de acesso;
//  - configuração: GA4_PROPERTY_ID (só dígitos) e GA4_SERVICE_ACCOUNT_JSON (JSON da chave, cru ou em base64). Falta ou valor
//    inválido = coletor desligado, avisado UMA vez na subida;
//  - nunca número fictício: só grava o valor que veio da API. Falha (HTTP, rede, resposta sem número) não grava nada: o último valor
//    fica no banco e o Mídia Kit o mostra como desatualizado sozinho (STALE_AFTER_MS). Resposta sem linhas ou com zero também não
//    grava (mesma regra da cobertura do CMS: nunca zero falso);
//  - nada de segredo no log: nem a chave, nem o token, nem o client_email inteiro. A API do GA4 não é tarifada.
import { createSign } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { Db } from '@ln/auth';
import { MetricStore, type MetricRecord } from '@ln/commercial';
import { schema } from '@ln/db';
import type { MotorTask } from './motor';

const MIN = 60_000;
const DIA = 86_400_000;

export const GA4_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
export const GA4_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GA4_API_BASE = 'https://analyticsdata.googleapis.com/v1beta';
export const GA4_METHODOLOGY = 'ga4-1';
export const GA4_TIMEOUT_MS = 15_000;
/** O token vale 1 h; é renovado quando faltar menos que isto. */
const TOKEN_MARGIN_MS = 5 * MIN;

/**
 * Agenda das tarefas do GA4 no motor. O tempo real fica "desatualizado" 10 min depois da coleta (STALE_AFTER_MS.realtime):
 * a cada 5 min, com o ciclo de 1 min do motor, a coleta nova chega antes disso, e uma falha isolada ainda tem 1 nova tentativa.
 * O relatório de 30 dias muda pouco ao longo do dia (desatualiza em 36 h): de hora em hora basta.
 */
export const GA4_SCHEDULE = [
  { name: 'ga4.tempo_real', everyMs: 5 * MIN },
  { name: 'ga4.relatorio', everyMs: 60 * MIN },
] as const satisfies ReadonlyArray<Pick<MotorTask, 'name' | 'everyMs'>>;

export interface Ga4ServiceAccount { client_email: string; private_key: string }
export interface Ga4Config { propertyId: string; account: Ga4ServiceAccount }
export type Ga4ConfigResult = { ok: true; config: Ga4Config } | { ok: false; reason: string };

/** Lê e confere a configuração. Os motivos citam só NOMES de variáveis, nunca o conteúdo. */
export function ga4ConfigFromEnv(env: Record<string, string | undefined>): Ga4ConfigResult {
  const id = (env['GA4_PROPERTY_ID'] ?? '').trim();
  const raw = (env['GA4_SERVICE_ACCOUNT_JSON'] ?? '').trim();
  const faltam = [!id && 'GA4_PROPERTY_ID', !raw && 'GA4_SERVICE_ACCOUNT_JSON'].filter(Boolean);
  if (faltam.length) return { ok: false, reason: `faltam ${faltam.join('/')}` };
  if (!/^\d{1,20}$/.test(id)) return { ok: false, reason: 'GA4_PROPERTY_ID inválido (só dígitos, o ID numérico da propriedade)' };
  let parsed: unknown;
  try {
    // aceita o JSON cru ou em base64 (painéis que não guardam quebra de linha/aspas)
    parsed = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'));
  } catch {
    return { ok: false, reason: 'GA4_SERVICE_ACCOUNT_JSON ilegível (nem JSON nem JSON em base64)' };
  }
  const o = (parsed ?? {}) as Record<string, unknown>;
  const email = typeof o['client_email'] === 'string' ? o['client_email'].trim() : '';
  const key = typeof o['private_key'] === 'string' ? o['private_key'].replace(/\\n/g, '\n') : '';
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) return { ok: false, reason: 'GA4_SERVICE_ACCOUNT_JSON sem client_email' };
  if (!/-----BEGIN (RSA )?PRIVATE KEY-----/.test(key)) return { ok: false, reason: 'GA4_SERVICE_ACCOUNT_JSON sem private_key em PEM' };
  return { ok: true, config: { propertyId: id, account: { client_email: email, private_key: key } } };
}

/** E-mail da conta só com o domínio, para o log ("…@projeto.iam.gserviceaccount.com"). */
export const maskEmail = (email: string): string => `…@${email.split('@')[1] ?? ''}`;

/** Tira do texto e-mails, tokens e qualquer coisa parecida com chave antes de ir para log ou engine_runs. */
export function semSegredos(s: string): string {
  return s
    .replace(/-----BEGIN[^]*?-----END[^-]*-----/g, '[chave]')
    .replace(/[^\s@"']+@[^\s@"']+/g, '***@***')
    .replace(/\bya29\.[\w.-]+/g, '[token]')
    .replace(/\bBearer\s+[\w.-]+/gi, 'Bearer [token]')
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[jwt]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url');

/** JWT RS256 da conta de serviço para o fluxo jwt-bearer do Google (vale 1 h a partir de `nowMs`). */
export function signServiceAccountJwt(account: Ga4ServiceAccount, nowMs: number): string {
  const iat = Math.floor(nowMs / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({ iss: account.client_email, scope: GA4_SCOPE, aud: GA4_TOKEN_URL, iat, exp: iat + 3600 }));
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${claims}`);
  return `${header}.${claims}.${signer.sign(account.private_key).toString('base64url')}`;
}

export class Ga4Error extends Error {}

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown>; text(): Promise<string> }>;

/** Motivo curto da falha HTTP, só com status e o código/mensagem do Google sem segredos. */
async function httpError(what: string, res: { status: number; text(): Promise<string> }): Promise<Ga4Error> {
  let detail = '';
  try {
    const body = JSON.parse(await res.text()) as { error?: unknown; error_description?: unknown };
    if (typeof body.error === 'string') detail = [body.error, body.error_description].filter((x) => typeof x === 'string').join(': ');
    else if (body.error && typeof body.error === 'object') {
      const e = body.error as { status?: unknown; message?: unknown };
      detail = [e.status, e.message].filter((x) => typeof x === 'string').join(': ');
    }
  } catch { /* corpo não JSON: fica só o status */ }
  return new Ga4Error(`GA4 ${what} HTTP ${res.status}${detail ? ` ${semSegredos(detail)}` : ''}`);
}

export interface Ga4ClientOptions { fetch?: FetchLike; now?: () => number; timeoutMs?: number }

/** Cliente mínimo da Data API do GA4: token por conta de serviço (em cache até perto de expirar), runReport e runRealtimeReport. */
export class Ga4Client {
  private token: { value: string; expiresAt: number } | null = null;
  private readonly fetch: FetchLike;
  private readonly now: () => number;
  private readonly timeoutMs: number;

  constructor(private readonly config: Ga4Config, o: Ga4ClientOptions = {}) {
    this.fetch = o.fetch ?? (globalThis.fetch as unknown as FetchLike);
    this.now = o.now ?? Date.now;
    this.timeoutMs = o.timeoutMs ?? GA4_TIMEOUT_MS;
  }

  private async post(what: string, url: string, headers: Record<string, string>, body: string): Promise<unknown> {
    let res: Awaited<ReturnType<FetchLike>>;
    try {
      res = await this.fetch(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(this.timeoutMs) });
    } catch (e) {
      const name = e instanceof Error ? e.name : '';
      throw new Ga4Error(`GA4 ${what} sem resposta (${name === 'TimeoutError' ? `tempo esgotado em ${this.timeoutMs} ms` : semSegredos(e instanceof Error ? e.message : String(e))})`);
    }
    if (!res.ok) throw await httpError(what, res);
    try {
      return await res.json();
    } catch {
      throw new Ga4Error(`GA4 ${what}: resposta não é JSON`);
    }
  }

  async accessToken(): Promise<string> {
    const t = this.now();
    if (this.token && this.token.expiresAt - TOKEN_MARGIN_MS > t) return this.token.value;
    const assertion = signServiceAccountJwt(this.config.account, t);
    const body = new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString();
    const r = (await this.post('token', GA4_TOKEN_URL, { 'content-type': 'application/x-www-form-urlencoded' }, body)) as { access_token?: unknown; expires_in?: unknown };
    if (typeof r?.access_token !== 'string' || !r.access_token) throw new Ga4Error('GA4 token: resposta sem access_token');
    const secs = typeof r.expires_in === 'number' && r.expires_in > 0 ? r.expires_in : 3600;
    this.token = { value: r.access_token, expiresAt: t + secs * 1000 };
    return r.access_token;
  }

  private async data(method: 'runReport' | 'runRealtimeReport', body: unknown): Promise<unknown> {
    const token = await this.accessToken();
    const url = `${GA4_API_BASE}/properties/${this.config.propertyId}:${method}`;
    return this.post(method, url, { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, JSON.stringify(body));
  }

  /** Sessões, usuários ativos e visualizações de 30 dias até ontem. `null` = a API respondeu sem linhas. */
  async report30d(): Promise<number[] | null> {
    const r = await this.data('runReport', {
      dateRanges: [{ startDate: '30daysAgo', endDate: 'yesterday' }],
      metrics: [{ name: 'sessions' }, { name: 'activeUsers' }, { name: 'screenPageViews' }],
    });
    return parseMetricValues(r, 3, 'runReport');
  }

  /** Usuários ativos na janela padrão do tempo real (últimos 30 min). `null` = a API respondeu sem linhas. */
  async realtimeActiveUsers(): Promise<number | null> {
    const r = await this.data('runRealtimeReport', { metrics: [{ name: 'activeUsers' }] });
    return parseMetricValues(r, 1, 'runRealtimeReport')?.[0] ?? null;
  }
}

/**
 * Lê `rows[0].metricValues[i].value` (o GA4 manda o número como string). Sem linhas = `null` (a API omite as linhas quando não há
 * dado); linha presente com valor que não é número inteiro não negativo = erro (nada é gravado).
 */
export function parseMetricValues(body: unknown, n: number, what = 'resposta'): number[] | null {
  const rows = (body as { rows?: unknown } | null)?.rows;
  if (rows === undefined || (Array.isArray(rows) && rows.length === 0)) return null;
  const vals = Array.isArray(rows) ? (rows[0] as { metricValues?: unknown } | undefined)?.metricValues : undefined;
  if (!Array.isArray(vals) || vals.length < n) throw new Ga4Error(`GA4 ${what}: linha sem os ${n} valores esperados`);
  return vals.slice(0, n).map((v, i) => {
    const s = (v as { value?: unknown } | null)?.value;
    const x = typeof s === 'string' && /^\d+(\.\d+)?$/.test(s.trim()) ? Number(s) : NaN;
    if (!Number.isFinite(x)) throw new Ga4Error(`GA4 ${what}: valor ${i + 1} não numérico`);
    return x;
  });
}

const record = (source: string, metric: string, value: number, start: Date, end: Date, at: Date): MetricRecord =>
  // as mesmas regras da leitura do Mídia Kit: valor numérico, período e horário obrigatórios (recusa o que não fecha)
  new MetricStore().ingest({ source, metric, value, period_start: start.toISOString(), period_end: end.toISOString(), fetched_at: at.toISOString(), methodology_version: GA4_METHODOLOGY });

/** Período do relatório "30daysAgo" a "yesterday": de 00:00 UTC de 30 dias atrás até o fim de ontem (23:59:59.999 UTC). */
export function reportPeriod(now: Date): { start: Date; end: Date } {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return { start: new Date(today - 30 * DIA), end: new Date(today - 1) };
}

/** Registros do relatório de 30 dias (ordem do pedido: sessions, activeUsers, screenPageViews). Zero não vira registro. */
export function reportRecords(values: number[], now: Date): MetricRecord[] {
  const { start, end } = reportPeriod(now);
  const names = ['sessions_30d', 'active_users_30d', 'page_views_30d'];
  return names.flatMap((m, i) => (values[i]! > 0 ? [record('ga4_report', m, values[i]!, start, end, now)] : []));
}

/** Registro do tempo real: janela dos últimos 30 min até agora. Zero não vira registro. */
export function realtimeRecords(value: number, now: Date): MetricRecord[] {
  return value > 0 ? [record('ga4_realtime', 'active_users_30min', value, new Date(now.getTime() - 30 * MIN), now, now)] : [];
}

const sqlExcluded = (col: string) => sql.raw(`excluded."${col}"`);

/** Grava (upsert por origem+métrica) numa só instrução; o id segue o do web (`origem::metrica`). */
export async function upsertMetrics(db: Db, recs: MetricRecord[]): Promise<number> {
  if (!recs.length) return 0;
  const t = schema.commercialMetrics;
  const rows = recs.map((r) => ({
    id: `${r.source}::${r.metric}`, origem: r.source, metrica: r.metric, valor: String(r.value), periodoInicio: new Date(r.period_start!),
    periodoFim: new Date(r.period_end!), coletadoEm: new Date(r.fetched_at!), status: 'available' as const, versaoMetodologia: r.methodology_version,
  }));
  await db.insert(t).values(rows).onConflictDoUpdate({
    target: [t.origem, t.metrica],
    set: {
      valor: sqlExcluded('valor'), periodoInicio: sqlExcluded('periodo_inicio'), periodoFim: sqlExcluded('periodo_fim'), coletadoEm: sqlExcluded('coletado_em'),
      status: sqlExcluded('status'), versaoMetodologia: sqlExcluded('versao_metodologia'),
    },
  });
  return rows.length;
}

export interface Ga4TasksOptions {
  db: Db;
  env: Record<string, string | undefined>;
  fetch?: FetchLike;
  now?: () => Date;
}

/**
 * Tarefas do motor para o GA4, ou nenhuma (com o motivo) se a configuração faltar ou for inválida. `line` vai ao log UMA vez na subida.
 * Falha lança (o motor registra "falhou" e tenta de novo com espera crescente); nada é gravado nesse caso.
 */
export function ga4MotorTasks(o: Ga4TasksOptions): { tasks: MotorTask[]; line: string } {
  const cfg = ga4ConfigFromEnv(o.env);
  if (!cfg.ok) return { tasks: [], line: `GA4: coletor desligado (${cfg.reason})` };
  const now = o.now ?? (() => new Date());
  const client = new Ga4Client(cfg.config, { ...(o.fetch ? { fetch: o.fetch } : {}), now: () => now().getTime() });
  const [rt, rep] = GA4_SCHEDULE;
  return {
    line: `GA4: coletor ligado (propriedade ${cfg.config.propertyId}, conta ${maskEmail(cfg.config.account.client_email)}; ${rt.name} a cada ${rt.everyMs / MIN} min, ${rep.name} a cada ${rep.everyMs / MIN} min)`,
    tasks: [
      {
        ...rt,
        async run() {
          const v = await client.realtimeActiveUsers();
          const recs = v === null ? [] : realtimeRecords(v, now());
          return { gravadas: await upsertMetrics(o.db, recs), semDados: recs.length ? 0 : 1 };
        },
      },
      {
        ...rep,
        async run() {
          const vals = await client.report30d();
          const recs = vals === null ? [] : reportRecords(vals, now());
          return { gravadas: await upsertMetrics(o.db, recs), semDados: 3 - recs.length };
        },
      },
    ],
  };
}
