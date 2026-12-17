import { route } from '../../../_lib/http';
import { getProgramaPublico } from '../../../_lib/ln-programas';

export const dynamic = 'force-dynamic';
export const GET = route('public', getProgramaPublico);
