import { route } from '../../_lib/http';
import { inscreverTheLoyal } from '../../_lib/the-loyal';

export const dynamic = 'force-dynamic';
// público e sem sessão: flag portalFormularios, limite por IP e honeypot dentro do handler; nada é enviado (DP-132)
export const POST = route('public', inscreverTheLoyal);
