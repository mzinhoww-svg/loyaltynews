import { describe, expect, it } from 'vitest';
import { gzipSync } from 'node:zlib';
import { Collector, USER_AGENT, looksLikeXmlListing } from '../collector/collector';
import type { HttpResponse } from '../collector/collector';
import { parseSitemap } from '../collector/parse';
import { detectGate } from '../collector/paywall';
import { COLLECT_ON, FakeResolver, MOCK_PUBLIC_IP, MOCK_SOURCE, MockFetcher } from '../../fixtures/mock-web.mock';
import { SEED_SOURCES } from '../sources/seed';
import type { Source } from '../types';

// Falhas da rodada de 07/12/2026 (gated, empty_content): dois defeitos do coletor e quatro correções de cadastro. Tudo offline.
const NOW = new Date('2026-12-07T12:00:00Z');
const get = (id: string): Source => { const s = SEED_SOURCES.find((x) => x.id === id); if (!s) throw new Error(`fonte ${id} não está no seed`); return s; };
const MARCA = 'Checagem de coleta 07/12/2026 (Editorial)';

// Trecho real do HTML do gov.br (Volto): o JSON de tradução do widget de login vem em TODA página pública.
const GOVBR_I18N = '<script charSet="UTF-8">window.__data={"intl":{"messages":{"Sign in to start session":"Faça login para iniciar a sessão","login_with_govbr":"Entrar com gov.br"}}}</script>';
const article = (extraHead = '', extraBody = '') => `<!doctype html><html><head><title>Notícia</title>${extraHead}</head><body><article><h1>Notícia</h1><p>${'Texto público da notícia do órgão, sem barreira de acesso. '.repeat(10)}</p>${extraBody}</article></body></html>`;
const probe = (body: string) => detectGate({ status: 200, headers: {}, body });

describe('detectGate: frase de login dentro de <script> não é barreira (gov.br)', () => {
  it('página do gov.br com o JSON de tradução do login não é gated', () => {
    expect(probe(article(GOVBR_I18N))).toEqual({ gated: false, reasons: [] });
  });
  it('a mesma frase VISÍVEL continua travando (login_required)', () => {
    expect(probe(article('', '<p>Faça login para continuar lendo.</p>')).reasons).toContain('login_required');
    expect(probe(article(GOVBR_I18N, '<div>Sign in to read the full story</div>')).reasons).toEqual(['login_required']);
  });
  it('os outros marcadores seguem conferidos no corpo inteiro, inclusive em <script>/<style> (nenhum paywall passa a ser lido)', () => {
    expect(probe(article('<style>.paywall{display:block}</style>')).reasons).toContain('paywall_marker');
    expect(probe(article('<script>var t="<input type=password>"</script>')).reasons).toContain('login_form');
    expect(probe(article('<script>x="Conteúdo exclusivo para assinantes"</script>')).reasons).toContain('paywall_text');
  });
  it('<script> sem fechamento não é removido (fail closed)', () => {
    expect(probe('<html><body><script>var a="Faça login para ler"').reasons).toContain('login_required');
  });
});

describe('collectUrl: página servida em gzip apesar de accept-encoding identity (exame.com)', () => {
  const HOST = 'www.gzip.mock';
  const SRC: Source = { ...MOCK_SOURCE, id: 'gzip-mock', host: HOST, pathPrefix: null, listingUrl: `https://${HOST}/`, feedUrl: null, maxRequestsPerHour: 60 };
  const gz = (s: string | Buffer): HttpResponse => ({ status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'content-encoding': 'gzip' }, body: '', bytes: new Uint8Array(gzipSync(s)) });
  const setup = (routes: Record<string, HttpResponse | string>) => new Collector(new MockFetcher({ [`https://${HOST}/robots.txt`]: 'User-agent: *\nDisallow:\n', ...routes }), {
    now: () => NOW, sleep: async () => undefined, resolver: new FakeResolver({ [HOST]: [[MOCK_PUBLIC_IP]] }), flags: COLLECT_ON,
  });

  it('descomprime e vira evidência (antes: empty_content com o corpo vazio)', async () => {
    const u = `https://${HOST}/noticia-gz`;
    const r = await setup({ [u]: gz(article()) }).collectUrl(SRC, u);
    expect(r.skip).toBeUndefined();
    expect(r.evidence?.text).toMatch(/Texto público da notícia/);
  });
  it('a barreira continua valendo depois de descomprimir', async () => {
    const u = `https://${HOST}/noticia-paga`;
    const r = await setup({ [u]: gz(article('', '<p>Conteúdo exclusivo para assinantes</p>')) }).collectUrl(SRC, u);
    expect(r.skip).toMatchObject({ code: 'gated' });
  });
  it('gzip corrompido vira gzip_invalid; bomba passa do teto e vira decompressed_too_large (nada é lido)', async () => {
    const bad = `https://${HOST}/corrompido`; const bomb = `https://${HOST}/bomba`;
    const good = gzipSync(article());
    const c = setup({
      [bad]: { status: 200, headers: {}, body: '', bytes: new Uint8Array([...good.subarray(0, 20), 0, 0, 0]) },
      [bomb]: { status: 200, headers: {}, body: '', bytes: new Uint8Array(gzipSync(Buffer.alloc(8 * 1024 * 1024, 0x61))) },
    });
    expect((await c.collectUrl(SRC, bad)).skip).toMatchObject({ code: 'gzip_invalid' });
    expect((await c.collectUrl(SRC, bomb)).skip).toMatchObject({ code: 'decompressed_too_large' });
  });
});

describe('feed/sitemap em XML: palavra de paywall no texto de um item não trava a lista (Brazil Journal)', () => {
  const HOST = 'www.feed.mock';
  const FEED = `https://${HOST}/feed`;
  const SRC: Source = { ...MOCK_SOURCE, id: 'feed-mock', host: HOST, pathPrefix: null, listingUrl: `https://${HOST}/`, feedUrl: FEED, maxRequestsPerHour: 60 };
  const rss = (items: string[]) => `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>T</title>${items.map((u) => `<item><title>Item</title><link>${u}</link><pubDate>Mon, 07 Dec 2026 10:00:00 +0000</pubDate><description>O jornal acusa plataformas de atravessar o &lt;em&gt;paywall&lt;/em&gt;; conteúdo exclusivo para assinantes.</description></item>`).join('')}</channel></rss>`;
  const setup = (routes: Record<string, HttpResponse | string>) => new Collector(new MockFetcher({ [`https://${HOST}/robots.txt`]: 'User-agent: *\nDisallow:\n', ...routes }), {
    now: () => NOW, sleep: async () => undefined, resolver: new FakeResolver({ [HOST]: [[MOCK_PUBLIC_IP]] }), flags: COLLECT_ON,
  });

  it('o feed é lido e cada página passa pelo detectGate: a livre vira evidência, a paga continua gated', async () => {
    const livre = `https://${HOST}/livre`; const paga = `https://${HOST}/paga`;
    const r = await setup({ [FEED]: rss([livre, paga]), [livre]: article(), [paga]: article('', '<p>Assine para continuar lendo</p>') }).collectFeed(SRC, 5);
    expect(r.evidences.map((e) => e.url)).toEqual([livre]);
    expect(r.skipped).toEqual([expect.objectContaining({ url: paga, code: 'gated' })]);
  });
  it('página HTML de login no lugar do feed continua gated', async () => {
    const r = await setup({ [FEED]: '<!doctype html><html><body><form><input type="password" name="senha"></form></body></html>' }).collectFeed(SRC, 5);
    expect(r.skipped).toEqual([expect.objectContaining({ url: FEED, code: 'gated' })]);
  });
  it('looksLikeXmlListing reconhece RSS, Atom, RDF e sitemap (com BOM, declaração e comentário) e recusa HTML', () => {
    for (const b of ['\uFEFF<?xml version="1.0"?>\n<rss version="2.0">', '<feed xmlns="http://www.w3.org/2005/Atom">', '<?xml version="1.0"?><?xml-stylesheet href="x.xsl"?><!-- gerado --><urlset>', '<sitemapindex>', '<rdf:RDF xmlns:rdf="x">']) expect(looksLikeXmlListing(b), b).toBe(true);
    for (const b of ['<!doctype html><html>', '<html><body><rss>', '', 'texto']) expect(looksLikeXmlListing(b), b).toBe(false);
  });
});

describe('User-Agent do coletor', () => {
  it('é ASCII imprimível (o Node manda o cabeçalho em latin1; acento virava byte inválido e o E-commerce Brasil respondia 500 no robots.txt)', () => {
    expect(USER_AGENT).toMatch(/^[\x20-\x7e]+$/);
    expect(USER_AGENT.startsWith('LoyaltyNewsBot/')).toBe(true);
  });
});

describe('cadastro: sitemaps corrigidos na checagem de 07/12/2026', () => {
  it('E-commerce Brasil, Mobile Time e RD Station: sitemap que chega às matérias e prefixo da seção, no host da fonte', () => {
    const casos: Array<[string, string, string]> = [
      ['ecommerce-brasil', 'https://www.ecommercebrasil.com.br/news-sitemap.xml', '/noticias/'],
      ['mobile-time', 'https://www.mobiletime.com.br/sitemap_index.xml', '/noticias/'],
      ['rd-station-blog', 'https://www.rdstation.com/post-sitemap.xml', '/blog/'],
    ];
    for (const [id, url, prefixo] of casos) {
      const s = get(id);
      expect(s.sitemapUrl, id).toBe(url); expect(s.sitemapPathPrefix, id).toBe(prefixo);
      expect(new URL(url).host, id).toBe(s.host);
      expect(s.verification?.notes ?? '', id).toContain(MARCA);
    }
    expect(get('mobile-time').sitemapPathExclude).toEqual(['^/noticias/?$']);
  });
  it('CVM: anexos e pastas de ano (listagens) ficam fora; matéria continua dentro', () => {
    const ex = (get('cvm').sitemapPathExclude ?? []).map((p) => new RegExp(p));
    const fora = (p: string) => ex.some((r) => r.test(p));
    for (const p of ['/cvm/pt-br/assuntos/noticias/anexos', '/cvm/pt-br/assuntos/noticias/anexos/2026', '/cvm/pt-br/assuntos/noticias/anexos/2010/CPC05R1-minuta.pdf-9df7', '/cvm/pt-br/assuntos/noticias/2026', '/cvm/pt-br/assuntos/noticias/2019-1']) expect(fora(p), p).toBe(true);
    for (const p of ['/cvm/pt-br/assuntos/noticias/2026/cvm-e-ministerio-da-fazenda-assinam-protocolo', '/cvm/pt-br/assuntos/noticias/sessao-de-julgamento-em-24-11']) expect(fora(p), p).toBe(false);
  });
  it('ANAC: a pasta do ano (listagem) fica fora; matéria do ano continua dentro', () => {
    const ex = (get('anac').sitemapPathExclude ?? []).map((p) => new RegExp(p));
    expect(ex.some((r) => r.test('/anac/pt-br/noticias/2026'))).toBe(true);
    expect(ex.some((r) => r.test('/anac/pt-br/noticias/2026/dados-tarifarios-do-mes-de-outubro-estao-disponiveis'))).toBe(false);
  });
  it('Passagens Promo sem prefixo (não há seção de notícias) e Canaltech só pela seção de IA do sitemap de notícias; o motivo está anotado', () => {
    expect(get('passagens-promo').sitemapPathPrefix).toBeNull();
    expect(get('passagens-promo').verification?.notes).toMatch(/blog .* parado: o post mais recente é de 05\/2025/);
    expect(get('tecmundo-negocios')).toMatchObject({ sitemapUrl: 'https://canaltech.com.br/smap/sitemap-news.xml', sitemapPathPrefix: '/inteligencia-artificial/' });
    expect(get('tecmundo-negocios').verification?.notes).toMatch(/teto de 2 MB do fetcher/);
  });
});

describe('sitemap de notícias (22/12/2026)', () => {
  it('sem <lastmod>, a data vem do <news:publication_date>', () => {
    const xml = '<urlset><url><loc>https://a.example/n/1</loc><news:news><news:publication_date>2026-12-21T10:00:00-03:00</news:publication_date></news:news></url></urlset>';
    expect(parseSitemap(xml).entries).toEqual([{ loc: 'https://a.example/n/1', lastmod: '2026-12-21T13:00:00.000Z' }]);
  });
});
