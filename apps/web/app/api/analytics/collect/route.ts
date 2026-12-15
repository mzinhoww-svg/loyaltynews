import { route } from '../../_lib/http';
import { coletarVisualizacao } from '../../_lib/analytics';

export const dynamic = 'force-dynamic';
// público e sem sessão: medição própria agregada (flag analytics); sem cookie, sem IP, sem identificador. Desligada: 404.
export const POST = route('public', coletarVisualizacao);
