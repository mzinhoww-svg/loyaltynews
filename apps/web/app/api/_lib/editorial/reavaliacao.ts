// Fila de revisão das matérias barradas reavaliadas (pedido do proprietário, 17/12/2026: reprocessamento editorial não destrutivo).
// Lê `editorial_reavaliacao` (nota 0–100 gravada pelo worker, sem modelo) e grava DECISÕES em `editorial_reavaliacao_decisao`
// (somente-acréscimo; vale a mais recente). Nada aqui publica: "aprovar" só marca a matéria para voltar à Fábrica, que repete a
// triagem, a checagem e a revisão de sempre dentro do teto diário. Cada decisão também vai para a trilha editorial_audit.
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { apiError } from '@ln/contracts';
import { authorizeEditorial as authorize, isEditorialErr as isErr, NOTA_VERSAO, type ApiResponse, type HandlerCtx } from '@ln/editorial';
import type { Db } from '@ln/auth';

export const DECISOES_REAVALIACAO = ['aprovar', 'recusar', 'monitorar'] as const;
export type DecisaoReavaliacao = (typeof DECISOES_REAVALIACAO)[number];
export const REAVALIACAO_AUDIT_ACAO = 'editorial.reavaliacao.decisao';

type Ctx = HandlerCtx & { db: Db };
type Linhas<R> = { rows: R[] };
const rows = async <R>(db: Db, q: ReturnType<typeof sql>): Promise<R[]> => ((await db.execute(q)) as unknown as Linhas<R>).rows;

const fail = (status: number, code: string, msg: string): ApiResponse<never> => ({ status, body: apiError(code as never, msg) });
const failAuth = (e: ReturnType<typeof apiError>): ApiResponse<never> => ({ status: e.error.code === 'FORBIDDEN' ? 403 : 401, body: e });

const Filtro = z.object({
  proposta: z.enum(['reentrada', 'revisao', 'monitorar', 'descartar']).optional(),
  faixa: z.enum(['alta', 'relevante', 'monitoramento', 'descarte']).optional(),
  editoria: z.string().max(20).optional(),
  motivo: z.string().max(40).optional(),
  fonte: z.string().max(80).optional(),
  decisao: z.enum(['pendente', 'aprovar', 'recusar', 'monitorar', 'reentrou', 'reentrada_falhou']).optional(),
  q: z.string().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
});

export interface ItemReavaliacao {
  articleId: string; nota: number; faixa: string; proposta: string; editoria: string; secundarias: string[]; motivoOriginal: string;
  titulo: string; url: string; fonte: string; sourceId: string; publicadoNaFonte: string | null; provisoria: boolean; antiga: boolean;
  justificativa: string; oportunidade: string; empresas: string[]; tags: string[]; decisao: string | null; decididoEm: string | null; decididoPor: string | null;
}
export interface Indicadores {
  versao: string; total: number;
  porFaixa: Record<string, number>; porProposta: Record<string, number>; porMotivo: Record<string, number>; porEditoria: Record<string, number>;
  porFonte: Array<{ sourceId: string; total: number; recuperaveis: number }>; porDecisao: Record<string, number>;
}

/** Última decisão por matéria (CTE reaproveitada nas consultas). */
const ULTIMA = sql`ultima AS (SELECT DISTINCT ON (article_id) article_id, decisao, usuario, at FROM editorial_reavaliacao_decisao ORDER BY article_id, id DESC)`;

function onde(f: z.infer<typeof Filtro>) {
  const c = [sql`r.versao = ${NOTA_VERSAO}`];
  if (f.proposta) c.push(sql`r.proposta = ${f.proposta}`);
  if (f.faixa) c.push(sql`r.faixa = ${f.faixa}`);
  if (f.editoria) c.push(sql`r.editoria = ${f.editoria}`);
  if (f.motivo) c.push(sql`r.motivo_original = ${f.motivo}`);
  if (f.fonte) c.push(sql`r.source_id = ${f.fonte}`);
  if (f.decisao === 'pendente') c.push(sql`u.decisao IS NULL`);
  else if (f.decisao) c.push(sql`u.decisao = ${f.decisao}`);
  if (f.q) c.push(sql`(r.record->'original'->>'titulo') ILIKE ${`%${f.q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`}`);
  return sql.join(c, sql` AND `);
}

const contagem = (linhas: Array<{ k: string | null; n: string | number }>): Record<string, number> =>
  Object.fromEntries(linhas.map((l) => [l.k ?? 'pendente', Number(l.n)]));

export async function indicadoresReavaliacao(db: Db): Promise<Indicadores> {
  const v = NOTA_VERSAO;
  const por = (col: string) => rows<{ k: string; n: string }>(db, sql`SELECT ${sql.raw(col)} AS k, count(*) AS n FROM editorial_reavaliacao WHERE versao = ${v} GROUP BY 1`);
  const [faixa, proposta, motivo, editoria, fonte, decisao] = await Promise.all([
    por('faixa'), por('proposta'), por('motivo_original'), por('editoria'),
    rows<{ source_id: string; total: string; rec: string }>(db, sql`SELECT source_id, count(*) AS total, count(*) FILTER (WHERE nota >= 60) AS rec FROM editorial_reavaliacao WHERE versao = ${v} GROUP BY 1 ORDER BY 3 DESC, 2 DESC LIMIT 20`),
    rows<{ k: string | null; n: string }>(db, sql`WITH ${ULTIMA} SELECT u.decisao AS k, count(*) AS n FROM editorial_reavaliacao r LEFT JOIN ultima u ON u.article_id = r.article_id WHERE r.versao = ${v} GROUP BY 1`),
  ]);
  const pf = contagem(faixa);
  return {
    versao: v, total: Object.values(pf).reduce((a, b) => a + b, 0),
    porFaixa: pf, porProposta: contagem(proposta), porMotivo: contagem(motivo), porEditoria: contagem(editoria),
    porFonte: fonte.map((f) => ({ sourceId: f.source_id, total: Number(f.total), recuperaveis: Number(f.rec) })), porDecisao: contagem(decisao),
  };
}

export async function listReavaliacao(ctx: Ctx, input: unknown): Promise<ApiResponse<{ indicadores: Indicadores; items: ItemReavaliacao[]; total: number; limit: number; offset: number }>> {
  const a = authorize(ctx, 'queue.list'); if (isErr(a)) return failAuth(a);
  const p = Filtro.safeParse(input ?? {});
  if (!p.success) return fail(400, 'INVALID_INPUT', 'filtro inválido');
  const f = p.data;
  const w = onde(f);
  type Row = { article_id: string; nota: number; faixa: string; proposta: string; editoria: string; source_id: string; motivo_original: string; record: unknown; decisao: string | null; usuario: string | null; dat: string | null };
  const [lista, tot, indicadores] = await Promise.all([
    rows<Row>(ctx.db, sql`WITH ${ULTIMA} SELECT r.article_id, r.nota, r.faixa, r.proposta, r.editoria, r.source_id, r.motivo_original, r.record, u.decisao, u.usuario, u.at AS dat
      FROM editorial_reavaliacao r LEFT JOIN ultima u ON u.article_id = r.article_id WHERE ${w}
      ORDER BY r.nota DESC, r.article_id LIMIT ${f.limit} OFFSET ${f.offset}`),
    rows<{ n: string }>(ctx.db, sql`WITH ${ULTIMA} SELECT count(*) AS n FROM editorial_reavaliacao r LEFT JOIN ultima u ON u.article_id = r.article_id WHERE ${w}`),
    indicadoresReavaliacao(ctx.db),
  ]);
  const items = lista.map((r): ItemReavaliacao => {
    const rec = (typeof r.record === 'string' ? JSON.parse(r.record) : r.record) as {
      original: { titulo: string; url: string; fonte: string; publicadoNaFonte: string | null };
      nota: { secundarias: string[]; provisoria: boolean; antiga: boolean; justificativa: string; oportunidade: string; empresas: string[]; tags: string[] };
    };
    return {
      articleId: r.article_id, nota: Number(r.nota), faixa: r.faixa, proposta: r.proposta, editoria: r.editoria, secundarias: rec.nota.secundarias,
      motivoOriginal: r.motivo_original, titulo: rec.original.titulo, url: rec.original.url, fonte: rec.original.fonte, sourceId: r.source_id,
      publicadoNaFonte: rec.original.publicadoNaFonte, provisoria: rec.nota.provisoria, antiga: rec.nota.antiga, justificativa: rec.nota.justificativa,
      oportunidade: rec.nota.oportunidade, empresas: rec.nota.empresas, tags: rec.nota.tags,
      decisao: r.decisao, decididoEm: r.dat ? new Date(r.dat).toISOString() : null, decididoPor: r.usuario,
    };
  });
  return { status: 200, body: { indicadores, items, total: Number(tot[0]?.n ?? 0), limit: f.limit, offset: f.offset } };
}

const Decisao = z.object({
  articleIds: z.array(z.string().min(1).max(200)).min(1).max(100),
  decisao: z.enum(DECISOES_REAVALIACAO),
  motivo: z.string().trim().max(500).optional(),
});

export async function decidirReavaliacao(ctx: Ctx, input: unknown): Promise<ApiResponse<{ registradas: number; ignoradas: string[] }>> {
  const a = authorize(ctx, 'article.review'); if (isErr(a)) return failAuth(a);
  const p = Decisao.safeParse(input);
  if (!p.success) return fail(400, 'INVALID_INPUT', 'informe de 1 a 100 matérias e a decisão (aprovar, recusar ou monitorar)');
  const { decisao, motivo } = p.data;
  const ids = [...new Set(p.data.articleIds)];
  const existentes = new Set((await rows<{ article_id: string }>(ctx.db, sql`SELECT article_id FROM editorial_reavaliacao WHERE versao = ${NOTA_VERSAO} AND article_id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`)).map((r) => r.article_id));
  const at = ctx.now().toISOString();
  let registradas = 0;
  for (const id of ids) {
    if (!existentes.has(id)) continue;
    await ctx.db.execute(sql`INSERT INTO editorial_reavaliacao_decisao (article_id, decisao, usuario, motivo, at) VALUES (${id}, ${decisao}, ${a.userId}, ${motivo ?? null}, ${at})`);
    await ctx.store.appendAudit({ at, userId: a.userId, action: REAVALIACAO_AUDIT_ACAO, target: id, detail: JSON.stringify({ decisao, versao: NOTA_VERSAO, ...(motivo ? { motivo } : {}) }) });
    registradas++;
  }
  return { status: 200, body: { registradas, ignoradas: ids.filter((i) => !existentes.has(i)) } };
}

// ---------- planilha completa (pedido do proprietário, 17/12/2026: "a lista de tudo, com coluna de aprovados ou não") ----------
export interface LinhaPlanilha {
  articleId: string; nota: number; faixa: string; proposta: string; editoria: string; secundarias: string; motivoOriginal: string;
  titulo: string; url: string; fonte: string; publicadoNaFonte: string | null; provisoria: boolean; antiga: boolean;
  justificativa: string; oportunidade: string; empresas: string; decisao: string | null;
}

/** Todas as linhas da versão atual (até 20 mil), da maior nota para a menor; só os campos da planilha, lidos no banco. */
export async function exportarReavaliacao(ctx: Ctx, input: unknown): Promise<ApiResponse<{ items: LinhaPlanilha[] }>> {
  const a = authorize(ctx, 'queue.list'); if (isErr(a)) return failAuth(a);
  const p = Filtro.safeParse({ ...((input ?? {}) as object), limit: 1, offset: 0 });
  if (!p.success) return fail(400, 'INVALID_INPUT', 'filtro inválido');
  type Row = { article_id: string; nota: number; faixa: string; proposta: string; editoria: string; source_id: string; motivo_original: string; decisao: string | null;
    titulo: string | null; url: string | null; fonte: string | null; publicado: string | null; sec: string | null; prov: string | null; antiga: string | null; just: string | null; oport: string | null; emp: string | null };
  const lista = await rows<Row>(ctx.db, sql`WITH ${ULTIMA} SELECT r.article_id, r.nota, r.faixa, r.proposta, r.editoria, r.source_id, r.motivo_original, u.decisao,
      r.record->'original'->>'titulo' AS titulo, r.record->'original'->>'url' AS url, r.record->'original'->>'fonte' AS fonte,
      r.record->'original'->>'publicadoNaFonte' AS publicado, (r.record->'nota'->'secundarias')::text AS sec, r.record->'nota'->>'provisoria' AS prov,
      r.record->'nota'->>'antiga' AS antiga, r.record->'nota'->>'justificativa' AS just, r.record->'nota'->>'oportunidade' AS oport, (r.record->'nota'->'empresas')::text AS emp
    FROM editorial_reavaliacao r LEFT JOIN ultima u ON u.article_id = r.article_id WHERE ${onde(p.data)}
    ORDER BY r.nota DESC, r.article_id LIMIT 20000`);
  const lst = (j: string | null): string => { try { const v = JSON.parse(j ?? '[]') as unknown; return Array.isArray(v) ? v.join(', ') : ''; } catch { return ''; } };
  return { status: 200, body: { items: lista.map((r) => ({
    articleId: r.article_id, nota: Number(r.nota), faixa: r.faixa, proposta: r.proposta, editoria: r.editoria, secundarias: lst(r.sec), motivoOriginal: r.motivo_original,
    titulo: r.titulo ?? '', url: r.url ?? '', fonte: r.fonte ?? r.source_id, publicadoNaFonte: r.publicado, provisoria: r.prov === 'true', antiga: r.antiga === 'true',
    justificativa: r.just ?? '', oportunidade: r.oport ?? '', empresas: lst(r.emp), decisao: r.decisao,
  })) } };
}
