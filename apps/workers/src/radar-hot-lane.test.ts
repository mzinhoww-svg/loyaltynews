import { describe, expect, it } from 'vitest';
import { createTestDb } from '@ln/db/testing';
import { schema } from '@ln/db';
import type { Db } from '@ln/auth';
import { SEED_SOURCES, SourceRegistry, sourceFingerprint, type Source } from '@ln/editorial';
import { PgEditorialStore } from './editorial-store';
import { HOT_SOURCE_IDS, hotIntervalMs, hotLaneTask } from './radar-hot-lane';

const RSS = `<?xml version="1.0"?><rss><channel>
<item><title>Livelo oferece até 100% de bônus na transferência para a Smiles até 12/12</title><link>https://pontospravoar.com/livelo-smiles-100/</link><pubDate>Mon, 07 Dec 2026 12:05:00 +0000</pubDate></item>
<item><title>Guia: as melhores salas VIP de Guarulhos</title><link>https://pontospravoar.com/salas-vip/</link><pubDate>Mon, 07 Dec 2026 10:00:00 +0000</pubDate></item>
</channel></rss>`;

const ready = (id: string): Source => ({ ...SEED_SOURCES.find((s) => s.id === id)!, enabled: true, termsStatus: 'approved', urlVerified: true, paywall: 'none', robotsRespected: true }) as unknown as Source;
/** Habilitação como o Studio grava (revisão com a impressão digital da fonte). */
async function habilitar(db: Db, ids: string[]) {
  const store = new PgEditorialStore(db);
  for (const id of ids) {
    const s = SEED_SOURCES.find((x) => x.id === id)!;
    await store.putSourceState({ sourceId: id, enabled: true, termsStatus: 'approved', urlVerified: true, paywall: 'none', updatedAt: '2026-12-01T00:00:00Z', updatedBy: 'admin',
      review: { reviewer: 'admin', at: '2026-12-01T00:00:00Z', termsStatus: 'approved', termsNote: '', urlVerified: true, robotsChecked: true, paywall: 'none', fingerprint: sourceFingerprint(s) } });
  }
}

describe('faixa quente do radar (M0-3)', () => {
  it('frequência: 1/4 do teto do site, no mínimo 10 min; blog com restrição bem mais espaçado', () => {
    expect(hotIntervalMs(ready('pontos-pra-voar'))).toBe(12 * 60_000);
    expect(hotIntervalMs(ready('passageiro-de-primeira'))).toBeGreaterThanOrEqual(40 * 60_000);
    expect(HOT_SOURCE_IDS.every((id) => SEED_SOURCES.some((s) => s.id === id && s.feedUrl))).toBe(true);
  });

  it('lê só o feed das fontes habilitadas, grava a campanha com a hora do feed e respeita o intervalo da fonte', async () => {
    const t = await createTestDb();
    const db = t.db as unknown as Db;
    const lidos: string[] = [];
    const collector = { fetchPage: async (s: Source, url: string) => { lidos.push(`${s.id} ${url}`); return { body: RSS }; } };
    await habilitar(db, ['pontos-pra-voar', 'infomoney']);
    const registry = new SourceRegistry(SEED_SOURCES);
    const task = hotLaneTask({ db, collector: collector as never, registry });
    const r = await task.run(new Date('2026-12-07T13:00:00Z'));
    expect(lidos).toEqual(['pontos-pra-voar https://pontospravoar.com/feed/']);
    expect(r).toMatchObject({ feedsLidos: 1, itens: 2, campanhasLidas: 1, novas: 1 });
    const [row] = await t.db.select().from(schema.campaignSignals);
    expect(row).toMatchObject({ sourceId: 'pontos-pra-voar', origin: 'livelo', destination: 'smiles', bonusPct: 100, precision: 'exact' });
    expect(row!.observedAt.toISOString()).toBe('2026-12-07T12:05:00.000Z');
    // 5 min depois: a fonte ainda não está no horário (12 min)
    expect((await task.run(new Date('2026-12-07T13:05:00Z'))).feedsNaoDevidos).toBe(1);
    // 15 min depois: lê de novo e não duplica
    expect(await task.run(new Date('2026-12-07T13:15:00Z'))).toMatchObject({ feedsLidos: 1, novas: 0 });
  });

  it('feed recusado pelo site conta como falha e não grava nada', async () => {
    const t = await createTestDb();
    const collector = { fetchPage: async (_s: Source, url: string) => ({ skip: { url, code: 'challenge', detail: 'x' } }) };
    await habilitar(t.db as unknown as Db, ['pontos-pra-voar']);
    const task = hotLaneTask({ db: t.db as unknown as Db, collector: collector as never });
    expect(await task.run(new Date('2026-12-07T13:00:00Z'))).toMatchObject({ feedsLidos: 0, feedsComFalha: 1, novas: 0 });
  });
});
