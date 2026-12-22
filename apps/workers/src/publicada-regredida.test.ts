// Matéria no ar com registro editorial de volta a 'aprovado' (22/12/2026): o conserto e a guarda que impede a gravação atrasada.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb } from '@ln/db/testing';
import type { Db } from '@ln/auth';
import type { ArticleRecord } from '@ln/editorial';
import { PgEditorialStore } from './editorial-store';
import { illustrateSafely } from './editorial-autopilot';
import { createImageBankHooks, type ImageBankRepo } from './image-bank';
import { restaurarPublicadas } from './publicada-regredida';

const SHA = 'a'.repeat(64);
const EM = '2026-12-22T07:33:21.000Z';
let t: Awaited<ReturnType<typeof createTestDb>>;
let store: PgEditorialStore;
const rec = (id: string, status: string): ArticleRecord => ({
  articleId: id, status, editoria: 'mercado', updatedAt: EM, blockers: [], findings: [], reviews: [], recheckCount: 0, evidences: [],
  draft: { slug: `slug-${id}`, headline: 'Manchete', resumo: 'Resumo', body: 'Corpo', claims: [], image: { mode: 'none', reason: 'sem foto' } },
}) as unknown as ArticleRecord;

beforeAll(async () => {
  t = await createTestDb();
  store = new PgEditorialStore(t.db as unknown as Db);
  const c = t.client as unknown as { query(sql: string, params?: unknown[]): Promise<unknown> };
  await c.query(`INSERT INTO editorias (slug, nome) VALUES ('mercado', 'Mercado') ON CONFLICT DO NOTHING`);
  for (const [id, noAr, trilha] of [['regredida', 'publicado', true], ['esperando', 'aprovado', false], ['sem_trilha', 'publicado', false]] as const) {
    await store.putArticle(rec(id, 'aprovado'));
    await c.query(`INSERT INTO articles (id, slug, titulo, resumo, tipo_conteudo, editoria, status, corpo, classe_de_dado, versao, publicado_em) VALUES ($1, $2, 'Manchete', 'Resumo', 'noticia', 'mercado', $3, 'Corpo', 'publico', 1, $4)`, [id, `slug-${id}`, noAr, noAr === 'publicado' ? EM : null]);
    await c.query(`INSERT INTO publication_receipts (id, article_id, versao, conteudo_sha256, checagens, aprovador, identidade_publicacao) VALUES ($1, $2, 1, $3, '[]', 'servico:fabrica', 'portal')`, [`rcb-${id}`, id, SHA]);
    if (trilha) await store.appendAudit({ at: EM, userId: null, action: 'article.published', target: id, detail: `recibo rcb-${id}` });
  }
});
afterAll(async () => { await t.close(); });

describe('publicada que voltou a aprovado', () => {
  it('volta a constar como publicada com o recibo da trilha; a que espera publicação e a sem prova ficam como estão; a segunda passada não faz nada', async () => {
    const o = { db: t.db as unknown as Db, store, siteBaseUrl: 'https://ln.example', log: () => {} };
    expect(await restaurarPublicadas(o)).toEqual(['regredida']);
    expect(await store.getArticle('regredida')).toMatchObject({
      status: 'publicado', publication: { receiptId: 'rcb-regredida', url: 'https://ln.example/noticia/slug-regredida', publishedAt: EM, contentSha256: SHA, slug: 'slug-regredida' },
    });
    expect((await store.getArticle('esperando'))!.status).toBe('aprovado');
    expect((await store.getArticle('sem_trilha'))!.status).toBe('aprovado');
    expect(await restaurarPublicadas(o)).toEqual([]);
  });

  it('foto escolhida depois da publicação não devolve a matéria a aprovado', async () => {
    const antes = rec('corrida', 'aprovado');
    antes.draft!.image = { mode: 'source_image', url: 'https://x.example/logo-banner.png', credit: 'x' } as never;
    await store.putArticle(antes);
    const bank = { add: async () => false, markUsed: async () => {}, deactivate: async () => {}, candidates: async () => { await store.putArticle({ ...antes, status: 'publicado' }); return []; } } as unknown as ImageBankRepo;
    const hooks = createImageBankHooks({ store, bank, log: () => {} });
    await illustrateSafely(store, antes, hooks.illustrate, () => {});
    expect((await store.getArticle('corrida'))!.status).toBe('publicado');
  });
});
