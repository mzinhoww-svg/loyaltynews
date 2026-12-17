// L-13: teto ÚNICO de US$ 150 para os dois ledgers (budget_* do modelops e openbot_cost_entries do OpenBot). O BudgetGate soma o gasto de fora,
// lido sob a mesma trava, ao total que os degraus e o teto conferem; sem conseguir ler, nada é reservado (falha fechada).
import { describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { HARD_MONTHLY_CAP_MICROUSD } from '@ln/contracts';
import { createTestDb } from '@ln/db/testing';
import policyProducao from '../fixtures/model.policy.producao-fabrica-v1.json';
import { BudgetGate, gateConfigFromPolicy, type ReserveInput } from './budget';
import { OPENBOT_IN_FLIGHT, OPENBOT_RECORDED, PostgresLedgerStore, openbotSpend, type SqlDatabase } from './budget-pg';
import { checkExternalSpend, MemoryLedgerStore } from './ledger';
import { validatePolicy } from './policy';
import type { ModelPolicy } from './types';

const policy = validatePolicy(policyProducao).policy as ModelPolicy;
// novembro: teto-base de US$ 150 (dezembro de 2026 e janeiro de 2027 têm teto próprio, MONTHLY_CAP_OVERRIDES_USD)
const NOW = new Date('2026-11-06T12:00:00-03:00');
const MONTH = '2026-11';
const cfg = gateConfigFromPolicy(policy, NOW);

const req = (over: Partial<ReserveInput> = {}): ReserveInput => ({
  taskId: 'editorial_draft', taskClass: 'essential', lane: 'text', provider: 'anthropic', model: 'claude-sonnet-5-5', escalation: false, amountUsd: 1, at: NOW, ...over,
});

describe('teto único (memória)', () => {
  it('a política de produção e o OpenBot usam o MESMO teto de US$ 150 (contrato)', () => {
    expect(policy.rules.production_enabled).toBe(true);
    expect(cfg.capMicro).toBe(HARD_MONTHLY_CAP_MICROUSD);
  });

  it('gasto de fora entra no total: snapshot mostra a composição e os degraus olham a soma', async () => {
    const gate = new BudgetGate(cfg, new MemoryLedgerStore({ external: () => ({ [OPENBOT_RECORDED]: 90_000_000, [OPENBOT_IN_FLIGHT]: 15_000_000 }) }));
    expect((await gate.reserve(req({ amountUsd: 18 }))).ok).toBe(true);
    const snap = await gate.snapshot(NOW);
    expect(snap).toMatchObject({ totalMicro: 123_000_000, ownMicro: 18_000_000, externalMicro: { [OPENBOT_RECORDED]: 90_000_000, [OPENBOT_IN_FLIGHT]: 15_000_000 } });
    expect(snap.providerMicro).toEqual({ anthropic: 18_000_000 }); // a verba por provedor é só do modelops
    expect(await gate.reserve(req({ amountUsd: 6 }))).toMatchObject({ ok: false, reason: 'step_ceiling' }); // 129 > 126
  });

  it('com o gasto de fora em 147, nem a auditoria passa do teto de 150 (reserva de 24 incluída)', async () => {
    const gate = new BudgetGate(cfg, new MemoryLedgerStore({ external: () => ({ [OPENBOT_RECORDED]: 147_000_000 }) }));
    expect((await gate.reserve(req({ taskId: 'wf08_correction', taskClass: 'reserve', amountUsd: 3 }))).ok).toBe(true); // 150: no limite
    expect(await gate.reserve(req({ taskId: 'wf08_correction', taskClass: 'reserve', amountUsd: 0.01 }))).toMatchObject({ ok: false });
    expect((await gate.snapshot(NOW)).totalMicro).toBe(150_000_000);
  });

  it('o gasto de fora é lido a cada reserva (o OpenBot gastou entre duas chamadas)', async () => {
    let fora = 0;
    const gate = new BudgetGate(cfg, new MemoryLedgerStore({ external: () => ({ [OPENBOT_RECORDED]: fora }) }));
    expect((await gate.reserve(req({ amountUsd: 30 }))).ok).toBe(true);
    fora = 96_000_000;
    expect(await gate.reserve(req({ amountUsd: 1 }))).toMatchObject({ ok: false, reason: 'step_ceiling' }); // 127 > 126
  });

  it('falha fechada: leitura que lança ou valor inválido (negativo, fracionário, NaN) recusa a reserva; nunca vira zero', async () => {
    const boom = new BudgetGate(cfg, new MemoryLedgerStore({ external: () => { throw new Error('banco fora'); } }));
    await expect(boom.reserve(req())).rejects.toThrow(/banco fora/);
    for (const bad of [-1, 1.5, Number.NaN]) {
      const g = new BudgetGate(cfg, new MemoryLedgerStore({ external: () => ({ [OPENBOT_RECORDED]: bad }) }));
      await expect(g.reserve(req())).rejects.toThrow(/gasto externo inválido/);
    }
    expect(() => checkExternalSpend({ a: 1, b: 0 })).not.toThrow();
  });
});

describe('teto único (PostgreSQL: openbot_cost_entries e openbot_tasks na mesma transação)', () => {
  const task = (id: string, status: string, max: number) => sql`
    INSERT INTO openbot_tasks (id, kind, profile_id, ref_id, idempotency_key, data_class, max_cost_micro, status, created_at, lease_id, lease_holder, lease_expires_at)
    VALUES (${id}, 'editorial_draft', 'writer_pontos', ${id}, ${id}, 'public', ${max}, ${status}, ${NOW}, 'l1', 'w1', ${NOW})`;
  const cost = (exec: string, taskId: string, micro: number, month: string) => sql`
    INSERT INTO openbot_cost_entries (execution_id, task_id, lease_id, lane, model, cost_micro, overrun, month_key, recorded_at)
    VALUES (${exec}, ${taskId}, 'l1', 'api', 'm', ${micro}, false, ${month}, ${NOW})`;

  it('soma o relatado do mês e o teto das tarefas pendentes/com lease; concluídas, falhas e outros meses não contam em curso', async () => {
    const { db, close } = await createTestDb();
    try {
      await db.execute(task('t-pend', 'pending', 6_000_000));
      await db.execute(task('t-lease', 'leased', 9_000_000));
      await db.execute(task('t-done', 'completed', 21_000_000));
      await db.execute(task('t-dead', 'dead', 27_000_000));
      await db.execute(cost('e1', 't-done', 60_000_000, MONTH));
      await db.execute(cost('e0', 't-dead', 33_000_000, '2026-10')); // mês anterior: fora
      const s = new PostgresLedgerStore(db as unknown as SqlDatabase);
      expect(await s.withLock(async (io) => io.externalSpend!(MONTH))).toEqual({ [OPENBOT_RECORDED]: 60_000_000, [OPENBOT_IN_FLIGHT]: 15_000_000 });
      const gate = new BudgetGate(cfg, s);
      expect(await gate.snapshot(NOW)).toMatchObject({ totalMicro: 75_000_000, ownMicro: 0 });
      expect((await gate.reserve(req({ amountUsd: 51 }))).ok).toBe(true); // 126
      expect(await gate.reserve(req({ amountUsd: 0.01 }))).toMatchObject({ ok: false, reason: 'step_ceiling' });
      // a tarefa com lease conclui: sai do "em curso" e o custo real (3) entra no relatado
      await db.execute(sql`UPDATE openbot_tasks SET status = 'completed' WHERE id = 't-lease'`);
      await db.execute(cost('e2', 't-lease', 3_000_000, MONTH));
      expect(await gate.snapshot(NOW)).toMatchObject({ totalMicro: 120_000_000, externalMicro: { [OPENBOT_RECORDED]: 63_000_000, [OPENBOT_IN_FLIGHT]: 6_000_000 } });
      expect(await openbotSpend(db as unknown as SqlDatabase, MONTH)).toEqual({ [OPENBOT_RECORDED]: 63_000_000, [OPENBOT_IN_FLIGHT]: 6_000_000 });
      // includeOpenbot:false (só teste isolado do ledger) volta a olhar só o modelops
      expect(await new BudgetGate(cfg, new PostgresLedgerStore(db as unknown as SqlDatabase, { includeOpenbot: false })).snapshot(NOW)).toMatchObject({ totalMicro: 51_000_000, externalMicro: {} });
    } finally {
      await close();
    }
  });
});
