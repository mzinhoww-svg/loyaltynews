// Painel de custo do FinOps: gasto por dia do mês (ledger único de orçamento), projeção até o fim do mês e custo por matéria publicada.
// Fonte de verdade: `budget_ledger` (append-only, soma de delta_microusd por mês; mesmo ledger do BudgetGate da Fábrica) e `articles`.
import { and, count, gte, inArray, sql } from 'drizzle-orm';
import { schema } from '@ln/db';
import { monthKey } from '@ln/modelops';
import type { Db } from '@ln/auth';

const TZ = 'America/Sao_Paulo';

/** Data (AAAA-MM-DD) e dia do mês em São Paulo. */
export function diaSP(at: Date): { data: string; dia: number; diasNoMes: number } {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
  const [y, m, d] = p.split('-').map(Number) as [number, number, number];
  return { data: p, dia: d, diasNoMes: new Date(Date.UTC(y, m, 0)).getUTCDate() };
}

/** Primeiro instante do mês corrente em São Paulo (UTC-3 fixo desde 2019, sem horário de verão). */
export function inicioDoMesSP(at: Date): Date {
  const { data } = diaSP(at);
  return new Date(`${data.slice(0, 8)}01T03:00:00Z`);
}

export interface Projecao { fracaoDecorrida: number; projetadoMicro: number; diaEstouro: number | null }

/** Projeção linear pelo ritmo do mês até agora. `diaEstouro`: dia do mês em que o teto seria atingido nesse ritmo (null se não atinge). */
export function projetar(totalMicro: number, capMicro: number, at: Date): Projecao {
  const { diasNoMes } = diaSP(at);
  const decorrido = (at.getTime() - inicioDoMesSP(at).getTime()) / 86_400_000;
  const fracao = Math.min(1, Math.max(decorrido / diasNoMes, 1 / (diasNoMes * 24)));
  const projetado = Math.round(totalMicro / fracao);
  if (totalMicro <= 0 || projetado <= capMicro) return { fracaoDecorrida: fracao, projetadoMicro: projetado, diaEstouro: null };
  const porDia = totalMicro / decorrido;
  return { fracaoDecorrida: fracao, projetadoMicro: projetado, diaEstouro: Math.min(diasNoMes, Math.ceil(capMicro / porDia)) };
}

/** Ponto do mês em porcentagem inteira (0 a 100), para a marca na barra de uso do teto. */
export const marcaDoMes = (at: Date): number => Math.round(projetar(0, 0, at).fracaoDecorrida * 100);

export interface DiaDeCusto { data: string; micro: number }

/** Gasto por dia do mês corrente (todos os dias até hoje, zerados quando não houve gasto). */
export async function custoPorDia(db: Db, at: Date): Promise<DiaDeCusto[]> {
  const res = (await db.execute(sql`
    SELECT to_char((at AT TIME ZONE ${TZ})::date, 'YYYY-MM-DD') AS data, COALESCE(SUM(delta_microusd), 0)::bigint AS micro
    FROM budget_ledger WHERE month_key = ${monthKey(at)} GROUP BY 1 ORDER BY 1`)) as unknown as { rows: Array<{ data: string; micro: string | number }> };
  const por = new Map(res.rows.map((r) => [r.data, Number(r.micro)]));
  const { data, dia } = diaSP(at);
  const prefixo = data.slice(0, 8);
  return Array.from({ length: dia }, (_, i) => { const d = `${prefixo}${String(i + 1).padStart(2, '0')}`; return { data: d, micro: por.get(d) ?? 0 }; });
}

/** Matérias publicadas no mês corrente (publicado ou corrigido). */
export async function publicadasNoMes(db: Db, at: Date): Promise<number> {
  const rows = await db
    .select({ n: count() })
    .from(schema.articles)
    .where(and(inArray(schema.articles.status, ['publicado', 'corrigido']), gte(schema.articles.publicadoEm, inicioDoMesSP(at))));
  return Number(rows[0]?.n ?? 0);
}
