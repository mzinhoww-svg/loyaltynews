import { route } from '../../_lib/http';
import { listarWebinarsPublicos } from '../../_lib/ln-webinars';

export const dynamic = 'force-dynamic';
// LN 2027, Fase 4 (flag lnPatrocinio): próximos e gravados, sem link de transmissão nem dado interno.
export const GET = route('public', listarWebinarsPublicos);
