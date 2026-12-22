import { ordenar, type CampanhaPublica } from '@/lib/ln/campanhas';
import { comparar, seguintesNoAnel, type Ordem } from './anel';
import { agruparRepetidas, campanhasNoIndice } from './seo-textos';

/** Links do anel por campanha: é o mínimo que toda campanha do índice recebe (R3). */
const LINKS_DO_ANEL = 3;
const MAX_VIGENTES = 3;

const programa = (c: CampanhaPublica) => c.destino?.id ?? c.origem?.id ?? '';
/** Programa de destino, depois da mais recente para a mais antiga: as seguintes no anel costumam ser do mesmo programa. */
const ordemDasCampanhas: Ordem<CampanhaPublica> = (a, b) => comparar(programa(a), programa(b)) || comparar(b.inicio, a.inicio) || comparar(a.slug, b.slug);

/**
 * "Outras campanhas" da página de uma campanha: as vigentes dos mesmos programas e as seguintes no anel. Só entram campanhas do índice.
 * `jaNaPagina`: as do histórico da combinação, que a página já mostra com link.
 */
export function outrasCampanhas(atual: CampanhaPublica, todas: readonly CampanhaPublica[], jaNaPagina: ReadonlySet<string> = new Set(), agrupar = agruparRepetidas()): CampanhaPublica[] {
  // a mesma campanha pode vir de duas fontes com o mesmo endereço
  const indice = [...new Map(campanhasNoIndice(todas, agrupar).map((c) => [c.slug, c])).values()];
  const anel = seguintesNoAnel([...indice].sort(ordemDasCampanhas), atual, ordemDasCampanhas, LINKS_DO_ANEL);
  const fora = new Set([atual.slug, ...jaNaPagina, ...anel.map((c) => c.slug)]);
  const ids = new Set([atual.origem?.id, atual.destino?.id].filter(Boolean));
  const vigentes = ordenar('ativas', indice.filter((c) => c.status === 'ativa' && !fora.has(c.slug) && [c.origem?.id, c.destino?.id].some((id) => ids.has(id)))).slice(0, MAX_VIGENTES);
  return [...vigentes, ...anel.filter((c) => !jaNaPagina.has(c.slug))];
}
