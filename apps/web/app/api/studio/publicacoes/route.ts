import { route } from '../../_lib/http';
import { listPublicacoes } from '../../_lib/publicacoes';

export const dynamic = 'force-dynamic';
export const GET = route(['materias', 'read'], listPublicacoes);
