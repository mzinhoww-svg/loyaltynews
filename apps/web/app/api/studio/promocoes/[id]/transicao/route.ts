import { route } from '../../../../_lib/http';
import { transitarPromocao } from '../../../../_lib/ln-campanhas';

export const dynamic = 'force-dynamic';
export const POST = route(['promocoes', 'transition'], transitarPromocao, { audit: { action: 'ln.promocao_conferida', resource: 'promocoes' } });
