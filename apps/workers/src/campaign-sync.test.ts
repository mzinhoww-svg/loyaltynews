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

  it('grava o preço do milheiro citado (M0-5) e não duplica', async () => {
    const t = await createTestDb();
    const db = t.db as unknown as Db;
    await new PgEditorialStore(db).putArticle(sampleArticle('inbox-m', { status: 'rascunho', draft: undefined, evidences: [
      { ...ev('m1', 'melhores-destinos', 'https://melhoresdestinos.com.br/smiles-compra', 'Smiles: compra de milhas com 50% de bônus deixa o milheiro a R$ 16,80', '2026-12-07T12:00:00.000Z') },
    ] }));
    const now = new Date('2026-12-07T21:00:00Z');
    expect((await radarSyncTask(db, now)).milheiros).toBe(1);
    expect((await radarSyncTask(db, now)).milheiros).toBe(0);
    const [q] = await t.db.select().from(schema.milePriceQuotes);
    expect(q).toMatchObject({ program: 'smiles', priceBrl: 16.8, kind: 'custo_campanha', sourceId: 'melhores-destinos' });
  });
});
