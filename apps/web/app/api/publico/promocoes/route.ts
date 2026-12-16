import { route } from '../../_lib/http';
import { getCampanhasPublicas } from '../../_lib/ln-campanhas';

export const dynamic = 'force-dynamic';
// LN 2027, Fase 2: campanhas dos programas (motor do Intelligence + curadoria), sem as descartadas; flag lnCampanhas desligada = 404.
export const GET = route('public', getCampanhasPublicas);
