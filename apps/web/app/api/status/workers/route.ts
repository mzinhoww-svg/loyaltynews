// Estado público dos workers (vigia externo). Regra e limites em ../../_lib/status-workers.ts.
import { leitorDoRedis, statusDosWorkers } from '../../_lib/status-workers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Sem leitor (banco de dados desligado no ambiente ou configuração inválida): a rota responde indisponível, sem dizer por quê. */
function leitorDoAmbiente(): ReturnType<typeof leitorDoRedis> {
  try {
    return process.env.APP_MODE === 'nodb' ? null : leitorDoRedis(process.env);
  } catch {
    return null;
  }
}

export async function GET() {
  return statusDosWorkers(leitorDoAmbiente());
}
