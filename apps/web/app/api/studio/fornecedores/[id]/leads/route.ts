import { route } from '../../../../_lib/http';
import { exportarPedidosFornecedor } from '../../../../_lib/ln-fornecedores';

export const dynamic = 'force-dynamic';
// Exportar leads = leads:update. ?patrocinador=1: só quem consentiu. Toda exportação fica registrada (e auditada).
export const GET = route(['leads', 'update'], exportarPedidosFornecedor, { audit: { action: 'ln.fornecedor_leads_exportados', resource: 'leads' } });
