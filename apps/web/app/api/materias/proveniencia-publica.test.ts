// Despacho do PM (26/11 19:30Z): proveniência obrigatória na rota pública de matérias.
// Todo item de /api/publico/materias e o detalhe por slug trazem fonte {nome,url}, dataPublicacao e
// dataValidacao; matéria sem fonte nomeada sai da resposta e o detalhe responde 404 (fail-closed), e
// nenhum payload público carrega excerpt.
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { call, makeApp } from '../_lib/testkit';
import * as pubList from '../publico/materias/route';
import * as pubOne from '../publico/materias/[slug]/route';

let app: Awaited<ReturnType<typeof makeApp>>;
const PUBLICADO_EM = new Date('2026-11-21T09:00:00Z');
const CAPTURADO_EM = new Date('2026-11-20T10:00:00Z');
let seq = 0;

beforeAll(async () => {
  app = await makeApp();
}, 120_000);
afterAll(async () => {
  await app.close();
});
beforeEach(async () => {
  await app.db.delete(schema.articleSources);
  await app.db.delete(schema.articles);
});

async function article(slug: string, over: Partial<typeof schema.articles.$inferInsert> = {}) {
  const id = `prov-art-${++seq}`;
  await app.db.insert(schema.articles).values({
    id,
    slug,
    titulo: `Matéria ${slug}`,
    resumo: `Resumo de ${slug}.`,
    editoria: 'pontos',
    corpo: 'Texto publicado com fatos verificáveis.',
    status: 'publicado',
    publicadoEm: PUBLICADO_EM,
    ...over,
  });
  return id;
}

/** Fonte + evidência + vínculo com a matéria; nome vazio simula linha sem proveniência legível. */
async function link(articleId: string, nome: string, url = 'https://jornal.example/materia') {
  const sourceId = `prov-src-${++seq}`;
  await app.db.insert(schema.sources).values({ id: sourceId, nome, url: 'https://jornal.example', tipo: 'site' });
  const evidenceId = `prov-ev-${++seq}`;
  await app.db.insert(schema.evidences).values({ id: evidenceId, sourceId, url, capturadoEm: CAPTURADO_EM, sha256: 'a'.repeat(64) });
  await app.db.insert(schema.articleSources).values({ articleId, evidenceId });
  return { sourceId, evidenceId };
}

describe('proveniência pública de matérias (fail-closed)', () => {
  it('lista e detalhe trazem fonte nomeada, data de publicação e data de validação', async () => {
    const id = await article('materia-provavel');
    await link(id, 'Jornal Exemplo');

    const list = await call(pubList.GET, 'GET', { path: '/api/publico/materias' });
    expect(list.status).toBe(200);
    const card = list.body.data.find((m: { slug: string }) => m.slug === 'materia-provavel');
    expect(card).toMatchObject({
      fontes: [{ nome: 'Jornal Exemplo', url: 'https://jornal.example/materia', capturadoEm: CAPTURADO_EM.toISOString() }],
      dataPublicacao: PUBLICADO_EM.toISOString(),
      dataValidacao: CAPTURADO_EM.toISOString(),
    });
    // chaves exatas da fonte pública (F1): nome, url e capturadoEm — nada de sourceId/sha256
    expect(Object.keys(card.fontes[0]).sort()).toEqual(['capturadoEm', 'nome', 'url']);

    const one = await call(pubOne.GET, 'GET', { path: '/api/publico/materias/materia-provavel', params: { slug: 'materia-provavel' } });
    expect(one.status).toBe(200);
    expect(one.body.data).toMatchObject({
      fontes: [{ nome: 'Jornal Exemplo', url: 'https://jornal.example/materia', capturadoEm: CAPTURADO_EM.toISOString() }],
      dataPublicacao: PUBLICADO_EM.toISOString(),
      dataValidacao: CAPTURADO_EM.toISOString(),
    });
    expect(Object.keys(one.body.data.fontes[0]).sort()).toEqual(['capturadoEm', 'nome', 'url']);

    for (const payload of [list.body, one.body]) {
      expect(JSON.stringify(payload)).not.toContain('excerpt');
      expect(JSON.stringify(payload)).not.toContain('trecho');
    }
  });

  it('matéria com fonte sem nome legível não sai da lista e o detalhe responde 404', async () => {
    const semNome = await article('materia-sem-nome');
    await link(semNome, '   ');
    await article('materia-sem-fonte');

    const list = await call(pubList.GET, 'GET', { path: '/api/publico/materias' });
    expect(list.status).toBe(200);
    const slugs = list.body.data.map((m: { slug: string }) => m.slug);
    expect(slugs).not.toContain('materia-sem-nome');
    expect(slugs).not.toContain('materia-sem-fonte');
    expect(list.body.total).toBe(0);

    for (const slug of ['materia-sem-nome', 'materia-sem-fonte']) {
      const one = await call(pubOne.GET, 'GET', { path: `/api/publico/materias/${slug}`, params: { slug } });
      expect(one.status).toBe(404);
      expect(one.body.error.code).toBe('NOT_FOUND');
    }
  });

  it('remover a fonte tira o item da lista e fecha o detalhe na mesma hora', async () => {
    const id = await article('materia-fonte-removida');
    await link(id, 'Jornal Exemplo');
    expect((await call(pubList.GET, 'GET', { path: '/api/publico/materias' })).body.data.map((m: { slug: string }) => m.slug)).toContain(
      'materia-fonte-removida',
    );

    await app.db.delete(schema.articleSources).where(eq(schema.articleSources.articleId, id));

    const list = await call(pubList.GET, 'GET', { path: '/api/publico/materias' });
    expect(list.body.data.map((m: { slug: string }) => m.slug)).not.toContain('materia-fonte-removida');
    const one = await call(pubOne.GET, 'GET', { path: '/api/publico/materias/materia-fonte-removida', params: { slug: 'materia-fonte-removida' } });
    expect(one.status).toBe(404);
  });
});
