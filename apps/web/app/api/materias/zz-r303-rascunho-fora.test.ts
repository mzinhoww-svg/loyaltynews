/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON das respostas */
// R3-03-TEST (backlog): "Rascunho não aparece em API pública, busca ou sitemap". Entrou na main conforme rec. do dossiê e parecer QA 11.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { schema } from '@ln/db';
import { call, makeApp, seedEvidence } from '../_lib/testkit';
import * as pubList from '../publico/materias/route';
import * as pubOne from '../publico/materias/[slug]/route';
import * as pubSite from '../publico/site/route';

const NAO_PUBLICOS = ['rascunho', 'em_checagem', 'aprovado'] as const;
let app: Awaited<ReturnType<typeof makeApp>>;
const pedidos: string[] = [];
// datas recentes: o sitemap de notícias só lista as últimas 48 h
const ha = (horas: number) => new Date(Date.now() - horas * 3_600_000);

beforeAll(async () => {
  app = await makeApp({ publicacaoPortal: true });
  const [ev] = await seedEvidence(app.db, 1);
  const linhas = [
    { id: 'pub', status: 'publicado', publicadoEm: ha(2) },
    ...NAO_PUBLICOS.map((status) => ({ id: status, status, publicadoEm: null })),
    // pior caso: não publicado com data de publicação preenchida
    { id: 'rascunho-com-data', status: 'rascunho', publicadoEm: ha(1) },
  ];
  await app.db.insert(schema.articles).values(
    linhas.map((l) => ({
      ...l, slug: `slug-${l.id}`, titulo: `Titulo zzq ${l.id}`, resumo: `Resumo zzq ${l.id}`, corpo: `Corpo zzq ${l.id}`, editoria: 'pontos',
      tipoConteudo: 'noticia', classeDeDado: 'public',
    })) as any,
  );
  await app.db.insert(schema.articleSources).values(linhas.map((l) => ({ articleId: l.id, evidenceId: ev! })));

  // O portal lê a API por HTTP: aqui o fetch chama as rotas reais sobre o mesmo banco.
  vi.stubEnv('PORTAL_SOURCE', 'api');
  vi.stubEnv('APP_ENV', 'production');
  vi.stubEnv('PORTAL_INDEXAVEL', '1');
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://portal.example.test');
  vi.stubEnv('PORTAL_API_BASE_URL', 'http://api.interna.test');
  vi.stubGlobal('fetch', async (entrada: string | URL | Request) => {
    const u = new URL(entrada instanceof Request ? entrada.url : entrada);
    pedidos.push(u.pathname + u.search);
    const query = Object.fromEntries(u.searchParams);
    const um = /^\/api\/publico\/materias\/([^/]+)$/.exec(u.pathname);
    const r = u.pathname === '/api/publico/materias' ? await call(pubList.GET, 'GET', { path: u.pathname, query })
      : um ? await call(pubOne.GET, 'GET', { path: u.pathname, params: { slug: um[1]! } })
        : u.pathname === '/api/publico/site' ? await call(pubSite.GET, 'GET', { path: u.pathname })
          : { status: 404, body: { error: { code: 'NOT_FOUND' } } };
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'content-type': 'application/json' } });
  });
}, 120_000);
afterAll(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await app.close();
});

const semNaoPublicos = (texto: string) => {
  for (const id of [...NAO_PUBLICOS, 'rascunho-com-data']) {
    expect(texto, id).not.toContain(`slug-${id}`);
    expect(texto, id).not.toContain(`zzq ${id}`);
  }
};

describe('R3-03: rascunho não aparece em API pública, busca ou sitemap', () => {
  it('API pública: lista, busca por título e resumo, e endereço direto (404)', async () => {
    const lista = await call(pubList.GET, 'GET', { path: '/api/publico/materias' });
    expect(lista.body.data.map((m: any) => m.slug)).toEqual(['slug-pub']); // controle: a publicada aparece
    expect(lista.body.total).toBe(1);
    for (const q of ['zzq', 'rascunho', 'checagem', 'aprovado']) {
      const r = await call(pubList.GET, 'GET', { path: '/api/publico/materias', query: { q } });
      expect(r.body.total, q).toBe(q === 'zzq' ? 1 : 0);
      semNaoPublicos(JSON.stringify(r.body));
    }
    for (const id of [...NAO_PUBLICOS, 'rascunho-com-data']) {
      expect((await call(pubOne.GET, 'GET', { params: { slug: `slug-${id}` } })).status, id).toBe(404);
    }
    expect((await call(pubOne.GET, 'GET', { params: { slug: 'slug-pub' } })).status).toBe(200);
  });

  it('busca do portal, sitemap, sitemap de notícias e RSS: só a publicada', async () => {
    const { getSource } = await import('../../(portal)/_lib/source');
    const busca = await getSource().search('zzq');
    expect(JSON.stringify(busca)).toContain('slug-pub');
    semNaoPublicos(JSON.stringify(busca));
    const mapa = JSON.stringify(await (await import('../../(portal)/sitemap')).default());
    const noticias = await (await (await import('../../(portal)/news-sitemap.xml/route')).GET()).text();
    const rss = await (await (await import('../../(portal)/feed.xml/route')).GET()).text();
    for (const [nome, texto] of [['sitemap', mapa], ['news-sitemap', noticias], ['rss', rss]] as const) {
      expect(texto, nome).toContain('slug-pub');
      semNaoPublicos(texto);
    }
    expect(pedidos.some((p) => p.startsWith('/api/publico/materias'))).toBe(true);
  });
});
