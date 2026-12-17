// LN 2027, Fase 3: Conta LN do leitor. Link mágico de 15 min e uso único; senha opcional; sessão separada do Studio; consentimento
// por finalidade, imutável e sem pré-marcação; favoritos e alertas; baixar e excluir dados; descadastro em um clique. Banco em memória.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { schema } from '@ln/db';
import { tokenDescadastro } from '@/lib/ln/conta-segredos';
import { call, makeApp, type Actor } from '../../_lib/testkit';
import { mostraLinkDeTeste } from '../../_lib/ln-conta';
import * as conta from './route';
import * as entrar from './entrar/route';
import * as senha from './entrar/senha/route';
import * as link from './link/route';
import * as sair from './sair/route';
import * as dados from './dados/route';
import * as consent from './consentimentos/route';
import * as favs from './favoritos/route';
import * as fav from './favoritos/[programa]/route';
import * as alertas from './alertas/route';
import * as alerta from './alertas/[id]/route';
import * as descadastro from './descadastro/route';

process.env.LN_CONTA_SEGREDO = 'segredo-de-teste-da-conta-ln-com-32-ou-mais';

let app: Awaited<ReturnType<typeof makeApp>>;
let agora = new Date('2026-12-17T12:00:00Z');
beforeAll(async () => {
  app = await makeApp({ lnConta: true });
  app.deps.now = () => agora;
  const t = new Date('2026-12-01T00:00:00Z');
  await app.db.insert(schema.lnPrograms).values([
    { id: 'p1', slug: 'livelo', name: 'Livelo', kind: 'banco', status: 'publicado', updatedAt: t, publishedAt: t, published: {} },
    { id: 'p2', slug: 'smiles', name: 'Smiles', kind: 'aerea', status: 'publicado', updatedAt: t, publishedAt: t, published: {} },
    { id: 'p3', slug: 'rascunho-x', name: 'Rascunho', kind: 'banco', status: 'rascunho', updatedAt: t },
  ]);
});
afterAll(async () => app.close());

const leitor = (cookie: string) => ({ cookie }) as unknown as Actor;
const cookieDe = (h: Headers) => (h.get('set-cookie') ?? '').split(';')[0]!;

async function entrarComLink(email: string): Promise<string> {
  const r = await call(entrar.POST, 'POST', { path: '/api/publico/conta/entrar', as: null, body: { email } });
  expect(r.status).toBe(202);
  const token = new URL(r.body.link_de_teste, 'http://x').searchParams.get('t')!;
  const u = await call(link.POST, 'POST', { path: '/api/publico/conta/link', as: null, body: { token } });
  expect(u.status).toBe(200);
  return cookieDe(u.headers);
}

describe('entrar', () => {
  it('link mágico: resposta igual para conta nova ou existente, uso único, expira em 15 min, nada enviado', async () => {
    const a = await call(entrar.POST, 'POST', { path: '/api/publico/conta/entrar', as: null, body: { email: ' Ana@Example.org ', destino: '/programas/livelo' } });
    expect(a.status).toBe(202);
    expect(Object.keys(a.body).sort()).toEqual(['link_de_teste', 'status']);
    const t = new URL(a.body.link_de_teste, 'http://x').searchParams.get('t')!;
    const linhas = await app.db.select().from(schema.lnLeitorLinks);
    expect(linhas.every((l) => l.tokenHash !== t)).toBe(true); // só o hash no banco
    expect(await app.db.select().from(schema.lnEmailSaida)).toMatchObject([{ modelo: 'link_magico', estado: 'retido' }]);

    const u = await call(link.POST, 'POST', { path: '/api/publico/conta/link', as: null, body: { token: t } });
    expect(u.status).toBe(200);
    expect(u.body.destino).toBe('/conta/cadastro?destino=%2Fprogramas%2Flivelo');
    expect(u.headers.get('set-cookie')).toMatch(/^ln_leitor=.+HttpOnly; SameSite=Lax/);
    expect((await call(link.POST, 'POST', { path: '/api/publico/conta/link', as: null, body: { token: t } })).status).toBe(400); // uso único

    const b = await call(entrar.POST, 'POST', { path: '/api/publico/conta/entrar', as: null, body: { email: 'ana@example.org' } });
    const t2 = new URL(b.body.link_de_teste, 'http://x').searchParams.get('t')!;
    agora = new Date(agora.getTime() + 16 * 60_000);
    expect((await call(link.POST, 'POST', { path: '/api/publico/conta/link', as: null, body: { token: t2 } })).status).toBe(400); // expirou
    expect(await app.db.select().from(schema.lnLeitores).where(eq(schema.lnLeitores.email, 'ana@example.org'))).toHaveLength(1);
  });

  it('em produção o link não volta na resposta', () => {
    expect(mostraLinkDeTeste({ APP_ENV: 'production' })).toBe(false);
    expect(mostraLinkDeTeste({ APP_ENV: 'staging' })).toBe(true);
  });

  it('senha: definida na conta, erro igual para e-mail ou senha errados; sair revoga a sessão', async () => {
    const c = await entrarComLink('bia@example.org');
    expect((await call(conta.PATCH, 'PATCH', { path: '/api/publico/conta', as: leitor(c), body: { senha: 'curta' } })).status).toBe(400);
    expect((await call(conta.PATCH, 'PATCH', { path: '/api/publico/conta', as: leitor(c), body: { senha: 'uma senha bem longa' } })).status).toBe(200);
    const errada = await call(senha.POST, 'POST', { path: '/api/publico/conta/entrar/senha', as: null, body: { email: 'bia@example.org', senha: 'outra senha qualquer' } });
    const ninguem = await call(senha.POST, 'POST', { path: '/api/publico/conta/entrar/senha', as: null, body: { email: 'zz@example.org', senha: 'outra senha qualquer' } });
    expect([errada.status, ninguem.status]).toEqual([401, 401]);
    expect(errada.body.message).toBe(ninguem.body.message);
    const ok = await call(senha.POST, 'POST', { path: '/api/publico/conta/entrar/senha', as: null, body: { email: 'BIA@example.org', senha: 'uma senha bem longa' } });
    expect(ok.status).toBe(200);
    const c2 = cookieDe(ok.headers);
    expect((await call(conta.GET, 'GET', { path: '/api/publico/conta', as: leitor(c2) })).status).toBe(200);
    await call(sair.POST, 'POST', { path: '/api/publico/conta/sair', as: leitor(c2), body: {} });
    expect((await call(conta.GET, 'GET', { path: '/api/publico/conta', as: leitor(c2) })).status).toBe(401);
  });

  it('a sessão do Studio não abre a conta e a do leitor não abre o Studio', async () => {
    const staff = await app.actor('admin');
    expect((await call(conta.GET, 'GET', { path: '/api/publico/conta', as: staff })).status).toBe(401);
    const c = await entrarComLink('carla@example.org');
    const studio = await import('../../studio/promocoes/route');
    expect((await call(studio.GET, 'GET', { path: '/api/studio/promocoes', as: leitor(c) })).status).toBe(401);
  });

  it('escrita de outra origem é recusada', async () => {
    const r = await entrar.POST(new Request('http://localhost:3000/api/publico/conta/entrar', {
      method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://outro.example', host: 'localhost:3000' }, body: JSON.stringify({ email: 'x@example.org' }),
    }), { params: Promise.resolve({}) });
    expect(r.status).toBe(403);
  });
});

describe('cadastro e conta', () => {
  it('etapas: consumidor pula a 3; progresso salvo; nenhum consentimento sem pedido explícito', async () => {
    const c = await entrarComLink('davi@example.org');
    let r = await call(conta.GET, 'GET', { path: '/api/publico/conta', as: leitor(c) });
    expect(r.body.perfil.etapa).toBe(1);
    expect(r.body.newsletters).toEqual({ the_loyal: false, the_loyal_pro: false });
    expect(r.body.alertas_consentidos).toBe(false);
    expect(r.body.consentimentos).toEqual([]);
    expect((await call(conta.PATCH, 'PATCH', { path: '/api/publico/conta', as: leitor(c), body: { nome: 'Davi', concluiu_etapa: 1 } })).body.etapa).toBe(2);
    expect((await call(conta.PATCH, 'PATCH', { path: '/api/publico/conta', as: leitor(c), body: { perfil: 'consumidor', cargo: 'Gerente', concluiu_etapa: 2 } })).body.etapa).toBe(4);
    r = await call(conta.GET, 'GET', { path: '/api/publico/conta', as: leitor(c) });
    expect(r.body.perfil).toMatchObject({ perfil: 'consumidor', cargo: null, nome: 'Davi' }); // etapa que não manda o nome não o apaga
    await call(favs.PUT, 'PUT', { path: '/api/publico/conta/favoritos', as: leitor(c), body: { programas: ['livelo', 'rascunho-x', 'livelo'] } });
    await call(consent.POST, 'POST', { path: '/api/publico/conta/consentimentos', as: leitor(c), body: { finalidade: 'newsletter_the_loyal', aceito: true, origem: 'cadastro' } });
    expect((await call(consent.POST, 'POST', { path: '/api/publico/conta/consentimentos', as: leitor(c), body: { finalidade: 'compartilhar_com_patrocinador', aceito: true } })).status).toBe(400);
    expect((await call(conta.PATCH, 'PATCH', { path: '/api/publico/conta', as: leitor(c), body: { concluiu_etapa: 4 } })).body.etapa).toBe(5);
    r = await call(conta.GET, 'GET', { path: '/api/publico/conta', as: leitor(c) });
    expect(r.body.perfil.nome).toBe('Davi');
    expect(r.body.favoritos).toEqual([{ slug: 'livelo', nome: 'Livelo' }]);
    expect(r.body.newsletters).toEqual({ the_loyal: true, the_loyal_pro: false });
    expect(r.body.consentimentos).toHaveLength(1);
    expect(r.body.consentimentos[0]).toMatchObject({ finalidade: 'newsletter_the_loyal', aceito: true, origem: 'cadastro', versao: expect.stringContaining('pendente-juridico') });
  });

  it('consentimento é imutável: revogar grava registro novo; o banco recusa editar ou apagar', async () => {
    const c = await entrarComLink('eva@example.org');
    await call(consent.POST, 'POST', { path: '/api/publico/conta/consentimentos', as: leitor(c), body: { finalidade: 'alertas_campanhas', aceito: true } });
    await call(consent.POST, 'POST', { path: '/api/publico/conta/consentimentos', as: leitor(c), body: { finalidade: 'alertas_campanhas', aceito: true } }); // repetido: nada
    await call(consent.POST, 'POST', { path: '/api/publico/conta/consentimentos', as: leitor(c), body: { finalidade: 'alertas_campanhas', aceito: false } });
    const r = await call(conta.GET, 'GET', { path: '/api/publico/conta', as: leitor(c) });
    expect(r.body.consentimentos.map((x: { aceito: boolean }) => x.aceito)).toEqual([false, true]);
    await expect(app.db.execute(sql`UPDATE ln_consentimentos SET aceito = true`)).rejects.toThrow();
    await expect(app.db.execute(sql`DELETE FROM ln_consentimentos`)).rejects.toThrow();
  });

  it('seguir programa, alertas (criar sem duplicar, pausar, excluir) e só do próprio leitor', async () => {
    const c = await entrarComLink('fabio@example.org');
    expect((await call(fav.PUT, 'PUT', { path: '/api/publico/conta/favoritos/smiles', as: leitor(c), params: { programa: 'smiles' } })).body.seguindo).toBe(true);
    expect((await call(fav.PUT, 'PUT', { path: '/api/publico/conta/favoritos/rascunho-x', as: leitor(c), params: { programa: 'rascunho-x' } })).status).toBe(404);
    const a = await call(alertas.POST, 'POST', { path: '/api/publico/conta/alertas', as: leitor(c), body: { programa: 'smiles', tipo: 'transfer_bonus' } });
    expect(a.status).toBe(201);
    expect((await call(alertas.POST, 'POST', { path: '/api/publico/conta/alertas', as: leitor(c), body: { programa: 'smiles', tipo: 'transfer_bonus' } })).body).toEqual({ id: a.body.id, criado: false });
    expect((await call(alertas.POST, 'POST', { path: '/api/publico/conta/alertas', as: leitor(c), body: {} })).status).toBe(400);
    const outro = await entrarComLink('gabi@example.org');
    expect((await call(alerta.PATCH, 'PATCH', { path: '/x', as: leitor(outro), params: { id: a.body.id }, body: { ativo: false } })).status).toBe(404);
    expect((await call(alerta.PATCH, 'PATCH', { path: '/x', as: leitor(c), params: { id: a.body.id }, body: { ativo: false } })).body.ativo).toBe(false);
    expect((await call(alerta.DELETE, 'DELETE', { path: '/x', as: leitor(c), params: { id: a.body.id } })).status).toBe(200);
    await call(fav.DELETE, 'DELETE', { path: '/x', as: leitor(c), params: { programa: 'smiles' } });
    expect((await call(conta.GET, 'GET', { path: '/api/publico/conta', as: leitor(c) })).body).toMatchObject({ favoritos: [], alertas: [] });
  });

  it('baixar dados (JSON) e excluir conta: anonimiza, sai das listas, mantém a prova do consentimento', async () => {
    const c = await entrarComLink('hugo@example.org');
    await call(conta.PATCH, 'PATCH', { path: '/api/publico/conta', as: leitor(c), body: { nome: 'Hugo', perfil: 'profissional', empresa: 'Empresa X' } });
    await call(consent.POST, 'POST', { path: '/api/publico/conta/consentimentos', as: leitor(c), body: { finalidade: 'newsletter_the_loyal_pro', aceito: true } });
    const d = await dados.GET(new Request('http://localhost:3000/api/publico/conta/dados', { headers: { cookie: c } }), { params: Promise.resolve({}) });
    expect(d.headers.get('content-disposition')).toMatch(/attachment/);
    const j = await d.json();
    expect(j.conta).toMatchObject({ email: 'hugo@example.org', nome: 'Hugo', empresa: 'Empresa X' });
    expect(j.consentimentos).toHaveLength(1);
    expect((await call(conta.DELETE, 'DELETE', { path: '/api/publico/conta', as: leitor(c), body: {} })).status).toBe(400);
    expect((await call(conta.DELETE, 'DELETE', { path: '/api/publico/conta', as: leitor(c), body: { confirmacao: 'EXCLUIR' } })).status).toBe(200);
    expect((await call(conta.GET, 'GET', { path: '/api/publico/conta', as: leitor(c) })).status).toBe(401);
    const [l] = await app.db.select().from(schema.lnLeitores).where(sql`${schema.lnLeitores.excluidoEm} IS NOT NULL`);
    expect(l).toMatchObject({ email: null, nome: null, empresa: null });
    const cs = await app.db.select().from(schema.lnConsentimentos).where(eq(schema.lnConsentimentos.leitorId, l!.id));
    expect(cs.map((x) => [x.aceito, x.origem]).sort()).toEqual([[false, 'exclusao'], [true, 'conta']]);
  });

  it('descadastro em um clique: sem sessão nem Origin, token assinado, grava a revogação', async () => {
    const c = await entrarComLink('iris@example.org');
    await call(consent.POST, 'POST', { path: '/api/publico/conta/consentimentos', as: leitor(c), body: { finalidade: 'newsletter_the_loyal', aceito: true } });
    const [l] = await app.db.select().from(schema.lnLeitores).where(eq(schema.lnLeitores.email, 'iris@example.org'));
    const t = tokenDescadastro(l!.id, 'the_loyal');
    const r = await descadastro.POST(new Request(`http://localhost:3000/api/publico/conta/descadastro?t=${t}`, {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click',
    }), { params: Promise.resolve({}) });
    expect(r.status).toBe(200);
    expect((await call(conta.GET, 'GET', { path: '/api/publico/conta', as: leitor(c) })).body.newsletters.the_loyal).toBe(false);
    const ruim = await descadastro.POST(new Request(`http://localhost:3000/api/publico/conta/descadastro?t=${t.slice(0, -2)}xx`, { method: 'POST' }), { params: Promise.resolve({}) });
    expect(ruim.status).toBe(400);
  });

  it('flag lnConta desligada: tudo 404', async () => {
    app.deps.flags = { ...app.deps.flags, lnConta: false };
    expect((await call(entrar.POST, 'POST', { path: '/api/publico/conta/entrar', as: null, body: { email: 'x@example.org' } })).status).toBe(404);
    expect((await call(conta.GET, 'GET', { path: '/api/publico/conta', as: null })).status).toBe(404);
    app.deps.flags = { ...app.deps.flags, lnConta: true };
  });
});
