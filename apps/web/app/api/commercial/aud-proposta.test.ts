/**
 * Prova independente (auditoria fase 01, 29/11/2026) do item SEM EVIDENCIAS P43 (formulario comercial/proposta).
 * Banco PGlite em memoria; chama a rota real com o MESMO corpo que o formulario envia. Nada em producao.
 */
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { schema } from '@ln/db';
import { call, makeApp } from '../_lib/testkit';
import { dispatchCommercial as d } from '../_lib/commercial';
import { corpoDaProposta, OBJETIVOS, ROTA_PROPOSTA, type PropostaValores } from '../../(portal)/_proposta/proposta';

const estado = vi.hoisted(() => ({ ligada: true }));
vi.mock('../../../lib/portal-formularios', () => ({ formulariosAtivos: () => estado.ligada }));

let app: Awaited<ReturnType<typeof makeApp>>;

const v = (over: Partial<PropostaValores> = {}): PropostaValores => ({
  nome: 'Ana Souza', empresa: 'Programa Alfa', email: 'Ana@Alfa.example', whatsapp: '', objetivo: OBJETIVOS[1], mensagem: '', optInNewsletter: false, ...over,
});
const enviar = (body: unknown) => call(d, 'POST', { path: ROTA_PROPOSTA, body });

beforeAll(async () => {
  app = await makeApp();
}, 120_000);
afterAll(async () => {
  await app.close();
});
beforeEach(() => {
  estado.ligada = true;
});

describe('P43 - formulario comercial (proposta)', () => {
  it('flag ligada: o corpo real do formulario cria o lead no CRM, com consentimento e classe pessoal', async () => {
    const r = await enviar(corpoDaProposta(v()));
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(Object.keys(r.body).sort()).toEqual(['consentimentoEm', 'id', 'status']);
    expect(r.body).toMatchObject({ status: 'novo', consentimentoEm: app.clock.now.toISOString() });

    const [row] = await app.db.select().from(schema.crmLeads).where(eq(schema.crmLeads.id, r.body.id));
    expect(row).toMatchObject({
      nome: 'Ana Souza', empresa: 'Programa Alfa', email: 'ana@alfa.example', whatsapp: null, objetivo: OBJETIVOS[1], optInNewsletter: false,
      classeDeDado: 'personal', status: 'novo',
    });
    expect(row!.formatoIds).toEqual([]);
    expect(row!.mensagem).toBeNull();
    expect(row!.consentimentoEm.getTime()).toBe(app.clock.now.getTime());
  }, 60_000);

  it('validacao estrita: campo a mais e e-mail invalido 400; formato desconhecido 422', async () => {
    expect((await enviar({ ...corpoDaProposta(v()), site: 'x' })).status).toBe(400);
    expect((await enviar({ ...corpoDaProposta(v()), email: 'invalido' })).status).toBe(400);
    const unk = await enviar({ ...corpoDaProposta(v()), formatosInteresse: ['nao-existe'] });
    expect(unk.status).toBe(422);
    expect(unk.body.error.code).toBe('UNKNOWN_FORMAT');
  }, 60_000);

  it('flag desligada: 404 antes de ler o corpo, sem gravar lead nem tentativa', async () => {
    estado.ligada = false;
    const antesLeads = await app.db.$count(schema.crmLeads);
    const antesTentativas = await app.db.$count(schema.authAttempt);
    const r = await enviar(corpoDaProposta(v({ email: 'closed@example.org' })));
    expect(r.status).toBe(404);
    expect(r.body.error).toMatchObject({ code: 'NOT_FOUND' });
    expect((await enviar({ email: 'nao-e-email' })).status).toBe(404);
    expect(await app.db.$count(schema.crmLeads)).toBe(antesLeads);
    expect(await app.db.$count(schema.authAttempt)).toBe(antesTentativas);
  }, 60_000);
});
