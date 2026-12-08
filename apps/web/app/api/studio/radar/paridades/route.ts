import { route } from '../../../_lib/http';
import { postParidade } from '../../../_lib/radar-produtos';

export const dynamic = 'force-dynamic';
export const POST = route(['entidades', 'update'], postParidade);
