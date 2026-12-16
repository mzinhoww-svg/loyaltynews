import { route } from '../../../../_lib/http';
import { criarMudanca } from '../../../../_lib/ln-programas';

export const dynamic = 'force-dynamic';
export const POST = route(['programas', 'update'], criarMudanca, { audit: { action: 'ln.programa_mudanca_criada', resource: 'programas' } });
