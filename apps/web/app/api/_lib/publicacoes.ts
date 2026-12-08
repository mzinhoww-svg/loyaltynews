// Módulo "Publicações" do Studio (L-14): leitura das matérias que já foram ao ar (publicadas, corrigidas ou despublicadas), da Fábrica e do CMS.
//   GET /api/studio/publicacoes?status=&origem=&limit=&offset=   → lista, da publicação mais recente para a mais antiga
//   GET /api/studio/publicacoes/:id                               → a publicação e o histórico (recibos, transições, casos de correção)
// Só leitura: sessão + MFA + `materias:read` (borda, como /api/materias). A despublicação NÃO é feita aqui: o Studio usa a rota que já existe
// (POST /api/materias/{id}/transicao, `materias:publish`, nota obrigatória), sem nenhuma regra nova nem atalho.
// Origem (interna, nunca vai ao leitor): 'fabrica' quando existe registro no CMS editorial com o mesmo id (ADR-017, mesma regra de
// editorial/published.ts) ou recibo emitido pela identidade de serviço da Fábrica; senão 'manual'.
// Nada de dado pessoal: o caso de correção sai sem requerente, contato ou texto; recibos saem sem o autor da checagem.
import { and, asc, count, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { schema } from '@ln/db';
import type { Db } from '@ln/auth';
import { urlPublicaDaMateria } from '../../../lib/studio/cms/url-publica';
import { fontePrincipal, fontesOfMany } from './articles';
import { FABRICA_SERVICE_ACTOR } from './editorial/servico-fabrica';
import { HttpError, json, Paging, parse, queryObject, type RouteFn } from './http';

/** Estados de quem já foi ao ar. */
export const ESTADOS_PUBLICACAO = ['publicado', 'corrigido', 'despublicado'] as const;
export type EstadoPublicacao = (typeof ESTADOS_PUBLICACAO)[number];
export type OrigemPublicacao = 'fabrica' | 'manual';

export interface PublicacaoLinha {
  id: string;
  slug: string;
  titulo: string;
  editoria: string;
  status: EstadoPublicacao;
  versao: number;
  publicadoEm: string | null;
  fonte: { nome: string; url: string } | null;
  linkCanonico: string;
  origem: OrigemPublicacao;
}

export interface ReciboHistorico { id: string; versao: number; emitidoEm: string; aprovador: string; checagens: { tipo: string; resultado: string }[] }
export interface TransicaoHistorico { id: string; de: string; para: string; at: string; nota: string | null; ator: string }
export interface CorrecaoHistorico { id: string; kind: string; state: string; receivedAt: string; aceita: boolean | null; avisoPublicadoEm: string | null }
export interface PublicacaoHistorico { publicacao: PublicacaoLinha; recibos: ReciboHistorico[]; transicoes: TransicaoHistorico[]; correcoes: CorrecaoHistorico[] }

const Query = z
  .object({
    status: z.enum(ESTADOS_PUBLICACAO).optional(),
    origem: z.enum(['fabrica', 'manual']).optional(),
  })
  .extend(Paging.shape);

/** Rótulo do ator interno: a identidade de serviço da Fábrica vira "Fábrica"; pessoa, o nome (nunca o e-mail). */
export const ROTULO_SERVICO_FABRICA = 'Fábrica';

const a = schema.articles;
const daFabricaSql = (): SQL =>
  sql`(exists (select 1 from ${schema.editorialArticle} where ${schema.editorialArticle.articleId} = ${a.id}) or exists (select 1 from ${schema.publicationReceipts} where ${schema.publicationReceipts.articleId} = ${a.id} and ${schema.publicationReceipts.aprovador} = ${FABRICA_SERVICE_ACTOR}))`;

/** Link canônico do portal (/noticia/{slug}); sem base configurada, o caminho relativo. */
export function linkCanonico(slug: string, env: Record<string, string | undefined> = process.env): string {
  return urlPublicaDaMateria(slug, env) || `/noticia/${encodeURIComponent(slug)}`;
}

async function origensDe(db: Db, ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const [ed, rc] = await Promise.all([
    db.select({ id: schema.editorialArticle.articleId }).from(schema.editorialArticle).where(inArray(schema.editorialArticle.articleId, ids)),
    db
      .select({ id: schema.publicationReceipts.articleId })
      .from(schema.publicationReceipts)
      .where(and(inArray(schema.publicationReceipts.articleId, ids), eq(schema.publicationReceipts.aprovador, FABRICA_SERVICE_ACTOR))),
  ]);
  return new Set([...ed.map((r) => r.id), ...rc.map((r) => r.id)]);
}

type Row = typeof schema.articles.$inferSelect;

async function linhas(db: Db, rows: Row[]): Promise<PublicacaoLinha[]> {
  const ids = rows.map((r) => r.id);
  const [fontes, fabrica] = await Promise.all([fontesOfMany(db, ids), origensDe(db, ids)]);
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    titulo: r.titulo,
    editoria: r.editoria,
    status: r.status as EstadoPublicacao,
    versao: r.versao,
    publicadoEm: r.publicadoEm ? r.publicadoEm.toISOString() : null,
    fonte: fontePrincipal(fontes.get(r.id) ?? []),
    linkCanonico: linkCanonico(r.slug),
    origem: fabrica.has(r.id) ? 'fabrica' : 'manual',
  }));
}

export const listPublicacoes: RouteFn = async (_req, c) => {
  const q = parse(Query, queryObject(c.url));
  const where = and(
    q.status ? eq(a.status, q.status) : inArray(a.status, [...ESTADOS_PUBLICACAO]),
    q.origem === 'fabrica' ? daFabricaSql() : q.origem === 'manual' ? sql`not ${daFabricaSql()}` : undefined,
  );
  const rows = await c.deps.db
    .select()
    .from(a)
    .where(where)
    .orderBy(sql`${a.publicadoEm} desc nulls last`, desc(a.criadoEm), asc(a.id))
    .limit(q.limit)
    .offset(q.offset);
  const [total] = await c.deps.db.select({ n: count() }).from(a).where(where);
  return json({ data: await linhas(c.deps.db, rows), total: total?.n ?? 0, limit: q.limit, offset: q.offset });
};

async function nomes(db: Db, ids: string[]): Promise<Map<string, string>> {
  const pessoas = [...new Set(ids.filter((x) => x !== FABRICA_SERVICE_ACTOR))];
  const out = new Map<string, string>([[FABRICA_SERVICE_ACTOR, ROTULO_SERVICO_FABRICA]]);
  if (!pessoas.length) return out;
  const rows = await db.select({ id: schema.user.id, name: schema.user.name }).from(schema.user).where(inArray(schema.user.id, pessoas));
  for (const r of rows) if (r.name?.trim()) out.set(r.id, r.name.trim());
  return out;
}

const checagensSemAutor = (v: unknown): { tipo: string; resultado: string }[] =>
  Array.isArray(v)
    ? v.flatMap((x) => (x && typeof x === 'object' && typeof (x as { tipo?: unknown }).tipo === 'string' ? [{ tipo: String((x as { tipo: string }).tipo), resultado: String((x as { resultado?: unknown }).resultado ?? '') }] : []))
    : [];

type CaseShape = { decision?: { accepted?: unknown }; notice?: { publishedAt?: unknown } };

export const getPublicacao: RouteFn = async (_req, c) => {
  const id = c.params.id ?? '';
  const db = c.deps.db;
  const [row] = await db.select().from(a).where(and(eq(a.id, id), inArray(a.status, [...ESTADOS_PUBLICACAO])));
  if (!row) throw new HttpError(404, 'NOT_FOUND', 'Publicação não encontrada.');
  const [[publicacao], recibos, transicoes, casos] = await Promise.all([
    linhas(db, [row]),
    db.select().from(schema.publicationReceipts).where(eq(schema.publicationReceipts.articleId, id)).orderBy(asc(schema.publicationReceipts.emitidoEm), asc(schema.publicationReceipts.versao)),
    db.select().from(schema.articleTransitions).where(eq(schema.articleTransitions.articleId, id)).orderBy(asc(schema.articleTransitions.at), asc(schema.articleTransitions.id)),
    db
      .select({ id: schema.editorialCorrection.id, kind: schema.editorialCorrection.kind, state: schema.editorialCorrection.state, receivedAt: schema.editorialCorrection.receivedAt, record: schema.editorialCorrection.record })
      .from(schema.editorialCorrection)
      .where(eq(schema.editorialCorrection.articleId, id))
      .orderBy(asc(schema.editorialCorrection.receivedAt)),
  ]);
  const quem = await nomes(db, [...recibos.map((r) => r.aprovador), ...transicoes.map((t) => t.actorId)]);
  const rotulo = (x: string) => quem.get(x) ?? 'usuário removido';
  const body: PublicacaoHistorico = {
    publicacao: publicacao!,
    recibos: recibos.map((r) => ({ id: r.id, versao: r.versao, emitidoEm: r.emitidoEm.toISOString(), aprovador: rotulo(r.aprovador), checagens: checagensSemAutor(r.checagens) })),
    transicoes: transicoes.map((t) => ({ id: t.id, de: t.de, para: t.para, at: t.at.toISOString(), nota: t.nota, ator: rotulo(t.actorId) })),
    correcoes: casos.map((k) => {
      const cs = ((k.record as { case?: CaseShape } | null)?.case ?? {}) as CaseShape;
      const aceita = typeof cs.decision?.accepted === 'boolean' ? cs.decision.accepted : null;
      return { id: k.id, kind: k.kind, state: k.state, receivedAt: k.receivedAt.toISOString(), aceita, avisoPublicadoEm: typeof cs.notice?.publishedAt === 'string' ? cs.notice.publishedAt : null };
    }),
  };
  return json({ data: body });
};
