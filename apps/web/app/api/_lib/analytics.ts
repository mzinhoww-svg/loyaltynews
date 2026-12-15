// Medição própria do portal (@ln/analytics, flag `analytics`). Contagem AGREGADA de visualizações de página, sem cookie, sem
// identificador e sem dado pessoal: o navegador manda só { t, path, ref?, w? } e o servidor guarda (dia, caminho, categoria de origem,
// classe de dispositivo) → n. IP, cabeçalhos e user agent NÃO entram no handler (só os dois sinais booleanos GPC/DNT).
//   POST /api/analytics/collect                     público; 204 sempre que aceito; 404 com a flag desligada
//   GET  /api/studio/analytics?from=AAAA-MM-DD&to=   Studio (sessão + MFA); relatório com período, fonte e estado (nunca zero falso)
// O GA4 (cookies, com aceite) é outra coisa e segue no portal (_consentimento): esta contagem é a que aparece no Studio.
import { and, count, eq, gte, lt, lte, sql } from 'drizzle-orm';
import {
  ANALYTICS_PERMISSIONS, getAnalyticsReport, handleCollect, MAX_PATHS_PER_DAY, OVERFLOW_PATH, type AggregateStore, type AnalyticsDeps,
  type Bucket, type BucketRow, type DeviceClass, type ReferrerCategory,
} from '@ln/analytics';
import { PRODUCTION_HOSTS } from '@ln/contracts';
import { schema } from '@ln/db';
import type { Db } from '@ln/auth';
import { mesmaOrigem } from './escrita';
import { json, type RouteCtx, type RouteFn } from './http';
import { POLITICA_COOKIES_VERSAO } from '../../(portal)/_consentimento/regras';

const t = schema.analyticsPageViews;

/** Contagens no Postgres: uma linha por célula, incremento atômico (INSERT … ON CONFLICT DO UPDATE). */
export class PgAggregateStore implements AggregateStore {
  constructor(private readonly db: Db) {}

  async increment(b: Bucket): Promise<void> {
    let path = b.path;
    // Teto de caminhos distintos por dia (caminhos aleatórios não fazem a tabela crescer sem fim): acima dele, `:outros`.
    const [existe] = await this.db.select({ n: count() }).from(t).where(and(eq(t.day, b.day), eq(t.path, path)));
    if (!existe?.n) {
      const [dist] = await this.db.select({ n: sql<number>`count(distinct ${t.path})::int` }).from(t).where(eq(t.day, b.day));
      if ((dist?.n ?? 0) >= MAX_PATHS_PER_DAY) path = OVERFLOW_PATH;
    }
    await this.db
      .insert(t)
      .values({ day: b.day, path, ref: b.ref, device: b.device, views: 1 })
      .onConflictDoUpdate({ target: [t.day, t.path, t.ref, t.device], set: { views: sql`${t.views} + 1` } });
  }

  async rows(fromDay: string, toDay: string): Promise<BucketRow[]> {
    const linhas = await this.db.select().from(t).where(and(gte(t.day, fromDay), lte(t.day, toDay)));
    return linhas.map((r) => ({ day: r.day, path: r.path, ref: r.ref as ReferrerCategory, device: r.device as DeviceClass, views: r.views }));
  }

  async purgeBefore(beforeDay: string): Promise<number> {
    const apagadas = await this.db.delete(t).where(lt(t.day, beforeDay)).returning({ day: t.day });
    return apagadas.length;
  }
}

/** Hosts do próprio portal, para a categoria "interno" da origem. */
function hostsProprios(): string[] {
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  let h: string | null;
  try {
    h = site ? new URL(site).host.toLowerCase() : null;
  } catch {
    h = null;
  }
  return [...new Set([...(h ? [h] : []), ...PRODUCTION_HOSTS])];
}

function depsDe(c: RouteCtx): AnalyticsDeps {
  return {
    store: new PgAggregateStore(c.deps.db),
    flags: () => ({ analytics: c.deps.flags.analytics === true }),
    // A política de privacidade publicada (/privacidade, seção 8) descreve esta contagem; a versão é a mesma do aviso de cookies.
    policy: () => ({ currentVersion: POLITICA_COOKIES_VERSAO }),
    now: c.deps.now,
    ownHosts: hostsProprios(),
  };
}

const sim = (v: string | null) => v !== null && v.trim() === '1';

export const coletarVisualizacao: RouteFn = async (req, c) => {
  // Só o próprio site conta: pedido de outra origem é descartado sem efeito (nada é revelado).
  if (!mesmaOrigem(req.headers)) return new Response(null, { status: 204 });
  const body = await req.text();
  const r = await handleCollect(depsDe(c), { body, signals: { gpc: sim(req.headers.get('sec-gpc')), dnt: sim(req.headers.get('dnt')) } });
  return r.status === 204 ? new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } }) : json(r.body, r.status);
};

export const relatorioAnalytics: RouteFn = async (_req, c) => {
  // A rota já passou pela sessão (MFA) e pela permissão de leitura; aqui o papel vira a permissão do pacote.
  const caller = { id: c.session?.userId ?? '', permissions: [ANALYTICS_PERMISSIONS.read] };
  const r = await getAnalyticsReport(depsDe(c), caller, { from: c.url.searchParams.get('from'), to: c.url.searchParams.get('to') });
  return json(r.status === 200 ? { data: r.body } : r.body, r.status);
};
