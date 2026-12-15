import { route } from '../../_lib/http';
import { relatorioAnalytics } from '../../_lib/analytics';

export const dynamic = 'force-dynamic';
// Relatório da medição própria (agregado). Mesmo público do módulo Analytics do Studio: admin, comercial e editor-chefe.
export const GET = route(['campanhas', 'read'], relatorioAnalytics);
