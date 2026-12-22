// Notícias que foram ao ar em dobro (dezembro/2026, antes da trava de repetida em packages/editorial/src/factory/repetida.ts).
// A repetida sai das listas, da busca e do sitemap, e o endereço dela leva para a que ficou (a mais completa do par). Nada é apagado no
// banco: tirar a linha daqui devolve a matéria.
export const MATERIAS_UNIFICADAS: Readonly<Record<string, string>> = {
  'tim-acaba-com-internet-gratis-a-bordo-em-voos-de-gol-e-latam': 'tim-encerra-wi-fi-gratis-em-voos-da-gol-e-da-latam-para-clientes-black',
  'all-accor-oferece-5-000-pontos-reward-a-associados-selecionados': 'all-accor-credita-5-000-pontos-reward-a-clientes-selecionados',
  'caixa-bloqueia-cartoes-mastercard-a-partir-de-21-de-janeiro-de-2027': 'caixa-trocara-cartoes-mastercard-por-visa-ou-elo-e-bloqueara-parte-deles',
  'gol-volta-a-operar-voos-sazonais-entre-confins-e-maceio-no-verao': 'gol-volta-a-ligar-confins-e-maceio-em-voos-diretos-no-verao',
};

export const SLUGS_REPETIDOS: readonly string[] = Object.keys(MATERIAS_UNIFICADAS);

/** Endereço da matéria que ficou; null quando o slug não é de uma repetida. */
export const materiaQueFicou = (slug: string): string | null => (Object.hasOwn(MATERIAS_UNIFICADAS, slug) ? MATERIAS_UNIFICADAS[slug]! : null);
