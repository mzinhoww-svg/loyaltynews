import { route } from '../../_lib/http';
import { criarAlerta } from '../../_lib/alertas';

export const dynamic = 'force-dynamic';
// público e sem sessão: flag portalFormularios, limite por IP e honeypot dentro do handler; nada é enviado
export const POST = route('public', criarAlerta);
