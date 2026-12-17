// LN 2027, Fase 4 (flag lnPatrocinio): webinars com inscrição, patrocinador opcional e exportação de inscritos.
//  Público: só webinars fora de rascunho; o link da transmissão nunca sai em GET, só na resposta da inscrição de quem acabou de se
//           inscrever. Flag desligada = 404 em tudo. Inscrição funciona sem a Conta LN e leva o leitor quando há sessão.
//  Studio: rascunho, edição e status (agendado, ao_vivo, gravado, cancelado); sair de rascunho exige webinars:publish.
//          Exportação em CSV (leads:update), interna ou para o patrocinador (só quem consentiu), sempre registrada.
// Dado pessoal (nome, e-mail, empresa, cargo) nunca vai a log nem a resposta pública.
import { and, asc, desc, eq, inArray, ne } from 'drizzle-orm';
import { z } from 'zod';
import { can, type Db } from '@ln/auth';
import { schema } from '@ln/db';
import { textoPatrocinador } from '@/lib/ln/conta';
import { HttpError, exigirEscritaDoProprioSite, json, newId, readBody, type RouteCtx, type RouteFn } from './http';
import { CamposLead, exportarLeads, leitorOpcional, limiteFormulario, registrarLead, respostaCsv, totaisDoAlvo } from './ln-leads';

const W = schema.lnWebinars;
const B = schema.lnBrands;

export const STATUS_WEBINAR = ['rascunho', 'agendado', 'ao_vivo', 'gravado', 'cancelado'] as const;
export type StatusWebinar = (typeof STATUS_WEBINAR)[number];
export const ROTULO_STATUS_WEBINAR: Record<StatusWebinar, string> = {
  rascunho: 'Rascunho', agendado: 'Agendado', ao_vivo: 'Ao vivo', gravado: 'Gravado', cancelado: 'Cancelado',
};
/** Status que aceitam inscrição. */
const ABERTOS: readonly StatusWebinar[] = ['agendado', 'ao_vivo', 'gravado'];

type WebinarRow = typeof W.$inferSelect;
type MarcaRow = typeof B.$inferSelect;

export const webinarsAtivos = (c: Pick<RouteCtx, 'deps'>) => c.deps.flags.lnPatrocinio === true;
const naoEncontrado = () => new HttpError(404, 'NOT_FOUND', 'Webinar não encontrado.');
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export interface PatrocinadorPublico { slug: string; nome: string; logo: string | null }
export interface WebinarPublico {
  slug: string;
  titulo: string;
  descricao: string;
  inicio: string;
  duracaoMin: number;
  status: Exclude<StatusWebinar, 'rascunho'>;
  patrocinador: PatrocinadorPublico | null;
  /** Texto do consentimento ao patrocinador (o mesmo que fica guardado no lead), só quando há patrocinador. */
  consentimento: { texto: string; versao: string } | null;
}

const patrocinadorPublico = (m: MarcaRow | undefined): PatrocinadorPublico | null =>
  m ? { slug: m.slug, nome: m.officialName, logo: m.status === 'aprovado' ? m.logoPath : null } : null;

function publico(r: WebinarRow, m: MarcaRow | undefined): WebinarPublico {
  const p = patrocinadorPublico(m);
  return {
    slug: r.slug, titulo: r.titulo, descricao: r.descricao, inicio: r.inicio.toISOString(), duracaoMin: r.duracaoMin,
    status: r.status as WebinarPublico['status'], patrocinador: p, consentimento: p ? textoPatrocinador(p.nome) : null,
  };
}

async function marcasPorId(db: Db, ids: (string | null)[]): Promise<Map<string, MarcaRow>> {
  const lista = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  if (!lista.length) return new Map();
  const rows = await db.select().from(B).where(inArray(B.id, lista));
  return new Map(rows.map((m) => [m.id, m]));
}

/** Próximos (agendados ou ao vivo, ainda não encerrados) e gravados. Rascunho e cancelado ficam de fora. */
export async function webinaresPublicos(db: Db, agora: Date): Promise<{ proximos: WebinarPublico[]; gravados: WebinarPublico[] }> {
  const rows = await db.select().from(W).where(inArray(W.status, ['agendado', 'ao_vivo', 'gravado'])).orderBy(asc(W.inicio));
  const marcas = await marcasPorId(db, rows.map((r) => r.patrocinadorBrandId));
  const fim = (r: WebinarRow) => r.inicio.getTime() + r.duracaoMin * 60_000;
  const proximos = rows.filter((r) => r.status === 'ao_vivo' || (r.status === 'agendado' && fim(r) > agora.getTime()));
  const gravados = rows.filter((r) => r.status === 'gravado').reverse();
  const pub = (r: WebinarRow) => publico(r, r.patrocinadorBrandId ? marcas.get(r.patrocinadorBrandId) : undefined);
  return { proximos: proximos.map(pub), gravados: gravados.map(pub) };
}

/** Webinar fora de rascunho pelo slug (cancelado aparece com o status, para a página avisar). */
export async function webinarPorSlug(db: Db, slug: string): Promise<WebinarPublico | null> {
  if (!SLUG.test(slug)) return null;
  const [r] = await db.select().from(W).where(and(eq(W.slug, slug), ne(W.status, 'rascunho'))).limit(1);
  if (!r) return null;
  const marcas = await marcasPorId(db, [r.patrocinadorBrandId]);
  return publico(r, r.patrocinadorBrandId ? marcas.get(r.patrocinadorBrandId) : undefined);
}

// ---------------------------------------------------------------------------
// Público
// ---------------------------------------------------------------------------

const SEM_CACHE = { 'cache-control': 'no-store' };

/** GET /api/publico/webinars */
export const listarWebinarsPublicos: RouteFn = async (_req, c) => {
  if (!webinarsAtivos(c)) throw naoEncontrado();
  return json({ data: await webinaresPublicos(c.deps.db, c.deps.now()) }, 200, { 'cache-control': 'public, max-age=60, stale-while-revalidate=300' });
};

/** GET /api/publico/webinars/[slug] */
export const detalharWebinarPublico: RouteFn = async (_req, c) => {
  if (!webinarsAtivos(c)) throw naoEncontrado();
  const d = await webinarPorSlug(c.deps.db, c.params.slug ?? '');
  if (!d) throw naoEncontrado();
  return json({ data: d }, 200, { 'cache-control': 'public, max-age=60, stale-while-revalidate=300' });
};

/**
 * POST /api/publico/webinars/[slug]/inscricao: inscreve (ou atualiza a inscrição). 202 { status: 'inscrito', url_transmissao?, url_gravacao? }.
 * O link volta só para quem acabou de se inscrever: nunca está em GET. Rascunho, cancelado ou slug inexistente = 404.
 */
export const inscreverWebinar: RouteFn = async (req, c) => {
  if (!webinarsAtivos(c)) throw naoEncontrado();
  exigirEscritaDoProprioSite(req);
  await limiteFormulario(c, 'webinar-ip', c.ip);
  const slug = c.params.slug ?? '';
  const [w] = SLUG.test(slug) ? await c.deps.db.select().from(W).where(eq(W.slug, slug)).limit(1) : [];
  if (!w || !(ABERTOS as readonly string[]).includes(w.status)) throw naoEncontrado();
  const b = await readBody(req, CamposLead);
  if (b.site) return json({ status: 'inscrito' }, 202, SEM_CACHE);
  await limiteFormulario(c, 'webinar-email', b.email);
  const leitor = await leitorOpcional(req, c);
  await registrarLead(c.deps.db, { ...b, origem: 'webinar', alvoId: w.id, leitorId: leitor?.id ?? null, patrocinadorBrandId: w.patrocinadorBrandId }, c.deps.now());
  const corpo: Record<string, string> = { status: 'inscrito' };
  if (w.status === 'gravado') { if (w.urlGravacao) corpo.url_gravacao = w.urlGravacao; } else if (w.urlTransmissao) corpo.url_transmissao = w.urlTransmissao;
  return json(corpo, 202, SEM_CACHE);
};

// ---------------------------------------------------------------------------
// Studio
// ---------------------------------------------------------------------------

const Https = z.string().trim().url().max(500).refine((v) => v.startsWith('https://') && !/^https:\/\/[^/]*@/.test(v), 'Use um link https, sem usuário e senha.');
const LinkOpc = Https.nullable().optional().or(z.literal('').transform(() => null));
const Inicio = z.string().datetime({ offset: true }).transform((v) => new Date(v));

const NovoWebinar = z.object({
  titulo: z.string().trim().min(3).max(160),
  slug: z.string().regex(SLUG, 'Use letras minúsculas, números e hífen.').max(80),
  descricao: z.string().trim().min(10).max(4000),
  inicio: Inicio,
  duracaoMin: z.coerce.number().int().min(5).max(600),
  patrocinadorBrandId: z.string().max(80).nullable().optional().or(z.literal('').transform(() => null)),
  urlTransmissao: LinkOpc,
  urlGravacao: LinkOpc,
}).strict();

const EdicaoWebinar = NovoWebinar.partial().extend({ status: z.enum(STATUS_WEBINAR).optional() }).strict();

export interface WebinarStudio {
  id: string; slug: string; titulo: string; descricao: string; inicio: string; duracaoMin: number; status: StatusWebinar;
  patrocinador: { id: string; nome: string } | null; urlTransmissao: string | null; urlGravacao: string | null;
  inscritos: number; consentiram: number; atualizadoEm: string;
}

async function studio(db: Db, r: WebinarRow, marcas: Map<string, MarcaRow>): Promise<WebinarStudio> {
  const t = await totaisDoAlvo(db, 'webinar', r.id);
  const m = r.patrocinadorBrandId ? marcas.get(r.patrocinadorBrandId) : undefined;
  return {
    id: r.id, slug: r.slug, titulo: r.titulo, descricao: r.descricao, inicio: r.inicio.toISOString(), duracaoMin: r.duracaoMin, status: r.status as StatusWebinar,
    patrocinador: m ? { id: m.id, nome: m.officialName } : null, urlTransmissao: r.urlTransmissao, urlGravacao: r.urlGravacao,
    inscritos: t.total, consentiram: t.comConsentimento, atualizadoEm: r.atualizadoEm.toISOString(),
  };
}

async function marcasParaEscolha(db: Db) {
  return db.select({ id: B.id, nome: B.officialName }).from(B).where(ne(B.status, 'retirado')).orderBy(asc(B.officialName));
}

async function exigirMarca(db: Db, id: string | null | undefined): Promise<void> {
  if (!id) return;
  const [m] = await db.select({ id: B.id }).from(B).where(eq(B.id, id)).limit(1);
  if (!m) throw new HttpError(400, 'MARCA', 'Patrocinador desconhecido: escolha uma marca do módulo Marcas.');
}

async function carregar(db: Db, id: string): Promise<WebinarRow> {
  const [r] = await db.select().from(W).where(eq(W.id, id)).limit(1);
  if (!r) throw naoEncontrado();
  return r;
}

/** GET /api/studio/webinars (webinars:read): lista com inscritos e quantos consentiram, e as marcas para o patrocínio. */
export const listarWebinars: RouteFn = async (_req, c) => {
  const db = c.deps.db;
  const rows = await db.select().from(W).orderBy(desc(W.inicio));
  const marcas = await marcasPorId(db, rows.map((r) => r.patrocinadorBrandId));
  const itens = await Promise.all(rows.map((r) => studio(db, r, marcas)));
  return json({ data: { itens, marcas: await marcasParaEscolha(db) } });
};

/** POST /api/studio/webinars (webinars:create): cria o rascunho. */
export const criarWebinar: RouteFn = async (req, c) => {
  const b = await readBody(req, NovoWebinar);
  const db = c.deps.db;
  await exigirMarca(db, b.patrocinadorBrandId);
  const [ja] = await db.select({ id: W.id }).from(W).where(eq(W.slug, b.slug)).limit(1);
  if (ja) throw new HttpError(409, 'SLUG_EM_USO', 'Já existe um webinar com este endereço. Escolha outro.');
  const agora = c.deps.now();
  const id = newId();
  await db.insert(W).values({
    id, slug: b.slug, titulo: b.titulo, descricao: b.descricao, inicio: b.inicio, duracaoMin: b.duracaoMin, patrocinadorBrandId: b.patrocinadorBrandId ?? null,
    urlTransmissao: b.urlTransmissao ?? null, urlGravacao: b.urlGravacao ?? null, status: 'rascunho', criadoPor: c.session!.userId, criadoEm: agora, atualizadoEm: agora,
  });
  return json({ data: { id, slug: b.slug, status: 'rascunho' } }, 201);
};

/** GET /api/studio/webinars/[id] (webinars:read) */
export const detalharWebinar: RouteFn = async (_req, c) => {
  const db = c.deps.db;
  const r = await carregar(db, c.params.id!);
  const marcas = await marcasPorId(db, [r.patrocinadorBrandId]);
  return json({ data: { ...(await studio(db, r, marcas)), marcas: await marcasParaEscolha(db) } });
};

/** PATCH /api/studio/webinars/[id] (webinars:update): edita campos e status. Sair de rascunho (publicar) exige webinars:publish. */
export const editarWebinar: RouteFn = async (req, c) => {
  const b = await readBody(req, EdicaoWebinar);
  const db = c.deps.db;
  const r = await carregar(db, c.params.id!);
  if (b.status && b.status !== r.status && r.status === 'rascunho' && !can(c.session!.role, 'webinars', 'publish')) {
    throw new HttpError(403, 'FORBIDDEN', 'Publicar o webinar é da chefia. Deixe o rascunho pronto e peça a publicação.');
  }
  if (b.patrocinadorBrandId !== undefined) await exigirMarca(db, b.patrocinadorBrandId);
  // O consentimento guardado nomeia a marca: com quem já consentiu, trocar ou retirar o patrocinador mandaria os dados a outra empresa.
  if (b.patrocinadorBrandId !== undefined && (b.patrocinadorBrandId ?? null) !== r.patrocinadorBrandId && (await totaisDoAlvo(db, 'webinar', r.id)).comConsentimento > 0) {
    throw new HttpError(409, 'PATROCINADOR_COM_CONSENTIMENTO', 'Já há inscritos que autorizaram o compartilhamento com o patrocinador atual. Para outra marca, crie outro webinar.');
  }
  if (b.slug && b.slug !== r.slug) {
    const [ja] = await db.select({ id: W.id }).from(W).where(eq(W.slug, b.slug)).limit(1);
    if (ja) throw new HttpError(409, 'SLUG_EM_USO', 'Já existe um webinar com este endereço. Escolha outro.');
  }
  const set: Partial<typeof W.$inferInsert> = {};
  for (const k of ['titulo', 'slug', 'descricao', 'inicio', 'duracaoMin', 'patrocinadorBrandId', 'urlTransmissao', 'urlGravacao', 'status'] as const) {
    if (b[k] !== undefined) (set as Record<string, unknown>)[k] = b[k];
  }
  const agora = c.deps.now();
  const [n] = await db.update(W).set({ ...set, atualizadoEm: agora }).where(eq(W.id, r.id)).returning();
  return json({ data: { id: r.id, status: n!.status, salvoEm: agora.toISOString() } });
};

/** GET /api/studio/webinars/[id]/leads[?patrocinador=1] (leads:update): CSV dos inscritos; para o patrocinador, só quem consentiu. */
export const exportarInscritos: RouteFn = async (_req, c) => {
  const db = c.deps.db;
  const r = await carregar(db, c.params.id!);
  const paraPatrocinador = c.url.searchParams.get('patrocinador') === '1';
  if (paraPatrocinador && !r.patrocinadorBrandId) throw new HttpError(409, 'SEM_PATROCINADOR', 'Este webinar não tem patrocinador.');
  const { csv } = await exportarLeads(db, { origem: 'webinar', alvoId: r.id, atorId: c.session!.userId, paraPatrocinador }, c.deps.now());
  return respostaCsv(csv, `webinar-${r.slug}-${paraPatrocinador ? 'patrocinador' : 'inscritos'}.csv`);
};
