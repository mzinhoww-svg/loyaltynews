// LN 2027, Fase 5 (flag lnPro): estudos em PDF (LN-5.03).
//  Studio: cadastro com o PDF (multipart), edição, troca do arquivo, rascunho/publicado/despublicado (publicar e despublicar exigem
//          estudos:publish) e exportação dos leads (leads:update; para o patrocinador só quem consentiu).
//  Público (flag lnPro desligada = 404): lista e detalhe dos publicados, SEM o arquivo; o PDF só sai pelo POST de download.
//          Estudo aberto: formulário obrigatório (nome e e-mail). Estudo Pro: exige acesso Pro (Conta LN; grátis enquanto a cobrança
//          está desligada) e grava o lead com os dados do leitor.
// PDF guardado no banco (ln_estudo_arquivos), nunca em URL pública. Dado pessoal nunca vai a log nem a resposta pública.
import { createHash } from 'node:crypto';
import { and, desc, eq, lte } from 'drizzle-orm';
import { z } from 'zod';
import { can, type Db } from '@ln/auth';
import { schema } from '@ln/db';
import { HttpError, exigirEscritaDoProprioSite, json, newId, readBody, type RouteCtx, type RouteFn } from './http';
import {
  CamposLead, cobrancaLigada, exportarLeads, leitorOpcional, limiteFormulario, registrarLead, respostaCsv, temAcessoPro, totaisDoAlvo,
} from './ln-leads';

const E = schema.lnEstudos;
const A = schema.lnEstudoArquivos;
const B = schema.lnBrands;

type EstudoRow = typeof E.$inferSelect;

export const ACESSOS_ESTUDO = ['aberto_com_cadastro', 'pro'] as const;
export type AcessoEstudo = (typeof ACESSOS_ESTUDO)[number];
export const STATUS_ESTUDO = ['rascunho', 'publicado', 'despublicado'] as const;
export type StatusEstudo = (typeof STATUS_ESTUDO)[number];

/** Limite do PDF (o banco confere o mesmo valor). */
export const MAX_PDF = 20 * 1024 * 1024;
const ASSINATURA_PDF = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

export const estudosAtivos = (c: Pick<RouteCtx, 'deps'>) => c.deps.flags.lnPro === true;
const naoEncontrado = () => new HttpError(404, 'NOT_FOUND', 'Estudo não encontrado.');

/** null quando os bytes são um PDF aceitável; senão a frase do erro. */
export function problemaDoPdf(bytes: Uint8Array): { status: 413 | 415; mensagem: string } | null {
  if (!bytes.length) return { status: 415, mensagem: 'O arquivo está vazio. Envie o PDF do estudo.' };
  if (bytes.length > MAX_PDF) return { status: 413, mensagem: 'O PDF passa de 20 MB. Reduza o arquivo e envie de novo.' };
  if (!ASSINATURA_PDF.every((b, i) => bytes[i] === b)) return { status: 415, mensagem: 'O arquivo não é um PDF. Envie o estudo em PDF.' };
  return null;
}

const nomeSeguro = (nome: string) => (nome.normalize('NFKD').replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 120) || 'estudo') + (/\.pdf$/i.test(nome) ? '' : '.pdf');

/** Lê e valida o PDF do campo `arquivo` de um multipart já lido. */
async function pdfDoForm(form: FormData): Promise<{ nome: string; bytes: Uint8Array }> {
  const f = form.get('arquivo');
  if (!(f instanceof File)) throw new HttpError(400, 'VALIDATION_ERROR', 'Envie o PDF do estudo no campo arquivo.');
  if (f.size > MAX_PDF) throw new HttpError(413, 'PAYLOAD_TOO_LARGE', 'O PDF passa de 20 MB. Reduza o arquivo e envie de novo.');
  const bytes = new Uint8Array(await f.arrayBuffer());
  const p = problemaDoPdf(bytes);
  if (p) throw new HttpError(p.status, p.status === 413 ? 'PAYLOAD_TOO_LARGE' : 'PDF_RECUSADO', p.mensagem);
  return { nome: nomeSeguro(f.name || 'estudo.pdf'), bytes };
}

async function lerMultipart(req: Request): Promise<FormData> {
  try {
    return await req.formData();
  } catch {
    throw new HttpError(400, 'INVALID_MULTIPART', 'Envie multipart/form-data com o campo arquivo.');
  }
}

async function gravarArquivo(db: Db, estudoId: string, pdf: { nome: string; bytes: Uint8Array }, agora: Date): Promise<void> {
  const valores = {
    nomeArquivo: pdf.nome, tipo: 'application/pdf', tamanho: pdf.bytes.length,
    sha256: createHash('sha256').update(pdf.bytes).digest('hex'), conteudo: Buffer.from(pdf.bytes), enviadoEm: agora,
  };
  await db.insert(A).values({ estudoId, ...valores }).onConflictDoUpdate({ target: A.estudoId, set: valores });
}

const Slug = z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use letras minúsculas, números e hífen.').max(80);
const Titulo = z.string().trim().min(3, 'Informe o título.').max(200);
const Resumo = z.string().trim().min(10, 'Escreva um resumo de pelo menos 10 caracteres.').max(2000);
const Patrocinador = z.string().trim().max(100).nullable().optional().transform((v) => (v === undefined ? undefined : v || null));

const NovoEstudo = z.object({
  titulo: Titulo, slug: Slug, resumo: Resumo, acesso: z.enum(ACESSOS_ESTUDO).default('aberto_com_cadastro'), patrocinadorBrandId: Patrocinador,
});
const EdicaoEstudo = z.object({
  titulo: Titulo.optional(), slug: Slug.optional(), resumo: Resumo.optional(), acesso: z.enum(ACESSOS_ESTUDO).optional(),
  patrocinadorBrandId: Patrocinador, status: z.enum(STATUS_ESTUDO).optional(),
}).strict();

async function exigirMarca(db: Db, brandId: string | null | undefined): Promise<void> {
  if (!brandId) return;
  const [m] = await db.select({ id: B.id }).from(B).where(eq(B.id, brandId)).limit(1);
  if (!m) throw new HttpError(422, 'VALIDATION_ERROR', 'Patrocinador não encontrado. Escolha uma marca cadastrada no módulo Marcas.');
}

async function carregar(db: Db, id: string): Promise<EstudoRow> {
  const [r] = await db.select().from(E).where(eq(E.id, id)).limit(1);
  if (!r) throw naoEncontrado();
  return r;
}

async function arquivoInfo(db: Db, estudoId: string) {
  const [a] = await db.select({ nome: A.nomeArquivo, tamanho: A.tamanho, sha256: A.sha256, enviadoEm: A.enviadoEm }).from(A).where(eq(A.estudoId, estudoId)).limit(1);
  return a ? { nome: a.nome, tamanho: a.tamanho, sha256: a.sha256, enviadoEm: a.enviadoEm.toISOString() } : null;
}

async function patrocinadores(db: Db): Promise<Map<string, typeof B.$inferSelect>> {
  return new Map((await db.select().from(B)).map((m) => [m.id, m]));
}

// ---------------------------------------------------------------------------
// Studio
// ---------------------------------------------------------------------------

export interface EstudoStudio {
  id: string; slug: string; titulo: string; resumo: string; acesso: AcessoEstudo; status: StatusEstudo; publicadoEm: string | null;
  patrocinador: { id: string; nome: string } | null; arquivo: { nome: string; tamanho: number; sha256: string; enviadoEm: string } | null;
  downloads: number; consentimentos: number; atualizadoEm: string;
}

async function paraStudio(db: Db, r: EstudoRow, marcas: Map<string, typeof B.$inferSelect>): Promise<EstudoStudio> {
  const m = r.patrocinadorBrandId ? marcas.get(r.patrocinadorBrandId) : undefined;
  const t = await totaisDoAlvo(db, 'estudo', r.id);
  return {
    id: r.id, slug: r.slug, titulo: r.titulo, resumo: r.resumo, acesso: r.acesso as AcessoEstudo, status: r.status as StatusEstudo,
    publicadoEm: r.publicadoEm?.toISOString() ?? null, patrocinador: m ? { id: m.id, nome: m.officialName } : null,
    arquivo: await arquivoInfo(db, r.id), downloads: t.total, consentimentos: t.comConsentimento, atualizadoEm: r.atualizadoEm.toISOString(),
  };
}

/** GET /api/studio/estudos (estudos:read): todos, com downloads e consentimentos. */
export const listarEstudos: RouteFn = async (_req, c) => {
  const db = c.deps.db;
  const rows = await db.select().from(E).orderBy(desc(E.atualizadoEm));
  const marcas = await patrocinadores(db);
  const itens: EstudoStudio[] = [];
  for (const r of rows) itens.push(await paraStudio(db, r, marcas));
  return json({ data: itens });
};

/** POST /api/studio/estudos (estudos:create, multipart): cria o rascunho com o PDF. */
export const criarEstudo: RouteFn = async (req, c) => {
  const form = await lerMultipart(req);
  const campo = (k: string) => { const v = form.get(k); return typeof v === 'string' ? v : undefined; };
  const r = NovoEstudo.safeParse({ titulo: campo('titulo'), slug: campo('slug'), resumo: campo('resumo'), acesso: campo('acesso') || undefined, patrocinadorBrandId: campo('patrocinadorBrandId') });
  if (!r.success) throw new HttpError(400, 'VALIDATION_ERROR', 'Entrada inválida.', r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  const pdf = await pdfDoForm(form);
  const db = c.deps.db;
  await exigirMarca(db, r.data.patrocinadorBrandId);
  const [existe] = await db.select({ id: E.id }).from(E).where(eq(E.slug, r.data.slug)).limit(1);
  if (existe) throw new HttpError(409, 'CONFLICT', 'Já existe um estudo com este endereço. Escolha outro.');
  const agora = c.deps.now();
  const id = newId();
  await db.transaction(async (tx) => {
    await tx.insert(E).values({
      id, slug: r.data.slug, titulo: r.data.titulo, resumo: r.data.resumo, acesso: r.data.acesso, patrocinadorBrandId: r.data.patrocinadorBrandId ?? null,
      status: 'rascunho', criadoPor: c.session!.userId, criadoEm: agora, atualizadoEm: agora,
    });
    await gravarArquivo(tx as unknown as Db, id, pdf, agora);
  });
  return json({ data: { id, slug: r.data.slug, status: 'rascunho' } }, 201);
};

/** GET /api/studio/estudos/[id] (estudos:read). Não devolve o PDF. */
export const detalharEstudo: RouteFn = async (_req, c) => {
  const r = await carregar(c.deps.db, c.params.id!);
  return json({ data: await paraStudio(c.deps.db, r, await patrocinadores(c.deps.db)) });
};

/** PATCH /api/studio/estudos/[id] (estudos:update): dados e status. Publicar e despublicar exigem estudos:publish. */
export const editarEstudo: RouteFn = async (req, c) => {
  const b = await readBody(req, EdicaoEstudo);
  const db = c.deps.db;
  const r = await carregar(db, c.params.id!);
  const de = r.status as StatusEstudo;
  const para = b.status ?? de;
  if (para !== de && (para === 'publicado' || de === 'publicado') && !can(c.session!.role, 'estudos', 'publish')) {
    throw new HttpError(403, 'FORBIDDEN', 'Só a chefia publica ou despublica estudos.');
  }
  if (para === 'publicado' && !(await arquivoInfo(db, r.id))) throw new HttpError(422, 'SEM_ARQUIVO', 'Envie o PDF antes de publicar.');
  if (b.slug && b.slug !== r.slug) {
    const [existe] = await db.select({ id: E.id }).from(E).where(eq(E.slug, b.slug)).limit(1);
    if (existe) throw new HttpError(409, 'CONFLICT', 'Já existe um estudo com este endereço. Escolha outro.');
  }
  await exigirMarca(db, b.patrocinadorBrandId);
  const agora = c.deps.now();
  const set: Partial<typeof E.$inferInsert> = { atualizadoEm: agora };
  if (b.titulo !== undefined) set.titulo = b.titulo;
  if (b.slug !== undefined) set.slug = b.slug;
  if (b.resumo !== undefined) set.resumo = b.resumo;
  if (b.acesso !== undefined) set.acesso = b.acesso;
  if (b.patrocinadorBrandId !== undefined) set.patrocinadorBrandId = b.patrocinadorBrandId;
  if (para !== de) {
    set.status = para;
    // publicar à mão um estudo com data marcada antecipa a saída
    if (para === 'publicado' && (!r.publicadoEm || r.publicadoEm > agora)) set.publicadoEm = agora;
  }
  await db.update(E).set(set).where(eq(E.id, r.id));
  return json({ data: await paraStudio(db, await carregar(db, r.id), await patrocinadores(db)) });
};

/** PUT /api/studio/estudos/[id]/arquivo (estudos:update, multipart): troca o PDF. */
export const trocarArquivoEstudo: RouteFn = async (req, c) => {
  const r = await carregar(c.deps.db, c.params.id!);
  const pdf = await pdfDoForm(await lerMultipart(req));
  const agora = c.deps.now();
  await gravarArquivo(c.deps.db, r.id, pdf, agora);
  await c.deps.db.update(E).set({ atualizadoEm: agora }).where(eq(E.id, r.id));
  return json({ data: await arquivoInfo(c.deps.db, r.id) });
};

/** GET /api/studio/estudos/[id]/leads (leads:update): CSV; ?patrocinador=1 só quem consentiu. Toda exportação fica registrada. */
export const exportarLeadsEstudo: RouteFn = async (_req, c) => {
  const r = await carregar(c.deps.db, c.params.id!);
  const paraPatrocinador = c.url.searchParams.get('patrocinador') === '1';
  if (paraPatrocinador && !r.patrocinadorBrandId) throw new HttpError(409, 'SEM_PATROCINADOR', 'Este estudo não tem patrocinador.');
  const e = await exportarLeads(c.deps.db, { origem: 'estudo', alvoId: r.id, atorId: c.session!.userId, paraPatrocinador }, c.deps.now());
  return respostaCsv(e.csv, `estudo-${r.slug}-${paraPatrocinador ? 'patrocinador' : 'leads'}.csv`);
};

// ---------------------------------------------------------------------------
// Público
// ---------------------------------------------------------------------------

export interface EstudoPublico {
  slug: string; titulo: string; resumo: string; acesso: AcessoEstudo; publicadoEm: string | null;
  patrocinador: { nome: string; logo: string | null } | null;
}

function paraPublico(r: EstudoRow, marcas: Map<string, typeof B.$inferSelect>): EstudoPublico {
  const m = r.patrocinadorBrandId ? marcas.get(r.patrocinadorBrandId) : undefined;
  return {
    slug: r.slug, titulo: r.titulo, resumo: r.resumo, acesso: r.acesso as AcessoEstudo, publicadoEm: r.publicadoEm?.toISOString() ?? null,
    patrocinador: m ? { nome: m.officialName, logo: m.status === 'aprovado' ? m.logoPath : null } : null,
  };
}

/** No ar = publicado e já no dia: publicado_em no futuro é data marcada, e até lá o estudo não existe para o leitor. */
const noAr = (agora: Date) => and(eq(E.status, 'publicado'), lte(E.publicadoEm, agora));

async function publicadoPorSlug(db: Db, slug: string, agora: Date): Promise<EstudoRow> {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) throw naoEncontrado();
  const [r] = await db.select().from(E).where(and(eq(E.slug, slug), noAr(agora))).limit(1);
  if (!r) throw naoEncontrado();
  return r;
}

/** GET /api/publico/estudos: estudos publicados, do mais recente ao mais antigo. Sem o arquivo. */
export const listarEstudosPublicos: RouteFn = async (_req, c) => {
  if (!estudosAtivos(c)) throw naoEncontrado();
  const rows = await c.deps.db.select().from(E).where(noAr(c.deps.now())).orderBy(desc(E.publicadoEm), E.titulo);
  const marcas = await patrocinadores(c.deps.db);
  return json({ data: { estudos: rows.map((r) => paraPublico(r, marcas)) } });
};

/** GET /api/publico/estudos/[slug]: o estudo publicado e o tamanho do PDF. Nunca o arquivo. */
export const estudoPublico: RouteFn = async (_req, c) => {
  if (!estudosAtivos(c)) throw naoEncontrado();
  const r = await publicadoPorSlug(c.deps.db, c.params.slug!, c.deps.now());
  const [a] = await c.deps.db.select({ tamanho: A.tamanho }).from(A).where(eq(A.estudoId, r.id)).limit(1);
  return json({ data: { ...paraPublico(r, await patrocinadores(c.deps.db)), tamanho: a?.tamanho ?? null } });
};

const CorpoDownload = z.record(z.string(), z.unknown());

/**
 * POST /api/publico/estudos/[slug]/baixar: registra o lead (origem 'estudo') e responde o PDF.
 *  Aberto: nome e e-mail obrigatórios no formulário; com sessão, leva o leitor.
 *  Pro: exige acesso Pro (sem ele, 401); o lead usa os dados do leitor e completa com o formulário o que a conta não tiver.
 */
export const baixarEstudo: RouteFn = async (req, c) => {
  if (!estudosAtivos(c)) throw naoEncontrado();
  exigirEscritaDoProprioSite(req);
  await limiteFormulario(c, 'estudo-ip', c.ip);
  const bruto = await readBody(req, CorpoDownload);
  if (typeof bruto.site === 'string' && bruto.site) return json({ status: 'recebido' }, 202);
  const db = c.deps.db;
  const agora = c.deps.now();
  const r = await publicadoPorSlug(db, c.params.slug!, agora);
  const leitor = await leitorOpcional(req, c);
  let dados: Record<string, unknown> = bruto;
  if (r.acesso === 'pro') {
    if (!(await temAcessoPro(db, leitor, agora, cobrancaLigada(c)))) throw new HttpError(401, 'UNAUTHENTICATED', 'Entre na sua conta para baixar este estudo.');
    const daConta = Object.fromEntries(Object.entries({ nome: leitor!.nome, email: leitor!.email, empresa: leitor!.empresa, cargo: leitor!.cargo }).filter(([, v]) => v));
    dados = { ...bruto, ...daConta };
  }
  const campos = CamposLead.safeParse(dados);
  if (!campos.success) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Preencha nome e e-mail para baixar o estudo.', campos.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  }
  await limiteFormulario(c, 'estudo-email', campos.data.email);
  const [arq] = await db.select().from(A).where(eq(A.estudoId, r.id)).limit(1);
  if (!arq) throw naoEncontrado();
  await registrarLead(db, { ...campos.data, origem: 'estudo', alvoId: r.id, leitorId: leitor?.id ?? null, patrocinadorBrandId: r.patrocinadorBrandId }, agora);
  return new Response(new Uint8Array(arq.conteudo), {
    status: 200,
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `attachment; filename="${r.slug}.pdf"`,
      'content-length': String(arq.tamanho),
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
};
