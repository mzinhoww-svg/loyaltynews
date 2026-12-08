import { route } from '../../../_lib/http';
import { getProdutos } from '../../../_lib/radar-produtos';

export const dynamic = 'force-dynamic';
export const GET = route(['entidades', 'read'], getProdutos);
