import { route } from '../../../../_lib/http';
import { getCliente } from '../../../../_lib/radar-clientes';

export const dynamic = 'force-dynamic';
export const GET = route(['entidades', 'read'], getCliente);
