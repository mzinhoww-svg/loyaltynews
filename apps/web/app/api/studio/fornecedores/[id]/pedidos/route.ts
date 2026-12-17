import { route } from '../../../../_lib/http';
import { listarPedidosFornecedor } from '../../../../_lib/ln-fornecedores';

export const dynamic = 'force-dynamic';
// Pedidos de apresentação: dado pessoal, só para quem lê leads.
export const GET = route(['leads', 'read'], listarPedidosFornecedor);
