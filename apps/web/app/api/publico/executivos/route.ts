import { route } from '../../_lib/http';
import { listarExecutivosPublicos } from '../../_lib/executivos-publicos';

export const dynamic = 'force-dynamic';
export const GET = route('public', listarExecutivosPublicos);
