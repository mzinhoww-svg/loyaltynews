import { route } from '../../_lib/http';
import { publicCartoes } from '../../_lib/campanhas-publicas';

export const dynamic = 'force-dynamic';
export const GET = route('public', publicCartoes);
