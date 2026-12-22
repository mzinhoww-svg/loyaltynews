import { Collector } from '../collector/collector';
import type { Skip } from '../collector/collector';
import { canonicalUrl, Deduper, sha256 } from '../dedupe/dedupe';
import { eligibility, SourceRegistry } from '../sources/registry';
import { effectiveSource, resolveEffectiveSources } from '../sources/state';
import type { Editoria, Evidence, Source } from '../types';
import { eachArticlesWhere, evidenceKeys } from '../api/store';
import type { ArticleRecord, EditorialStore } from '../api/store';
import { sourceTier } from '../types';

/**
 * Coleta das fontes HABILITADAS (revisão humana registrada, termos aprovados, URL verificada: ver source-handlers).
 * Só lê fontes elegíveis do estado EFETIVO; coleta determinística (sem LLM); dedupe contra o que já está no banco e dentro do lote.
 */

export interface CollectedItem { articleId: string; editoria: Editoria; sourceId: string; evidence: Evidence }
export interface SourceCollectReport {
  sourceId: string;
  status: 'collected' | 'not_eligible' | 'no_feed' | 'error';
  reasons?: string[];
  evidences: number; skipped: Skip[];
  /** Itens do feed/sitemap que a Fábrica já tinha: pulados sem gastar leitura. */
  known?: number;
}
export interface CollectOutcome {
  items: CollectedItem[];
  /** Itens descartados por já existirem (mesma URL canônica, mesmo hash ou texto muito parecido). */
  duplicates: Array<{ url: string; of: string; reason: 'same_url' | 'same_hash' | 'similar' | 'already_in_store'; /** fonte que trouxe a repetição (réplica entre portais) */ sourceId?: string }>;
  sources: SourceCollectReport[];
  /** Registro efetivo (estado das fontes aplicado): é ele que o pipeline usa para checar direitos na triagem. */
  effective: SourceRegistry;
}

/** Id da matéria da Fábrica: determinístico pela URL canônica (a mesma página nunca vira duas matérias). */
export const articleIdFor = (canonical: string): string => `art_${sha256(canonical).slice(0, 20)}`;

/** Evidências conhecidas mais antigas que isto ficam fora do índice de semelhança (seguem por URL e hash): memória e CPU limitadas. */
export const KNOWN_SIMILARITY_WINDOW_DAYS = 30;
const SEED_YIELD_EVERY = 50;

/**
 * Carrega no dedupe as matérias que a Fábrica já tem, sem compará-las entre si (incidente de 17/12/2026: a comparação O(n²) travava o
 * laço de eventos por minutos), devolvendo o laço a cada poucas matérias para o motor e o vigia de memória seguirem vivos.
 * Devolve as URLs canônicas conhecidas.
 */
export async function seedKnown(dedupe: Deduper, known: readonly ArticleRecord[], now: Date): Promise<Set<string>> {
  const knownUrls = new Set<string>();
  const since = now.getTime() - KNOWN_SIMILARITY_WINDOW_DAYS * 86_400_000;
  let n = 0;
  for (const a of known) {
    for (const e of Array.isArray(a.evidences) ? a.evidences : []) {
      knownUrls.add(e.canonicalUrl);
      const at = Date.parse(e.fetchedAt);
      dedupe.seed({ id: a.articleId, url: e.canonicalUrl, title: e.title ?? '', text: e.text ?? '' }, { similarity: !Number.isFinite(at) || at >= since });
    }
    if (++n % SEED_YIELD_EVERY === 0) await new Promise<void>((r) => setImmediate(r));
  }
  return knownUrls;
}

/** Registros recentes em lotes: cada lote vira impressão no dedupe e sai da memória antes do seguinte. */
async function seedRecent(store: EditorialStore, dedupe: Deduper, now: Date): Promise<Set<string>> {
  const urls = new Set<string>();
  await eachArticlesWhere(store, { updatedSinceIso: new Date(now.getTime() - KNOWN_SIMILARITY_WINDOW_DAYS * 86_400_000).toISOString() }, async (lote) => {
    for (const u of await seedKnown(dedupe, lote, now)) urls.add(u);
  });
  return urls;
}

export async function collectFromSources(
  deps: { store: EditorialStore; registry: SourceRegistry; collector: Collector; now?: () => Date },
  opts: { limitPerSource?: number; onlySourceIds?: readonly string[] } = {},
): Promise<CollectOutcome> {
  const effective = new SourceRegistry(await resolveEffectiveSources(deps.registry, deps.store));
  // Memória (incidente de 17/12/2026): só as chaves de TODAS as evidências (sem texto) e o registro completo apenas das recentes, que
  // entram no índice de semelhança. Antes a tabela inteira, com o texto de cada evidência, ficava na memória.
  const now = deps.now?.() ?? new Date();
  const keys = await evidenceKeys(deps.store);
  const dedupe = new Deduper();
  const knownUrls = await seedRecent(deps.store, dedupe, now);
  for (const k of keys) knownUrls.add(k.canonicalUrl);
  const out: CollectOutcome = { items: [], duplicates: [], sources: [], effective };
  const seenIds = new Set<string>(keys.map((k) => k.articleId));
  for (const s of effective.all()) {
    if (opts.onlySourceIds && !opts.onlySourceIds.includes(s.id)) continue;
    // DP-122: fonte SECUNDÁRIA internacional (editoria global, em inglês) não é mais coletada; fonte primária oficial em inglês continua.
    if (isRetiredEnglishSecondary(s)) continue;
    const el = eligibility(s);
    if (!el.ok) continue; // só relatamos o que foi tentado; o painel de fontes mostra o motivo de inelegibilidade
    // A rodada é longa: desabilitar a fonte no Studio vale antes de a coleta DELA começar. Só restringe: quem não era elegível no início continua fora.
    const agora = effectiveSource(deps.registry.get(s.id)!, await deps.store.getSourceState(s.id));
    const ainda = eligibility(agora);
    if (!ainda.ok) { out.sources.push({ sourceId: s.id, status: 'not_eligible', reasons: ainda.reasons, evidences: 0, skipped: [] }); continue; }
    out.sources.push(await collectOne(deps.collector, agora, opts.limitPerSource ?? 20, out, dedupe, knownUrls, seenIds));
  }
  return out;
}

async function collectOne(
  collector: Collector, s: Source, limit: number, out: CollectOutcome, dedupe: Deduper, knownUrls: Set<string>, seenIds: Set<string>,
): Promise<SourceCollectReport> {
  if (!s.feedUrl && !s.sitemapUrl && s.acesso !== 'via-provedor') return { sourceId: s.id, status: 'no_feed', evidences: 0, skipped: [] };
  let res;
  const known = (url: string): boolean => { const c = canonicalUrl(url); return knownUrls.has(c) || seenIds.has(articleIdFor(c)); };
  try { res = s.feedUrl || s.acesso === 'via-provedor' ? await collector.collectFeed(s, limit, known) : await collector.collectSitemap(s, limit, known); } catch (e) {
    // flag desligada (FlagDisabled) é decisão do dono e sobe; qualquer outra falha de uma fonte não derruba as demais
    if (e instanceof Error && e.name !== 'FlagDisabled' && !/flag desligada/.test(e.message)) {
      return { sourceId: s.id, status: 'error', reasons: [e.message], evidences: 0, skipped: [] };
    }
    throw e;
  }
  for (const url of res.knownUrls ?? []) out.duplicates.push({ url, of: articleIdFor(canonicalUrl(url)), reason: 'already_in_store', sourceId: s.id });
  for (const ev of res.evidences) {
    const canonical = canonicalUrl(ev.canonicalUrl);
    const id = articleIdFor(canonical);
    if (seenIds.has(id) || knownUrls.has(canonical)) { out.duplicates.push({ url: ev.url, of: id, reason: 'already_in_store', sourceId: s.id }); continue; }
    const m = dedupe.add({ id, url: canonical, title: ev.title, text: ev.text });
    if (m) { out.duplicates.push({ url: ev.url, of: m.of, reason: m.reason, sourceId: s.id }); continue; }
    seenIds.add(id);
    out.items.push({ articleId: id, editoria: s.editorias[0] ?? 'mercado', sourceId: s.id, evidence: ev });
  }
  return { sourceId: s.id, status: 'collected', evidences: res.evidences.length + (res.known ?? 0), skipped: res.skipped, ...(res.known ? { known: res.known } : {}) };
}

/** DP-122 (proprietário, 06/12/2026): blogs e imprensa estrangeiros (secundários da editoria global, em inglês) saem da coleta. */
export function isRetiredEnglishSecondary(s: Pick<Source, 'kind' | 'editorias'>): boolean {
  return sourceTier(s.kind) === 'secondary' && s.editorias.includes('global');
}
