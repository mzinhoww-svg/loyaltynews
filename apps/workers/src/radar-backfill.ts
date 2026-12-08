// Carga retroativa do radar (Motor do Intelligence, Fase 1, M1-1). Lê, uma vez, o arquivo público dos blogs de milhas pela busca do
// próprio site em formato de feed (WordPress: /?s=<busca>&feed=rss2&paged=N, ou /search/<busca>/feed/rss2/), página a página, até 24
// meses atrás ou o fim do arquivo, e grava as campanhas achadas em `campaign_signals` com fonte "retro:<fonte>" (a campanha só com
// leituras retroativas fica marcada como histórica). Dá ao histórico por par, ao índice e ao próximo bônus 12 a 24 meses de base
// desde o primeiro dia, sem modelo e sem provedor tarifado.
// Educação com as fontes: mesmo coletor da faixa quente (robots.txt, endereço da fonte, espaçamento, pausa do host, contador por
// host no banco), no máximo 15% do teto por hora de cada site (faixa quente 25% + retroativa 15%: a Fábrica fica com o resto). Se o
// robots.txt barra as duas formas de busca, a fonte fica "bloqueada" e não se tenta outro caminho. O progresso fica em
// `radar_backfill`, para continuar depois de reinícios; quando tudo conclui, a tarefa não faz nada.
import type { Db } from '@ln/auth';
import { schema } from '@ln/db';
import {
  Collector, RESTRICTED_BLOGS, SEED_SOURCES, SourceRegistry, canonicalUrl, createNodeFetcher, eligibility, isRestrictedBlog, parseFeed,
  registeredCollectorGuards, resolveEffectiveSources, type Source,
} from '@ln/editorial';
import { RETRO_SOURCE_PREFIX, extractSignals, type CollectedItem } from '@ln/intelligence';
import { PgEditorialStore } from './editorial-store';
import { saveMilePrices } from './campaign-sync';
import { HOT_SOURCE_IDS } from './radar-hot-lane';

const DAY = 86_400_000;
/** Buscas que acham os posts de campanha nos blogs (a busca do WordPress exige todas as palavras). */
export const RETRO_QUERIES: readonly string[] = ['transferência bonificada', 'bônus transferência', 'compra de pontos'];
export const RETRO_DAYS = 730;
/** Posts mais novos que isto ficam para as faixas ao vivo (não marcar campanha atual como histórica). */
export const RETRO_RECENT_GUARD_DAYS = 7;
export const RETRO_MAX_PAGES = 80;
export const RETRO_SHARE_OF_CAP = 0.15;
export const RETRO_MIN_INTERVAL_MS = 20 * 60_000;

/** Intervalo entre páginas do arquivo de uma fonte, pelo teto por hora do site. */
export function retroIntervalMs(source: Source): number {
  const cap = isRestrictedBlog(source) ? Math.min(source.maxRequestsPerHour, RESTRICTED_BLOGS.maxPerHour) : source.maxRequestsPerHour;
  return Math.max(RETRO_MIN_INTERVAL_MS, Math.ceil(3_600_000 / Math.max(cap * RETRO_SHARE_OF_CAP, 0.25)));
}

/** As duas formas de busca em feed do WordPress, na ordem em que são tentadas. */
export function retroUrls(source: Pick<Source, 'host'>, query: string, page: number): string[] {
  const q = encodeURIComponent(query).replace(/%20/g, '+');
  return [`https://${source.host}/?s=${q}&feed=rss2&paged=${page}`, `https://${source.host}/search/${q}/feed/rss2/?paged=${page}`];
}

export interface BackfillDeps {
  db: Db;
  collector?: Pick<Collector, 'fetchPage'>;
  registry?: SourceRegistry;
}

type Row = typeof schema.radarBackfill.$inferSelect;

export function backfillTask(d: BackfillDeps): { name: string; everyMs: number; run(now: Date): Promise<Record<string, number>> } {
  const store = new PgEditorialStore(d.db);
  const registry = d.registry ?? new SourceRegistry(SEED_SOURCES);
  let collector = d.collector;
  const t = schema.radarBackfill;
  return {
    name: 'radar.retroativa',
    everyMs: 10 * 60_000,
    async run(now) {
      const rows = await d.db.select().from(t);
      const key = (s: string, q: string) => `${s}\n${q}`;
      const byKey = new Map(rows.map((r) => [key(r.sourceId, r.query), r]));
      const effective = (await resolveEffectiveSources(registry, store)).filter((s) => HOT_SOURCE_IDS.includes(s.id) && s.acesso !== 'via-provedor' && eligibility(s).ok);
      let paginas = 0, novas = 0, milheiros = 0, naoDevidas = 0;
      for (const s of effective) {
        const mine = RETRO_QUERIES.map((q) => byKey.get(key(s.id, q)) ?? null);
        const lastTouch = Math.max(0, ...mine.map((r) => r?.updatedAt.getTime() ?? 0));
        const idx = mine.findIndex((r) => !r || r.status === 'andando');
        if (idx < 0) continue;
        if (now.getTime() - lastTouch < retroIntervalMs(s)) { naoDevidas++; continue; }
        const query = RETRO_QUERIES[idx]!;
        const cur: Row = mine[idx] ?? { sourceId: s.id, query, nextPage: 1, status: 'andando', pages: 0, signals: 0, oldestSeen: null, lastError: null, updatedAt: now };
        collector ??= new Collector(createNodeFetcher(), { flags: { editorialCollector: true }, ...registeredCollectorGuards(store, 'radar') });
        const r = await readPage(collector, s, query, cur.nextPage);
        const next: Row = { ...cur, updatedAt: now };
        if ('fim' in r) {
          Object.assign(next, { status: r.fim, lastError: r.erro ?? null });
        } else if ('erro' in r) {
          next.lastError = r.erro.slice(0, 200);
        } else {
          paginas++;
          const res = await saveRetro(d.db, s, r.body, now);
          novas += res.novas;
          milheiros += res.milheiros;
          next.pages += 1;
          next.signals += res.novas;
          next.nextPage += 1;
          next.lastError = null;
          if (res.oldest && (!next.oldestSeen || res.oldest < next.oldestSeen)) next.oldestSeen = res.oldest;
          const tooOld = next.oldestSeen !== null && now.getTime() - next.oldestSeen.getTime() > RETRO_DAYS * DAY;
          if (res.itens === 0 || tooOld || next.nextPage > RETRO_MAX_PAGES) next.status = 'concluida';
        }
        await d.db.insert(t).values(next).onConflictDoUpdate({
          target: [t.sourceId, t.query],
          set: { nextPage: next.nextPage, status: next.status, pages: next.pages, signals: next.signals, oldestSeen: next.oldestSeen, lastError: next.lastError, updatedAt: now },
        });
        byKey.set(key(s.id, query), next);
      }
      const all = [...byKey.values()];
      return {
        paginas, novas, milheiros, fontesNaoDevidas: naoDevidas,
        andando: all.filter((r) => r.status === 'andando').length,
        concluidas: all.filter((r) => r.status === 'concluida').length,
        bloqueadas: all.filter((r) => r.status === 'bloqueada').length,
      };
    },
  };
}

type PageResult = { body: string } | { erro: string } | { fim: 'concluida' | 'bloqueada'; erro?: string };

async function readPage(c: Pick<Collector, 'fetchPage'>, s: Source, query: string, page: number): Promise<PageResult> {
  let barrado = 0;
  for (const url of retroUrls(s, query, page)) {
    const r = await c.fetchPage(s, url);
    if (!r.skip) return { body: r.body };
    if (r.skip.code === 'robots_disallow' || r.skip.code === 'url_rejected') { barrado++; continue; }
    // passou do fim do arquivo (WordPress devolve 404 para página além da última)
    if (r.skip.code === 'http_error' && r.skip.detail === '404') return page === 1 ? { fim: 'bloqueada', erro: 'busca em feed indisponível (404)' } : { fim: 'concluida' };
    return { erro: `${r.skip.code}${r.skip.detail ? `: ${r.skip.detail}` : ''}` };
  }
  return barrado ? { fim: 'bloqueada', erro: 'robots.txt barra a busca do site' } : { erro: 'sem resposta' };
}

async function saveRetro(db: Db, s: Source, body: string, now: Date): Promise<{ novas: number; milheiros: number; itens: number; oldest: Date | null }> {
  const parsed = parseFeed(body);
  const items: CollectedItem[] = [];
  let oldest: number | null = null;
  const tNow = now.getTime();
  for (const it of parsed) {
    if (!it.title || !it.link || !it.publishedAt) continue;
    const pub = Date.parse(it.publishedAt);
    if (!Number.isFinite(pub)) continue;
    oldest = oldest === null ? pub : Math.min(oldest, pub);
    if (tNow - pub < RETRO_RECENT_GUARD_DAYS * DAY || tNow - pub > RETRO_DAYS * DAY) continue;
    let url: string;
    try { url = canonicalUrl(it.link); } catch { continue; }
    items.push({ sourceId: `${RETRO_SOURCE_PREFIX}${s.id}`, sourceTier: 'secondary', url, title: it.title, ...(it.summary ? { summary: it.summary.slice(0, 400) } : {}), publishedAt: it.publishedAt, fetchedAt: now.toISOString() });
  }
  const signals = extractSignals(items);
  let novas = 0;
  if (signals.length) {
    const ins = await db.insert(schema.campaignSignals).values(signals.map((x) => ({
      id: x.id, sourceId: x.sourceId, official: false, url: x.url, title: x.title.slice(0, 200), observedAt: new Date(x.observedAt), precision: x.precision,
      kind: x.kind, origin: x.origin, destination: x.destination, beneficiary: x.beneficiary, bonusPct: x.bonusPct, allPartners: x.allPartners, flash: x.flash,
      validFrom: x.validFrom ? new Date(x.validFrom) : null, validTo: x.validTo ? new Date(x.validTo) : null, confidence: x.confidence, extractedAt: now,
    }))).onConflictDoNothing().returning({ id: schema.campaignSignals.id });
    novas = ins.length;
  }
  const milheiros = await saveMilePrices(db, items, now);
  return { novas, milheiros, itens: parsed.length, oldest: oldest === null ? null : new Date(oldest) };
}

/** Situação da carga para o Studio. */
export async function backfillStatus(db: Db): Promise<Row[]> {
  return db.select().from(schema.radarBackfill).orderBy(schema.radarBackfill.sourceId, schema.radarBackfill.query);
}
