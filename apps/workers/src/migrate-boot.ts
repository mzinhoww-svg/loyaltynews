// Migrações na subida do worker (DP-126, 07/12/2026): as threads do projeto não têm as credenciais do banco de produção, que só existem nas
// variáveis da Vertra. Com LN_DB_MIGRATE_ON_BOOT=on, o próprio worker aplica as migrações pendentes de packages/db/drizzle (o pacote do
// worker leva a pasta `packages` inteira) com o pool que ele já abre. Desligado por padrão. Falha não derruba o worker: só vai ao log.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

export interface MigrateBootDeps {
  env: Record<string, string | undefined>;
  pool: Pool;
  log: (l: string) => void;
  folder?: string;
  run?: (pool: Pool, folder: string) => Promise<void>;
}

export async function migrateOnBoot(d: MigrateBootDeps): Promise<'off' | 'applied' | 'failed' | 'no_folder'> {
  if (d.env.LN_DB_MIGRATE_ON_BOOT?.trim() !== 'on') return 'off';
  const folder = d.folder ?? join(process.cwd(), 'packages', 'db', 'drizzle');
  if (!existsSync(join(folder, 'meta', '_journal.json'))) { d.log(`[workers] migrações na subida: pasta não encontrada (${folder})`); return 'no_folder'; }
  try {
    await (d.run ?? ((p, f) => migrate(drizzle(p), { migrationsFolder: f })))(d.pool, folder);
    d.log('[workers] migrações na subida: aplicadas (nenhuma pendente)');
    return 'applied';
  } catch (e) {
    // só a mensagem, sem PEM nem URL (o filtro de saída do worker também remove PEM)
    const msg = String(e instanceof Error ? e.message : e).replace(/([a-z][a-z0-9+.-]*:\/\/)[^\s/@'"]+@/gi, '$1***@').slice(0, 300);
    d.log(`[workers] migrações na subida: FALHOU: ${msg}`);
    return 'failed';
  }
}
