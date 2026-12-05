import { dispatchFabricaService } from '../../../_lib/editorial/servico-fabrica';

export const dynamic = 'force-dynamic';
// Máquina a máquina (worker da Fábrica autônoma): sem sessão; autenticação por segredo de servidor (ver servico-fabrica.ts).
export const POST = dispatchFabricaService;
