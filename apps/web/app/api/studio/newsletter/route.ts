import { route } from '../../_lib/http';
import { criarEdicao, painelNewsletter } from '../../_lib/ln-newsletter';

export const dynamic = 'force-dynamic';
// LN 2027, Fase 3: Studio > Newsletter (flag lnConta desligada = 404). Nada é enviado.
export const GET = route(['newsletter', 'read'], painelNewsletter);
export const POST = route(['newsletter', 'create'], criarEdicao, { audit: { action: 'ln.edicao_criada', resource: 'newsletter' } });
