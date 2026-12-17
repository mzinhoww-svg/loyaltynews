// LN 2027, Fases 4 e 5: lead único (upsert), consentimento ao patrocinador, exportação só de quem consentiu e acesso Pro grátis
// enquanto a cobrança está desligada. Banco em memória.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { schema } from '@ln/db';
import { makeApp } from './testkit';
import { exportarLeads, registrarLead, temAcessoPro, totaisDoAlvo } from './ln-leads';

let app: Awaited<ReturnType<typeof makeApp>>;
const agora = new Date('2026-12-17T12:00:00Z');
beforeAll(async () => {
  app = await makeApp({});
  await app.deps.db.insert(schema.lnBrands).values({ id: 'b1', slug: 'marca-x', officialName: 'Marca X', status: 'pendente', createdAt: agora, updatedAt: agora } as never);
});
afterAll(async () => app.close());

const base = { nome: 'Ana Exemplo', empresa: 'Empresa Exemplo', cargo: null, telefone: null };

describe('leads', () => {
  it('um registro por origem, alvo e e-mail; repetir soma vezes', async () => {
    const a = await registrarLead(app.deps.db, { origem: 'webinar', alvoId: 'w1', email: 'ana@exemplo.test', consentimento_patrocinador: false, ...base }, agora);
    const b = await registrarLead(app.deps.db, { origem: 'webinar', alvoId: 'w1', email: 'ana@exemplo.test', consentimento_patrocinador: false, ...base }, agora);
    expect(a.novo).toBe(true);
    expect(b.novo).toBe(false);
    expect(b.id).toBe(a.id);
  });

  it('consentimento só vale com patrocinador e guarda o texto com o nome da marca', async () => {
    const sem = await registrarLead(app.deps.db, { origem: 'webinar', alvoId: 'w2', email: 'x@exemplo.test', consentimento_patrocinador: true, ...base }, agora);
    expect(sem.consentiu).toBe(false);
    const com = await registrarLead(app.deps.db, { origem: 'webinar', alvoId: 'w2', email: 'y@exemplo.test', consentimento_patrocinador: true, patrocinadorBrandId: 'b1', ...base }, agora);
    expect(com.consentiu).toBe(true);
    const [r] = await app.deps.db.select().from(schema.lnLeads).where(eq(schema.lnLeads.id, com.id));
    expect(r!.consentimentoTexto).toContain('Marca X');
    expect(r!.consentimentoVersao).toMatch(/pendente-juridico/);
  });

  it('exportação para o patrocinador nunca inclui quem não consentiu e fica registrada', async () => {
    await registrarLead(app.deps.db, { origem: 'webinar', alvoId: 'w3', email: 'nao@exemplo.test', consentimento_patrocinador: false, patrocinadorBrandId: 'b1', ...base }, agora);
    await registrarLead(app.deps.db, { origem: 'webinar', alvoId: 'w3', email: 'sim@exemplo.test', consentimento_patrocinador: true, patrocinadorBrandId: 'b1', ...base }, agora);
    const p = await exportarLeads(app.deps.db, { origem: 'webinar', alvoId: 'w3', atorId: 'u1', paraPatrocinador: true }, agora);
    expect(p.quantidade).toBe(1);
    expect(p.csv).toContain('sim@exemplo.test');
    expect(p.csv).not.toContain('nao@exemplo.test');
    const interno = await exportarLeads(app.deps.db, { origem: 'webinar', alvoId: 'w3', atorId: 'u1', paraPatrocinador: false }, agora);
    expect(interno.quantidade).toBe(2);
    const reg = await app.deps.db.select().from(schema.lnLeadExportacoes).where(eq(schema.lnLeadExportacoes.alvoId, 'w3'));
    expect(reg.map((r) => [r.paraPatrocinador, r.quantidade]).sort()).toEqual([[false, 2], [true, 1]]);
    expect(await totaisDoAlvo(app.deps.db, 'webinar', 'w3')).toEqual({ total: 2, comConsentimento: 1 });
  });

  it('CSV neutraliza fórmula', async () => {
    await registrarLead(app.deps.db, { origem: 'pro_interesse', email: 'f@exemplo.test', consentimento_patrocinador: false, ...base, nome: '=HYPERLINK("x")' }, agora);
    const e = await exportarLeads(app.deps.db, { origem: 'pro_interesse', alvoId: '', atorId: 'u1', paraPatrocinador: false }, agora);
    expect(e.csv).toContain(`"'=HYPERLINK(""x"")"`);
  });
});

describe('acesso Pro', () => {
  it('grátis para qualquer leitor com a cobrança desligada; com ela, só assinatura ativa', async () => {
    const l = { id: 'l1', email: 'pro@exemplo.test', excluidoEm: null } as never;
    expect(await temAcessoPro(app.deps.db, null, agora, false)).toBe(false);
    expect(await temAcessoPro(app.deps.db, l, agora, false)).toBe(true);
    expect(await temAcessoPro(app.deps.db, l, agora, true)).toBe(false);
    await app.deps.db.insert(schema.lnAssinaturas).values({ id: 'a1', email: 'pro@exemplo.test', plano: 'pro', inicio: new Date('2026-12-01T00:00:00Z'), status: 'ativa', concedidaPor: 'u1', criadoEm: agora, atualizadoEm: agora });
    expect(await temAcessoPro(app.deps.db, l, agora, true)).toBe(true);
    await app.deps.db.update(schema.lnAssinaturas).set({ status: 'suspensa' }).where(eq(schema.lnAssinaturas.id, 'a1'));
    expect(await temAcessoPro(app.deps.db, l, agora, true)).toBe(false);
  });
});
