import { route } from '../../../../_lib/http';
import { baixarEstudo } from '../../../../_lib/ln-estudos';

export const dynamic = 'force-dynamic';
// Formulário público: sem sessão do Studio; o handler exige o próprio site (Origin) e JSON. Responde o PDF.
export const POST = route('public', baixarEstudo);
