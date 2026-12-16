import { route } from '../../../../_lib/http';
import { transitarMarca } from '../../../../_lib/ln-programas';

export const dynamic = 'force-dynamic';
export const POST = route(['marcas', 'publish'], transitarMarca);
