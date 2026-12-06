import { dispatchOpenbotService } from '../../../_lib/editorial/servico-openbot';

export const dynamic = 'force-dynamic';
// Máquina a máquina (OpenBot → Studio, L-04b): sem sessão; autenticação por assinatura HMAC do corpo (ver servico-openbot.ts).
export const POST = dispatchOpenbotService;
