import { route } from '../../../../_lib/http';
import { transitarFornecedor } from '../../../../_lib/ln-fornecedores';

export const dynamic = 'force-dynamic';
// Publicar e despublicar exigem fornecedores:publish (conferido no handler); aqui basta poder editar.
export const POST = route(['fornecedores', 'update'], transitarFornecedor);
