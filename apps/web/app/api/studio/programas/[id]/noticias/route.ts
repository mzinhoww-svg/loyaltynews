import { route } from '../../../../_lib/http';
import { definirNoticias } from '../../../../_lib/ln-programas';

export const dynamic = 'force-dynamic';
export const PUT = route(['programas', 'update'], definirNoticias, { audit: { action: 'ln.programa_noticias', resource: 'programas' } });
