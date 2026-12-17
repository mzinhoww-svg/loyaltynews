import { route } from '../../../../_lib/http';
import { acaoEdicao } from '../../../../_lib/ln-newsletter';

export const dynamic = 'force-dynamic';
export const POST = route(['newsletter', 'transition'], acaoEdicao, { audit: { action: 'ln.edicao_acao', resource: 'newsletter' } });
