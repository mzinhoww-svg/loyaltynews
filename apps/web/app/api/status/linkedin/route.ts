// Estado público dos posts no LinkedIn (vigia externo). Regra e limites em ../../_lib/status-linkedin.ts.
import { getDeps } from '../../_lib/deps';
import { statusDoLinkedIn } from '../../_lib/status-linkedin';

export const dynamic = 'force-dynamic';

export async function GET() {
  let deps: ReturnType<typeof getDeps>;
  try {
    deps = getDeps();
  } catch {
    deps = null; // configuração inválida: indisponível, sem dizer por quê
  }
  return statusDoLinkedIn(deps);
}
