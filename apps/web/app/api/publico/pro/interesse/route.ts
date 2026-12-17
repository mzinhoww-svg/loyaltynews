import { route } from '../../../_lib/http';
import { registrarInteresse } from '../../../_lib/ln-pro';

export const dynamic = 'force-dynamic';
export const POST = route('public', registrarInteresse);
