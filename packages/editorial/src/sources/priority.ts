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

/**
 * DP-133 (proprietário, 08/12/2026): exceções por fonte. O CADE (regulador) gerava quase só notícia institucional barrada na triagem
 * (vagas, pautas, sessões) e tomava a frente das fontes do setor; vai para o fim da fila, junto do governo.
 */
/**
 * Refino das editorias (proprietário, 17/12/2026): os blogs de milhas e cartões falam todo dia de cartões e mudanças de regra e alimentam
 * todas as editorias; sobem para o nível 2,5: à frente da imprensa geral (Panrotas e afins), que dominava as vagas do dia em Travel, e
 * atrás de reguladores. Não chegam ao 2 de propósito: nível ≤ 2 conta como fonte oficial na seleção do LinkedIn (social-autopost, DP-126).
 */
const BLOGS_DE_MILHAS = ['passageiro-de-primeira', 'mestre-das-milhas', 'pontos-pra-voar', 'melhores-cartoes', 'melhores-destinos', 'passagens-promo'] as const;
export const PRIORIDADE_POR_FONTE: Readonly<Record<string, 1 | 2 | 2.5 | 3 | 4>> = Object.freeze({
  cade: 4,
  ...Object.fromEntries(BLOGS_DE_MILHAS.map((id) => [id, 2.5 as const])),
});

/** Prioridade de uma fonte; tipo desconhecido (ou fonte ausente) vai para o fim. */
export function sourcePriority(source: Pick<Source, 'kind'> & Partial<Pick<Source, 'id'>> | undefined): number {
  if (source?.id && PRIORIDADE_POR_FONTE[source.id]) return PRIORIDADE_POR_FONTE[source.id]!;
  return (source && PRIORIDADE_POR_TIPO[source.kind]) ?? 5;
}
