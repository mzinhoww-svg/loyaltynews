import { route } from '../../../_lib/http';
import { detalharWebinar, editarWebinar } from '../../../_lib/ln-webinars';

export const dynamic = 'force-dynamic';
export const GET = route(['webinars', 'read'], detalharWebinar);
export const PATCH = route(['webinars', 'update'], editarWebinar, { audit: { action: 'ln.webinar_editado', resource: 'webinars' } });
