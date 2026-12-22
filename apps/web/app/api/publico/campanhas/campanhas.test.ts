// Campanhas públicas (Fase 2): desligadas = 404; ligadas, leem as fotos do motor; índice só com portão de qualidade e 28 dias de motor.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { schema } from '@ln/db';
import { intelProductsTask } from '@ln/workers/intel-products';
import { __forcarCampanhasPublicas } from '@/lib/campanhas-publicas';
import { call, makeApp } from '../../_lib/testkit';
import * as lista from './route';
import * as par from './[par]/route';

// dados fixos do teste: o histórico curado desde 2022 (arquivo real) fica de fora aqui; historico.test.ts cobre a mescla
process.env.LN_HISTORICO_CURADO = 'off';

let app: Awaited<ReturnType<typeof makeApp>>;
let n = 0;
const row = (firstSeenAt: string, bonusPct: number, extra: Partial<typeof schema.loyaltyCampaigns.$inferInsert> = {}): typeof schema.loyaltyCampaigns.$inferInsert => ({
  id: `camp-${n++}`, pairKey: 'transfer_bonus|livelo|smiles', kind: 'transfer_bonus', origin: 'livelo', destination: 'smiles', beneficiary: 'gol', bonusPct,
  allPartners: false, flash: false, firstSeenAt: new Date(firstSeenAt), firstSeenPrecision: 'day', lastSeenAt: new Date(firstSeenAt), officialConfirmed: false,
  retroactive: true, label: 'Livelo → Smiles 80%', signalCount: 1, firstSourceId: 'retro:blog', firstUrl: 'https://blog.example/x', status: 'encerrada', score: 60, updatedAt: new Date(firstSeenAt),
  ...extra,
});
const NOW = new Date('2026-12-15T15:00:00Z');

beforeAll(async () => {
  app = await makeApp();
  app.clock.now = NOW;
  await app.db.insert(schema.loyaltyCampaigns).values(['2026-10-12', '2026-10-26', '2026-11-09', '2026-11-23', '2026-12-07'].map((d) => row(`${d}T12:00:00Z`, 80)));
  await intelProductsTask(app.db, NOW);
});
afterAll(async () => { __forcarCampanhasPublicas(null); await app.close(); });

const P = '/api/publico/campanhas';

describe('GET /api/publico/campanhas', () => {
  it('desligada (Market Data fora do ar): 404 nas duas rotas', async () => {
    __forcarCampanhasPublicas(false);
    expect((await call(lista.GET, 'GET', { path: P, as: null })).status).toBe(404);
    expect((await call(par.GET, 'GET', { path: `${P}/x`, params: { par: 'transfer_bonus|livelo|smiles' }, as: null })).status).toBe(404);
  });

  it('ligada: pares com próximo bônus só em faixa; índice fora até 28 dias de motor, mesmo com 4+ semanas da carga retroativa', async () => {
    __forcarCampanhasPublicas(true);
    const r = await call(lista.GET, 'GET', { path: P, as: null });
    expect(r.status).toBe(200);
    expect(r.body.data.pares[0]).toMatchObject({ chave: 'transfer_bonus|livelo|smiles', rotulo: 'Transferência: Livelo → Smiles', campanhas12m: 5 });
    expect(['baixa', 'media', 'alta']).toContain(r.body.data.pares[0].proximoBonus30d);
    expect(JSON.stringify(r.body)).not.toMatch(/probability|retro:blog/);
    expect(r.body.data.indice).toBeNull();

    await app.db.insert(schema.engineRuns).values({ task: 'produtos.calcular', startedAt: new Date(NOW.getTime() - 29 * 86_400_000), finishedAt: new Date(NOW.getTime() - 29 * 86_400_000), status: 'ok', counts: {} });
    const r2 = await call(lista.GET, 'GET', { path: P, as: null });
    expect(r2.body.data.indice).toMatchObject({ semana: '2026-12-07' }); // a última semana COMPLETA (a de 14/12 ainda está em curso em 15/12)
    expect(r2.body.data.indice.linhas[0]).toMatchObject({ posicao: 1, programa: 'Smiles' });
  });

  it('par: campanhas com link da fonte e sem identificador interno; par malformado ou vazio: 404', async () => {
    __forcarCampanhasPublicas(true);
    const r = await call(par.GET, 'GET', { path: `${P}/x`, params: { par: encodeURIComponent('transfer_bonus|livelo|smiles') }, as: null });
    expect(r.status).toBe(200);
    expect(r.body.data.campanhas).toHaveLength(5);
    expect(r.body.data.campanhas[0]).toMatchObject({ bonus: 80, link: 'https://blog.example/x' });
    expect(JSON.stringify(r.body)).not.toContain('retro:blog');
    expect((await call(par.GET, 'GET', { path: `${P}/x`, params: { par: 'x; drop' }, as: null })).status).toBe(404);
    expect((await call(par.GET, 'GET', { path: `${P}/x`, params: { par: 'transfer_bonus|esfera|smiles' }, as: null })).status).toBe(404);
  });

  it('rótulo errado gravado na foto não chega ao público: origem e rótulo vêm da chave', async () => {
    __forcarCampanhasPublicas(true);
    const [f] = await app.db.select().from(schema.intelSnapshots).where(eq(schema.intelSnapshots.product, 'historico_pares'));
    const payload = f!.payload as { pairs: Array<Record<string, unknown>> };
    await app.db.update(schema.intelSnapshots).set({ payload: { pairs: payload.pairs.map((p) => ({ ...p, origin: null, label: 'Transferência: todos os parceiros → Smiles' })) } }).where(eq(schema.intelSnapshots.product, 'historico_pares'));
    const l = await call(lista.GET, 'GET', { path: P, as: null });
    expect(l.body.data.pares[0]).toMatchObject({ slug: 'livelo-smiles', rotulo: 'Transferência: Livelo → Smiles', origem: { id: 'livelo', nome: 'Livelo' }, proprias: 5 });
    const d = await call(par.GET, 'GET', { path: `${P}/x`, params: { par: 'livelo-smiles' }, as: null });
    expect(d.body.data).toMatchObject({ rotulo: 'Transferência: Livelo → Smiles', proprias: 5 });
  });
});
