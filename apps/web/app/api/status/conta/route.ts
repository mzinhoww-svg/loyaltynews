// Estado público da entrada na Conta pelo WhatsApp (vigia externo). Regra e limites em ../../_lib/status-conta.ts.
import { statusDaConta } from '../../_lib/status-conta';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  return statusDaConta();
}
