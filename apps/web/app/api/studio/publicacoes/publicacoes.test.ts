/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON das respostas */
// L-14: módulo Publicações do Studio. Lista e histórico (leitura com sessão + MFA + materias:read) e despublicação pela rota que já existe
// (POST /api/materias/{id}/transicao, materias:publish, nota obrigatória). Origem interna: Fábrica (registro editorial ou recibo do serviço) ou manual.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { sampleArticle, sampleCorrection } from '@ln/editorial/testing';
import { PgEditorialStore } from '@ln/workers/editorial-store';
import { call, makeApp, seedEvidence } from '../../_lib/testkit';
import { FABRICA_SERVICE_ACTOR } from '../../_lib/editorial/servico-fabrica';
import { linkCanonico } from '../../_lib/publicacoes';
import * as lista from './route';
import * as uma from './[id]/route';
import * as transicao from '../../materias/[id]/transicao/route';

let app: Awaited<ReturnType<typeof makeApp>>;
let admin: Awaited<ReturnType<typeof app.actor>>;
let chefe: Awaited<ReturnType<typeof app.actor>>;
let editor: Awaited<ReturnType<typeof app.actor>>;
let revisor: Awaited<ReturnType<typeof app.actor>>;
let comercial: Awaited<ReturnType<typeof app.actor>>;

const L = '/api/studio/publicacoes';

async function artigo(id: string, status: 'rascunho' | 'publicado' | 'corrigido' | 'despublicado', publicadoEm: string | null, ev?: string) {
  await app.db.insert(schema.articles).values({
    id, slug: `slug-${id}`, titulo: `Título ${id}`, editoria: 'pontos', status, resumo: 'Resumo curto.', corpo: 'Corpo da matéria.', publicadoEm: publicadoEm ? new Date(publicadoEm) : null,
  });
  if (ev) await app.db.insert(schema.articleSources).values({ articleId: id, evidenceId: ev });
}

beforeAll(async () => {
  app = await makeApp({ publicacaoPortal: true });
  [admin, chefe, editor, revisor, comercial] = [
    await app.actor('admin'), await app.actor('editor_chefe'), await app.actor('editor'), await app.actor('revisor'), await app.actor('comercial'),
  ];
  const [ev] = await seedEvidence(app.db, 1);
  // fab-1: Fábrica pelo registro editorial; fab-2: Fábrica pelo recibo da identidade de serviço; man-1: manual; rasc: nunca foi ao ar
  await artigo('fab-1', 'publicado', '2026-11-21T10:00:00Z', ev);
  await artigo('fab-2', 'publicado', '2026-11-22T09:00:00Z');
  await artigo('man-1', 'corrigido', '2026-11-20T08:00:00Z', ev);
  await artigo('desp-1', 'despublicado', '2026-11-19T08:00:00Z');
  await artigo('rasc', 'rascunho', null);
  const store = new PgEditorialStore(app.db);
  await store.putArticle(sampleArticle('fab-1', { status: 'publicado' }));
  await app.db.insert(schema.publicationReceipts).values([
    { id: 'rc-fab-2', articleId: 'fab-2', versao: 1, conteudoSha256: 'a'.repeat(64), checagens: [{ tipo: 'fatos', resultado: 'aprovado', autorModelo: 'openai' }], aprovador: FABRICA_SERVICE_ACTOR, identidadePublicacao: 'portal', emitidoEm: new Date('2026-11-22T08:59:00Z') },
    { id: 'rc-man-1', articleId: 'man-1', versao: 1, conteudoSha256: 'b'.repeat(64), checagens: [{ tipo: 'fatos', resultado: 'aprovado', autorModelo: 'anthropic' }], aprovador: chefe.id, identidadePublicacao: 'portal', emitidoEm: new Date('2026-11-20T07:00:00Z') },
  ]);
  await app.db.insert(schema.articleTransitions).values({ id: 'tr-man-1', articleId: 'man-1', de: 'aprovado', para: 'publicado', actorId: chefe.id, nota: null, receiptId: 'rc-man-1', at: new Date('2026-11-20T08:00:00Z') });
  await store.putCorrection(sampleCorrection('caso-1', 'man-1'));
}, 120_000);
afterAll(async () => {
  await app.close();
});

describe('autenticação e RBAC', () => {
  it('sem sessão 401; só senha 403 MFA_REQUIRED; comercial 403 (lista e histórico)', async () => {
    expect((await call(lista.GET, 'GET', { path: L })).status).toBe(401);
    expect((await call(uma.GET, 'GET', { path: `${L}/fab-1`, params: { id: 'fab-1' } })).status).toBe(401);
    const solo = await app.passwordOnly('editor_chefe');
    const s = await call(lista.GET, 'GET', { path: L, as: solo });
    expect(s.status).toBe(403);
    expect(s.body.error.code).toBe('MFA_REQUIRED');
    for (const r of [await call(lista.GET, 'GET', { path: L, as: comercial }), await call(uma.GET, 'GET', { path: `${L}/fab-1`, params: { id: 'fab-1' }, as: comercial })]) {
      expect(r.status).toBe(403);
      expect(r.body.error.code).toBe('FORBIDDEN');
    }
    expect((await call(lista.GET, 'GET', { path: L, as: revisor })).status).toBe(200);
  });
});

describe('lista', () => {
  it('só quem foi ao ar, da publicação mais recente para a mais antiga, com fonte, link canônico e origem', async () => {
    const r = await call(lista.GET, 'GET', { path: L, as: editor });
    expect(r.status).toBe(200);
    expect(r.body.total).toBe(4);
    expect(r.body.data.map((p: any) => p.id)).toEqual(['fab-2', 'fab-1', 'man-1', 'desp-1']);
    const porId = Object.fromEntries(r.body.data.map((p: any) => [p.id, p]));
    expect(porId['fab-1']).toMatchObject({ origem: 'fabrica', status: 'publicado', editoria: 'pontos', titulo: 'Título fab-1', fonte: { nome: 'Fonte', url: expect.stringMatching(/^https:\/\/example\.org\//) } });
    expect(porId['fab-2'].origem).toBe('fabrica');
    expect(porId['man-1'].origem).toBe('manual');
    expect(porId['desp-1']).toMatchObject({ origem: 'manual', status: 'despublicado', fonte: null });
    expect(porId['fab-1'].linkCanonico).toBe(linkCanonico('slug-fab-1'));
    expect(porId['fab-1'].publicadoEm).toBe('2026-11-21T10:00:00.000Z');
  });
  it('filtros de estado e origem; filtro desconhecido 400; paginação', async () => {
    const fab = await call(lista.GET, 'GET', { path: L, query: { origem: 'fabrica' }, as: editor });
    expect(fab.body.data.map((p: any) => p.id)).toEqual(['fab-2', 'fab-1']);
    const man = await call(lista.GET, 'GET', { path: L, query: { origem: 'manual' }, as: editor });
    expect(man.body.data.map((p: any) => p.id)).toEqual(['man-1', 'desp-1']);
    const desp = await call(lista.GET, 'GET', { path: L, query: { status: 'despublicado' }, as: editor });
    expect(desp.body.data.map((p: any) => p.id)).toEqual(['desp-1']);
    expect((await call(lista.GET, 'GET', { path: L, query: { status: 'rascunho' }, as: editor })).status).toBe(400);
    expect((await call(lista.GET, 'GET', { path: L, query: { origem: 'modelo' }, as: editor })).status).toBe(400);
    const pg = await call(lista.GET, 'GET', { path: L, query: { limit: '1', offset: '1' }, as: editor });
    expect(pg.body).toMatchObject({ total: 4, limit: 1, offset: 1 });
    expect(pg.body.data.map((p: any) => p.id)).toEqual(['fab-1']);
  });
  it('link canônico: base do portal quando configurada, senão o caminho /noticia/{slug}', () => {
    expect(linkCanonico('a-b', { NEXT_PUBLIC_SITE_URL: 'https://www.loyaltynews.com.br/' })).toBe('https://www.loyaltynews.com.br/noticia/a-b');
    expect(linkCanonico('a-b', {})).toBe('/noticia/a-b');
  });
});

describe('histórico', () => {
  it('recibos, transições e casos de correção, sem dado pessoal e sem o autor da checagem', async () => {
    const r = await call(uma.GET, 'GET', { path: `${L}/man-1`, params: { id: 'man-1' }, as: editor });
    expect(r.status).toBe(200);
    const h = r.body.data;
    expect(h.publicacao).toMatchObject({ id: 'man-1', origem: 'manual', status: 'corrigido' });
    expect(h.recibos).toEqual([{ id: 'rc-man-1', versao: 1, emitidoEm: '2026-11-20T07:00:00.000Z', aprovador: 'Teste editor_chefe', checagens: [{ tipo: 'fatos', resultado: 'aprovado' }] }]);
    expect(h.transicoes).toEqual([{ id: 'tr-man-1', de: 'aprovado', para: 'publicado', at: '2026-11-20T08:00:00.000Z', nota: null, ator: 'Teste editor_chefe' }]);
    expect(h.correcoes).toEqual([{ id: 'caso-1', kind: 'right_of_reply', state: 'received', receivedAt: '2026-11-23T12:00:00.000Z', aceita: null, avisoPublicadoEm: null }]);
    const texto = JSON.stringify(r.body);
    for (const proibido of ['Requerente MOCK', 'contato@mock.example', 'Resposta MOCK', 'anthropic', 'openai', chefe.email]) expect(texto).not.toContain(proibido);
  });
  it('recibo da identidade de serviço aparece como "Fábrica"', async () => {
    const r = await call(uma.GET, 'GET', { path: `${L}/fab-2`, params: { id: 'fab-2' }, as: editor });
    expect(r.body.data.recibos[0].aprovador).toBe('Fábrica');
    expect(JSON.stringify(r.body)).not.toContain(FABRICA_SERVICE_ACTOR);
  });
  it('matéria que nunca foi ao ar ou inexistente: 404', async () => {
    expect((await call(uma.GET, 'GET', { path: `${L}/rasc`, params: { id: 'rasc' }, as: editor })).status).toBe(404);
    expect((await call(uma.GET, 'GET', { path: `${L}/nada`, params: { id: 'nada' }, as: editor })).status).toBe(404);
  });
});

describe('despublicação pela rota existente (mesmas guardas)', () => {
  const despublicar = (id: string, as: typeof chefe | null, body: Record<string, unknown>) => call(transicao.POST, 'POST', { path: `/api/materias/${id}/transicao`, params: { id }, body: { para: 'despublicado', ...body }, as });
  it('sem sessão 401, só senha 403, editor e revisor 403, sem motivo 422: nada muda', async () => {
    expect((await despublicar('fab-1', null, { nota: 'Erro factual grave.' })).status).toBe(401);
    expect((await despublicar('fab-1', await app.passwordOnly('admin'), { nota: 'Erro factual grave.' })).body.error.code).toBe('MFA_REQUIRED');
    for (const quem of [editor, revisor]) expect((await despublicar('fab-1', quem, { nota: 'Erro factual grave.' })).status).toBe(403);
    const semNota = await despublicar('fab-1', chefe, {});
    expect(semNota.status).toBe(422);
    expect(semNota.body.error.code).toBe('NOTE_REQUIRED');
    const r = await call(uma.GET, 'GET', { path: `${L}/fab-1`, params: { id: 'fab-1' }, as: editor });
    expect(r.body.data.publicacao.status).toBe('publicado');
  });
  it('editor-chefe despublica matéria da Fábrica com motivo; o histórico mostra a despublicação com a nota', async () => {
    const r = await despublicar('fab-1', chefe, { nota: 'Número errado na matéria da Fábrica.', versaoEsperada: 1 });
    expect(r.status).toBe(200);
    expect(r.body.data.status).toBe('despublicado');
    const h = (await call(uma.GET, 'GET', { path: `${L}/fab-1`, params: { id: 'fab-1' }, as: editor })).body.data;
    expect(h.publicacao).toMatchObject({ status: 'despublicado', origem: 'fabrica' });
    expect(h.transicoes.at(-1)).toMatchObject({ de: 'publicado', para: 'despublicado', nota: 'Número errado na matéria da Fábrica.', ator: 'Teste editor_chefe' });
    // e o admin também pode (materias:publish)
    expect((await despublicar('fab-2', admin, { nota: 'Retirada pela chefia.' })).status).toBe(200);
  });
});
