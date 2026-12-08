// Inscrição na The Loyal (DP-132): grava e-mail com consentimento, nada é enviado; resposta igual para quem já está inscrito; honeypot;
// descadastro apaga; desligada (portalFormularios off) responde 404.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { schema } from '@ln/db';
import { call, makeApp } from '../../_lib/testkit';
import * as inscrever from './route';
import * as cancelar from './cancelar/route';

const ligada = { v: true };
vi.mock('../../../../lib/portal-formularios', () => ({ formulariosAtivos: () => ligada.v }));

let app: Awaited<ReturnType<typeof makeApp>>;
beforeAll(async () => { app = await makeApp(); });
afterAll(async () => app.close());

const I = '/api/publico/the-loyal';
const C = '/api/publico/the-loyal/cancelar';

describe('POST /api/publico/the-loyal', () => {
  it('exige consentimento e e-mail válido; grava normalizado; repetir renova sem duplicar; honeypot descarta', async () => {
    expect((await call(inscrever.POST, 'POST', { path: I, as: null, body: { email: 'x@example.org' } })).status).toBe(400);
    expect((await call(inscrever.POST, 'POST', { path: I, as: null, body: { email: 'nao-e-email', consentimento: true } })).status).toBe(400);
    const a = await call(inscrever.POST, 'POST', { path: I, as: null, body: { email: ' Leitora@Example.org ', nome: 'Ana', consentimento: true } });
    expect(a.status).toBe(202);
    expect(a.body).toEqual({ status: 'recebido' });
    const b = await call(inscrever.POST, 'POST', { path: I, as: null, body: { email: 'leitora@example.org', consentimento: true } });
    expect(b.body).toEqual(a.body);
    await call(inscrever.POST, 'POST', { path: I, as: null, body: { email: 'robo@example.org', consentimento: true, site: 'x' } });
    const rows = await app.db.select().from(schema.newsletterSubscribers);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ email: 'leitora@example.org', nome: null, status: 'aguardando_confirmacao', consentimentoVersao: 'the-loyal-v1-2026-12-08' });
  });

  it('descadastro apaga e responde igual mesmo para e-mail desconhecido', async () => {
    expect((await call(cancelar.POST, 'POST', { path: C, as: null, body: { email: 'ninguem@example.org' } })).status).toBe(202);
    expect((await call(cancelar.POST, 'POST', { path: C, as: null, body: { email: 'LEITORA@example.org' } })).status).toBe(202);
    expect(await app.db.select().from(schema.newsletterSubscribers)).toHaveLength(0);
  });

  it('com os formulários desligados as duas rotas respondem 404', async () => {
    ligada.v = false;
    expect((await call(inscrever.POST, 'POST', { path: I, as: null, body: { email: 'a@example.org', consentimento: true } })).status).toBe(404);
    expect((await call(cancelar.POST, 'POST', { path: C, as: null, body: { email: 'a@example.org' } })).status).toBe(404);
    ligada.v = true;
  });
});
