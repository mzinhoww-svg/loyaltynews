import { route } from '../../../../_lib/http';
import { exportarLeadsEstudo } from '../../../../_lib/ln-estudos';

export const dynamic = 'force-dynamic';
// Exportar leads (dado pessoal) é update em 'leads'; a exportação fica registrada em ln_lead_exportacoes.
export const GET = route(['leads', 'update'], exportarLeadsEstudo, { audit: { action: 'ln.estudo_leads_exportados', resource: 'leads' } });
