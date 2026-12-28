// LN 2027, Fase 5 (flag lnPro): estudos em PDF. PDF validado; download aberto exige formulário; estudo Pro sem sessão = 401;
// não publicado = 404; nenhum GET devolve o PDF; exportação para o patrocinador só com quem consentiu. Banco em memória; dados MOCK.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { schema } from '@ln/db';
import { COOKIE_LEITOR } from '@/lib/ln/conta';
import { hashToken, novoToken } from '@/lib/ln/conta-segredos';
import { call, makeApp, type Actor } from './testkit';
import { MAX_PDF, problemaDoPdf } from './ln-estudos';
import * as estudosStudio from '../studio/estudos/route';
import * as estudoStudio from '../studio/estudos/[id]/route';
import * as arquivoStudio from '../studio/estudos/[id]/arquivo/route';
import * as leadsStudio from '../studio/estudos/[id]/leads/route';
import * as estudosPub from '../publico/estudos/route';
import * as estudoPub from '../publico/estudos/[slug]/route';
import * as baixarPub from '../publico/estudos/[slug]/baixar/route';

type Handler = (req: Request, ctx?: { params?: Promise<Record<string, string>> }) => Promise<Response>;
const SITE = 'http://localhost:3000';
const PDF = new Uint8Array([...new TextEncoder().encode('%PDF-1.7\n'), ...Array.from({ length: 200 }, (_, i) => i % 251), ...new TextEncoder().encode('\n%%EOF')]);
const marcaPdf = new TextEncoder().encode('%PDF-');

let app: Awaited<ReturnType<typeof makeApp>>;
let chefe: Actor;
let editor: Actor;
let comercial: Actor;
let revisor: Actor;
let cookieLeitor = '';
const agora = new Date('2026-11-22T12:00:00Z');

/** Envio multipart como o navegador do Studio (mesmo site). */
async function multipart(h: Handler, metodo: string, campos: Record<string, string>, arquivo: Uint8Array | null, as: Actor, params: Record<string, string> = {}, nome = 'estudo.pdf') {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campos)) fd.set(k, v);
  if (arquivo) fd.set('arquivo', new File([arquivo as BlobPart], nome, { type: 'application/pdf' }));
  const res = await h(new Request(`${SITE}/api/studio/estudos`, { method: metodo, body: fd, headers: { origin: SITE, host: 'localhost:3000', 'x-forwarded-for': '10.9.0.2', cookie: as.cookie } }), { params: Promise.resolve(params) });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

/** POST de download (JSON, mesmo site); devolve os bytes quando é PDF. */
let seqIp = 0;
async function baixar(slug: string, corpo: unknown, cookie?: string, ip = `10.9.1.${++seqIp}`) {
  const res = await baixarPub.POST(new Request(`${SITE}/api/publico/estudos/${slug}/baixar`, {
    method: 'POST', body: JSON.stringify(corpo),
    headers: { 'content-type': 'application/json', origin: SITE, host: 'localhost:3000', 'x-forwarded-for': ip, ...(cookie ? { cookie } : {}) },
  }), { params: Promise.resolve({ slug }) });
  const bytes = new Uint8Array(await res.arrayBuffer());
  const pdf = res.headers.get('content-type') === 'application/pdf';
  return { status: res.status, headers: res.headers, bytes, body: pdf || !bytes.length ? null : JSON.parse(new TextDecoder().decode(bytes)) };
}

const ehPdf = (b: Uint8Array) => marcaPdf.every((x, i) => b[i] === x);

async function criar(slug: string, extra: Record<string, string> = {}) {
  const r = await multipart(estudosStudio.POST as Handler, 'POST', { titulo: `Estudo ${slug}`, slug, resumo: 'Resumo do estudo de exemplo com dados fictícios.', ...extra }, PDF, editor);
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.data.id as string;
}
const publicar = async (id: string) => expect((await call(estudoStudio.PATCH, 'PATCH', { params: { id }, body: { status: 'publicado' }, as: chefe })).status).toBe(200);

beforeAll(async () => {
  app = await makeApp({ lnPro: true });
  [chefe, editor, comercial, revisor] = [await app.actor('editor_chefe'), await app.actor('editor'), await app.actor('comercial'), await app.actor('revisor')];
  await app.db.insert(schema.lnBrands).values({ id: 'b-pat', slug: 'marca-exemplo', officialName: 'Marca Exemplo', status: 'pendente', createdAt: agora, updatedAt: agora } as never);
  // leitor da Conta LN com sessão (o acesso Pro é grátis com a cobrança desligada)
  await app.db.insert(schema.lnLeitores).values({ id: 'l-1', email: 'leitora@exemplo.test', nome: 'Leitora Exemplo', empresa: 'Empresa Exemplo', etapa: 5, criadoEm: agora, atualizadoEm: agora });
  const token = novoToken();
  await app.db.insert(schema.lnLeitorSessoes).values({ id: 's-1', leitorId: 'l-1', tokenHash: hashToken(token), criadaEm: agora, expiraEm: new Date('2027-01-01T00:00:00Z') });
  cookieLeitor = `${COOKIE_LEITOR}=${token}`;
}, 180_000);
afterAll(async () => app.close());

describe('PDF validado', () => {
  it('aceita só bytes que começam com %PDF- e até 20 MB', () => {
    expect(problemaDoPdf(PDF)).toBeNull();
    expect(problemaDoPdf(new Uint8Array())?.status).toBe(415);
    expect(problemaDoPdf(new TextEncoder().encode('<html>%PDF-'))?.status).toBe(415);
    expect(problemaDoPdf(new Uint8Array(MAX_PDF + 1).fill(0x25))?.status).toBe(413);
  });

  it('cadastro recusa arquivo que não é PDF e aceita o PDF, guardando nome, tamanho, sha256 e tipo', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    const ruim = await multipart(estudosStudio.POST as Handler, 'POST', { titulo: 'Falso', slug: 'falso', resumo: 'Resumo do estudo de exemplo.' }, png, editor, {}, 'falso.pdf');
    expect(ruim.status).toBe(415);
    expect(ruim.body.error.code).toBe('PDF_RECUSADO');
    const sem = await multipart(estudosStudio.POST as Handler, 'POST', { titulo: 'Sem', slug: 'sem-arquivo', resumo: 'Resumo do estudo de exemplo.' }, null, editor);
    expect(sem.status).toBe(400);
    expect(await app.db.select().from(schema.lnEstudos)).toHaveLength(0);

    const id = await criar('panorama-2027');
    const [a] = await app.db.select().from(schema.lnEstudoArquivos).where(eq(schema.lnEstudoArquivos.estudoId, id));
    expect(a!.tipo).toBe('application/pdf');
    expect(a!.tamanho).toBe(PDF.length);
    expect(a!.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(a!.nomeArquivo).toBe('estudo.pdf');
    const [e] = await app.db.select().from(schema.lnEstudos).where(eq(schema.lnEstudos.id, id));
    expect(e!.status).toBe('rascunho');
  });

  it('troca do arquivo valida de novo e atualiza o hash', async () => {
    const id = await criar('troca-arquivo');
    const [antes] = await app.db.select().from(schema.lnEstudoArquivos).where(eq(schema.lnEstudoArquivos.estudoId, id));
    expect((await multipart(arquivoStudio.PUT as Handler, 'PUT', {}, new TextEncoder().encode('não sou pdf'), editor, { id })).status).toBe(415);
    const novo = new Uint8Array([...PDF, 1, 2, 3]);
    const r = await multipart(arquivoStudio.PUT as Handler, 'PUT', {}, novo, editor, { id }, 'versao-2.pdf');
    expect(r.status).toBe(200);
    expect(r.body.data.tamanho).toBe(novo.length);
    expect(r.body.data.sha256).not.toBe(antes!.sha256);
  });
});

describe('status e permissões no Studio', () => {
  it('editor cria e edita, mas só a chefia publica e despublica; publicar grava publicadoEm', async () => {
    const id = await criar('so-chefia');
    expect((await call(estudoStudio.PATCH, 'PATCH', { params: { id }, body: { status: 'publicado' }, as: editor })).status).toBe(403);
    expect((await call(estudoStudio.PATCH, 'PATCH', { params: { id }, body: { titulo: 'Título revisto' }, as: editor })).status).toBe(200);
    const p = await call(estudoStudio.PATCH, 'PATCH', { params: { id }, body: { status: 'publicado' }, as: chefe });
    expect(p.status).toBe(200);
    expect(p.body.data.publicadoEm).toBe(agora.toISOString());
    expect((await call(estudoStudio.PATCH, 'PATCH', { params: { id }, body: { status: 'despublicado' }, as: editor })).status).toBe(403);
    expect((await call(estudoStudio.PATCH, 'PATCH', { params: { id }, body: { status: 'despublicado' }, as: chefe })).body.data.status).toBe('despublicado');
    expect((await call(estudosStudio.GET, 'GET', { as: revisor })).status).toBe(403);
    expect((await call(estudosStudio.GET, 'GET', { as: comercial })).status).toBe(200);
  });
});

describe('público', () => {
  let aberto = '';
  let pro = '';
  beforeAll(async () => {
    aberto = await criar('estudo-aberto', { patrocinadorBrandId: 'b-pat' });
    pro = await criar('estudo-pro', { acesso: 'pro' });
    await criar('estudo-rascunho');
    await publicar(aberto);
    await publicar(pro);
  });

  it('lista e detalhe só dos publicados, com patrocinador, e nunca o PDF', async () => {
    const l = await call(estudosPub.GET, 'GET', { path: '/api/publico/estudos' });
    expect(l.status).toBe(200);
    const slugs = l.body.data.estudos.map((e: { slug: string }) => e.slug);
    expect(slugs).toEqual(expect.arrayContaining(['estudo-aberto', 'estudo-pro']));
    expect(slugs).not.toContain('estudo-rascunho');
    const a = l.body.data.estudos.find((e: { slug: string }) => e.slug === 'estudo-aberto');
    expect(a.patrocinador).toEqual({ nome: 'Marca Exemplo', logo: null });
    expect(Object.keys(a).sort()).toEqual(['acesso', 'patrocinador', 'publicadoEm', 'resumo', 'slug', 'titulo']);
    const d = await call(estudoPub.GET, 'GET', { params: { slug: 'estudo-pro' } });
    expect(d.status).toBe(200);
    expect(d.body.data.acesso).toBe('pro');
    for (const r of [l, d]) {
      expect(r.headers.get('content-type')).toMatch(/json/);
      expect(JSON.stringify(r.body)).not.toMatch(/%PDF|sha256|conteudo|"id"/);
    }
    expect((await call(estudoPub.GET, 'GET', { params: { slug: 'estudo-rascunho' } })).status).toBe(404);
    // o Studio também não devolve os bytes
    expect(JSON.stringify((await call(estudoStudio.GET, 'GET', { params: { id: aberto }, as: chefe })).body)).not.toMatch(/%PDF|conteudo/);
  });

  it('estudo aberto exige o formulário e devolve o PDF como anexo, sem cache; repetir não duplica o lead', async () => {
    const vazio = await baixar('estudo-aberto', {});
    expect(vazio.status).toBe(400);
    expect(ehPdf(vazio.bytes)).toBe(false);
    const ok = await baixar('estudo-aberto', { nome: 'Ana Exemplo', email: 'Ana@Exemplo.test', empresa: 'Empresa Exemplo', consentimento_patrocinador: true });
    expect(ok.status).toBe(200);
    expect(ok.headers.get('content-type')).toBe('application/pdf');
    expect(ok.headers.get('content-disposition')).toBe('attachment; filename="estudo-aberto.pdf"');
    expect(ok.headers.get('cache-control')).toBe('no-store');
    expect(ok.bytes).toEqual(PDF);
    expect((await baixar('estudo-aberto', { nome: 'Ana Exemplo', email: 'ana@exemplo.test', consentimento_patrocinador: true })).status).toBe(200);
    const leads = await app.db.select().from(schema.lnLeads).where(eq(schema.lnLeads.alvoId, aberto));
    expect(leads).toHaveLength(1);
    expect(leads[0]!.origem).toBe('estudo');
    expect(leads[0]!.vezes).toBe(2);
    // armadilha de robô: não grava nem entrega o arquivo
    const robo = await baixar('estudo-aberto', { nome: 'Robô', email: 'robo@exemplo.test', site: 'x' });
    expect(robo.status).toBe(202);
    expect(ehPdf(robo.bytes)).toBe(false);
  });

  it('com sessão da Conta LN, o lead do estudo aberto leva o leitor', async () => {
    expect((await baixar('estudo-aberto', { nome: 'Leitora Exemplo', email: 'leitora@exemplo.test' }, cookieLeitor)).status).toBe(200);
    const [l] = await app.db.select().from(schema.lnLeads).where(eq(schema.lnLeads.email, 'leitora@exemplo.test'));
    expect(l!.leitorId).toBe('l-1');
  });

  it('estudo Pro sem sessão responde 401 e nunca o PDF; com sessão, PDF e lead com os dados do leitor', async () => {
    const sem = await baixar('estudo-pro', { nome: 'Ana Exemplo', email: 'ana@exemplo.test' });
    expect(sem.status).toBe(401);
    expect(sem.body.error.message).toBe('Entre na sua conta para baixar este estudo.');
    expect(ehPdf(sem.bytes)).toBe(false);
    const com = await baixar('estudo-pro', {}, cookieLeitor);
    expect(com.status).toBe(200);
    expect(ehPdf(com.bytes)).toBe(true);
    const [l] = await app.db.select().from(schema.lnLeads).where(eq(schema.lnLeads.alvoId, pro));
    expect(l).toMatchObject({ origem: 'estudo', leitorId: 'l-1', email: 'leitora@exemplo.test', nome: 'Leitora Exemplo', empresa: 'Empresa Exemplo' });
  });

  it('estudo Pro com a cobrança ligada exige assinatura ativa', async () => {
    app.deps.flags.planosPagos = true;
    try {
      expect((await baixar('estudo-pro', {}, cookieLeitor)).status).toBe(401);
    } finally {
      app.deps.flags.planosPagos = false;
    }
  });

  it('não publicado (rascunho ou despublicado) responde 404 no download', async () => {
    expect((await baixar('estudo-rascunho', { nome: 'Ana Exemplo', email: 'ana@exemplo.test' })).status).toBe(404);
    expect((await baixar('nao-existe', { nome: 'Ana Exemplo', email: 'ana@exemplo.test' })).status).toBe(404);
    const id = await criar('vai-sair');
    await publicar(id);
    expect((await baixar('vai-sair', { nome: 'Ana Exemplo', email: 'ana@exemplo.test' })).status).toBe(200);
    expect((await call(estudoStudio.PATCH, 'PATCH', { params: { id }, body: { status: 'despublicado' }, as: chefe })).status).toBe(200);
    expect((await baixar('vai-sair', { nome: 'Ana Exemplo', email: 'ana@exemplo.test' })).status).toBe(404);
  });

  it('data marcada: 404 até a hora, inclusive no download; publicar à mão antecipa', async () => {
    const id = await criar('com-data');
    await publicar(id);
    const marcar = (d: string) => app.db.update(schema.lnEstudos).set({ publicadoEm: new Date(d) }).where(eq(schema.lnEstudos.id, id));
    const naLista = async () => (await call(estudosPub.GET, 'GET', {})).body.data.estudos.some((e: { slug: string }) => e.slug === 'com-data');
    const detalhe = async () => (await call(estudoPub.GET, 'GET', { params: { slug: 'com-data' } })).status;
    const quem = { nome: 'Ana Exemplo', email: 'ana@exemplo.test' };
    await marcar(new Date(agora.getTime() + 1000).toISOString());
    expect([await naLista(), await detalhe(), (await baixar('com-data', quem)).status]).toEqual([false, 404, 404]);
    expect(await app.db.select().from(schema.lnLeads).where(eq(schema.lnLeads.alvoId, id))).toHaveLength(0);
    await marcar(agora.toISOString());
    expect([await naLista(), await detalhe(), (await baixar('com-data', quem)).status]).toEqual([true, 200, 200]);
    await marcar('2027-06-01T03:00:00Z');
    for (const status of ['despublicado', 'publicado']) await call(estudoStudio.PATCH, 'PATCH', { params: { id }, body: { status }, as: chefe });
    expect(await detalhe()).toBe(200);
  });

  it('download de outra origem é recusado', async () => {
    const res = await baixarPub.POST(new Request(`${SITE}/api/publico/estudos/estudo-aberto/baixar`, {
      method: 'POST', body: JSON.stringify({ nome: 'Ana Exemplo', email: 'ana@exemplo.test' }),
      headers: { 'content-type': 'application/json', origin: 'https://outro.exemplo.invalid', host: 'localhost:3000' },
    }), { params: Promise.resolve({ slug: 'estudo-aberto' }) });
    expect(res.status).toBe(403);
  });

  it('exportação: interna traz todos; para o patrocinador só quem consentiu e fica registrada; sem leads:update, 403', async () => {
    await baixar('estudo-aberto', { nome: 'Bruno Exemplo', email: 'bruno@exemplo.test', consentimento_patrocinador: false });
    const csv = async (as: Actor, patrocinador: boolean) => {
      const res = await leadsStudio.GET(new Request(`${SITE}/api/studio/estudos/${aberto}/leads${patrocinador ? '?patrocinador=1' : ''}`, { headers: { cookie: as.cookie } }), { params: Promise.resolve({ id: aberto }) });
      return { status: res.status, texto: await res.text(), headers: res.headers };
    };
    const interna = await csv(comercial, false);
    expect(interna.status).toBe(200);
    expect(interna.headers.get('cache-control')).toBe('no-store');
    expect(interna.texto).toContain('bruno@exemplo.test');
    expect(interna.texto).toContain('ana@exemplo.test');
    const pat = await csv(comercial, true);
    expect(pat.status).toBe(200);
    expect(pat.texto).toContain('ana@exemplo.test');
    expect(pat.texto).not.toContain('bruno@exemplo.test');
    expect(pat.texto).not.toContain('leitora@exemplo.test');
    const reg = await app.db.select().from(schema.lnLeadExportacoes).where(eq(schema.lnLeadExportacoes.alvoId, aberto));
    expect(reg.map((r) => [r.paraPatrocinador, r.quantidade]).sort()).toEqual([[false, 3], [true, 1]]);
    expect((await csv(editor, true)).status).toBe(403);
    expect((await csv(revisor, false)).status).toBe(403);
    // estudo sem patrocinador não tem exportação para patrocinador
    const r = await leadsStudio.GET(new Request(`${SITE}/api/studio/estudos/${pro}/leads?patrocinador=1`, { headers: { cookie: comercial.cookie } }), { params: Promise.resolve({ id: pro }) });
    expect(r.status).toBe(409);
    // lista do Studio com downloads e consentimentos
    const lista = await call(estudosStudio.GET, 'GET', { as: chefe });
    const item = lista.body.data.find((e: { id: string }) => e.id === aberto);
    expect(item).toMatchObject({ downloads: 3, consentimentos: 1, patrocinador: { id: 'b-pat', nome: 'Marca Exemplo' } });
  });

  it('flag lnPro desligada: rotas públicas respondem 404', async () => {
    app.deps.flags.lnPro = false;
    try {
      expect((await call(estudosPub.GET, 'GET', {})).status).toBe(404);
      expect((await call(estudoPub.GET, 'GET', { params: { slug: 'estudo-aberto' } })).status).toBe(404);
      expect((await baixar('estudo-aberto', { nome: 'Ana Exemplo', email: 'ana@exemplo.test' })).status).toBe(404);
    } finally {
      app.deps.flags.lnPro = true;
    }
  });
});
