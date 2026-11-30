// Despacho do PM (26/11 19:30Z): proveniência obrigatória na rota pública de eventos.
// Não existe /api/publico/eventos nesta árvore: a rota pública de eventos é /api/publico/agenda (a que o
// Portal consome). Todo item aprovado traz fonte {nome,url}, dataPublicacao e dataValidacao; evento com
// fonteUrl inválida/removida sai da resposta e o detalhe responde 404 (fail-closed), sem excerpt no payload.
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { call, makeApp } from '../_lib/testkit';
import * as pubAgenda from '../publico/agenda/route';
import * as pubAgendaUm from '../publico/agenda/[id]/route';

let app: Awaited<ReturnType<typeof makeApp>>;
const CARIMBO = new Date('2026-11-22T12:00:00Z');
let seq = 0;

beforeAll(async () => {
  app = await makeApp();
}, 120_000);
afterAll(async () => {
  await app.close();
});
beforeEach(async () => {
  await app.db.delete(schema.agendaEvents);
});

async function event(over: Partial<typeof schema.agendaEvents.$inferInsert> = {}) {
  const id = `prov-evt-${++seq}`;
  await app.db.insert(schema.agendaEvents).values({
    id,
    titulo: 'Seminário de Fidelização',
    inicio: '2099-05-01',
    fim: '2099-05-02',
    local: 'São Paulo',
    fonteUrl: 'https://www.jornal.example/evento',
    moderacao: 'aprovado',
    origem: 'interno',
    criadoEm: CARIMBO,
    moderadoEm: CARIMBO,
    ...over,
  });
  return id;
}

describe('proveniência pública de eventos (fail-closed)', () => {
  it('lista e detalhe trazem fonte nomeada, data de publicação e data de validação', async () => {
    const id = await event();

    const list = await call(pubAgenda.GET, 'GET', { path: '/api/publico/agenda' });
    expect(list.status).toBe(200);
    const item = list.body.data.find((e: { id: string }) => e.id === id);
    expect(item).toMatchObject({
      fontes: [{ nome: 'jornal.example', url: 'https://www.jornal.example/evento', capturadoEm: null }],
      dataPublicacao: CARIMBO.toISOString(),
      dataValidacao: CARIMBO.toISOString(),
    });
    expect(Object.keys(item.fontes[0]).sort()).toEqual(['capturadoEm', 'nome', 'url']);

    const one = await call(pubAgendaUm.GET, 'GET', { path: `/api/publico/agenda/${id}`, params: { id } });
    expect(one.status).toBe(200);
    expect(one.body.data).toEqual(item); // detalhe é exatamente a visão pública da lista
    for (const payload of [list.body, one.body]) {
      expect(JSON.stringify(payload)).not.toContain('excerpt');
      expect(JSON.stringify(payload)).not.toContain('trecho');
    }
  });

  it('evento aprovado com fonteUrl inválida não sai da lista e o detalhe responde 404', async () => {
    const semFonte = await event({ fonteUrl: 'javascript:alert(1)' });

    const list = await call(pubAgenda.GET, 'GET', { path: '/api/publico/agenda' });
    expect(list.status).toBe(200);
    expect(list.body.data.map((e: { id: string }) => e.id)).not.toContain(semFonte);

    const one = await call(pubAgendaUm.GET, 'GET', { path: `/api/publico/agenda/${semFonte}`, params: { id: semFonte } });
    expect(one.status).toBe(404);
    expect(one.body.error.code).toBe('NOT_FOUND');
  });

  it('remover/perder a fonte tira o evento da lista e fecha o detalhe na mesma hora', async () => {
    const id = await event();
    expect((await call(pubAgenda.GET, 'GET', { path: '/api/publico/agenda' })).body.data.map((e: { id: string }) => e.id)).toContain(id);

    await app.db.update(schema.agendaEvents).set({ fonteUrl: 'sem-url' }).where(eq(schema.agendaEvents.id, id));

    const list = await call(pubAgenda.GET, 'GET', { path: '/api/publico/agenda' });
    expect(list.body.data.map((e: { id: string }) => e.id)).not.toContain(id);
    const one = await call(pubAgendaUm.GET, 'GET', { path: `/api/publico/agenda/${id}`, params: { id } });
    expect(one.status).toBe(404);
  });
});
