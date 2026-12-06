// Carga do conjunto PÚBLICO do Intelligence na subida do worker (DP-118, 06/12/2026: pessoas ligadas em produção, módulo povoado e mantido).
// Liga só com a flag `intelligencePessoas` pelo resolvedor único do worker (ADR-022: produção por PRODUCTION_FLAGS_ON; staging por LN_FLAGS_ON).
// Conjunto: LN_REREAD_SEED (o mesmo que a releitura relê) ou, sem ela, o que vai no pacote (packages/intelligence/data/seed.public.v8.json),
// sempre com o relatório de verificação ao lado (<conjunto>.verification.json): registro sem citação literal verificada é recusado pelo planSeedLoad.
// Conteúdo (DP-118: "só dado público e declarado; nada inferido"): organizações, relações declaradas e SÓ cargos de fonte OFICIAL
// (os de fonte secundária entrariam como "a confirmar", inferidos, e ficam de fora). Pessoa suprimida a pedido do titular nunca é recriada.
// Idempotente e seguro a cada reinício:
//  - trava de sessão (pg_try_advisory_lock) numa conexão ÚNICA: duas instâncias não carregam juntas; a carga usa BEGIN/COMMIT nessa conexão;
//  - marcador por versão do conjunto (intelligence.intel_settings, chave `seed_boot:<datasetId>:<sha256>`): depois de aplicado, o reinício não relê nada;
//  - sem o marcador, o plano (dry-run) decide: nada a criar = só grava o marcador; algo a criar = loadSeed (upsert; existentes só renovam a validação).
// Logs: só contagens e motivos (nunca nome de pessoa, nunca dado de conexão).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DEFAULT_CONFIG, loadSeed, planSeedLoad, type Db as IntelDb, type SeedDataset, type VerificationReport } from '@ln/intelligence';

type Env = Record<string, string | undefined>;

/** Conjunto público que vai no pacote do worker (package-web confere que ele e o relatório entram no ZIP). Relativo à raiz do app. */
export const BUNDLED_SEED = 'packages/intelligence/data/seed.public.v8.json';
export const verificationPathFor = (seedPath: string) => seedPath.replace(/\.json$/i, '.verification.json');
const LOCK_KEY = 'ln:intelligence-seed-boot';

/** Só cargos de fonte oficial (certeza declarada). DP-118: nada inferido entra pela carga automática. */
export function officialOnly(ds: SeedDataset): SeedDataset {
  return ds.roles ? { ...ds, roles: ds.roles.filter((r) => r.sourceLevel === 'oficial') } : ds;
}

export type SeedBootResult =
  | { status: 'off'; reason: string }
  | { status: 'skipped'; reason: 'already_loaded' | 'locked' | 'nothing_to_create' | 'invalid' | 'schema_missing' | 'file_missing'; detail?: string }
  | { status: 'loaded'; create: number; exists: number; rejected: number };

export interface SeedBootConnection {
  db: IntelDb;
  release: () => void;
}

export async function bootIntelligenceSeed(opts: {
  /** Conexão ÚNICA (pool.connect()): a carga usa BEGIN/COMMIT e a trava é de sessão. */
  connect: () => Promise<SeedBootConnection>;
  env?: Env;
  flags?: (f: 'intelligencePessoas') => boolean;
  log?: (line: string) => void;
  cwd?: string;
}): Promise<SeedBootResult> {
  const env = opts.env ?? process.env;
  const log = opts.log ?? ((l: string) => console.log(l));
  let flagOn: boolean;
  try { flagOn = (opts.flags ?? (() => false))('intelligencePessoas') === true; } catch { flagOn = false; } // falha fechada
  if (!flagOn) return { status: 'off', reason: 'flag intelligencePessoas desligada (ADR-022)' };

  const seedPath = resolve(opts.cwd ?? process.cwd(), (env.LN_REREAD_SEED ?? '').trim() || BUNDLED_SEED);
  const verPath = verificationPathFor(seedPath);
  if (!existsSync(seedPath) || !existsSync(verPath)) {
    log('[intelligence-seed] não carregado: conjunto ou relatório de verificação ausente no pacote');
    return { status: 'skipped', reason: 'file_missing' };
  }
  const seedRaw = readFileSync(seedPath, 'utf8');
  const verRaw = readFileSync(verPath, 'utf8');
  const ds = officialOnly(JSON.parse(seedRaw) as SeedDataset);
  const ver = JSON.parse(verRaw) as VerificationReport;
  const marker = `seed_boot:${ds.datasetId}:${createHash('sha256').update(seedRaw).update('\n').update(verRaw).digest('hex').slice(0, 16)}`;
  const cfg = { ...DEFAULT_CONFIG, personIngestion: true };

  const conn = await opts.connect();
  let locked = false;
  try {
    const schema = await conn.db.query<{ t: string | null; s: string | null }>(
      `SELECT to_regclass('intelligence.organization')::text AS t, to_regclass('intelligence.intel_settings')::text AS s`,
    );
    if (!schema.rows[0]?.t || !schema.rows[0]?.s) {
      log('[intelligence-seed] não carregado: schema intelligence ausente (migrações do @ln/db)');
      return { status: 'skipped', reason: 'schema_missing' };
    }
    const lk = await conn.db.query<{ ok: boolean }>(`SELECT pg_try_advisory_lock(hashtext($1)) AS ok`, [LOCK_KEY]);
    locked = lk.rows[0]?.ok === true;
    if (!locked) {
      log('[intelligence-seed] outra instância está carregando; nada a fazer');
      return { status: 'skipped', reason: 'locked' };
    }
    const done = await conn.db.query(`SELECT 1 FROM intelligence.intel_settings WHERE key = $1 AND bool_value`, [marker]);
    if (done.rows[0]) return { status: 'skipped', reason: 'already_loaded' };

    const plan = await planSeedLoad(conn.db, ds, ver, cfg);
    if (!plan.ok) {
      log(`[intelligence-seed] não carregado: conjunto inválido (${plan.issues.length} problemas)`);
      return { status: 'skipped', reason: 'invalid', detail: `${plan.issues.length} problemas` };
    }
    const mark = () => conn.db.query(
      `INSERT INTO intelligence.intel_settings (key, bool_value) VALUES ($1, true) ON CONFLICT (key) DO UPDATE SET bool_value = true, updated_at = now()`,
      [marker],
    );
    if (plan.counts.create === 0) {
      await mark();
      log(`[intelligence-seed] ${ds.datasetId}: já no banco (existentes=${plan.counts.exists} recusados=${plan.counts.rejected})`);
      return { status: 'skipped', reason: 'nothing_to_create' };
    }
    const r = await loadSeed(conn.db, ds, ver, cfg);
    await mark();
    const c = r.plan.counts;
    log(`[intelligence-seed] ${ds.datasetId}: carregado (criados=${c.create} existentes=${c.exists} recusados=${c.rejected})`);
    return { status: 'loaded', create: c.create, exists: c.exists, rejected: c.rejected };
  } finally {
    if (locked) await conn.db.query(`SELECT pg_advisory_unlock(hashtext($1))`, [LOCK_KEY]).catch(() => undefined);
    conn.release();
  }
}
