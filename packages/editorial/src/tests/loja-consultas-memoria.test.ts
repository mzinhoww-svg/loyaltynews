// Incidente de memória de 17/12/2026 (11:26Z em diante): a rodada da Fábrica lia a tabela de matérias inteira várias vezes (coleta,
// barradas anteriores, slug de cada rascunho) e segurava uma cópia por toda a rodada. Agora consulta só o que precisa.
import { describe, expect, it } from 'vitest';
import { InMemoryEditorialStore, articlesWhere, articlesWithSlug, evidenceKeys, slugTaken } from '../api/store';
import type { ArticleRecord, EditorialStore } from '../api/store';
import { collectFromSources } from '../factory/collect';
import { SourceRegistry } from '../sources/registry';
import { Collector } from '../collector/collector';
import { COLLECT_ON, MockFetcher } from '../../fixtures/mock-web.mock';

const rec = (id: string, status: ArticleRecord['status'], updatedAt: string, slug?: string): ArticleRecord => ({
  articleId: id, status, editoria: 'mercado', updatedAt, blockers: [], findings: [], reviews: [], recheckCount: 0,
  evidences: [{ id: `ev_${id}`, sourceId: 's', url: `https://x.example/${id}`, canonicalUrl: `https://x.example/${id}`, fetchedAt: updatedAt, contentSha256: '', title: 't', text: 'texto', publishedAt: null, suspicious: false, suspiciousReasons: [] }],
  ...(slug ? { draft: { slug } } : {}),
} as unknown as ArticleRecord);

async function loja(): Promise<InMemoryEditorialStore> {
  const s = new InMemoryEditorialStore();
  await s.putArticle(rec('a', 'bloqueado', '2026-12-17T10:00:00.000Z'));
  await s.putArticle(rec('b', 'aprovado', '2026-12-01T10:00:00.000Z', 'slug-b'));
  await s.putArticle(rec('c', 'bloqueado', '2026-11-01T10:00:00.000Z'));
  return s;
}

describe('consultas enxutas da loja editorial', () => {
  it('filtra por status e por atualização', async () => {
    const s = await loja();
    expect((await articlesWhere(s, { statuses: ['bloqueado'] })).map((a) => a.articleId).sort()).toEqual(['a', 'c']);
    expect((await articlesWhere(s, { statuses: ['bloqueado'], updatedSinceIso: '2026-12-10T00:00:00.000Z' })).map((a) => a.articleId)).toEqual(['a']);
    expect((await evidenceKeys(s)).map((k) => k.articleId).sort()).toEqual(['a', 'b', 'c']);
    expect(await slugTaken(s, 'slug-b')).toBe(true);
    expect(await slugTaken(s, 'outro')).toBe(false);
    expect((await articlesWithSlug(s, 'slug-b')).map((a) => a.articleId)).toEqual(['b']);
    expect(await articlesWithSlug(s, 'outro')).toEqual([]);
  });

  it('loja antiga (sem as consultas novas) cai no filtro em memória', async () => {
    const base = await loja();
    const antiga = { listArticles: () => base.listArticles() } as unknown as EditorialStore;
    expect((await articlesWhere(antiga, { statuses: ['aprovado'] })).map((a) => a.articleId)).toEqual(['b']);
    expect((await evidenceKeys(antiga)).length).toBe(3);
    expect(await slugTaken(antiga, 'slug-b')).toBe(true);
    expect((await articlesWithSlug(antiga, 'slug-b')).map((a) => a.articleId)).toEqual(['b']);
  });

  it('a coleta não lê a tabela inteira', async () => {
    const s = await loja();
    s.listArticles = async () => { throw new Error('listArticles não deveria ser chamado na coleta'); };
    const out = await collectFromSources({ store: s, registry: new SourceRegistry([]), collector: new Collector(new MockFetcher({}), { flags: COLLECT_ON }), now: () => new Date('2026-12-17T12:00:00Z') });
    expect(out.items).toEqual([]);
  });
});
