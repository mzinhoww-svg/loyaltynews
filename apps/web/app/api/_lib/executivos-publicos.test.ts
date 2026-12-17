/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON das respostas */
// Página pública dos executivos (dono, 16/12): só com intelligencePessoas, sem sinal de troca de empresa (revisão interna) e 404 para id inválido.
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, loadExecutiveCards } from '@ln/intelligence';
import { call, makeApp } from './testkit';
import { intelDb } from './intelligence';
import * as lista from '../publico/executivos/route';
import * as um from '../publico/executivos/[id]/route';

let app: Awaited<ReturnType<typeof makeApp>> | undefined;
afterEach(async () => { await app?.close(); app = undefined; });

async function comCard(flags: Record<string, boolean>) {
  app = await makeApp(flags);
  const db = intelDb(app.db);
  await loadExecutiveCards(db, {
    schemaVersion: 'executive-cards/1', datasetId: 't', collectedAt: '2026-12-16T00:00:00Z', collectedVia: 'teste', decision: 'DP-138',
    people: [{ personName: 'Bia Pública', orgName: 'Programa Alfa', title: 'Diretora de Fidelidade', segment: 'Programa de fidelidade',
      publicProfileUrl: 'https://www.linkedin.com/in/bia-publica', photo: null, career: [{ org: 'Programa Alfa', title: 'Diretora de Fidelidade', from: '2023-01', to: null }] }],
  } as any, { ...DEFAULT_CONFIG, personIngestion: true });
  const id = (await db.query<{ id: string }>(`SELECT id FROM intelligence.person LIMIT 1`)).rows[0]!.id;
  await db.query(`INSERT INTO intelligence.executive_change_signal (person_id, source_url, source_title, detected_at) VALUES ($1, 'https://x.example/s', 'Sinal interno', now())`, [id]).catch(() => undefined);
  return id;
}

describe('/api/publico/executivos', () => {
  it('desligado sem a flag de pessoas', async () => {
    const id = await comCard({ intelligencePessoas: false });
    expect((await call(lista.GET, 'GET', { path: '/api/publico/executivos' })).status).toBe(404);
    expect((await call(um.GET, 'GET', { path: `/api/publico/executivos/${id}`, params: { id } })).status).toBe(404);
  });

  it('lista e detalhe sem sinal interno; cargo de fonte secundária vai "a confirmar"', async () => {
    const id = await comCard({ intelligencePessoas: true });
    const l = await call(lista.GET, 'GET', { path: '/api/publico/executivos' });
    expect(l.status).toBe(200);
    expect(l.body.data.items[0]).toMatchObject({ id, nome: 'Bia Pública', empresa: 'Programa Alfa', aConfirmar: true, coletadoEm: '2026-12' });
    const d = await call(um.GET, 'GET', { path: `/api/publico/executivos/${id}`, params: { id } });
    expect(d.status).toBe(200);
    const txt = JSON.stringify(d.body);
    expect(txt).not.toMatch(/Sinal interno|pendingSignals|sinais|evidence/i);
    expect((await call(um.GET, 'GET', { path: '/api/publico/executivos/nao-e-uuid', params: { id: 'nao-e-uuid' } })).status).toBe(404);
  });
});
