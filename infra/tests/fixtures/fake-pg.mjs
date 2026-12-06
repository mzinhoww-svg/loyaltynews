#!/usr/bin/env node
// PostgreSQL FALSO para os testes de backup e restauração (sem servidor): faz o papel de psql, pg_dump e pg_restore conforme o nome com que é
// chamado (FAKE_PG_ROLE). Estado em FAKE_PG_STATE (JSON: { hosts: { <host>: { version, tables: { "schema.t": { rows, md5 } } } } }).
// Confere o que a Vertra exige de um cliente: PGSSLMODE=verify-full, os três PEM em arquivo 0600 com blocos PEM bem formados, e nenhuma senha em argv.
import { appendFileSync, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';

const role = process.env.FAKE_PG_ROLE;
const argv = process.argv.slice(2);
const statePath = process.env.FAKE_PG_STATE;
const load = () => JSON.parse(readFileSync(statePath, 'utf8'));
const save = (s) => writeFileSync(statePath, JSON.stringify(s));
const die = (msg) => { process.stderr.write(`${role}: ${msg}\n`); process.exit(3); };
const log = (o) => { if (process.env.FAKE_PG_LOG) appendFileSync(process.env.FAKE_PG_LOG, JSON.stringify(o) + '\n'); };

if (argv[0] === '--version') {
  const v = role === 'pg_dump' ? process.env.FAKE_PG_DUMP_VERSION : role === 'pg_restore' ? process.env.FAKE_PG_RESTORE_VERSION : '18.1';
  process.stdout.write(`${role} (PostgreSQL) ${v ?? '18.1'}\n`);
  process.exit(0);
}

// TLS como a Vertra exige
const e = process.env;
if (e.PGSSLMODE !== 'verify-full') die(`PGSSLMODE=${e.PGSSLMODE} (esperado verify-full)`);
for (const k of ['PGSSLROOTCERT', 'PGSSLCERT', 'PGSSLKEY']) {
  if (!e[k] || !existsSync(e[k])) die(`${k} ausente`);
  if ((statSync(e[k]).mode & 0o077) !== 0) die(`${k} com permissão aberta (libpq recusa chave legível por outros)`);
  const pem = readFileSync(e[k], 'utf8');
  if (!/^-----BEGIN [A-Z ]+-----\n(?:[A-Za-z0-9+/=]{1,64}\n)+-----END [A-Z ]+-----\n/.test(pem)) die(`${k} não é PEM bem formado`);
}
if (argv.some((a) => e.PGPASSWORD && a.includes(e.PGPASSWORD))) die('senha em argv');
const st = load();
const host = st.hosts[e.PGHOST];
if (!host) die(`host desconhecido ${e.PGHOST}`);
log({ role, host: e.PGHOST, db: e.PGDATABASE, user: e.PGUSER, sslmode: e.PGSSLMODE });

if (role === 'psql') {
  const sql = argv[argv.indexOf('-c') + 1] ?? '';
  if (/show server_version_num/.test(sql)) { process.stdout.write(`${host.version}\n`); process.exit(0); }
  if (/select count\(\*\) from pg_tables/.test(sql)) { process.stdout.write(`${Object.keys(host.tables).length}\n`); process.exit(0); }
  if (/select schemaname\|\|'\.'\|\|tablename from pg_tables/.test(sql)) { process.stdout.write(Object.keys(host.tables).sort().join('\n') + '\n'); process.exit(0); }
  const m = /from "([^"]+)"\."([^"]+)" t/.exec(sql);
  if (m) { const t = host.tables[`${m[1]}.${m[2]}`]; if (!t) die('tabela inexistente'); process.stdout.write(`${t.rows}|${t.md5}\n`); process.exit(0); }
  die(`consulta não simulada: ${sql}`);
}
if (role === 'pg_dump') {
  const f = argv[argv.indexOf('-f') + 1];
  if (!f || !argv.includes('-Fc')) die('esperado -Fc -f <arquivo>');
  writeFileSync(f, `PGDMP-FALSO\n${JSON.stringify(host.tables)}`);
  process.exit(0);
}
if (role === 'pg_restore') {
  const file = argv[argv.length - 1];
  if (!file || file.startsWith('-') || !existsSync(file)) die('sem arquivo de dump (pg_restore leria a entrada padrão vazia)');
  const txt = readFileSync(file, 'utf8');
  if (!txt.startsWith('PGDMP-FALSO\n')) die('dump ilegível');
  if (Object.keys(host.tables).length) die('alvo não está vazio');
  host.tables = JSON.parse(txt.slice('PGDMP-FALSO\n'.length));
  save(st);
  process.exit(0);
}
die('papel desconhecido');
