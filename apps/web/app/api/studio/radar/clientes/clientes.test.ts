/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON das respostas */
// Clientes do piloto (Fase 3): cadastro auditado só para quem edita entidades; relatórios por cliente gerados na hora e isolados.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { call, makeApp } from '../../../_lib/testkit';
import * as clientes from './route';
import * as cliente from './[id]/route';

let app: Awaited<ReturnType<typeof makeApp>>;
let editor: Awaited<ReturnType<typeof app.actor>>;
let comercial: Awaited<ReturnType<typeof app.actor>>;

beforeAll(async () => {
  app = await makeApp();
  app.clock.now = new Date('2026-12-08T15:00:00Z');
  [editor, comercial] = [await app.actor('editor'), await app.actor('comercial')];
  await app.db.insert(schema.loyaltyCampaigns).values({
    id: 'camp-1', pairKey: 'transfer_bonus|livelo|smiles', kind: 'transfer_bonus', origin: 'livelo', destination: 'smiles', beneficiary: 'gol', bonusPct: 100,
    allPartners: false, flash: false, firstSeenAt: new Date('2026-12-07T12:00:00Z'), firstSeenPrecision: 'day', lastSeenAt: new Date('2026-12-07T12:00:00Z'),
    officialConfirmed: false, retroactive: false, label: 'Livelo → Smiles 100%', signalCount: 1, firstSourceId: 'blog', firstUrl: 'https://blog.example/x', status: 'vigente', score: 85, updatedAt: new Date('2026-12-07T12:00:00Z'),
  });
});
afterAll(async () => app.close());

const L = '/api/studio/radar/clientes';

describe('clientes do piloto', () => {
  it('comercial lê mas não cadastra; programa desconhecido = 400', async () => {
    expect((await call(clientes.GET, 'GET', { path: L, as: comercial })).status).toBe(200);
    expect((await call(clientes.POST, 'POST', { path: L, as: comercial, body: { nome: 'X', programas: ['latampass'], concorrentes: ['smiles'] } })).status).toBe(403);
    expect((await call(clientes.POST, 'POST', { path: L, as: editor, body: { nome: 'X', programas: ['inexistente'], concorrentes: ['smiles'] } })).status).toBe(400);
  });

  it('cadastra, audita, gera briefing e painel na hora; cada cliente só com o próprio conjunto', async () => {
    const a = await call(clientes.POST, 'POST', { path: L, as: editor, body: { nome: 'Cliente Aérea', programas: ['latampass'], concorrentes: ['smiles'] } });
    expect(a.status).toBe(201);
    const b = await call(clientes.POST, 'POST', { path: L, as: editor, body: { nome: 'Cliente Banco', programas: ['itau'], concorrentes: ['bradesco'] } });
    const ga = await call(cliente.GET, 'GET', { path: `${L}/${a.body.data.id}`, params: { id: a.body.data.id }, as: comercial });
    expect(ga.body.data.briefing.competitors.map((x: any) => x.label)).toEqual(['Livelo → Smiles 100%']);
    expect(ga.body.data.paineis.length).toBeGreaterThanOrEqual(1);
    const gb = await call(cliente.GET, 'GET', { path: `${L}/${b.body.data.id}`, params: { id: b.body.data.id }, as: comercial });
    expect(gb.body.data.briefing.competitors).toEqual([]);
    const lista = await call(clientes.GET, 'GET', { path: L, as: comercial });
    expect(lista.body.data.map((x: any) => x.nome)).toEqual(['Cliente Aérea', 'Cliente Banco']);
    expect(lista.body.data[0].manchete).toMatch(/^1 campanha/);
    const aud = await app.db.select().from(schema.auditLog);
    expect(aud.filter((x: any) => x.action === 'radar.cliente_criado')).toHaveLength(2);
    // pausar
    expect((await call(clientes.POST, 'POST', { path: L, as: editor, body: { id: b.body.data.id, nome: 'Cliente Banco', programas: ['itau'], concorrentes: ['bradesco'], ativo: false } })).status).toBe(200);
    expect((await call(cliente.GET, 'GET', { path: `${L}/x`, params: { id: 'x' }, as: comercial })).status).toBe(404);
  });
});
