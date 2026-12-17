import { route } from '../../_lib/http';
import { criarWebinar, listarWebinars } from '../../_lib/ln-webinars';

export const dynamic = 'force-dynamic';
export const GET = route(['webinars', 'read'], listarWebinars);
export const POST = route(['webinars', 'create'], criarWebinar, { audit: { action: 'ln.webinar_criado', resource: 'webinars' } });
