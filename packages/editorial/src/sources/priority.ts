import type { Source, SourceKind } from '../types';

/**
 * Prioridade da fonte na fila da Fábrica (decisão do Founder, 06/12/2026): as do setor primeiro; feeds genéricos de governo
 * (Câmara, Senado) por último, porque têm alto volume e quase nada sobre fidelidade, e tomavam as vagas e as tentativas do dia
 * (rodada de 06/12 05:07: 4 de 4 barradas como não relevantes). Número menor = antes. Dentro do mesmo nível, a mais recente.
 *   1 alta: site oficial de programa de fidelidade, sala de imprensa, RI, associação do setor
 *   2 média: regulador
 *   3 baixa: fontes secundárias (imprensa especializada, blog de empresa, blog) — exigem âncora primária
 *   4 mínima: governo (notícias legislativas)
 */
export const PRIORIDADE_POR_TIPO: Record<SourceKind, 1 | 2 | 3 | 4> = {
  loyalty_program: 1, press_room: 1, investor_relations: 1, association: 1,
  regulator: 2,
  trade_media: 3, company_blog: 3, blog: 3,
  government: 4,
};

/** Prioridade de uma fonte; tipo desconhecido (ou fonte ausente) vai para o fim. */
export function sourcePriority(source: Pick<Source, 'kind'> | undefined): number {
  return (source && PRIORIDADE_POR_TIPO[source.kind]) ?? 5;
}
