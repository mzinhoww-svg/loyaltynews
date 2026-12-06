// Varredura semanal de pessoas e empresas novas: só evidência PRIMÁRIA da janela de 7 dias; idempotente; liga só com chave + flag.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb } from '@ln/db/testing';
import type { Db as IntelDb } from '@ln/intelligence';
import { runDiscoverySweep, startIntelligenceDiscovery, type DiscoveryStore } from './intelligence-discovery';

let t: Awaited<ReturnType<typeof createTestDb>>;
let db: IntelDb;
beforeAll(async () => {
  t = await createTestDb();
  const c = t.client as unknown as { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> };
  db = { query: async (sql: string, params?: unknown[]) => ({ rows: (await c.query(sql, params)).rows }) } as unknown as IntelDb;
});
afterAll(async () => { await t.close(); });

const NOW = new Date('2026-12-06T22:00:00Z');
const ev = (id: string, over: Record<string, unknown> = {}) => ({
  id, sourceId: 'mock-ri', url: `https://ri.mock.example/${id}`, fetchedAt: '2026-12-05T10:00:00Z', publishedAt: null,
  contentSha256: id.padEnd(64, '0').slice(0, 64), title: `MOCK ${id}`, sourceTier: 'primary' as const,
  text: 'MOCK Ana Exemplo foi nomeada diretora de Marketing da Empresa Alfa Exemplo. A companhia cresceu.', ...over,
});
const store = (evs: ReturnType<typeof ev>[]): DiscoveryStore => ({ listArticles: async () => [{ evidences: evs }] });
const nome = (id: string) => (id === 'mock-ri' ? 'MOCK RI' : undefined);
const count = async (tb: string) => Number((await db.query<{ c: string }>(`SELECT count(*)::text c FROM intelligence.${tb}`)).rows[0]!.c);

describe('varredura semanal do Intelligence', () => {
  it('ingere pessoa e empresa de evidência primária da semana; ignora secundária e antiga; reexecutar não duplica', async () => {
    const evs = [ev('a1'), ev('b2', { sourceTier: 'secondary', text: 'MOCK Carlos Teste foi nomeado diretor de Vendas da Gama Exemplo.' }), ev('c3', { fetchedAt: '2026-11-20T10:00:00Z', text: 'MOCK Dora Teste foi nomeada presidente da Delta Exemplo.' })];
    const r1 = await runDiscoverySweep({ db, store: store(evs), now: NOW, sourceName: nome });
    expect(r1).toMatchObject({ evidencias: 1, ingeridas: 1, falhas: 0 });
    const pessoas = await count('person');
    expect(pessoas).toBeGreaterThan(0);
    const r2 = await runDiscoverySweep({ db, store: store(evs), now: NOW, sourceName: nome });
    expect(r2).toMatchObject({ evidencias: 1, ingeridas: 0, jaIngeridas: 1 });
    expect(await count('person')).toBe(pessoas);
  });
  it('fonte sem nome conhecido conta como falha, sem ingerir', async () => {
    const r = await runDiscoverySweep({ db, store: store([ev('d4', { sourceId: 'desconhecida' })]), now: NOW, sourceName: nome });
    expect(r).toMatchObject({ evidencias: 1, ingeridas: 0, falhas: 1 });
  });
  it('só liga com LN_INTELLIGENCE_REREAD=on e a flag intelligencePessoas', () => {
    const s = store([]);
    expect(startIntelligenceDiscovery({ db, store: s, env: {}, flags: () => true, log: () => {} })).toBeNull();
    expect(startIntelligenceDiscovery({ db, store: s, env: { LN_INTELLIGENCE_REREAD: 'on' }, flags: () => false, log: () => {} })).toBeNull();
    expect(startIntelligenceDiscovery({ db, store: s, env: { LN_INTELLIGENCE_REREAD: 'on' }, flags: () => { throw new Error('x'); }, log: () => {} })).toBeNull();
    const h = startIntelligenceDiscovery({ db, store: s, env: { LN_INTELLIGENCE_REREAD: 'on' }, flags: () => true, log: () => {} });
    expect(h).not.toBeNull();
    h!.stop();
  });
});
