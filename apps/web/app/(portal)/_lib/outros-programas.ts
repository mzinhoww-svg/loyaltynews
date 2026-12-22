import type { ProgramaPublico } from '@/lib/ln/programas';
import { comparar, seguintesNoAnel, type Ordem } from './anel';

type Programa = Pick<ProgramaPublico, 'slug' | 'nome' | 'tipo'>;

/** Links do anel por programa: com o de /programas, passam do mínimo de 3 (R3). */
const LINKS_DO_ANEL = 4;

const ordemDosProgramas: Ordem<Programa> = (a, b) => comparar(a.tipo, b.tipo) || comparar(a.nome, b.nome) || comparar(a.slug, b.slug);

/** Os seguintes do mesmo tipo (aéreo, banco, hotel...), passando ao tipo vizinho no fim. `jaNaPagina`: os parceiros que a página já mostra com link. */
export function outrosProgramas<T extends Programa>(atual: T, todos: readonly T[], jaNaPagina: ReadonlySet<string> = new Set()): T[] {
  return seguintesNoAnel([...todos].sort(ordemDosProgramas), atual, ordemDosProgramas, LINKS_DO_ANEL).filter((p) => !jaNaPagina.has(p.slug));
}
