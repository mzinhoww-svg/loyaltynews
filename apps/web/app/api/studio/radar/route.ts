import { route } from '../../_lib/http';
import { getRadar } from '../../_lib/radar';

export const dynamic = 'force-dynamic';
export const GET = route(['entidades', 'read'], getRadar);
