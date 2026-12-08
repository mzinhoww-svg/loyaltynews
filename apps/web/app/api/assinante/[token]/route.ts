import { route } from '../../_lib/http';
import { getAssinante } from '../../_lib/assinante';

export const dynamic = 'force-dynamic';
export const GET = route('public', getAssinante);
