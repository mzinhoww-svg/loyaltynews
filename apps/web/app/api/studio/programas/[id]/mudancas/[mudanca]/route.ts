import { route } from '../../../../../_lib/http';
import { transitarMudanca } from '../../../../../_lib/ln-programas';

export const dynamic = 'force-dynamic';
export const POST = route(['programas', 'publish'], transitarMudanca, { audit: { action: 'ln.programa_mudanca_transicao', resource: 'programas' } });
