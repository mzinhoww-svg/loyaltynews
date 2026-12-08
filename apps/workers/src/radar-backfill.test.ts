import { describe, expect, it } from 'vitest';
import { createTestDb } from '@ln/db/testing';
import { schema } from '@ln/db';
import type { Db } from '@ln/auth';
import { SEED_SOURCES, SourceRegistry, sourceFingerprint, type Source } from '@ln/editorial';
import { PgEditorialStore } from './editorial-store';
import { RETRO_QUERIES, backfillTask, retroIntervalMs, retroUrls } from './radar-backfill';
import { consolidateCampaignsTask } from './campaign-sync';

const item = (title: string, link: string, pub: string) => `<item><title>${title}</title><link>${link}</link><pubDate>${new Date(pub).toUTCString()}</pubDate></item>`;
const rss = (...items: string[]) => `<?xml version="1.0"?><rss><channel>${items.join('')}</channel></rss>`;

async function habilitar(db: Db, ids: string[]) {
  const store = new PgEditorialStore(db);
  for (const id of ids) {
    const s = SEED_SOURCES.find((x) => x.id === id)!;
    await store.putSourceState({ sourceId: id, enabled: true, termsStatus: 'approved', urlVerified: true, paywall: 'none', updatedAt: '2026-12-01T00:00:00Z', updatedBy: 'admin',
      review: { reviewer: 'admin', at: '2026-12-01T00:00:00Z', termsStatus: 'approved', termsNote: '', urlVerified: true, robotsChecked: true, paywall: 'none', fingerprint: sourceFingerprint(s) } });
  }
}
const ready = (id: string): Source => ({ ...SEED_SOURCES.find((s) => s.id === id)!, enabled: true, termsStatus: 'approved', urlVerified: true, paywall: 'none', robotsRespected: true }) as unknown as Source;

describe('carga retroativa do radar (M1-1)', () => {
  it('busca em feed do WordPress nas duas formas; ritmo de 15% do teto do site', () => {
    expect(retroUrls({ host: 'pontospravoar.com' }, 'transferência bonificada', 3)).toEqual([
      'https://pontospravoar.com/?s=transfer%C3%AAncia+bonificada&feed=rss2&paged=3',
      'https://pontospravoar.com/search/transfer%C3%AAncia+bonificada/feed/rss2/?paged=3',
    ]);
    expect(retroIntervalMs(ready('pontos-pra-voar'))).toBe(20 * 60_000);
    expect(retroIntervalMs(ready('passageiro-de-primeira'))).toBeGreaterThanOrEqual(60 * 60_000);
  });

  it('lê página a página, grava como "retro:<fonte>", pula posts da última semana, continua de onde parou e conclui no fim do arquivo', async () => {
    const t = await createTestDb();
    const db = t.db as unknown as Db;
    await habilitar(db, ['pontos-pra-voar']);
    const pages: Record<number, string> = {
      1: rss(
        item('Livelo oferece até 100% de bônus na transferência para a Smiles', 'https://pontospravoar.com/livelo-smiles-100/', '2026-12-05T12:00:00Z'),
        item('Esfera dá 80% de bônus para a Smiles até 20/10', 'https://pontospravoar.com/esfera-smiles-80/', '2026-10-15T12:00:00Z'),
      ),
      2: rss(item('Livelo e Smiles: 70% de bônus na transferência', 'https://pontospravoar.com/livelo-smiles-70/', '2025-09-01T12:00:00Z')),
    };
    const lidos: string[] = [];
    const collector = { fetchPage: async (_s: Source, url: string) => {
      lidos.push(url);
      const p = Number(new URL(url).searchParams.get('paged'));
      return pages[p] ? { body: pages[p] } : { skip: { url, code: 'http_error', detail: '404' } };
    } };
    const task = backfillTask({ db, collector: collector as never, registry: new SourceRegistry(SEED_SOURCES) });
    const t0 = new Date('2026-12-08T12:00:00Z').getTime();
    const at = (min: number) => new Date(t0 + min * 60_000);

    expect(await task.run(at(0))).toMatchObject({ paginas: 1, novas: 1, andando: 1 });
    expect((await task.run(at(10))).fontesNaoDevidas).toBe(1);
    expect(await task.run(at(25))).toMatchObject({ paginas: 1, novas: 1 });
    // página 3 não existe: a primeira busca conclui
    await task.run(at(50));
    const sig = await t.db.select().from(schema.campaignSignals);
    expect(sig.map((s) => s.sourceId)).toEqual(['retro:pontos-pra-voar', 'retro:pontos-pra-voar']);
    expect(sig.map((s) => s.url).sort()).toEqual(['https://pontospravoar.com/esfera-smiles-80', 'https://pontospravoar.com/livelo-smiles-70']);
    const [b] = await t.db.select().from(schema.radarBackfill);
    expect(b).toMatchObject({ query: RETRO_QUERIES[0], status: 'concluida', pages: 2, signals: 2, nextPage: 3 });
    expect(lidos.slice(0, 3).map((u) => new URL(u).searchParams.get('paged'))).toEqual(['1', '2', '3']);
    // a próxima execução passa para a segunda busca
    await task.run(at(75));
    expect(new URL(lidos.at(-1)!).searchParams.get('s')).toBe(RETRO_QUERIES[1]);

    // consolidada, a campanha só com leituras retroativas fica marcada como histórica
    await consolidateCampaignsTask(db, at(80));
    const camps = await t.db.select().from(schema.loyaltyCampaigns);
    expect(camps.length).toBe(2);
    expect(camps.every((c) => c.retroactive)).toBe(true);
  });

  it('robots.txt barrando as duas formas de busca deixa a fonte bloqueada, sem outro caminho; falha passageira tenta de novo depois', async () => {
    const t = await createTestDb();
    const db = t.db as unknown as Db;
    await habilitar(db, ['pontos-pra-voar']);
    const lidos: string[] = [];
    const robots = { fetchPage: async (_s: Source, url: string) => { lidos.push(url); return { skip: { url, code: 'robots_disallow', detail: '/' } }; } };
    const task = backfillTask({ db, collector: robots as never });
    await task.run(new Date('2026-12-08T12:00:00Z'));
    expect(lidos).toHaveLength(2);
    expect((await t.db.select().from(schema.radarBackfill))[0]).toMatchObject({ status: 'bloqueada', lastError: 'robots.txt barra a busca do site' });

    const t2 = await createTestDb();
    await habilitar(t2.db as unknown as Db, ['pontos-pra-voar']);
    const flaky = { fetchPage: async (_s: Source, url: string) => ({ skip: { url, code: 'rate_limited', detail: 'HTTP 429 da fonte' } }) };
    const task2 = backfillTask({ db: t2.db as unknown as Db, collector: flaky as never });
    expect(await task2.run(new Date('2026-12-08T12:00:00Z'))).toMatchObject({ paginas: 0, andando: 1 });
    expect((await t2.db.select().from(schema.radarBackfill))[0]).toMatchObject({ status: 'andando', nextPage: 1, lastError: 'rate_limited: HTTP 429 da fonte' });
  });
});
