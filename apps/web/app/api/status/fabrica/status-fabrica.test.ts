// GET /api/status/fabrica sobre o PostgreSQL de teste (L-11). Dados MOCK.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createTestDb } from '@ln/db/testing';
import type { Db } from '@ln/auth';
import { BudgetGate, PostgresLedgerStore, type SqlDatabase } from '@ln/modelops';
import { PgEditorialStore } from '@ln/workers/editorial-store';
import { PgCostLedger, PgLeaseQueue } from '@ln/workers/openbot-pg';
import { RUN_ACTION, runDetail, SKIP_ACTION, skipDetail } from '@ln/workers/factory-health';
import { setDepsForTest, type Deps } from '../../_lib/deps';
import { budgetConfig } from '../../_lib/orcamento';
import { CACHE_MS, limparCacheDaFabricaParaTeste } from '../../_lib/status-fabrica';
import { GET } from './route';

// O teto do mês vem do relógio do sistema (capForMonth): dezembro de 2026 tem teto próprio (US$ 160, card de 17/12/2026) e janeiro também.
// Estes testes conferem o teto-base de US$ 150, então fixam só a data do sistema num mês sem exceção.
beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-20T12:00:00Z') }); });
afterAll(() => { vi.useRealTimers(); });


const AGORA = new Date('2026-11-06T15:00:00.000Z'); // novembro: teto-base de US$ 150 (dezembro de 2026 tem 160)
const HORA = 3_600_000;
const antes = (ms: number) => new Date(AGORA.getTime() - ms).toISOString();

let t: Awaited<ReturnType<typeof createTestDb>>;
let db: Db;
let relogio = AGORA;
beforeAll(async () => { t = await createTestDb(); db = t.db as unknown as Db; }, 120_000);
afterAll(async () => { await t.close(); });
afterEach(() => { setDepsForTest(null); limparCacheDaFabricaParaTeste(); relogio = AGORA; vi.restoreAllMocks(); });

const usar = (banco: Db = db) => setDepsForTest({ db: banco, now: () => relogio } as unknown as Deps);
const ler = async () => { const r = await GET(); return { status: r.status, cache: r.headers.get('cache-control'), texto: await r.clone().text(), corpo: await r.json() as Record<string, unknown> }; };
const store = () => new PgEditorialStore(db);
const rodada = (at: string, c: Partial<Parameters<typeof runDetail>[0]> = {}, parada: string | null = null) =>
  store().appendAudit({ at, userId: null, action: RUN_ACTION, target: 'factory-autopilot', detail: runDetail({ articles: 1, approved: 1, published: 1, blocked: 0, halted: parada !== null, ...c }, parada) });

// A trilha é só de acréscimo: os casos vão na ordem em que ela cresce.
describe('GET /api/status/fabrica', () => {
  it('sem banco: 424 indisponivel; nunca rodou: 424 nunca, com o orçamento (0%)', async () => {
    setDepsForTest(null);
    expect(await ler()).toMatchObject({ status: 424, corpo: { estado: 'indisponivel', orcamento: null } });
    usar();
    expect(await ler()).toMatchObject({ status: 424, cache: 'no-store', corpo: { estado: 'nunca', ultimaRodadaEm: null, orcamento: { usadoPct: 0, situacao: 'ok' } } });
  });

  it('rodada recente: 200 ok; resposta só com códigos, horários e contagens (nada de texto livre, fonte, URL, dólar)', async () => {
    await rodada(antes(HORA), {}, null);
    // registro de usuário e de outras ações não contam
    await store().appendAudit({ at: antes(1000), userId: 'mock-pessoa', action: RUN_ACTION, target: 'x', detail: 'MOCK https://fonte-secreta.example' });
    await store().appendAudit({ at: antes(1000), userId: null, action: 'collector.round', target: 'collector', detail: 'rodada boa; mock-fonte-secreta' });
    usar();
    const r = await ler();
    expect(r.status).toBe(200);
    expect(r.corpo).toEqual({ estado: 'ok', motivos: [], ultimaRodadaEm: antes(HORA), ultimaRodadaOkEm: antes(HORA), rodadasSeguidasTodasBloqueadas: 0, ultimaPublicacaoEm: null, orcamento: { usadoPct: 0, situacao: 'ok' } });
    expect(r.texto).not.toMatch(/mock|fonte|http|matéria|usd|\$/i);
  });

  it('três rodadas seguidas com tudo bloqueado: 424 alerta tudo_bloqueado', async () => {
    for (const h of [0.75, 0.5, 0.25]) await rodada(antes(h * HORA), { articles: 2, approved: 0, published: 0, blocked: 2 });
    usar();
    expect(await ler()).toMatchObject({ status: 424, corpo: { estado: 'alerta', motivos: ['tudo_bloqueado'], rodadasSeguidasTodasBloqueadas: 3 } });
  });

  it('orçamento do teto ÚNICO (modelops + OpenBot): 80% vira alerta; a resposta só leva a porcentagem', async () => {
    await rodada(antes(1000)); // zera a sequência de bloqueios
    const q = new PgLeaseQueue(db);
    const task = (await q.enqueue({ kind: 'editorial_draft', profileId: 'writer_pontos', refId: 'art-st', idempotencyKey: 'st-1', dataClass: 'public', maxCostMicro: 6_000_000 }, AGORA)).task;
    await new PgCostLedger(db, () => AGORA).record({ executionId: 'st-e1', taskId: task.id, leaseId: 'l1', model: 'm', generationIds: ['g'], promptTokens: 1, completionTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0, costMicro: 90_000_000 }, 150_000_000, AGORA);
    const gate = new BudgetGate(budgetConfig(), new PostgresLedgerStore(db as unknown as SqlDatabase));
    expect((await gate.reserve({ taskId: 'editorial_draft', taskClass: 'essential', lane: 'text', provider: 'anthropic', model: 'claude-sonnet-5-5', escalation: false, amountUsd: 24, at: AGORA })).ok).toBe(true);
    usar();
    const r = await ler();
    // 90 relatados + 6 em curso + 24 do modelops = 120 de 150
    expect(r).toMatchObject({ status: 424, corpo: { estado: 'alerta', motivos: ['orcamento_alerta'], orcamento: { usadoPct: 80, situacao: 'alerta' } } });
    expect(r.texto).not.toMatch(/120|90_000|usd/i);
  });

  it('pausa mais nova que a última rodada: 200 pausada; rodada velha demais: 424 atrasada', async () => {
    await store().appendAudit({ at: antes(500), userId: null, action: SKIP_ACTION, target: 'factory-autopilot', detail: skipDetail('pausada') });
    usar();
    expect(await ler()).toMatchObject({ status: 200, corpo: { estado: 'pausada' } });
    limparCacheDaFabricaParaTeste();
    await store().appendAudit({ at: antes(400), userId: null, action: SKIP_ACTION, target: 'factory-autopilot', detail: skipDetail('falha') });
    relogio = new Date(AGORA.getTime() + 6 * HORA);
    expect(await ler()).toMatchObject({ status: 424, corpo: { estado: 'atrasada', motivos: ['atrasada', 'orcamento_alerta', 'falha'] } });
  });

  it('guarda a leitura por um minuto (uma consulta para vários pedidos); banco que falha = 424 indisponivel, sem dizer por quê', async () => {
    const consulta = vi.spyOn(PgEditorialStore.prototype, 'recentSystemAudit');
    usar();
    await Promise.all([ler(), ler(), ler()]);
    relogio = new Date(AGORA.getTime() + CACHE_MS - 1);
    await ler();
    expect(consulta).toHaveBeenCalledTimes(2); // rodadas + última publicação, uma leitura só
    limparCacheDaFabricaParaTeste();
    consulta.mockRejectedValueOnce(new Error('senha do banco: segredo-mock'));
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const r = await ler();
    expect(r).toMatchObject({ status: 424, corpo: { estado: 'indisponivel' } });
    expect(r.texto).not.toMatch(/segredo|senha/);
    err.mockRestore();
  });
});
