/* eslint-disable @typescript-eslint/no-explicit-any -- entrada do BudgetGate no teste */
// Painel de custo do FinOps: dias do mês em São Paulo, projeção linear e gasto por dia lido do ledger único.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeApp } from '../../app/api/_lib/testkit';
import { budgetGate } from '../../app/api/_lib/orcamento';
import { custoPorDia, diaSP, inicioDoMesSP, marcaDoMes, projetar, publicadasNoMes } from './custo';

describe('datas e projeção', () => {
  it('dia em São Paulo vira à meia-noite local (03:00 UTC)', () => {
    expect(diaSP(new Date('2026-12-07T02:59:00Z'))).toEqual({ data: '2026-12-06', dia: 6, diasNoMes: 31 });
    expect(diaSP(new Date('2026-12-07T03:00:00Z')).dia).toBe(7);
    expect(inicioDoMesSP(new Date('2026-12-15T12:00:00Z')).toISOString()).toBe('2026-12-01T03:00:00.000Z');
  });
  it('projeção linear; dia de estouro só quando o ritmo passa do teto', () => {
    const meio = new Date('2026-12-16T15:00:00Z'); // ~15,5 dias de 31
    expect(projetar(10_000_000, 50_000_000, meio).diaEstouro).toBeNull();
    const p = projetar(40_000_000, 50_000_000, meio);
    expect(p.projetadoMicro).toBeGreaterThan(50_000_000);
    expect(p.diaEstouro).toBeGreaterThanOrEqual(19);
    expect(p.diaEstouro).toBeLessThanOrEqual(20);
    expect(projetar(0, 50_000_000, meio)).toMatchObject({ projetadoMicro: 0, diaEstouro: null });
  });
  it('marca do mês: 0 no começo, metade no meio, 100 no fim, sempre pelo horário de São Paulo', () => {
    expect(marcaDoMes(new Date('2026-12-01T03:00:00Z'))).toBe(0);
    expect(marcaDoMes(new Date('2026-12-16T15:00:00Z'))).toBe(50);
    expect(marcaDoMes(new Date('2027-01-01T02:59:00Z'))).toBe(100); // 31/12, 23h59 em São Paulo
    expect(marcaDoMes(new Date('2026-02-15T03:00:00Z'))).toBe(50); // fevereiro de 28 dias
  });
});

describe('ledger', () => {
  let app: Awaited<ReturnType<typeof makeApp>>;
  beforeAll(async () => { app = await makeApp(); }, 120_000);
  afterAll(async () => { await app.close(); });
  it('gasto por dia soma o ledger do mês e preenche os dias sem gasto com zero', async () => {
    const at = app.clock.now;
    const r = await budgetGate(app.db).reserve({ taskId: 'editorial_draft', taskClass: 'essential', lane: 'text', provider: 'anthropic', model: 'anthropic/claude-sonnet-5.5', escalation: false, amountUsd: 0.25, at } as any);
    expect(r.ok).toBe(true);
    const dias = await custoPorDia(app.db, at);
    expect(dias).toHaveLength(diaSP(at).dia);
    expect(dias.at(-1)).toEqual({ data: diaSP(at).data, micro: 250_000 });
    expect(dias.slice(0, -1).every((d) => d.micro === 0)).toBe(true);
    expect(await publicadasNoMes(app.db, at)).toBe(0);
  });
});
