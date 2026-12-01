import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const web = fileURLToPath(new URL('./apps/web/', import.meta.url));

export default defineConfig({
  test: {
    testTimeout: 30_000,
    // beforeAll migra PGlite; com a máquina carregada passa de 10 s (Frente 02).
    hookTimeout: 120_000,
    projects: [
      {
        // Apelidos do app web (tsconfig do Next): o teste de todas as rotas importa também as telas e ações do Studio.
        resolve: {
          alias: [
            { find: /^@\//, replacement: web },
            { find: '@ln-studio/e2e-backend', replacement: `${web}lib/studio/e2e-backend.prod.ts` },
          ],
        },
        test: {
          name: 'node',
          // Paralelismo limitado: os testes de banco (PGlite em WASM) falham por tempo sob carga paralela total.
          maxWorkers: 4,
          // Vitest 5 exige grupo próprio quando o maxWorkers difere do projeto de UI; roda depois do UI.
          sequence: { groupOrder: 1 },
          include: [
            'packages/*/src/**/*.test.{ts,tsx}',
            'apps/workers/src/**/*.test.ts',
            // .tsx também: renderização no servidor, sem DOM (sem isto, midia-kit-loading.test.tsx não pertencia a projeto nenhum e nunca rodava)
            'apps/web/lib/**/*.test.{ts,tsx}',
            'apps/web/app/api/**/*.test.ts',
          ],
          exclude: ['**/node_modules/**', 'apps/web/e2e/**', 'packages/ui/**'],
          environment: 'node',
          testTimeout: 30_000,
          hookTimeout: 120_000,
        },
      },
      // Pacote de UI (Frente 05): jsdom, globals e setup próprios.
      'packages/ui/vitest.config.ts',
    ],
  },
});
