#!/usr/bin/env node
// ADR-012: ensaio de restauração. Dois caminhos, os dois só contra uma instância NOVA e descartável (nunca o banco de um ambiente registrado):
//
//  A) pg_dump (padrão): baixa o dump cifrado do destino externo, confere os hashes, restaura numa instância VAZIA e compara contagens e checksums
//     por tabela com o manifesto, medindo o tempo contra o RTO alvo (4 h).
//     node infra/scripts/restore-check.mjs --env staging --scratch [--file <nome.dump.gpg>] [--rto-min 240]
//     Ambiente: BACKUP_DEST (+ AWS_* se s3://); GNUPGHOME com a chave PRIVADA de backup (só quem restaura a tem).
//
//  B) snapshot da Vertra já restaurado (`restore_snapshot` com `target_id` = banco descartável): NÃO baixa nem restaura nada; compara as
//     contagens e checksums do banco restaurado com a fotografia tirada da origem logo antes do `create_snapshot` (pg-stats.mjs).
//     node infra/scripts/restore-check.mjs --env staging --scratch --already-restored --stats-file <fotografia.json> [--started-at <ISO>] [--rto-min 240]
//     `--started-at`: quando o restore_snapshot foi pedido (o tempo medido vai até a conferência terminar).
//
// Os dois: RESTORE_DATABASE_URL, RESTORE_DB_SSL_CA_PEM, RESTORE_DB_SSL_CERT_PEM, RESTORE_DB_SSL_KEY_PEM (TLS verify-full com certificado de cliente,
// como a Vertra exige; PEM em qualquer forma que o painel entrega). Confere a versão: alvo e pg_restore >= versão major do servidor de origem.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs, fail, requireEnv, sha256File, withTempDir, must, run } from './lib/util.mjs';
import { decryptFile } from './lib/gpg.mjs';
import { getFile, readText } from './lib/dest.mjs';
import { pgEnv, tableStats, compareStats, parseDbUrl, pgMajor, serverVersionNum, toolVersionProblem } from './lib/pg.mjs';
import { loadBindings, canonEnv } from './lib/binding.mjs';

const args = parseArgs(process.argv.slice(2));
if (!args.scratch) fail('exigido --scratch: confirme que o alvo é uma instância descartável e vazia', 2);
const already = !!args['already-restored'];
if (already && typeof args['stats-file'] !== 'string') fail('--already-restored exige --stats-file <fotografia.json> (pg-stats.mjs, tirada da origem logo antes do create_snapshot)', 2);
if (!already) requireEnv(['BACKUP_DEST']);
const envName = canonEnv(args.env);
if (!envName) fail('use --env staging|production', 2);
const rtoMin = Number(args['rto-min'] ?? 240);
requireEnv(['RESTORE_DATABASE_URL', 'RESTORE_DB_SSL_CA_PEM', 'RESTORE_DB_SSL_CERT_PEM', 'RESTORE_DB_SSL_KEY_PEM']);

// o alvo do ensaio nunca pode ser o banco de um ambiente registrado, nem o banco de origem em uso
const alvo = parseDbUrl(process.env.RESTORE_DATABASE_URL);
const registrados = Object.entries(loadBindings(process.cwd()).ambientes ?? {}).filter(([, v]) => v?.dbHost).map(([k, v]) => [k, String(v.dbHost).toLowerCase()]);
const hit = registrados.find(([, h]) => h === alvo.host);
if (hit) fail(`RESTORE_DATABASE_URL aponta para o banco de "${hit[0]}": recusado (o ensaio exige instância nova)`, 2);
if (process.env.DATABASE_URL && parseDbUrl(process.env.DATABASE_URL).host === alvo.host) fail('RESTORE_DATABASE_URL tem o mesmo servidor de DATABASE_URL: recusado', 2);

const pgRestore = process.env.PG_RESTORE_BIN || 'pg_restore';
const psql = process.env.PSQL_BIN || 'psql';
let t0 = Date.now();
if (already && args['started-at'] !== undefined) {
  const s = Date.parse(String(args['started-at']));
  if (!Number.isFinite(s) || s > Date.now()) fail('--started-at inválido (ISO 8601, no passado)', 2);
  t0 = s;
}

/** Origem registrada: a fotografia/manifesto tem de ser do banco registrado para o ambiente. */
function assertSource(source) {
  const reg = loadBindings(process.cwd()).ambientes?.[envName];
  if (reg?.dbHost && String(source?.host).toLowerCase() !== String(reg.dbHost).toLowerCase()) throw new Error('a origem não é o banco registrado para este ambiente');
}

/** Alvo mais velho que a origem não serve (o restore falha ou perde o que a versão nova tem). */
function assertTargetVersion(pe, sourceVersionNum) {
  const target = serverVersionNum(pe, psql);
  const src = pgMajor(sourceVersionNum);
  if (src !== null && (pgMajor(target) ?? 0) < src) throw new Error(`instância de destino é PostgreSQL ${pgMajor(target)}, mais velha que a origem (${src}): recusado`);
  return target;
}

const userTables = (pe) => must(psql, ['-X', '-At', '-c', "select count(*) from pg_tables where schemaname not in ('pg_catalog','information_schema')"], { env: pe, capture: true }).stdout.trim();

try {
  const report = await withTempDir('ln-restore-', async (tmp) => {
    const pe = pgEnv({ urlVar: 'RESTORE_DATABASE_URL', pemPrefix: 'RESTORE_DB_SSL' }, tmp);

    if (already) {
      const foto = JSON.parse(readFileSync(String(args['stats-file']), 'utf8'));
      if (foto.env !== envName) throw new Error(`fotografia é do ambiente "${foto.env}", não "${envName}"`);
      if (!foto.stats || typeof foto.stats !== 'object') throw new Error('fotografia sem stats');
      assertSource(foto.source);
      const targetVersion = assertTargetVersion(pe, foto.serverVersionNum);
      if (userTables(pe) === '0') throw new Error('instância de destino está vazia: o restore_snapshot ainda não terminou (get_snapshot_job) ou foi para outro banco');
      const diffs = compareStats(foto.stats, tableStats(pe, psql));
      const minutes = (Date.now() - t0) / 60000;
      return { modo: 'snapshot-vertra', file: null, statsChecked: true, diffs, targetVersion, minutes: Math.round(minutes * 10) / 10, rtoMin, withinRto: minutes <= rtoMin };
    }

    const dest = process.env.BACKUP_DEST;
    const latest = JSON.parse(readText(dest, `latest-${envName}.json`, tmp));
    const name = args.file || latest.file;
    const mName = name.replace(/\.dump\.gpg$/, '.manifest.json');
    const manifest = JSON.parse(readText(dest, mName, tmp));
    if (manifest.env !== envName) throw new Error(`manifesto é do ambiente "${manifest.env}", não "${envName}"`);
    assertSource(manifest.source);
    // versões ANTES de baixar o dump (falha rápida): alvo e pg_restore >= origem
    const targetVersion = assertTargetVersion(pe, manifest.serverVersionNum);
    const restoreVersion = String(run(pgRestore, ['--version'], { capture: true }).stdout || '').trim();
    const srcMajor = pgMajor(manifest.serverVersionNum) ?? pgMajor(manifest.pgDumpVersion);
    if (srcMajor !== null) {
      const problem = toolVersionProblem('pg_restore', restoreVersion, srcMajor * 10000);
      if (problem) throw new Error(problem);
    }
    const existing = userTables(pe);
    if (existing !== '0') throw new Error(`instância de destino não está vazia (${existing} tabelas): recusado`);

    const enc = join(tmp, name);
    getFile(dest, name, enc);
    if ((await sha256File(enc)) !== manifest.encryptedSha256) throw new Error('SHA-256 do arquivo cifrado difere do manifesto');
    const plain = join(tmp, name.replace(/\.gpg$/, ''));
    decryptFile(enc, plain, { home: process.env.GNUPGHOME });
    if ((await sha256File(plain)) !== manifest.plaintextSha256) throw new Error('SHA-256 do dump decifrado difere do manifesto');
    must(pgRestore, ['--no-owner', '--no-privileges', '--exit-on-error', '-d', pe.PGDATABASE, plain], { env: pe });

    let diffs = [];
    let statsChecked = false;
    if (manifest.stats) { statsChecked = true; diffs = compareStats(manifest.stats, tableStats(pe, psql)); }
    const minutes = (Date.now() - t0) / 60000;
    return { modo: 'pg_dump', file: name, statsChecked, diffs, targetVersion, minutes: Math.round(minutes * 10) / 10, rtoMin, withinRto: minutes <= rtoMin };
  });
  const ok = report.diffs.length === 0 && report.statsChecked && report.withinRto;
  console.log(JSON.stringify({ ok, ...report, aviso: report.statsChecked ? undefined : 'dump sem stats: refaça o backup com --stats; sem comparação por tabela o ensaio NÃO vale' }, null, 2));
  process.exit(ok ? 0 : 1);
} catch (e) {
  fail(`ensaio de restauração falhou: ${e.message}`);
}
