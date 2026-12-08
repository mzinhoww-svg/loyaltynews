import { route } from '../../../_lib/http';
import { postAlertaVisto } from '../../../_lib/radar-produtos';

export const dynamic = 'force-dynamic';
export const POST = route(['entidades', 'update'], postAlertaVisto);
