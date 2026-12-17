import { route } from '../../../../_lib/http';
import { exportarInscritos } from '../../../../_lib/ln-webinars';

export const dynamic = 'force-dynamic';
// CSV dos inscritos (leads:update). ?patrocinador=1 traz só quem consentiu. Toda exportação fica em ln_lead_exportacoes e na auditoria.
export const GET = route(['leads', 'update'], exportarInscritos, { audit: { action: 'ln.webinar_leads_exportados', resource: 'leads' } });
