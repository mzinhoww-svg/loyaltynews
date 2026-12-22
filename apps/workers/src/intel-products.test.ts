import { describe, expect, it } from 'vitest';
import { createTestDb } from '@ln/db/testing';
import { schema } from '@ln/db';
import type { Db } from '@ln/auth';
import { intelProductsTask, latestSnapshot, pairCampaigns } from './intel-products';

let n = 0;
const row = (firstSeenAt: string, bonusPct: number, extra: Partial<typeof schema.loyaltyCampaigns.$inferInsert> = {}): typeof schema.loyaltyCampaigns.$inferInsert => ({
  id: `camp-${n++}`, pairKey: 'transfer_bonus|livelo|smiles', kind: 'transfer_bonus', origin: 'livelo', destination: 'smiles', beneficiary: 'gol', bonusPct,
  allPartners: false, flash: false, firstSeenAt: new Date(firstSeenAt), firstSeenPrecision: 'day', lastSeenAt: new Date(firstSeenAt), officialConfirmed: false,
  retroactive: false, label: 'Livelo → Smiles', signalCount: 1, firstSourceId: 'blog', firstUrl: 'https://x/1', status: 'encerrada', score: 60, updatedAt: new Date(firstSeenAt),
  ...extra,
});

describe('produtos do Intelligence no motor (Fase 1)', () => {
  it('grava as fotos de histórico, índice e mapa; rodar de novo regrava o mesmo período sem duplicar', async () => {
    const t = await createTestDb();
    const db = t.db as unknown as Db;
    await t.db.insert(schema.loyaltyCampaigns).values([
      row('2026-06-10T12:00:00Z', 70), row('2026-12-01T12:00:00Z', 80, { score: 60 }),
      row('2026-12-07T12:00:00Z', 100, { status: 'vigente', score: 90 }),
      row('2026-12-08T12:00:00Z', 50, { origin: 'esfera', pairKey: 'transfer_bonus|esfera|smiles', score: 30 }),
    ]);
    const now = new Date('2026-12-08T15:00:00Z');
    // foto da semana corrente, do tempo em que o índice zerava na segunda: precisa sair
    await t.db.insert(schema.intelSnapshots).values({ product: 'indice_agressividade', period: '2026-12-07', payload: { rows: [] }, methodology: 'produtos-v1', gatesOk: false, gateNotes: [], computedAt: now });
    const r = await intelProductsTask(db, now);
    expect(r).toMatchObject({ campanhas: 4, pares: 2, programasNoIndice: 1, arestas: 2 });
    await intelProductsTask(db, new Date('2026-12-08T16:00:00Z'));
    expect(await t.db.select().from(schema.intelSnapshots)).toHaveLength(7);
    expect((await latestSnapshot(db, 'edicao_pro'))!.payload).toMatchObject({ week: '2026-12-07' });
    expect((await latestSnapshot(db, 'anuario'))).toMatchObject({ period: '2026', gatesOk: false });
    expect((await latestSnapshot(db, 'bloco_newsletter'))!.payload).toMatchObject({ title: 'Radar de campanhas', week: '2026-12-07' });

    const idx = await latestSnapshot(db, 'indice_agressividade');
    expect(idx).toMatchObject({ period: '2026-11-30', methodology: 'produtos-v1', gatesOk: false });
    expect((idx!.payload as { rows: { program: string; sumScores: number }[] }).rows).toEqual([expect.objectContaining({ program: 'smiles', sumScores: 60 })]);
    expect(idx!.gateNotes[0]).toMatch(/^índice/);
    const hist = await latestSnapshot(db, 'historico_pares');
    expect(hist!.period).toBe('2026-12-08');
    expect((hist!.payload as { pairs: unknown[] }).pairs).toHaveLength(2);
    expect((await latestSnapshot(db, 'mapa_parcerias'))!.period).toBe('2026-12');

    const pc = await pairCampaigns(db, 'transfer_bonus|livelo|smiles', now);
    expect(pc.map((c) => c.bonusPct)).toEqual([100, 80, 70]);
  });
});
