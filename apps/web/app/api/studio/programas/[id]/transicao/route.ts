import { route } from '../../../../_lib/http';
import { transitarPrograma } from '../../../../_lib/ln-programas';

export const dynamic = 'force-dynamic';
// A permissão fina (publicar, devolver, despublicar) é conferida no handler; aqui basta poder movimentar o fluxo.
export const POST = route(['programas', 'transition'], transitarPrograma);
