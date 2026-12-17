import { route } from '../../_lib/http';
import { getFornecedoresPublicos } from '../../_lib/ln-fornecedores';

export const dynamic = 'force-dynamic';
// LN 2027, Fase 5: só publicados, em ordem alfabética (o destaque pago só acende o selo). Flag lnPro desligada = 404.
export const GET = route('public', getFornecedoresPublicos);
