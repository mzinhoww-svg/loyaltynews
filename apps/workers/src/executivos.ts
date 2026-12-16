// Cards de executivos do setor de fidelidade (DP-138): carga do arquivo no pacote e varredura MENSAL de troca de empresa.
// Carga: só com a flag intelligencePessoas (ADR-022), marcador por versão do arquivo em intel_settings, trava de sessão numa conexão única
// (mesmo padrão do intelligence-seed-boot). Cargos entram como fonte secundária ("a confirmar", inferidos), nunca como Move.
// Varredura: uma busca de notícias por pessoa no Exa (LN_EXA_API_KEY, crédito gratuito mensal; ~107 buscas/mês ≈ US$ 1) e grava
// SINAIS pendentes de revisão no Studio. Nada muda cargo sozinho. Sem chave, ou com LN_EXECUTIVOS_MUDANCAS=off, a tarefa não busca nada.
// Logs: só contagens (nunca nome de pessoa).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  DEFAULT_CONFIG, loadExecutiveCards, scanExecutiveChanges, validateExecutiveCards,
  type Db as IntelDb, type ExecutiveCardsDataset, type NewsHit, type NewsSearch,
} from '@ln/intelligence';
import { MOTOR_SCHEDULE, type MotorTask } from './motor';

type Env = Record<string, string | undefined>;
export const BUNDLED_EXECUTIVES = 'packages/intelligence/data/executivos-fidelidade.v1.json';
const LOCK_KEY = 'ln:executive-cards-boot';

export type ExecutiveBootResult =
  | { status: 'off'; reason: string }
  | { status: 'skipped'; reason: 'already_loaded' | 'locked' | 'invalid' | 'schema_missing' | 'file_missing'; detail?: string }
  | { status: 'loaded'; ingested: number; attributes: number; skipped: number; rejected: number };

export async function bootExecutiveCards(opts: {
  connect: () => Promise<{ db: IntelDb; release: () => void }>;
  flags?: (f: 'intelligencePessoas') => boolean;
  log?: (line: string) => void;
  cwd?: string;
}): Promise<ExecutiveBootResult> {
  const log = opts.log ?? ((l: string) => console.log(l));
  let on: boolean;
  try { on = (opts.flags ?? (() => false))('intelligencePessoas') === true; } catch { on = false; }
  if (!on) return { status: 'off', reason: 'flag intelligencePessoas desligada (ADR-022)' };
  const path = resolve(opts.cwd ?? process.cwd(), BUNDLED_EXECUTIVES);
  if (!existsSync(path)) {
    log('[executivos] não carregado: arquivo ausente no pacote');
    return { status: 'skipped', reason: 'file_missing' };
  }
  const raw = readFileSync(path, 'utf8');
  const parsed = JSON.parse(raw) as unknown;
  const issues = validateExecutiveCards(parsed);
  if (issues.length) {
    log(`[executivos] não carregado: arquivo inválido (${issues.length} problemas)`);
    return { status: 'skipped', reason: 'invalid', detail: `${issues.length} problemas` };
  }
  const ds = parsed as ExecutiveCardsDataset;
  const marker = `exec_cards:${ds.datasetId}:${createHash('sha256').update(raw).digest('hex').slice(0, 16)}`;
  const conn = await opts.connect();
  let locked = false;
  try {
    const sc = await conn.db.query<{ t: string | null }>(`SELECT to_regclass('intelligence.executive_change_signal')::text AS t`);
    if (!sc.rows[0]?.t) {
      log('[executivos] não carregado: migração 0056 ainda não aplicada');
      return { status: 'skipped', reason: 'schema_missing' };
    }
    locked = (await conn.db.query<{ ok: boolean }>(`SELECT pg_try_advisory_lock(hashtext($1)) AS ok`, [LOCK_KEY])).rows[0]?.ok === true;
    if (!locked) return { status: 'skipped', reason: 'locked' };
    if ((await conn.db.query(`SELECT 1 FROM intelligence.intel_settings WHERE key = $1 AND bool_value`, [marker])).rows[0]) {
      return { status: 'skipped', reason: 'already_loaded' };
    }
    const r = await loadExecutiveCards(conn.db, ds, { ...DEFAULT_CONFIG, personIngestion: true });
    await conn.db.query(
      `INSERT INTO intelligence.intel_settings (key, bool_value) VALUES ($1, true) ON CONFLICT (key) DO UPDATE SET bool_value = true, updated_at = now()`,
      [marker],
    );
    log(`[executivos] ${ds.datasetId}: pessoas=${r.people} ingeridas=${r.ingested} cards=${r.attributes} ignoradas=${r.skipped} recusadas=${r.rejected}`);
    return { status: 'loaded', ingested: r.ingested, attributes: r.attributes, skipped: r.skipped, rejected: r.rejected };
  } finally {
    if (locked) await conn.db.query(`SELECT pg_advisory_unlock(hashtext($1))`, [LOCK_KEY]).catch(() => undefined);
    conn.release();
  }
}

/** Busca de notícias no Exa. Quota (402) ou chave inválida (401) param a passada inteira: as demais chamadas falham sem ir à rede. */
export function exaNewsSearch(apiKey: string, fetchImpl: typeof fetch = fetch): NewsSearch {
  let parado: string | null = null;
  return async (query, sinceIso) => {
    if (parado) throw new Error(parado);
    const r = await fetchImpl('https://api.exa.ai/search', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({ query, type: 'auto', category: 'news', numResults: 5, startPublishedDate: sinceIso, contents: { highlights: { numSentences: 2, highlightsPerUrl: 2 } } }),
      signal: AbortSignal.timeout(60_000),
    });
    if (r.status === 401 || r.status === 402) { parado = `exa: HTTP ${r.status}`; throw new Error(parado); }
    if (r.status !== 200) throw new Error(`exa: HTTP ${r.status}`);
    const j = (await r.json()) as { results?: { url?: unknown; title?: unknown; publishedDate?: unknown; highlights?: unknown }[] };
    const out: NewsHit[] = [];
    for (const it of j.results ?? []) {
      if (typeof it.url !== 'string' || !/^https:\/\/\S+$/i.test(it.url)) continue;
      const hl = Array.isArray(it.highlights) ? it.highlights.filter((h): h is string => typeof h === 'string').join(' … ') : '';
      out.push({ url: it.url, title: typeof it.title === 'string' ? it.title : it.url, text: hl || undefined, publishedAt: typeof it.publishedDate === 'string' ? it.publishedDate : undefined });
    }
    return out;
  };
}

/** Tarefa mensal do motor. Janela: últimos 35 dias (sobreposição pequena; sinal repetido é ignorado pela chave pessoa+URL). */
export function executiveChangesTask(o: { db: IntelDb; env?: Env; fetchImpl?: typeof fetch }): MotorTask {
  const env = o.env ?? process.env;
  return {
    ...MOTOR_SCHEDULE[9],
    async run(now): Promise<Record<string, number>> {
      if ((env.LN_EXECUTIVOS_MUDANCAS ?? '').trim().toLowerCase() === 'off') return { desligada: 1 };
      const key = env.LN_EXA_API_KEY?.trim();
      if (!key) return { semChave: 1 };
      const since = new Date(now.getTime() - 35 * 86_400_000);
      const r = await scanExecutiveChanges(o.db, exaNewsSearch(key, o.fetchImpl), { since, maxPeople: 300 });
      if (r.people > 0 && r.searched === 0 && r.errors > 0) throw new Error(`busca de notícias falhou para todas as ${r.errors} pessoas`);
      return { pessoas: r.people, buscadas: r.searched, sinais: r.signals, erros: r.errors };
    },
  };
}
