import { campanhasPublicasAtivas } from '@/lib/campanhas-publicas';
import { lerCampanhas } from './campanhas';

const ID = /^[a-z0-9]{2,30}$/;

/** Programa no Market Data, com os pares em que ele é origem ou destino. Usado pela página e pela imagem de compartilhamento dela. */
export async function lerProgramaIndicador(id: string) {
  if (!ID.test(id) || !campanhasPublicasAtivas()) return null;
  const d = await lerCampanhas();
  if (!d) return null;
  const como = (e: 'origem' | 'destino') => d.pares.filter((p) => p[e]?.id === id);
  const nome = d.pares.map((p) => (p.origem?.id === id ? p.origem : p.destino?.id === id ? p.destino : null)).find(Boolean)?.nome;
  return nome ? { d, nome, comoOrigem: como('origem'), comoDestino: como('destino') } : null;
}
export type ProgramaIndicador = NonNullable<Awaited<ReturnType<typeof lerProgramaIndicador>>>;
