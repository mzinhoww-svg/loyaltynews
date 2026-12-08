// Alertas do Market Data: grava o pedido (e-mail, par, limiar) com consentimento, nada é enviado; resposta igual para repetido; honeypot;
// par inválido = 400; cancelar apaga todos do e-mail; desligada (portalFormularios off) responde 404.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { schema } from '@ln/db';
import { call, makeApp } from '../../_lib/testkit';
import * as criar from './route';
import * as cancelar from './cancelar/route';

const ligada = { v: true };
vi.mock('../../../../lib/portal-formularios', () => ({ formulariosAtivos: () => ligada.v }));

let app: Awaited<ReturnType<typeof makeApp>>;
beforeAll(async () => { app = await makeApp(); });
afterAll(async () => app.close());

const A = '/api/publico/alertas';
const C = '/api/publico/alertas/cancelar';
const post = (body: unknown) => call(criar.POST, 'POST', { path: A, as: null, body });

describe('POST /api/publico/alertas', () => {
  it('exige consentimento; grava par e limiar; repetir atualiza sem duplicar; "todos" vira qualquer par; honeypot descarta', async () => {
    expect((await post({ email: 'x@example.org', par: 'livelo-smiles' })).status).toBe(400);
    expect((await post({ email: 'x@example.org', par: 'x; drop', consentimento: true })).status).toBe(400);
    const a = await post({ email: ' Leitora@Example.org ', par: 'livelo-smiles', minimo: 80, consentimento: true });
    expect(a.status).toBe(202);
    expect(a.body).toEqual({ status: 'recebido' });
    await post({ email: 'leitora@example.org', par: 'livelo-smiles', minimo: 100, consentimento: true });
    await post({ email: 'leitora@example.org', par: 'todos', consentimento: true });
    await post({ email: 'robo@example.org', par: 'livelo-smiles', consentimento: true, site: 'x' });
    const rows = await app.db.select().from(schema.marketAlerts);
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.pairKey === 'transfer_bonus|livelo|smiles')).toMatchObject({ email: 'leitora@example.org', minBonus: 100, status: 'aguardando_confirmacao' });
    expect(rows.find((r) => r.pairKey === '*')).toMatchObject({ minBonus: null });
  });

  it('cancelar apaga todos os alertas do e-mail e responde igual para desconhecido', async () => {
    expect((await call(cancelar.POST, 'POST', { path: C, as: null, body: { email: 'ninguem@example.org' } })).status).toBe(202);
    expect((await call(cancelar.POST, 'POST', { path: C, as: null, body: { email: 'LEITORA@example.org' } })).status).toBe(202);
    expect(await app.db.select().from(schema.marketAlerts)).toHaveLength(0);
  });

  it('com os formulários desligados as duas rotas respondem 404', async () => {
    ligada.v = false;
    expect((await post({ email: 'a@example.org', consentimento: true })).status).toBe(404);
    expect((await call(cancelar.POST, 'POST', { path: C, as: null, body: { email: 'a@example.org' } })).status).toBe(404);
    ligada.v = true;
  });
});
