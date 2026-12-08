import { route } from '../../../../../_lib/http';
import { postAcesso } from '../../../../../_lib/radar-clientes';

export const dynamic = 'force-dynamic';
export const POST = route(['entidades', 'update'], postAcesso);
