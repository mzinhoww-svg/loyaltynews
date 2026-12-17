import { route } from '../../../../_lib/http';
import { acaoPedido } from '../../../../_lib/ln-pro';

export const dynamic = 'force-dynamic';
export const PATCH = route(['assinaturas', 'update'], acaoPedido, { audit: { action: 'ln.pro_pedido_baixa', resource: 'assinaturas' } });
