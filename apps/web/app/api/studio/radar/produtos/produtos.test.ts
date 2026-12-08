/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON das respostas */
// Produtos da Fase 1 no Studio: lê as fotos do motor (intel_snapshots); sem foto, calcula na hora das campanhas consolidadas.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { intelProductsTask } from '@ln/workers/intel-products';
import { call, makeApp } from '../../../_lib/testkit';
import * as produtos from './route';

let app: Awaited<ReturnType<typeof makeApp>>;
let revisor: Awaited<ReturnType<typeof app.actor>>;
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
});
