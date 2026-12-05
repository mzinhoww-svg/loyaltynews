// CLI OPCIONAL de habilitação de fontes da Fábrica, com revisor e data registrados. NÃO é pré-requisito da Fábrica autônoma: ela coleta das
// fontes já habilitadas no CMS (estado das fontes no banco, o mesmo que o Studio edita). Esta ferramenta só ACRESCENTA: fonte já habilitada
// no CMS é deixada como está (nunca sobrescreve revisão nem desabilita nada).
//   node dist/sources-enable.js --reviewer <id> --note "<o que foi conferido nos termos, ≥ 20 caracteres>" [--date 2026-12-05T12:00:00Z] [--apply] bcb cvm ...
// Sem --apply: só mostra o que faria (nada é gravado). Mesmo caminho e mesmas recusas do Studio (reviewSource + setSourceEnabled): revisor
// diferente do pesquisador da fonte, fonte inacessível/paywall/login recusada, elegibilidade conferida. Papel registrado: editor_chefe (revisão
// e habilitação), com o id do revisor informado. Build: npm run build:sources-enable -w @ln/workers. Ambiente: DATABASE_URL + DB_SSL_*_PEM.
import { drizzle } from 'drizzle-orm/node-postgres';
import { schema } from '@ln/db';
import type { Db } from '@ln/auth';
import { SEED_SOURCES, SourceRegistry, effectiveSource, eligibility, reviewSource, setSourceEnabled, type EditorialStore } from '@ln/editorial';
import { PgEditorialStore } from './editorial-store';
import { createFactoryPool } from './editorial-factory';

export interface SourcesEnableArgs { reviewer: string; note: string; at: Date; apply: boolean; ids: string[] }
export interface SourcesEnableRow { sourceId: string; outcome: 'enabled' | 'would_enable' | 'already_enabled' | 'refused'; reason?: string }

export function parseSourcesEnableArgs(argv: readonly string[], now: () => Date = () => new Date()): SourcesEnableArgs {
  let reviewer = ''; let note = ''; let date: string | undefined; let apply = false;
  const ids: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--reviewer') reviewer = argv[++i] ?? '';
    else if (a === '--note') note = argv[++i] ?? '';
    else if (a === '--date') date = argv[++i];
    else if (a === '--apply') apply = true;
    else if (a.startsWith('--')) throw new Error(`argumento desconhecido: ${a}`);
    else ids.push(a);
  }
  if (!reviewer.trim()) throw new Error('--reviewer é obrigatório (id de quem revisou os termos)');
  if (note.trim().length < 20) throw new Error('--note é obrigatório (≥ 20 caracteres: o que foi conferido nos termos oficiais)');
  if (!ids.length) throw new Error('informe ao menos um id de fonte');
  const at = date ? new Date(date) : now();
  if (Number.isNaN(at.getTime())) throw new Error('--date inválida (use ISO 8601)');
  return { reviewer: reviewer.trim(), note: note.trim(), at, apply, ids: [...new Set(ids)] };
}

export async function enableSources(store: EditorialStore, args: SourcesEnableArgs, registry = new SourceRegistry(SEED_SOURCES)): Promise<SourcesEnableRow[]> {
  const ctx = { actor: { userId: args.reviewer, roles: ['editor_chefe'], mfa: true }, store, now: () => args.at, newId: () => crypto.randomUUID(), sources: registry };
  const rows: SourcesEnableRow[] = [];
  for (const id of args.ids) {
    const src = registry.get(id);
    if (!src) { rows.push({ sourceId: id, outcome: 'refused', reason: 'fonte não está no cadastro' }); continue; }
    const current = effectiveSource(src, await store.getSourceState(id));
    if (current.enabled) { rows.push({ sourceId: id, outcome: 'already_enabled', reason: 'já habilitada no CMS: mantida como está' }); continue; }
    if (src.verification?.researchedBy === args.reviewer) { rows.push({ sourceId: id, outcome: 'refused', reason: 'o revisor não pode ser o mesmo que pesquisou a fonte' }); continue; }
    if (src.paywall !== 'none' || src.verification?.level === 'inacessivel') { rows.push({ sourceId: id, outcome: 'refused', reason: 'fonte com paywall/login ou inacessível na pesquisa' }); continue; }
    if (!args.apply) {
      const el = eligibility({ ...src, enabled: true, termsStatus: 'approved', urlVerified: true, paywall: 'none' });
      rows.push(el.ok ? { sourceId: id, outcome: 'would_enable' } : { sourceId: id, outcome: 'refused', reason: el.reasons.join('; ') });
      continue;
    }
    const rv = await reviewSource(ctx, { sourceId: id, termsStatus: 'approved', termsNote: args.note, urlVerified: true, robotsChecked: true, paywall: 'none' });
    if (rv.status !== 200) { rows.push({ sourceId: id, outcome: 'refused', reason: errMsg(rv.body) }); continue; }
    const en = await setSourceEnabled(ctx, { sourceId: id, enabled: true });
    rows.push(en.status === 200 ? { sourceId: id, outcome: 'enabled' } : { sourceId: id, outcome: 'refused', reason: errMsg(en.body) });
  }
  return rows;
}

const errMsg = (b: unknown): string => (b as { error?: { message?: string } })?.error?.message ?? 'recusado';

async function main(): Promise<void> {
  const args = parseSourcesEnableArgs(process.argv.slice(2));
  const pool = createFactoryPool(process.env, { max: 2 });
  try {
    const rows = await enableSources(new PgEditorialStore(drizzle(pool, { schema }) as unknown as Db), args);
    for (const r of rows) console.log(`${r.sourceId}: ${r.outcome}${r.reason ? ` (${r.reason})` : ''}`);
    console.log(args.apply ? `revisor ${args.reviewer}, em ${args.at.toISOString()}` : 'nada gravado (sem --apply)');
    if (rows.some((r) => r.outcome === 'refused')) process.exitCode = 2;
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && /sources-enable\.(js|ts)$/.test(process.argv[1])) {
  main().catch((e: unknown) => { console.error(`[fontes] ${e instanceof Error ? e.message : String(e)}`); process.exit(1); });
}
