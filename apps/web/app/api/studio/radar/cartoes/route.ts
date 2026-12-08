import { route } from '../../../_lib/http';
import { postCartao } from '../../../_lib/radar-produtos';

export const dynamic = 'force-dynamic';
export const POST = route(['entidades', 'update'], postCartao);
