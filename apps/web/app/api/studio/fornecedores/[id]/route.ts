import { route } from '../../../_lib/http';
import { detalharFornecedor, editarFornecedor, excluirFornecedor } from '../../../_lib/ln-fornecedores';

export const dynamic = 'force-dynamic';
export const GET = route(['fornecedores', 'read'], detalharFornecedor);
export const PATCH = route(['fornecedores', 'update'], editarFornecedor, { audit: { action: 'ln.fornecedor_editado', resource: 'fornecedores' } });
export const DELETE = route(['fornecedores', 'delete'], excluirFornecedor, { audit: { action: 'ln.fornecedor_excluido', resource: 'fornecedores' } });
