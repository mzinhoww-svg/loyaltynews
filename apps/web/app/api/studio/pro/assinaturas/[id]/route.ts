import { route } from '../../../../_lib/http';
import { mudarAssinatura } from '../../../../_lib/ln-pro';

export const dynamic = 'force-dynamic';
export const PATCH = route(['assinaturas', 'update'], mudarAssinatura, { audit: { action: 'ln.pro_acesso_alterado', resource: 'assinaturas' } });
