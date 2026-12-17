import { route } from '../../../_lib/http';
import { listarPedidos } from '../../../_lib/ln-pro';

export const dynamic = 'force-dynamic';
export const GET = route(['assinaturas', 'read'], listarPedidos);
