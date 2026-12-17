import { route } from '../../_lib/http';
import { criarEstudo, listarEstudos } from '../../_lib/ln-estudos';

export const dynamic = 'force-dynamic';
export const GET = route(['estudos', 'read'], listarEstudos);
export const POST = route(['estudos', 'create'], criarEstudo, { audit: { action: 'ln.estudo_criado', resource: 'estudos' }, corpo: 'multipart' });
