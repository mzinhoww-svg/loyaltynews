// Vigia do worker no processo do web (incidente de 10/12/2026: worker morto por falta de memória e não religado por 12 h).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startWorkerWatchdog, workerWatchdogConfig } from '../scripts/start-web.mjs';

const APP = '11111111-2222-3333-4444-555555555555';
const cfg = (o = {}) => ({ ...workerWatchdogConfig({ VERTRA_API_KEY: 'vc_live_teste', LN_WORKER_APP_ID: APP }), ...o });
const noTimers = { setTimer: () => 0, setEvery: () => 0 };

function fakeFetch(estados, statusDoRestart = 202) {
  const chamadas = [];
  let i = 0;
  const f = async (url, opts = {}) => {
    chamadas.push({ url, method: opts.method ?? 'GET', auth: opts.headers?.authorization });
    if (url.endsWith('/restart')) return { status: statusDoRestart, json: async () => ({}) };
    const estado = estados[Math.min(i++, estados.length - 1)];
    return { status: estado === 'parado' ? 503 : 200, json: async () => ({ estado }) };
  };
  return { f, chamadas };
}

test('desligado sem chave ou sem id do app; id precisa ser UUID', () => {
  assert.equal(workerWatchdogConfig({}).enabled, false);
  assert.equal(workerWatchdogConfig({ VERTRA_API_KEY: 'k' }).enabled, false);
  assert.equal(workerWatchdogConfig({ VERTRA_API_KEY: 'k', LN_WORKER_APP_ID: 'x' }).enabled, false);
  assert.equal(workerWatchdogConfig({ VERTRA_API_KEY: 'k', LN_WORKER_APP_ID: APP }).enabled, true);
  assert.equal(workerWatchdogConfig({ VERTRA_API_KEY: 'k', LN_WORKER_APP_ID: APP, LN_WORKER_WATCHDOG: 'off' }).enabled, false);
  assert.equal(startWorkerWatchdog({ config: workerWatchdogConfig({ LN_WORKER_WATCHDOG: 'off' }), log: () => {}, ...noTimers }), null);
});

test('três consultas seguidas com worker parado pedem UMA reinicialização à Vertra; a chave não vai para o log', async () => {
  const { f, chamadas } = fakeFetch(['parado']);
  const logs = [];
  const w = startWorkerWatchdog({ config: cfg(), fetchImpl: f, log: (l) => logs.push(l), now: () => 1_000_000, ...noTimers });
  await w.tick(); await w.tick();
  assert.equal(chamadas.filter((c) => c.method === 'POST').length, 0);
  await w.tick();
  const posts = chamadas.filter((c) => c.method === 'POST');
  assert.equal(posts.length, 1);
  assert.equal(posts[0].url, `https://api.vertracloud.app/v1/apps/${APP}/restart`);
  assert.equal(posts[0].auth, 'Bearer vc_live_teste');
  assert.ok(logs.some((l) => l.includes('HTTP 202')));
  assert.ok(logs.every((l) => !l.includes('vc_live_teste')));
});

test('app desligado recusa o restart: o vigia pede para LIGAR; chave recusada (401) não tenta de novo', async () => {
  for (const [status, esperado] of [[409, ['restart', 'start']], [401, ['restart']]]) {
    const { f, chamadas } = fakeFetch(['parado'], status);
    const w = startWorkerWatchdog({ config: cfg(), fetchImpl: f, log: () => {}, now: () => 1_000_000, ...noTimers });
    for (let i = 0; i < 3; i++) await w.tick();
    assert.deepEqual(chamadas.filter((c) => c.method === 'POST').map((c) => c.url.split('/').at(-1)), esperado);
  }
});

test('worker que volta zera a contagem; limite de 30 min entre reinicializações', async () => {
  const { f, chamadas } = fakeFetch(['parado', 'parado', 'ok', 'parado', 'parado', 'parado', 'parado', 'parado', 'parado']);
  let t = 0;
  const w = startWorkerWatchdog({ config: cfg(), fetchImpl: f, log: () => {}, now: () => t, ...noTimers });
  for (let i = 0; i < 3; i++) await w.tick(); // parado, parado, ok
  assert.equal(chamadas.filter((c) => c.method === 'POST').length, 0);
  t = 10 * 60_000;
  for (let i = 0; i < 3; i++) await w.tick(); // 3 parados → reinicia
  assert.equal(chamadas.filter((c) => c.method === 'POST').length, 1);
  t += 5 * 60_000;
  for (let i = 0; i < 3; i++) await w.tick(); // de novo parado, mas dentro dos 30 min
  assert.equal(chamadas.filter((c) => c.method === 'POST').length, 1);
});

test('sonda sem resposta (web ocupado, Redis fora) não conta como worker parado', async () => {
  const chamadas = [];
  const f = async (url, opts = {}) => { chamadas.push(opts.method ?? 'GET'); throw new Error('timeout'); };
  const w = startWorkerWatchdog({ config: cfg(), fetchImpl: f, log: () => {}, ...noTimers });
  for (let i = 0; i < 5; i++) await w.tick();
  assert.ok(!chamadas.includes('POST'));
});

/** Sondas por rota e resposta da Vertra por ação; guarda só os POST. */
function cenario({ workers = 'ok', fabrica = 'ok', vertra = () => 202 }) {
  const c = { workers, fabrica, posts: [], logs: [], t: 0 };
  c.f = async (url, opts = {}) => {
    if (opts.method === 'POST') { const acao = url.split('/').at(-1); c.posts.push(acao); const s = vertra(acao); if (s instanceof Error) throw s; return { status: s, json: async () => ({}) }; }
    return { status: 200, json: async () => ({ estado: url.endsWith('/fabrica') ? c.fabrica : c.workers }) };
  };
  c.vigia = (config = cfg()) => startWorkerWatchdog({ config, fetchImpl: c.f, log: (l) => c.logs.push(l), now: () => c.t, ...noTimers });
  c.passar = async (w, min) => { for (let i = 0; i < min; i += 2) { await w.tick(); c.t += 120_000; } };
  return c;
}

test('sem chave ou sem id: avisa na subida e quando o worker para, uma vez a cada 30 min, e não chama a Vertra', async () => {
  const c = cenario({ workers: 'parado' });
  const w = c.vigia(workerWatchdogConfig({}));
  assert.match(c.logs[0], /SÓ AVISA.*VERTRA_API_KEY e LN_WORKER_APP_ID/);
  await c.passar(w, 60);
  assert.equal(c.logs.filter((l) => l.includes('NÃO religa')).length, 2);
  assert.deepEqual(c.posts, []);
});

test('pedido que falha espera o intervalo mas não gasta o limite do dia; quando a API volta, religa', async () => {
  let fora = true;
  const c = cenario({ workers: 'parado', vertra: () => (fora ? new Error('rede') : 202) });
  const w = c.vigia();
  await c.passar(w, 5 * 60);
  assert.ok(c.posts.length > 6 && c.posts.length <= 10, String(c.posts.length));
  fora = false;
  const antes = c.posts.length;
  await c.passar(w, 24 * 60 - 30);
  assert.equal(c.posts.length - antes, 6, 'aceitos: no máximo 6 em 24 h');
});

test('chave recusada diz que é a chave', async () => {
  const c = cenario({ workers: 'parado', vertra: () => 401 });
  await c.passar(c.vigia(), 6);
  assert.ok(c.logs.some((l) => l.includes('RECUSOU a VERTRA_API_KEY (HTTP 401)')));
  assert.deepEqual(c.posts, ['restart']);
});

test('worker no ar com a Fábrica atrasada (travado) também é religado, no máximo a cada 6 h; pausada ou em alerta não', async () => {
  const c = cenario({ fabrica: 'atrasada' });
  await c.passar(c.vigia(), 5 * 60);
  assert.deepEqual(c.posts, ['restart']);
  for (const fabrica of ['pausada', 'alerta', 'indisponivel', 'nunca']) {
    const d = cenario({ fabrica });
    await d.passar(d.vigia(), 60);
    assert.deepEqual(d.posts, [], fabrica);
  }
});
