/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON das respostas */
// LN 2027, Fase 4 (flag lnPatrocinio): webinars. Inscrição sem a Conta LN, consentimento ao patrocinador separado e guardado com o texto,
// exportação para o patrocinador só com quem consentiu, publicar é da chefia, flag desligada = 404. Banco em memória.
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { call, makeApp, type Actor } from '../../_lib/testkit';
import { webinaresPublicos } from '../../_lib/ln-webinars';
import * as lista from './route';
import * as item from './[id]/route';
import * as leads from './[id]/leads/route';
import * as publicos from '../../publico/webinars/route';
import * as publico from '../../publico/webinars/[slug]/route';
import * as inscricao from '../../publico/webinars/[slug]/inscricao/route';

let app: Awaited<ReturnType<typeof makeApp>>;
let chefe: Actor, comercial: Actor, editor: Actor, revisor: Actor;
const AGORA = new Date('2026-12-17T12:00:00Z');

beforeAll(async () => {
  app = await makeApp({ lnPatrocinio: true });
  app.deps.now = () => AGORA;
  [chefe, comercial, editor, revisor] = await Promise.all([app.actor('editor_chefe'), app.actor('comercial'), app.actor('editor'), app.actor('revisor')]);
  await app.db.insert(schema.lnBrands).values({ id: 'marca-1', slug: 'marca-exemplo', officialName: 'Marca Exemplo', status: 'aprovado', logoPath: '/brands/marca-exemplo/logo.svg', logoOriginUrl: 'https://marca.example/imprensa', downloadedAt: '2026-12-01', createdAt: AGORA, updatedAt: AGORA });
}, 180_000);
afterAll(async () => app.close());

const base = (slug: string, extra: Record<string, unknown> = {}) => ({
  titulo: `Webinar ${slug}`, slug, descricao: 'Conversa sobre programas de fidelidade.', inicio: '2026-12-20T14:00:00-03:00', duracaoMin: 60, ...extra,
});
const criar = (body: unknown, as: Actor = comercial) => call(lista.POST, 'POST', { body, as });
const editar = (id: string, body: unknown, as: Actor = chefe) => call(item.PATCH, 'PATCH', { body, as, params: { id } });
const inscrever = (slug: string, body: unknown, ip = '10.1.0.1') => call(inscricao.POST, 'POST', { path: `/api/publico/webinars/${slug}/inscricao`, params: { slug }, body, ip });
const exportar = (id: string, as: Actor, patrocinador = false) =>
  leads.GET(new Request(`http://localhost:3000/api/studio/webinars/${id}/leads${patrocinador ? '?patrocinador=1' : ''}`, { headers: { cookie: as.cookie, 'x-forwarded-for': '10.9.0.2' } }), { params: Promise.resolve({ id }) });

let comPatrocinio = '';
let semPatrocinio = '';

describe('webinars: Studio', () => {
  it('comercial cria rascunho; revisor não vê nem cria; editor não publica; chefia publica', async () => {
    const r = await criar(base('webinar-patrocinado', { patrocinadorBrandId: 'marca-1', urlTransmissao: 'https://transmissao.example/sala' }));
    expect(r.status).toBe(201);
    expect(r.body.data.status).toBe('rascunho');
    comPatrocinio = r.body.data.id;
    const s = await criar(base('webinar-aberto'), editor);
    expect(s.status).toBe(201);
    semPatrocinio = s.body.data.id;
    expect((await criar(base('outro'), revisor)).status).toBe(403);
    expect((await call(lista.GET, 'GET', { as: revisor })).status).toBe(403);
    expect((await criar(base('webinar-aberto'))).status).toBe(409);
    expect((await criar(base('sem-marca', { patrocinadorBrandId: 'nao-existe' }))).status).toBe(400);
    expect((await criar(base('http', { urlTransmissao: 'http://inseguro.example' }))).status).toBe(400);
    // comercial e editor editam o rascunho, mas não tiram de rascunho
    expect((await editar(comPatrocinio, { descricao: 'Conversa sobre programas de fidelidade no Brasil.' }, comercial)).status).toBe(200);
    expect((await editar(comPatrocinio, { status: 'agendado' }, comercial)).status).toBe(403);
    expect((await editar(semPatrocinio, { status: 'agendado' }, editor)).status).toBe(403);
    expect((await editar(comPatrocinio, { status: 'agendado' })).body.data.status).toBe('agendado');
    expect((await editar(semPatrocinio, { status: 'agendado' })).status).toBe(200);
  });

  it('rascunho fica fora do portal e não aceita inscrição', async () => {
    const r = await criar(base('ainda-rascunho'));
    expect(r.status).toBe(201);
    expect((await call(publico.GET, 'GET', { params: { slug: 'ainda-rascunho' } })).status).toBe(404);
    expect((await inscrever('ainda-rascunho', { nome: 'Pessoa Teste', email: 'pessoa@exemplo.test' })).status).toBe(404);
    const d = await webinaresPublicos(app.db, AGORA);
    expect(d.proximos.map((w) => w.slug).sort()).toEqual(['webinar-aberto', 'webinar-patrocinado']);
  });
});

describe('webinars: portal e inscrição', () => {
  it('GET público: sem link de transmissão; patrocinador com logo aprovado e texto do consentimento', async () => {
    const l = await call(publicos.GET, 'GET', { path: '/api/publico/webinars' });
    expect(l.status).toBe(200);
    expect(JSON.stringify(l.body)).not.toContain('transmissao.example');
    const w = (await call(publico.GET, 'GET', { params: { slug: 'webinar-patrocinado' } })).body.data;
    expect(w.patrocinador).toEqual({ slug: 'marca-exemplo', nome: 'Marca Exemplo', logo: '/brands/marca-exemplo/logo.svg' });
    expect(w.consentimento.texto).toContain('Marca Exemplo');
    expect(JSON.stringify(w)).not.toMatch(/urlTransmissao|url_transmissao|criadoPor|id"/);
    const a = (await call(publico.GET, 'GET', { params: { slug: 'webinar-aberto' } })).body.data;
    expect([a.patrocinador, a.consentimento]).toEqual([null, null]);
  });

  it('inscrição sem consentimento: 202 com o link e lead sem consentimento; repetir não duplica', async () => {
    const r = await inscrever('webinar-patrocinado', { nome: 'Ana Teste', email: 'Ana@Exemplo.test', empresa: 'Empresa Teste', cargo: 'Gerente' });
    expect(r.status).toBe(202);
    expect(r.body).toEqual({ status: 'inscrito', url_transmissao: 'https://transmissao.example/sala' });
    expect((await inscrever('webinar-patrocinado', { nome: 'Ana Teste', email: 'ana@exemplo.test' })).status).toBe(202);
    const ls = await app.db.select().from(schema.lnLeads).where(eq(schema.lnLeads.alvoId, comPatrocinio));
    expect(ls).toHaveLength(1);
    expect(ls[0]).toMatchObject({ origem: 'webinar', email: 'ana@exemplo.test', consentimentoPatrocinador: false, consentimentoTexto: null, vezes: 2, patrocinadorBrandId: 'marca-1' });
  });

  it('inscrição com consentimento guarda o texto com o nome da marca', async () => {
    const r = await inscrever('webinar-patrocinado', { nome: 'Bruno Teste', email: 'bruno@exemplo.test', consentimento_patrocinador: true });
    expect(r.status).toBe(202);
    const [l] = await app.db.select().from(schema.lnLeads).where(and(eq(schema.lnLeads.alvoId, comPatrocinio), eq(schema.lnLeads.email, 'bruno@exemplo.test')));
    expect(l!.consentimentoPatrocinador).toBe(true);
    expect(l!.consentimentoTexto).toContain('Marca Exemplo');
    expect(l!.consentimentoVersao).toMatch(/pendente-juridico/);
  });

  it('sem patrocinador o consentimento é ignorado; sem link a resposta não traz url', async () => {
    const r = await inscrever('webinar-aberto', { nome: 'Carla Teste', email: 'carla@exemplo.test', consentimento_patrocinador: true });
    expect(r.body).toEqual({ status: 'inscrito' });
    const [l] = await app.db.select().from(schema.lnLeads).where(eq(schema.lnLeads.alvoId, semPatrocinio));
    expect(l!.consentimentoPatrocinador).toBe(false);
  });

  it('armadilha site: 202 sem gravar; e-mail inválido 400', async () => {
    expect((await inscrever('webinar-aberto', { nome: 'Robo Teste', email: 'robo@exemplo.test', site: 'https://spam.example' })).body).toEqual({ status: 'inscrito' });
    expect(await app.db.select().from(schema.lnLeads).where(eq(schema.lnLeads.email, 'robo@exemplo.test'))).toHaveLength(0);
    expect((await inscrever('webinar-aberto', { nome: 'Sem Email', email: 'invalido' })).status).toBe(400);
  });

  it('cancelado: some da lista, a página mostra o status e a inscrição responde 404', async () => {
    const r = await criar(base('webinar-cancelado'));
    expect((await editar(r.body.data.id, { status: 'agendado' })).status).toBe(200);
    expect((await editar(r.body.data.id, { status: 'cancelado' }, comercial)).status).toBe(200);
    expect((await call(publico.GET, 'GET', { params: { slug: 'webinar-cancelado' } })).body.data.status).toBe('cancelado');
    expect((await inscrever('webinar-cancelado', { nome: 'Dani Teste', email: 'dani@exemplo.test' })).status).toBe(404);
    expect((await webinaresPublicos(app.db, AGORA)).proximos.map((w) => w.slug)).not.toContain('webinar-cancelado');
  });

  it('gravado: vai para Gravados e a inscrição devolve o link da gravação', async () => {
    const r = await criar(base('webinar-gravado', { inicio: '2026-12-01T14:00:00-03:00', urlGravacao: 'https://video.example/gravacao' }));
    expect((await editar(r.body.data.id, { status: 'gravado' })).status).toBe(200);
    expect((await webinaresPublicos(app.db, AGORA)).gravados.map((w) => w.slug)).toEqual(['webinar-gravado']);
    expect(JSON.stringify((await call(publicos.GET, 'GET')).body)).not.toContain('video.example');
    expect((await inscrever('webinar-gravado', { nome: 'Eva Teste', email: 'eva@exemplo.test' })).body).toEqual({ status: 'inscrito', url_gravacao: 'https://video.example/gravacao' });
  });

  it('limite por e-mail: muitas tentativas respondem 429', async () => {
    let ultimo = 0;
    for (let i = 0; i < 11; i++) ultimo = (await inscrever('webinar-aberto', { nome: 'Fabio Teste', email: 'fabio@exemplo.test' }, `10.2.0.${i}`)).status;
    expect(ultimo).toBe(429);
  });
});

describe('webinars: exportação', () => {
  it('lista do Studio traz inscritos e quantos consentiram', async () => {
    const r = await call(lista.GET, 'GET', { as: comercial });
    const w = r.body.data.itens.find((i: any) => i.id === comPatrocinio);
    expect([w.inscritos, w.consentiram]).toEqual([2, 1]);
    expect(r.body.data.marcas).toEqual([{ id: 'marca-1', nome: 'Marca Exemplo' }]);
  });

  it('para o patrocinador: só quem consentiu, registrada; interna traz todos', async () => {
    const p = await exportar(comPatrocinio, comercial, true);
    expect(p.status).toBe(200);
    expect(p.headers.get('cache-control')).toBe('no-store');
    const csv = await p.text();
    expect(csv).toContain('bruno@exemplo.test');
    expect(csv).not.toContain('ana@exemplo.test');
    const i = await (await exportar(comPatrocinio, chefe)).text();
    expect(i).toContain('ana@exemplo.test');
    expect(i).toContain('bruno@exemplo.test');
    const ex = await app.db.select().from(schema.lnLeadExportacoes).where(eq(schema.lnLeadExportacoes.alvoId, comPatrocinio));
    expect(ex.map((e) => [e.paraPatrocinador, e.quantidade]).sort()).toEqual([[false, 2], [true, 1]]);
  });

  it('quem não tem leads:update recebe 403; sem patrocinador, exportar para patrocinador é 409', async () => {
    expect((await exportar(comPatrocinio, revisor)).status).toBe(403);
    expect((await exportar(comPatrocinio, editor)).status).toBe(403);
    expect((await exportar(semPatrocinio, comercial, true)).status).toBe(409);
  });
});

describe('webinars: troca de patrocinador', () => {
  it('com inscritos que consentiram a uma marca, o patrocinador não pode ser trocado nem retirado (o consentimento nomeia a marca)', async () => {
    await app.db.insert(schema.lnBrands).values({ id: 'marca-2', slug: 'outra-marca', officialName: 'Outra Marca', status: 'pendente', createdAt: AGORA, updatedAt: AGORA });
    const t = await editar(comPatrocinio, { patrocinadorBrandId: 'marca-2' });
    expect([t.status, t.body.error?.code]).toEqual([409, 'PATROCINADOR_COM_CONSENTIMENTO']);
    expect((await editar(comPatrocinio, { patrocinadorBrandId: null })).status).toBe(409);
    expect((await editar(comPatrocinio, { patrocinadorBrandId: 'marca-1', titulo: 'Webinar com a mesma marca' })).status).toBe(200);
    // sem consentimentos, trocar é livre
    expect((await editar(semPatrocinio, { patrocinadorBrandId: 'marca-2' })).status).toBe(200);
    expect((await editar(semPatrocinio, { patrocinadorBrandId: null })).status).toBe(200);
  });
});

describe('webinars: flag desligada', () => {
  it('toda rota pública responde 404', async () => {
    app.deps.flags = { ...app.deps.flags, lnPatrocinio: false };
    try {
      expect((await call(publicos.GET, 'GET')).status).toBe(404);
      expect((await call(publico.GET, 'GET', { params: { slug: 'webinar-patrocinado' } })).status).toBe(404);
      expect((await inscrever('webinar-patrocinado', { nome: 'Gabi Teste', email: 'gabi@exemplo.test' })).status).toBe(404);
    } finally {
      app.deps.flags = { ...app.deps.flags, lnPatrocinio: true };
    }
  });
});
