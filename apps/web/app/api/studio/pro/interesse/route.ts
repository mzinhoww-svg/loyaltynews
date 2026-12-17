import { route } from '../../../_lib/http';
import { listarInteresse } from '../../../_lib/ln-pro';

export const dynamic = 'force-dynamic';
export const GET = route(['leads', 'read'], listarInteresse);
