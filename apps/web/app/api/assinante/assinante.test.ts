/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON das respostas */
// Área do assinante: o link gerado no Studio dá acesso só ao briefing do próprio cliente; token errado, revogado, vencido, cliente pausado
// ou flag desligada respondem o mesmo 404. O banco guarda só a impressão do token e a resposta não leva identificador interno.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { call, makeApp } from '../_lib/testkit';
import * as clientes from '../studio/radar/clientes/route';
import * as cliente from '../studio/radar/clientes/[id]/route';
import * as acesso from '../studio/radar/clientes/[id]/acesso/route';
import * as assinante from './[token]/route';

let app: Awaited<ReturnType<typeof makeApp>>;
let editor: Awaited<ReturnType<typeof app.actor>>;
let comercial: Awaited<ReturnType<typeof app.actor>>;
let aerea = '';
let banco = '';

const L = '/api/studio/radar/clientes';
const ler = (token: string) => call(assinante.GET, 'GET', { path: `/api/assinante/${token}`, params: { token } });
const gerar = (id: string, body: Record<string, unknown> = { acao: 'gerar' }, as = editor) => call(acesso.POST, 'POST', { path: `${L}/${id}/acesso`, params: { id }, as, body });

beforeAll(async () => {
  app = await makeApp({ intelligenceAssinantes: true });
  app.clock.now = new Date('2026-12-08T15:00:00Z');
  [editor, comercial] = [await app.actor('editor'), await app.actor('comercial')];
  await app.db.insert(schema.loyaltyCampaigns).values({
    id: 'camp-1', pairKey: 'transfer_bonus|livelo|smiles', kind: 'transfer_bonus', origin: 'livelo', destination: 'smiles', beneficiary: 'gol', bonusPct: 100,
    allPartners: false, flash: false, firstSeenAt: new Date('2026-12-07T12:00:00Z'), firstSeenPrecision: 'day', lastSeenAt: new Date('2026-12-07T12:00:00Z'),
    officialConfirmed: false, retroactive: false, label: 'Livelo → Smiles 100%', signalCount: 1, firstSourceId: 'SENTINELA-fonte-interna', firstUrl: 'https://blog.example/x', status: 'vigente', score: 85, updatedAt: new Date('2026-12-07T12:00:00Z'),
  });
  aerea = (await call(clientes.POST, 'POST', { path: L, as: editor, body: { nome: 'Cliente Aérea', programas: ['latampass'], concorrentes: ['smiles'] } })).body.data.id;
  banco = (await call(clientes.POST, 'POST', { path: L, as: editor, body: { nome: 'Cliente Banco', programas: ['itau'], concorrentes: ['bradesco'] } })).body.data.id;
});
afterAll(async () => app.close());

describe('link de acesso do assinante', () => {
  it('só quem edita entidades gera; cliente inexistente = 404; prazo fora da faixa = 400', async () => {
    expect((await gerar(aerea, { acao: 'gerar' }, comercial)).status).toBe(403);
    expect((await gerar('00000000-0000-4000-8000-000000000000')).status).toBe(404);
    expect((await gerar(aerea, { acao: 'gerar', dias: 0 })).status).toBe(400);
    expect((await gerar(aerea, { acao: 'revogar' })).status).toBe(404); // nada em vigor ainda
  });

  it('gera, audita, guarda só a impressão e abre o briefing do próprio cliente, sem identificador interno', async () => {
    const g = await gerar(aerea, { acao: 'gerar', dias: 30 });
    expect(g.status).toBe(201);
    const token: string = g.body.data.token;
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(g.body.data.caminho).toBe(`/assinante/${token}`);
    expect(g.body.data.expiraEm).toBe('2027-01-07T15:00:00.000Z');
    const linhas = await app.db.select().from(schema.clientAccessLinks);
    expect(linhas).toHaveLength(1);
    expect(JSON.stringify(linhas)).not.toContain(token);
    expect((await app.db.select().from(schema.auditLog)).filter((x: any) => x.action === 'radar.cliente_acesso_gerado')).toHaveLength(1);

    const r = await ler(token);
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('private, no-store');
    expect(r.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(r.body.data.cliente).toEqual({ nome: 'Cliente Aérea', programas: ['LATAM Pass'], concorrentes: ['Smiles'] });
    expect(r.body.data.briefing.concorrentes.map((x: any) => x.rotulo)).toEqual(['Livelo → Smiles 100%']);
    expect(r.body.data.paineis.length).toBeGreaterThanOrEqual(1);
    const corpo = JSON.stringify(r.body);
    expect(corpo).not.toContain('SENTINELA');
    expect(corpo).not.toContain(aerea);
    expect(corpo).not.toMatch(/sourceId|clientId/);

    // o Studio mostra a situação do link, nunca o token; o último uso fica registrado
    const s = await call(cliente.GET, 'GET', { path: `${L}/${aerea}`, params: { id: aerea }, as: comercial });
    expect(s.body.data.acesso).toEqual({ criadoEm: '2026-12-08T15:00:00.000Z', expiraEm: '2027-01-07T15:00:00.000Z', ultimoUsoEm: '2026-12-08T15:00:00.000Z', vencido: false });
    expect(s.body.data.assinantesLigado).toBe(true);
    expect(JSON.stringify(s.body)).not.toContain(token);
  });

  it('um cliente não lê o do outro; token malformado ou desconhecido = 404', async () => {
    const tb: string = (await gerar(banco)).body.data.token;
    const r = await ler(tb);
    expect(r.body.data.cliente.nome).toBe('Cliente Banco');
    expect(r.body.data.briefing.concorrentes).toEqual([]);
    expect((await ler('x')).status).toBe(404);
    expect((await ler('A'.repeat(43))).status).toBe(404);
  });

  it('gerar de novo invalida o link anterior; revogar, vencer e pausar o cliente fecham o acesso', async () => {
    const t1: string = (await gerar(aerea)).body.data.token;
    const t2: string = (await gerar(aerea)).body.data.token;
    expect((await ler(t1)).status).toBe(404);
    expect((await ler(t2)).status).toBe(200);
    expect((await gerar(aerea, { acao: 'revogar' })).status).toBe(200);
    expect((await ler(t2)).status).toBe(404);
    expect((await call(cliente.GET, 'GET', { path: `${L}/${aerea}`, params: { id: aerea }, as: comercial })).body.data.acesso).toBeNull();

    const t3: string = (await gerar(aerea, { acao: 'gerar', dias: 1 })).body.data.token;
    const antes = app.clock.now;
    app.clock.now = new Date('2026-12-09T15:00:00Z'); // venceu
    expect((await ler(t3)).status).toBe(404);
    app.clock.now = antes;
    expect((await ler(t3)).status).toBe(200);
    await call(clientes.POST, 'POST', { path: L, as: editor, body: { id: aerea, nome: 'Cliente Aérea', programas: ['latampass'], concorrentes: ['smiles'], ativo: false } });
    expect((await ler(t3)).status).toBe(404);
  });

  it('flag desligada: link válido responde 404', async () => {
    const tb: string = (await gerar(banco)).body.data.token;
    expect((await ler(tb)).status).toBe(200);
    app.deps.flags.intelligenceAssinantes = false;
    expect((await ler(tb)).status).toBe(404);
    app.deps.flags.intelligenceAssinantes = true;
  });
});
