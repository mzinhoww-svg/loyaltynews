// Analytics do Studio: números do GA4 que o worker grava em commercial_metrics (coletor apps/workers/src/ga4-collector.ts). Somam-se à
// medição própria (pedido do dono 21/12: "mantenha o modelo atual mais o ga4"). Mesma régua do Mídia Kit: sem coleta = indisponível,
// coleta velha = desatualizada; nunca número inventado.
import { inArray } from 'drizzle-orm';
import { MetricStore, SNAPSHOT_VERSION, portalAudience, type MetricRecord, type PortalMetric } from '@ln/commercial';
import type { Db } from '@ln/auth';
import { schema } from '@ln/db';

export const ORIGENS_GA4 = ['ga4_realtime', 'ga4_report'] as const;

/** Linha de commercial_metrics como o Studio precisa (só os campos usados). */
export interface LinhaMetrica {
  origem: string; metrica: string; valor: string | number | null; status: string;
  periodoInicio: Date | null; periodoFim: Date | null; coletadoEm: Date | null; versaoMetodologia: string;
}

/** Monta os cartões do GA4 (tempo real primeiro) a partir das linhas gravadas. Linha incompleta ou de outra origem é ignorada. */
export function cartoesGa4(linhas: LinhaMetrica[], agora: Date): PortalMetric[] {
  const records: MetricRecord[] = linhas
    .filter((m) => (ORIGENS_GA4 as readonly string[]).includes(m.origem))
    .filter((m) => m.status !== 'unavailable' && m.valor !== null && Number.isFinite(Number(m.valor)) && m.periodoInicio && m.periodoFim && m.coletadoEm)
    .map((m) => ({
      source: m.origem, metric: m.metrica, value: Number(m.valor), period_start: m.periodoInicio!.toISOString(), period_end: m.periodoFim!.toISOString(),
      fetched_at: m.coletadoEm!.toISOString(), status: m.status as MetricRecord['status'], methodology_version: m.versaoMetodologia,
    }));
  const store = new MetricStore();
  store.load({ version: SNAPSHOT_VERSION, records });
  const aud = portalAudience(store, agora.toISOString());
  return [...aud.realtime, ...aud.historical].filter((m) => m.source.startsWith('GA4'));
}

/** Lê do banco só as métricas do GA4. */
export async function lerGa4(db: Db, agora: Date): Promise<PortalMetric[]> {
  const linhas = await db.select().from(schema.commercialMetrics).where(inArray(schema.commercialMetrics.origem, [...ORIGENS_GA4]));
  return cartoesGa4(linhas as LinhaMetrica[], agora);
}
