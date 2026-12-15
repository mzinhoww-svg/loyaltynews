import { generateKeyPairSync, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createTestDb } from '@ln/db/testing';
import { schema } from '@ln/db';
import type { Db } from '@ln/auth';
import { MetricStore, SNAPSHOT_VERSION } from '@ln/commercial';
import {
  GA4_SCHEDULE, GA4_SCOPE, GA4_TOKEN_URL, Ga4Client, ga4ConfigFromEnv, ga4MotorTasks, parseMetricValues, realtimeRecords, reportPeriod,
  reportRecords, semSegredos, signServiceAccountJwt,
} from './ga4-collector';
import { memoryMotorLock, startMotor } from './motor';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const EMAIL = 'coletor-ga4@projeto-teste.iam.gserviceaccount.com';
const KEY_JSON = JSON.stringify({ type: 'service_account', client_email: EMAIL, private_key: privateKey });
const ENV = { GA4_PROPERTY_ID: '123456789', GA4_SERVICE_ACCOUNT_JSON: KEY_JSON };
const NOW = new Date('2026-12-15T14:30:00.000Z');
const TOKEN = 'ya29.token-ficticio-de-teste';

const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as Record<string, unknown>;

interface Call { url: string; headers: Record<string, string>; body: string }
type Reply = { status: number; body: unknown };
/** fetch falso: responde pela URL; nada sai para a rede. */
function fakeFetch(replies: { token?: Reply; runReport?: Reply; runRealtimeReport?: Reply }) {
  const calls: Call[] = [];
  const fn = async (url: string, init: { headers: Record<string, string>; body: string }) => {
    calls.push({ url, headers: init.headers, body: init.body });
    const r = url === GA4_TOKEN_URL ? (replies.token ?? { status: 200, body: { access_token: TOKEN, expires_in: 3599, token_type: 'Bearer' } })
      : url.endsWith(':runReport') ? replies.runReport : url.endsWith(':runRealtimeReport') ? replies.runRealtimeReport : undefined;
    if (!r) throw new Error(`URL inesperada no teste: ${url}`);
    const text = JSON.stringify(r.body);
    return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => JSON.parse(text) as unknown, text: async () => text };
  };
  return { fn, calls };
}

// formato real da Data API v1beta (valores como string)
const REPORT_OK = {
  dimensionHeaders: [], metricHeaders: [{ name: 'sessions', type: 'TYPE_INTEGER' }, { name: 'activeUsers', type: 'TYPE_INTEGER' }, { name: 'screenPageViews', type: 'TYPE_INTEGER' }],
  rows: [{ metricValues: [{ value: '18342' }, { value: '9120' }, { value: '41007' }] }], rowCount: 1, metadata: { currencyCode: 'BRL', timeZone: 'America/Sao_Paulo' }, kind: 'analyticsData#runReport',
};
const REALTIME_OK = { metricHeaders: [{ name: 'activeUsers', type: 'TYPE_INTEGER' }], rows: [{ metricValues: [{ value: '37' }] }], rowCount: 1, kind: 'analyticsData#runRealtimeReport' };

describe('GA4: configuração', () => {
  it('sem as variáveis o coletor fica desligado e diz quais faltam, sem tarefa', () => {
    expect(ga4ConfigFromEnv({})).toEqual({ ok: false, reason: 'faltam GA4_PROPERTY_ID/GA4_SERVICE_ACCOUNT_JSON' });
    expect(ga4ConfigFromEnv({ GA4_PROPERTY_ID: '1' })).toEqual({ ok: false, reason: 'faltam GA4_SERVICE_ACCOUNT_JSON' });
    const off = ga4MotorTasks({ db: {} as Db, env: {}, fetch: async () => { throw new Error('não pode chamar'); } });
    expect(off.tasks).toEqual([]);
    expect(off.line).toBe('GA4: coletor desligado (faltam GA4_PROPERTY_ID/GA4_SERVICE_ACCOUNT_JSON)');
  });

  it('recusa ID não numérico e chave ilegível sem repetir o conteúdo; aceita a chave em base64', () => {
    expect(ga4ConfigFromEnv({ ...ENV, GA4_PROPERTY_ID: 'G-ABC123' })).toMatchObject({ ok: false, reason: expect.stringMatching(/GA4_PROPERTY_ID inválido/) });
    const bad = ga4ConfigFromEnv({ ...ENV, GA4_SERVICE_ACCOUNT_JSON: '{"client_email":' });
    expect(bad).toMatchObject({ ok: false, reason: expect.stringMatching(/ilegível/) });
    expect(JSON.stringify(bad)).not.toContain('client_email');
    expect(ga4ConfigFromEnv({ ...ENV, GA4_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: EMAIL }) })).toMatchObject({ ok: false, reason: expect.stringMatching(/private_key/) });
    const b64 = ga4ConfigFromEnv({ ...ENV, GA4_SERVICE_ACCOUNT_JSON: Buffer.from(KEY_JSON).toString('base64') });
    expect(b64).toMatchObject({ ok: true, config: { propertyId: '123456789', account: { client_email: EMAIL } } });
  });

  it('a linha de subida não traz a chave nem o client_email inteiro', () => {
    const { tasks, line } = ga4MotorTasks({ db: {} as Db, env: ENV });
    expect(tasks.map((t) => [t.name, t.everyMs])).toEqual(GA4_SCHEDULE.map((t) => [t.name, t.everyMs]));
    expect(line).toMatch(/^GA4: coletor ligado \(propriedade 123456789/);
    expect(line).not.toContain(EMAIL);
    expect(line).not.toContain('coletor-ga4@');
    expect(line).not.toMatch(/PRIVATE KEY/);
  });

  it('o tempo real roda bem antes de virar "desatualizado" (10 min)', () => {
    expect(GA4_SCHEDULE[0].everyMs).toBeLessThanOrEqual(5 * 60_000);
  });
});

describe('GA4: JWT da conta de serviço', () => {
  it('monta header e claims do fluxo jwt-bearer e assina em RS256 (confere com a chave pública)', () => {
    const jwt = signServiceAccountJwt({ client_email: EMAIL, private_key: privateKey }, NOW.getTime());
    const [h, c, s] = jwt.split('.');
    expect(decode(h!)).toEqual({ alg: 'RS256', typ: 'JWT' });
    const iat = Math.floor(NOW.getTime() / 1000);
    expect(decode(c!)).toEqual({ iss: EMAIL, scope: GA4_SCOPE, aud: GA4_TOKEN_URL, iat, exp: iat + 3600 });
    expect(verify('sha256', Buffer.from(`${h}.${c}`), publicKey, Buffer.from(s!, 'base64url'))).toBe(true);
    // assinatura de outro conteúdo não confere
    expect(verify('sha256', Buffer.from(`${h}.${c}x`), publicKey, Buffer.from(s!, 'base64url'))).toBe(false);
  });

  it('troca o JWT por token e guarda o token até perto de expirar', async () => {
    const f = fakeFetch({ runRealtimeReport: { status: 200, body: REALTIME_OK } });
    let t = NOW.getTime();
    const cfg = ga4ConfigFromEnv(ENV);
    if (!cfg.ok) throw new Error('config');
    const client = new Ga4Client(cfg.config, { fetch: f.fn, now: () => t });
    expect(await client.realtimeActiveUsers()).toBe(37);
    t += 30 * 60_000;
    expect(await client.realtimeActiveUsers()).toBe(37);
    expect(f.calls.filter((c) => c.url === GA4_TOKEN_URL)).toHaveLength(1);
    const form = new URLSearchParams(f.calls[0]!.body);
    expect(form.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer');
    expect(form.get('assertion')!.split('.')).toHaveLength(3);
    const api = f.calls.find((c) => c.url.endsWith(':runRealtimeReport'))!;
    expect(api.url).toBe('https://analyticsdata.googleapis.com/v1beta/properties/123456789:runRealtimeReport');
    expect(api.headers['authorization']).toBe(`Bearer ${TOKEN}`);
    expect(JSON.parse(api.body)).toEqual({ metrics: [{ name: 'activeUsers' }] });
    t += 26 * 60_000; // 56 min depois do token de 1 h: renova
    await client.realtimeActiveUsers();
    expect(f.calls.filter((c) => c.url === GA4_TOKEN_URL)).toHaveLength(2);
  });
});

describe('GA4: respostas e mapeamento', () => {
  it('lê rows[0].metricValues[i].value (string) e trata ausência de linhas como sem dado', () => {
    expect(parseMetricValues(REPORT_OK, 3)).toEqual([18342, 9120, 41007]);
    expect(parseMetricValues(REALTIME_OK, 1)).toEqual([37]);
    expect(parseMetricValues({ metricHeaders: [], kind: 'analyticsData#runRealtimeReport' }, 1)).toBeNull();
    expect(parseMetricValues({ rows: [] }, 1)).toBeNull();
    expect(() => parseMetricValues({ rows: [{ metricValues: [{ value: 'abc' }] }] }, 1)).toThrow(/não numérico/);
    expect(() => parseMetricValues({ rows: [{ metricValues: [{ value: '1' }] }] }, 3)).toThrow(/3 valores/);
  });

  it('pede 30daysAgo..yesterday com sessions, activeUsers e screenPageViews', async () => {
    const f = fakeFetch({ runReport: { status: 200, body: REPORT_OK } });
    const cfg = ga4ConfigFromEnv(ENV);
    if (!cfg.ok) throw new Error('config');
    expect(await new Ga4Client(cfg.config, { fetch: f.fn, now: () => NOW.getTime() }).report30d()).toEqual([18342, 9120, 41007]);
    const call = f.calls.find((c) => c.url.endsWith(':runReport'))!;
    expect(call.url).toBe('https://analyticsdata.googleapis.com/v1beta/properties/123456789:runReport');
    expect(JSON.parse(call.body)).toEqual({
      dateRanges: [{ startDate: '30daysAgo', endDate: 'yesterday' }],
      metrics: [{ name: 'sessions' }, { name: 'activeUsers' }, { name: 'screenPageViews' }],
    });
  });

  it('mapeia para as 4 métricas do Mídia Kit com período exato (30 dias até ontem em UTC; últimos 30 min)', () => {
    expect(reportPeriod(NOW)).toEqual({ start: new Date('2026-11-15T00:00:00.000Z'), end: new Date('2026-12-14T23:59:59.999Z') });
    const rep = reportRecords([18342, 9120, 41007], NOW);
    expect(rep.map((r) => [r.source, r.metric, r.value])).toEqual([
      ['ga4_report', 'sessions_30d', 18342], ['ga4_report', 'active_users_30d', 9120], ['ga4_report', 'page_views_30d', 41007],
    ]);
    for (const r of rep) expect(r).toMatchObject({ period_start: '2026-11-15T00:00:00.000Z', period_end: '2026-12-14T23:59:59.999Z', fetched_at: NOW.toISOString(), status: 'available' });
    expect(realtimeRecords(37, NOW)).toEqual([expect.objectContaining({
      source: 'ga4_realtime', metric: 'active_users_30min', value: 37, period_start: '2026-12-15T14:00:00.000Z', period_end: NOW.toISOString(), fetched_at: NOW.toISOString(), status: 'available',
    })]);
    // nunca zero falso
    expect(realtimeRecords(0, NOW)).toEqual([]);
    expect(reportRecords([10, 0, 30], NOW).map((r) => r.metric)).toEqual(['sessions_30d', 'page_views_30d']);
  });

  it('erro sem segredos: tira e-mail, token, JWT e chave', () => {
    const s = semSegredos(`falhou para ${EMAIL} com Bearer ${TOKEN} e eyJhbGciOi.eyJpc3Mi.c2lnbmF0dXJl ${privateKey}`);
    expect(s).not.toContain(EMAIL);
    expect(s).not.toContain('ya29.');
    expect(s).not.toContain('eyJ');
    expect(s).not.toMatch(/PRIVATE KEY|MII/);
  });
});

describe('GA4: tarefas do motor gravando em commercial_metrics', () => {
  it('grava as 4 métricas (upsert), o Mídia Kit carrega e a segunda coleta substitui a primeira', async () => {
    const t = await createTestDb();
    const db = t.db as unknown as Db;
    const f = fakeFetch({ runReport: { status: 200, body: REPORT_OK }, runRealtimeReport: { status: 200, body: REALTIME_OK } });
    let clock = NOW;
    const { tasks } = ga4MotorTasks({ db, env: ENV, fetch: f.fn, now: () => clock });
    expect(await tasks[0]!.run(clock)).toEqual({ gravadas: 1, semDados: 0 });
    expect(await tasks[1]!.run(clock)).toEqual({ gravadas: 3, semDados: 0 });
    let rows = await t.db.select().from(schema.commercialMetrics);
    expect(rows).toHaveLength(4);
    const rt = rows.find((r) => r.origem === 'ga4_realtime')!;
    expect(rt).toMatchObject({ id: 'ga4_realtime::active_users_30min', metrica: 'active_users_30min', status: 'available', versaoMetodologia: 'ga4-1' });
    expect(Number(rt.valor)).toBe(37);
    expect(rt.periodoInicio!.toISOString()).toBe('2026-12-15T14:00:00.000Z');
    const ses = rows.find((r) => r.metrica === 'sessions_30d')!;
    expect(Number(ses.valor)).toBe(18342);
    expect(ses.periodoFim!.toISOString()).toBe('2026-12-14T23:59:59.999Z');

    // a mesma leitura que o web faz (MetricStore.load) aceita as linhas
    const store = new MetricStore();
    store.load({ version: SNAPSHOT_VERSION, records: rows.map((m) => ({
      source: m.origem, metric: m.metrica, value: Number(m.valor), period_start: m.periodoInicio!.toISOString(), period_end: m.periodoFim!.toISOString(),
      fetched_at: m.coletadoEm!.toISOString(), status: m.status, methodology_version: m.versaoMetodologia,
    })) });
    expect(store.get({ source: 'ga4_realtime', metric: 'active_users_30min' }, NOW.toISOString(), 'realtime').status).toBe('available');

    clock = new Date(NOW.getTime() + 5 * 60_000);
    const f2 = fakeFetch({ runRealtimeReport: { status: 200, body: { ...REALTIME_OK, rows: [{ metricValues: [{ value: '41' }] }] } } });
    const again = ga4MotorTasks({ db, env: ENV, fetch: f2.fn, now: () => clock });
    await again.tasks[0]!.run(clock);
    rows = await t.db.select().from(schema.commercialMetrics);
    expect(rows).toHaveLength(4);
    const rt2 = rows.find((r) => r.origem === 'ga4_realtime')!;
    expect(Number(rt2.valor)).toBe(41);
    expect(rt2.coletadoEm!.toISOString()).toBe(clock.toISOString());
  });

  it('erro HTTP (API e token) não grava nada e a mensagem não traz segredo; resposta sem linhas também não grava', async () => {
    const t = await createTestDb();
    const db = t.db as unknown as Db;
    // última coleta boa fica intacta
    const ok = ga4MotorTasks({ db, env: ENV, fetch: fakeFetch({ runRealtimeReport: { status: 200, body: REALTIME_OK } }).fn, now: () => NOW });
    await ok.tasks[0]!.run(NOW);
    const before = await t.db.select().from(schema.commercialMetrics);

    const api = fakeFetch({
      runReport: { status: 403, body: { error: { code: 403, message: `User ${EMAIL} does not have sufficient permissions for this property.`, status: 'PERMISSION_DENIED' } } },
      runRealtimeReport: { status: 500, body: 'erro interno' },
    });
    const bad = ga4MotorTasks({ db, env: ENV, fetch: api.fn, now: () => NOW });
    const e1 = await bad.tasks[1]!.run(NOW).then(() => null, (e: unknown) => e as Error);
    expect(e1?.message).toMatch(/^GA4 runReport HTTP 403 PERMISSION_DENIED/);
    expect(e1?.message).not.toContain(EMAIL);
    await expect(bad.tasks[0]!.run(NOW)).rejects.toThrow(/GA4 runRealtimeReport HTTP 500/);

    const tok = fakeFetch({ token: { status: 400, body: { error: 'invalid_grant', error_description: 'Invalid JWT Signature.' } }, runRealtimeReport: { status: 200, body: REALTIME_OK } });
    const e2 = await ga4MotorTasks({ db, env: ENV, fetch: tok.fn, now: () => NOW }).tasks[0]!.run(NOW).then(() => null, (e: unknown) => e as Error);
    expect(e2?.message).toBe('GA4 token HTTP 400 invalid_grant: Invalid JWT Signature.');
    expect(tok.calls.some((c) => c.url.endsWith(':runRealtimeReport'))).toBe(false);

    const vazio = fakeFetch({ runRealtimeReport: { status: 200, body: { metricHeaders: [{ name: 'activeUsers' }], kind: 'analyticsData#runRealtimeReport' } }, runReport: { status: 200, body: { rowCount: 0 } } });
    const sem = ga4MotorTasks({ db, env: ENV, fetch: vazio.fn, now: () => new Date(NOW.getTime() + 60_000) });
    expect(await sem.tasks[0]!.run(NOW)).toEqual({ gravadas: 0, semDados: 1 });
    expect(await sem.tasks[1]!.run(NOW)).toEqual({ gravadas: 0, semDados: 3 });

    expect(await t.db.select().from(schema.commercialMetrics)).toEqual(before);
  });

  it('tempo esgotado vira erro curto e para antes de chamar a API', async () => {
    let chamadas = 0;
    const slow = async (_url: string, init: { signal: AbortSignal }) => new Promise<never>((_, rej) => {
      chamadas++;
      init.signal.addEventListener('abort', () => rej(init.signal.reason as Error));
    });
    const cfg = ga4ConfigFromEnv(ENV);
    if (!cfg.ok) throw new Error('config');
    const client = new Ga4Client(cfg.config, { fetch: slow, timeoutMs: 20 });
    await expect(client.realtimeActiveUsers()).rejects.toThrow('GA4 token sem resposta (tempo esgotado em 20 ms)');
    expect(chamadas).toBe(1);
  });

  it('no motor: loga "ok em X ms {...}" e registra a execução em engine_runs', async () => {
    const t = await createTestDb();
    const db = t.db as unknown as Db;
    const f = fakeFetch({ runReport: { status: 200, body: REPORT_OK }, runRealtimeReport: { status: 200, body: REALTIME_OK } });
    const { tasks } = ga4MotorTasks({ db, env: ENV, fetch: f.fn, now: () => NOW });
    const logs: string[] = [];
    const m = startMotor({ db, tasks, lock: memoryMotorLock(), now: () => NOW, firstDelayMs: 3_600_000, log: (l) => logs.push(l) });
    expect((await m.tick()).sort()).toEqual(['ga4.relatorio', 'ga4.tempo_real']);
    m.stop();
    expect(logs.some((l) => /^\[motor\] ga4\.tempo_real ok em \d+ ms \{"gravadas":1,"semDados":0\}$/.test(l))).toBe(true);
    expect(logs.some((l) => /^\[motor\] ga4\.relatorio ok em \d+ ms \{"gravadas":3,"semDados":0\}$/.test(l))).toBe(true);
    expect(logs.join('\n')).not.toContain(TOKEN);
    const runs = await t.db.select().from(schema.engineRuns);
    expect(runs.map((r) => r.status)).toEqual(['ok', 'ok']);
  });
});
