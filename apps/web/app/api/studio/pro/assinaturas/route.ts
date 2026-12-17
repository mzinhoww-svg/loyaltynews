import { route } from '../../../_lib/http';
import { concederAcesso, listarAssinaturas } from '../../../_lib/ln-pro';

export const dynamic = 'force-dynamic';
export const GET = route(['assinaturas', 'read'], listarAssinaturas);
export const POST = route(['assinaturas', 'create'], concederAcesso, { audit: { action: 'ln.pro_acesso_concedido', resource: 'assinaturas' } });
