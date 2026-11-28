// Parecer 64 da Security (28/11/2026): os dados medidos do benchmark (URL, título e trecho de páginas de terceiros) estavam indo nos pacotes de publicação.
// Nenhum app os lê; o package-web exclui a pasta e recusa o pacote que a contenha. O código do pacote (src) continua entrando.
// O pacote sai de um COMMIT (git archive): o teste empacota o HEAD.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { arquivosDoZip } from '../scripts/lib/zip.mjs';

const S = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts');
const RAIZ = join(S, '..', '..');
const DADOS = 'packages/scraping-benchmark/data';

for (const app of ['web', 'workers']) {
  test(`pacote ${app} (montado de verdade): sem ${DADOS} na pasta e no ZIP; o código do pacote continua`, () => {
    const out = mkdtempSync(join(tmpdir(), 'ln-pkgdata-'));
    try {
      assert.ok(spawnSync('git', ['-C', RAIZ, 'ls-tree', '--name-only', 'HEAD', '--', DADOS], { encoding: 'utf8' }).stdout.trim(), 'o repositório ainda tem a pasta: o teste prova a exclusão, não a ausência');
      const extra = app === 'workers' ? ['--app', 'workers'] : ['--subdomain', 'loyaltynews-stg'];
      const r = spawnSync(process.execPath, [join(S, 'package-web.mjs'), '--repo', '.', '--commit', 'HEAD', '--out', out, '--profile', 'staging', ...extra], { encoding: 'utf8', cwd: RAIZ });
      assert.equal(r.status, 0, r.stderr + r.stdout);
      const { pasta, zip } = JSON.parse(r.stdout);
      assert.ok(!existsSync(join(pasta, DADOS)), 'a pasta de dados entrou no pacote');
      const entradas = arquivosDoZip(zip);
      assert.deepEqual(entradas.map(String).filter((f) => f.includes(`${DADOS}/`)), [], 'a pasta de dados entrou no ZIP');
      assert.ok(existsSync(join(pasta, 'packages/scraping-benchmark/src/index.ts')), 'o código do pacote sumiu');
    } finally { rmSync(out, { recursive: true, force: true }); }
  });
}
