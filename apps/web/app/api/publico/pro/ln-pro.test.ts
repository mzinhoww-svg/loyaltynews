// LN 2027, Fase 5 (flag lnPro; cobrança planosPagos): lista de interesse, planos sem preço com a cobrança desligada, pedido manual,
// baixa manual no Studio, concessão de acesso e exportação da base de programas só para quem tem acesso Pro. Banco em memória.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { schema } from '@ln/db';
import { call, makeApp, type Actor } from '../../_lib/testkit';
import { COLUNAS_BASE } from '../../_lib/ln-pro';
import * as interesse from './interesse/route';
import * as planos from './planos/route';
import * as pedido from './pedido/route';
import * as exportar from '../programas/exportar/route';
import * as contaEntrar from '../conta/entrar/route';
import * as contaLink from '../conta/link/route';
import * as programasStudio from '../../studio/programas/route';
import * as programaFontes from '../../studio/programas/[id]/fontes/route';
import * as programaTransicao from '../../studio/programas/[id]/transicao/route';
import * as stPlanos from '../../studio/pro/planos/route';
import * as stAssinaturas from '../../studio/pro/assinaturas/route';
import * as stAssinatura from '../../studio/pro/assinaturas/[id]/route';
import * as stInteresse from '../../studio/pro/interesse/route';
import * as stInteresseCsv from '../../studio/pro/interesse/exportar/route';
import * as stPedidos from '../../studio/pro/pedidos/route';
import * as stPedido from '../../studio/pro/pedidos/[id]/route';

process.env.LN_CONTA_SEGREDO ??= 'segredo-de-teste-da-conta-ln-com-32-ou-mais';

let app: Awaited<ReturnType<typeof makeApp>>;
let chefe: Actor;
let comercial: Actor;
let editor: Actor;
let leitorCookie: Actor;
const agora = new Date('2026-12-17T12:00:00Z');

/** GET cru (o CSV não é JSON). */
async function baixar(handler: (r: Request, n?: { params?: Promise<Record<string, string>> }) => Promise<Response>, path: string, cookie?: string) {
  const r = await handler(new Request(`http://localhost:3000${path}`, { headers: { 'x-forwarded-for': '10.9.0.5', ...(cookie ? { cookie } : {}) } }), { params: Promise.resolve({}) });
  return { status: r.status, texto: await r.text(), headers: r.headers };
}

async function entrar(email: string): Promise<Actor> {
  const r = await call(contaEntrar.POST, 'POST', { path: '/api/publico/conta/entrar', body: { email } });
  const token = new URL(r.body.link_de_teste, 'http://x').searchParams.get('t');
  const u = await call(contaLink.POST, 'POST', { path: '/api/publico/conta/link', body: { token } });
  return { cookie: (u.headers.get('set-cookie') ?? '').split(';')[0]! } as unknown as Actor;
}

beforeAll(async () => {
  app = await makeApp({ lnPro: true, lnConta: true, lnProgramas: true });
  app.deps.now = () => agora;
  chefe = await app.actor('editor_chefe');
  comercial = await app.actor('comercial');
  editor = await app.actor('editor');
  leitorCookie = await entrar('leitor-pro@exemplo.test');
  // um programa publicado, com fonte oficial
  const prog = await call(programasStudio.POST, 'POST', { body: { nome: 'Programa Base', slug: 'programa-base', tipo: 'aerea' }, as: chefe });
  const pid = prog.body.data.id as string;
  await call(programaFontes.POST, 'POST', { params: { id: pid }, body: { bloco: 'geral', url: 'https://programa.exemplo.test/regulamento', titulo: 'Regulamento' }, as: chefe });
  await call(programaTransicao.POST, 'POST', { params: { id: pid }, body: { para: 'em_revisao' }, as: chefe });
  expect((await call(programaTransicao.POST, 'POST', { params: { id: pid }, body: { para: 'publicado' }, as: chefe })).status).toBe(200);
}, 180_000);
afterAll(async () => app.close());

const pessoa = { nome: 'Ana Exemplo', email: 'ana@exemplo.test', empresa: 'Empresa Exemplo', cargo: 'Gerente' };

describe('lista de interesse do Pro', () => {
  it('grava o lead e repetir não duplica (vezes soma); leva o leitor quando há sessão', async () => {
    const a = await call(interesse.POST, 'POST', { path: '/api/publico/pro/interesse', body: { ...pessoa, interesses: ['estudos', 'webinars'] } });
    expect(a.status).toBe(202);
    expect(a.body).toEqual({ status: 'recebido' });
    const b = await call(interesse.POST, 'POST', { path: '/api/publico/pro/interesse', as: leitorCookie, body: { ...pessoa, interesses: ['fornecedores'] } });
    expect(b.status).toBe(202);
    const rows = await app.db.select().from(schema.lnLeads).where(eq(schema.lnLeads.origem, 'pro_interesse'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ alvoId: '', vezes: 2, interesses: ['fornecedores'] });
    expect(rows[0]!.leitorId).toBeTruthy();
  });

  it('recusa interesse fora da lista, e-mail inválido e a armadilha de robô não grava', async () => {
    expect((await call(interesse.POST, 'POST', { body: { ...pessoa, interesses: ['outra_coisa'] } })).status).toBe(400);
    expect((await call(interesse.POST, 'POST', { body: { ...pessoa, email: 'sem-arroba' } })).status).toBe(400);
    const robo = await call(interesse.POST, 'POST', { body: { ...pessoa, email: 'robo@exemplo.test', site: 'http://spam' } });
    expect(robo.status).toBe(202);
    expect(await app.db.select().from(schema.lnLeads).where(eq(schema.lnLeads.email, 'robo@exemplo.test'))).toHaveLength(0);
  });

  it('Studio lista e exporta o CSV (registrado); editor não vê leads', async () => {
    const l = await call(stInteresse.GET, 'GET', { as: comercial });
    expect(l.status).toBe(200);
    expect(l.body.data[0]).toMatchObject({ email: 'ana@exemplo.test', conta: true });
    expect((await call(stInteresse.GET, 'GET', { as: editor })).status).toBe(403);
    const csv = await baixar(stInteresseCsv.GET, '/api/studio/pro/interesse/exportar', comercial.cookie);
    expect(csv.status).toBe(200);
    expect(csv.headers.get('content-type')).toContain('text/csv');
    expect(csv.texto).toContain('ana@exemplo.test');
    const reg = await app.db.select().from(schema.lnLeadExportacoes).where(eq(schema.lnLeadExportacoes.origem, 'pro_interesse'));
    expect(reg).toHaveLength(1);
  });
});

describe('planos e cobrança', () => {
  it('Studio salva o plano (preço em centavos); o portal só vê ativos e, com a cobrança desligada, nunca o preço', async () => {
    const s = await call(stPlanos.PATCH, 'PATCH', { as: comercial, body: { slug: 'pro', nome: 'LN Pro', descricao: 'Tudo do LN', beneficios: ['Estudos'], precoCentavos: 4990, periodicidade: 'mensal', ativo: true } });
    expect(s.status).toBe(200);
    await call(stPlanos.PATCH, 'PATCH', { as: comercial, body: { slug: 'fornecedor_essencial', nome: 'Essencial', ativo: false } });
    const st = await call(stPlanos.GET, 'GET', { as: comercial });
    expect(st.body.data.planos).toHaveLength(4);
    expect(st.body.data.planos[0]).toMatchObject({ slug: 'pro', precoCentavos: 4990, existe: true });
    const p = await call(planos.GET, 'GET', { path: '/api/publico/pro/planos' });
    expect(p.status).toBe(200);
    expect(p.body.data.planos).toEqual([{ slug: 'pro', nome: 'LN Pro', descricao: 'Tudo do LN', beneficios: ['Estudos'], gratis: true }]);
    expect(JSON.stringify(p.body)).not.toMatch(/preco|4990|periodicidade/);
  });

  it('com a cobrança ligada mostra preço e periodicidade quando definidos', async () => {
    app.deps.flags.planosPagos = true;
    try {
      const p = await call(planos.GET, 'GET', { path: '/api/publico/pro/planos' });
      expect(p.body.data.planos[0]).toMatchObject({ slug: 'pro', gratis: false, preco_centavos: 4990, periodicidade: 'mensal' });
    } finally {
      app.deps.flags.planosPagos = false;
    }
  });

  it('pedido: 404 com a cobrança desligada; ligada: 401 sem conta, 201 manual com o preço do plano, 409 sem preço', async () => {
    expect((await call(pedido.POST, 'POST', { as: leitorCookie, body: { plano: 'pro' } })).status).toBe(404);
    app.deps.flags.planosPagos = true;
    try {
      expect((await call(pedido.POST, 'POST', { body: { plano: 'pro' } })).status).toBe(401);
      const r = await call(pedido.POST, 'POST', { as: leitorCookie, body: { plano: 'pro', empresa: 'Empresa Exemplo' } });
      expect(r.status).toBe(201);
      expect(r.body.data).toMatchObject({ plano: 'pro', valor_centavos: 4990, periodicidade: 'mensal', estado: 'aberto' });
      const [row] = await app.db.select().from(schema.lnPedidos).where(eq(schema.lnPedidos.id, r.body.data.id));
      expect(row).toMatchObject({ provedor: 'manual', estado: 'aberto', email: 'leitor-pro@exemplo.test' });
      await call(stPlanos.PATCH, 'PATCH', { as: comercial, body: { slug: 'fornecedor_parceiro', nome: 'Parceiro', ativo: true } });
      const sem = await call(pedido.POST, 'POST', { as: leitorCookie, body: { plano: 'fornecedor_parceiro' } });
      expect(sem.status).toBe(409);
      expect(sem.body.error.message).toBe('Plano sem preço definido.');
      expect((await call(pedido.POST, 'POST', { as: leitorCookie, body: { plano: 'fornecedor_essencial' } })).status).toBe(404); // inativo
    } finally {
      app.deps.flags.planosPagos = false;
    }
  });

  it('baixa manual: pedido vira pago, cria assinatura ativa e liga ao pedido; pedidos somem do Studio com a cobrança desligada', async () => {
    expect((await call(stPedidos.GET, 'GET', { as: comercial })).status).toBe(404);
    app.deps.flags.planosPagos = true;
    try {
      const lista = await call(stPedidos.GET, 'GET', { as: comercial });
      const id = lista.body.data[0].id as string;
      const r = await call(stPedido.PATCH, 'PATCH', { as: comercial, params: { id }, body: { acao: 'baixa' } });
      expect(r.status).toBe(200);
      const [p] = await app.db.select().from(schema.lnPedidos).where(eq(schema.lnPedidos.id, id));
      expect(p!.estado).toBe('pago');
      expect(p!.assinaturaId).toBe(r.body.data.assinaturaId);
      const [a] = await app.db.select().from(schema.lnAssinaturas).where(eq(schema.lnAssinaturas.id, p!.assinaturaId!));
      expect(a).toMatchObject({ status: 'ativa', plano: 'pro', email: 'leitor-pro@exemplo.test' });
      expect(a!.fim!.toISOString()).toBe('2027-01-17T12:00:00.000Z');
      expect((await call(stPedido.PATCH, 'PATCH', { as: comercial, params: { id }, body: { acao: 'baixa' } })).status).toBe(409);
      expect((await call(stPedido.PATCH, 'PATCH', { as: editor, params: { id }, body: { acao: 'baixa' } })).status).toBe(403);
    } finally {
      app.deps.flags.planosPagos = false;
    }
  });
});

describe('acesso Pro', () => {
  it('concede por e-mail (liga ao leitor existente), suspende e cancela', async () => {
    const c = await call(stAssinaturas.POST, 'POST', { as: comercial, body: { email: 'Leitor-Pro@Exemplo.test', plano: 'pro', inicio: '2026-12-01' } });
    expect(c.status).toBe(201);
    expect(c.body.data.leitor).toBe(true);
    expect((await call(stAssinaturas.POST, 'POST', { as: comercial, body: { email: 'x@exemplo.test', plano: 'pro', inicio: '2026-12-10', fim: '2026-12-01' } })).status).toBe(400);
    const s = await call(stAssinatura.PATCH, 'PATCH', { as: comercial, params: { id: c.body.data.id }, body: { status: 'suspensa' } });
    expect(s.body.data.status).toBe('suspensa');
    expect((await call(stAssinatura.PATCH, 'PATCH', { as: comercial, params: { id: c.body.data.id }, body: { status: 'cancelada' } })).body.data.status).toBe('cancelada');
    const l = await call(stAssinaturas.GET, 'GET', { as: chefe });
    expect(l.body.data.some((a: { email: string; status: string }) => a.email === 'leitor-pro@exemplo.test' && a.status === 'cancelada')).toBe(true);
    expect((await call(stAssinaturas.POST, 'POST', { as: editor, body: { email: 'y@exemplo.test', plano: 'pro', inicio: '2026-12-01' } })).status).toBe(403);
  });
});

describe('exportar a base de programas', () => {
  it('401 sem sessão; com sessão (grátis) devolve CSV com fonte e verificado_em', async () => {
    expect((await baixar(exportar.GET, '/api/publico/programas/exportar')).status).toBe(401);
    const r = await baixar(exportar.GET, '/api/publico/programas/exportar', leitorCookie.cookie);
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('no-store');
    const [cab, linha] = r.texto.replace(/^\uFEFF/, '').split('\r\n');
    expect(cab!.split(',')).toEqual([...COLUNAS_BASE]);
    expect(cab).toContain('fonte');
    expect(cab).toContain('verificado_em');
    expect(linha).toContain('programa-base');
    expect(linha).toContain('https://programa.exemplo.test/regulamento');
  });

  it('com a cobrança ligada, só quem tem assinatura ativa', async () => {
    app.deps.flags.planosPagos = true;
    try {
      const outro = await entrar('sem-plano@exemplo.test');
      expect((await baixar(exportar.GET, '/api/publico/programas/exportar', outro.cookie)).status).toBe(401);
      await call(stAssinaturas.POST, 'POST', { as: comercial, body: { email: 'sem-plano@exemplo.test', plano: 'pro', inicio: '2026-12-01' } });
      expect((await baixar(exportar.GET, '/api/publico/programas/exportar', outro.cookie)).status).toBe(200);
    } finally {
      app.deps.flags.planosPagos = false;
    }
  });
});

describe('flag lnPro desligada', () => {
  it('toda rota pública e do Studio responde 404', async () => {
    app.deps.flags.lnPro = false;
    try {
      expect((await call(interesse.POST, 'POST', { body: pessoa })).status).toBe(404);
      expect((await call(planos.GET, 'GET')).status).toBe(404);
      expect((await call(pedido.POST, 'POST', { as: leitorCookie, body: { plano: 'pro' } })).status).toBe(404);
      expect((await baixar(exportar.GET, '/api/publico/programas/exportar', leitorCookie.cookie)).status).toBe(404);
      expect((await call(stPlanos.GET, 'GET', { as: comercial })).status).toBe(404);
      expect((await call(stAssinaturas.GET, 'GET', { as: comercial })).status).toBe(404);
      expect((await call(stInteresse.GET, 'GET', { as: comercial })).status).toBe(404);
    } finally {
      app.deps.flags.lnPro = true;
    }
  });
});
