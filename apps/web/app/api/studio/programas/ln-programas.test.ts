/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON das respostas */
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { call, makeApp, MemoryBlobStore, type Actor } from '../../_lib/testkit';
import { lerProgramasPublicos, svgSeguro, sugerirProgramas } from '../../_lib/ln-programas';
import * as lista from './route';
import * as item from './[id]/route';
import * as fontes from './[id]/fontes/route';
import * as transicao from './[id]/transicao/route';
import * as mudancas from './[id]/mudancas/route';
import * as marcas from '../marcas/route';
import * as marca from '../marcas/[id]/route';
import * as marcaTransicao from '../marcas/[id]/transicao/route';
import * as publicos from '../../publico/programas/route';
import * as publico from '../../publico/programas/[slug]/route';

// LN 2027, Fase 1: fluxo editorial da base de programas, papéis, fontes por bloco, proteção contra exemplo e marcas.
let app: Awaited<ReturnType<typeof makeApp>>;
let redator: Actor, chefe: Actor, comercial: Actor, leitor: Actor;

beforeAll(async () => {
  app = await makeApp({ lnProgramas: true });
  app.deps.blob = new MemoryBlobStore();
  [redator, chefe, comercial, leitor] = await Promise.all([app.actor('editor'), app.actor('editor_chefe'), app.actor('comercial'), app.actor('leitor')]);
}, 180_000);
afterAll(async () => app.close());

const criar = (body: unknown, as: Actor = redator) => call(lista.POST, 'POST', { body, as });
const editar = (id: string, body: unknown, as: Actor = redator) => call(item.PATCH, 'PATCH', { body, as, params: { id } });
const transitar = (id: string, body: unknown, as: Actor) => call(transicao.POST, 'POST', { body, as, params: { id } });
const fonte = (id: string, bloco: string, as: Actor = redator) => call(fontes.POST, 'POST', { body: { bloco, url: `https://programa.example/${bloco}`, titulo: `Regulamento ${bloco}` }, as, params: { id } });
const publicosAgora = async () => (await call(publicos.GET, 'GET')).body.data;

describe('programas: fluxo editorial', () => {
  let id = '';
  it('redator cria; comercial e leitor não criam nem editam', async () => {
    const r = await criar({ nome: 'Programa Teste', slug: 'programa-teste', tipo: 'aerea' });
    expect(r.status).toBe(201);
    id = r.body.data.id;
    expect((await criar({ nome: 'Outro', slug: 'outro', tipo: 'banco' }, comercial)).status).toBe(403);
    expect((await editar(id, { acumulo: 'x' }, comercial)).status).toBe(403);
    expect((await editar(id, { acumulo: 'x' }, leitor)).status).toBe(403);
  });

  it('autosave grava; enviar para revisão sem fonte é bloqueado com a lista dos blocos', async () => {
    const r = await editar(id, { acumulo: 'Acumula pontos por real gasto.', temClube: true, nomeClube: 'Clube Teste' });
    expect([r.status, r.body.data.status]).toEqual([200, 'rascunho']);
    const t = await transitar(id, { para: 'em_revisao' }, redator);
    expect([t.status, t.body.error.code]).toEqual([422, 'TRANSICAO_RECUSADA']);
    expect(t.body.error.message).toContain('Clube, Acúmulo');
  });

  it('com fonte em cada bloco, o redator envia; redator não publica; chefe devolve com comentário e depois publica', async () => {
    expect((await fonte(id, 'acumulo')).status).toBe(201);
    expect((await fonte(id, 'clube')).status).toBe(201);
    expect((await transitar(id, { para: 'em_revisao' }, redator)).status).toBe(200);
    expect((await transitar(id, { para: 'publicado' }, redator)).status).toBe(422);
    expect((await transitar(id, { para: 'rascunho' }, chefe)).status).toBe(422); // sem comentário
    expect((await transitar(id, { para: 'rascunho', comentario: 'Confira o nome do clube' }, chefe)).status).toBe(200);
    expect((await transitar(id, { para: 'em_revisao' }, redator)).status).toBe(200);
    expect(await publicosAgora()).toMatchObject({ programas: [] }); // em revisão não aparece
    expect((await transitar(id, { para: 'publicado' }, chefe)).status).toBe(200);
    const pub = await publicosAgora();
    expect(pub.programas.map((p: any) => p.slug)).toEqual(['programa-teste']);
    expect(pub.programas[0].fontes.acumulo[0].url).toBe('https://programa.example/acumulo');
  });

  it('editar o publicado cria nova versão em rascunho e a publicada segue no ar até nova publicação', async () => {
    await editar(id, { acumulo: 'Texto novo de acúmulo.' });
    const [row] = await app.db.select().from(schema.lnPrograms).where(eq(schema.lnPrograms.id, id));
    expect(row!.status).toBe('rascunho');
    const d = (await call(publico.GET, 'GET', { params: { slug: 'programa-teste' } })).body.data;
    expect(d.programa.acumulo).toBe('Acumula pontos por real gasto.');
    expect((await transitar(id, { para: 'publicado' }, chefe)).status).toBe(200);
    expect((await call(publico.GET, 'GET', { params: { slug: 'programa-teste' } })).body.data.programa.acumulo).toBe('Texto novo de acúmulo.');
  });

  it('histórico grava todas as transições; despublicar tira do site', async () => {
    const hist = await app.db.select().from(schema.lnRevisions).where(eq(schema.lnRevisions.entityId, id));
    expect(hist.map((h) => h.toStatus)).toEqual(expect.arrayContaining(['em_revisao', 'rascunho', 'publicado']));
    expect(hist.find((h) => h.comment === 'Confira o nome do clube')).toBeTruthy();
    expect((await transitar(id, { para: 'despublicado' }, chefe)).status).toBe(200);
    expect((await call(publico.GET, 'GET', { params: { slug: 'programa-teste' } })).status).toBe(404);
  });

  it('mudança de programa exige fonte', async () => {
    const r = await call(mudancas.POST, 'POST', { body: { data: '2026-12-01', categoria: 'regras', resumo: 'Validade dos pontos mudou para 24 meses.' }, as: redator, params: { id } });
    expect(r.status).toBe(400);
  });
});

describe('proteção contra dado de exemplo', () => {
  it('o banco recusa foto publicada de exemplo e a leitura pública nunca devolve exemplo', async () => {
    const now = new Date();
    await app.db.insert(schema.lnPrograms).values({ id: 'ex-1', slug: 'exemplo-um', name: 'Exemplo Um', kind: 'banco', status: 'rascunho', updatedAt: now, example: true });
    await expect(app.db.update(schema.lnPrograms).set({ published: { slug: 'exemplo-um' } }).where(eq(schema.lnPrograms.id, 'ex-1'))).rejects.toThrow();
    expect((await transitar('ex-1', { para: 'publicado' }, chefe)).status).toBe(422);
    const pub = await lerProgramasPublicos(app.db, now);
    expect(pub.programas.some((p) => p.slug === 'exemplo-um')).toBe(false);
  });

  it('flag desligada: API pública 404', async () => {
    app.deps.flags = { ...app.deps.flags, lnProgramas: false };
    expect((await call(publicos.GET, 'GET')).status).toBe(404);
    app.deps.flags = { ...app.deps.flags, lnProgramas: true };
  });
});

describe('marcas', () => {
  it('comercial cadastra pendente, não aprova; aprovar exige arquivo, origem e data', async () => {
    const r = await call(marcas.POST, 'POST', { body: { nome: 'Marca Teste', slug: 'marca-teste' }, as: comercial });
    expect(r.status).toBe(201);
    const id = r.body.data.id;
    expect((await call(marcaTransicao.POST, 'POST', { body: { para: 'aprovado' }, as: comercial, params: { id } })).status).toBe(403);
    const sem = await call(marcaTransicao.POST, 'POST', { body: { para: 'aprovado' }, as: chefe, params: { id } });
    expect([sem.status, sem.body.error.code]).toEqual([422, 'TRANSICAO_RECUSADA']);
    await call(marca.PATCH, 'PATCH', { body: { origem: 'https://marca.example/imprensa', baixadoEm: '2026-12-16' }, as: redator, params: { id } });
    await app.db.update(schema.lnBrands).set({ logoPath: '/brands/marca-teste/logo.svg' }).where(eq(schema.lnBrands.id, id));
    expect((await call(marcaTransicao.POST, 'POST', { body: { para: 'aprovado' }, as: chefe, params: { id } })).status).toBe(200);
  });

  it('o banco recusa marca aprovada sem origem', async () => {
    const now = new Date();
    await expect(app.db.insert(schema.lnBrands).values({ id: 'b-x', slug: 'b-x', officialName: 'B X', status: 'aprovado', logoPath: '/brands/b-x/logo.svg', createdAt: now, updatedAt: now })).rejects.toThrow();
  });

  it('SVG com script, evento ou recurso externo é recusado; SVG limpo passa', () => {
    expect(svgSeguro('<svg><script>alert(1)</script></svg>').ok).toBe(false);
    expect(svgSeguro('<svg onload="x()"></svg>').ok).toBe(false);
    expect(svgSeguro('<svg><image href="https://x.example/a.png"/></svg>').ok).toBe(false);
    expect(svgSeguro('<svg><a href="javascript:x"/></svg>').ok).toBe(false);
    expect(svgSeguro('<p>oi</p>').ok).toBe(false);
    expect(svgSeguro('<?xml version="1.0"?><svg viewBox="0 0 10 10"><path d="M0 0h10v10z" fill="#123"/></svg>').ok).toBe(true);
  });
});

describe('notícias ligadas', () => {
  it('sugere programas citados no texto, sem acento e palavra inteira', () => {
    const ps = [{ id: 'a', nome: 'Azul Fidelidade' }, { id: 'b', nome: 'Esfera' }, { id: 'c', nome: 'Pass' }];
    expect(sugerirProgramas('A AZUL FIDELIDADE anunciou bônus; esferas não contam.', ps)).toEqual(['a']);
  });
});
