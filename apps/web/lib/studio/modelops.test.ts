import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BudgetGate, PostgresLedgerStore, gateConfigFromPolicy, monthKey, readMonthSnapshot, type SqlDatabase } from '@ln/modelops';
import { makeApp } from '../../app/api/_lib/testkit';
import { carregarPolitica } from './modelops';

// A tela FinOps do Studio lê o ledger PERSISTENTE (PostgreSQL), o mesmo do gateway; sem banco não há fallback em memória.
let app: Awaited<ReturnType<typeof makeApp>>;
beforeAll(async () => {
  app = await makeApp();
}, 120_000);
afterAll(async () => {
  await app.close();
});

describe('consumo do mês (FinOps no Studio)', () => {
  it('lê o mesmo ledger do gateway: a reserva feita por outro portão aparece', async () => {
    const pol = carregarPolitica();
    if (!pol.ok) throw new Error(pol.erros.join(' '));
    const db = app.db as unknown as SqlDatabase;
    const mes = monthKey(app.clock.now);
    expect((await readMonthSnapshot(db, mes)).totalMicro).toBe(0);
    const outro = new BudgetGate(gateConfigFromPolicy(pol.policy), new PostgresLedgerStore(db));
    const r = await outro.reserve({ taskId: 'editorial_draft', taskClass: 'essential', lane: 'text', provider: 'anthropic', model: 'm', escalation: false, amountUsd: 3, at: app.clock.now });
    expect(r.ok).toBe(true);
    const snap = await readMonthSnapshot(db, mes);
    expect(snap).toEqual(await outro.snapshot(app.clock.now));
    expect(snap.providerMicro.anthropic).toBe(3_000_000);
  });
});
