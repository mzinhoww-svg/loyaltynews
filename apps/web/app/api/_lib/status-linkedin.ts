// GET /api/status/linkedin: rota PÚBLICA para o vigia externo. Das matérias normais publicadas nos últimos 3 dias (fora do acervo com data
// original), quantas têm post no LinkedIn, quantas têm motivo registrado para não ter e quantas estão sem registro. Só contagens e códigos.
// 200 em 'ok'; 424 em 'sem_registro' (matéria sem post e sem motivo há mais de 2 h) e 'indisponivel'. Leitura guardada em memória, no
// máximo uma por processo, com prazo no próprio banco. Regra: @ln/workers/linkedin-pendencias.
import { sql } from 'drizzle-orm';
import { errLine } from '@ln/db/safe-log';
import type { Db } from '@ln/auth';
import type { Deps } from './deps';

export const CACHE_MS = 5 * 60_000;
export const CACHE_FALHA_MS = 10_000;
export const PRAZO_DA_CONSULTA_MS = 4_000;
export const JANELA_H = 72;
/** Duas passagens da recuperação (30 min cada) com folga. */
export const TOLERANCIA_H = 2;

export interface LinhaMotivo { motivo: string | null; n: number; antigas: number }
export interface Resumo { materias: number; comPost: number; comMotivo: number; semRegistro: number; motivos: Record<string, number> }
type Corpo = { estado: 'ok' | 'sem_registro' | 'indisponivel'; janelaHoras: number } & Partial<Resumo>;

/** `antigas` = publicadas há mais que a tolerância: só elas contam como falha. */
export function resumir(linhas: readonly LinhaMotivo[]): Corpo {
  const r: Resumo = { materias: 0, comPost: 0, comMotivo: 0, semRegistro: 0, motivos: {} };
  let atrasadas = 0;
  for (const l of linhas) {
    r.materias += l.n;
    if (l.motivo === 'posted') r.comPost += l.n;
    else if (l.motivo) { r.comMotivo += l.n; const c = l.motivo.split(':')[0]!; r.motivos[c] = (r.motivos[c] ?? 0) + l.n; }
    else { r.semRegistro += l.n; atrasadas += l.antigas; }
  }
  return { estado: atrasadas ? 'sem_registro' : 'ok', janelaHoras: JANELA_H, ...r };
}

let guardado: { db: Db; ate: number; valor: Promise<LinhaMotivo[]> } | null = null;
export function limparCacheDoLinkedInParaTeste(): void { guardado = null; }

async function ler(db: Db, agora: Date): Promise<LinhaMotivo[]> {
  const h = (n: number) => new Date(agora.getTime() - n * 3_600_000).toISOString();
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('statement_timeout', ${`${PRAZO_DA_CONSULTA_MS}ms`}, true)`);
    const r = await tx.execute(sql`
      select m.image_id as motivo, count(*)::int as n, count(*) filter (where a.pub < ${h(TOLERANCIA_H)})::int as antigas
      from (
        select article_id, record->'publication'->>'publishedAt' as pub
        from editorial_article
        where status = 'publicado' and updated_at >= ${h(JANELA_H)}::timestamptz
          and record->'retroativa' is null and coalesce(record->'publication'->>'isMock', 'false') <> 'true'
      ) a
      left join growth_media_uploads m on m.key = 'limotivo:' || a.article_id
      where a.pub >= ${h(JANELA_H)}
      group by 1`);
    return ((r as unknown as { rows: LinhaMotivo[] }).rows ?? []).map((x) => ({ motivo: x.motivo, n: Number(x.n), antigas: Number(x.antigas) }));
  });
}

const responder = (corpo: Corpo) => Response.json(corpo, { status: corpo.estado === 'ok' ? 200 : 424, headers: { 'cache-control': 'no-store' } });

export async function statusDoLinkedIn(deps: Deps | null): Promise<Response> {
  if (!deps) return responder({ estado: 'indisponivel', janelaHoras: JANELA_H });
  const agora = deps.now();
  if (!guardado || guardado.db !== deps.db || agora.getTime() >= guardado.ate) {
    const novo = { db: deps.db, ate: agora.getTime() + CACHE_MS, valor: ler(deps.db, agora) };
    novo.valor.catch((e: unknown) => { novo.ate = agora.getTime() + CACHE_FALHA_MS; console.error(errLine('[status] leitura do LinkedIn falhou', e)); });
    guardado = novo;
  }
  try { return responder(resumir(await guardado.valor)); } catch { return responder({ estado: 'indisponivel', janelaHoras: JANELA_H }); }
}
