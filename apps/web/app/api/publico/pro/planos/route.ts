import { route } from '../../../_lib/http';
import { listarPlanosPublicos } from '../../../_lib/ln-pro';

export const dynamic = 'force-dynamic';
export const GET = route('public', listarPlanosPublicos);
