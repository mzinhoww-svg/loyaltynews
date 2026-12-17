import { route } from '../../../../_lib/http';
import { mudarAlerta } from '../../../../_lib/ln-conta';

export const dynamic = 'force-dynamic';
// LN 2027, Fase 3: Conta LN do leitor (flag lnConta desligada = 404).
export const PATCH = route('public', mudarAlerta);
export const DELETE = route('public', mudarAlerta);
