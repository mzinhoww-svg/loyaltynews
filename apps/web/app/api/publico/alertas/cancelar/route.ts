import { route } from '../../../_lib/http';
import { cancelarAlertas } from '../../../_lib/alertas';

export const dynamic = 'force-dynamic';
export const POST = route('public', cancelarAlertas);
