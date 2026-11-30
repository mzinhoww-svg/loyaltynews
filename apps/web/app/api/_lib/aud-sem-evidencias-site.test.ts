/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON da prova */
/**
 * Prova independente (auditoria fase 01, 29/11/2026) dos itens SEM EVIDENCIAS S50 (home), S51 (menus/rodape)
 * e S52 (SEO global e links internos). Banco PGlite em memoria, rotas reais, nada em producao.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { schema } from '@ln/db';
import { call, makeApp, type Actor } from './testkit';
import * as lista from '../site/documentos/route';
import * as doc from '../site/documentos/[tipo]/route';
import * as rascunho from '../site/documentos/[tipo]/rascunho/route';
import * as preview from '../site/documentos/[tipo]/preview/route';
import * as publicar from '../site/documentos/[tipo]/publicar/route';
import * as agendamento from '../site/documentos/[tipo]/agendamento/route';
import * as rollback from '../site/documentos/[tipo]/rollback/route';
import * as pubSite from '../publico/site/route';
import * as pubSitemap from '../publico/site/sitemap/route';
import { GET as robots } from '../../(portal)/robots.txt/route';
import { linkTerms } from '../../(portal)/_lib/site-config';
import { indexingBlocked, robotsTxt } from '../../(portal)/_lib/indexing';

let app: Awaited<ReturnType<typeof makeApp>>;
let chefe: Actor;
let editor: Actor;
let leitor: Actor;

const put = (tipo: string, conteudo: unknown, as: Actor | null = chefe) => call(rascunho.PUT, 'PUT', { params: { tipo }, body: { conteudo }, as });
const pub = (tipo: string, body: unknown = {}, as: Actor | null = chefe) => call(publicar.POST, 'POST', { params: { tipo }, body, as });
const publico = () => call(pubSite.GET, 'GET', {});
const roll = (tipo: string, versao: number, as: Actor | null = chefe) => call(rollback.POST, 'POST', { params: { tipo }, body: { versao }, as });

const home = (slugs: string[], over: Record<string, unknown> = {}) => ({
  blocos: [
    { tipo: 'destaque', id: 'topo', titulo: 'Destaques', materiaSlugs: slugs },
    { tipo: 'ultimas', id: 'ultimas', limite: 5 },
    { tipo: 'agenda', id: 'agenda', limite: 3 },
    { tipo: 'publicidade', id: 'anuncio-1', posicao: 'TOP' },
  ],
  ...over,
});
const menu = (rotulo = 'Mercado') => ({ itens: [{ rotulo, destino: '/editoria/mercado', filhos: [{ rotulo: 'Bancos', destino: '/editoria/bancos' }] }] });
const seo = (over: Record<string, unknown> = {}) => ({
  tituloPadrao: 'Loyalty News',
  descricaoPadrao: 'Noticias de fidelidade e coalizoes.',
  indexacao: 'indexar',
  sitemap: { incluirMaterias: true },
  dadosEstruturados: { organizacao: { nome: 'Loyalty News', url: 'https://loyaltynews.example', logoUrl: 'https://loyaltynews.example/logo.png', sameAs: ['https://linkedin.com/company/ln'] } },
  ...over,
});

async function artigo(slug: string, status: 'publicado' | 'rascunho', publicadoEm: string) {
  await app.db.insert(schema.articles).values({
    id: slug, slug, titulo: `Titulo ${slug}`, editoria: 'pontos', corpo: 'Corpo', resumo: 'Resumo da materia', status: status as any,
    publicadoEm: status === 'publicado' ? new Date(publicadoEm) : null,
  } as any);
  if (status === 'publicado') {
    await app.db.insert(schema.sources).values({ id: 'src-site', nome: 'Fonte site', url: 'https://example.org', tipo: 'site' }).onConflictDoNothing();
    await app.db.insert(schema.evidences).values({ id: `ev-site-${slug}`, sourceId: 'src-site', url: `https://example.org/${slug}`, capturadoEm: new Date('2026-11-20T09:00:00Z'), sha256: 'd'.repeat(64) }).onConflictDoNothing();
    await app.db.insert(schema.articleSources).values({ articleId: slug, evidenceId: `ev-site-${slug}` }).onConflictDoNothing();
  }
}

beforeAll(async () => {
  app = await makeApp();
  [chefe, editor, leitor] = [await app.actor('editor_chefe'), await app.actor('editor'), await app.actor('leitor')];
  await artigo('materia-a', 'publicado', '2026-11-20T10:00:00Z');
  await artigo('materia-b', 'publicado', '2026-11-21T10:00:00Z');
  await artigo('materia-c', 'rascunho', '2026-11-22T10:00:00Z');
  await app.db.insert(schema.agendaEvents).values({
    id: 'ev-home', titulo: 'Congresso de Fidelizacao', inicio: '2099-05-01', fim: '2099-05-01', local: 'Sao Paulo',
    fonteUrl: 'https://example.org/evento', editorias: ['pontos'], patrocinado: false, moderacao: 'aprovado',
    criadoEm: new Date('2026-11-20T09:00:00Z'), moderadoEm: new Date('2026-11-20T09:00:00Z'),
  } as any);
}, 120_000);
afterAll(async () => {
  await app.close();
});

describe('S50 - home: curadoria, fixacao, preview, agendamento e rollback', () => {
  it('rascunho + preview de dados + publicacao: a ordem fixada e a publicada, e a posicao de anuncio tem dimensao reservada', async () => {
    expect((await publico()).body.data.home).toBeNull();

    // Rascunho com ordem fixada B antes de A (B e mais novo, entao a ordem prova a curadoria, nao a cronologia).
    expect((await put('home', home(['materia-b', 'materia-a']))).status).toBe(200);
    const p = await call(preview.GET, 'GET', { params: { tipo: 'home' }, as: chefe });
    expect(p.status, JSON.stringify(p.body)).toBe(200);
    expect(p.body.data).toMatchObject({ tipo: 'home', publicavel: true });
    expect(p.body.data.pendencias).toEqual([]);
    const destP = p.body.data.resolvido.find((b: any) => b.tipo === 'destaque');
    expect(destP.materias.map((m: any) => m.slug)).toEqual(['materia-b', 'materia-a']);
    expect(p.body.data.resolvido.find((b: any) => b.tipo === 'publicidade').dimensao).toEqual({ desktop: '1280x150', mobile: ['320x100', '300x250'] });
    // Preview nao publica.
    expect((await publico()).body.data.home).toBeNull();

    const a = await pub('home');
    expect(a.status).toBe(200);
    expect(a.body.data).toMatchObject({ tipo: 'home', versao: 1, estado: 'publicado' });
    const h = (await publico()).body.data.home;
    expect(h.versao).toBe(1);
    expect(h.blocos.find((b: any) => b.tipo === 'destaque').materias.map((m: any) => m.slug)).toEqual(['materia-b', 'materia-a']);
    // P07: bloco "ultimas" resolve as publicadas, mais recente primeiro (rascunho nao entra).
    expect(h.blocos.find((b: any) => b.tipo === 'ultimas').materias.map((m: any) => m.slug)).toEqual(['materia-b', 'materia-a']);
    // P06: bloco "agenda" resolve evento aprovado com fonte (nao fica vazio).
    const ev = h.blocos.find((b: any) => b.tipo === 'agenda').eventos;
    expect(ev.map((e: any) => e.id)).toEqual(['ev-home']);
    expect(ev[0].fontes[0]).toMatchObject({ url: 'https://example.org/evento' });
    // Materia em rascunho fixada vira pendencia e barra a publicacao.
    expect((await put('home', home(['materia-b', 'materia-c']))).status).toBe(200);
    const ruim = await pub('home');
    expect(ruim.status).toBe(422);
    expect(ruim.body.error.code).toBe('PENDENCIAS');
    await put('home', home(['materia-b', 'materia-a']));
  }, 60_000);

  it('agendar cria versao futura (nao aparece antes da hora) e cancelar volta a rascunho; publicar e rollback funcionam', async () => {
    // v2 agendada com A antes de B.
    expect((await put('home', home(['materia-a', 'materia-b']))).status).toBe(200);
    const quando = new Date(app.clock.now.getTime() + 2 * 3_600_000).toISOString();
    const ag = await pub('home', { agendarPara: quando });
    expect(ag.status, JSON.stringify(ag.body)).toBe(202);
    expect(ag.body.data).toMatchObject({ estado: 'agendado', versao: 2, efetivoAgora: false });
    expect((await publico()).body.data.home.versao).toBe(1); // ainda nao apareceu
    expect((await publico()).body.data.home.blocos.find((b: any) => b.tipo === 'destaque').materias.map((m: any) => m.slug)).toEqual(['materia-b', 'materia-a']);

    // Cancelar devolve o conteudo a rascunho, sem versao publicada.
    const cancel = await call(agendamento.DELETE, 'DELETE', { params: { tipo: 'home' }, as: chefe });
    expect(cancel.status, JSON.stringify(cancel.body)).toBe(200);
    expect(cancel.body.data).toMatchObject({ estado: 'rascunho', versao: null, publicarEm: null });
    expect((await publico()).body.data.home.versao).toBe(1);

    // Publicar agora: v2 com A antes de B.
    expect((await pub('home')).body.data.versao).toBe(2);
    const h2 = (await publico()).body.data.home;
    expect(h2.versao).toBe(2);
    expect(h2.blocos.find((b: any) => b.tipo === 'destaque').materias.map((m: any) => m.slug)).toEqual(['materia-a', 'materia-b']);

    // Rollback para a v1 (conteudo antigo) = nova versao publicada, historico preservado.
    const r = await roll('home', 1);
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.data).toMatchObject({ versao: 3, estado: 'publicado', nota: 'rollback para v1' });
    const h3 = (await publico()).body.data.home;
    expect(h3.versao).toBe(3);
    expect(h3.blocos.find((b: any) => b.tipo === 'destaque').materias.map((m: any) => m.slug)).toEqual(['materia-b', 'materia-a']);
    const versoes = await call(lista.GET, 'GET', { query: { tipo: 'home' }, as: chefe });
    expect(versoes.body.data.map((v: any) => [v.versao, v.estado])).toEqual([[3, 'publicado'], [2, 'substituido'], [1, 'substituido']]);
    // Papeis: leitor nao escreve nem publica; editor nao publica home.
    expect((await put('home', home(['materia-a']), leitor)).status).toBe(403);
    expect((await put('home', home(['materia-a']), editor)).status).toBe(403);
    expect((await pub('home', {}, editor)).status).toBe(403);
  }, 60_000);
});

describe('S51 - menus e rodape: editar, publicar e rollback', () => {
  it('menu principal e rodape publicados chegam ao publico; rollback restaura a versao anterior', async () => {
    expect((await put('menu_principal', menu('Mercado'), chefe)).status).toBe(200);
    expect((await pub('menu_principal')).status).toBe(200);
    expect((await put('menu_principal', menu('Mercado 2'), chefe)).status).toBe(200);
    expect((await pub('menu_principal')).body.data.versao).toBe(2);
    expect((await put('menu_rodape', { itens: [{ rotulo: 'Sobre', destino: '/sobre' }] }, chefe)).status).toBe(200);
    expect((await pub('menu_rodape')).status).toBe(200);

    const m = (await publico()).body.data.menus;
    expect(m.principal.itens[0].rotulo).toBe('Mercado 2');
    expect(m.principal.itens[0].filhos).toEqual([{ rotulo: 'Bancos', destino: '/editoria/bancos' }]);
    expect(m.rodape.itens[0]).toMatchObject({ rotulo: 'Sobre', destino: '/sobre' });

    const r = await roll('menu_principal', 1);
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ versao: 3, nota: 'rollback para v1' });
    expect((await publico()).body.data.menus.principal.itens[0].rotulo).toBe('Mercado');
    expect((await call(doc.GET, 'GET', { params: { tipo: 'menu_principal' }, as: chefe })).body.data.vigente.versao).toBe(3);
    // Sem publicacao, o publico continua na versao vigente.
    expect((await put('menu_rodape', { itens: [{ rotulo: 'Contato', destino: '/contato' }] }, chefe)).status).toBe(200);
    expect((await publico()).body.data.menus.rodape.itens[0].rotulo).toBe('Sobre');
  }, 60_000);
});

describe('S52 - SEO global, indexacao, sitemap e links internos', () => {
  it('SEO publicado chega ao publico com JSON-LD; sitemap inclui materia publicada e respeita noindex', async () => {
    expect((await put('seo_global', seo(), chefe)).status).toBe(200);
    expect((await pub('seo_global')).status).toBe(200);
    const s = (await publico()).body.data.seo;
    expect(s).toMatchObject({ tituloPadrao: 'Loyalty News', indexacao: 'indexar' });
    expect(s.jsonLd).toMatchObject({ '@type': 'Organization', name: 'Loyalty News', url: 'https://loyaltynews.example' });

    const sm = await call(pubSitemap.GET, 'GET', {});
    expect(sm.status).toBe(200);
    expect(sm.body.data).toMatchObject({ indexacao: 'indexar' });
    const locs = sm.body.data.urls.map((u: any) => u.loc);
    expect(locs).toContain('/noticia/materia-a');
    expect(locs).toContain('/noticia/materia-b');
    expect(locs).not.toContain('/noticia/materia-c'); // rascunho nunca entra

    // noindex publicado de proposito esvazia o sitemap.
    expect((await put('seo_global', seo({ indexacao: 'noindex' }), chefe)).status).toBe(200);
    expect((await pub('seo_global')).status).toBe(200);
    expect((await call(pubSitemap.GET, 'GET', {})).body.data).toEqual({ indexacao: 'noindex', urls: [] });
  }, 60_000);

  it('robots: fora de producao bloqueia; em producao so libera com PORTAL_INDEXAVEL=1', () => {
    expect(indexingBlocked({ APP_ENV: 'staging' })).toBe(true);
    expect(indexingBlocked({ APP_ENV: 'production' })).toBe(true);
    expect(indexingBlocked({ APP_ENV: 'production', PORTAL_INDEXAVEL: '1' })).toBe(false);
    expect(indexingBlocked({ APP_ENV: 'production', PORTAL_INDEXAVEL: '1', PORTAL_SOURCE: 'mock' })).toBe(true);
    expect(robotsTxt(true, 'https://loyaltynews.example')).toContain('Disallow: /');
    const livre = robotsTxt(false, 'https://loyaltynews.example');
    expect(livre).toContain('Allow: /');
    expect(livre).toContain('Sitemap: https://loyaltynews.example/sitemap.xml');
    expect(livre).toContain('Disallow: /studio');
  });

  it('rota real robots.txt: staging bloqueia; producao so libera com PORTAL_INDEXAVEL=1', async () => {
    vi.stubEnv('APP_ENV', 'production');
    vi.stubEnv('PORTAL_INDEXAVEL', '1');
    vi.stubEnv('PORTAL_SOURCE', '');
    vi.stubEnv('PORTAL_VITRINE', '');
    const livre = await (await robots()).text();
    expect(livre).toContain('Allow: /');
    expect(livre).toContain('/sitemap.xml');

    vi.stubEnv('PORTAL_INDEXAVEL', '0');
    expect(await (await robots()).text()).toBe('User-agent: *\nDisallow: /\n');

    vi.stubEnv('APP_ENV', 'staging');
    vi.stubEnv('PORTAL_INDEXAVEL', '1');
    expect(await (await robots()).text()).toBe('User-agent: *\nDisallow: /\n');
    vi.unstubAllEnvs();
  });

  it('links internos publicados chegam ao publico e a regra linka so a primeira ocorrencia, em palavra inteira', async () => {
    expect((await put('links_internos', { regras: [{ termo: 'Smiles', destino: '/empresas/smiles' }] }, editor)).status).toBe(200);
    expect((await publico()).body.data.linksInternos).toEqual([]); // rascunho nao vale
    expect((await pub('links_internos')).status).toBe(200);
    expect((await publico()).body.data.linksInternos).toEqual([{ termo: 'Smiles', destino: '/empresas/smiles' }]);

    const used = new Set<string>();
    const parts = linkTerms('A Smiles cresceu. Outra Smiles nao vira link; SmilesNews tambem nao.', [{ term: 'Smiles', href: '/empresas/smiles' }], used);
    const links = parts.filter((p) => typeof p !== 'string');
    expect(links).toEqual([{ text: 'Smiles', href: '/empresas/smiles' }]);
    const texto = parts.map((p) => (typeof p === 'string' ? p : p.text)).join('');
    expect(texto).toContain('Outra Smiles nao vira link');
    expect(texto).toContain('SmilesNews tambem nao');
  });
});
