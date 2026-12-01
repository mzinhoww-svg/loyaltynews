// Exclusão de contato e ids não reaproveitados, ponta a ponta pelas rotas reais no banco de teste. Pessoas fictícias (@example.invalid).
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { schema } from '@ln/db';
import { call, makeApp } from '../_lib/testkit';
import { dispatchCommercial as d } from '../_lib/commercial';

vi.mock('../../../lib/portal-formularios', () => ({ formulariosAtivos: () => true }));

const SALT_ANTES = process.env.LN_LEAD_AUDIT_SALT;
let app: Awaited<ReturnType<typeof makeApp>>;
let comercial: Awaited<ReturnType<typeof app.actor>>;
let admin: Awaited<ReturnType<typeof app.actor>>;
let editor: Awaited<ReturnType<typeof app.actor>>;
let conta = '';

const P = (p: string) => `/api/commercial${p}`;
beforeAll(async () => {
  process.env.LN_LEAD_AUDIT_SALT = 'sal-de-teste-da-rota-32-caracteres';
  app = await makeApp();
  comercial = await app.actor('comercial'); admin = await app.actor('admin'); editor = await app.actor('editor');
  const r = await call(d, 'POST', { path: P('/studio/accounts'), body: { name: 'Conta MOCK de exclusão' }, as: comercial });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  conta = r.body.id as string;
}, 120_000);
afterAll(async () => {
  if (SALT_ANTES === undefined) delete process.env.LN_LEAD_AUDIT_SALT; else process.env.LN_LEAD_AUDIT_SALT = SALT_ANTES;
  await app.close();
});

const contato = async (email: string) => {
  const r = await call(d, 'POST', { path: P('/studio/accounts/contacts'), body: { accountId: conta, name: 'Pessoa Fictícia', email, basis: 'legitimo_interesse' }, as: comercial });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.id as string;
};
const apagar = (id: string, as?: typeof comercial) => call(d, 'DELETE', { path: P(`/studio/accounts/contacts/${id}`), params: { contactId: id }, ...(as ? { as } : {}) });
const existe = (id: string) => app.db.$count(schema.crmContacts, eq(schema.crmContacts.id, id));

describe('DELETE /api/commercial/studio/accounts/contacts/:id', () => {
  it('sem sessão 401, editor 403, só senha 403 MFA_REQUIRED; o contato continua', async () => {
    const id = await contato('fica@example.invalid');
    expect((await apagar(id)).status).toBe(401);
    expect((await apagar(id, editor)).status).toBe(403);
    const semMfa = await apagar(id, await app.passwordOnly('comercial'));
    expect([semMfa.status, semMfa.body.error.code]).toEqual([403, 'MFA_REQUIRED']);
    expect(await existe(id)).toBe(1);
  });

  it('comercial apaga: 204, some do banco; a conta e o outro contato ficam; repetir dá 404', async () => {
    const outro = await contato('outro@example.invalid');
    const alvo = await contato('alvo@example.invalid');
    expect((await apagar(alvo, comercial)).status).toBe(204);
    expect(await existe(alvo)).toBe(0);
    expect(await existe(outro)).toBe(1);
    expect(await app.db.$count(schema.crmAccounts, eq(schema.crmAccounts.id, conta))).toBe(1);
    expect((await apagar(alvo, comercial)).status).toBe(404);
  });

  it('o contato criado depois não herda o id do apagado, e o id antigo não alcança o novo', async () => {
    const apagado = await contato('antes@example.invalid');
    expect((await apagar(apagado, admin)).status).toBe(204);
    const novo = await contato('depois@example.invalid');
    expect(novo).not.toBe(apagado);
    expect((await apagar(apagado, admin)).status).toBe(404);
    expect(await existe(novo)).toBe(1);
  });

  it('a auditoria registra quem apagou, sem id nem dado do contato', async () => {
    const id = await contato('auditado@example.invalid');
    expect((await apagar(id, comercial)).status).toBe(204);
    const linhas = (await app.db.select().from(schema.auditLog)).filter((l) => l.action === 'comercial.accounts.contacts' && (l.detalhe as { status?: number } | null)?.status === 204);
    expect(linhas.length).toBeGreaterThan(0);
    expect(linhas.at(-1)).toMatchObject({ actorRole: expect.any(String) });
    expect(JSON.stringify(linhas)).not.toContain(id);
    expect(JSON.stringify(linhas)).not.toContain('@example.invalid');
  });
});

describe('exclusão de contato e a trilha são uma coisa só', () => {
  /** Faz o banco recusar a gravação de UMA ação na auditoria, só durante o teste. */
  async function comAuditoriaFalhando(acao: string, fn: () => Promise<void>) {
    await app.db.execute(sql.raw(`CREATE FUNCTION ln_teste_falha_auditoria() RETURNS trigger AS $$ BEGIN IF NEW.action = '${acao}' THEN RAISE EXCEPTION 'falha de teste'; END IF; RETURN NEW; END $$ LANGUAGE plpgsql`));
    await app.db.execute(sql.raw('CREATE TRIGGER ln_teste_falha BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION ln_teste_falha_auditoria()'));
    try { await fn(); } finally {
      await app.db.execute(sql.raw('DROP TRIGGER ln_teste_falha ON audit_log'));
      await app.db.execute(sql.raw('DROP FUNCTION ln_teste_falha_auditoria()'));
    }
  }
  const trilhas = async () => (await app.db.select().from(schema.auditLog)).filter((l) => l.action === 'comercial.contato.excluido');

  it('se a trilha da exclusão não grava, o contato NÃO é apagado', async () => {
    const id = await contato('sem-trilha@example.invalid');
    const antes = (await trilhas()).length;
    await comAuditoriaFalhando('comercial.contato.excluido', async () => {
      expect((await apagar(id, comercial)).status).toBe(500);
    });
    expect(await existe(id)).toBe(1);
    expect((await trilhas()).length).toBe(antes);
  });

  it('se a auditoria genérica da rota falha depois, a trilha de quem apagou já está gravada', async () => {
    const id = await contato('auditoria-rota@example.invalid');
    const antes = (await trilhas()).length;
    await comAuditoriaFalhando('comercial.accounts.contacts', async () => {
      expect((await apagar(id, comercial)).status).toBe(500); // a resposta não confirma; repetir dá 404
    });
    expect(await existe(id)).toBe(0);
    const depois = await trilhas();
    expect(depois.length).toBe(antes + 1);
    expect(depois.at(-1)).toMatchObject({ actorRole: 'comercial', resource: 'comercial', resourceId: null });
    expect(JSON.stringify(depois)).not.toContain(id);
    expect(JSON.stringify(depois)).not.toContain('@example.invalid');
    expect((await apagar(id, comercial)).status).toBe(404);
  });
});

describe('lead: id não reaproveitado', () => {
  it('depois de apagar o último lead, o novo tem outro id e o DELETE antigo não o alcança', async () => {
    const criar = async (email: string) => {
      const r = await call(d, 'POST', { path: P('/leads'), body: { nome: 'Pessoa Fictícia', empresa: 'Empresa Fictícia', email, formatosInteresse: [], objetivo: 'MOCK', optInNewsletter: false } });
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      return r.body.id as string;
    };
    const del = (id: string) => call(d, 'DELETE', { path: P(`/studio/leads/${id}`), params: { leadId: id }, as: comercial });
    const apagado = await criar('lead-antes@example.invalid');
    expect((await del(apagado)).status).toBe(204);
    const novo = await criar('lead-depois@example.invalid');
    expect(novo).not.toBe(apagado);
    expect((await del(apagado)).status).toBe(404);
    expect(await app.db.$count(schema.crmLeads, eq(schema.crmLeads.id, novo))).toBe(1);
  });
});
