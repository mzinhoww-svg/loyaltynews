import { route } from '../../../../_lib/http';
import { deleteCard, getCard } from '../../../../_lib/creative';

export const dynamic = 'force-dynamic';
export const GET = route(['social', 'read'], getCard);
// social:create = editor para cima (revisor, comercial e leitor não têm). Auditoria no handler, na mesma transação do apagamento.
export const DELETE = route(['social', 'create'], deleteCard);
