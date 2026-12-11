#!/usr/bin/env node
// Testes do monorepo + verificações de CI. Uso: node infra/scripts/test.mjs [--skip-ci-checks]
// Ordem: ci-checks (ADR-001 e segredos) → testes de infra (node:test) → `npm test` da raiz (Vitest: pacotes e apps/web/lib).
// O e2e (Playwright, apps/web/e2e) é separado: `npm run e2e` exige build e `npx playwright install chromium` (regra 4 do fast-track).
import { spawnSync } from 'node:child_process';
import { parseArgs, npm, fail, run } from './lib/util.mjs';

const args = parseArgs(process.argv.slice(2));
if (!args['skip-ci-checks']) {
  const r = run(process.execPath, ['infra/scripts/ci-checks.mjs']);
  if (r.status !== 0) fail('ci-checks reprovado', 1);
}
// Os testes de infra sobem os scripts de deploy (guard-env, start-web, migrate) como processos filhos, que recusam CI=true e GITHUB_ACTIONS
// em execução, de propósito. No runner do GitHub essas variáveis vinham herdadas e 9 testes falhavam só por isso (a CI nunca tinha rodado).
// Os testes que precisam de CI=true a definem eles mesmos.
const envDosTestes = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'CI' && !k.startsWith('GITHUB_') && !k.startsWith('RUNNER_')));
const t = spawnSync(process.execPath, ['--test', 'infra/tests/'], { env: envDosTestes, stdio: 'inherit' });
if (t.status !== 0) fail('testes de infra falharam', 1);
const code = npm(['test']);
if (code !== 0) fail(`npm test falhou (código ${code})`, code);
console.log('\ntestes OK');
