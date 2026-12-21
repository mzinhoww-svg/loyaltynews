// Faixa quente do radar (Motor do Intelligence, Fase 0, M0-3). Lê SÓ o feed RSS dos blogs de milhas que publicam campanhas, com mais
// frequência que a rodada da Fábrica, e grava as leituras de campanha direto em `campaign_signals` (título, link e hora do feed).
// Não lê página nenhuma e não grava na caixa de pautas: a Fábrica continua coletando e redigindo como antes, sem ver nada desta faixa.
// Educação com as fontes: uma requisição (o feed) por fonte a cada execução, pelo coletor de sempre (robots.txt, endereço fixo da
// fonte, espaçamento, pausa do host quando o site recusa) e com o contador por host no banco (o mesmo da Fábrica e da agenda).
// Frequência por fonte: 1/4 do teto por hora do site, no mínimo a cada 10 min (teto 20/h → a cada 12 min; blogs com restrição,
// teto 6/h → a cada 40 min). Só fontes habilitadas no Studio. Sem modelo, sem provedor tarifado.
import type { Db } from '@ln/auth';
import { schema } from '@ln/db';
import {
  Collector, RESTRICTED_BLOGS, SEED_SOURCES, SourceRegistry, canonicalUrl, createNodeFetcher, eligibility, isRestrictedBlog, parseFeed,
  registeredCollectorGuards, resolveEffectiveSources, type Source,
} from '@ln/editorial';
import { OFFICIAL_PROGRAM_SOURCES, extractSignals, type CollectedItem } from '@ln/intelligence';
import { PgEditorialStore } from './editorial-store';
import { saveMilePrices } from './campaign-sync';

/** Blogs brasileiros de milhas que anunciam campanhas (transferência bonificada, compra de pontos, clubes). */
export const HOT_SOURCE_IDS: readonly string[] = ['passageiro-de-primeira', 'melhores-destinos', 'pontos-pra-voar', 'mestre-das-milhas', 'melhores-cartoes'];
export const HOT_MIN_INTERVAL_MS = 10 * 60_000;
/** Parte do teto por hora de cada site que a faixa quente pode usar; o resto fica para a Fábrica. */
export const HOT_SHARE_OF_CAP = 0.25;

/** Intervalo entre leituras do feed de uma fonte, a partir do teto por hora do site. */
export function hotIntervalMs(source: Pick<Source, 'maxRequestsPerHour' | 'id' | 'host'> & Partial<Source>): number {
  const cap = isRestrictedBlog(source as Source) ? Math.min(source.maxRequestsPerHour, RESTRICTED_BLOGS.maxPerHour) : source.maxRequestsPerHour;
  const perHour = Math.max(cap * HOT_SHARE_OF_CAP, 0.5);
  return Math.max(HOT_MIN_INTERVAL_MS, Math.ceil(3_600_000 / perHour));
}

export interface HotLaneDeps {
  db: Db;
  /** Só para teste: o padrão é o coletor real com o contador por host no banco. */
  collector?: Pick<Collector, 'fetchPage'>;
  registry?: SourceRegistry;
  log?: (l: string) => void;
}

/** Cria a tarefa do motor. Guarda em memória a última leitura de cada fonte (no reinício, cada feed é lido uma vez de novo). */
export function hotLaneTask(d: HotLaneDeps): { name: string; everyMs: number; run(now: Date): Promise<Record<string, number>> } {
  const store = new PgEditorialStore(d.db);
  const registry = d.registry ?? new SourceRegistry(SEED_SOURCES);
  const log = d.log ?? ((l: string) => console.log(l));
  let collector = d.collector;
  const lastRead = new Map<string, number>();
  return {
    name: 'radar.quente',
    everyMs: 5 * 60_000,
    async run(now) {
      collector ??= new Collector(createNodeFetcher(), { flags: { editorialCollector: true }, ...registeredCollectorGuards(store, 'radar') });
      const effective = await resolveEffectiveSources(registry, store);
      const t = now.getTime();
      let lidas = 0, puladas = 0, falhas = 0, itens = 0;
      const items: CollectedItem[] = [];
      for (const s of effective) {
        if (!HOT_SOURCE_IDS.includes(s.id) || !s.feedUrl || s.acesso === 'via-provedor' || !eligibility(s).ok) continue;
        const prev = lastRead.get(s.id);
        if (prev !== undefined && t - prev < hotIntervalMs(s)) { puladas++; continue; }
        lastRead.set(s.id, t);
        const r = await collector.fetchPage(s, s.feedUrl);
        if (r.skip) { falhas++; log(`[workers] radar.quente: feed ${s.id} não lido: ${r.skip.code}${r.skip.detail ? ` (${r.skip.detail})` : ""}`); continue; }
        lidas++;
        for (const it of parseFeed(r.body).slice(0, 30)) {
          if (!it.title || !it.link) continue;
          let url: string;
          try { url = canonicalUrl(it.link); } catch { continue; }
          itens++;
          items.push({
            sourceId: s.id, sourceTier: OFFICIAL_PROGRAM_SOURCES.includes(s.id) ? 'primary' : 'secondary', url, title: it.title,
            ...(it.summary ? { summary: it.summary.slice(0, 400) } : {}), publishedAt: it.publishedAt ?? null, fetchedAt: now.toISOString(),
          });
        }
      }
      const signals = extractSignals(items);
      let novas = 0;
      if (signals.length) {
        const rows = signals.map((s) => ({
          id: s.id, sourceId: s.sourceId, official: s.official, url: s.url, title: s.title.slice(0, 200), observedAt: new Date(s.observedAt), precision: s.precision,
          kind: s.kind, origin: s.origin, destination: s.destination, beneficiary: s.beneficiary, bonusPct: s.bonusPct, allPartners: s.allPartners, flash: s.flash,
          validFrom: s.validFrom ? new Date(s.validFrom) : null, validTo: s.validTo ? new Date(s.validTo) : null, confidence: s.confidence, extractedAt: now,
        }));
        const ins = await d.db.insert(schema.campaignSignals).values(rows).onConflictDoNothing().returning({ id: schema.campaignSignals.id });
        novas = ins.length;
      }
      const milheiros = await saveMilePrices(d.db, items, now);
      return { feedsLidos: lidas, milheiros, feedsNaoDevidos: puladas, feedsComFalha: falhas, itens, campanhasLidas: signals.length, novas };
    },
  };
}
