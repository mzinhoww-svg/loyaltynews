import { describe, expect, it } from 'vitest';
import http from 'node:http';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createNodeFetcher } from '../collector/http-fetcher';
import { declaresFree, detectGate } from '../collector/paywall';

// DP-125 (07/12/2026): selo de gratuidade do schema.org e leitura comprimida.
const ld = (free: string) => `<script type="application/ld+json">{"@type":"NewsArticle","isAccessibleForFree":${free}}</script>`;
const piano = '<script>window.tp=window.tp||[];tp.push(["setPaywallConfig",{"paywall":"piano"}])</script>';
const page = (head: string, body = '') => `<!doctype html><html><head>${head}</head><body><article><p>${'Texto aberto da matéria. '.repeat(20)}</p>${body}</article></body></html>`;
const gate = (b: string) => detectGate({ status: 200, headers: {}, body: b });

describe('DP-125: página que se declara gratuita', () => {
  it('reconhece o selo, nas formas true, "true" e "True", e recusa quando alguma parte é marcada como paga', () => {
    expect(declaresFree(ld('true'))).toBe(true);
    expect(declaresFree(ld('"True"'))).toBe(true);
    expect(declaresFree(ld('true') + '{"hasPart":{"isAccessibleForFree":false}}')).toBe(false);
    expect(declaresFree('<p>nada</p>')).toBe(false);
  });
  it('Exame/Panrotas: "paywall" só no script do Piano e selo de gratuita → não é gated', () => {
    expect(gate(page(ld('true') + piano))).toEqual({ gated: false, reasons: [] });
  });
  it('sem o selo, o mesmo script continua barrando (paywall_marker)', () => {
    expect(gate(page(piano)).reasons).toContain('paywall_marker');
  });
  it('com o selo, paywall VISÍVEL continua barrando', () => {
    expect(gate(page(ld('true'), '<div class="paywall">Assine para continuar</div>')).reasons).toEqual(expect.arrayContaining(['paywall_text', 'paywall_marker']));
  });
  it('com o selo, formulário de senha e HTTP 402 continuam barrando', () => {
    expect(gate(page(ld('true'), '<input type="password">')).reasons).toContain('login_form');
    expect(detectGate({ status: 402, headers: {}, body: page(ld('true')) }).reasons).toContain('http_402');
  });
  it('selo de gratuita com parte paga: o script volta a barrar', () => {
    expect(gate(page(ld('true') + '<script type="application/ld+json">{"hasPart":{"isAccessibleForFree":"False"}}</script>' + piano)).reasons).toContain('paywall_marker');
  });
});

describe('DP-125: fetcher pede gzip e entrega os bytes comprimidos', () => {
  it('envia accept-encoding: gzip; resposta comprimida chega em bytes (o coletor descomprime com teto)', async () => {
    let enc = '';
    const xml = '<?xml version="1.0"?><rss><channel>' + '<item><title>x</title><link>https://a/b</link></item>'.repeat(2000) + '</channel></rss>';
    const server = http.createServer((req, res) => {
      enc = String(req.headers['accept-encoding']);
      res.writeHead(200, { 'content-type': 'application/rss+xml', 'content-encoding': 'gzip' });
      res.end(gzipSync(xml));
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    try {
      const port = (server.address() as { port: number }).port;
      const f = createNodeFetcher({ allowPrivateForTests: true, maxBytes: 50_000 });
      const r = await f.get(`http://127.0.0.1:${port}/feed`, { userAgent: 'test', address: '127.0.0.1', family: 4 });
      expect(enc).toBe('gzip');
      expect(r.body).toBe('');
      expect(xml.length).toBeGreaterThan(50_000); // o teto de 2 MB do fetcher vale sobre os bytes da rede
      expect(gunzipSync(Buffer.from(r.bytes!)).toString('utf8')).toBe(xml);
    } finally { server.close(); }
  });
});

describe('robots.txt com redirecionamento no mesmo host (BNDES)', () => {
  it('segue o salto como leitura do robots.txt, sem laço, e coleta a página', async () => {
    const { Collector } = await import('../collector/collector');
    const { COLLECT_ON, FakeResolver, MOCK_PUBLIC_IP, MOCK_SOURCE, MockFetcher } = await import('../../fixtures/mock-web.mock');
    const HOST = 'agencia.robots-redir.mock';
    const src = { ...MOCK_SOURCE, id: 'redir-mock', host: HOST, pathPrefix: null, listingUrl: `https://${HOST}/`, feedUrl: null, maxRequestsPerHour: 60 };
    const fetcher = new MockFetcher({
      [`https://${HOST}/robots.txt`]: { status: 302, headers: { location: '/export/sites/abn/robots.txt' }, body: '' },
      [`https://${HOST}/export/sites/abn/robots.txt`]: 'User-agent: *\nDisallow: /privado/\n',
      [`https://${HOST}/noticia/1`]: page(''),
    });
    const c = new Collector(fetcher, { now: () => new Date('2026-12-07T12:00:00Z'), sleep: async () => undefined, resolver: new FakeResolver({ [HOST]: [[MOCK_PUBLIC_IP]] }), flags: COLLECT_ON });
    const ok = await c.collectUrl(src, `https://${HOST}/noticia/1`);
    expect(ok.skip).toBeUndefined();
    expect(ok.evidence?.text).toMatch(/Texto aberto/);
    expect((await c.collectUrl(src, `https://${HOST}/privado/x`)).skip).toMatchObject({ code: 'robots_disallow' });
  });
});
