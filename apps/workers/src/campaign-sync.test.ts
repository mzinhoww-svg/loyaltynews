import { describe, expect, it } from 'vitest';
import { createTestDb } from '@ln/db/testing';
import { schema } from '@ln/db';
import type { Db } from '@ln/auth';
import { sampleArticle } from '@ln/editorial/testing';
import { PgEditorialStore } from './editorial-store';
import { radarSyncTask } from './campaign-sync';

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
});
