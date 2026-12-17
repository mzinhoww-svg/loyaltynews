/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON das respostas */
// Produtos da Fase 1 no Studio: lê as fotos do motor (intel_snapshots); sem foto, calcula na hora das campanhas consolidadas.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { intelProductsTask } from '@ln/workers/intel-products';
import { call, makeApp } from '../../../_lib/testkit';
import * as produtos from './route';
import * as paridades from '../paridades/route';
import * as alertas from '../alertas/route';
import * as anuario from '../anuario/route';
import * as cartoes from '../cartoes/route';

// dados fixos do teste: o histórico curado desde 2022 (arquivo real) fica de fora aqui; historico.test.ts cobre a mescla
process.env.LN_HISTORICO_CURADO = 'off';

let app: Awaited<ReturnType<typeof makeApp>>;
let revisor: Awaited<ReturnType<typeof app.actor>>;
let editor: Awaited<ReturnType<typeof app.actor>>;
let n = 0;
const row = (firstSeenAt: string, bonusPct: number, extra: Partial<typeof schema.loyaltyCampaigns.$inferInsert> = {}): typeof schema.loyaltyCampaigns.$inferInsert => ({
  id: `camp-${n++}`, pairKey: 'transfer_bonus|livelo|smiles', kind: 'transfer_bonus', origin: 'livelo', destination: 'smiles', beneficiary: 'gol', bonusPct,
  allPartners: false, flash: false, firstSeenAt: new Date(firstSeenAt), firstSeenPrecision: 'day', lastSeenAt: new Date(firstSeenAt), officialConfirmed: false,
  retroactive: false, label: 'Livelo → Smiles', signalCount: 1, firstSourceId: 'blog', firstUrl: 'https://x/1', status: 'encerrada', score: 60, updatedAt: new Date(firstSeenAt),
  ...extra,
});

beforeAll(async () => {
  app = await makeApp();
  app.clock.now = new Date('2026-12-08T15:00:00Z');
  revisor = await app.actor('revisor');
  editor = await app.actor('editor');
  await app.db.insert(schema.loyaltyCampaigns).values([row('2026-09-10T12:00:00Z', 80), row('2026-12-07T12:00:00Z', 100, { status: 'vigente', score: 90 })]);
});
afterAll(async () => app.close());

const L = '/api/studio/radar/produtos';

describe('GET /api/studio/radar/produtos', () => {
  it('sem sessão: 401; par malformado: 400', async () => {
    expect((await call(produtos.GET, 'GET', { path: L, as: null })).status).toBe(401);
    expect((await call(produtos.GET, 'GET', { path: L, as: revisor, query: { par: "x'; drop" } })).status).toBe(400);
  });

  it('sem foto do motor calcula na hora; com foto lê dela; traz as campanhas do par pedido', async () => {
    const a = await call(produtos.GET, 'GET', { path: L, as: revisor });
    expect(a.status).toBe(200);
    expect(a.body.data).toMatchObject({ pelaFoto: false, par: null });
    expect(a.body.data.pares[0]).toMatchObject({ pairKey: 'transfer_bonus|livelo|smiles', count12m: 2 });
    expect(a.body.data.indice.publicavel).toBe(false);

    await intelProductsTask(app.db, app.clock.now);
    const b = await call(produtos.GET, 'GET', { path: L, as: revisor, query: { par: 'transfer_bonus|livelo|smiles' } });
    expect(b.body.data.pelaFoto).toBe(true);
    expect(b.body.data.mapa.edges).toHaveLength(1);
    expect(b.body.data.par.campanhas.map((c: any) => c.bonusPct)).toEqual([100, 80]);
  });

  it('paridade: só com link https da fonte; gravada aparece no mapa na hora e fica na auditoria; remover tira', async () => {
    const P = '/api/studio/radar/paridades';
    const corpo = { origin: 'livelo', destination: 'smiles', pointsFrom: 1, milesTo: 1, sourceUrl: 'https://www.livelo.com.br/regulamento' };
    expect((await call(paridades.POST, 'POST', { path: P, as: revisor, body: corpo })).status).toBe(403);
    expect((await call(paridades.POST, 'POST', { path: P, as: editor, body: { ...corpo, sourceUrl: 'http://x.com' } })).status).toBe(400);
    expect((await call(paridades.POST, 'POST', { path: P, as: editor, body: { origin: 'livelo', destination: 'smiles', pointsFrom: 1, milesTo: 1 } })).status).toBe(400);
    expect((await call(paridades.POST, 'POST', { path: P, as: editor, body: corpo })).status).toBe(201);
    const m = await call(produtos.GET, 'GET', { path: L, as: revisor });
    expect(m.body.data.mapa.edges[0].parity).toMatchObject({ pointsFrom: 1, milesTo: 1, sourceUrl: corpo.sourceUrl });
    const aud = await app.db.select().from(schema.auditLog);
    expect(aud.some((a: any) => a.action === 'radar.paridade_gravada' && a.resourceId === 'livelo>smiles')).toBe(true);
    expect((await call(paridades.POST, 'POST', { path: P, as: editor, body: { origin: 'livelo', destination: 'smiles', remover: true } })).status).toBe(200);
    expect(await app.db.select().from(schema.transferParities)).toHaveLength(0);
  });

  it('cartão: só com link https; gravado aparece no benchmark (auditado); atualizar mantém uma linha; remover tira', async () => {
    const C = '/api/studio/radar/cartoes';
    const corpo = { id: 'banco-x-infinite', issuer: 'Banco X', name: 'Infinite', program: 'livelo', pointsPerUsd: 2.5, annualFeeBrl: 1200, sourceUrl: 'https://banco.example/cartao' };
    expect((await call(cartoes.POST, 'POST', { path: C, as: revisor, body: corpo })).status).toBe(403);
    expect((await call(cartoes.POST, 'POST', { path: C, as: editor, body: { ...corpo, sourceUrl: 'http://x.com' } })).status).toBe(400);
    expect((await call(cartoes.POST, 'POST', { path: C, as: editor, body: { ...corpo, program: 'desconhecido' } })).status).toBe(400);
    expect((await call(cartoes.POST, 'POST', { path: C, as: editor, body: corpo })).status).toBe(201);
    expect((await call(cartoes.POST, 'POST', { path: C, as: editor, body: { ...corpo, pointsPerUsd: 3 } })).status).toBe(201);
    const g = await call(produtos.GET, 'GET', { path: L, as: revisor });
    // a migração da carga curada (PR #186) já traz 17 cartões: confere só o gravado aqui, que aparece uma vez e com o valor atualizado
    const meus = g.body.data.cartoes.rows.filter((r: any) => r.id === 'banco-x-infinite');
    expect(meus).toHaveLength(1);
    expect(meus[0]).toMatchObject({ id: 'banco-x-infinite', rank: expect.any(Number), pointsPerUsd: 3, stale: false, programName: 'Livelo' });
    const aud = await app.db.select().from(schema.auditLog);
    expect(aud.some((a: any) => a.action === 'radar.cartao_gravado' && a.resourceId === 'banco-x-infinite')).toBe(true);
    expect((await call(cartoes.POST, 'POST', { path: C, as: editor, body: { id: 'banco-x-infinite', remover: true } })).status).toBe(200);
    expect((await call(cartoes.POST, 'POST', { path: C, as: editor, body: { id: 'banco-x-infinite', remover: true } })).status).toBe(404);
  });

  it('alerta de oferta forte: lista no painel; editor marca como visto (auditado); revisor não', async () => {
    await app.db.insert(schema.offerAlerts).values({ campaignId: 'camp-x', pairKey: 'transfer_bonus|livelo|smiles', label: 'Livelo → Smiles', score: 90, bonusPct: 100, firstSeenAt: app.clock.now, alertedAt: app.clock.now });
    const g = await call(produtos.GET, 'GET', { path: L, as: revisor });
    expect(g.body.data.alertas[0]).toMatchObject({ campaignId: 'camp-x', vista: false, score: 90 });
    const A = '/api/studio/radar/alertas';
    expect((await call(alertas.POST, 'POST', { path: A, as: revisor, body: { campaignId: 'camp-x' } })).status).toBe(403);
    expect((await call(alertas.POST, 'POST', { path: A, as: editor, body: { campaignId: 'camp-x' } })).status).toBe(200);
    expect((await call(alertas.POST, 'POST', { path: A, as: editor, body: { campaignId: 'camp-x' } })).status).toBe(404);
    const aud = await app.db.select().from(schema.auditLog);
    expect(aud.some((a: any) => a.action === 'radar.alerta_visto' && a.resourceId === 'camp-x')).toBe(true);
  });

  it('anuário: lê a foto do ano (o motor já calculou acima) e lista os anos; ano inválido = 400', async () => {
    const r = await call(anuario.GET, 'GET', { path: '/api/studio/radar/anuario', as: revisor });
    expect(r.status).toBe(200);
    expect(r.body.data.anos).toEqual([2026]);
    expect(r.body.data.anuario).toMatchObject({ year: 2026, stage: 'parcial' });
    expect((await call(anuario.GET, 'GET', { path: '/api/studio/radar/anuario', as: revisor, query: { ano: 'x' } })).status).toBe(400);
  });
});
