import { route } from '../../../../_lib/http';
import { patrocinioPromocao } from '../../../../_lib/ln-campanhas';

export const dynamic = 'force-dynamic';
// Marcar exige promocoes:update (comercial incluso); aprovar o selo exige promocoes:publish, conferido no handler.
export const POST = route(['promocoes', 'update'], patrocinioPromocao, { audit: { action: 'ln.promocao_patrocinio', resource: 'promocoes' } });
