import { route } from '../../_lib/http';
import { criarMarca, listarMarcas } from '../../_lib/ln-programas';

export const dynamic = 'force-dynamic';
export const GET = route(['marcas', 'read'], listarMarcas);
export const POST = route(['marcas', 'create'], criarMarca, { audit: { action: 'ln.marca_criada', resource: 'marcas' } });
