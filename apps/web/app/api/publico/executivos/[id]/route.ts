import { route } from '../../../_lib/http';
import { lerExecutivoPublico } from '../../../_lib/executivos-publicos';

export const dynamic = 'force-dynamic';
export const GET = route('public', lerExecutivoPublico);
