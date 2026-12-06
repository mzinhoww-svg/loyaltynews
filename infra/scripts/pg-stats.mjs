#!/usr/bin/env node
// ADR-012, ensaio pelo snapshot da Vertra: fotografia (contagem e MD5 por tabela + versão do servidor) do banco de ORIGEM tirada logo ANTES do
// `create_snapshot`, com as escritas congeladas. Depois do `restore_snapshot` num banco descartável, `restore-check.mjs --already-restored
// --stats-file <arquivo>` compara o restaurado com esta fotografia. Só leitura (SELECT), mas lê TODAS as linhas: só staging.
// Uso (na raiz): node infra/scripts/pg-stats.mjs --env staging --out <arquivo.json>
// Ambiente: DATABASE_URL + DB_SSL_CA_PEM/DB_SSL_CERT_PEM/DB_SSL_KEY_PEM do banco de staging (o registrado em infra/vertra/bindings.json); psql 18.
import { writeFileSync } from 'node:fs';
import { parseArgs, fail, requireEnv, withTempDir } from './lib/util.mjs';
import { pgEnv, serverVersionNum, tableStats } from './lib/pg.mjs';
import { assertBound, canonEnv } from './lib/binding.mjs';

const args = parseArgs(process.argv.slice(2));
const envName = canonEnv(args.env);
if (envName !== 'staging') fail('use --env staging (a fotografia lê todas as linhas: produção fica fora do ensaio)', 2);
if (typeof args.out !== 'string') fail('use --out <arquivo.json>', 2);
requireEnv(['DATABASE_URL']);

let source;
try { source = assertBound({ env: envName, databaseUrl: process.env.DATABASE_URL, root: process.cwd() }); } catch (e) { fail(`vínculo ambiente/banco: ${e.message}`); }

try {
  await withTempDir('ln-stats-', async (tmp) => {
    const pe = pgEnv({ urlVar: 'DATABASE_URL', pemPrefix: 'DB_SSL' }, tmp);
    const foto = { schema: 1, env: envName, source: { host: source.host, database: source.database }, createdAt: new Date().toISOString(), serverVersionNum: serverVersionNum(pe), stats: tableStats(pe) };
    writeFileSync(args.out, JSON.stringify(foto, null, 2), { mode: 0o600 });
    console.log(JSON.stringify({ ok: true, env: envName, banco: `${source.host}/${source.database}`, tabelas: Object.keys(foto.stats).length, serverVersionNum: foto.serverVersionNum, out: args.out }));
  });
} catch (e) {
  fail(`fotografia falhou: ${e.message}`);
}
