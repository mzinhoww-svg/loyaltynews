/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON das respostas */
// Radar de campanhas no Studio: leitura (entidades:read) alimenta o histórico a partir da caixa de pautas; rótulo do editor (entidades:update)
// é gravado, auditado e muda a probabilidade do contra-ataque. Pedido de retirada apaga a leitura do histórico.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { sampleArticle } from '@ln/editorial/testing';
import { PgEditorialStore } from '@ln/workers/editorial-store';
import { PgMotorStore } from '@ln/workers/motor';
import { call, makeApp } from '../../_lib/testkit';
import * as radar from './route';
import * as rotulos from './rotulos/route';

let app: Awaited<ReturnType<typeof makeApp>>;
let editor: Awaited<ReturnType<typeof app.actor>>;
let comercial: Awaited<ReturnType<typeof app.actor>>;
let revisor: Awaited<ReturnType<typeof app.actor>>;

const ev = (id: string, sourceId: string, url: string, title: string, publishedAt: string) => ({
  id, sourceId, url, canonicalUrl: url, fetchedAt: '2026-12-07T15:00:00.000Z', contentSha256: 'a'.repeat(64), title, text: '', publishedAt, suspicious: false, suspiciousReasons: [],
});

beforeAll(async () => {
  app = await makeApp();
  app.clock.now = new Date('2026-12-07T21:00:00Z');
  [editor, comercial, revisor] = [await app.actor('editor'), await app.actor('comercial'), await app.actor('revisor')];
  const store = new PgEditorialStore(app.db);
  await store.putArticle(sampleArticle('inbox-1', { status: 'rascunho', draft: undefined, evidences: [
    ev('e1', 'passageiro-de-primeira', 'https://passageirodeprimeira.com/livelo-smiles-100', 'Livelo oferece até 100% de bônus para Smiles até 10/12', '2026-12-07T12:00:00.000Z'),
  ] }));
  await store.putArticle(sampleArticle('inbox-2', { status: 'rascunho', draft: undefined, evidences: [
    ev('e2', 'pontos-pra-voar', 'https://pontospravoar.com/latam-todos-cartoes', 'LATAM Pass: 90% de bônus na transferência de todos os cartões, só hoje', '2026-12-07T16:00:00.000Z'),
    ev('e3', 'pontos-pra-voar', 'https://pontospravoar.com/rota-nova', 'Gol anuncia rota nova', '2026-12-07T16:30:00.000Z'),
  ] }));
});
afterAll(async () => app.close());

const L = '/api/studio/radar';

describe('GET /api/studio/radar', () => {
  it('sem papel com entidades:read (comercial lê entidades; sem sessão não)', async () => {
    expect((await call(radar.GET, 'GET', { path: L, as: null })).status).toBe(401);
  });

  it('lê a caixa de pautas, guarda o histórico e monta agenda, contra-ataque e métricas', async () => {
    const r = await call(radar.GET, 'GET', { path: L, as: revisor, query: { visao: 'latam' } });
    expect(r.status).toBe(200);
    const d = r.body.data;
    expect(d.sync).toEqual({ novas: 2, apagadas: 0, peloMotor: false });
    expect(d.motor.map((m: any) => m.task)).toEqual(['radar.sync', 'motor.saude', 'campanhas.consolidar', 'radar.quente', 'produtos.calcular', 'radar.retroativa', 'regras.detectar', 'clientes.relatorios', 'regulatorio.monitorar', 'executivos.mudancas']);
    expect(d.campaigns).toHaveLength(2);
    expect(d.counterMoves).toHaveLength(1);
    expect(d.counterMoves[0].lagH).toBe(4);
    expect(d.calendar.month).toBe('2026-12');
    expect(d.today.find((t: any) => t.campaign.beneficiary === 'latam').ameaca).toBe('propria');
    expect(d.coverage).toHaveLength(36);
    expect(d.metrics.coleta.leituras).toBe(2);
    expect(await app.db.select().from(schema.campaignSignals)).toHaveLength(2);
    // segunda leitura não duplica
    expect((await call(radar.GET, 'GET', { path: L, as: revisor })).body.data.sync.novas).toBe(0);
  });

  it('com o motor do worker em dia, a tela só lê (não sincroniza)', async () => {
    const motor = new PgMotorStore(app.db);
    const id = await motor.start('radar.sync', new Date(app.clock.now.getTime() - 5 * 60_000));
    await motor.finish(id, app.clock.now, 'ok', { novas: 0 }, null);
    const d = (await call(radar.GET, 'GET', { path: L, as: revisor })).body.data;
    expect(d.sync).toEqual({ novas: 0, apagadas: 0, peloMotor: true });
    expect(d.motor.find((m: any) => m.task === 'radar.sync')).toMatchObject({ falhasSeguidas: 0, atrasada: false });
    await app.db.delete(schema.engineRuns);
  });

  it('parâmetros inválidos dão 400', async () => {
    expect((await call(radar.GET, 'GET', { path: L, as: editor, query: { mes: '2026-13' } })).status).toBe(400);
  });
});

describe('POST /api/studio/radar/rotulos', () => {
  it('editor rotula; o motor passa a usar o rótulo; revisor e comercial não rotulam', async () => {
    const d = (await call(radar.GET, 'GET', { path: L, as: editor })).body.data;
    const cm = d.counterMoves[0];
    const corpo = { triggerId: cm.trigger.id, responseId: cm.response.id, tactical: false };
    expect((await call(rotulos.POST, 'POST', { path: `${L}/rotulos`, as: revisor, body: corpo })).status).toBe(403);
    expect((await call(rotulos.POST, 'POST', { path: `${L}/rotulos`, as: comercial, body: corpo })).status).toBe(403);
    const r = await call(rotulos.POST, 'POST', { path: `${L}/rotulos`, as: editor, body: corpo });
    expect(r.status).toBe(201);
    const depois = (await call(radar.GET, 'GET', { path: L, as: editor })).body.data;
    expect(depois.model.feedbackUsed).toBe(1);
    expect(depois.metrics.contraAtaque).toMatchObject({ rotulados: 1, descartados: 1 });
    const trilha = await app.db.select().from(schema.auditLog);
    expect(trilha.some((a) => a.action === 'radar.contra_ataque_descartado')).toBe(true);
  });

  it('corpo inválido dá 400', async () => {
    expect((await call(rotulos.POST, 'POST', { path: `${L}/rotulos`, as: editor, body: { triggerId: 'x', responseId: 'y', tactical: 'sim' } })).status).toBe(400);
  });
});

describe('retirada', () => {
  it('item retirado da caixa (título apagado) sai do histórico do radar', async () => {
    const store = new PgEditorialStore(app.db);
    const a = (await store.getArticle('inbox-1'))!;
    await store.putArticle({ ...a, evidences: a.evidences.map((e) => ({ ...e, title: '', text: '' })) });
    const d = (await call(radar.GET, 'GET', { path: L, as: editor })).body.data;
    expect(d.sync.apagadas).toBe(1);
    expect(d.campaigns).toHaveLength(1);
  });
});
