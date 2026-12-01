// Mídia kit, "Eventos futuros": conta só o evento que a agenda pública mostraria (aprovado E com fonte válida). Dados fictícios.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { call, makeApp } from '../_lib/testkit';
import { dispatchCommercial as d } from '../_lib/commercial';
import * as agendaPublica from '../publico/agenda/route';

let app: Awaited<ReturnType<typeof makeApp>>;
beforeAll(async () => { app = await makeApp(); }, 120_000);
afterAll(async () => { await app.close(); });

const evento = (id: string, fonteUrl: string) =>
  app.db.insert(schema.agendaEvents).values({ id, titulo: `Evento ${id}`, inicio: '2027-02-01', fim: '2027-02-02', local: 'SP', fonteUrl, moderacao: 'aprovado' } as never);
const metrica = async () => {
  const r = await call(d, 'GET', { path: '/api/commercial/mediakit' });
  expect(r.status).toBe(200);
  const m = (r.body.blocks.cobertura.metrics as { record: { metric: string; value: number | null; status: string } }[]).find((x) => x.record.metric === 'upcoming_events');
  return m!.record;
};
const naAgendaPublica = async () => ((await call(agendaPublica.GET, 'GET', {})).body as { data: { id: string }[] }).data.map((e) => e.id);

describe('mídia kit: eventos futuros exigem a mesma fonte da agenda pública', () => {
  it('só eventos sem fonte válida: nenhum elegível, a métrica continua indisponível', async () => {
    await evento('sem-fonte', '');
    await evento('fonte-ftp', 'ftp://example.org/arquivo');
    await evento('fonte-script', 'javascript:alert(1)');
    await evento('fonte-texto', 'site oficial do evento');
    expect(await metrica()).toMatchObject({ status: 'unavailable', value: null });
    expect(await naAgendaPublica()).toEqual([]);
  });

  it('um com fonte e os sem fonte ao lado: conta 1, o mesmo que a agenda pública mostra', async () => {
    await evento('com-fonte', 'https://example.org/evento');
    expect(await metrica()).toMatchObject({ status: 'available', value: 1 });
    expect(await naAgendaPublica()).toEqual(['com-fonte']);
  });
});
