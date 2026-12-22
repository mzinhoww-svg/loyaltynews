// Varredura SEMANAL de pessoas e empresas novas no Intelligence (pedido do proprietário, 06/12/2026; base DP-118).
// Lê as evidências que a Fábrica coletou nos últimos 7 dias de fontes PRIMÁRIAS oficiais (sala de imprensa, RI, programa, associação,
// regulador, governo) e passa cada uma pelo consumidor editorial do Intelligence (menções de cargo declaradas: nome, cargo e empresa;
// nada inferido; Move nasce "detectado" e pede revisão humana). Fonte secundária (blog, imprensa) NÃO entra: não é fonte declarada.
// Extração: regras do editorial primeiro; com gateway de modelos (produção), o modelo de triagem PROPÕE menções e cada uma passa por
// validateMention (trecho literal do texto da fonte com nome, empresa e cargo). Mesmo teto mensal (ledger persistente) da Fábrica.
// Cada evidência é lida uma única vez (marca na auditoria pelo hash): um restart não repete chamada de modelo.
// Roda na subida (depois da carga do conjunto) e a cada 7 dias; idempotente (o consumidor ignora conteúdo já ingerido pelo hash).
// Liga com LN_INTELLIGENCE_REREAD=on e a flag intelligencePessoas (mesmas chaves da releitura). Logs: só contagens.
import { consumeArticle, DEFAULT_CONFIG, type Db as IntelDb } from '@ln/intelligence';
import { SEED_SOURCES, extractRoleMentionsDeterministic, validateMention, type ModelGateway } from '@ln/editorial';

type Env = Record<string, string | undefined>;
type Ev = { id: string; sourceId: string; url: string; fetchedAt: string; publishedAt: string | null; contentSha256: string; title: string; text: string; sourceTier?: 'primary' | 'secondary' };
type Audit = { at: string; userId: null; action: string; target: string; detail: string };
export interface DiscoveryStore {
  listArticles(): Promise<Array<{ evidences: Ev[] }>>;
  /** Em lotes (EditorialStore): a leitura na subida trazia a tabela inteira para a memória. */
  eachArticlesWhere?(q: { updatedSinceIso?: string }, cada: (lote: Array<{ evidences: Ev[] }>) => void | Promise<void>): Promise<void>;
  listAudit?(): Promise<Array<{ action: string; target: string }>>;
  appendAudit?(a: Audit): Promise<unknown>;
}
export const DISCOVERY_READ_ACTION = 'intelligence.discovery.lida';
type Mention = { personName: string; orgName: string; title: string; kind: 'present' | 'left'; announced?: boolean; effectiveDate?: string; excerpt: string };
const keyOf = (m: Mention) => `${m.personName.toLowerCase()}|${m.orgName.toLowerCase()}|${m.kind}`;
export type DiscoveryFlags = (flag: 'intelligencePessoas') => boolean;

export const DISCOVERY_WINDOW_DAYS = 7;
const WEEK_MS = 7 * 24 * 3_600_000;
const names = new Map(SEED_SOURCES.map((s) => [s.id, s.name] as const));

export interface DiscoveryReport { evidencias: number; ingeridas: number; semMencao: number; jaIngeridas: number; pessoas: number; recusadas: number; moves: number; falhas: number; lidasAntes: number; porModelo: number }

export async function runDiscoverySweep(o: { db: IntelDb; store: DiscoveryStore; now: Date; sourceName?: (id: string) => string | undefined; gateway?: ModelGateway }): Promise<DiscoveryReport> {
  const desde = o.now.getTime() - DISCOVERY_WINDOW_DAYS * 24 * 3_600_000;
  const nome = o.sourceName ?? ((id: string) => names.get(id));
  const vistas = new Set<string>();
  const lidas = new Set((await o.store.listAudit?.() ?? []).filter((a) => a.action === DISCOVERY_READ_ACTION).map((a) => a.target));
  let lidasAntes = 0;
  const evs: Ev[] = [];
  const separar = (lote: Array<{ evidences: Ev[] }>): void => {
    for (const a of lote) for (const e of a.evidences ?? []) {
      if (e.sourceTier === 'secondary') continue;
      const t = Date.parse(e.fetchedAt);
      if (!Number.isFinite(t) || t < desde || vistas.has(e.contentSha256)) continue;
      vistas.add(e.contentSha256);
      if (lidas.has(e.contentSha256)) { lidasAntes++; continue; }
      evs.push(e);
    }
  };
  // a matéria é gravada depois de a evidência ser lida: updatedAt >= fetchedAt, o corte por data não perde evidência
  if (o.store.eachArticlesWhere) await o.store.eachArticlesWhere({ updatedSinceIso: new Date(desde).toISOString() }, separar);
  else separar(await o.store.listArticles());
  const r: DiscoveryReport = { evidencias: evs.length, ingeridas: 0, semMencao: 0, jaIngeridas: 0, pessoas: 0, recusadas: 0, moves: 0, falhas: 0, lidasAntes, porModelo: 0 };
  for (const e of evs) {
    const sourceName = nome(e.sourceId);
    if (!sourceName) { r.falhas++; continue; }
    try {
      const text = `${e.title}\n${e.text}`;
      const mentions: Mention[] = [];
      const seen = new Set<string>();
      const accept = (raw: unknown): boolean => {
        const v = validateMention(raw, text, [text]);
        if (!v.ok || seen.has(keyOf(v.mention as Mention))) return false;
        seen.add(keyOf(v.mention as Mention)); mentions.push(v.mention as Mention); return true;
      };
      for (const m of extractRoleMentionsDeterministic(text)) accept(m);
      if (o.gateway) {
        const g = await o.gateway.invoke({
          taskClass: 'roles', route: 'economy', workflow: 'WF06', dataClass: 'public', excludeProviders: [], promptVersion: 'discovery-v1',
          idempotencyKey: `discovery:${e.contentSha256}:roles`,
          input: { task: 'propor menções de cargo (nome, cargo, empresa) citadas NO TEXTO; cada uma com o trecho literal; não inferir nada', text, knownMentions: mentions.map((m) => ({ personName: m.personName, orgName: m.orgName, kind: m.kind })) },
        });
        // teto mensal ou modelo indisponível: para a varredura sem marcar como lida (a próxima retoma)
        if (!g.ok) { r.falhas++; if (g.refusal !== 'restricted_data') break; continue; }
        const out = g.output as { mentions?: unknown } | null;
        if (out && Array.isArray(out.mentions)) for (const raw of out.mentions.slice(0, 50)) if (accept(raw)) r.porModelo++;
      }
      const out = await consumeArticle(o.db, {
        article: { id: e.id, status: 'published', url: e.url, sourceName, fetchedAt: e.fetchedAt, publishedAt: e.publishedAt ?? e.fetchedAt, contentSha256: e.contentSha256, headline: e.title, text: e.text, isMock: false },
        mentions,
      }, { ...DEFAULT_CONFIG, personIngestion: true });
      await o.store.appendAudit?.({ at: o.now.toISOString(), userId: null, action: DISCOVERY_READ_ACTION, target: e.contentSha256, detail: `${out.status}; fonte ${e.sourceId}` });
      if (out.status === 'ingested') { r.ingeridas++; r.pessoas += out.processed; r.recusadas += out.rejected; r.moves += out.moves; }
      else if (out.status === 'skipped' && out.reason === 'no_mentions') r.semMencao++;
      else if (out.status === 'skipped' && out.reason === 'already_ingested') r.jaIngeridas++;
    } catch { r.falhas++; }
  }
  return r;
}

export function startIntelligenceDiscovery(opts: {
  db: IntelDb; store: DiscoveryStore; env?: Env; flags?: DiscoveryFlags; log?: (line: string) => void; ready?: Promise<unknown>; now?: () => Date;
  /** Gateway de modelos (produção: Anthropic com o ledger persistente da Fábrica). Ausente = só regras. */
  gateway?: () => ModelGateway | undefined;
}): { stop: () => void } | null {
  const env = opts.env ?? process.env;
  const log = opts.log ?? ((l: string) => console.log(l));
  if (env.LN_INTELLIGENCE_REREAD !== 'on') return null;
  let on: boolean;
  try { on = opts.flags?.('intelligencePessoas') === true; } catch { on = false; }
  if (!on) return null;
  const now = opts.now ?? (() => new Date());
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await opts.ready?.catch(() => undefined);
      const gw = opts.gateway?.();
      const r = await runDiscoverySweep({ db: opts.db, store: opts.store, now: now(), ...(gw ? { gateway: gw } : {}) });
      log(`[intelligence-discovery] evidencias=${r.evidencias} ingeridas=${r.ingeridas} pessoas=${r.pessoas} recusadas=${r.recusadas} moves=${r.moves} sem_mencao=${r.semMencao} ja_ingeridas=${r.jaIngeridas} lidas_antes=${r.lidasAntes} por_modelo=${r.porModelo} modelo=${gw ? 'sim' : 'nao'} falhas=${r.falhas}`);
    } catch (e) {
      log(`[intelligence-discovery] falhou: ${e instanceof Error ? e.name : 'erro'}`);
    } finally { running = false; }
  };
  log(`[intelligence-discovery] ligado: janela ${DISCOVERY_WINDOW_DAYS} d, semanal, primeira varredura na subida`);
  const first = setTimeout(() => void tick(), 90_000);
  const timer = setInterval(() => void tick(), WEEK_MS);
  return { stop: () => { clearTimeout(first); clearInterval(timer); } };
}
