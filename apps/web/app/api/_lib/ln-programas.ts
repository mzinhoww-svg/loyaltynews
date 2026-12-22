// LN 2027, Fase 1 (DP-139): API da base de programas e marcas.
//  Studio: lista com contagens, criação, edição (autosave), fontes por bloco, transições do fluxo editorial, mudanças de programa,
//          marcas com upload de logo validado e aprovação.
//  Público: só a foto publicada de programa não exemplo, com a flag lnProgramas ligada (desligada = 404).
// Toda escrita é auditada; toda transição grava ln_revisions.
import { and, asc, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { audit, can, type Db } from '@ln/auth';
import { schema } from '@ln/db';
import { programById } from '@ln/intelligence';
import {
  BLOCOS, CATEGORIAS_MUDANCA, STATUS_EDITORIAL, TIPOS_PROGRAMA, blocosSemFonte, desatualizado, diffConteudo, fotoPublica, podeTransitar,
  type Bloco, type ConteudoPrograma, type FontePublica, type MarcaPublica, type ProgramaPublico, type StatusEditorial,
} from '@/lib/ln/programas';
import { comCache, esquecerCache } from '@/lib/cache-leitura';
import { getBlobStore, type BlobStore } from './blob';
import { HttpError, json, newId, readBody, type RouteCtx, type RouteFn } from './http';

const P = schema.lnPrograms;
const M = schema.lnBrands;
const S = schema.lnSources;
const L = schema.lnSourceLinks;
const C = schema.lnProgramChanges;
const R = schema.lnRevisions;
const N = schema.lnProgramNews;

type ProgramaRow = typeof P.$inferSelect;
type MarcaRow = typeof M.$inferSelect;

const Slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'letras minúsculas, números e hífen').max(60);
const Https = z.string().trim().url().max(500).refine((v) => v.startsWith('https://') && !/^https:\/\/[^/]*@/.test(v), 'só https, sem credencial');
const TextoOpc = (max: number) => z.string().trim().max(max).nullable().optional().transform((v) => (v ? v : null));

export function programasAtivo(c: RouteCtx): boolean {
  return c.deps.flags.lnProgramas === true;
}

const conteudo = (r: ProgramaRow): ConteudoPrograma => ({
  name: r.name, kind: r.kind as ConteudoPrograma['kind'], company: r.company, website: r.website, summary: r.summary, hasClub: r.hasClub, clubName: r.clubName,
  tiers: r.tiers, transferPartners: r.transferPartners, earnRules: r.earnRules, redeemRules: r.redeemRules, pointsValidity: r.pointsValidity, notes: r.notes,
});

async function fontesDoPrograma(db: Db, id: string, entity: 'program' | 'program_change' = 'program') {
  const rows = await db.select({ block: L.block, id: S.id, url: S.url, title: S.title, verifiedAt: S.verifiedAt, note: S.note })
    .from(L).innerJoin(S, eq(S.id, L.sourceId)).where(and(eq(L.entity, entity), eq(L.entityId, id))).orderBy(asc(S.verifiedAt));
  const porBloco: Partial<Record<Bloco, { id: string; url: string; titulo: string; verificadoEm: string; observacao: string | null }[]>> = {};
  for (const r of rows) (porBloco[r.block as Bloco] ??= []).push({ id: r.id, url: r.url, titulo: r.title, verificadoEm: r.verifiedAt.toISOString(), observacao: r.note });
  return porBloco;
}

async function revisao(db: Db, e: { entity: 'program' | 'brand' | 'program_change'; entityId: string; authorId: string; de: string; para: string; comentario?: string | null; diff?: unknown; at: Date }) {
  await db.insert(R).values({ id: newId(), entity: e.entity, entityId: e.entityId, authorId: e.authorId, fromStatus: e.de, toStatus: e.para, comment: e.comentario ?? null, diff: e.diff ?? null, createdAt: e.at });
}

const marcaPublica = (m: MarcaRow | null | undefined): MarcaPublica | null =>
  m ? { slug: m.slug, nome: m.officialName, logo: m.status === 'aprovado' ? m.logoPath : null, logoNegativo: m.status === 'aprovado' ? m.logoDarkPath : null } : null;

// ---------------------------------------------------------------------------
// Studio: programas
// ---------------------------------------------------------------------------

/** GET /api/studio/programas (programas:read): lista e indicadores do módulo. */
export const listarProgramas: RouteFn = async (_req, c) => {
  const rows = await c.deps.db.select().from(P).orderBy(asc(P.name));
  const marcas = await c.deps.db.select().from(M);
  const links = await c.deps.db.select({ entityId: L.entityId, block: L.block }).from(L).where(eq(L.entity, 'program'));
  const agora = c.deps.now();
  const itens = rows.map((r) => {
    const fontes: Partial<Record<Bloco, unknown[]>> = {};
    for (const l of links) if (l.entityId === r.id) (fontes[l.block as Bloco] ??= []).push(1);
    const semFonte = blocosSemFonte(conteudo(r), fontes);
    const marca = marcas.find((m) => m.id === r.brandId);
    return {
      id: r.id, slug: r.slug, nome: r.name, tipo: r.kind, status: r.status as StatusEditorial, noAr: r.published !== null, exemplo: r.example,
      atualizadoEm: r.updatedAt.toISOString(), verificadoEm: r.verifiedAt?.toISOString() ?? null, responsavel: r.ownerId,
      semFonte, desatualizado: r.published !== null && desatualizado(r.verifiedAt, agora),
      marca: marca ? { slug: marca.slug, nome: marca.officialName, status: marca.status, logo: marca.logoPath } : null,
    };
  });
  const indicadores = {
    publicados: itens.filter((i) => i.noAr).length,
    emRevisao: itens.filter((i) => i.status === 'em_revisao').length,
    rascunhos: itens.filter((i) => i.status === 'rascunho').length,
    semFonte: itens.filter((i) => i.semFonte.length > 0).length,
    desatualizados: itens.filter((i) => i.desatualizado).length,
  };
  return json({ data: { itens, indicadores } });
};

const NovoPrograma = z.object({ nome: z.string().trim().min(2).max(80), slug: Slug, tipo: z.enum(TIPOS_PROGRAMA) }).strict();

/** POST /api/studio/programas (programas:create): cria o rascunho (nome, slug, tipo). */
export const criarPrograma: RouteFn = async (req, c) => {
  const b = await readBody(req, NovoPrograma);
  const now = c.deps.now();
  const id = newId();
  await c.deps.db.insert(P).values({ id, slug: b.slug, name: b.nome, kind: b.tipo, status: 'rascunho', ownerId: c.session!.userId, updatedAt: now });
  await revisao(c.deps.db, { entity: 'program', entityId: id, authorId: c.session!.userId, de: 'rascunho', para: 'rascunho', comentario: 'Criado', at: now });
  return json({ data: { id, slug: b.slug } }, 201);
};

async function carregar(db: Db, id: string): Promise<ProgramaRow> {
  const [r] = await db.select().from(P).where(eq(P.id, id));
  if (!r) throw new HttpError(404, 'NOT_FOUND', 'Programa não encontrado.');
  return r;
}

/** GET /api/studio/programas/[id] (programas:read): conteúdo, fontes por bloco, mudanças, histórico, notícias e foto no ar. */
export const detalharPrograma: RouteFn = async (_req, c) => {
  const db = c.deps.db;
  const r = await carregar(db, c.params.id!);
  const [fontes, mudancas, historico, noticias, todos, marcas] = await Promise.all([
    fontesDoPrograma(db, r.id),
    db.select().from(C).where(eq(C.programId, r.id)).orderBy(desc(C.date)),
    db.select().from(R).where(and(eq(R.entity, 'program'), eq(R.entityId, r.id))).orderBy(desc(R.createdAt)),
    db.select().from(N).where(eq(N.programId, r.id)),
    db.select({ id: P.id, nome: P.name, slug: P.slug }).from(P).orderBy(asc(P.name)),
    db.select({ id: M.id, nome: M.officialName, slug: M.slug, status: M.status, logo: M.logoPath }).from(M).orderBy(asc(M.officialName)),
  ]);
  const fontesMud = await Promise.all(mudancas.map(async (m) => {
    const [s] = await db.select().from(S).where(eq(S.id, m.sourceId));
    return { id: m.id, data: m.date, categoria: m.category, resumo: m.summary, status: m.status, noticiaId: m.newsId, fonte: s ? { url: s.url, titulo: s.title } : null };
  }));
  return json({
    data: {
      id: r.id, slug: r.slug, status: r.status, exemplo: r.example, brandId: r.brandId, motorId: r.motorProgramId, conteudo: conteudo(r), fontes,
      semFonte: blocosSemFonte(conteudo(r), fontes), noAr: r.published as ProgramaPublico | null, atualizadoEm: r.updatedAt.toISOString(),
      verificadoEm: r.verifiedAt?.toISOString() ?? null, mudancas: fontesMud,
      historico: historico.map((h) => ({ id: h.id, de: h.fromStatus, para: h.toStatus, autor: h.authorId, comentario: h.comment, diff: h.diff, em: h.createdAt.toISOString() })),
      noticias: noticias.map((n) => n.newsId), programas: todos.filter((p) => p.id !== r.id), marcas,
    },
  });
};

const EdicaoPrograma = z.object({
  nome: z.string().trim().min(2).max(80).optional(),
  tipo: z.enum(TIPOS_PROGRAMA).optional(),
  brandId: z.string().max(80).nullable().optional(),
  empresa: TextoOpc(120), site: Https.nullable().optional().or(z.literal('').transform(() => null)), resumo: TextoOpc(280),
  temClube: z.boolean().nullable().optional(), nomeClube: TextoOpc(80),
  niveis: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
  parceiros: z.array(z.string().max(80)).max(40).optional(),
  acumulo: TextoOpc(4000), resgate: TextoOpc(4000), validade: TextoOpc(1000), observacoes: TextoOpc(2000),
  /** LN 2027, Fase 2: id do programa no motor do Intelligence (liga as campanhas). Ligação técnica: não abre versão nova. */
  motorId: z.string().trim().toLowerCase().regex(/^[a-z0-9]{2,30}$/).nullable().optional().or(z.literal('').transform(() => null)),
}).strict();

/**
 * PATCH /api/studio/programas/[id] (programas:update): autosave das colunas de trabalho. Em programa publicado, o status vai a
 * rascunho (nova versão) e a foto publicada segue no ar até a próxima publicação.
 */
export const editarPrograma: RouteFn = async (req, c) => {
  const b = await readBody(req, EdicaoPrograma);
  const db = c.deps.db;
  const r = await carregar(db, c.params.id!);
  if (b.motorId !== undefined) {
    if (b.motorId && !programById(b.motorId)) throw new HttpError(400, 'MOTOR', 'Programa desconhecido no motor do Intelligence.');
    if (b.motorId) {
      const [outro] = await db.select({ id: P.id, nome: P.name }).from(P).where(eq(P.motorProgramId, b.motorId));
      if (outro && outro.id !== r.id) throw new HttpError(409, 'MOTOR_EM_USO', `As campanhas desse programa já estão ligadas a ${outro.nome}.`);
    }
    await db.update(P).set({ motorProgramId: b.motorId }).where(eq(P.id, r.id));
    esquecerCache('programas:');
    esquecerCache('campanhas:'); // a base de campanhas guarda o endereço do programa
    if (Object.keys(b).length === 1) return json({ data: { id: r.id, status: r.status, salvoEm: c.deps.now().toISOString() } });
  }
  if (r.status === 'em_revisao' && !can(c.session!.role, 'programas', 'publish')) throw new HttpError(409, 'EM_REVISAO', 'Programa em revisão: espere a chefia devolver ou publicar.');
  const set: Partial<typeof P.$inferInsert> = {};
  if (b.nome !== undefined) set.name = b.nome;
  if (b.tipo !== undefined) set.kind = b.tipo;
  if (b.brandId !== undefined) set.brandId = b.brandId;
  if (b.empresa !== undefined) set.company = b.empresa;
  if (b.site !== undefined) set.website = b.site;
  if (b.resumo !== undefined) set.summary = b.resumo;
  if (b.temClube !== undefined) set.hasClub = b.temClube;
  if (b.nomeClube !== undefined) set.clubName = b.nomeClube;
  if (b.niveis !== undefined) set.tiers = b.niveis;
  if (b.parceiros !== undefined) set.transferPartners = b.parceiros.filter((x) => x !== r.id);
  if (b.acumulo !== undefined) set.earnRules = b.acumulo;
  if (b.resgate !== undefined) set.redeemRules = b.resgate;
  if (b.validade !== undefined) set.pointsValidity = b.validade;
  if (b.observacoes !== undefined) set.notes = b.observacoes;
  const now = c.deps.now();
  const novoStatus = r.status === 'publicado' || r.status === 'despublicado' ? 'rascunho' : r.status;
  const [n] = await db.update(P).set({ ...set, status: novoStatus, updatedAt: now }).where(eq(P.id, r.id)).returning();
  if (novoStatus !== r.status) {
    await revisao(db, { entity: 'program', entityId: r.id, authorId: c.session!.userId, de: r.status, para: novoStatus, comentario: 'Nova versão em edição; a publicada segue no ar.', at: now });
  }
  return json({ data: { id: r.id, status: n!.status, salvoEm: now.toISOString() } });
};

const NovaFonte = z.object({ bloco: z.enum(BLOCOS), url: Https, titulo: z.string().trim().min(2).max(200), observacao: TextoOpc(500) }).strict();

/** POST /api/studio/programas/[id]/fontes (programas:update): liga uma fonte oficial a um bloco; verificado_em = agora. */
export const adicionarFonte: RouteFn = async (req, c) => {
  const b = await readBody(req, NovaFonte);
  const db = c.deps.db;
  const r = await carregar(db, c.params.id!);
  const now = c.deps.now();
  const sid = newId();
  await db.insert(S).values({ id: sid, url: b.url, title: b.titulo, note: b.observacao, verifiedAt: now, verifiedBy: c.session!.userId });
  await db.insert(L).values({ sourceId: sid, entity: 'program', entityId: r.id, block: b.bloco });
  await db.update(P).set({ updatedAt: now }).where(eq(P.id, r.id));
  return json({ data: { id: sid, bloco: b.bloco } }, 201);
};

/** DELETE /api/studio/programas/[id]/fontes?fonte=&bloco= (programas:update). */
export const removerFonte: RouteFn = async (_req, c) => {
  const fonte = c.url.searchParams.get('fonte') ?? '';
  const bloco = c.url.searchParams.get('bloco') ?? '';
  const r = await carregar(c.deps.db, c.params.id!);
  const del = await c.deps.db.delete(L).where(and(eq(L.sourceId, fonte), eq(L.entity, 'program'), eq(L.entityId, r.id), eq(L.block, bloco))).returning();
  if (!del.length) throw new HttpError(404, 'NOT_FOUND', 'Fonte não encontrada neste bloco.');
  return json({ data: { removida: true } });
};

const Transicao = z.object({ para: z.enum(STATUS_EDITORIAL), comentario: TextoOpc(1000) }).strict();

/** Foto pública: parceiros publicados viram link; fontes por bloco; marca só com logo aprovado. */
async function montarFoto(db: Db, r: ProgramaRow, now: Date): Promise<ProgramaPublico> {
  const fontes = await fontesDoPrograma(db, r.id);
  const parceirosRows = r.transferPartners.length ? await db.select().from(P).where(inArray(P.id, r.transferPartners)) : [];
  const [marca] = r.brandId ? await db.select().from(M).where(eq(M.id, r.brandId)) : [];
  const fontesPub: Partial<Record<Bloco, FontePublica[]>> = {};
  for (const [b, l] of Object.entries(fontes)) fontesPub[b as Bloco] = l!.map(({ url, titulo, verificadoEm }) => ({ url, titulo, verificadoEm }));
  return fotoPublica({ ...conteudo(r), slug: r.slug }, {
    marca: marcaPublica(marca),
    parceiros: parceirosRows.map((p) => ({ slug: p.published && !p.example ? p.slug : null, nome: p.name })),
    fontes: fontesPub,
    verificadoEm: now.toISOString(),
    publicadoEm: (r.publishedAt ?? now).toISOString(),
  });
}

/** POST /api/studio/programas/[id]/transicao (programas:transition): enviar, devolver, publicar, despublicar, reabrir. */
export const transitarPrograma: RouteFn = async (req, c) => {
  const b = await readBody(req, Transicao);
  const db = c.deps.db;
  const r = await carregar(db, c.params.id!);
  const role = c.session!.role;
  const fontes = await fontesDoPrograma(db, r.id);
  const de = r.status as StatusEditorial;
  const ok = podeTransitar(de, b.para, { transition: can(role, 'programas', 'transition'), publish: can(role, 'programas', 'publish'), update: can(role, 'programas', 'update') }, {
    semFonte: blocosSemFonte(conteudo(r), fontes), comentario: b.comentario, exemplo: r.example,
  });
  if (!ok.ok) throw new HttpError(422, 'TRANSICAO_RECUSADA', ok.motivo);
  const now = c.deps.now();
  let diff: unknown = null;
  const set: Partial<typeof P.$inferInsert> = { status: b.para };
  if (b.para === 'publicado') {
    const foto = await montarFoto(db, r, now);
    const antes = (r.published as ProgramaPublico | null) ?? null;
    diff = antes ? diffConteudo(antes as unknown as Partial<ConteudoPrograma>, foto as unknown as Partial<ConteudoPrograma>) : null;
    Object.assign(set, { published: { ...foto, publicadoEm: (r.publishedAt ?? now).toISOString() }, publishedAt: r.publishedAt ?? now, verifiedAt: now });
  }
  if (b.para === 'despublicado') set.published = null;
  await db.update(P).set(set).where(eq(P.id, r.id));
  esquecerCache('programas:');
  esquecerCache('campanhas:');
  await revisao(db, { entity: 'program', entityId: r.id, authorId: c.session!.userId, de, para: b.para, comentario: b.comentario, diff, at: now });
  await audit(db, { actorId: c.session!.userId, actorRole: role, action: `ln.programa_${b.para}`, resource: 'programas', resourceId: r.id, ip: c.ip, at: now });
  return json({ data: { id: r.id, status: b.para } });
};

const NovaMudanca = z.object({
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), categoria: z.enum(CATEGORIAS_MUDANCA), resumo: z.string().trim().min(10).max(300),
  fonteUrl: Https, fonteTitulo: z.string().trim().min(2).max(200), noticiaId: z.string().max(80).nullable().optional(),
}).strict();

/** POST /api/studio/programas/[id]/mudancas (programas:update): mudança de regra com fonte obrigatória. Vai ao ar com a chefia. */
export const criarMudanca: RouteFn = async (req, c) => {
  const b = await readBody(req, NovaMudanca);
  const db = c.deps.db;
  const r = await carregar(db, c.params.id!);
  const now = c.deps.now();
  const sid = newId();
  await db.insert(S).values({ id: sid, url: b.fonteUrl, title: b.fonteTitulo, verifiedAt: now, verifiedBy: c.session!.userId });
  const id = newId();
  const status = can(c.session!.role, 'programas', 'publish') && !r.example ? 'publicado' : 'em_revisao';
  await db.insert(C).values({ id, programId: r.id, date: b.data, category: b.categoria, summary: b.resumo, sourceId: sid, newsId: b.noticiaId ?? null, status, example: r.example, createdAt: now });
  await db.insert(L).values({ sourceId: sid, entity: 'program_change', entityId: id, block: 'geral' });
  esquecerCache('programas:');
  await revisao(db, { entity: 'program_change', entityId: id, authorId: c.session!.userId, de: 'rascunho', para: status, at: now });
  return json({ data: { id, status } }, 201);
};

const MudancaTransicao = z.object({ para: z.enum(['publicado', 'despublicado']) }).strict();

/** POST /api/studio/programas/[id]/mudancas/[mudanca] (programas:publish): publicar ou retirar uma mudança. */
export const transitarMudanca: RouteFn = async (req, c) => {
  const b = await readBody(req, MudancaTransicao);
  const [m] = await c.deps.db.select().from(C).where(and(eq(C.id, c.params.mudanca!), eq(C.programId, c.params.id!)));
  if (!m) throw new HttpError(404, 'NOT_FOUND', 'Mudança não encontrada.');
  if (m.example && b.para === 'publicado') throw new HttpError(422, 'TRANSICAO_RECUSADA', 'Registro de exemplo nunca é publicado.');
  const now = c.deps.now();
  await c.deps.db.update(C).set({ status: b.para }).where(eq(C.id, m.id));
  esquecerCache('programas:');
  await revisao(c.deps.db, { entity: 'program_change', entityId: m.id, authorId: c.session!.userId, de: m.status, para: b.para, at: now });
  return json({ data: { id: m.id, status: b.para } });
};

const Noticias = z.object({ noticias: z.array(z.string().min(1).max(80)).max(50) }).strict();

/** PUT /api/studio/programas/[id]/noticias (programas:update): notícias confirmadas pelo redator. */
export const definirNoticias: RouteFn = async (req, c) => {
  const b = await readBody(req, Noticias);
  const r = await carregar(c.deps.db, c.params.id!);
  const now = c.deps.now();
  await c.deps.db.delete(N).where(eq(N.programId, r.id));
  if (b.noticias.length) await c.deps.db.insert(N).values([...new Set(b.noticias)].map((newsId) => ({ programId: r.id, newsId, confirmedBy: c.session!.userId, confirmedAt: now })));
  esquecerCache('programas:');
  return json({ data: { noticias: b.noticias.length } });
};

/** Sugestão automática de programas citados num texto (o redator confirma). Só nomes de 4+ letras, sem acento, palavra inteira. */
export function sugerirProgramas(texto: string, programas: { id: string; nome: string }[]): string[] {
  const norm = (s: string) => ` ${s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  const alvo = norm(texto);
  return programas.filter((p) => p.nome.length >= 4 && alvo.includes(norm(p.nome))).map((p) => p.id);
}

// ---------------------------------------------------------------------------
// Studio: marcas
// ---------------------------------------------------------------------------

export const listarMarcas: RouteFn = async (_req, c) => {
  const rows = await c.deps.db.select().from(M).orderBy(asc(M.officialName));
  const usadas = await c.deps.db.select({ brandId: P.brandId, n: sql<number>`count(*)::int` }).from(P).where(isNotNull(P.brandId)).groupBy(P.brandId);
  return json({
    data: rows.map((m) => ({
      id: m.id, slug: m.slug, nome: m.officialName, site: m.website, status: m.status, logo: m.logoPath, logoNegativo: m.logoDarkPath, logoMono: m.logoMonoPath,
      origem: m.logoOriginUrl, baixadoEm: m.downloadedAt, regras: m.manualRules, tamanhoMinimo: m.minSizePx, ondeProcurar: m.whereToLook,
      programas: usadas.find((u) => u.brandId === m.id)?.n ?? 0, atualizadoEm: m.updatedAt.toISOString(),
    })),
  });
};

const NovaMarca = z.object({ nome: z.string().trim().min(2).max(80), slug: Slug, site: Https.nullable().optional(), ondeProcurar: Https.nullable().optional() }).strict();

export const criarMarca: RouteFn = async (req, c) => {
  const b = await readBody(req, NovaMarca);
  const now = c.deps.now();
  const id = newId();
  await c.deps.db.insert(M).values({ id, slug: b.slug, officialName: b.nome, website: b.site ?? null, whereToLook: b.ondeProcurar ?? null, status: 'pendente', createdAt: now, updatedAt: now });
  await revisao(c.deps.db, { entity: 'brand', entityId: id, authorId: c.session!.userId, de: 'pendente', para: 'pendente', comentario: 'Cadastrada', at: now });
  return json({ data: { id } }, 201);
};

const EdicaoMarca = z.object({
  nome: z.string().trim().min(2).max(80).optional(), site: Https.nullable().optional(), origem: Https.nullable().optional(),
  baixadoEm: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(), regras: TextoOpc(1000), tamanhoMinimo: z.number().int().min(8).max(512).nullable().optional(),
  ondeProcurar: Https.nullable().optional(),
}).strict();

async function carregarMarca(db: Db, id: string): Promise<MarcaRow> {
  const [m] = await db.select().from(M).where(eq(M.id, id));
  if (!m) throw new HttpError(404, 'NOT_FOUND', 'Marca não encontrada.');
  return m;
}

export const editarMarca: RouteFn = async (req, c) => {
  const b = await readBody(req, EdicaoMarca);
  const m = await carregarMarca(c.deps.db, c.params.id!);
  const set: Partial<typeof M.$inferInsert> = { updatedAt: c.deps.now() };
  if (b.nome !== undefined) set.officialName = b.nome;
  if (b.site !== undefined) set.website = b.site;
  if (b.origem !== undefined) set.logoOriginUrl = b.origem;
  if (b.baixadoEm !== undefined) { set.downloadedAt = b.baixadoEm; set.downloadedBy = c.session!.userId; }
  if (b.regras !== undefined) set.manualRules = b.regras;
  if (b.tamanhoMinimo !== undefined) set.minSizePx = b.tamanhoMinimo;
  if (b.ondeProcurar !== undefined) set.whereToLook = b.ondeProcurar;
  // Mudar a origem de um logo aprovado volta a marca para pendente (nova conferência).
  if (m.status === 'aprovado' && (b.origem !== undefined || b.baixadoEm !== undefined)) set.status = 'pendente';
  await c.deps.db.update(M).set(set).where(eq(M.id, m.id));
  return json({ data: { id: m.id } });
};

const MAX_LOGO = 512 * 1024;
const VARIANTES = { principal: 'logo', negativo: 'logo-negativo', mono: 'logo-mono' } as const;

/** SVG seguro: sem script, sem manipulador de evento, sem javascript:, sem foreignObject e sem recurso externo. */
export function svgSeguro(texto: string): { ok: true } | { ok: false; motivo: string } {
  if (!/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(texto)) return { ok: false, motivo: 'O arquivo não é um SVG.' };
  if (/<script/i.test(texto)) return { ok: false, motivo: 'SVG com script não é aceito.' };
  if (/\son[a-z]+\s*=/i.test(texto)) return { ok: false, motivo: 'SVG com manipulador de evento (on...) não é aceito.' };
  if (/javascript:/i.test(texto) || /<foreignObject/i.test(texto) || /<!ENTITY/i.test(texto)) return { ok: false, motivo: 'SVG com conteúdo ativo não é aceito.' };
  if (/(?:xlink:)?href\s*=\s*["']\s*(?:https?:|\/\/|data:(?!image\/(?:png|jpeg)))/i.test(texto)) return { ok: false, motivo: 'SVG com recurso externo não é aceito.' };
  return { ok: true };
}

const ehPng = (b: Uint8Array) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;

function blobOf(c: RouteCtx): BlobStore {
  const blob = c.deps.blob === undefined ? getBlobStore() : c.deps.blob;
  if (!blob) throw new HttpError(503, 'NOT_CONFIGURED', 'Armazenamento de arquivos não configurado neste ambiente.');
  return blob;
}

/** POST /api/studio/marcas/[id]/logo (marcas:update, multipart: arquivo + variante): SVG ou PNG, até 512 KB, SVG sem conteúdo ativo. */
export const enviarLogo: RouteFn = async (req, c) => {
  const m = await carregarMarca(c.deps.db, c.params.id!);
  let form: FormData;
  try { form = await req.formData(); } catch { throw new HttpError(400, 'INVALID_MULTIPART', 'Envie multipart/form-data com o campo arquivo.'); }
  const file = form.get('arquivo');
  const variante = String(form.get('variante') ?? 'principal') as keyof typeof VARIANTES;
  if (!(file instanceof File)) throw new HttpError(400, 'VALIDATION_ERROR', 'Campo arquivo ausente.');
  if (!(variante in VARIANTES)) throw new HttpError(400, 'VALIDATION_ERROR', 'Variante inválida.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_LOGO) throw new HttpError(413, 'PAYLOAD_TOO_LARGE', 'Logo acima de 512 KB.');
  let ext: 'svg' | 'png';
  if (ehPng(bytes)) ext = 'png';
  else {
    const s = svgSeguro(new TextDecoder().decode(bytes));
    if (!s.ok) throw new HttpError(415, 'LOGO_RECUSADO', s.motivo);
    ext = 'svg';
  }
  const caminho = `/brands/${m.slug}/${VARIANTES[variante]}.${ext}`;
  await blobOf(c).put(caminho.slice(1), bytes, ext === 'svg' ? 'image/svg+xml' : 'image/png');
  const col = variante === 'principal' ? { logoPath: caminho } : variante === 'negativo' ? { logoDarkPath: caminho } : { logoMonoPath: caminho };
  // Arquivo novo = nova conferência: volta a pendente.
  await c.deps.db.update(M).set({ ...col, status: m.status === 'retirado' ? 'retirado' : 'pendente', updatedAt: c.deps.now() }).where(eq(M.id, m.id));
  return json({ data: { caminho } }, 201);
};

const MarcaTransicao = z.object({ para: z.enum(['aprovado', 'retirado', 'pendente']), comentario: TextoOpc(500) }).strict();

/** POST /api/studio/marcas/[id]/transicao (marcas:publish): aprovar exige arquivo, origem e data; retirar tira o logo do site. */
export const transitarMarca: RouteFn = async (req, c) => {
  const b = await readBody(req, MarcaTransicao);
  const m = await carregarMarca(c.deps.db, c.params.id!);
  if (b.para === 'aprovado' && (!m.logoPath || !m.logoOriginUrl || !m.downloadedAt)) {
    throw new HttpError(422, 'TRANSICAO_RECUSADA', 'Para aprovar, envie o arquivo e informe a URL oficial de onde ele foi baixado e a data do download.');
  }
  const now = c.deps.now();
  await c.deps.db.update(M).set({ status: b.para, updatedAt: now }).where(eq(M.id, m.id));
  await revisao(c.deps.db, { entity: 'brand', entityId: m.id, authorId: c.session!.userId, de: m.status, para: b.para, comentario: b.comentario, at: now });
  await audit(c.deps.db, { actorId: c.session!.userId, actorRole: c.session!.role, action: `ln.marca_${b.para}`, resource: 'marcas', resourceId: m.id, ip: c.ip, at: now });
  return json({ data: { id: m.id, status: b.para } });
};

/** Logo para a pré-visualização no Studio (qualquer status). */
export const logoNoStudio: RouteFn = async (_req, c) => {
  const m = await carregarMarca(c.deps.db, c.params.id!);
  const v = c.url.searchParams.get('variante') ?? 'principal';
  const caminho = v === 'negativo' ? m.logoDarkPath : v === 'mono' ? m.logoMonoPath : m.logoPath;
  if (!caminho) throw new HttpError(404, 'NOT_FOUND', 'Sem arquivo.');
  const o = await blobOf(c).get(caminho.slice(1));
  if (!o) throw new HttpError(404, 'NOT_FOUND', 'Arquivo não encontrado.');
  return new Response(o.bytes as BodyInit, { headers: { 'content-type': o.contentType, 'cache-control': 'private, no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'", 'x-content-type-options': 'nosniff' } });
};

/** GET /brands/[slug]/[arquivo] (público): só logo de marca aprovada. */
export async function logoPublico(db: Db, blob: BlobStore | null, slug: string, arquivo: string): Promise<Response> {
  const nao = new Response('Não encontrado', { status: 404 });
  if (!/^[a-z0-9-]+$/.test(slug) || !/^logo(-negativo|-mono)?\.(svg|png)$/.test(arquivo) || !blob) return nao;
  const [m] = await db.select().from(M).where(and(eq(M.slug, slug), eq(M.status, 'aprovado')));
  const caminho = `/brands/${slug}/${arquivo}`;
  if (!m || ![m.logoPath, m.logoDarkPath, m.logoMonoPath].includes(caminho)) return nao;
  const o = await blob.get(caminho.slice(1));
  if (!o) return nao;
  return new Response(o.bytes as BodyInit, { headers: { 'content-type': o.contentType, 'cache-control': 'public, max-age=3600', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'", 'x-content-type-options': 'nosniff' } });
}

/** Lista de pendências de logo (marcas sem aprovação), para o relatório e o Studio. */
export async function pendenciasDeLogo(db: Db) {
  return db.select({ slug: M.slug, nome: M.officialName, status: M.status, ondeProcurar: M.whereToLook, site: M.website }).from(M).where(sql`${M.status} <> 'aprovado'`).orderBy(asc(M.officialName));
}

// ---------------------------------------------------------------------------
// Público
// ---------------------------------------------------------------------------

export interface ListaPublica { programas: ProgramaPublico[]; atualizadoEm: string | null; mudaram30d: number }

/** Leitura pública: só foto publicada, nunca exemplo. Função separada para o teste de proteção contra exemplo. */
export async function lerProgramasPublicos(db: Db, agora: Date): Promise<ListaPublica> {
  // Foto no ar: segue publicada enquanto uma nova versão está em edição ou revisão; despublicar apaga a foto.
  const rows = await db.select({ id: P.id, published: P.published }).from(P).where(and(isNotNull(P.published), eq(P.example, false)));
  const programas = rows.map((r) => r.published as ProgramaPublico);
  const desde = new Date(agora.getTime() - 30 * 86_400_000).toISOString().slice(0, 10);
  const mud = rows.length
    ? await db.selectDistinct({ p: C.programId }).from(C).where(and(inArray(C.programId, rows.map((r) => r.id)), eq(C.status, 'publicado'), eq(C.example, false), sql`${C.date} >= ${desde}`))
    : [];
  const atualizadoEm = programas.map((p) => p.verificadoEm).sort().at(-1) ?? null;
  return { programas: programas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), atualizadoEm, mudaram30d: mud.length };
}

/** Lista do site, com cache de leitura (o dia entra na chave por causa de `mudaram30d`). Objeto compartilhado entre visitantes: não altere. */
export async function lerProgramasDoSite(db: Db, agora: Date): Promise<ListaPublica> {
  return (await comCache(`programas:lista:${agora.toISOString().slice(0, 10)}`, () => lerProgramasPublicos(db, agora)))!;
}

export interface MudancaPublica { data: string; categoria: string; resumo: string; fonte: { url: string; titulo: string } | null; noticiaId: string | null }
export interface DetalhePublico {
  programa: ProgramaPublico; mudancas: MudancaPublica[]; noticias: string[];
  /** LN 2027, Fase 2: id do programa no motor do Intelligence, para os blocos de campanhas. */
  motorId?: string | null;
}

export async function lerProgramaPublico(db: Db, slug: string): Promise<DetalhePublico | null> {
  const [r] = await db.select().from(P).where(and(eq(P.slug, slug), isNotNull(P.published), eq(P.example, false), sql`${P.status} <> 'despublicado'`));
  if (!r) return null;
  const [mud, noticias] = await Promise.all([
    db.select({ m: C, s: S }).from(C).leftJoin(S, eq(S.id, C.sourceId)).where(and(eq(C.programId, r.id), eq(C.status, 'publicado'), eq(C.example, false))).orderBy(desc(C.date)),
    db.select({ id: N.newsId }).from(N).where(eq(N.programId, r.id)),
  ]);
  return {
    programa: r.published as ProgramaPublico,
    mudancas: mud.map(({ m, s }) => ({ data: m.date, categoria: m.category, resumo: m.summary, fonte: s ? { url: s.url, titulo: s.title } : null, noticiaId: m.newsId })),
    noticias: noticias.map((n) => n.id),
    motorId: r.motorProgramId,
  };
}

export const getProgramasPublicos: RouteFn = async (_req, c) => {
  if (!programasAtivo(c)) throw new HttpError(404, 'NOT_FOUND', 'Não encontrado.');
  return json({ data: await lerProgramasDoSite(c.deps.db, c.deps.now()) }, 200, { 'cache-control': 'public, max-age=60, stale-while-revalidate=300' });
};

export const getProgramaPublico: RouteFn = async (_req, c) => {
  if (!programasAtivo(c)) throw new HttpError(404, 'NOT_FOUND', 'Não encontrado.');
  const slug = c.params.slug ?? '';
  const d = /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) && slug.length <= 60 ? await comCache(`programas:detalhe:${slug}`, () => lerProgramaPublico(c.deps.db, slug)) : null;
  if (!d) throw new HttpError(404, 'NOT_FOUND', 'Programa não encontrado.');
  return json({ data: d }, 200, { 'cache-control': 'public, max-age=60, stale-while-revalidate=300' });
};

