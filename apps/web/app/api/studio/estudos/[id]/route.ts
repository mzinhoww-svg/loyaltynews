import { route } from '../../../_lib/http';
import { detalharEstudo, editarEstudo } from '../../../_lib/ln-estudos';

export const dynamic = 'force-dynamic';
export const GET = route(['estudos', 'read'], detalharEstudo);
export const PATCH = route(['estudos', 'update'], editarEstudo, { audit: { action: 'ln.estudo_editado', resource: 'estudos' } });
