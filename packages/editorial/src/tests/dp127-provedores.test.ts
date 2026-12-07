import { describe, expect, it } from 'vitest';
import { ChainedReader } from '../collector/collector';
import { FirecrawlReader } from '../collector/firecrawl-reader';
import { TavilyReader } from '../collector/tavily-reader';
import type { Source } from '../types';

const resp = (status: number, body: unknown) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const SRC = { id: 'x', name: 'Programa X', host: 'www.x.example', pathPrefix: null, sitemapPathPrefix: '/novidades' } as unknown as Source;

describe('DP-127: cadeia de serviços de leitura', () => {
  it('Tavily com HTTP 402 (sem crédito) conta como cota esgotada', async () => {
    const t = new TavilyReader({ apiKey: 'k', fetchImpl: (async () => resp(402, { detail: { error: 'payment required' } })) as never });
    expect((await t.read('https://www.x.example/a')).quotaExhausted).toBe(true);
  });

  it('Firecrawl lê markdown; 402 vira cota esgotada; página 404 da origem vira falha da URL', async () => {
    const ok = new FirecrawlReader({ apiKey: 'k', fetchImpl: (async () => resp(200, { success: true, data: { markdown: '# Título\n\ntexto', metadata: { statusCode: 200 } } })) as never });
    expect(await ok.read('https://www.x.example/a')).toEqual({ status: 200, body: '# Título\n\ntexto', format: 'text' });
    const sem = new FirecrawlReader({ apiKey: 'k', fetchImpl: (async () => resp(402, { error: 'Insufficient credits' })) as never });
    expect((await sem.read('https://www.x.example/a')).quotaExhausted).toBe(true);
    const nf = new FirecrawlReader({ apiKey: 'k', fetchImpl: (async () => resp(200, { success: true, data: { markdown: 'x', metadata: { statusCode: 404 } } })) as never });
    expect((await nf.read('https://www.x.example/a')).failedUrl).toBe(true);
  });

  it('Firecrawl na descoberta só devolve páginas do host e da seção da fonte', async () => {
    const f = new FirecrawlReader({ apiKey: 'k', fetchImpl: (async () => resp(200, { success: true, data: [
      { url: 'https://www.x.example/novidades/1', title: 'Nova regra' }, { url: 'https://www.x.example/loja/2' }, { url: 'https://outro.example/novidades/3' },
    ] })) as never });
    expect(await f.discover(SRC, 5)).toEqual([{ url: 'https://www.x.example/novidades/1', title: 'Nova regra', publishedAt: null }]);
  });

  it('Tavily sem crédito passa para o Firecrawl na mesma leitura', async () => {
    const t = new TavilyReader({ apiKey: 'k', fetchImpl: (async () => resp(402, {})) as never });
    const f = new FirecrawlReader({ apiKey: 'k', fetchImpl: (async () => resp(200, { success: true, data: { markdown: 'texto da página', metadata: { statusCode: 200 } } })) as never });
    const c = new ChainedReader([t, f]);
    expect((await c.read('https://www.x.example/a')).body).toBe('texto da página');
  });
});
