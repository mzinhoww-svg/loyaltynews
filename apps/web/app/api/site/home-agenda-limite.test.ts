/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON das respostas */
// Bloco `agenda` da home: o limite vale sobre os eventos COM fonte válida. Evento sem fonte nunca aparece (fail-closed) e também não ocupa
// vaga de um evento que pode aparecer. A lista pública `/api/publico/agenda` não pagina nem conta: entrega todos os válidos.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { call, makeApp, type Actor } from '../_lib/testkit';
import * as rascunho from './documentos/[tipo]/rascunho/route';
import * as preview from './documentos/[tipo]/preview/route';
import * as publicar from './documentos/[tipo]/publicar/route';
import * as pubSite from '../publico/site/route';
import * as pubAgenda from '../publico/agenda/route';

let app: Awaited<ReturnType<typeof makeApp>>;
let chefe: Actor;

beforeAll(async () => {
  app = await makeApp();
  chefe = await app.actor('editor_chefe');
}, 120_000);
afterAll(async () => {
  await app.close();
});
beforeEach(async () => {
  await app.db.delete(schema.agendaEvents);
});

const SEM_FONTE = ['javascript:alert(1)', 'sem-url', 'ftp://arquivo.example/evento'];

const evento = (id: string, inicio: string, fonteUrl = `https://fonte.example/${id}`) =>
  app.db.insert(schema.agendaEvents).values({
    id, titulo: `Evento ${id}`, inicio, fim: inicio, local: 'São Paulo', fonteUrl, moderacao: 'aprovado', moderadoEm: new Date('2026-11-22T12:00:00Z'),
  } as any);

/** Os primeiros da ordem (início, id) são aprovados SEM fonte válida. */
const semFonteNaFrente = async () => {
  for (const [i, url] of SEM_FONTE.entries()) await evento(`sem-${i}`, `2099-01-0${i + 1}`, url);
};

/** Publica a home só com o bloco de agenda e devolve os eventos da prévia e da home pública. */
async function agendaDaHome(limite: number) {
  const conteudo = { blocos: [{ tipo: 'agenda', id: 'agenda', limite }] };
  expect((await call(rascunho.PUT, 'PUT', { params: { tipo: 'home' }, body: { conteudo }, as: chefe })).status).toBe(200);
  const previa = await call(preview.GET, 'GET', { params: { tipo: 'home' }, as: chefe });
  expect(previa.status).toBe(200);
  expect((await call(publicar.POST, 'POST', { params: { tipo: 'home' }, body: {}, as: chefe })).status).toBe(200);
  const publica = await call(pubSite.GET, 'GET', {});
  expect(publica.status).toBe(200);
  return {
    previa: previa.body.data.resolvido[0].eventos as any[],
    publica: publica.body.data.home.blocos[0].eventos as any[],
  };
}

const confere = (eventos: any[], esperados: string[]) => {
  expect(eventos.map((e) => e.id)).toEqual(esperados);
  expect(eventos.filter((e) => e.fontes.length === 0)).toEqual([]);
};

describe('home: bloco de agenda filtra a fonte antes de limitar', () => {
  it('com eventos sem fonte na frente, devolve exatamente o limite quando há válidos de sobra (prévia e home pública)', async () => {
    await semFonteNaFrente();
    await evento('ok-1', '2099-02-01');
    await evento('ok-2', '2099-02-02');
    await evento('ok-3', '2099-02-03');
    const r = await agendaDaHome(2);
    confere(r.publica, ['ok-1', 'ok-2']);
    confere(r.previa, ['ok-1', 'ok-2']);
  });

  it('com menos válidos que o limite, devolve todos os válidos, mesmo intercalados com eventos sem fonte', async () => {
    await semFonteNaFrente();
    await evento('ok-1', '2099-02-01');
    await evento('sem-meio', '2099-02-02', 'sem-url');
    await evento('ok-2', '2099-02-03');
    const r = await agendaDaHome(5);
    confere(r.publica, ['ok-1', 'ok-2']);
    confere(r.previa, ['ok-1', 'ok-2']);
  });

  it('mantém a ordem (início, id)', async () => {
    await evento('sem-0', '2099-01-01', 'sem-url');
    await evento('ok-b', '2099-02-01');
    await evento('ok-c', '2099-03-01');
    await evento('ok-a', '2099-02-01');
    confere((await agendaDaHome(3)).publica, ['ok-a', 'ok-b', 'ok-c']);
  });

  it('sem nenhum evento com fonte válida, o bloco sai vazio', async () => {
    await semFonteNaFrente();
    const r = await agendaDaHome(2);
    confere(r.publica, []);
    confere(r.previa, []);
  });
});

describe('lista pública da agenda', () => {
  it('não tem limite nem total: entrega todos os válidos na ordem e nenhum sem fonte, mesmo com ?limit', async () => {
    await semFonteNaFrente();
    const esperados = Array.from({ length: 12 }, (_, i) => `ok-${String(i + 1).padStart(2, '0')}`);
    for (const [i, id] of esperados.entries()) await evento(id, `2099-02-${String(i + 1).padStart(2, '0')}`);
    const r = await call(pubAgenda.GET, 'GET', { path: '/api/publico/agenda', query: { limit: '2' } });
    expect(r.status).toBe(200);
    expect(Object.keys(r.body)).toEqual(['data']);
    confere(r.body.data, esperados);
  });
});
