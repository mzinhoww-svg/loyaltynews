import { route } from '../../../../_lib/http';
import { adicionarFonte, removerFonte } from '../../../../_lib/ln-programas';

export const dynamic = 'force-dynamic';
export const POST = route(['programas', 'update'], adicionarFonte, { audit: { action: 'ln.programa_fonte_adicionada', resource: 'programas' } });
export const DELETE = route(['programas', 'update'], removerFonte, { audit: { action: 'ln.programa_fonte_removida', resource: 'programas' } });
