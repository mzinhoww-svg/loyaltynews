// Estado público da Fábrica autônoma (vigia externo, L-11). Regra e limites em ../../_lib/status-fabrica.ts.
import { getDeps } from '../../_lib/deps';
import { statusDaFabrica } from '../../_lib/status-fabrica';

export const dynamic = 'force-dynamic';

export async function GET() {
  let deps: ReturnType<typeof getDeps>;
  try {
    deps = getDeps();
  } catch {
    deps = null; // configuração inválida: indisponível, sem dizer por quê
  }
  return statusDaFabrica(deps);
}
