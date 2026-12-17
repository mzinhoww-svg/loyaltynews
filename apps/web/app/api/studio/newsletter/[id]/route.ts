import { route } from '../../../_lib/http';
import { editarEdicao, obterEdicao } from '../../../_lib/ln-newsletter';

export const dynamic = 'force-dynamic';
export const GET = route(['newsletter', 'read'], obterEdicao);
export const PATCH = route(['newsletter', 'update'], editarEdicao, { audit: { action: 'ln.edicao_editada', resource: 'newsletter' } });
