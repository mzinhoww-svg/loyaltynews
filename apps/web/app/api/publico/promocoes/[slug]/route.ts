import { route } from '../../../_lib/http';
import { getCampanhaPublica } from '../../../_lib/ln-campanhas';

export const dynamic = 'force-dynamic';
export const GET = route('public', getCampanhaPublica);
