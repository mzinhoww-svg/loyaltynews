import { route } from '../../../_lib/http';
import { listarPlanosStudio, salvarPlano } from '../../../_lib/ln-pro';

export const dynamic = 'force-dynamic';
export const GET = route(['assinaturas', 'read'], listarPlanosStudio);
export const PATCH = route(['assinaturas', 'update'], salvarPlano, { audit: { action: 'ln.pro_plano_salvo', resource: 'assinaturas' } });
