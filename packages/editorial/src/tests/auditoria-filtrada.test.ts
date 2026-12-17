// Incidente de 17/12/2026 (2ª parte): cada leitura de blog com restrição (StoreReadBudget) e cada rodada da Fábrica liam a trilha
// de auditoria INTEIRA do banco (centenas de MB por rodada; o worker estourou a memória ao decodificar o resultado). Agora pedem só as
// linhas da ação, do alvo e da janela que interessam.
import { describe, expect, it } from 'vitest';
import { InMemoryEditorialStore } from '../api/store';
import { StoreReadBudget } from '../factory/read-budget';

describe('trilha filtrada', () => {
  it('listAuditWhere filtra por ação, alvo e início', async () => {
    const s = new InMemoryEditorialStore();
    await s.appendAudit({ at: '2026-12-17T01:00:00.000Z', userId: null, action: 'a', target: 'x' });
    await s.appendAudit({ at: '2026-12-17T03:00:00.000Z', userId: null, action: 'a', target: 'x' });
    await s.appendAudit({ at: '2026-12-17T03:00:00.000Z', userId: null, action: 'a', target: 'y' });
    await s.appendAudit({ at: '2026-12-17T03:00:00.000Z', userId: null, action: 'b', target: 'x' });
    expect((await s.listAuditWhere({ actions: ['a'] })).length).toBe(3);
    expect((await s.listAuditWhere({ actions: ['a', 'b'], target: 'x' })).length).toBe(3);
    expect((await s.listAuditWhere({ actions: ['a'], target: 'x', sinceIso: '2026-12-17T02:00:00.000Z' })).map((a) => a.at)).toEqual(['2026-12-17T03:00:00.000Z']);
  });

  it('StoreReadBudget não lê a trilha inteira', async () => {
    const s = new InMemoryEditorialStore();
    let inteira = 0;
    const orig = s.listAudit.bind(s);
    s.listAudit = async () => { inteira++; return orig(); };
    const b = new StoreReadBudget(s);
    const t0 = Date.parse('2026-12-17T04:00:00Z');
    expect((await b.reserve('blog.example', t0, 2, 3_600_000, 10_000)).allowed).toBe(true);
    const r2 = await b.reserve('blog.example', t0, 2, 3_600_000, 10_000);
    expect(r2.allowed).toBe(true);
    expect(r2.waitMs).toBe(10_000);
    expect((await b.reserve('blog.example', t0 + 20_000, 2, 3_600_000, 10_000)).allowed).toBe(false);
    expect((await b.reserve('outro.example', t0, 2, 3_600_000, 10_000)).allowed).toBe(true);
    expect(inteira).toBe(0);
  });
});
