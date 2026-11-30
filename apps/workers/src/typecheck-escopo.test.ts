// B04: `apps/workers` precisa estar na checagem de tipos da raiz (`npm run typecheck`). O `exclude` vence o `include` no TypeScript:
// um `exclude` largo ("apps") tirava os workers da checagem sem aviso. Este teste lê a configuração como o `tsc` lê.
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const RAIZ = fileURLToPath(new URL('../../..', import.meta.url));
const normal = (p: string) => resolve(p).replaceAll('\\', '/').toLowerCase();

const fontes = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? fontes(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []);

describe('checagem de tipos da raiz', () => {
  it('inclui todos os arquivos TypeScript de apps/workers/src', () => {
    const lido = ts.readConfigFile(join(RAIZ, 'tsconfig.json'), (p) => ts.sys.readFile(p));
    expect(lido.error).toBeUndefined();
    const incluidos = new Set(ts.parseJsonConfigFileContent(lido.config, ts.sys, RAIZ).fileNames.map(normal));
    const esperados = fontes(join(RAIZ, 'apps', 'workers', 'src')).map(normal);
    expect(esperados.length).toBeGreaterThan(20);
    expect(esperados.filter((f) => !incluidos.has(f))).toEqual([]);
  });
});
