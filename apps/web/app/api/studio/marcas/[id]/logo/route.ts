import { route } from '../../../../_lib/http';
import { enviarLogo, logoNoStudio } from '../../../../_lib/ln-programas';

export const dynamic = 'force-dynamic';
export const GET = route(['marcas', 'read'], logoNoStudio);
export const POST = route(['marcas', 'update'], enviarLogo, { audit: { action: 'ln.marca_logo_enviado', resource: 'marcas' }, corpo: 'multipart' });
