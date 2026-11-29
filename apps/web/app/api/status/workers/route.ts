// Estado público dos workers (vigia externo). Regra e limites em ../../_lib/status-workers.ts.
import { leitorDoRedis, statusDosWorkers } from '../../_lib/status-workers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  let leitor: ReturnType<typeof leitorDoRedis> = null;
  try {
    leitor = process.env.APP_MODE === 'nodb' ? null : leitorDoRedis(process.env);
  } catch {
    leitor = null; // configuração inválida: indisponível, sem dizer por quê
  }
  return statusDosWorkers(leitor);
}
