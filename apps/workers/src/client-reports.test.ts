import { describe, expect, it } from 'vitest';
import { createTestDb } from '@ln/db/testing';
import { schema } from '@ln/db';
import type { Db } from '@ln/auth';
import { clientReportsTask } from './client-reports';

describe('relatórios por cliente no motor (Fase 3)', () => {
  it('sem cliente ativo não faz nada; com cliente grava briefing da semana e painéis (trimestre atual e, no começo, o anterior)', async () => {
    const t = await createTestDb();
    const db = t.db as unknown as Db;
    expect(await clientReportsTask(db, new Date('2026-12-08T15:00:00Z'))).toEqual({ clientes: 0 });
    const at = new Date('2026-10-05T15:00:00Z');
    await t.db.insert(schema.intelClients).values([
      { id: 'c1', name: 'Cliente Um', ownPrograms: ['latampass'], competitors: ['smiles'], active: true, createdAt: at, updatedAt: at },
      { id: 'c2', name: 'Cliente Pausado', ownPrograms: ['azul'], competitors: ['smiles'], active: false, createdAt: at, updatedAt: at },
    ]);
    expect(await clientReportsTask(db, at)).toEqual({ clientes: 1, briefings: 1, paineis: 2 });
    const reps = await t.db.select().from(schema.clientReports);
    expect(reps.map((r) => `${r.clientId} ${r.kind} ${r.period}`).sort()).toEqual(['c1 briefing 2026-10-05', 'c1 painel 2026-T3', 'c1 painel 2026-T4']);
    expect(await clientReportsTask(db, at)).toMatchObject({ briefings: 1 });
    expect(await t.db.select().from(schema.clientReports)).toHaveLength(3);
  });
});
