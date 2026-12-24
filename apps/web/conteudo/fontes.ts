// Fontes usadas em mais de um guia ou estudo.
import type { FonteConteudo } from './tipos';

/** De onde sai o histórico de campanhas (packages/intelligence/data/campanhas-historico.v1.json). */
export const BASE_CAMPANHAS: readonly FonteConteudo[] = [
  { label: 'Passageiro de Primeira: arquivo de promoções desde janeiro de 2022', url: 'https://passageirodeprimeira.com' },
  { label: 'Pontos pra Voar: arquivo de promoções desde janeiro de 2022', url: 'https://pontospravoar.com' },
  { label: 'Mestre das Milhas: arquivo de promoções desde janeiro de 2022', url: 'https://mestredasmilhas.com' },
];
export const REGULAMENTO_SMILES: FonteConteudo = { label: 'Smiles: regulamento do programa', url: 'https://www.smiles.com.br/portal/regulamento-do-programa-smiles-novo' };
export const CLUBE_LIVELO: FonteConteudo = { label: 'Livelo: página do Clube Livelo', url: 'https://www.livelo.com.br/clube', accessedAt: '2026-12-24' };
export const CLUBE_ESFERA: FonteConteudo = { label: 'Esfera: página do Clube Esfera', url: 'https://www.esfera.com.vc/clube', accessedAt: '2026-12-24' };
export const NIVEIS_AZUL: FonteConteudo = { label: 'Passageiro de Primeira: categorias do Azul Fidelidade em 2026', url: 'https://passageirodeprimeira.com/quais-sao-os-beneficios-de-cada-categoria-do-azul-fidelidade-em-2026' };
export const VALIDADE_LATAM: FonteConteudo = { label: 'Passageiro de Primeira: validade das milhas LATAM Pass', url: 'https://passageirodeprimeira.com/latam-pass-validade-milhas-categorias-elite' };
export const VALIDADE_LIVELO: FonteConteudo = { label: 'Livelo: o que conferir antes de comprar pontos', url: 'https://www.livelo.com.br/checklist-comprar-pontos-livelo-promocao' };
export const PLANOS_LIVELO: FonteConteudo = { label: 'Passageiro de Primeira: novos planos do Clube Livelo', url: 'https://passageirodeprimeira.com/novos-planos-clube-livelo' };
export const ABEMF_INDICADORES: FonteConteudo = { label: 'ABEMF: indicadores do mercado de fidelização', url: 'https://web.abemf.com.br/indicadores/', accessedAt: '2026-12-24' };
