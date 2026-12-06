// Acesso ao PostgreSQL da Vertra. Convenção do scaffold (packages/db/src/migrate.ts): DATABASE_URL + TLS com certificado de
// cliente por variável PEM (DB_SSL_CA_PEM, DB_SSL_CERT_PEM, DB_SSL_KEY_PEM). A Vertra exige TLS verify-full; senha sozinha nunca conecta.
// Os PEM vão para arquivos temporários 0600, apagados ao final. Nada de segredo em argv.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { must } from './util.mjs';

/** Identidade NÃO secreta do banco a partir da URL (host e nome do banco; o host da Vertra contém o ID do banco). */
export function parseDbUrl(url) {
  let u;
  try { u = new URL(url); } catch { throw new Error('DATABASE_URL inválida'); }
  if (!/^postgres(ql)?:$/.test(u.protocol)) throw new Error('DATABASE_URL precisa ser postgres://');
  return {
    host: u.hostname.toLowerCase(), port: u.port || '5432', database: decodeURIComponent(u.pathname.replace(/^\//, '')),
    user: decodeURIComponent(u.username), password: decodeURIComponent(u.password),
  };
}

/** origem: { urlVar:'DATABASE_URL', pemPrefix:'DB_SSL' } · ensaio de restauração: { urlVar:'RESTORE_DATABASE_URL', pemPrefix:'RESTORE_DB_SSL' } */
export function pgEnv({ urlVar, pemPrefix }, tmpDir, env = process.env) {
  const need = [urlVar, `${pemPrefix}_CA_PEM`, `${pemPrefix}_CERT_PEM`, `${pemPrefix}_KEY_PEM`].filter((k) => !env[k]);
  if (need.length) throw new Error(`variáveis ausentes: ${need.join(', ')}`);
  const id = parseDbUrl(env[urlVar]);
  const ca = join(tmpDir, `${pemPrefix}.ca.pem`);
  const crt = join(tmpDir, `${pemPrefix}.crt`);
  const key = join(tmpDir, `${pemPrefix}.key`);
  writeFileSync(ca, normalizarPem(env[`${pemPrefix}_CA_PEM`]), { mode: 0o600 });
  writeFileSync(crt, normalizarPem(env[`${pemPrefix}_CERT_PEM`]), { mode: 0o600 });
  writeFileSync(key, normalizarPem(env[`${pemPrefix}_KEY_PEM`]), { mode: 0o600 });
  return {
    PGHOST: id.host, PGPORT: id.port, PGDATABASE: id.database, PGUSER: id.user, PGPASSWORD: id.password,
    PGSSLMODE: 'verify-full', PGSSLROOTCERT: ca, PGSSLCERT: crt, PGSSLKEY: key,
  };
}

const q = (id) => '"' + String(id).replace(/"/g, '""') + '"';

/** Tabelas de usuário a partir das linhas devolvidas pelo banco (schema.tabela). Função pura (testada sem banco). */
export function parseUserTables(rows) {
  return (rows ?? []).map((r) => String(typeof r === 'string' ? r : r.t).trim()).filter(Boolean);
}

const SQL_USER_TABLES = "select table_schema||'.'||table_name as t from information_schema.tables where table_type='BASE TABLE' and table_schema not in ('pg_catalog','information_schema','drizzle') order by 1";

const PEM_BLOCK = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/g;

/**
 * PEM vindo de variável da Vertra, em QUALQUER forma que o painel entrega: aspas ao redor, CRLF, `\n` escapado (a Vertra entrega só a 1ª linha
 * de variável multilinha; por isso os PEM vão em UMA linha com `\n` escapado), achatado com ESPAÇOS no lugar das quebras, ou o PEM inteiro em
 * base64. PORTE FIEL de `normalizePem` em packages/db/src/tls.ts (o runtime do web e dos workers): o backup e o ensaio de restauração aceitam
 * exatamente os mesmos valores que o processo em produção aceita (antes, um PEM achatado com espaços conectava no runtime e quebrava o backup).
 * Reconstrói cada bloco com o corpo em linhas de 64 colunas; forma canônica é mantida como veio.
 */
export function normalizarPem(raw) {
  if (raw === undefined || raw === null) return undefined;
  let v = String(raw).trim();
  if (v.length >= 2 && ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))) v = v.slice(1, -1).trim();
  v = v.replace(/\r\n/g, '\n');
  if (!v.includes('\n') && v.includes('\\n')) v = v.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n');
  if (!v.includes('-----BEGIN ') && /^[A-Za-z0-9+/=\s]+$/.test(v) && v.length > 80) {
    const dec = Buffer.from(v.replace(/\s+/g, ''), 'base64').toString('utf8');
    if (dec.includes('-----BEGIN ')) v = dec.trim();
  }
  if (!v) return undefined;
  const blocks = [];
  for (const m of v.matchAll(PEM_BLOCK)) {
    const rawBody = (m[2] ?? '').trim();
    const canonical = /^[A-Za-z0-9+/=]+(?:\n[A-Za-z0-9+/=]+)*$/.test(rawBody);
    const body = rawBody.replace(/\\+(?:r\\+)?n/g, '').replace(/[^A-Za-z0-9+/=]/g, '');
    const lines = canonical ? rawBody.split('\n') : (body.match(/.{1,64}/g) ?? []);
    blocks.push(`-----BEGIN ${m[1]}-----\n${lines.join('\n')}\n-----END ${m[1]}-----`);
  }
  if (blocks.length > 0) return `${blocks.join('\n')}\n`;
  return v.endsWith('\n') ? v : `${v}\n`;
}

/** Major do PostgreSQL a partir de `server_version_num` (180002 → 18) ou da saída de `pg_dump --version` ("pg_dump (PostgreSQL) 18.1" → 18). */
export function pgMajor(v) {
  const s = String(v ?? '').trim();
  if (/^\d{5,6}$/.test(s)) return Math.floor(Number(s) / 10000);
  const m = /(?:PostgreSQL\)?\s*)(\d+)(?:\.\d+)?/.exec(s.replace(/^.*\(PostgreSQL\)/, '(PostgreSQL)'));
  return m ? Number(m[1]) : null;
}

/**
 * pg_dump/pg_restore precisam ser da MESMA versão major do servidor ou mais novos (o pg_dump mais velho aborta com "server version mismatch";
 * o pg_restore mais velho não lê o formato novo). Devolve null se ok, ou a mensagem do problema. Versão ilegível = problema (falha fechada).
 */
export function toolVersionProblem(tool, toolVersion, serverVersionNum) {
  const t = pgMajor(toolVersion);
  const sv = pgMajor(serverVersionNum);
  if (t === null || sv === null) return `não foi possível ler a versão do ${tool} (${String(toolVersion).slice(0, 60)}) ou do servidor (${serverVersionNum})`;
  if (t < sv) return `${tool} ${t} é mais velho que o servidor PostgreSQL ${sv}: instale o cliente ${sv} ou mais novo (ex.: pacote postgresql-client-${sv})`;
  return null;
}

/** `server_version_num` do servidor (via psql, com o mesmo TLS). */
export function serverVersionNum(env, psql = process.env.PSQL_BIN || 'psql') {
  return must(psql, ['-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', 'show server_version_num'], { env, capture: true }).stdout.trim();
}

/** Opções de conexão do módulo pg a partir de DATABASE_URL e DB_SSL_*_PEM (TLS verify-full com certificado de cliente; nunca disable aqui). */
export function pgClientConfig(env = process.env) {
  const faltam = ['DATABASE_URL', 'DB_SSL_CA_PEM', 'DB_SSL_CERT_PEM', 'DB_SSL_KEY_PEM'].filter((k) => !env[k]);
  if (faltam.length) throw new Error(`variáveis ausentes: ${faltam.join(', ')}`);
  return { connectionString: env.DATABASE_URL, ssl: { ca: normalizarPem(env.DB_SSL_CA_PEM), cert: normalizarPem(env.DB_SSL_CERT_PEM), key: normalizarPem(env.DB_SSL_KEY_PEM), rejectUnauthorized: true }, connectionTimeoutMillis: 10000 };
}

/** Executa um SQL de leitura com o módulo pg do checkout (precisa de node_modules; não usa psql). Devolve as linhas. */
export async function pgQuery(sql, env = process.env, root = process.cwd()) {
  const pg = createRequire(join(root, 'package.json'))('pg');
  const client = new pg.Client(pgClientConfig(env));
  client.on('error', () => undefined);
  await client.connect();
  try { return (await client.query(sql)).rows; } finally { await client.end(); }
}

/** Tabelas de usuário do banco (ignora catálogos do PostgreSQL e o schema `drizzle`, que só guarda o controle das migrações). Vazio = banco novo. */
export async function userTablesPg(env = process.env, root = process.cwd()) {
  return parseUserTables(await pgQuery(SQL_USER_TABLES, env, root));
}

/** Contagem e checksum por tabela (ADR-012: "contagens e checksums por tabela iguais"). */
export function tableStats(env, psql = process.env.PSQL_BIN || 'psql') {
  const list = must(psql, ['-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c',
    "select schemaname||'.'||tablename from pg_tables where schemaname not in ('pg_catalog','information_schema') order by 1"],
  { env, capture: true }).stdout.split('\n').map((s) => s.trim()).filter(Boolean);
  const stats = {};
  for (const full of list) {
    const [schema, table] = full.split('.');
    const sql = `select count(*)||'|'||md5(coalesce(string_agg(t::text, E'\\n' order by t::text), '')) from ${q(schema)}.${q(table)} t`;
    const out = must(psql, ['-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', sql], { env, capture: true }).stdout.trim();
    const [rows, md5] = out.split('|');
    stats[full] = { rows: Number(rows), md5 };
  }
  return stats;
}

export function compareStats(expected, actual) {
  const diffs = [];
  for (const t of new Set([...Object.keys(expected), ...Object.keys(actual)])) {
    const a = expected[t]; const b = actual[t];
    if (!a) diffs.push(`${t}: tabela inesperada no destino`);
    else if (!b) diffs.push(`${t}: ausente no destino`);
    else if (a.rows !== b.rows || a.md5 !== b.md5) diffs.push(`${t}: origem ${a.rows} linhas/${a.md5.slice(0, 8)} != destino ${b.rows} linhas/${b.md5.slice(0, 8)}`);
  }
  return diffs;
}
