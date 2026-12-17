import { route } from '../../../../_lib/http';
import { trocarArquivoEstudo } from '../../../../_lib/ln-estudos';

export const dynamic = 'force-dynamic';
export const PUT = route(['estudos', 'update'], trocarArquivoEstudo, { audit: { action: 'ln.estudo_arquivo_trocado', resource: 'estudos' }, corpo: 'multipart' });
