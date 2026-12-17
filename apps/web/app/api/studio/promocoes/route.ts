import { route } from '../../_lib/http';
import { criarPromocao, listarPromocoes } from '../../_lib/ln-campanhas';

export const dynamic = 'force-dynamic';
export const GET = route(['promocoes', 'read'], listarPromocoes);
export const POST = route(['promocoes', 'create'], criarPromocao, { audit: { action: 'ln.promocao_registrada', resource: 'promocoes' } });
