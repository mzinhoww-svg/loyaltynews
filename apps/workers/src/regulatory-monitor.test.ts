import { describe, expect, it } from 'vitest';
import { createTestDb } from '@ln/db/testing';
import { schema } from '@ln/db';
import type { Db } from '@ln/auth';
import { sampleArticle } from '@ln/editorial/testing';
import { PgEditorialStore } from './editorial-store';
import { recentRegulatory, regulatoryTask } from './regulatory-monitor';

const ev = (id: string, sourceId: string, url: string, title: string) => ({
  id, sourceId, url, canonicalUrl: url, fetchedAt: '2026-12-07T15:00:00.000Z', contentSha256: 'a'.repeat(64), title, text: '', publishedAt: '2026-12-07T12:00:00.000Z', suspicious: false, suspiciousReasons: [],
});

describe('monitor regulatório no motor (M3-2)', () => {
  it('grava só publicação oficial sobre fidelidade, não duplica e tira o item retirado pela fonte', async () => {
    const t = await createTestDb();
    const db = t.db as unknown as Db;
    const store = new PgEditorialStore(db);
    await store.putArticle(sampleArticle('inbox-1', { status: 'rascunho', draft: undefined, evidences: [
      ev('e1', 'camara-noticias', 'https://www.camara.leg.br/noticias/1', 'Comissão aprova PL 1234/2025 que regula a venda de milhas'),
      ev('e2', 'camara-noticias', 'https://www.camara.leg.br/noticias/2', 'Comissão aprova regras para ferrovias'),
      ev('e3', 'pontos-pra-voar', 'https://pontospravoar.com/pl', 'PL quer regular a venda de milhas'),
    ] }));
    const now = new Date('2026-12-08T12:00:00Z');
    expect(await regulatoryTask(db, now)).toEqual({ lidos: 1, novos: 1, apagados: 0 });
    expect((await regulatoryTask(db, now)).novos).toBe(0);
    const [r] = await recentRegulatory(db);
    expect(r).toMatchObject({ sourceId: 'camara-noticias', kind: 'projeto_de_lei', bill: 'PL 1234/2025' });
    await store.putArticle(sampleArticle('inbox-1', { status: 'rascunho', draft: undefined, evidences: [
      { ...ev('e1', 'camara-noticias', 'https://www.camara.leg.br/noticias/1', ''), title: '' },
    ] }));
    expect((await regulatoryTask(db, now)).apagados).toBe(1);
    expect(await t.db.select().from(schema.regulatoryItems)).toHaveLength(0);
  });
});
