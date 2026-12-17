import { route } from '../../../../_lib/http';
import { inscreverWebinar } from '../../../../_lib/ln-webinars';

export const dynamic = 'force-dynamic';
// LN 2027, Fase 4: inscrição sem a Conta LN (nome, e-mail, empresa, cargo); consentimento ao patrocinador separado. Flag desligada = 404.
export const POST = route('public', inscreverWebinar);
