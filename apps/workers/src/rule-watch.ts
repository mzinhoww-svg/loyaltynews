// Detector de mudança de regra no motor (Motor do Intelligence, Fase 1, M1-6). Uma vez por dia, a partir das 4h de Brasília, lê as
// páginas de regulamento das fontes oficiais habilitadas (endereço de termos/listagem que é de regra e fica no host da fonte), pelo
// coletor de sempre: leitura direta ou pelo serviço de leitura (DP-127) com robots.txt, teto diário de páginas por host e pausa por
// recusa. Compara a impressão das frases com a leitura anterior (rule_pages) e registra a mudança (rule_changes). Não guarda o texto.
// Custo: cerca de 1 leitura por página por dia no serviço (dentro do plano gratuito); sem modelo.
import { desc, eq } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import type { Db } from '@ln/auth';
import { schema } from '@ln/db';
import {
  Collector, SEED_SOURCES, SourceRegistry, StoreReadBudget, createNodeFetcher, eligibility, registeredCollectorGuards, resolveEffectiveSources,
  type ReaderPort, type Source,
} from '@ln/editorial';
import { OFFICIAL_PROGRAM_SOURCES, diffRules, rulePageUrls } from '@ln/intelligence';
import { PgEditorialStore } from './editorial-store';

const BRT = -3 * 3_600_000;
export const RULES_START_HOUR_BRT = 4;
const brtDay = (d: Date) => new Date(d.getTime() + BRT).toISOString().slice(0, 10);

export interface RuleWatchDeps {
  db: Db;
  reader?: ReaderPort;
  collector?: Pick<Collector, 'collectUrl'>;
  registry?: SourceRegistry;
}

export function ruleWatchTask(d: RuleWatchDeps): { name: string; everyMs: number; run(now: Date): Promise<Record<string, number>> } {
  const store = new PgEditorialStore(d.db);
  const registry = d.registry ?? new SourceRegistry(SEED_SOURCES);
  let collector = d.collector;
  return {
    name: 'regras.detectar',
    everyMs: 60 * 60_000,
    async run(now): Promise<Record<string, number>> {
      if (new Date(now.getTime() + BRT).getUTCHours() < RULES_START_HOUR_BRT) return { foraDoHorario: 1 };
      const today = brtDay(now);
      const pages = new Map((await d.db.select().from(schema.rulePages)).map((r) => [r.url, r]));
      const sources = (await resolveEffectiveSources(registry, store)).filter((s) => OFFICIAL_PROGRAM_SOURCES.includes(s.id) && eligibility(s).ok);
      let lidas = 0, falhas = 0, mudancas = 0, novas = 0, jaLidasHoje = 0;
      for (const s of sources) {
        for (const url of rulePageUrls(s)) {
          const prev = pages.get(url);
          if (prev && brtDay(prev.checkedAt) === today) { jaLidasHoje++; continue; }
          const opts = { flags: { editorialCollector: true }, readBudget: new StoreReadBudget(store), dp31MaxStoredChars: 200_000, ...(d.reader ? { reader: d.reader } : {}) };
          collector ??= new Collector(createNodeFetcher(), { ...opts, ...registeredCollectorGuards(store, 'radar') });
          const r = await collector.collectUrl(s as Source, url);
          if (!r.evidence) {
            falhas++;
            const err = `${r.skip?.code ?? 'erro'}${r.skip?.detail ? `: ${r.skip.detail}` : ''}`.slice(0, 200);
            if (prev) await d.db.update(schema.rulePages).set({ checkedAt: now, lastError: err }).where(eq(schema.rulePages.url, url));
            else await d.db.insert(schema.rulePages).values({ url, sourceId: s.id, contentHash: null, sentenceHashes: [], checkedAt: now, lastError: err });
            continue;
          }
          lidas++;
          const base = prev && prev.contentHash ? prev.sentenceHashes : null;
          const diff = diffRules(base, r.evidence.text);
          const changed = base !== null && diff.contentHash !== prev!.contentHash && diff.significant;
          if (!base) novas++;
          if (changed) {
            mudancas++;
            const id = createHash('sha256').update(`${url}\n${diff.contentHash}`).digest('hex').slice(0, 24);
            await d.db.insert(schema.ruleChanges).values({ id, url, sourceId: s.id, detectedAt: now, added: diff.added, removed: diff.removed, excerpts: diff.excerpts, topics: diff.topics }).onConflictDoNothing();
          }
          const row = { url, sourceId: s.id, contentHash: diff.contentHash, sentenceHashes: diff.hashes, checkedAt: now, lastError: null, changedAt: changed ? now : (prev?.changedAt ?? null) };
          await d.db.insert(schema.rulePages).values(row).onConflictDoUpdate({
            target: schema.rulePages.url,
            set: { sourceId: row.sourceId, contentHash: row.contentHash, sentenceHashes: row.sentenceHashes, checkedAt: now, lastError: null, changedAt: row.changedAt },
          });
        }
      }
      return { paginasLidas: lidas, paginasNovas: novas, mudancas, falhas, jaLidasHoje };
    },
  };
}

/** Mudanças recentes e situação das páginas (Studio). */
export async function ruleWatchStatus(db: Db, limit = 20): Promise<{ paginas: Array<typeof schema.rulePages.$inferSelect>; mudancas: Array<typeof schema.ruleChanges.$inferSelect> }> {
  const paginas = await db.select().from(schema.rulePages).orderBy(schema.rulePages.sourceId, schema.rulePages.url);
  const mudancas = await db.select().from(schema.ruleChanges).orderBy(desc(schema.ruleChanges.detectedAt)).limit(limit);
  return { paginas, mudancas };
}
