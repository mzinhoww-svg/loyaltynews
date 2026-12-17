/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON das respostas */
// LN 2027, Fase 5 (flag lnPro): diretório de fornecedores. Só publicados no site, filtro por solução, ordem alfabética que o destaque
// pago não muda (só acende o selo), pedido de apresentação como lead 'fornecedor' e exportação para o fornecedor só de quem consentiu.
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { call, makeApp, type Actor } from './testkit';
import { ROTULO_SOLUCAO, SOLUCOES_FORNECEDOR, logoDaMarca } from './ln-fornecedores';
import * as lista from '../studio/fornecedores/route';
import * as item from '../studio/fornecedores/[id]/route';
import * as transicao from '../studio/fornecedores/[id]/transicao/route';
import * as pedidos from '../studio/fornecedores/[id]/pedidos/route';
import * as leads from '../studio/fornecedores/[id]/leads/route';
import * as publicos from '../publico/fornecedores/route';
import * as publico from '../publico/fornecedores/[slug]/route';
import * as apresentacao from '../publico/fornecedores/[slug]/apresentacao/route';

let app: Awaited<ReturnType<typeof makeApp>>;
let chefe: Actor, comercial: Actor, redator: Actor, leitor: Actor;
const agora = new Date('2026-12-17T12:00:00Z');

beforeAll(async () => {
  app = await makeApp({ lnPro: true });
  [chefe, comercial, redator, leitor] = await Promise.all([app.actor('editor_chefe'), app.actor('comercial'), app.actor('editor'), app.actor('leitor')]);
  const marca = (id: string, slug: string, nome: string, extra: Record<string, unknown> = {}) =>
    ({ id, slug, officialName: nome, status: 'pendente', createdAt: agora, updatedAt: agora, ...extra }) as never;
  await app.db.insert(schema.lnBrands).values([
    marca('b-zeta', 'zeta-pontos', 'Zeta Pontos'),
    marca('b-alfa', 'alfa-loyalty', 'Alfa Loyalty', { status: 'aprovado', logoPath: '/brands/alfa-loyalty/logo.svg', logoOriginUrl: 'https://alfa.example/imprensa', downloadedAt: '2026-12-01' }),
    marca('b-meio', 'meio-dados', 'Meio Dados'),
    marca('b-rasc', 'rascunho-sa', 'Rascunho S.A.'),
  ]);
}, 180_000);
afterAll(async () => app.close());

const criar = (body: unknown, as: Actor = comercial) => call(lista.POST, 'POST', { body, as });
const transitar = (id: string, para: string, as: Actor = chefe) => call(transicao.POST, 'POST', { body: { para }, as, params: { id } });
const editar = (id: string, body: unknown, as: Actor = chefe) => call(item.PATCH, 'PATCH', { body, as, params: { id } });
const listaPublica = async (solucao?: string) => call(publicos.GET, 'GET', { path: '/api/publico/fornecedores', query: solucao ? { solucao } : {} });
const pedir = (slug: string, body: unknown, ip = '10.9.1.1') => call(apresentacao.POST, 'POST', { path: `/api/publico/fornecedores/${slug}/apresentacao`, params: { slug }, body, ip });
const ids: Record<string, string> = {};

describe('lista de soluções', () => {
  it('é fechada, com rótulo em português para cada uma', () => {
    expect(SOLUCOES_FORNECEDOR).toEqual(['plataforma_fidelidade', 'gestao_de_pontos', 'marketplace_de_resgate', 'cashback', 'dados_e_analytics', 'crm_e_engajamento', 'consultoria', 'agencia', 'gift_cards', 'pagamentos']);
    for (const s of SOLUCOES_FORNECEDOR) expect(ROTULO_SOLUCAO[s]).toMatch(/^[A-ZÁ]/);
  });
  it('logo: arquivo aprovado da marca; sem aprovação e sem arquivo versionado, null', () => {
    expect(logoDaMarca({ slug: 'x', status: 'aprovado', logoPath: '/brands/x/logo.svg' })).toBe('/brands/x/logo.svg');
    expect(logoDaMarca({ slug: 'marca-sem-arquivo', status: 'pendente', logoPath: '/brands/marca-sem-arquivo/logo.svg' })).toBeNull();
  });
});

describe('Studio: cadastro, papéis e publicação', () => {
  it('comercial cadastra ligado a marca existente; leitor não cria; marca inexistente e solução fora da lista são recusadas', async () => {
    const base = { descricao: 'Plataforma completa de fidelidade para varejo e bancos.', solucoes: ['cashback', 'plataforma_fidelidade'] };
    const z = await criar({ ...base, brandId: 'b-zeta', slug: 'zeta', cases: [{ titulo: 'Case Varejo', resumo: 'Programa de pontos de uma rede.', url: 'https://zeta.example/case' }], site: 'https://zeta.example' });
    expect(z.status).toBe(201);
    ids.zeta = z.body.data.id;
    const a = await criar({ ...base, brandId: 'b-alfa', slug: 'alfa', solucoes: ['dados_e_analytics'] }, redator);
    expect(a.status).toBe(201);
    ids.alfa = a.body.data.id;
    const m = await criar({ ...base, brandId: 'b-meio', slug: 'meio', solucoes: ['cashback'], destaquePago: true });
    expect(m.status).toBe(201);
    ids.meio = m.body.data.id;
    const r = await criar({ ...base, brandId: 'b-rasc', slug: 'rascunho' });
    ids.rasc = r.body.data.id;
    expect((await criar({ ...base, brandId: 'b-zeta', slug: 'outro' }, leitor)).status).toBe(403);
    expect((await criar({ ...base, brandId: 'nao-existe', slug: 'fantasma' })).status).toBe(400);
    expect((await criar({ ...base, brandId: 'b-zeta', slug: 'invalido', solucoes: ['seguros'] })).status).toBe(400);
    expect((await criar({ ...base, brandId: 'b-zeta', slug: 'site-http', site: 'http://zeta.example' })).status).toBe(400);
    const muitos = Array.from({ length: 7 }, (_, i) => ({ titulo: `Case ${i}`, resumo: 'Resumo do case.' }));
    expect((await criar({ ...base, brandId: 'b-zeta', slug: 'muitos-cases', cases: muitos })).status).toBe(400);
  });

  it('publicar exige fornecedores:publish; comercial e redator não publicam', async () => {
    expect((await transitar(ids.zeta!, 'publicado', comercial)).status).toBe(403);
    expect((await transitar(ids.zeta!, 'publicado', redator)).status).toBe(403);
    for (const id of [ids.zeta!, ids.alfa!, ids.meio!]) expect((await transitar(id, 'publicado')).status).toBe(200);
    const [audit] = await app.db.select().from(schema.auditLog).where(and(eq(schema.auditLog.action, 'ln.fornecedor_publicado'), eq(schema.auditLog.resourceId, ids.zeta!)));
    expect(audit).toBeDefined();
  });

  it('publicado: só a chefia edita; o comercial recebe 409', async () => {
    expect((await editar(ids.zeta!, { descricao: 'Descrição nova do comercial para o fornecedor.' }, comercial)).status).toBe(409);
    expect((await editar(ids.zeta!, { site: 'https://zeta.example/novo' })).status).toBe(200);
  });

  it('lista do Studio traz marca, status e marcas para o cadastro', async () => {
    const r = await call(lista.GET, 'GET', { as: comercial });
    expect(r.status).toBe(200);
    expect(r.body.data.indicadores.publicados).toBe(3);
    expect(r.body.data.itens.map((i: any) => i.marca.nome)).toEqual(['Alfa Loyalty', 'Meio Dados', 'Rascunho S.A.', 'Zeta Pontos']);
    expect(r.body.data.marcas.length).toBe(4);
  });
});

describe('público', () => {
  it('só publicados, com o nome oficial da marca e logo aprovado', async () => {
    const r = await listaPublica();
    expect(r.status).toBe(200);
    const nomes = r.body.data.fornecedores.map((f: any) => f.nome);
    expect(nomes).toEqual(['Alfa Loyalty', 'Meio Dados', 'Zeta Pontos']);
    expect(nomes).not.toContain('Rascunho S.A.');
    expect(r.body.data.fornecedores[0].logo).toBe('/brands/alfa-loyalty/logo.svg');
    expect(r.body.data.fornecedores[1].logo).toBeNull();
    expect((await call(publico.GET, 'GET', { params: { slug: 'rascunho' } })).status).toBe(404);
  });

  it('filtro por solução', async () => {
    const r = await listaPublica('cashback');
    expect(r.body.data.fornecedores.map((f: any) => f.slug)).toEqual(['meio', 'zeta']);
    expect((await listaPublica('dados_e_analytics')).body.data.fornecedores.map((f: any) => f.slug)).toEqual(['alfa']);
    expect((await listaPublica('seguros')).status).toBe(400);
  });

  it('destaque pago devolve patrocinado: true e não muda a ordem alfabética', async () => {
    const antes = (await listaPublica()).body.data.fornecedores;
    expect(antes.find((f: any) => f.slug === 'meio').patrocinado).toBe(true);
    expect(antes.find((f: any) => f.slug === 'zeta').patrocinado).toBe(false);
    // liga o destaque de todos e desliga: a ordem é sempre a mesma
    for (const id of [ids.zeta!, ids.alfa!]) expect((await editar(id, { destaquePago: true })).status).toBe(200);
    const todos = (await listaPublica()).body.data.fornecedores;
    for (const id of [ids.zeta!, ids.alfa!, ids.meio!]) expect((await editar(id, { destaquePago: false })).status).toBe(200);
    const nenhum = (await listaPublica()).body.data.fornecedores;
    const ordem = (l: any[]) => l.map((f) => f.slug);
    expect(ordem(todos)).toEqual(ordem(antes));
    expect(ordem(nenhum)).toEqual(ordem(antes));
    expect(todos.every((f: any) => f.patrocinado)).toBe(true);
    expect(nenhum.some((f: any) => f.patrocinado)).toBe(false);
    expect((await editar(ids.meio!, { destaquePago: true })).status).toBe(200);
  });

  it('detalhe tem descrição, soluções, cases e site, e nenhum dado interno', async () => {
    const r = await call(publico.GET, 'GET', { params: { slug: 'zeta' } });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ nome: 'Zeta Pontos', site: 'https://zeta.example/novo', solucoes: ['plataforma_fidelidade', 'cashback'], cases: [{ titulo: 'Case Varejo', url: 'https://zeta.example/case' }] });
    expect(JSON.stringify(r.body)).not.toMatch(/b-zeta|criadoPor|brandId/);
  });
});

describe('pedido de apresentação', () => {
  const pessoa = { nome: 'Bia Exemplo', email: 'bia@exemplo.test', empresa: 'Empresa Exemplo', cargo: 'Gerente', mensagem: 'Queremos conhecer a plataforma.' };

  it('grava lead fornecedor com mensagem e consentimento (patrocinador = marca do fornecedor); responde 202 sem dado pessoal', async () => {
    const r = await pedir('zeta', { ...pessoa, consentimento_patrocinador: true });
    expect(r.status).toBe(202);
    expect(JSON.stringify(r.body)).not.toContain('bia@');
    const [l] = await app.db.select().from(schema.lnLeads).where(and(eq(schema.lnLeads.origem, 'fornecedor'), eq(schema.lnLeads.alvoId, ids.zeta!)));
    expect(l).toMatchObject({ nome: 'Bia Exemplo', mensagem: 'Queremos conhecer a plataforma.', patrocinadorBrandId: 'b-zeta', consentimentoPatrocinador: true, vezes: 1 });
    expect(l!.consentimentoTexto).toContain('Zeta Pontos');
    expect((await pedir('zeta', { ...pessoa, consentimento_patrocinador: true })).status).toBe(202);
    const [deNovo] = await app.db.select().from(schema.lnLeads).where(eq(schema.lnLeads.id, l!.id));
    expect(deNovo!.vezes).toBe(2);
  });

  it('sem consentimento marcado, grava sem consentir; a exportação para o fornecedor só leva quem consentiu', async () => {
    expect((await pedir('zeta', { nome: 'Caio Exemplo', email: 'caio@exemplo.test' })).status).toBe(202);
    const [c] = await app.db.select().from(schema.lnLeads).where(eq(schema.lnLeads.email, 'caio@exemplo.test'));
    expect(c!.consentimentoPatrocinador).toBe(false);
    const res = await leads.GET(new Request(`http://localhost:3000/api/studio/fornecedores/${ids.zeta}/leads?patrocinador=1`, { headers: { cookie: comercial.cookie } }), { params: Promise.resolve({ id: ids.zeta! }) });
    expect(res.status).toBe(200);
    const csv = await res.text();
    expect(csv).toContain('bia@exemplo.test');
    expect(csv).not.toContain('caio@exemplo.test');
    const interno = await leads.GET(new Request(`http://localhost:3000/api/studio/fornecedores/${ids.zeta}/leads`, { headers: { cookie: comercial.cookie } }), { params: Promise.resolve({ id: ids.zeta! }) });
    expect(await interno.text()).toContain('caio@exemplo.test');
    const reg = await app.db.select().from(schema.lnLeadExportacoes).where(eq(schema.lnLeadExportacoes.alvoId, ids.zeta!));
    expect(reg.map((x) => [x.paraPatrocinador, x.quantidade]).sort()).toEqual([[false, 2], [true, 1]]);
    // redator não exporta nem lê pedidos
    expect((await call(leads.GET, 'GET', { as: redator, params: { id: ids.zeta! } })).status).toBe(403);
    expect((await call(pedidos.GET, 'GET', { as: redator, params: { id: ids.zeta! } })).status).toBe(403);
    const p = await call(pedidos.GET, 'GET', { as: comercial, params: { id: ids.zeta! } });
    expect(p.body.data.totais).toEqual({ total: 2, comConsentimento: 1 });
  });

  it('rascunho, armadilha de robô, e-mail inválido e mensagem longa', async () => {
    expect((await pedir('rascunho', pessoa)).status).toBe(404);
    expect((await pedir('zeta', { ...pessoa, email: 'robo@exemplo.test', site: 'http://spam' })).status).toBe(202);
    expect(await app.db.select().from(schema.lnLeads).where(eq(schema.lnLeads.email, 'robo@exemplo.test'))).toHaveLength(0);
    expect((await pedir('zeta', { ...pessoa, email: 'sem-arroba' })).status).toBe(400);
    expect((await pedir('zeta', { ...pessoa, mensagem: 'x'.repeat(2001) })).status).toBe(400);
  });

  it('outra origem é recusada', async () => {
    const r = await apresentacao.POST(new Request('http://localhost:3000/api/publico/fornecedores/zeta/apresentacao', {
      method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://outro.example', host: 'localhost:3000', 'x-forwarded-for': '10.9.1.9' }, body: JSON.stringify(pessoa),
    }), { params: Promise.resolve({ slug: 'zeta' }) });
    expect(r.status).toBe(403);
  });
});

describe('flag lnPro desligada', () => {
  it('toda rota pública responde 404', async () => {
    app.deps.flags.lnPro = false;
    try {
      expect((await listaPublica()).status).toBe(404);
      expect((await call(publico.GET, 'GET', { params: { slug: 'zeta' } })).status).toBe(404);
      expect((await pedir('zeta', { nome: 'Dani Exemplo', email: 'dani@exemplo.test' })).status).toBe(404);
    } finally {
      app.deps.flags.lnPro = true;
    }
  });
});
