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
  assert.equal(startWorkerWatchdog({ config: workerWatchdogConfig({}), log: () => {}, ...noTimers }), null);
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
