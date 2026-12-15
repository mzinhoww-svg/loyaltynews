// Medição própria do portal (flag analytics): o beacon conta só do próprio site, respeita GPC/DNT, não guarda nada pessoal e
// desligada responde 404 sem efeito; o relatório do Studio pede sessão e nunca mostra zero falso.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { call, makeApp } from '../_lib/testkit';
import * as coleta from './collect/route';
import * as relatorio from '../studio/analytics/route';

const C = 'http://localhost:3000/api/analytics/collect';
const beacon = (corpo: unknown, headers: Record<string, string> = {}) =>
  coleta.POST(new Request(C, { method: 'POST', headers: { 'content-type': 'text/plain;charset=UTF-8', origin: 'http://localhost:3000', host: 'localhost:3000', ...headers }, body: JSON.stringify(corpo) }));

let app: Awaited<ReturnType<typeof makeApp>>;
beforeAll(async () => { app = await makeApp(); }, 120_000);
afterAll(async () => app.close());

const linhas = () => app.db.select().from(schema.analyticsPageViews);

describe('POST /api/analytics/collect', () => {
  it('flag desligada: 404 e nada gravado', async () => {
    app.deps.flags.analytics = false;
    const r = await beacon({ t: 'pageview', path: '/noticias' });
    expect(r.status).toBe(404);
    expect(await linhas()).toEqual([]);
  });

  it('ligada: conta por dia, caminho, origem e dispositivo, sem query nem host de origem', async () => {
    app.deps.flags.analytics = true;
    expect((await beacon({ t: 'pageview', path: '/noticia/abc?email=x@y.com', ref: 'https://www.google.com/search?q=milhas', w: 390 })).status).toBe(204);
    expect((await beacon({ t: 'pageview', path: '/noticia/abc', ref: 'https://www.google.com/', w: 390 })).status).toBe(204);
    const rs = await linhas();
    expect(rs).toEqual([{ day: '2026-11-22', path: '/noticia/abc', ref: 'busca', device: 'mobile', views: 2 }]);
  });

  it('outra origem, sem Origin, GPC ou DNT: 204 sem contar', async () => {
    const antes = (await linhas()).reduce((s, r) => s + r.views, 0);
    await beacon({ t: 'pageview', path: '/x' }, { origin: 'https://atacante.example' });
    await coleta.POST(new Request(C, { method: 'POST', headers: { host: 'localhost:3000' }, body: JSON.stringify({ t: 'pageview', path: '/x' }) }));
    expect((await beacon({ t: 'pageview', path: '/x' }, { 'sec-gpc': '1' })).status).toBe(204);
    expect((await beacon({ t: 'pageview', path: '/x' }, { dnt: '1' })).status).toBe(204);
    expect((await linhas()).reduce((s, r) => s + r.views, 0)).toBe(antes);
  });

  it('corpo inválido: 400 sem ecoar o conteúdo', async () => {
    const r = await beacon({ t: 'pageview', path: '/x', email: 'leitora@example.org' });
    expect(r.status).toBe(400);
    expect(await r.text()).not.toContain('leitora');
  });
});

describe('GET /api/studio/analytics', () => {
  it('sem sessão: 401', async () => {
    expect((await call(relatorio.GET, 'GET', { path: '/api/studio/analytics', query: { from: '2026-11-01', to: '2026-11-30' } })).status).toBe(401);
  });

  it('admin vê total do período; célula abaixo de K fica sem detalhe', async () => {
    const admin = await app.actor('admin');
    const r = await call(relatorio.GET, 'GET', { path: '/api/studio/analytics', query: { from: '2026-11-01', to: '2026-11-30' }, as: admin });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ status: 'available', totalViews: 2, source: 'ln_first_party', topPaths: [], suppressedViews: 2 });
  });

  it('flag desligada: indisponível com motivo, nunca zero', async () => {
    app.deps.flags.analytics = false;
    const admin = await app.actor('admin');
    const r = await call(relatorio.GET, 'GET', { path: '/api/studio/analytics', query: { from: '2026-11-01', to: '2026-11-30' }, as: admin });
    expect(r.body.data).toMatchObject({ status: 'unavailable', totalViews: null });
  });
});
