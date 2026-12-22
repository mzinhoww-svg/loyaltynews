import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@ln/auth';
import { schema } from '@ln/db';
import { createTestDb } from '@ln/db/testing';
import { DP126_BASIS, type ArticleRecord, type ImageDecision, type ImageJudge } from '@ln/editorial';
import { PgEditorialStore } from './editorial-store';
import { bankImageId, fotoOriginal, PgImageBank } from './image-bank';
import { REPARO_ACAO, repararFotosPublicadas } from './foto-publicada-reparo';

const NOW = new Date('2026-12-22T01:00:00Z');
const GALEAO = 'https://img.example/galeao.jpg', MINI = 'https://img.example/escritorio-150x150.jpg?crop=1', GRANDE = 'https://img.example/escritorio.jpg', ICONE = 'https://img.example/favicon.png', BRASILIA = 'https://img.example/brasilia.jpg', BOA = 'https://img.example/boa.jpg';
const foto = (url: string, fonte: string): ImageDecision => ({ mode: 'source_image', sourceId: 'panrotas', url, credit: 'Reprodução/Fonte', creditLink: `https://fonte.example/${fonte}`, basis: { ...DP126_BASIS } });
const rec = (id: string, headline: string, image: ImageDecision): ArticleRecord => ({
  articleId: id, editoria: 'travel', status: 'publicado', evidences: [{ id: `e-${id}`, sourceId: 'panrotas', url: `https://fonte.example/${id}` }], blockers: [], findings: [], reviews: [], recheckCount: 0, updatedAt: NOW.toISOString(),
  draft: { headline, resumo: 'Resumo.', body: 'x', image, editoria: 'travel', tipoConteudo: 'noticia', classeDeDado: 'public', patrocinado: false, evidenceIds: [] },
} as unknown as ArticleRecord);

describe('reparo das fotos publicadas', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>; let db: Db;
  beforeEach(async () => {
    t = await createTestDb(); db = t.db as unknown as Db;
    await db.insert(schema.editorias).values([{ slug: 'travel', nome: 'Travel' }] as never).onConflictDoNothing();
    const store = new PgEditorialStore(db);
    const casos: Array<[string, string, ImageDecision]> = [
      ['galeao', 'Aeroporto do Galeão prevê novas rotas no verão', foto(GALEAO, 'galeao')],
      ['brasilia', 'Aeroporto de Brasília vai a leilão', foto(GALEAO, 'galeao')], // emprestada do Galeão
      ['nubank', 'Nubank ganha selo contra fraudes', foto(MINI, 'nubank')],
      ['esfera', 'Esfera lista formas de usar pontos', foto(ICONE, 'esfera')],
      ['boa', 'Aeroporto de Recife amplia voos', foto(BOA, 'boa')],
    ];
    for (const [id, titulo, image] of casos) {
      await store.putArticle(rec(id, titulo, image));
      const im = image as Extract<ImageDecision, { mode: 'source_image' }>;
      await db.insert(schema.articles).values({ id, slug: id, titulo, editoria: 'travel', corpo: 'x', resumo: 'r', status: 'publicado', publicadoEm: NOW, imagem: { url: im.url, origem: 'fonte_terceiro', credito: im.credit, link: im.creditLink, baseDeDireito: 'excecao_validada' } } as never);
    }
    await new PgImageBank(db).add({ id: bankImageId(BRASILIA), url: BRASILIA, credit: 'Reprodução/Fonte', creditLink: 'https://fonte.example/bsb', basis: { ...DP126_BASIS }, alt: null, tags: ['editoria:travel', 'tema:aeroporto', 'fonte:panrotas'], editoria: 'travel', sourceId: 'panrotas', origin: 'materia', firstArticleId: null });
  });
  afterEach(async () => { await t.close(); });

  const pequena = async (u: string) => u === MINI || u === ICONE;
  const juiz: ImageJudge = async (img, a) => ({ fits: !(img.url === GALEAO && a.articleId === 'brasilia') && !(a.articleId === 'esfera'), kind: 'unrelated', reason: 'outro lugar' }) as never;
  const rodar = (judge?: ImageJudge) => repararFotosPublicadas({
    connect: async () => ({ db: { query: (async (s: string, p?: unknown[]) => ({ rows: (await t.client.query(s, p as never)).rows })) as never }, release: () => undefined }),
    store: new PgEditorialStore(db), bank: new PgImageBank(db), pequena, env: {}, now: () => NOW, log: () => undefined, ...(judge ? { judge } : {}),
  });
  const urls = async () => Object.fromEntries((await t.client.query(`SELECT id, imagem->>'url' AS u FROM articles`)).rows.map((r) => [(r as { id: string }).id, (r as { u: string | null }).u]));

  it('sem juiz disponível a foto emprestada fica para a próxima subida', async () => {
    const r = await rodar(async () => null);
    expect(r).toMatchObject({ status: 'done', falhas: 0 });
    expect((await urls()).brasilia).toBe(GALEAO);
    const feitas = (await t.client.query(`SELECT record->>'target' AS id FROM editorial_audit WHERE record->>'action' = '${REPARO_ACAO}'`)).rows.map((x) => (x as { id: string }).id);
    expect(feitas).not.toContain('brasilia');
  });

  it('troca a emprestada e o ícone, usa o tamanho original, não toca na dona nem na boa, e não repete', async () => {
    const draftAntes = JSON.stringify((await new PgEditorialStore(db).getArticle('brasilia'))!.draft);
    const r = await rodar(juiz);
    expect(r.falhas).toBe(0);
    expect(await urls()).toEqual({ galeao: GALEAO, brasilia: BRASILIA, nubank: GRANDE, esfera: null, boa: BOA });
    expect(JSON.stringify((await new PgEditorialStore(db).getArticle('brasilia'))!.draft)).toBe(draftAntes); // recibo segue válido
    expect(await rodar(juiz)).toMatchObject({ candidatas: 0, trocadas: 0 });
  });

  it('2ª passada: quem ficou sem foto na 1ª recebe uma já usada em outra matéria, e quem já tinha foto não é revisto', async () => {
    await t.client.query(`UPDATE articles SET imagem = NULL WHERE id = 'esfera'`);
    for (const id of ['esfera', 'nubank', 'brasilia']) await t.client.query(`INSERT INTO editorial_audit (at, record) VALUES ($1, $2::json)`, [NOW.toISOString(), JSON.stringify({ at: NOW.toISOString(), userId: null, action: REPARO_ACAO, target: id, detail: 'fotos-1; x -> y' })]);
    await new PgImageBank(db).add({ id: bankImageId(BOA), url: BOA, credit: 'Reprodução/Fonte', creditLink: 'https://fonte.example/boa', basis: { ...DP126_BASIS }, alt: null, tags: ['marca:esfera', 'editoria:travel'], editoria: 'travel', sourceId: 'panrotas', origin: 'materia', firstArticleId: null });
    expect(await rodar(async () => null)).toMatchObject({ trocadas: 0, falhas: 0 });
    const r = await rodar(async (img) => ({ fits: img.url === BOA, kind: img.url === BOA ? 'ok' : 'off_topic', reason: '' }));
    expect(r).toMatchObject({ candidatas: 1, trocadas: 1, falhas: 0 });
    expect(await urls()).toMatchObject({ esfera: BOA, nubank: MINI, brasilia: GALEAO });
  });

  it('endereço original da miniatura do WordPress', () => {
    expect(fotoOriginal(MINI)).toBe(GRANDE);
    expect(fotoOriginal(BOA)).toBeNull();
  });
});
