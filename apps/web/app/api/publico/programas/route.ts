import { route } from '../../_lib/http';
import { getProgramasPublicos } from '../../_lib/ln-programas';

export const dynamic = 'force-dynamic';
// LN 2027 (DP-139): só a versão publicada de programa que não é exemplo; flag lnProgramas desligada = 404.
export const GET = route('public', getProgramasPublicos);
