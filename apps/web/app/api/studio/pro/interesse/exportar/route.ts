import { route } from '../../../../_lib/http';
import { exportarInteresse } from '../../../../_lib/ln-pro';

export const dynamic = 'force-dynamic';
// Exportar leads é update em 'leads' (dado pessoal): fica registrado em ln_lead_exportacoes.
export const GET = route(['leads', 'update'], exportarInteresse);
