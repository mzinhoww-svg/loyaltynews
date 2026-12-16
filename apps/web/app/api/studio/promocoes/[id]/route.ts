import { route } from '../../../_lib/http';
import { detalharPromocao, editarPromocao } from '../../../_lib/ln-campanhas';

export const dynamic = 'force-dynamic';
export const GET = route(['promocoes', 'read'], detalharPromocao);
export const PATCH = route(['promocoes', 'update'], editarPromocao, { audit: { action: 'ln.promocao_editada', resource: 'promocoes' } });
