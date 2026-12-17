import { route } from '../../../_lib/http';
import { detalharPrograma, editarPrograma } from '../../../_lib/ln-programas';

export const dynamic = 'force-dynamic';
export const GET = route(['programas', 'read'], detalharPrograma);
export const PATCH = route(['programas', 'update'], editarPrograma, { audit: { action: 'ln.programa_editado', resource: 'programas' } });
