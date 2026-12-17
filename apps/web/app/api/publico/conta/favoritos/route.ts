import { route } from '../../../_lib/http';
import { definirFavoritos } from '../../../_lib/ln-conta';

export const dynamic = 'force-dynamic';
// LN 2027, Fase 3: Conta LN do leitor (flag lnConta desligada = 404).
export const PUT = route('public', definirFavoritos);
