import { route } from '../../../_lib/http';
import { getClientes, postCliente } from '../../../_lib/radar-clientes';

export const dynamic = 'force-dynamic';
export const GET = route(['entidades', 'read'], getClientes);
export const POST = route(['entidades', 'update'], postCliente);
