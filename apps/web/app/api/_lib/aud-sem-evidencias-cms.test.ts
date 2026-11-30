/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON e rascunhos MOCK da prova */
/**
 * Prova independente (auditoria fase 01, 29/11/2026) dos itens que estavam como SEM EVIDENCIAS em
 * audit/FUNCTIONAL_STATUS.md: S41 (correcao no CMS e na Fabrica) e S42 (despublicacao).
 * So testes: banco PGlite em memoria, rotas reais, nenhum contato com producao.
 */
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sampleArticle } from '@ln/editorial/testing';
import type { ArticleRecord } from '@ln/editorial';
import { schema } from '@ln/db';
import { PgEditorialStore } from '@ln/workers/editorial-store';
import { call, makeApp, seedEvidence, type Actor } from './testkit';
import { dispatchEditorial as d } from './editorial';
import * as materias from '../materias/route';
import * as materia from '../materias/[id]/route';
import * as transicao from '../materias/[id]/transicao/route';
import * as recibos from '../materias/[id]/recibos/route';
import * as pubOne from '../publico/materias/[slug]/route';
import * as pubList from '../publico/materias/route';

const S = (p: string) => `/api/studio/editorial${p}`;
const P = (id: string) => S(`/articles/${id}/publication`);
const URL_PUB = 'https://loyaltynews.example/noticia/prova';
const CHECK = [{ tipo: 'fatos', resultado: 'aprovado', autorModelo: 'openai' }];

let app: Awaited<ReturnType<typeof makeApp>>;
let store: PgEditorialStore;
let chefe: Actor;
let editor: Actor;
let leitor: Actor;
let ev: string[] = [];
let n = 0;

function approvedFactory(id: string): ArticleRecord {
  const a = sampleArticle(id, { status: 'aprovado' });
  a.evidences = a.evidences.map((e) => ({ ...e, text: 'Texto MOCK. Nas palavras de Pessoa MOCK: texto literal.' }));
  a.factcheck = { provider: 'anthropic', model: 'mock', verdicts: a.draft!.claims.map((c) => ({ claimId: c.id, verdict: 'pass' as const })) };
  return a;
}

async function create(over: Record<string, unknown> = {}) {
  const r = await call(materias.POST, 'POST', {
    body: { slug: `prova-${++n}`, titulo: 'Programa muda regra de pontos', editoria: 'pontos', resumo: 'Resumo curto da materia.', corpo: 'O prazo de validade e de 12 meses.', evidenceIds: [ev[0]], ...over },
    as: editor,
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.data as { id: string; slug: string; versao: number };
}

const go = (id: string, para: string, extra: Record<string, unknown> = {}, as: Actor = chefe) =>
  call(transicao.POST, 'POST', { params: { id }, body: { para, ...extra }, as });
const receipt = (id: string, versao: number, extra: Record<string, unknown> = {}, as: Actor = chefe) =>
  call(recibos.POST, 'POST', { params: { id }, body: { versao, checagens: CHECK, ...extra }, as });
/** Recibo da Fabrica: NAO leva `versao` (a rota calcula a proxima; versao explicita errada e recusada). */
const receiptFab = (id: string, extra: Record<string, unknown> = {}, as: Actor = chefe) =>
  call(recibos.POST, 'POST', { params: { id }, body: { checagens: CHECK, ...extra }, as });
const publish = (id: string, receiptId: string, correcao?: unknown, as: Actor = chefe) =>
  call(d, 'POST', { path: P(id), body: { receiptId, url: `${URL_PUB}-${id}`, ...(correcao ? { correcao } : {}) }, as });
const row = async (id: string) => (await app.db.select().from(schema.articles).where(eq(schema.articles.id, id)))[0]!;
const revise = (id: string, versaoEsperada: number, body: Record<string, unknown>, as: Actor = chefe) =>
  call(materia.PATCH, 'PATCH', { params: { id }, body: { versaoEsperada, ...body }, as });

/** Materia so do CMS publicada pela rota oficial (rascunho -> checagem -> recibo -> aprovado -> publicacao). */
async function publicadoCms(over: Record<string, unknown> = {}) {
  const a = await create(over);
  expect((await go(a.id, 'em_checagem')).status).toBe(200);
  const r = await receipt(a.id, a.versao);
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  expect((await go(a.id, 'aprovado')).status).toBe(200);
  const p = await publish(a.id, r.body.data.id);
  expect(p.status, JSON.stringify(p.body)).toBe(201);
  return { ...a, receiptId: r.body.data.id as string, sha: r.body.data.conteudoSha256 as string };
}

/** Caso de errata aceito pelo caminho real do Editorial (abrir -> preservar -> triar). */
async function casoAceito(articleId: string, evidenceId: string) {
  const o = await call(d, 'POST', {
    path: S('/corrections'),
    body: { articleId, kind: 'erratum', contested: 'prazo de 12 meses', requester: { name: 'Redacao', channel: 'internal' } },
    as: chefe,
  });
  expect(o.status, JSON.stringify(o.body)).toBe(201);
  const id = (o.body.id ?? o.body.correctionId) as string;
  expect((await call(d, 'POST', { path: S(`/corrections/${id}/preserve-evidence`), body: { url: `${URL_PUB}-ev`, body: 'pagina' }, as: chefe })).status).toBe(200);
  const t = await call(d, 'POST', {
    path: S(`/corrections/${id}/triage`),
    body: { accepted: true, reason: 'Procede.', corrected: 'prazo de 24 meses', claims: [{ id: `k-${id}`, text: 'o prazo e de 24 meses', kind: 'fact', evidenceIds: [evidenceId] }] },
    as: chefe,
  });
  expect(t.status, JSON.stringify(t.body)).toBe(200);
  return id;
}

beforeAll(async () => {
  app = await makeApp({ publicacaoPortal: true });
  store = new PgEditorialStore(app.db);
  [chefe, editor, leitor] = [await app.actor('editor_chefe'), await app.actor('editor'), await app.actor('leitor')];
  ev = await seedEvidence(app.db, 3);
}, 120_000);
afterAll(async () => {
  await app.close();
});

describe('S41 - correcao de materia publicada (CMS, sem registro na Fabrica)', () => {
  it('caso aceito -> revisao -> recibo da v2 -> publicacao oficial: pagina muda so no fim, com errata publica e versao 2', async () => {
    const a = await publicadoCms();
    const publicadoOriginal = await row(a.id);

    // Antes do caso aceito, a materia publicada nao aceita edicao por correcao.
    expect((await revise(a.id, 1, { corpo: 'texto novo' })).body.error.code).toBe('CORRECTION_CASE_REQUIRED');

    const caso = await casoAceito(a.id, ev[0]!);
    const rev = await revise(a.id, 1, { corpo: 'O prazo de validade e de 24 meses.', casoCorrecaoId: caso });
    expect(rev.status, JSON.stringify(rev.body)).toBe(200);
    const aviso = rev.body.data.aviso as string;
    expect(rev.body.data).toMatchObject({ estado: 'rascunho', versao: 2, casoId: caso });
    expect(rev.body.data.corpoFinal).toBe(`O prazo de validade e de 24 meses.\n\n${aviso}`);

    // Revisao aberta nao altera a pagina publica.
    const antes = await call(pubOne.GET, 'GET', { params: { slug: a.slug } });
    expect(antes.status).toBe(200);
    expect(antes.body.data.corpo).toBe('O prazo de validade e de 12 meses.');
    expect(antes.body.data.erratas ?? []).toEqual([]);

    // So a publicacao oficial aplica a revisao (a transicao generica nao corrige).
    expect((await go(a.id, 'corrigido', { nota: aviso })).status).toBe(409);
    const r = await receipt(a.id, 2);
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.data.versao).toBe(2);
    const p = await publish(a.id, r.body.data.id);
    expect(p.status, JSON.stringify(p.body)).toBe(201);
    expect(p.body).toMatchObject({ articleId: a.id, status: 'corrigido' });

    const depois = await row(a.id);
    expect(depois).toMatchObject({ status: 'corrigido', versao: 2 });
    expect(depois.corpo).toContain('24 meses');
    expect(depois.corpo.endsWith(aviso)).toBe(true);
    expect(depois.publicadoEm?.toISOString()).toBe(publicadoOriginal.publicadoEm?.toISOString());
    const pub = await call(pubOne.GET, 'GET', { params: { slug: a.slug } });
    expect(pub.status).toBe(200);
    expect(pub.body.data.corpo).toContain('24 meses');
    expect(pub.body.data.erratas.map((e: any) => e.nota)).toEqual([aviso]);
    const [revRow] = await app.db.select().from(schema.articleRevisions).where(eq(schema.articleRevisions.articleId, a.id));
    expect(revRow).toMatchObject({ estado: 'publicada', versao: 2 });
  }, 60_000);

  it('papeis: leitor nao abre revisao; editor abre, mas nao publica a correcao (403)', async () => {
    const a = await publicadoCms();
    const caso = await casoAceito(a.id, ev[0]!);
    expect((await revise(a.id, 1, { corpo: 'x', casoCorrecaoId: caso }, leitor)).status).toBe(403);
    expect((await revise(a.id, 1, { corpo: 'O prazo de validade e de 24 meses.', casoCorrecaoId: caso }, editor)).status).toBe(200);
    const r = await receipt(a.id, 2);
    expect(r.status).toBe(201);
    expect((await publish(a.id, r.body.data.id, undefined, editor)).status).toBe(403);
    expect((await row(a.id)).status).toBe('publicado');
  }, 60_000);
});

describe('S41 - correcao de materia da Fabrica', () => {
  it('recibo da versao corrigida (prepareCorrection) -> publicacao oficial (applyCorrection): corrigido, aviso no corpo, caso notice_published', async () => {
    const id = `fab-prova-${++n}`;
    await store.putArticle(approvedFactory(id));
    const r1 = await receiptFab(id);
    expect(r1.status, JSON.stringify(r1.body)).toBe(201);
    expect((await publish(id, r1.body.data.id)).status).toBe(201);
    const antes = await row(id);

    const caso = await casoAceito(id, 'ev_1');
    const rec = (await store.getArticle(id))!;
    const draft = { ...rec.draft!, body: rec.draft!.body.replace('Corpo MOCK.', 'Corpo MOCK corrigido.') };
    const correcao = {
      casoId: caso,
      draft,
      factcheck: { provider: 'anthropic', model: 'mock', verdicts: draft.claims.map((c: any) => ({ claimId: c.id, verdict: 'pass' })) },
    };
    // Recibo da correcao NAO leva `versao`: a rota calcula a proxima versao.
    const r2 = await receiptFab(id, { correcao });
    expect(r2.status, JSON.stringify(r2.body)).toBe(201);
    expect(r2.body.data.versao).toBe(2);
    expect((await publish(id, r2.body.data.id, correcao)).status).toBe(201);

    const depois = await row(id);
    expect(depois).toMatchObject({ status: 'corrigido', versao: 2 });
    expect(depois.corpo).toContain('Corpo MOCK corrigido.');
    expect(depois.corpo).toContain('Avisos:');
    expect(depois.publicadoEm?.toISOString()).toBe(antes.publicadoEm?.toISOString());
    expect((await store.getCorrection(caso))?.case.state).toBe('notice_published');
    const pub = await call(pubOne.GET, 'GET', { params: { slug: (await store.getArticle(id))!.draft!.slug } });
    expect(pub.status).toBe(200);
    expect(pub.body.data.corpo).toContain('Corpo MOCK corrigido.');
  }, 60_000);
});

describe('S42 - despublicacao', () => {
  it('recusa sem papel, sem nota e com versao defasada, sem efeito; confirmacao despublica, some do publico e guarda a nota', async () => {
    const a = await publicadoCms();
    expect((await call(pubOne.GET, 'GET', { params: { slug: a.slug } })).status).toBe(200);

    const nota = 'Retirada por decisao editorial.';
    // Sem sessao / papel sem materias:publish / sem nota / versao errada: nada muda.
    expect((await call(transicao.POST, 'POST', { params: { id: a.id }, body: { para: 'despublicado', nota, versaoEsperada: 1 } })).status).toBe(401);
    expect((await go(a.id, 'despublicado', { nota, versaoEsperada: 1 }, leitor)).status).toBe(403);
    expect((await go(a.id, 'despublicado', { nota, versaoEsperada: 1 }, editor)).status).toBe(403);
    expect((await go(a.id, 'despublicado', { versaoEsperada: 1 })).body.error.code).toBe('NOTE_REQUIRED');
    expect((await go(a.id, 'despublicado', { nota, versaoEsperada: 9 })).body.error.code).toBe('VERSION_MISMATCH');
    expect((await row(a.id)).status).toBe('publicado');
    expect((await call(pubOne.GET, 'GET', { params: { slug: a.slug } })).status).toBe(200);

    // Confirmacao (nota + versao vista): despublica.
    const r = await go(a.id, 'despublicado', { nota, versaoEsperada: 1 });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.status).toBe('despublicado');
    expect((await row(a.id)).status).toBe('despublicado');

    // Fora das rotas publicas e da listagem.
    expect((await call(pubOne.GET, 'GET', { params: { slug: a.slug } })).status).toBe(404);
    const lista = await call(pubList.GET, 'GET', {});
    expect(lista.status).toBe(200);
    expect((lista.body.data as any[]).some((x) => x.slug === a.slug)).toBe(false);

    // A nota fica no historico da transicao, com autor.
    const tr = (await app.db.select().from(schema.articleTransitions).where(eq(schema.articleTransitions.articleId, a.id))).filter((t) => t.para === 'despublicado');
    expect(tr).toMatchObject([{ de: 'publicado', para: 'despublicado', nota, actorId: chefe.id }]);

    // Repetir nao despublica de novo.
    expect((await go(a.id, 'despublicado', { nota, versaoEsperada: 1 })).status).toBe(409);
  }, 60_000);
});
