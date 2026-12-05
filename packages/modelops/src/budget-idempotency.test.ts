// Ledger persistente: idempotência por id de execução, virada de mês e teto agregado sob concorrência.
// Usa createTestDb (PGlite sempre; PostgreSQL real quando o ambiente de teste o fornece), então roda sem DATABASE_URL.
import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { createTestDb } from '@ln/db/testing';
import { PostgresLedgerStore, type SqlDatabase } from './budget-pg';
import { BudgetGate, gateConfigFromPolicy, type ReserveInput } from './budget';
import { MemoryLedgerStore } from './ledger';
import { loadPolicyFile } from './policy';
import type { ModelPolicy } from './types';

const policy = loadPolicyFile(fileURLToPath(new URL('../fixtures/model.policy.proposto-DP02-v5.json', import.meta.url))).policy as ModelPolicy;
const cfg = gateConfigFromPolicy(policy);
const NOV = new Date('2026-11-23T12:00:00-03:00');
const DEZ = new Date('2026-12-02T12:00:00-03:00');
const req = (over: Partial<ReserveInput> = {}): ReserveInput => ({
  taskId: 'editorial_draft', taskClass: 'essential', lane: 'text', route: 'economy', provider: 'anthropic',
  model: 'anthropic/claude-sonnet-5.5', escalation: false, amountUsd: 1, at: NOV, ...over,
});
const setup = async () => {
  const { db, close } = await createTestDb();
  const sqlDb = db as unknown as SqlDatabase;
  return { close, gate: () => new BudgetGate(cfg, new PostgresLedgerStore(sqlDb)) };
};

describe('BudgetGate.persistent deriva do armazenamento real', () => {
  it('memória = false; PostgresLedgerStore = true', async () => {
    expect(new BudgetGate(cfg, new MemoryLedgerStore()).persistent).toBe(false);
    const s = await setup();
    try { expect(s.gate().persistent).toBe(true); } finally { await s.close(); }
  });
});

describe('idempotência por id de execução (ledger em PostgreSQL)', () => {
  it('mesma chave com reserva viva: recusa duplicate_execution, sem nova reserva, mesmo após restart e entre instâncias', async () => {
    const s = await setup();
    try {
      const a = s.gate();
      expect((await a.reserve(req({ idempotencyKey: 'mat-1:draft:1' }))).ok).toBe(true);
      const again = await s.gate().reserve(req({ idempotencyKey: 'mat-1:draft:1' })); // outro processo / restart
      expect(again.ok).toBe(false);
      if (!again.ok) expect(again.reason).toBe('duplicate_execution');
      expect((await a.snapshot(NOV)).totalMicro).toBe(1_000_000);
      expect((await a.reserve(req({ idempotencyKey: 'mat-1:draft:2' }))).ok).toBe(true); // outra tentativa = outra execução
    } finally { await s.close(); }
  });

  it('conciliada bloqueia a repetição; liberada (nada cobrado) permite repetir, inclusive várias vezes', async () => {
    const s = await setup();
    try {
      const g = s.gate();
      const r = await g.reserve(req({ idempotencyKey: 'k1' }));
      if (!r.ok) throw new Error('reserva falhou');
      await g.commit(r.reservationId, 0.4, NOV, 'gen-1');
      expect((await g.reserve(req({ idempotencyKey: 'k1' }))).ok).toBe(false);

      let last = await g.reserve(req({ idempotencyKey: 'k2' }));
      for (let i = 0; i < 3; i++) {
        if (!last.ok) throw new Error('reserva falhou');
        expect((await g.reserve(req({ idempotencyKey: 'k2' }))).ok).toBe(false); // viva: duplicada
        await g.release(last.reservationId, 'sem cobrança', NOV);
        last = await g.reserve(req({ idempotencyKey: 'k2' })); // liberada: pode repetir (sufixo interno, índice único respeitado)
      }
      expect(last.ok).toBe(true);
    } finally { await s.close(); }
  });

  it('50 reservas simultâneas da MESMA chave em 3 instâncias: exatamente 1 passa', async () => {
    const s = await setup();
    try {
      const gates = [s.gate(), s.gate(), s.gate()];
      const out = await Promise.all(Array.from({ length: 50 }, (_, i) => gates[i % 3]!.reserve(req({ idempotencyKey: 'mesma' }))));
      expect(out.filter((x) => x.ok).length).toBe(1);
      expect((await gates[0]!.snapshot(NOV)).totalMicro).toBe(1_000_000);
    } finally { await s.close(); }
  });

  it('chave inválida (vazia ou com ~) é recusada', async () => {
    const g = new BudgetGate(cfg, new MemoryLedgerStore());
    for (const k of ['', 'a~1']) expect((await g.reserve(req({ idempotencyKey: k }))).ok).toBe(false);
  });
});

describe('teto mensal agregado e virada de mês (ledger em PostgreSQL)', () => {
  it('reservas concorrentes em 3 instâncias nunca passam da verba do provedor (22) nem do teto de 50', async () => {
    const s = await setup();
    try {
      const gates = [s.gate(), s.gate(), s.gate()];
      const out = await Promise.all(Array.from({ length: 60 }, (_, i) => gates[i % 3]!.reserve(req({ idempotencyKey: `c${i}` }))));
      expect(out.filter((x) => x.ok).length).toBe(22);
      const total = (await gates[0]!.snapshot(NOV)).totalMicro;
      expect(total).toBe(22_000_000);
      expect(total).toBeLessThanOrEqual(50_000_000);
    } finally { await s.close(); }
  });

  it('mês novo começa zerado; o mês anterior segue contado após restart', async () => {
    const s = await setup();
    try {
      const g = s.gate();
      for (let i = 0; i < 22; i++) expect((await g.reserve(req({ idempotencyKey: `n${i}` }))).ok).toBe(true);
      expect((await g.reserve(req({ idempotencyKey: 'n-extra' }))).ok).toBe(false); // verba de novembro esgotada
      const g2 = s.gate(); // restart
      expect((await g2.snapshot(NOV)).totalMicro).toBe(22_000_000);
      expect((await g2.snapshot(DEZ)).totalMicro).toBe(0);
      expect((await g2.reserve(req({ at: DEZ, idempotencyKey: 'd1' }))).ok).toBe(true);
      expect((await g2.snapshot(DEZ)).totalMicro).toBe(1_000_000);
      expect((await g2.snapshot(NOV)).totalMicro).toBe(22_000_000);
    } finally { await s.close(); }
  });
});
