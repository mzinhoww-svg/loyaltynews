import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error script .mjs sem tipos
import { CHAVE, avisar, mudadas } from '../../../infra/scripts/avisar-indexnow.mjs';

const site = 'https://exemplo.com';
const xml = `<urlset><url><loc>${site}/a?x=1&amp;y=2</loc><lastmod>2026-12-24T10:00:00Z</lastmod></url><url><loc>${site}/b</loc><lastmod>2026-12-20</lastmod></url><url><loc>${site}/c</loc></url></urlset>`;
const desde = new Date('2026-12-23T00:00:00Z');
const rede = (chave = CHAVE, status = 200) => vi.fn(async (url: string, _init?: RequestInit) => (
  url.endsWith('.txt') ? new Response(chave) : url.endsWith('sitemap.xml') ? new Response(xml) : new Response('', { status })));

describe('aviso de páginas novas (IndexNow)', () => {
  it('o arquivo público traz a mesma chave do script', () => {
    expect(readFileSync(new URL(`../public/${CHAVE}.txt`, import.meta.url), 'utf8')).toBe(CHAVE);
  });
  it('só entra página com data de mudança dentro do período', () => {
    expect(mudadas(xml, desde)).toEqual([`${site}/a?x=1&y=2`]);
  });
  it('envia a lista; ensaio, lista vazia, chave fora do ar e recusa não passam por envio certo', async () => {
    const log = () => {};
    const ok = rede();
    expect(await avisar({ site, desde, buscar: ok as unknown as typeof fetch, log })).toBe(1);
    expect(JSON.parse(String(ok.mock.calls[2]![1]!.body))).toMatchObject({ host: 'exemplo.com', key: CHAVE, urlList: [`${site}/a?x=1&y=2`] });
    const ensaio = rede();
    await avisar({ site, desde, ensaio: true, buscar: ensaio as unknown as typeof fetch, log });
    await avisar({ site, desde: new Date('2027-01-01'), buscar: ensaio as unknown as typeof fetch, log });
    expect(ensaio.mock.calls.some(([u]) => u.includes('indexnow.org'))).toBe(false);
    await expect(avisar({ site, desde, buscar: rede('outra') as unknown as typeof fetch, log })).rejects.toThrow('chave');
    await expect(avisar({ site, desde, buscar: rede(CHAVE, 403) as unknown as typeof fetch, log })).rejects.toThrow('403');
  });
});
