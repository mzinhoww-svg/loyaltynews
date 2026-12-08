import { route } from '../../../../_lib/http';
import { soComDiretorio } from '../../../../_lib/intelligence/publico';
import { publicGetPessoa } from '../../../../_lib/intelligence/publico-pessoas';

export const dynamic = 'force-dynamic';
export const GET = route('public', soComDiretorio(publicGetPessoa));
