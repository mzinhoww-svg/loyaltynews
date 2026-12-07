// Itens que a Fábrica já tem são pulados ANTES da leitura: não gastam o teto de leituras do host nem o limite da rodada,
// para que a rodada leia o que é novo no feed (diagnóstico de 07/12/2026: a coleta relia as mesmas matérias e descartava).
import { describe, it, expect } from 'vitest';
import { Collector } from '../collector/collector';
import { COLLECT_ON, FakeResolver, MOCK_PUBLIC_IP, MOCK_SOURCE, MockFetcher } from '../../fixtures/mock-web.mock';

const S = { ...MOCK_SOURCE, feedUrl: `https://${MOCK_SOURCE.host}/feed.xml` };
const U = (p: string) => `https://${MOCK_SOURCE.host}${p}`;
const PAGINA = `<html><head><title>Comunicado MOCK</title></head><body><article>${'<p>O programa fictício anunciou novas regras de acúmulo para os participantes, com vigência descrita no comunicado oficial.</p>'.repeat(8)}</article></body></html>`;
const FEED = `<?xml version="1.0"?><rss><channel>${[1, 2, 3, 4].map((n) => `<item><title>MOCK ${n}</title><link>${U(`/noticias/${n}`)}</link><pubDate>Mon, 07 Dec 2026 0${n}:00:00 GMT</pubDate></item>`).join('')}</channel></rss>`;

describe('coleta pula o que já é conhecido', () => {
  it('não lê as páginas conhecidas e lê as novas dentro do limite', async () => {
    const f = new MockFetcher({ [U('/robots.txt')]: 'User-agent: *\nDisallow:', [S.feedUrl]: FEED, ...Object.fromEntries([1, 2, 3, 4].map((n) => [U(`/noticias/${n}`), PAGINA])) });
    let t = Date.parse('2026-12-07T12:00:00Z');
    const c = new Collector(f, { now: () => new Date(t), sleep: async (ms: number) => { t += ms; }, resolver: new FakeResolver({ [MOCK_SOURCE.host]: [[MOCK_PUBLIC_IP]] }), flags: COLLECT_ON, minSpacingMs: 0 });
    const conhecidas = new Set([U('/noticias/1'), U('/noticias/2')]);
    const r = await c.collectFeed(S, 2, (u) => conhecidas.has(u));
    expect(r.known).toBe(2);
    expect(r.evidences.map((e) => e.url).sort()).toEqual([U('/noticias/3'), U('/noticias/4')]);
    expect(f.calls).not.toContain(U('/noticias/1'));
    expect(f.calls).not.toContain(U('/noticias/2'));
  });
});
