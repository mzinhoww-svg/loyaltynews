import { route } from '../../../../_lib/http';
import { pedirCodigo } from '../../../../_lib/ln-conta';

export const dynamic = 'force-dynamic';
// LN 2027, Fase 3: entrada da Conta LN pelo celular, com código no WhatsApp (flag lnConta desligada = 404).
export const POST = route('public', pedirCodigo);
