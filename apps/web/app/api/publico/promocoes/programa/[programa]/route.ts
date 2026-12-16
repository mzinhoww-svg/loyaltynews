import { route } from '../../../../_lib/http';
import { getCampanhasDoPrograma } from '../../../../_lib/ln-campanhas';

export const dynamic = 'force-dynamic';
// Campanhas ativas e previsões compactas de um programa (id do motor: livelo, smiles...).
export const GET = route('public', getCampanhasDoPrograma);
