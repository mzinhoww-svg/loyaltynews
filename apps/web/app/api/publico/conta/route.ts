import { route } from '../../_lib/http';
import { editarConta, excluirConta, verConta } from '../../_lib/ln-conta';

export const dynamic = 'force-dynamic';
// LN 2027, Fase 3: Conta LN do leitor (flag lnConta desligada = 404). Sessão do leitor (cookie ln_leitor), separada do Studio.
export const GET = route('public', verConta);
export const PATCH = route('public', editarConta);
export const DELETE = route('public', excluirConta);
