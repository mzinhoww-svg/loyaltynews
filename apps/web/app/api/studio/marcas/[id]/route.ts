import { route } from '../../../_lib/http';
import { editarMarca } from '../../../_lib/ln-programas';

export const dynamic = 'force-dynamic';
export const PATCH = route(['marcas', 'update'], editarMarca, { audit: { action: 'ln.marca_editada', resource: 'marcas' } });
