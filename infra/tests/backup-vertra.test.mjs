// L-12: backup e ensaio de restauração contra o PostgreSQL da Vertra (TLS verify-full + certificado de cliente por DB_SSL_*_PEM), com um
// PostgreSQL FALSO (infra/tests/fixtures/fake-pg.mjs) no lugar de psql/pg_dump/pg_restore: prova o que os scripts entregam ao cliente (modo TLS,
// arquivos PEM 0600 bem formados a partir das formas que o painel da Vertra entrega, versão do cliente x servidor, arquivo do dump no pg_restore)
// e os dois caminhos do ensaio (dump cifrado e snapshot da Vertra já restaurado). Nada aqui toca banco real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { normalizarPem, pgMajor, toolVersionProblem } from '../scripts/lib/pg.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const S = join(HERE, '..', 'scripts');
const FAKE = join(HERE, 'fixtures', 'fake-pg.mjs');
const GPG = process.env.GPG_BIN || 'gpg';
const hasGpg = !spawnSync(GPG, ['--version']).error;
const posix = process.platform !== 'win32';
const HOST_STG = 'aaaa1111bbbb2222cccc3333dddd4444.db.usa1.vertraweb.app';
const HOST_PRD = 'eeee5555ffff6666aaaa7777bbbb8888.db.usa1.vertraweb.app';
const HOST_SCRATCH = 'scratch0000ffff.db.usa1.vertraweb.app';
const URL_STG = `postgres://vertracloud:s3nh%40forte@${HOST_STG}:51000/vertracloud?sslmode=require`;
const URL_SCRATCH = `postgres://vertracloud:outra@${HOST_SCRATCH}:53000/vertracloud`;
const B64 = 'MIIBszCCAVmgAwIBAgIUQ29ycG8gZmFsc28gZGUgY2VydGlmaWNhZG8gcGFyYSB0ZXN0ZSBkZSBQRU0gbm9ybWFsaXphZG8gZW0gNjQgY29sdW5hcw==';
const CERT = `-----BEGIN CERTIFICATE-----\n${B64.match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`;
const KEY = CERT.replace(/CERTIFICATE/g, 'PRIVATE KEY');
// as formas que o painel de variáveis da Vertra entrega
const umaLinha = (p) => p.trim().split('\n').join('\\n');
const comEspacos = (p) => p.trim().split('\n').join(' ');
const emBase64 = (p) => Buffer.from(p).toString('base64');

const TABLES = { 'public.articles': { rows: 12, md5: 'a'.repeat(32) }, 'public.users': { rows: 3, md5: 'b'.repeat(32) }, 'drizzle.__drizzle_migrations': { rows: 40, md5: 'c'.repeat(32) } };

test('normalizarPem dos scripts = normalizePem do runtime (packages/db/src/tls.ts) em todas as formas que a Vertra entrega', async () => {
  const { normalizePem } = await import('../../packages/db/src/tls.ts');
  const chain = CERT + CERT;
  const casos = [CERT, umaLinha(CERT), comEspacos(CERT), emBase64(CERT), `"${umaLinha(CERT)}"`, CERT.replace(/\n/g, '\r\n'), umaLinha(chain), comEspacos(KEY), `'${comEspacos(chain)}'`];
  for (const c of casos) {
    assert.equal(normalizarPem(c), normalizePem(c), JSON.stringify(c).slice(0, 60));
    assert.match(normalizarPem(c), /^-----BEGIN [A-Z ]+-----\n(?:[A-Za-z0-9+/=]{1,64}\n)+-----END [A-Z ]+-----\n/);
  }
  assert.equal(normalizarPem(comEspacos(CERT)), CERT);
  assert.equal(normalizarPem(emBase64(KEY)), KEY);
  assert.equal(normalizarPem(''), undefined);
});

test('versão do cliente x servidor: pg_dump/pg_restore mais velhos que o servidor são recusados; versão ilegível também', () => {
  assert.equal(pgMajor('pg_dump (PostgreSQL) 18.1 (Ubuntu 18.1-1.pgdg24.04+1)'), 18);
  assert.equal(pgMajor('170005'), 17);
  assert.equal(toolVersionProblem('pg_dump', 'pg_dump (PostgreSQL) 18.1', '180001'), null);
  assert.equal(toolVersionProblem('pg_dump', 'pg_dump (PostgreSQL) 19.0', '180001'), null);
  assert.match(toolVersionProblem('pg_dump', 'pg_dump (PostgreSQL) 16.4', '180001'), /mais velho que o servidor PostgreSQL 18.*postgresql-client-18/);
  assert.match(toolVersionProblem('pg_restore', 'lixo', '180001'), /não foi possível ler/);
});

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'ln-bkv-'));
  const bin = join(root, 'bin'); mkdirSync(bin);
  for (const role of ['psql', 'pg_dump', 'pg_restore']) {
    const p = join(bin, role);
    writeFileSync(p, `#!/bin/sh\nFAKE_PG_ROLE=${role} exec "${process.execPath}" "${FAKE}" "$@"\n`);
    chmodSync(p, 0o755);
  }
  const repo = join(root, 'repo'); mkdirSync(join(repo, 'infra/vertra'), { recursive: true });
  writeFileSync(join(repo, 'infra/vertra/bindings.json'), JSON.stringify({ schema: 1, ambientes: { staging: { dbHost: HOST_STG, dbName: 'vertracloud' }, production: { dbHost: HOST_PRD, dbName: 'vertracloud' } } }));
  const state = join(root, 'state.json');
  writeFileSync(state, JSON.stringify({ hosts: { [HOST_STG]: { version: '180001', tables: TABLES }, [HOST_SCRATCH]: { version: '180001', tables: {} } } }));
  const home = join(root, 'gnupg'); mkdirSync(home, { mode: 0o700 });
  const env = { ...process.env, PSQL_BIN: join(bin, 'psql'), PG_DUMP_BIN: join(bin, 'pg_dump'), PG_RESTORE_BIN: join(bin, 'pg_restore'), FAKE_PG_STATE: state, FAKE_PG_LOG: join(root, 'pg.log'), GNUPGHOME: home };
  for (const k of ['APP_ENV', 'CI', 'DB_SSL_MODE', 'BACKUP_TEST_DUMP_FILE', 'DATABASE_URL']) delete env[k];
  return { root, repo, state, home, env, dest: join(root, 'dest') };
}
const node = (c, script, args, extra = {}) => spawnSync(process.execPath, [join(S, script), ...args], { cwd: c.repo, encoding: 'utf8', env: { ...c.env, ...extra } });
const setState = (c, f) => { const s = JSON.parse(readFileSync(c.state, 'utf8')); f(s); writeFileSync(c.state, JSON.stringify(s)); };
const getState = (c) => JSON.parse(readFileSync(c.state, 'utf8'));
// DB_SSL_* como a Vertra entrega (cada um numa forma diferente)
const SRC_TLS = { DATABASE_URL: URL_STG, DB_SSL_CA_PEM: umaLinha(CERT), DB_SSL_CERT_PEM: comEspacos(CERT), DB_SSL_KEY_PEM: emBase64(KEY) };
const DST_TLS = { RESTORE_DATABASE_URL: URL_SCRATCH, RESTORE_DB_SSL_CA_PEM: comEspacos(CERT), RESTORE_DB_SSL_CERT_PEM: umaLinha(CERT), RESTORE_DB_SSL_KEY_PEM: `"${umaLinha(KEY)}"` };

function gpgKey(c) {
  const g = (a) => spawnSync(GPG, ['--batch', '--yes', '--no-tty', '--pinentry-mode', 'loopback', '--passphrase', '', ...a], { env: { ...process.env, GNUPGHOME: c.home }, encoding: 'utf8' });
  assert.equal(g(['--quick-generate-key', 'ln-teste <teste@example.invalid>', 'ed25519', 'cert', '1d']).status, 0);
  const fpr = g(['--with-colons', '--list-keys']).stdout.split('\n').find((l) => l.startsWith('fpr:')).split(':')[9];
  assert.equal(g(['--quick-add-key', fpr, 'cv25519', 'encr', '1d']).status, 0);
  return g(['--armor', '--export', fpr]).stdout;
}

test('caminho pg_dump: backup com DB_SSL_* da Vertra (verify-full, PEM 0600) → ensaio em banco descartável → contagens e checksums iguais', { skip: (!posix || !hasGpg) && 'precisa de sh e gpg' }, () => {
  const c = setup();
  try {
    const pub = gpgKey(c);
    const bk = node(c, 'backup-pg.mjs', ['--stats'], { BACKUP_ENV: 'staging', BACKUP_DEST: c.dest, BACKUP_GPG_PUBKEY_PEM: pub, ...SRC_TLS });
    assert.equal(bk.status, 0, bk.stderr);
    const latest = JSON.parse(readFileSync(join(c.dest, 'latest-staging.json'), 'utf8'));
    const manifest = JSON.parse(readFileSync(join(c.dest, latest.manifest), 'utf8'));
    assert.equal(manifest.serverVersionNum, '180001');
    assert.match(manifest.pgDumpVersion, /PostgreSQL\) 18/);
    assert.deepEqual(manifest.stats, TABLES);
    assert.ok(!JSON.stringify(manifest).includes('s3nh'), 'nenhuma credencial no manifesto');
    const lines = readFileSync(join(c.root, 'pg.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.ok(lines.every((l) => l.sslmode === 'verify-full'));
    assert.ok(lines.some((l) => l.role === 'pg_dump' && l.host === HOST_STG && l.db === 'vertracloud' && l.user === 'vertracloud'));

    const rs = node(c, 'restore-check.mjs', ['--env', 'staging', '--scratch'], { BACKUP_DEST: c.dest, ...DST_TLS });
    assert.equal(rs.status, 0, rs.stderr + rs.stdout);
    const out = JSON.parse(rs.stdout);
    assert.equal(out.ok, true);
    assert.equal(out.modo, 'pg_dump');
    assert.deepEqual(out.diffs, []);
    assert.deepEqual(getState(c).hosts[HOST_SCRATCH].tables, TABLES, 'o pg_restore recebeu o arquivo do dump e restaurou');

    // alvo não vazio (o ensaio já rodou): recusado antes de baixar
    const again = node(c, 'restore-check.mjs', ['--env', 'staging', '--scratch'], { BACKUP_DEST: c.dest, ...DST_TLS });
    assert.equal(again.status, 1);
    assert.match(again.stderr, /não está vazia/);
    // alvo PostgreSQL 17 com origem 18: recusado
    setState(c, (s) => { s.hosts[HOST_SCRATCH] = { version: '170005', tables: {} }; });
    const velho = node(c, 'restore-check.mjs', ['--env', 'staging', '--scratch'], { BACKUP_DEST: c.dest, ...DST_TLS });
    assert.equal(velho.status, 1);
    assert.match(velho.stderr, /mais velha que a origem/);
    // pg_restore 17 contra dump de servidor 18: recusado
    setState(c, (s) => { s.hosts[HOST_SCRATCH] = { version: '180001', tables: {} }; });
    const cli = node(c, 'restore-check.mjs', ['--env', 'staging', '--scratch'], { BACKUP_DEST: c.dest, FAKE_PG_RESTORE_VERSION: '17.2', ...DST_TLS });
    assert.equal(cli.status, 1);
    assert.match(cli.stderr, /pg_restore 17 é mais velho/);
  } finally { rmSync(c.root, { recursive: true, force: true }); }
});

test('backup recusa pg_dump mais velho que o servidor da Vertra (antes de gerar qualquer arquivo) e PEM ausente', { skip: (!posix || !hasGpg) && 'precisa de sh e gpg' }, () => {
  const c = setup();
  try {
    const pub = gpgKey(c);
    const r = node(c, 'backup-pg.mjs', [], { BACKUP_ENV: 'staging', BACKUP_DEST: c.dest, BACKUP_GPG_PUBKEY_PEM: pub, FAKE_PG_DUMP_VERSION: '16.4', ...SRC_TLS });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /pg_dump 16 é mais velho que o servidor PostgreSQL 18/);
    assert.equal(existsSync(join(c.dest, 'latest-staging.json')), false);
    const semChave = node(c, 'backup-pg.mjs', [], { BACKUP_ENV: 'staging', BACKUP_DEST: c.dest, BACKUP_GPG_PUBKEY_PEM: pub, ...SRC_TLS, DB_SSL_KEY_PEM: '' });
    assert.notEqual(semChave.status, 0);
    assert.match(semChave.stderr, /DB_SSL_KEY_PEM/);
  } finally { rmSync(c.root, { recursive: true, force: true }); }
});

test('caminho snapshot da Vertra: fotografia da origem (pg-stats) → restore_snapshot no banco descartável → --already-restored compara', { skip: !posix && 'precisa de sh' }, () => {
  const c = setup();
  try {
    const foto = join(c.root, 'foto.json');
    assert.equal(node(c, 'pg-stats.mjs', ['--env', 'production', '--out', foto], SRC_TLS).status, 2, 'produção fica fora do ensaio');
    const ps = node(c, 'pg-stats.mjs', ['--env', 'staging', '--out', foto], SRC_TLS);
    assert.equal(ps.status, 0, ps.stderr);
    const f = JSON.parse(readFileSync(foto, 'utf8'));
    assert.deepEqual({ env: f.env, source: f.source, serverVersionNum: f.serverVersionNum, stats: f.stats }, { env: 'staging', source: { host: HOST_STG, database: 'vertracloud' }, serverVersionNum: '180001', stats: TABLES });
    const args = ['--env', 'staging', '--scratch', '--already-restored', '--stats-file', foto];
    // sem --stats-file: uso errado
    assert.equal(node(c, 'restore-check.mjs', ['--env', 'staging', '--scratch', '--already-restored'], DST_TLS).status, 2);
    // o restore_snapshot ainda não terminou (alvo vazio): recusado
    let r = node(c, 'restore-check.mjs', args, DST_TLS);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /vazia: o restore_snapshot ainda não terminou/);
    // terminou: igual à fotografia
    setState(c, (s) => { s.hosts[HOST_SCRATCH].tables = structuredClone(TABLES); });
    const inicio = new Date(Date.now() - 12 * 60_000).toISOString();
    r = node(c, 'restore-check.mjs', [...args, '--started-at', inicio], DST_TLS);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const out = JSON.parse(r.stdout);
    assert.equal(out.modo, 'snapshot-vertra');
    assert.ok(out.minutes >= 12 && out.withinRto);
    // linha perdida no restaurado: reprova com a tabela apontada
    setState(c, (s) => { s.hosts[HOST_SCRATCH].tables['public.users'] = { rows: 2, md5: 'd'.repeat(32) }; });
    r = node(c, 'restore-check.mjs', args, DST_TLS);
    assert.equal(r.status, 1);
    assert.match(JSON.parse(r.stdout).diffs.join('\n'), /public\.users: origem 3 linhas/);
    // alvo = banco registrado (restore_snapshot SEM target_id cai em cima do próprio banco): recusado
    r = node(c, 'restore-check.mjs', args, { ...DST_TLS, RESTORE_DATABASE_URL: URL_STG });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /banco de "staging"/);
    // fotografia de outro banco
    writeFileSync(foto, JSON.stringify({ ...f, source: { host: HOST_PRD, database: 'vertracloud' } }));
    r = node(c, 'restore-check.mjs', args, DST_TLS);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /não é o banco registrado/);
  } finally { rmSync(c.root, { recursive: true, force: true }); }
});
