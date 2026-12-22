// Consultas enxutas do PgEditorialStore contra PostgreSQL de verdade (PGlite): incidente de memória de 17/12/2026.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb } from '@ln/db/testing';
import type { Db } from '@ln/auth';
import type { ArticleRecord } from '@ln/editorial';
import { DIGEST_TEXT_CHARS, EVIDENCE_KEYS_BATCH, PgEditorialStore } from './editorial-store';

let t: Awaited<ReturnType<typeof createTestDb>>;
let store: PgEditorialStore;
beforeAll(async () => {
  t = await createTestDb();
  store = new PgEditorialStore(t.db as unknown as Db);
  const rec = (id: string, status: string, updatedAt: string, slug?: string, n = 1) => ({
    articleId: id, status, editoria: 'mercado', updatedAt, blockers: [], findings: [], reviews: [], recheckCount: 0,
    evidences: Array.from({ length: n }, (_, i) => ({ id: `ev_${id}_${i}`, sourceId: 's', url: `https://x.example/${id}/${i}`, canonicalUrl: `https://x.example/${id}/${i}`, fetchedAt: updatedAt, contentSha256: '', title: 't', text: 'texto', publishedAt: null, suspicious: false, suspiciousReasons: [] })),
    ...(slug ? { draft: { slug } } : {}),
  }) as unknown as ArticleRecord;
  await store.putArticle(rec('a', 'bloqueado', '2026-12-17T10:00:00.000Z', undefined, 2));
  await store.putArticle(rec('b', 'aprovado', '2026-12-01T10:00:00.000Z', 'slug-b'));
  await store.putArticle(rec('c', 'bloqueado', '2026-11-01T10:00:00.000Z'));
  // registros antigos sem lista de evidências (null, objeto ou ausente): a consulta não pode falhar por eles (falhou em produção 12:33Z)
  await store.putArticle({ ...rec('d', 'rascunho', '2026-12-17T10:00:00.000Z'), evidences: null } as unknown as ArticleRecord);
  await store.putArticle({ ...rec('e', 'rascunho', '2026-12-17T10:00:00.000Z'), evidences: {} } as unknown as ArticleRecord);
  const semCampo = { ...(rec('f', 'rascunho', '2026-12-17T10:00:00.000Z') as unknown as Record<string, unknown>) };
  delete semCampo['evidences'];
  await store.putArticle(semCampo as unknown as ArticleRecord);
  await store.appendAudit({ at: '2026-12-17T01:00:00.000Z', userId: null, action: 'x', target: 'h1' });
  await store.appendAudit({ at: '2026-12-17T03:00:00.000Z', userId: null, action: 'x', target: 'h1' });
  await store.appendAudit({ at: '2026-12-17T03:00:00.000Z', userId: null, action: 'y', target: 'h1' });
});
afterAll(async () => { await t.close(); });

describe('PgEditorialStore: consultas filtradas no banco', () => {
  it('eachArticlesWhere entrega em lotes as mesmas matérias do filtro', async () => {
    const ids: string[] = [];
    await store.eachArticlesWhere({ statuses: ['bloqueado'] }, (lote) => { ids.push(...lote.map((a) => a.articleId)); });
    expect(ids).toEqual(['a', 'c']);
  });
  it('listArticlesWhere', async () => {
    expect((await store.listArticlesWhere({ statuses: ['bloqueado'] })).map((a) => a.articleId).sort()).toEqual(['a', 'c']);
    expect((await store.listArticlesWhere({ statuses: ['bloqueado'], updatedSinceIso: '2026-12-10T00:00:00.000Z' })).map((a) => a.articleId)).toEqual(['a']);
    expect((await store.listArticlesWhere({ updatedSinceIso: '2026-11-15T00:00:00.000Z', statuses: ['bloqueado', 'aprovado'] })).length).toBe(2);
  });
  it('listEvidenceDigest traz só os campos do radar, corta o texto e pula registros sem lista', async () => {
    const longo = { ...(await store.getArticle('c'))! };
    longo.evidences = longo.evidences.map((e) => ({ ...e, text: 'x'.repeat(5000) }));
    await store.putArticle(longo);
    const d = await store.listEvidenceDigest();
    expect(d.map((r) => r.evidences.length)).toEqual([2, 1, 1]);
    expect(Object.keys(d[0]!.evidences[0]!).sort()).toEqual(['canonicalUrl', 'fetchedAt', 'publishedAt', 'sourceId', 'text', 'title', 'url']);
    expect(d[2]!.evidences[0]!.text).toHaveLength(DIGEST_TEXT_CHARS);
  });
  it('listEvidenceKeys traz uma linha por evidência, sem texto', async () => {
    const k = await store.listEvidenceKeys();
    expect(k.length).toBe(4);
    expect(k.find((x) => x.articleId === 'a' && x.canonicalUrl === 'https://x.example/a/1')).toBeTruthy();
  });
  it('listEvidenceKeys pagina por lotes', async () => {
    for (let i = 0; i < EVIDENCE_KEYS_BATCH + 5; i++) await store.putArticle({ ...(await store.getArticle('c'))!, articleId: `z${String(i).padStart(4, '0')}`, evidences: [{ ...(await store.getArticle('c'))!.evidences[0]!, canonicalUrl: `https://x.example/z/${i}` }] });
    const k = await store.listEvidenceKeys();
    expect(k.length).toBe(4 + EVIDENCE_KEYS_BATCH + 5);
    expect(new Set(k.map((x) => x.canonicalUrl)).size).toBe(k.length);
  });
  it('NUL (\\u0000) vindo do modelo sai antes de gravar: ->> na tabela segue funcionando (22P05 em produção 17/12)', async () => {
    await store.putArticle({ ...(await store.getArticle('b'))!, articleId: 'nul', draft: { slug: 'slug-nul', headline: 'a\u0000b' } } as unknown as ArticleRecord);
    expect(await store.slugTaken('slug-nul')).toBe(true);
    expect(((await store.getArticle('nul'))!.draft as unknown as { headline: string }).headline).toBe('ab');
  });
  it('slugTaken', async () => {
    expect(await store.slugTaken('slug-b')).toBe(true);
    expect(await store.slugTaken('nada')).toBe(false);
  });
  it('slugTaken não quebra com registro que tem \\u0000 no JSON (22P05 em produção, 17/12 15:55Z)', async () => {
    await store.putArticle({ ...(await store.getArticle('b'))!, articleId: 'nul', draft: { slug: 'slug-nul', body: 'a\u0000b' } } as unknown as ArticleRecord);
    expect(await store.slugTaken('slug-nul')).toBe(true);
    expect(await store.slugTaken('slug-b')).toBe(true);
    expect(await store.slugTaken('nada')).toBe(false);
    expect(await store.slugTaken('slug')).toBe(false);
  });
  it('listArticlesWithSlug: só as matérias com o slug no rascunho, sem ler a tabela inteira (publicação presa 21/12)', async () => {
    expect((await store.listArticlesWithSlug('slug-b')).map((a) => a.articleId)).toEqual(['b']);
    expect(await store.listArticlesWithSlug('slug')).toEqual([]);
    expect(await store.listArticlesWithSlug('nada')).toEqual([]);
  });
  it('listAuditWhere', async () => {
    expect((await store.listAuditWhere({ actions: ['x'], target: 'h1', sinceIso: '2026-12-17T02:00:00.000Z' })).length).toBe(1);
    expect((await store.listAuditWhere({ actions: ['x', 'y'] })).length).toBe(3);
  });
});
