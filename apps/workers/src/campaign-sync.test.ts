import { describe, expect, it } from 'vitest';
import { createTestDb } from '@ln/db/testing';
import { schema } from '@ln/db';
import type { Db } from '@ln/auth';
import { sampleArticle } from '@ln/editorial/testing';
import { PgEditorialStore } from './editorial-store';
import { consolidateCampaignsTask, radarSyncTask } from './campaign-sync';

const ev = (id: string, sourceId: string, url: string, title: string, publishedAt: string) => ({
  id, sourceId, url, canonicalUrl: url, fetchedAt: '2026-12-07T15:00:00.000Z', contentSha256: 'a'.repeat(64), title, text: '', publishedAt, suspicious: false, suspiciousReasons: [],
});

describe('radar no worker (motor, M0-2)', () => {
  it('leva a caixa de pautas ao histórico e devolve as contagens e métricas do motor; segunda rodada não duplica', async () => {
    const t = await createTestDb();
    const db = t.db as unknown as Db;
    const store = new PgEditorialStore(db);
    await store.putArticle(sampleArticle('inbox-1', { status: 'rascunho', draft: undefined, evidences: [
      ev('e1', 'passageiro-de-primeira', 'https://passageirodeprimeira.com/livelo-smiles-100', 'Livelo oferece até 100% de bônus para Smiles até 10/12', '2026-12-07T12:00:00.000Z'),
    ] }));
    await store.putArticle(sampleArticle('inbox-2', { status: 'rascunho', draft: undefined, evidences: [
      ev('e2', 'pontos-pra-voar', 'https://pontospravoar.com/latam-todos-cartoes', 'LATAM Pass: 90% de bônus na transferência de todos os cartões, só hoje', '2026-12-07T16:00:00.000Z'),
    ] }));
    const now = new Date('2026-12-07T21:00:00Z');
    const r = await radarSyncTask(db, now);
    expect(r).toMatchObject({ novas: 2, apagadas: 0, leituras: 2, campanhas: 2, fontes: 2 });
    expect(await t.db.select().from(schema.campaignSignals)).toHaveLength(2);
    expect((await radarSyncTask(db, now)).novas).toBe(0);
  });

  it('consolida o histórico em loyalty_campaigns com situação e nota; reprocessar não duplica; leitura retirada some', async () => {
    const t = await createTestDb();
    const db = t.db as unknown as Db;
    const store = new PgEditorialStore(db);
    await store.putArticle(sampleArticle('inbox-1', { status: 'rascunho', draft: undefined, evidences: [
      ev('e1', 'passageiro-de-primeira', 'https://passageirodeprimeira.com/livelo-smiles-100', 'Livelo oferece até 100% de bônus para Smiles até 10/12', '2026-12-07T12:00:00.000Z'),
      ev('e2', 'pontos-pra-voar', 'https://pontospravoar.com/latam-todos-cartoes', 'LATAM Pass: 90% de bônus na transferência de todos os cartões, só hoje', '2026-12-07T16:00:00.000Z'),
    ] }));
    const now = new Date('2026-12-08T12:00:00Z');
    await radarSyncTask(db, now);
    const r = await consolidateCampaignsTask(db, now);
    expect(r).toMatchObject({ campanhas: 2, comNota: 2, retroativas: 0, removidas: 0 });
    const rows = await t.db.select().from(schema.loyaltyCampaigns);
    const smiles = rows.find((x) => x.destination === 'smiles')!;
    expect(smiles).toMatchObject({ pairKey: 'transfer_bonus|livelo|smiles', bonusPct: 100, status: 'vigente', scoreBadge: 'sem_historico', scoreVersion: 'nota-v0', firstSourceId: 'passageiro-de-primeira' });
    expect(smiles.score).toBeGreaterThan(0);
    expect((await consolidateCampaignsTask(db, now)).campanhas).toBe(2);
    expect(await t.db.select().from(schema.loyaltyCampaigns)).toHaveLength(2);
    // retirada: apaga a leitura e a campanha some na próxima consolidação
    await t.db.delete(schema.campaignSignals).where((await import('drizzle-orm')).eq(schema.campaignSignals.sourceId, 'pontos-pra-voar'));
    expect((await consolidateCampaignsTask(db, now)).removidas).toBe(1);
  });

  it('campanha registrada pela redação (red-…) não é apagada pela consolidação do motor', async () => {
    const t = await createTestDb();
    const db = t.db as unknown as Db;
    const now = new Date('2026-12-08T12:00:00Z');
    await t.db.insert(schema.loyaltyCampaigns).values({
      id: 'red-teste-1', pairKey: 'livelo>smiles', kind: 'transfer_bonus', origin: 'livelo', destination: 'smiles', beneficiary: null,
      bonusPct: 80, allPartners: false, flash: false, firstSeenAt: new Date('2026-12-05T03:00:00Z'), firstSeenPrecision: 'day',
      lastSeenAt: now, validFrom: new Date('2026-12-05T03:00:00Z'), validTo: null, officialConfirmed: true, retroactive: false,
      label: 'Livelo → Smiles', signalCount: 0, firstSourceId: 'redacao', firstUrl: 'https://exemplo.test/fonte', status: 'vigente', updatedAt: now,
    });
    const r = await consolidateCampaignsTask(db, now);
    expect(r.removidas).toBe(0);
    expect((await t.db.select().from(schema.loyaltyCampaigns)).map((x) => x.id)).toContain('red-teste-1');
  });

  it('grava o preço do milheiro citado (M0-5) e não duplica', async () => {
    const t = await createTestDb();
    const db = t.db as unknown as Db;
    await new PgEditorialStore(db).putArticle(sampleArticle('inbox-m', { status: 'rascunho', draft: undefined, evidences: [
      { ...ev('m1', 'melhores-destinos', 'https://melhoresdestinos.com.br/smiles-compra', 'Smiles: compra de milhas com 50% de bônus deixa o milheiro a R$ 16,80', '2026-12-07T12:00:00.000Z') },
    ] }));
    const now = new Date('2026-12-07T21:00:00Z');
    expect((await radarSyncTask(db, now)).milheiros).toBe(1);
    expect((await radarSyncTask(db, now)).milheiros).toBe(0);
    // a migração da carga curada (PR #186) já traz cotações próprias: confere só a lida desta fonte
    const lidas = (await t.db.select().from(schema.milePriceQuotes)).filter((x) => x.sourceId === 'melhores-destinos');
    expect(lidas).toHaveLength(1);
    expect(lidas[0]).toMatchObject({ program: 'smiles', priceBrl: 16.8, kind: 'custo_campanha', sourceId: 'melhores-destinos' });
  });

  it('oferta forte (nota 80+, ao vivo, últimas 48 h) vira alerta uma vez só; histórica não alerta', async () => {
    const t = await createTestDb();
    const db = t.db as unknown as Db;
    const sig = (id: string, at: string, bonus: number, extra: Record<string, unknown> = {}) => ({
      id, sourceId: 'pontos-pra-voar', official: false, url: `https://pontospravoar.com/${id}`, title: `Livelo e Smiles ${bonus}% de bônus`, observedAt: new Date(at), precision: 'day',
      kind: 'transfer_bonus', origin: 'livelo', destination: 'smiles', beneficiary: 'gol', bonusPct: bonus, allPartners: false, flash: false,
      validFrom: null, validTo: null, confidence: 1, extractedAt: new Date(at), ...extra,
    });
    await t.db.insert(schema.campaignSignals).values([
      sig('a', '2026-03-01T12:00:00Z', 60), sig('b', '2026-06-01T12:00:00Z', 70), sig('c', '2026-09-01T12:00:00Z', 80),
      sig('d', '2026-12-08T10:00:00Z', 100, { validTo: new Date('2026-12-15T23:59:00Z') }),
      sig('e', '2026-12-08T09:00:00Z', 120, { sourceId: 'retro:pontos-pra-voar', origin: 'esfera', url: 'https://pontospravoar.com/e' }),
    ] as never);
    const logs: string[] = [];
    const orig = console.error;
    console.error = (l: string) => { logs.push(l); };
    try {
      const now = new Date('2026-12-08T12:00:00Z');
      expect((await consolidateCampaignsTask(db, now)).alertas).toBe(1);
      expect((await consolidateCampaignsTask(db, now)).alertas).toBe(0);
    } finally { console.error = orig; }
    const [a, ...resto] = await t.db.select().from(schema.offerAlerts);
    expect(resto).toHaveLength(0);
    expect(a).toMatchObject({ pairKey: 'transfer_bonus|livelo|smiles', bonusPct: 100, seenAt: null });
    expect(a!.score).toBeGreaterThanOrEqual(80);
    expect(logs.filter((l) => l.includes('ALERTA oferta forte'))).toHaveLength(1);
  });
});
