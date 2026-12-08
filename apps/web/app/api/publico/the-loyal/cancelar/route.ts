import { route } from '../../../_lib/http';
import { cancelarTheLoyal } from '../../../_lib/the-loyal';

export const dynamic = 'force-dynamic';
// público e sem sessão: descadastro da The Loyal; resposta sempre igual, para não revelar quem está inscrito
export const POST = route('public', cancelarTheLoyal);
