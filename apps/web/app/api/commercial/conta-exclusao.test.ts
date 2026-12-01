// Exclusão de conta de anunciante, ponta a ponta pelas rotas reais no banco de teste. Dados fictícios (@example.invalid).
import { eq, getTableName, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { ACCOUNT_LINKS, type AccountLink } from '@ln/commercial';
import { call, makeApp, type Actor } from '../_lib/testkit';
import { dispatchCommercial as d } from '../_lib/commercial';

const C = '/api/commercial/studio/accounts';
const ID_FALSO = '00000000-0000-4000-8000-000000000000';
let app: Awaited<ReturnType<typeof makeApp>>;
let comercial: Actor, admin: Actor;
let n = 0;

beforeAll(async () => {
  app = await makeApp();
  comercial = await app.actor('comercial'); admin = await app.actor('admin');
}, 180_000);
afterAll(async () => { await app.close(); });

const criar = async (nome = `Anunciante MOCK ${++n}`) => {
  const r = await call(d, 'POST', { path: C, body: { name: nome }, as: comercial });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.id as string;
};
const apagar = (id: string, as?: Actor) => call(d, 'DELETE', { path: `${C}/${id}`, ...(as ? { as } : {}) });
const existe = (id: string) => app.db.$count(schema.crmAccounts, eq(schema.crmAccounts.id, id));
const lista = async () => ((await call(d, 'GET', { path: C, query: { limit: '100' }, as: comercial })).body as { data: { id: string }[] }).data.map((a) => a.id);
const trilhas = async () => (await app.db.select().from(schema.auditLog)).filter((l) => l.action === 'comercial.conta.excluida');

describe('DELETE /api/commercial/studio/accounts/:id', () => {
  it('sem sessão 401; leitor, editor, revisor e editor-chefe 403; só senha 403 MFA_REQUIRED; a conta continua', async () => {
    const id = await criar();
    expect((await apagar(id)).status).toBe(401);
    for (const papel of ['leitor', 'editor', 'revisor', 'editor_chefe'] as const) {
      const r = await apagar(id, await app.actor(papel));
      expect([papel, r.status, r.body.error.code]).toEqual([papel, 403, 'FORBIDDEN']);
    }
    for (const papel of ['comercial', 'admin'] as const) {
      const r = await apagar(id, await app.passwordOnly(papel));
      expect([papel, r.status, r.body.error.code]).toEqual([papel, 403, 'MFA_REQUIRED']);
    }
    expect(await existe(id)).toBe(1);
  });

  it('comercial e admin apagam conta sem vínculo: 204 sem corpo, some do banco e da lista; repetir dá 404; a outra conta fica', async () => {
    const fica = await criar();
    for (const ator of [comercial, admin]) {
      const alvo = await criar();
      expect(await lista()).toContain(alvo);
      const r = await apagar(alvo, ator);
      expect([r.status, r.body]).toEqual([204, null]);
      expect(await existe(alvo)).toBe(0);
      expect(await lista()).not.toContain(alvo);
      const de_novo = await apagar(alvo, ator);
      expect([de_novo.status, de_novo.body.error.code]).toEqual([404, 'NOT_FOUND']);
    }
    expect(await existe(fica)).toBe(1);
  });

  it('id inexistente: 404 JSON com código NOT_FOUND, sem trilha', async () => {
    const antes = (await trilhas()).length;
    const r = await apagar(ID_FALSO, comercial);
    expect([r.status, r.body.error.code]).toEqual([404, 'NOT_FOUND']);
    expect(r.headers.get('content-type')).toContain('application/json');
    expect((await trilhas()).length).toBe(antes);
  });

  it('o corpo não troca o alvo: vale o id do endereço', async () => {
    const alvo = await criar();
    const outra = await criar();
    expect((await call(d, 'DELETE', { path: `${C}/${alvo}`, body: { accountId: outra }, as: comercial })).status).toBe(204);
    expect([await existe(alvo), await existe(outra)]).toEqual([0, 1]);
  });

  it('a conta criada depois não herda o id da apagada, e o id antigo não alcança a nova', async () => {
    const apagada = await criar();
    expect((await apagar(apagada, comercial)).status).toBe(204);
    const nova = await criar();
    expect(nova).not.toBe(apagada);
    expect((await apagar(apagada, comercial)).status).toBe(404);
    expect(await existe(nova)).toBe(1);
  });
});

describe('conta com vínculo: 409 e nada é apagado em cascata', () => {
  const quando = new Date('2026-11-20T12:00:00Z');
  const periodo = { inicio: '2027-01-01', fim: '2027-01-31' };
  const campanha = (id: string, contaId: string) => ({ id, nome: 'Campanha MOCK', contaId, formatoId: 'banners--banner-rodape', slotId: 'FOOTER', ...periodo });
  /** Um vínculo de cada tipo, gravado direto, para provar que CADA um sozinho segura a conta. */
  const VINCULOS: Record<AccountLink, (contaId: string) => Promise<unknown>> = {
    contacts: (contaId) => app.db.insert(schema.crmContacts).values({ id: 'v-ctt', contaId, nome: 'Pessoa Fictícia', email: 'v@example.invalid', baseLegal: 'legitimo_interesse', consentimentoEm: quando }),
    leads: (contaId) => app.db.insert(schema.crmLeads).values({ id: 'v-lead', contaId, nome: 'Pessoa Fictícia', empresa: 'Empresa MOCK', email: 'l@example.invalid', objetivo: 'MOCK', consentimentoEm: quando }),
    opportunities: (contaId) => app.db.insert(schema.crmOpportunities).values({ id: 'v-opp', contaId, titulo: 'Proposta MOCK' }),
    campaigns: (contaId) => app.db.insert(schema.campaigns).values({ ...campanha('v-cmp', contaId), status: 'cancelled' }),
    reservations: (contaId) => app.db.insert(schema.adReservations).values({ id: 'v-res', slotId: 'FOOTER', contaId, ...periodo, status: 'cancelled' }),
    takeovers: (contaId) => app.db.insert(schema.adTakeovers).values({ id: 'v-tko', dia: '2027-03-01', contaId }),
  };

  it('a lista de vínculos cobre todas as chaves estrangeiras do banco que apontam para a conta', async () => {
    const r = await app.db.execute(sql`select conrelid::regclass::text as tabela from pg_constraint where contype = 'f' and confrelid = 'crm_accounts'::regclass`);
    const linhas = (Array.isArray(r) ? r : (r as unknown as { rows: unknown[] }).rows) as { tabela: string }[];
    expect(linhas.map((l) => l.tabela.replace(/^public\./, '')).sort()).toEqual(ACCOUNT_LINKS.map((l) => getTableName(l.table)).sort());
  });

  it.each(ACCOUNT_LINKS.map((l) => [l.kind, l.table] as const))('%s: 409 ACCOUNT_HAS_LINKS; a conta e o vínculo ficam, sem trilha de exclusão', async (kind, table) => {
    const conta = await criar();
    await VINCULOS[kind](conta);
    const antes = (await trilhas()).length;
    const linhas = await app.db.$count(table);
    const r = await apagar(conta, comercial);
    expect([r.status, r.body.error.code, r.body.error.details], JSON.stringify(r.body)).toEqual([409, 'ACCOUNT_HAS_LINKS', { links: { [kind]: 1 } }]);
    expect(JSON.stringify(r.body)).not.toMatch(/v-|example\.invalid|MOCK|Fictícia/);
    expect(await existe(conta)).toBe(1);
    expect(await app.db.$count(table)).toBe(linhas);
    expect((await trilhas()).length).toBe(antes);
  });

  it('pelas rotas: com contato dá 409; apagado o contato, a conta sai', async () => {
    const conta = await criar();
    const k = await call(d, 'POST', { path: `${C}/contacts`, body: { accountId: conta, name: 'Pessoa Fictícia', email: 'rota@example.invalid', basis: 'legitimo_interesse' }, as: comercial });
    expect(k.status, JSON.stringify(k.body)).toBe(201);
    expect((await apagar(conta, comercial)).status).toBe(409);
    expect((await call(d, 'DELETE', { path: `${C}/contacts/${k.body.id}`, as: comercial })).status).toBe(204);
    expect((await apagar(conta, comercial)).status).toBe(204);
  });

  it('pelas rotas: campanha e reserva criadas no Studio seguram a conta', async () => {
    const conta = await criar();
    const P = '/api/commercial/studio';
    const camp = await call(d, 'POST', { path: `${P}/campaigns`, body: { name: 'Campanha MOCK das rotas', accountId: conta, formatId: 'banners--banner-rodape', positionId: 'FOOTER', startDate: '2028-01-01', endDate: '2028-02-15' }, as: comercial });
    expect(camp.status, JSON.stringify(camp.body)).toBe(201);
    const res = await call(d, 'POST', { path: `${P}/reservations`, body: { positionId: 'FOOTER', accountId: conta, campaignId: camp.body.id, startDate: '2028-01-01', endDate: '2028-01-31' }, as: comercial });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const r = await apagar(conta, comercial);
    expect([r.status, r.body.error.details]).toEqual([409, { links: { campaigns: 1, reservations: 1 } }]);
    expect(await existe(conta)).toBe(1);
  });
});

describe('exclusão de conta e a trilha são uma coisa só', () => {
  /** Faz o banco recusar a gravação de UMA ação na auditoria, só durante o teste. */
  async function comAuditoriaFalhando(acao: string, fn: () => Promise<void>) {
    await app.db.execute(sql.raw(`CREATE FUNCTION ln_teste_falha_auditoria() RETURNS trigger AS $$ BEGIN IF NEW.action = '${acao}' THEN RAISE EXCEPTION 'falha de teste'; END IF; RETURN NEW; END $$ LANGUAGE plpgsql`));
    await app.db.execute(sql.raw('CREATE TRIGGER ln_teste_falha BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION ln_teste_falha_auditoria()'));
    try { await fn(); } finally {
      await app.db.execute(sql.raw('DROP TRIGGER ln_teste_falha ON audit_log'));
      await app.db.execute(sql.raw('DROP FUNCTION ln_teste_falha_auditoria()'));
    }
  }

  it('registra quem, quando e o id da conta, sem o nome', async () => {
    const conta = await criar('Anunciante MOCK com nome que não vai à trilha');
    expect((await apagar(conta, comercial)).status).toBe(204);
    const t = (await trilhas()).filter((l) => l.resourceId === conta);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ actorId: comercial.id, actorRole: 'comercial', resource: 'comercial', at: app.clock.now });
    expect(JSON.stringify(t)).not.toContain('não vai à trilha');
  });

  it('se a trilha não grava, a conta NÃO é apagada', async () => {
    const conta = await criar();
    const antes = (await trilhas()).length;
    await comAuditoriaFalhando('comercial.conta.excluida', async () => {
      expect((await apagar(conta, comercial)).status).toBe(500);
    });
    expect(await existe(conta)).toBe(1);
    expect((await trilhas()).length).toBe(antes);
    expect((await apagar(conta, comercial)).status).toBe(204); // sem a falha, a mesma chamada apaga
  });

  it('se a auditoria genérica da rota falha depois, a trilha de quem apagou já está gravada', async () => {
    const conta = await criar();
    await comAuditoriaFalhando('comercial.studio.accounts', async () => {
      expect((await apagar(conta, comercial)).status).toBe(500); // a resposta não confirma; repetir dá 404
    });
    expect(await existe(conta)).toBe(0);
    expect((await trilhas()).filter((l) => l.resourceId === conta)).toHaveLength(1);
    expect((await apagar(conta, comercial)).status).toBe(404);
  });
});
