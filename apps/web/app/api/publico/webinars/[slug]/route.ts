import { route } from '../../../_lib/http';
import { detalharWebinarPublico } from '../../../_lib/ln-webinars';

export const dynamic = 'force-dynamic';
export const GET = route('public', detalharWebinarPublico);
