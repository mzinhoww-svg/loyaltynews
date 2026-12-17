import { route } from '../../_lib/http';
import { criarFornecedor, listarFornecedoresStudio } from '../../_lib/ln-fornecedores';

export const dynamic = 'force-dynamic';
// LN 2027, Fase 5 (flag lnPro): diretório de fornecedores. O módulo some do Studio com a flag desligada.
export const GET = route(['fornecedores', 'read'], listarFornecedoresStudio);
export const POST = route(['fornecedores', 'create'], criarFornecedor, { audit: { action: 'ln.fornecedor_criado', resource: 'fornecedores' } });
