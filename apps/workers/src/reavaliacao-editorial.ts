// Reavaliação das matérias barradas (pedido do proprietário, 17/12/2026: "reprocessamento editorial e recuperação de notícias rejeitadas").
//  - NÃO destrutiva: lê `editorial_article` (status bloqueado) e só ACRESCENTA uma linha por matéria e versão do classificador em
//    `editorial_reavaliacao` (tabela somente-acréscimo). O registro original, a decisão e o motivo ficam como estavam.
//  - Sem modelo e sem custo: nota 0–100 determinística (packages/editorial/src/rules/nota-editorial.ts), com justificativa por critério.
//  - Não publica nada. A proposta (reentrada, revisao, monitorar, descartar) só ordena a fila de revisão do Studio.
//  - Leitura em páginas de 50 pelo article_id (nunca a tabela inteira na memória: incidentes de 17/12) e idempotente por (matéria, versão):
//    a segunda passada só pega as barradas novas. Trava consultiva: duas instâncias não rodam juntas.
//  - LN_REAVALIACAO_EDITORIAL=off desliga. Roda na subida e a cada LN_REAVALIACAO_INTERVALO_H horas (padrão 6). Logs: só contagens.
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { NOTA_VERSAO, notaEditorial, planilhaReavaliacaoCsv, SEED_SOURCES, SourceRegistry, sourcePriority, type LinhaPlanilhaReav } from '@ln/editorial';
import type { FaixaNota, PropostaNota } from '@ln/editorial';
import { sql } from 'drizzle-orm';

const LOCK_KEY = 'ln:reavaliacao-editorial';

type Query = <R = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: R[] }>;
export interface ReavaliacaoConnection { db: { query: Query }; release: () => void }

export type ReavaliacaoResult =
  | { status: 'off' }
  | { status: 'skipped'; reason: 'locked' }
  | { status: 'done'; avaliadas: number; semEvidencia: number; porFaixa: Record<FaixaNota, number>; porProposta: Record<PropostaNota, number> };

interface RegistroBarrado {
  status?: string;
  editoria?: string;
  blockers?: string[];
  findings?: Array<{ code?: string; message?: string }>;
  updatedAt?: string;
  evidences?: Array<{ sourceId?: string; url?: string; title?: string; text?: string; publishedAt?: string | null; fetchedAt?: string; acesso?: string }>;
}

/** Motivo original legível (o código fica guardado no registro, sem perda). */
export function motivoOriginal(r: Pick<RegistroBarrado, 'blockers' | 'findings'>): string {
  const f = new Set((r.findings ?? []).map((x) => x.code ?? ''));
  const b = new Set(r.blockers ?? []);
  if (f.has('stale_source')) return 'antiga';
  if (f.has('off_topic')) return 'fora_do_tema';
  if (f.has('needs_primary_anchor') || f.has('blog_unconfirmed') || b.has('unanchored')) return 'sem_ancora';
  if (b.has('duplicate') || f.has('duplicate')) return 'duplicata';
  if (b.has('not_relevant')) return 'triagem_recusou';
  if (b.has('budget_blocked') || b.has('max_attempts') || b.has('invalid_model_output')) return 'falha_tecnica';
  return [...b][0] ?? 'outro';
}

const ZERO_FAIXA = (): Record<FaixaNota, number> => ({ alta: 0, relevante: 0, monitoramento: 0, descarte: 0 });
const ZERO_PROPOSTA = (): Record<PropostaNota, number> => ({ reentrada: 0, revisao: 0, monitorar: 0, descartar: 0 });

export async function runReavaliacaoEditorial(deps: {
  connect: () => Promise<ReavaliacaoConnection>;
  env?: NodeJS.ProcessEnv;
  now?: () => Date;
  log?: (line: string) => void;
  registry?: SourceRegistry;
  lote?: number;
}): Promise<ReavaliacaoResult> {
  const env = deps.env ?? process.env;
  if ((env['LN_REAVALIACAO_EDITORIAL'] ?? '').toLowerCase() === 'off') return { status: 'off' };
  const log = deps.log ?? ((l: string) => console.log(l));
  const now = deps.now ?? (() => new Date());
  const registry = deps.registry ?? new SourceRegistry(SEED_SOURCES);
  const lote = deps.lote ?? 50;
  const conn = await deps.connect();
  const q = conn.db.query;
  let locked = false;
  try {
    const lk = await q<{ ok: boolean }>(`SELECT pg_try_advisory_lock(hashtext($1)) AS ok`, [LOCK_KEY]);
    locked = Boolean(lk.rows[0]?.ok);
    if (!locked) return { status: 'skipped', reason: 'locked' };
    const porFaixa = ZERO_FAIXA(); const porProposta = ZERO_PROPOSTA();
    let avaliadas = 0; let semEvidencia = 0; let cursor = '';
    for (;;) {
      const page = await q<{ article_id: string; record: RegistroBarrado | string }>(
        `SELECT a.article_id, a.record FROM editorial_article a
          WHERE a.status = 'bloqueado' AND a.article_id > $1
            AND NOT EXISTS (SELECT 1 FROM editorial_reavaliacao r WHERE r.article_id = a.article_id AND r.versao = $2)
          ORDER BY a.article_id LIMIT $3`,
        [cursor, NOTA_VERSAO, lote],
      );
      if (!page.rows.length) break;
      for (const row of page.rows) {
        cursor = row.article_id;
        const rec: RegistroBarrado = typeof row.record === 'string' ? JSON.parse(row.record) as RegistroBarrado : row.record;
        const ev = rec.evidences?.[0];
        if (!ev || !ev.sourceId || !ev.url) { semEvidencia++; continue; }
        const src = registry.get(ev.sourceId);
        const findings = (rec.findings ?? []).map((f) => f.code ?? '').filter(Boolean);
        const n = notaEditorial(
          { title: ev.title ?? '', text: ev.text ?? '', url: ev.url, sourceId: ev.sourceId, publishedAt: ev.publishedAt ?? null, ...(ev.acesso ? { acesso: ev.acesso } : {}), findings: [...findings, ...(rec.blockers ?? [])] },
          src ? { id: src.id, host: src.host, editorias: src.editorias, prioridade: sourcePriority(src) } : { id: ev.sourceId },
          now(),
        );
        const motivo = motivoOriginal(rec);
        const record = {
          original: {
            articleId: row.article_id, status: rec.status ?? 'bloqueado', editoria: rec.editoria ?? null, blockers: rec.blockers ?? [],
            findings: (rec.findings ?? []).map((f) => ({ code: f.code ?? '', message: (f.message ?? '').slice(0, 300) })), updatedAt: rec.updatedAt ?? null,
            titulo: ev.title ?? '', url: ev.url, sourceId: ev.sourceId, fonte: src?.name ?? ev.sourceId, publicadoNaFonte: ev.publishedAt ?? null,
            coletadoEm: ev.fetchedAt ?? null, acesso: ev.acesso ?? 'direto',
          },
          nota: n,
        };
        const ins = await q<{ id: number }>(
          `INSERT INTO editorial_reavaliacao (article_id, versao, at, nota, faixa, proposta, editoria, source_id, motivo_original, record)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::json) ON CONFLICT (article_id, versao) DO NOTHING RETURNING id`,
          [row.article_id, NOTA_VERSAO, now().toISOString(), n.nota, n.faixa, n.proposta, n.editoria, ev.sourceId, motivo, JSON.stringify(record)],
        );
        if (!ins.rows.length) continue;
        avaliadas++; porFaixa[n.faixa]++; porProposta[n.proposta]++;
      }
      if (page.rows.length < lote) break;
    }
    // planilha completa no disco do worker (pedido do proprietário, 17/12/2026: "me dê o arquivo para download"); falha aqui não derruba a reavaliação
    if ((env['LN_REAVALIACAO_PLANILHA'] ?? '').toLowerCase() !== 'off') {
      try {
        const n = await gravarPlanilha(q, resolve(process.cwd(), env['LN_REAVALIACAO_PLANILHA_ARQUIVO'] ?? 'exports/barradas-reavaliadas.csv'));
        log(`[workers] reavaliação editorial: planilha gravada com ${n} linha(s)`);
      } catch (e) { log(`[workers] reavaliação editorial: planilha falhou: ${e instanceof Error ? e.message : String(e)}`); }
    }
    log(`[workers] reavaliação editorial ${NOTA_VERSAO}: ${avaliadas} avaliada(s) (alta ${porFaixa.alta}, relevante ${porFaixa.relevante}, monitoramento ${porFaixa.monitoramento}, descarte ${porFaixa.descarte}; reentrada ${porProposta.reentrada}, revisão ${porProposta.revisao}), ${semEvidencia} sem evidência`);
    return { status: 'done', avaliadas, semEvidencia, porFaixa, porProposta };
  } finally {
    if (locked) await q(`SELECT pg_advisory_unlock(hashtext($1))`, [LOCK_KEY]).catch(() => undefined);
    conn.release();
  }
}

/** Todas as reavaliações da versão atual com a decisão vigente, da maior nota para a menor, num CSV (gravação atômica). */
export async function gravarPlanilha(q: Query, arquivo: string): Promise<number> {
  const r = await q<{ article_id: string; nota: number; faixa: string; proposta: string; editoria: string; source_id: string; motivo_original: string; decisao: string | null;
    titulo: string | null; url: string | null; fonte: string | null; publicado: string | null; sec: string | null; prov: string | null; antiga: string | null; just: string | null; oport: string | null; emp: string | null }>(
    `WITH ultima AS (SELECT DISTINCT ON (article_id) article_id, decisao FROM editorial_reavaliacao_decisao ORDER BY article_id, id DESC)
     SELECT r.article_id, r.nota, r.faixa, r.proposta, r.editoria, r.source_id, r.motivo_original, u.decisao,
       r.record->'original'->>'titulo' AS titulo, r.record->'original'->>'url' AS url, r.record->'original'->>'fonte' AS fonte,
       r.record->'original'->>'publicadoNaFonte' AS publicado, (r.record->'nota'->'secundarias')::text AS sec, r.record->'nota'->>'provisoria' AS prov,
       r.record->'nota'->>'antiga' AS antiga, r.record->'nota'->>'justificativa' AS just, r.record->'nota'->>'oportunidade' AS oport, (r.record->'nota'->'empresas')::text AS emp
     FROM editorial_reavaliacao r LEFT JOIN ultima u ON u.article_id = r.article_id WHERE r.versao = $1 ORDER BY r.nota DESC, r.article_id LIMIT 20000`,
    [NOTA_VERSAO],
  );
  const lst = (j: string | null): string => { try { const v = JSON.parse(j ?? '[]') as unknown; return Array.isArray(v) ? v.join(', ') : ''; } catch { return ''; } };
  const linhasCsv: LinhaPlanilhaReav[] = r.rows.map((x) => ({
    articleId: x.article_id, nota: Number(x.nota), faixa: x.faixa, proposta: x.proposta, editoria: x.editoria, secundarias: lst(x.sec), motivoOriginal: x.motivo_original,
    titulo: x.titulo ?? '', url: x.url ?? '', fonte: x.fonte ?? x.source_id, publicadoNaFonte: x.publicado, provisoria: x.prov === 'true', antiga: x.antiga === 'true',
    justificativa: x.just ?? '', oportunidade: x.oport ?? '', empresas: lst(x.emp), decisao: x.decisao,
  }));
  await mkdir(dirname(arquivo), { recursive: true });
  await writeFile(`${arquivo}.tmp`, planilhaReavaliacaoCsv(linhasCsv), 'utf8');
  await rename(`${arquivo}.tmp`, arquivo);
  return linhasCsv.length;
}

/** Subida + repetição periódica (as barradas novas de cada rodada entram na fila). Devolve o parador. */
export function startReavaliacaoEditorial(deps: Parameters<typeof runReavaliacaoEditorial>[0] & { onError?: (e: unknown) => void }): () => void {
  const env = deps.env ?? process.env;
  if ((env['LN_REAVALIACAO_EDITORIAL'] ?? '').toLowerCase() === 'off') return () => undefined;
  const horas = Math.max(1, Number(env['LN_REAVALIACAO_INTERVALO_H'] ?? '6') || 6);
  const rodar = () => { void runReavaliacaoEditorial(deps).catch((e) => deps.onError?.(e)); };
  rodar();
  const t = setInterval(rodar, horas * 3_600_000);
  t.unref?.();
  return () => clearInterval(t);
}

// ---------- reentrada das aprovadas na Fábrica ----------
// Só a decisão MAIS RECENTE vale: "aprovar" por pessoa no Studio. Depois da rodada o sistema grava "reentrou" (ou "reentrada_falhou"),
// e a matéria sai da lista. Teto por rodada: LN_REENTRADA_POR_RODADA (padrão 3; 0 desliga), e cada uma ocupa vaga do teto diário.
export const REENTRADA_AUTOR = 'sistema:reentrada';
type DrizzleLike = { execute: (q: ReturnType<typeof sql>) => Promise<unknown> };
const linhas = async <R>(db: DrizzleLike, q: ReturnType<typeof sql>): Promise<R[]> => ((await db.execute(q)) as { rows: R[] }).rows;

export function limiteReentrada(env: NodeJS.ProcessEnv): number {
  const n = Number(env['LN_REENTRADA_POR_RODADA'] ?? '3');
  return Number.isFinite(n) && n > 0 ? Math.min(20, Math.floor(n)) : 0;
}

export async function aprovadasParaReentrada(db: DrizzleLike, limite: number): Promise<Array<{ articleId: string; editoria: string }>> {
  if (limite <= 0) return [];
  const r = await linhas<{ article_id: string; editoria: string }>(db, sql`WITH ultima AS (
      SELECT DISTINCT ON (article_id) article_id, decisao FROM editorial_reavaliacao_decisao ORDER BY article_id, id DESC)
    SELECT u.article_id, r.editoria FROM ultima u JOIN editorial_reavaliacao r ON r.article_id = u.article_id AND r.versao = ${NOTA_VERSAO}
    WHERE u.decisao = 'aprovar' ORDER BY r.nota DESC, u.article_id LIMIT ${limite}`);
  return r.map((x) => ({ articleId: x.article_id, editoria: x.editoria }));
}

export async function marcarReentrada(db: DrizzleLike, articleId: string, decisao: 'reentrou' | 'reentrada_falhou', motivo: string, at: Date): Promise<void> {
  await db.execute(sql`INSERT INTO editorial_reavaliacao_decisao (article_id, decisao, usuario, motivo, at) VALUES (${articleId}, ${decisao}, ${REENTRADA_AUTOR}, ${motivo.slice(0, 500)}, ${at.toISOString()})`);
}
