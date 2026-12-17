import { route } from '../../../_lib/http';
import { criarPedido } from '../../../_lib/ln-pro';

export const dynamic = 'force-dynamic';
export const POST = route('public', criarPedido);
