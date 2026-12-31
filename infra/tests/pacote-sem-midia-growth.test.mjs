// As artes das campanhas sociais (packages/growth/**/*.png|jpg|jpeg|mp4|webp|gif) não vão para servidor nenhum: nada em execução as lê e, em 31/12/2026,
// ~19 MB delas levaram o pacote do web a 102,8 MB, acima do limite de 100 MB do upload. O código do @ln/growth (src/) continua no pacote.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { arquivosDoZip } from '../scripts/lib/zip.mjs';

const S = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'scripts');
const RAIZ = join(S, '..', '..');
const MIDIA = /^packages\/growth\/.*\.(png|jpe?g|mp4|webp|gif)$/i;

test('o commit empacotado tem artes de campanha em packages/growth e nenhuma em src/', () => {
  const r = spawnSync('git', ['ls-tree', '-r', '--name-only', 'HEAD', '--', 'packages/growth'], { cwd: RAIZ, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const midia = r.stdout.split('\n').filter((f) => MIDIA.test(f));
  assert.ok(midia.length > 0, 'sem artes em packages/growth: o teste abaixo não prova nada');
  assert.deepEqual(midia.filter((f) => f.startsWith('packages/growth/src/')), [], 'há mídia em src/: confira se o código a lê antes de deixá-la fora do pacote');
});

for (const [app, perfil] of [['web', 'production'], ['workers', 'production']]) {
  test(`pacote ${app} (${perfil}): 0 artes de packages/growth no ZIP; o código do @ln/growth continua`, () => {
    const out = mkdtempSync(join(tmpdir(), 'ln-semmidia-'));
    try {
      const extra = app === 'web' ? ['--subdomain', 'loyaltynews'] : ['--app', 'workers'];
      const r = spawnSync(process.execPath, [join(S, 'package-web.mjs'), '--repo', '.', '--commit', 'HEAD', '--out', out, '--profile', perfil, ...extra], { encoding: 'utf8', cwd: RAIZ });
      assert.equal(r.status, 0, r.stderr + r.stdout);
      const j = JSON.parse(r.stdout);
      const entradas = arquivosDoZip(j.zip).map((e) => (typeof e === 'string' ? e : e.name));
      assert.deepEqual(entradas.filter((f) => MIDIA.test(f)), []);
      assert.ok(entradas.includes('packages/growth/src/index.ts'), 'o código do @ln/growth (importado pelo web e pelo worker) continua no pacote');
      assert.ok(entradas.includes('packages/growth/src/creative/assets.data.ts'), 'os assets da marca embutidos continuam no pacote');
    } finally { rmSync(out, { recursive: true, force: true }); }
  });
}
