// LN 2027, Fase 5 (flag lnPro): diretório de fornecedores do mercado de fidelidade.
//  Studio: cadastro sempre ligado a uma marca do módulo Marcas, soluções (lista fechada), cases, site, destaque pago e status;
//          publicar e despublicar são da chefia (fornecedores:publish). Pedidos de apresentação (leads 'fornecedor') e exportação.
//  Público: só publicados, nome oficial da marca, ordem SEMPRE alfabética pelo nome. O destaque pago só acende o selo "Patrocinado";
//           nunca muda a ordem. Pedido de apresentação funciona sem a Conta LN e não devolve dado pessoal.
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { audit, can, type Db } from '@ln/auth';
import { schema } from '@ln/db';
import { logoDe } from '@/app/(portal)/indicadores/_proposta/logos';
import { HttpError, exigirEscritaDoProprioSite, json, newId, parse, readBody, type RouteCtx, type RouteFn } from './http';
import { CamposLead, exportarLeads, leadsDoAlvo, leitorOpcional, limiteFormulario, registrarLead, respostaCsv, totaisDoAlvo } from './ln-leads';

const F = schema.lnFornecedores;
const M = schema.lnBrands;

export const SOLUCOES_FORNECEDOR = [
  'plataforma_fidelidade', 'gestao_de_pontos', 'marketplace_de_resgate', 'cashback', 'dados_e_analytics', 'crm_e_engajamento', 'consultoria', 'agencia', 'gift_cards', 'pagamentos',
] as const;
export type SolucaoFornecedor = (typeof SOLUCOES_FORNECEDOR)[number];

export const ROTULO_SOLUCAO: Record<SolucaoFornecedor, string> = {
  plataforma_fidelidade: 'Plataforma de fidelidade',
  gestao_de_pontos: 'Gestão de pontos',
  marketplace_de_resgate: 'Marketplace de resgate',
  cashback: 'Cashback',
  dados_e_analytics: 'Dados e analytics',
  crm_e_engajamento: 'CRM e engajamento',
  consultoria: 'Consultoria',
  agencia: 'Agência',
  gift_cards: 'Gift cards',
  pagamentos: 'Pagamentos',
};

export const STATUS_FORNECEDOR = ['rascunho', 'publicado', 'despublicado'] as const;
export type StatusFornecedor = (typeof STATUS_FORNECEDOR)[number];
export const MAX_CASES = 6;

export const ehSolucao = (v: unknown): v is SolucaoFornecedor => typeof v === 'string' && (SOLUCOES_FORNECEDOR as readonly string[]).includes(v);

/** Diretório ligado? (flag lnPro, a mesma do Pro e dos estudos). Desligada: público 404 e o módulo some do Studio. */
export const fornecedoresAtivos = (c: Pick<RouteCtx, 'deps'>): boolean => c.deps.flags.lnPro === true;

const naoEncontrado = () => new HttpError(404, 'NOT_FOUND', 'Fornecedor não encontrado.');
const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const Slug = z.string().regex(SLUG_RE, 'Use letras minúsculas, números e hífen.').max(60);
const Https = z.string().trim().url('Informe um endereço completo, começando com https://.').max(500)
  .refine((v) => v.startsWith('https://') && !/^https:\/\/[^/]*@/.test(v), 'Use só endereço https, sem usuário e senha.');
const HttpsOpc = Https.nullable().optional().or(z.literal('').transform(() => null));
const Solucoes = z.array(z.enum(SOLUCOES_FORNECEDOR)).max(SOLUCOES_FORNECEDOR.length).transform((l) => SOLUCOES_FORNECEDOR.filter((s) => l.includes(s)));
const Case = z.object({
  titulo: z.string().trim().min(2, 'Dê um título ao case.').max(120),
  resumo: z.string().trim().min(2, 'Escreva o resumo do case.').max(600),
  url: HttpsOpc,
}).strict().transform((c) => (c.url ? { titulo: c.titulo, resumo: c.resumo, url: c.url } : { titulo: c.titulo, resumo: c.resumo }));
const Cases = z.array(Case).max(MAX_CASES, `Até ${MAX_CASES} cases.`);
const Descricao = z.string().trim().min(10, 'Escreva a descrição com pelo menos 10 caracteres.').max(4000);

type FornecedorRow = typeof F.$inferSelect;
type MarcaRow = typeof M.$inferSelect;

/** Logo da marca: arquivo aprovado no módulo Marcas; senão o arquivo versionado do Market Data; senão null (a tela mostra o monograma). */
export function logoDaMarca(m: Pick<MarcaRow, 'slug' | 'status' | 'logoPath'>): string | null {
  if (m.status === 'aprovado' && m.logoPath) return m.logoPath;
  return logoDe(m.slug);
}

// ---------------------------------------------------------------------------
// Studio
// ---------------------------------------------------------------------------

async function carregar(db: Db, id: string): Promise<FornecedorRow> {
  const [r] = await db.select().from(F).where(eq(F.id, id));
  if (!r) throw naoEncontrado();
  return r;
}

async function exigirMarca(db: Db, brandId: string): Promise<MarcaRow> {
  const [m] = await db.select().from(M).where(eq(M.id, brandId));
  if (!m) throw new HttpError(400, 'MARCA', 'Escolha uma marca cadastrada no módulo Marcas.');
  return m;
}

const marcaResumo = (m: MarcaRow | undefined) => (m ? { id: m.id, slug: m.slug, nome: m.officialName, status: m.status, logo: logoDaMarca(m) } : null);

/** GET /api/studio/fornecedores (fornecedores:read): lista com a marca, os totais de pedidos e as marcas para o cadastro. */
export const listarFornecedoresStudio: RouteFn = async (_req, c) => {
  const db = c.deps.db;
  const [rows, marcas] = await Promise.all([db.select().from(F), db.select().from(M).orderBy(asc(M.officialName))]);
  const itens = await Promise.all(rows.map(async (r) => {
    const m = marcas.find((x) => x.id === r.brandId);
    return {
      id: r.id, slug: r.slug, status: r.status as StatusFornecedor, destaquePago: r.destaquePago, solucoes: r.solucoes, atualizadoEm: r.atualizadoEm.toISOString(),
      marca: marcaResumo(m), pedidos: await totaisDoAlvo(db, 'fornecedor', r.id),
    };
  }));
  itens.sort((a, b) => (a.marca?.nome ?? a.slug).localeCompare(b.marca?.nome ?? b.slug, 'pt-BR'));
  const indicadores = {
    publicados: itens.filter((i) => i.status === 'publicado').length,
    rascunhos: itens.filter((i) => i.status === 'rascunho').length,
    comDestaque: itens.filter((i) => i.destaquePago).length,
    pedidos: itens.reduce((s, i) => s + i.pedidos.total, 0),
  };
  return json({ data: { itens, indicadores, marcas: marcas.map((m) => ({ id: m.id, slug: m.slug, nome: m.officialName, status: m.status })) } });
};

const NovoFornecedor = z.object({
  brandId: z.string().trim().min(1, 'Escolha a marca.').max(80),
  slug: Slug,
  descricao: Descricao,
  solucoes: Solucoes.optional().default([]),
  cases: Cases.optional().default([]),
  site: HttpsOpc,
  destaquePago: z.boolean().optional().default(false),
}).strict();

/** POST /api/studio/fornecedores (fornecedores:create): nasce como rascunho. */
export const criarFornecedor: RouteFn = async (req, c) => {
  const b = await readBody(req, NovoFornecedor);
  const db = c.deps.db;
  await exigirMarca(db, b.brandId);
  const agora = c.deps.now();
  const id = newId();
  await db.insert(F).values({
    id, slug: b.slug, brandId: b.brandId, descricao: b.descricao, solucoes: b.solucoes, cases: b.cases, site: b.site ?? null, destaquePago: b.destaquePago,
    status: 'rascunho', criadoPor: c.session!.userId, criadoEm: agora, atualizadoEm: agora,
  });
  return json({ data: { id, slug: b.slug } }, 201);
};

/** GET /api/studio/fornecedores/[id] (fornecedores:read). */
export const detalharFornecedor: RouteFn = async (_req, c) => {
  const db = c.deps.db;
  const r = await carregar(db, c.params.id!);
  const [[m], marcas, pedidos] = await Promise.all([
    db.select().from(M).where(eq(M.id, r.brandId)),
    db.select({ id: M.id, slug: M.slug, nome: M.officialName, status: M.status }).from(M).orderBy(asc(M.officialName)),
    totaisDoAlvo(db, 'fornecedor', r.id),
  ]);
  return json({
    data: {
      id: r.id, slug: r.slug, brandId: r.brandId, descricao: r.descricao, solucoes: r.solucoes, cases: r.cases, site: r.site, destaquePago: r.destaquePago,
      status: r.status as StatusFornecedor, criadoEm: r.criadoEm.toISOString(), atualizadoEm: r.atualizadoEm.toISOString(), marca: marcaResumo(m), marcas, pedidos,
    },
  });
};

const EdicaoFornecedor = z.object({
  brandId: z.string().trim().min(1).max(80).optional(),
  slug: Slug.optional(),
  descricao: Descricao.optional(),
  solucoes: Solucoes.optional(),
  cases: Cases.optional(),
  site: HttpsOpc,
  destaquePago: z.boolean().optional(),
}).strict();

/**
 * PATCH /api/studio/fornecedores/[id] (fornecedores:update). Fornecedor publicado: só quem publica edita (a mudança vai direto ao ar);
 * os demais pedem à chefia ou esperam despublicar.
 */
export const editarFornecedor: RouteFn = async (req, c) => {
  const b = await readBody(req, EdicaoFornecedor);
  const db = c.deps.db;
  const r = await carregar(db, c.params.id!);
  if (r.status === 'publicado' && !can(c.session!.role, 'fornecedores', 'publish')) {
    throw new HttpError(409, 'PUBLICADO', 'Fornecedor publicado: só a chefia edita. Peça para despublicar antes de mudar.');
  }
  if (b.brandId !== undefined) await exigirMarca(db, b.brandId);
  const set: Partial<typeof F.$inferInsert> = { atualizadoEm: c.deps.now() };
  if (b.brandId !== undefined) set.brandId = b.brandId;
  if (b.slug !== undefined) set.slug = b.slug;
  if (b.descricao !== undefined) set.descricao = b.descricao;
  if (b.solucoes !== undefined) set.solucoes = b.solucoes;
  if (b.cases !== undefined) set.cases = b.cases;
  if (b.site !== undefined) set.site = b.site;
  if (b.destaquePago !== undefined) set.destaquePago = b.destaquePago;
  if (r.status === 'publicado' && b.solucoes !== undefined && b.solucoes.length === 0) {
    throw new HttpError(422, 'SEM_SOLUCAO', 'Fornecedor publicado precisa de pelo menos uma solução.');
  }
  await db.update(F).set(set).where(eq(F.id, r.id));
  return json({ data: { id: r.id, status: r.status, salvoEm: set.atualizadoEm!.toISOString() } });
};

/** DELETE /api/studio/fornecedores/[id] (fornecedores:delete): só rascunho sem pedidos (pedido é registro com dado pessoal). */
export const excluirFornecedor: RouteFn = async (_req, c) => {
  const db = c.deps.db;
  const r = await carregar(db, c.params.id!);
  if (r.status !== 'rascunho') throw new HttpError(409, 'NAO_RASCUNHO', 'Só rascunho pode ser excluído. Despublique e mantenha o registro.');
  if ((await totaisDoAlvo(db, 'fornecedor', r.id)).total > 0) throw new HttpError(409, 'COM_PEDIDOS', 'Fornecedor com pedidos de apresentação não pode ser excluído.');
  await db.delete(F).where(eq(F.id, r.id));
  return json(null, 204);
};

const Transicao = z.object({ para: z.enum(STATUS_FORNECEDOR) }).strict();

/** POST /api/studio/fornecedores/[id]/transicao (fornecedores:update): publicar e despublicar exigem fornecedores:publish. */
export const transitarFornecedor: RouteFn = async (req, c) => {
  const b = await readBody(req, Transicao);
  const db = c.deps.db;
  const r = await carregar(db, c.params.id!);
  const role = c.session!.role;
  if ((b.para === 'publicado' || b.para === 'despublicado' || r.status === 'publicado') && !can(role, 'fornecedores', 'publish')) {
    throw new HttpError(403, 'FORBIDDEN', 'Só a chefia publica ou despublica fornecedores.');
  }
  if (b.para === 'publicado') {
    if (!r.solucoes.length) throw new HttpError(422, 'TRANSICAO_RECUSADA', 'Para publicar, marque pelo menos uma solução.');
    await exigirMarca(db, r.brandId);
  }
  const agora = c.deps.now();
  await db.update(F).set({ status: b.para, atualizadoEm: agora }).where(eq(F.id, r.id));
  if (b.para !== r.status) {
    await audit(db, { actorId: c.session!.userId, actorRole: role, action: `ln.fornecedor_${b.para}`, resource: 'fornecedores', resourceId: r.id, ip: c.ip, at: agora });
  }
  return json({ data: { id: r.id, status: b.para } });
};

/** GET /api/studio/fornecedores/[id]/pedidos (leads:read): pedidos de apresentação recebidos (dado pessoal: só no Studio). */
export const listarPedidosFornecedor: RouteFn = async (_req, c) => {
  const r = await carregar(c.deps.db, c.params.id!);
  const linhas = await leadsDoAlvo(c.deps.db, 'fornecedor', r.id);
  return json({
    data: {
      totais: await totaisDoAlvo(c.deps.db, 'fornecedor', r.id),
      pedidos: linhas.map((l) => ({
        id: l.id, nome: l.nome, email: l.email, empresa: l.empresa, cargo: l.cargo, mensagem: l.mensagem, consentiu: l.consentimentoPatrocinador, vezes: l.vezes,
        criadoEm: l.criadoEm.toISOString(), atualizadoEm: l.atualizadoEm.toISOString(),
      })),
    },
  }, 200, { 'cache-control': 'no-store' });
};

/**
 * GET /api/studio/fornecedores/[id]/leads (leads:update): CSV dos pedidos. `?patrocinador=1` = arquivo para o fornecedor, SÓ com quem
 * consentiu. Toda exportação fica registrada.
 */
export const exportarPedidosFornecedor: RouteFn = async (_req, c) => {
  const r = await carregar(c.deps.db, c.params.id!);
  const paraPatrocinador = c.url.searchParams.get('patrocinador') === '1';
  const { csv } = await exportarLeads(c.deps.db, { origem: 'fornecedor', alvoId: r.id, atorId: c.session!.userId, paraPatrocinador }, c.deps.now());
  const dia = c.deps.now().toISOString().slice(0, 10);
  return respostaCsv(csv, `pedidos-${r.slug}${paraPatrocinador ? '-para-fornecedor' : ''}-${dia}.csv`);
};

// ---------------------------------------------------------------------------
// Público
// ---------------------------------------------------------------------------

export interface CasePublico { titulo: string; resumo: string; url: string | null }
export interface FornecedorResumo {
  slug: string; nome: string; logo: string | null; resumo: string; solucoes: SolucaoFornecedor[]; patrocinado: boolean;
}
export interface FornecedorPublico extends FornecedorResumo { descricao: string; cases: CasePublico[]; site: string | null }

const resumoDe = (t: string) => (t.length > 180 ? `${t.slice(0, 177).replace(/\s+\S*$/, '')}…` : t);

function publico(r: FornecedorRow, m: MarcaRow): FornecedorPublico {
  return {
    slug: r.slug, nome: m.officialName, logo: logoDaMarca(m), resumo: resumoDe(r.descricao), solucoes: r.solucoes.filter(ehSolucao), patrocinado: r.destaquePago,
    descricao: r.descricao, cases: r.cases.map((x) => ({ titulo: x.titulo, resumo: x.resumo, url: x.url ?? null })), site: r.site,
  };
}

/** Ordem do diretório: alfabética pelo nome oficial da marca (pt-BR), depois slug. O destaque pago não entra na conta. */
export const ordemAlfabetica = (a: Pick<FornecedorResumo, 'nome' | 'slug'>, b: Pick<FornecedorResumo, 'nome' | 'slug'>) =>
  a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }) || a.slug.localeCompare(b.slug);

/** Fornecedores publicados (opcionalmente de uma solução), em ordem alfabética. */
export async function lerFornecedoresPublicos(db: Db, solucao: SolucaoFornecedor | null): Promise<FornecedorResumo[]> {
  const rows = await db.select({ f: F, m: M }).from(F).innerJoin(M, eq(M.id, F.brandId)).where(eq(F.status, 'publicado'));
  return rows
    .filter(({ f }) => !solucao || f.solucoes.includes(solucao))
    .map(({ f, m }) => {
      const { slug, nome, logo, resumo, solucoes, patrocinado } = publico(f, m);
      return { slug, nome, logo, resumo, solucoes, patrocinado };
    })
    .sort(ordemAlfabetica);
}

export async function lerFornecedorPublico(db: Db, slug: string): Promise<FornecedorPublico | null> {
  if (!SLUG_RE.test(slug)) return null;
  const [r] = await db.select({ f: F, m: M }).from(F).innerJoin(M, eq(M.id, F.brandId)).where(and(eq(F.slug, slug), eq(F.status, 'publicado')));
  return r ? publico(r.f, r.m) : null;
}

const CACHE_PUBLICO = { 'cache-control': 'public, max-age=60, stale-while-revalidate=300' };

/** GET /api/publico/fornecedores?solucao= */
export const getFornecedoresPublicos: RouteFn = async (_req, c) => {
  if (!fornecedoresAtivos(c)) throw new HttpError(404, 'NOT_FOUND', 'Não encontrado.');
  const q = c.url.searchParams.get('solucao');
  const solucao = q ? parse(z.enum(SOLUCOES_FORNECEDOR), q) : null;
  const itens = await lerFornecedoresPublicos(c.deps.db, solucao);
  return json({ data: { fornecedores: itens, solucao, solucoes: SOLUCOES_FORNECEDOR.map((s) => ({ id: s, rotulo: ROTULO_SOLUCAO[s] })) } }, 200, CACHE_PUBLICO);
};

/** GET /api/publico/fornecedores/[slug] */
export const getFornecedorPublico: RouteFn = async (_req, c) => {
  if (!fornecedoresAtivos(c)) throw new HttpError(404, 'NOT_FOUND', 'Não encontrado.');
  const d = await lerFornecedorPublico(c.deps.db, c.params.slug ?? '');
  if (!d) throw naoEncontrado();
  return json({ data: d }, 200, CACHE_PUBLICO);
};

const PedidoApresentacao = CamposLead.extend({ mensagem: z.string().trim().max(2000, 'A mensagem pode ter até 2000 caracteres.').optional().transform((v) => v || null) }).strict();

/**
 * POST /api/publico/fornecedores/[slug]/apresentacao: pedido de apresentação. Sem Conta LN (nome, e-mail, empresa, cargo, mensagem);
 * com sessão, liga o leitor. Patrocinador do lead = marca do fornecedor; o consentimento só vale se a pessoa marcou. Responde 202
 * sem dado pessoal; nada é enviado por e-mail.
 */
export const pedirApresentacao: RouteFn = async (req, c) => {
  if (!fornecedoresAtivos(c)) throw new HttpError(404, 'NOT_FOUND', 'Não encontrado.');
  exigirEscritaDoProprioSite(req);
  await limiteFormulario(c, 'fornecedor-ip', c.ip);
  const b = await readBody(req, PedidoApresentacao);
  if (b.site) return json({ status: 'recebido' }, 202);
  const slug = c.params.slug ?? '';
  const [f] = SLUG_RE.test(slug) ? await c.deps.db.select({ id: F.id, brandId: F.brandId }).from(F).where(and(eq(F.slug, slug), eq(F.status, 'publicado'))) : [];
  if (!f) throw naoEncontrado();
  await limiteFormulario(c, 'fornecedor-email', b.email);
  const leitor = await leitorOpcional(req, c);
  const { site: _armadilha, mensagem, ...campos } = b;
  void _armadilha;
  await registrarLead(c.deps.db, { origem: 'fornecedor', alvoId: f.id, leitorId: leitor?.id ?? null, patrocinadorBrandId: f.brandId, mensagem, ...campos }, c.deps.now());
  return json({ status: 'recebido' }, 202);
};

