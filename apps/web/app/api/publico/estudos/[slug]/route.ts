import { route } from '../../../_lib/http';
import { estudoPublico } from '../../../_lib/ln-estudos';

export const dynamic = 'force-dynamic';
export const GET = route('public', estudoPublico);
