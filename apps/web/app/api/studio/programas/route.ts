import { route } from '../../_lib/http';
import { criarPrograma, listarProgramas } from '../../_lib/ln-programas';

export const dynamic = 'force-dynamic';
export const GET = route(['programas', 'read'], listarProgramas);
export const POST = route(['programas', 'create'], criarPrograma, { audit: { action: 'ln.programa_criado', resource: 'programas' } });
