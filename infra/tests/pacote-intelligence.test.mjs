// DP-118 (06/12/2026): o worker de PRODUÇÃO leva o conjunto público do Intelligence (carga idempotente na subida e releitura) e pode ligar os jobs
// de alertas e releitura pelo pacote, desde que o commit tenha intelligencePessoas em PRODUCTION_FLAGS_ON. No staging continua exigindo --flags.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { arquivosDoZip } from '../scripts/lib/zip.mjs';

const S = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'scripts');
const RAIZ = join(S, '..', '..');
const SEED = 'packages/intelligence/data/seed.public.v8.json';
const pacote = (args) => {
  const out = mkdtempSync(join(tmpdir(), 'ln-intel-'));
  const r = spawnSync(process.execPath, [join(S, 'package-web.mjs'), '--repo', '.', '--commit', 'HEAD', '--out', out, '--app', 'workers', ...args], { encoding: 'utf8', cwd: RAIZ });
  return { r, out };
};

test('pacote do worker de produção com --intelligence-alertas --intelligence-releitura: conjunto no ZIP, jobs no release.json e LN_* em set_env (sem chave de provedor)', () => {
  const { r, out } = pacote(['--profile', 'production', '--intelligence-alertas', '--intelligence-releitura']);
  try {
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const j = JSON.parse(r.stdout);
    const entradas = arquivosDoZip(j.zip).map((e) => (typeof e === 'string' ? e : e.name));
    assert.ok(entradas.includes(SEED), 'conjunto público no ZIP');
    assert.ok(entradas.includes(SEED.replace(/\.json$/, '.verification.json')), 'relatório de verificação no ZIP');
    const rel = JSON.parse(readFileSync(join(j.pasta, 'release.json'), 'utf8'));
    assert.deepEqual(rel.jobsIntelligence, ['alertas', 'releitura']);
    assert.ok(rel.flagsPorCommit.includes('intelligencePessoas'));
    const m = JSON.parse(readFileSync(j.manifesto, 'utf8'));
    const env = Object.fromEntries(m.depois_do_create.set_env.map((e) => [e.nome, e.valor]));
    assert.equal(env.APP_ENV, 'production');
    assert.equal(env.LN_INTELLIGENCE_ALERTS, 'on');
    assert.equal(env.LN_INTELLIGENCE_REREAD, 'on');
    assert.equal(env.LN_INTELLIGENCE_PESSOAS, 'on');
    assert.equal(env.LN_REREAD_SEED, SEED);
    assert.equal(env.LN_FLAGS_ON, undefined, 'produção nunca leva LN_FLAGS_ON');
    assert.ok(!JSON.stringify(m.segredos_pelo_cofre_nunca_em_arquivo).includes('BRIGHTDATA_API_KEY'), 'chave do provedor só no staging');
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test('pacote do worker de produção sem os jobs também leva o conjunto (a carga na subida só depende da flag por commit)', () => {
  const { r, out } = pacote(['--profile', 'production']);
  try {
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const j = JSON.parse(r.stdout);
    assert.ok(arquivosDoZip(j.zip).map((e) => (typeof e === 'string' ? e : e.name)).includes(SEED));
    assert.deepEqual(JSON.parse(readFileSync(join(j.pasta, 'release.json'), 'utf8')).jobsIntelligence, []);
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test('staging continua exigindo --flags intelligencePessoas para os jobs de Intelligence', () => {
  const { r, out } = pacote(['--profile', 'staging', '--intelligence-alertas']);
  try {
    assert.equal(r.status, 2, r.stdout);
    assert.match(r.stderr, /exige --flags intelligencePessoas no staging/);
  } finally { rmSync(out, { recursive: true, force: true }); }
});
