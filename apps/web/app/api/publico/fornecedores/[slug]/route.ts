import { route } from '../../../_lib/http';
import { getFornecedorPublico } from '../../../_lib/ln-fornecedores';

export const dynamic = 'force-dynamic';
export const GET = route('public', getFornecedorPublico);
