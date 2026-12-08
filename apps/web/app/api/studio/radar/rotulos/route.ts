import { route } from '../../../_lib/http';
import { postRotulo } from '../../../_lib/radar';

export const dynamic = 'force-dynamic';
export const POST = route(['entidades', 'update'], postRotulo);
