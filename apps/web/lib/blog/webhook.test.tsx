// Webhook do blog no contrato do Sorank (versão 2), com banco de verdade. A página pública é a página real, desenhada no servidor, com o
// mesmo <head> do layout raiz; só o transporte (HTTP para o próprio servidor) é trocado.
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { schema } from '@ln/db';
import { makeApp } from '@/app/api/_lib/testkit';
import { esquecerCache } from '../cache-leitura';
import { lerPagina } from './html';
import { setLeitorParaTeste } from './servico';

vi.hoisted(() => { process.env.NEXT_PUBLIC_SITE_URL = 'https://www.loyaltynews.com.br'; });
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NAO_ENCONTRADA'); }, usePathname: () => '/', useRouter: () => ({}) }));
vi.mock('../../app/(portal)/_lib/source', async () => {
  const { emptySource } = await vi.importActual<typeof import('../../app/(portal)/_lib/empty-source')>('../../app/(portal)/_lib/empty-source');
  return { isMockSource: () => false, getSource: () => ({ ...emptySource, kind: 'api', getSiteConfig: async () => null }) };
});

const { POST } = await import('@/app/api/sorank/webhook/route');
const gestao = await import('@/app/api/sorank/gestao/route');
const indexnow = await import('@/app/api/sorank/indexnow/route');
const pagina = await import('../../app/(portal)/blog/[slug]/page');
const { DadosEstruturados } = await import('../../app/(portal)/_components/PaginaLd');
const { lerVista } = await import('./vista');
const { default: sitemap } = await import('../../app/(portal)/sitemap');

const SEGREDO = 'segredo-de-teste-com-mais-de-32-caracteres';
const SITE = 'https://www.loyaltynews.com.br';
let app: Awaited<ReturnType<typeof makeApp>>;
let agora: Date;
let paginaFora = false;

async function lerPublica(caminho: string) {
  if (paginaFora) return { status: 503, html: '' };
  const slug = caminho.replace('/blog/', '');
  const props = { params: Promise.resolve({ slug }) };
  const v = await lerVista(slug);
  if (!v) return { status: 404, html: '' };
  const m = await pagina.generateMetadata(props);
  const cabeca = renderToStaticMarkup(<><title>{(m.title as { absolute: string }).absolute}</title><meta name="description" content={m.description!} /><link rel="canonical" href={String(m.alternates!.canonical)} />{v.jsonLd ? <DadosEstruturados ld={[v.jsonLd]} /> : null}</>);
  return { status: 200, html: `<html lang="${v.idioma}"><head>${cabeca}</head><body><header>Topo</header>${renderToStaticMarkup(await pagina.default(props))}<footer>Rodapé</footer></body></html>` };
}
const ver = async (slug: string) => { const { html } = await lerPublica(`/blog/${slug}`); return { html, ...lerPagina(html) }; };

type Cab = Record<string, string>;
const pedir = (corpo: unknown, cab: Cab = {}) => POST(new Request('http://localhost:3000/api/sorank/webhook', {
  method: 'POST', body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
  headers: { authorization: `Bearer ${SEGREDO}`, 'content-type': 'application/json', ...cab },
}));
const gerir = (corpo: unknown) => gestao.POST(new Request('http://localhost:3000/api/sorank/gestao', { method: 'POST', body: JSON.stringify(corpo), headers: { authorization: `Bearer ${SEGREDO}`, 'content-type': 'application/json' } }));
const artigo = (o: object = {}) => ({
  id: 'a1', slug: 'como-juntar-milhas', title: 'Como juntar milhas', meta_description: 'Passo a passo para juntar milhas.', language: 'pt-BR',
  content: '<h2>Comece aqui</h2><p>Texto do artigo.</p><img src="https://img.example/meio.png" alt="Meio">',
  featured_image: { url: 'https://img.example/capa.png', alt: 'Capa' }, ...o,
});
const evento = (event: string, a: object = artigo()) => ({ event, sorank_webhook_version: 2, timestamp: agora.toISOString(), business: { name: 'Loyalty News' }, article: a });
const auditoria = (changes: object, page: object = { url: `${SITE}/blog/como-juntar-milhas` }) => ({ event: 'article.audit_fix', sorank_webhook_version: 2, timestamp: agora.toISOString(), page, changes });
const linhas = () => app.db.select().from(schema.blogArtigos);
const passar = (min: number) => { agora = new Date(agora.getTime() + min * 60_000); app.clock.now = agora; };

beforeAll(async () => {
  app = await makeApp();
  setLeitorParaTeste(lerPublica);
});
afterAll(() => { setLeitorParaTeste(null); vi.unstubAllEnvs(); });
beforeEach(async () => {
  vi.stubEnv('SORANK_WEBHOOK_SECRET', SEGREDO);
  vi.stubEnv('APP_ENV', 'production');
  paginaFora = false;
  agora = new Date('2026-12-25T12:00:00Z');
  app.clock.now = agora;
  esquecerCache('');
  for (const t of [schema.blogCorrecoes, schema.blogEntregas, schema.blogEstado, schema.blogArtigos]) await app.db.delete(t);
});

describe('entrada', () => {
  it('segredo errado, ausente, curto ou não configurado: 401, sem gravar nem repetir o segredo', async () => {
    for (const a of ['Bearer errado', '', SEGREDO, `bearer ${SEGREDO}`, `Bearer ${SEGREDO} `.replace(/ $/, 'x')]) {
      const r = await pedir(evento('article.published'), { authorization: a });
      expect(r.status, a).toBe(401);
      expect(await r.text()).not.toContain(SEGREDO);
    }
    vi.stubEnv('SORANK_WEBHOOK_SECRET', '');
    expect((await pedir(evento('webhook.test'), { authorization: 'Bearer ' })).status).toBe(401);
    expect(await linhas()).toEqual([]);
  });

  it('webhook.test: resposta exata e nenhum artigo', async () => {
    const r = await pedir(evento('webhook.test'));
    expect([r.status, r.headers.get('cache-control')]).toEqual([200, 'no-store']);
    expect(await r.json()).toEqual({ sorank_webhook_version: 2, capabilities: ['article.published', 'article.updated', 'article.audit_fix'] });
    expect(await linhas()).toEqual([]);
  });

  it('evento desconhecido, corpo que não é JSON e artigo incompleto: 400', async () => {
    expect((await pedir(evento('article.deleted'))).status).toBe(400);
    expect((await pedir('não é json')).status).toBe(400);
    expect((await pedir(evento('webhook.test'), { 'content-type': 'text/plain' })).status).toBe(400);
    for (const falta of [{ id: '' }, { title: ' ' }, { content: '<script>x()</script>' }]) expect((await pedir(evento('article.published', artigo(falta)))).status).toBe(400);
    expect(await linhas()).toEqual([]);
  });

  it('chave do IndexNow: guarda a última e só ela é servida', async () => {
    const pede = async (c: string) => { const r = await indexnow.GET(new Request(`http://x/api/sorank/indexnow?chave=${c}`)); return [r.status, await r.text()]; };
    await pedir({ ...evento('webhook.test'), indexnow: { key: 'chave-antiga-1' } });
    await pedir({ ...evento('webhook.test'), indexnow: { key: 'chave-nova-22' } });
    await pedir({ ...evento('webhook.test'), indexnow: { key: '../x' } });
    expect(await pede('chave-nova-22')).toEqual([200, 'chave-nova-22']);
    expect(await pede('chave-antiga-1')).toEqual([404, '']);
  });
});

describe('artigos', () => {
  it('published cria a página completa e devolve o endereço', async () => {
    const r = await pedir(evento('article.published'));
    expect(r.status).toBe(201);
    expect(await r.json()).toEqual({ sorank_webhook_version: 2, status: 'published', article_url: `${SITE}/blog/como-juntar-milhas` });
    const p = await ver('como-juntar-milhas');
    expect(p).toMatchObject({ title: 'Como juntar milhas', h1: ['Como juntar milhas'], meta_description: 'Passo a passo para juntar milhas.', canonical: `${SITE}/blog/como-juntar-milhas`, noindex: false });
    expect(p.images.map((i) => [i.src, i.alt])).toEqual([['https://img.example/capa.png', 'Capa'], ['https://img.example/meio.png', 'Meio']]);
    expect(p.json_ld[0]).toMatchObject({ '@type': 'BlogPosting', headline: 'Como juntar milhas', image: ['https://img.example/capa.png'], datePublished: agora.toISOString(), dateModified: agora.toISOString(), inLanguage: 'pt-BR', author: { name: 'Loyalty News' } });
    expect(p.html).toContain('Publicado em');
    expect(p.html).not.toContain('Atualizado em');
  });

  it('published de novo com o mesmo id: não duplica e mantém a data de publicação', async () => {
    await pedir(evento('article.published'));
    passar(60);
    const r = await pedir(evento('article.published', artigo({ title: 'Título novo', slug: 'outro-slug' })));
    expect([r.status, ((await r.json()) as { article_url: string }).article_url]).toEqual([200, `${SITE}/blog/como-juntar-milhas`]);
    expect(await linhas()).toMatchObject([{ title: 'Título novo', slug: 'como-juntar-milhas', publishedAt: new Date('2026-12-25T12:00:00Z'), updatedAt: agora }]);
  });

  it('slug já usado por outro artigo ganha sufixo', async () => {
    await pedir(evento('article.published'));
    const r = await pedir(evento('article.published', artigo({ id: 'a2' })));
    expect(((await r.json()) as { article_url: string }).article_url).toBe(`${SITE}/blog/como-juntar-milhas-2`);
  });

  it('updated troca o conteúdo, mantém URL e publicação e move a atualização; sem mudança real, a data fica', async () => {
    await pedir(evento('article.published'));
    passar(30);
    const novo = artigo({ content: '<p>Texto novo.</p>', slug: 'ignorado' });
    const r = await pedir(evento('article.updated', novo));
    expect([r.status, await r.json()]).toEqual([200, { sorank_webhook_version: 2, status: 'updated', article_url: `${SITE}/blog/como-juntar-milhas` }]);
    const p = await ver('como-juntar-milhas');
    expect(p.html).toContain('Texto novo.');
    expect(p.html).not.toContain('Texto do artigo.');
    expect(p.html).toContain('Atualizado em');
    expect(p.json_ld[0]).toMatchObject({ datePublished: '2026-12-25T12:00:00.000Z', dateModified: agora.toISOString() });
    const antes = agora;
    passar(30);
    await pedir(evento('article.updated', novo));
    expect((await linhas())[0]!.updatedAt).toEqual(antes);
  });

  it('updated de artigo desconhecido: 404 e nada criado', async () => {
    expect((await pedir(evento('article.updated'))).status).toBe(404);
    expect(await linhas()).toEqual([]);
  });

  it('featured_image nula é aceita', async () => {
    expect((await pedir(evento('article.published', artigo({ featured_image: null })))).status).toBe(201);
    expect((await ver('como-juntar-milhas')).images).toHaveLength(1);
  });

  it('o corpo chega limpo: sem script, evento, iframe nem segundo H1', async () => {
    await pedir(evento('article.published', artigo({ content: '<h1>Outro H1</h1><p onclick="x()">Oi</p><script>x()</script><iframe src="https://x.example"></iframe><a href="javascript:x()">link</a>' })));
    const p = await ver('como-juntar-milhas');
    expect(p.h1).toEqual(['Como juntar milhas']);
    expect(p.html).not.toMatch(/onclick|<iframe|javascript:|x\(\)/);
  });

  it('data e idioma do artigo', async () => {
    await pedir(evento('article.published', artigo({ language: 'en' })));
    const { html } = await ver('como-juntar-milhas');
    expect(html).toContain('<html lang="en">');
    expect(html).toMatch(/Published on <time dateTime="2026-12-25T12:00:00.000Z">December 25, 2026/i);
  });
});

describe('idempotência e revisão', () => {
  it('a mesma chave não é aplicada duas vezes nem mexe na data', async () => {
    const k = { 'idempotency-key': 'k1' };
    await pedir(evento('article.published'));
    passar(10);
    const a = await pedir(evento('article.updated', artigo({ title: 'Um' })), k);
    const antes = await linhas();
    passar(10);
    const b = await pedir(evento('article.updated', artigo({ title: 'Dois' })), k);
    expect([b.status, await b.json()]).toEqual([a.status, await a.json()]);
    expect(await linhas()).toEqual(antes);
  });

  it('depois de uma falha a mesma chave é processada de novo; em processamento, 409', async () => {
    const k = { 'idempotency-key': 'k2' };
    paginaFora = true;
    expect((await pedir(evento('article.published'), k)).status).toBe(503);
    paginaFora = false;
    expect((await pedir(evento('article.published'), k)).status).toBe(200);
    expect(await linhas()).toHaveLength(1);
    await app.db.insert(schema.blogEntregas).values({ chaveIdem: 'k3', evento: 'article.published', iniciadaEm: agora });
    expect((await pedir(evento('article.published'), { 'idempotency-key': 'k3' })).status).toBe(409);
    passar(5);
    expect((await pedir(evento('article.published'), { 'idempotency-key': 'k3' })).status).toBe(200);
  });

  it('revisão mais velha é ignorada com resposta de sucesso', async () => {
    await pedir(evento('article.published', artigo({ title: 'Versão 5' })), { 'x-sorank-article-revision': '5' });
    const r = await pedir(evento('article.updated', artigo({ title: 'Versão 3' })), { 'x-sorank-article-revision': '3' });
    expect(r.status).toBe(200);
    expect((await linhas())[0]).toMatchObject({ title: 'Versão 5', revision: 5 });
  });
});

describe('correção de auditoria', () => {
  beforeEach(async () => { await pedir(evento('article.published')); passar(15); });

  it('troca título, descrição, texto da imagem e dados estruturados, e move a atualização', async () => {
    const r = await pedir(auditoria({
      title: 'Título de busca', meta_description: 'Descrição nova.',
      images: [{ src: 'https://img.example/meio.png', alt: 'Alt novo' }, { src: 'https://img.example/capa.png', new_src: 'https://img.example/capa2.png', alt: 'Capa nova', placement: 'hero' }],
      json_ld: { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: 'LD novo', dateModified: '2020-01-01' },
    }, { url: 'http://loyaltynews.com.br/blog/como-juntar-milhas/?utm=1' }));
    expect([r.status, await r.json()]).toEqual([200, { sorank_webhook_version: 2, status: 'updated' }]);
    const p = await ver('como-juntar-milhas');
    expect(p).toMatchObject({ title: 'Título de busca', h1: ['Como juntar milhas'], meta_description: 'Descrição nova.' });
    expect(p.images.map((i) => [i.src, i.alt])).toEqual([['https://img.example/capa2.png', 'Capa nova'], ['https://img.example/meio.png', 'Alt novo']]);
    expect(p.json_ld).toEqual([{ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: 'LD novo', datePublished: '2026-12-25T12:00:00.000Z', dateModified: agora.toISOString() }]);
  });

  it('aplica só os campos presentes', async () => {
    const antes = await ver('como-juntar-milhas');
    await pedir(auditoria({ h1: 'H1 novo' }));
    const p = await ver('como-juntar-milhas');
    expect(p.h1).toEqual(['H1 novo']);
    expect([p.title, p.meta_description, p.images, p.corpos]).toEqual([antes.title, antes.meta_description, antes.images, antes.corpos]);
  });

  it('content troca só o corpo; topo e rodapé ficam', async () => {
    await pedir(auditoria({ content: '<p>Corpo reescrito.</p>' }));
    const { html, h1 } = await ver('como-juntar-milhas');
    expect(html).toContain('Corpo reescrito.');
    expect(html).not.toContain('Texto do artigo.');
    expect(html).toContain('<header>Topo</header>');
    expect(html).toContain('<footer>Rodapé</footer>');
    expect(h1).toEqual(['Como juntar milhas']);
  });

  it('json_ld nulo tira os dados estruturados; pelo slug também acha', async () => {
    expect((await pedir(auditoria({ json_ld: null }, { slug: 'como-juntar-milhas' }))).status).toBe(200);
    expect((await ver('como-juntar-milhas')).json_ld).toEqual([]);
  });

  it('página fora do /blog, desconhecida ou de outro site: 404 e nada criado', async () => {
    const antes = await linhas();
    for (const url of [`${SITE}/`, `${SITE}/noticias`, `${SITE}/guias/clube-livelo-vale-a-pena`, `${SITE}/blog`, `${SITE}/blog/nao-existe`, 'https://outro.example/blog/como-juntar-milhas']) expect((await pedir(auditoria({ title: 'X' }, { url }))).status, url).toBe(404);
    expect(await linhas()).toEqual(antes);
    expect(await app.db.select().from(schema.blogCorrecoes)).toEqual([]);
  });

  it('imagem que a página não tem: 404 e o artigo volta ao que era', async () => {
    const antes = await linhas();
    expect((await pedir(auditoria({ title: 'X', images: [{ src: 'https://img.example/outra.png', alt: 'Y' }] }))).status).toBe(404);
    expect(await linhas()).toEqual(antes);
  });

  it('a mesma chave não é aplicada duas vezes', async () => {
    const k = { 'idempotency-key': 'fix1' };
    await pedir(auditoria({ title: 'Um' }), k);
    const antes = await linhas();
    passar(10);
    expect((await pedir(auditoria({ title: 'Um' }), k)).status).toBe(200);
    expect(await linhas()).toEqual(antes);
    expect(await app.db.select().from(schema.blogCorrecoes)).toHaveLength(1);
  });

  it('edição posterior do artigo vale sobre a correção do mesmo campo e mantém as outras', async () => {
    await pedir(auditoria({ content: '<p>Da auditoria.</p>', meta_description: 'Da auditoria.' }));
    expect((await pedir(evento('article.updated', artigo({ content: '<p>Da edição.</p>' })))).status).toBe(200);
    const p = await ver('como-juntar-milhas');
    expect(p.html).toContain('Da edição.');
    expect(p.meta_description).toBe('Da auditoria.');
  });

  it('a gestão desfaz uma correção', async () => {
    await pedir(auditoria({ title: 'Um' }));
    const [c] = await app.db.select().from(schema.blogCorrecoes);
    expect((await gerir({ acao: 'desfazer', id: c!.id })).status).toBe(200);
    expect((await ver('como-juntar-milhas')).title).toBe('Como juntar milhas');
  });
});

describe('mapa do site', () => {
  const doBlog = async () => Object.fromEntries((await sitemap()).filter((e) => e.url.includes('/blog')).map((e) => [e.url, e.lastModified]));

  it('o artigo entra com o endereço canônico, a data acompanha a atualização e a exclusão tira', async () => {
    const url = `${SITE}/blog/como-juntar-milhas`;
    expect(await doBlog()).toEqual({});
    await pedir(evento('article.published'));
    const publicado = agora.toISOString();
    expect(await doBlog()).toEqual({ [`${SITE}/blog`]: publicado, [url]: publicado });
    expect((await ver('como-juntar-milhas')).canonical).toBe(url);
    passar(45);
    await pedir(evento('article.updated', artigo({ title: 'Outro título' })));
    expect((await doBlog())[url]).toBe(agora.toISOString());
    expect((await ver('como-juntar-milhas')).json_ld[0]).toMatchObject({ datePublished: publicado, dateModified: agora.toISOString() });
    expect((await gerir({ acao: 'excluir_artigo', id: 'a1' })).status).toBe(200);
    expect(await doBlog()).toEqual({});
  });
});
