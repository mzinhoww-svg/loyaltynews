import { route } from '../../_lib/http';
import { publicCampanhas } from '../../_lib/campanhas-publicas';

export const dynamic = 'force-dynamic';
export const GET = route('public', publicCampanhas);
