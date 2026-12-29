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
export const CLUBE_SMILES: FonteConteudo = { label: 'Smiles: regulamento e preços do Clube Smiles', url: 'https://www.smiles.com.br/portal/clube-smiles/regulamento', accessedAt: '2026-12-28' };
export const CLUBE_AZUL: FonteConteudo = { label: 'Azul: planos do Clube Azul', url: 'https://www.voeazul.com.br/br/pt/programa-fidelidade/clube-azul', accessedAt: '2026-12-28' };
export const ABEMF_3T25: FonteConteudo = { label: 'ABEMF: resultados do terceiro trimestre de 2025', url: 'https://web.abemf.com.br/numero-de-transacoes-em-programas-de-fidelidade-sobe-13-porcento-e-supera-13-milhoes/', accessedAt: '2026-12-28' };
export const ABEMF_4T25: FonteConteudo = { label: 'ABEMF: resultados do quarto trimestre de 2025', url: 'https://web.abemf.com.br/crescem-as-trocas-de-pontos-milhas-por-produtos-e-servicos-nao-aereos-em-programas-de-fidelidade/', accessedAt: '2026-12-28' };
export const ABEMF_1T26: FonteConteudo = { label: 'ABEMF: resultados do primeiro trimestre de 2026', url: 'https://web.abemf.com.br/faturamento-dos-programas-de-fidelidade-cresce-mais-de-11-e-chega-a-r-63-bilhoes-no-1t26/', accessedAt: '2026-12-28' };
export const ABEMF_2T26: FonteConteudo = { label: 'ABEMF: resultados do segundo trimestre de 2026', url: 'https://web.abemf.com.br/programas-de-fidelidade-alcancam-menor-patamar-historico-em-numero-de-pontos-ou-milhas-expirados/', accessedAt: '2026-12-28' };
export const VOENEWS_3T26: FonteConteudo = { label: 'VoeNews: números da ABEMF para o terceiro trimestre de 2026', url: 'https://voenews.com.br/programas-de-fidelidade-emitem-mais-de-300-bilhoes-de-pontos-e-milhas-em-tres-meses/', accessedAt: '2026-12-28' };
export const EY_2026: FonteConteudo = { label: 'EY: estudo do mercado de fidelidade de 2026, com consumidores e empresas dos Estados Unidos (em inglês)', url: 'https://www.ey.com/content/dam/ey-unified-site/ey-com/es-cl/technical/estudio-ey-chile/ey-loyalty-market-study/documents/ey-loyalty-study-report-final-2026.pdf', accessedAt: '2026-12-28' };
export const TCC_2026: FonteConteudo = { label: 'Central do Varejo: pesquisa TCC Loyalty Monitor 2026', url: 'https://centraldovarejo.com.br/programa-de-fidelidade-brasileiros-cobram-recompensas-melhores-dos-supermercados-e-66-trocariam-de-rede-por-isso/', accessedAt: '2026-12-28' };
export const STARBUCKS_2026: FonteConteudo = { label: 'Starbucks: o novo Starbucks Rewards (em inglês)', url: 'https://about.starbucks.com/press/2026/starbucks-reimagines-its-rewards-program-with-new-levels-and-exclusive-perks/', accessedAt: '2026-12-28' };
export const NRF_APAC: FonteConteudo = { label: 'NRF: quatro aprendizados da feira da Ásia-Pacífico de 2026 (em inglês)', url: 'https://nrf.com/blog/4-essential-takeaways-from-nrf-2026-retails-big-show-asia-pacific', accessedAt: '2026-12-28' };
export const NRF_2026: FonteConteudo = { label: 'NRF: balanço da feira de Nova York de 2026 (em inglês)', url: 'https://nrf.com/blog/nrf-2026-retails-big-show-made-history-and-set-the-stage-for-whats-next', accessedAt: '2026-12-28' };
export const CDC: FonteConteudo = { label: 'Lei 8.078, de 1990: Código de Defesa do Consumidor', url: 'https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm', accessedAt: '2026-12-28' };
export const LGPD: FonteConteudo = { label: 'Lei 13.709, de 2018: Lei Geral de Proteção de Dados', url: 'https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm', accessedAt: '2026-12-28' };
export const PL_3083: FonteConteudo = { label: 'Senado: tramitação e texto do PL 3083/2026', url: 'https://www25.senado.leg.br/web/atividade/materias/-/materia/175649', accessedAt: '2026-12-28' };
export const STJ_HERANCA: FonteConteudo = { label: 'STJ: milhas podem ser transmitidas por herança (REsp 2.106.293)', url: 'https://www.stj.jus.br/sites/portalp/Paginas/Comunicacao/Noticias/2026/09122026-Milhas-aereas-integram-patrimonio-do-titular-e-podem-ser-transmitidas-por-heranca.aspx', accessedAt: '2026-12-28' };
export const STJ_PENHORA: FonteConteudo = { label: 'STJ: milhas e pontos podem ser penhorados (REsp 2.198.485)', url: 'https://www.stj.jus.br/sites/portalp/Paginas/Comunicacao/Noticias/2026/15092026-Milhas-e-pontos-de-programas-de-fidelidade-podem-ser-penhorados-para-pagar-dividas.aspx', accessedAt: '2026-12-28' };
export const FAZENDA_59: FonteConteudo = { label: 'Ministério da Fazenda: programas de fidelidade dependem de autorização?', url: 'https://www.gov.br/fazenda/pt-br/composicao/orgaos/secretaria-de-premios-e-apostas/promocao-comercial/promocao-comercial/promocoes-comerciais/54-programas-de-fidelidade-descontos', accessedAt: '2026-12-28' };
export const CPC_47: FonteConteudo = { label: 'CPC 47: receita de contrato com cliente', url: 'https://www.cpc.org.br/Arquivos/Documentos/527_CPC_47_Rev%2021.pdf', accessedAt: '2026-12-28' };
export const ANPD_FARMACIAS: FonteConteudo = { label: 'ANPD: fiscalização de redes de farmácias e programas de benefícios', url: 'https://www.gov.br/anpd/pt-br/assuntos/noticias/anpd-conclui-processo-de-fiscalizacao-de-redes-de-farmacias-e-determina-ajustes-de-conduta-no-tratamento-de-dados-pessoais', accessedAt: '2026-12-28' };
export const ANPD_DIREITOS: FonteConteudo = { label: 'ANPD: direitos dos titulares de dados', url: 'https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados/direito-dos-titulares', accessedAt: '2026-12-28' };
export const MEU_MEQUI: FonteConteudo = { label: "McDonald's Brasil: perguntas sobre o Meu Méqui", url: 'https://cloud.news.mcdonalds.com.br/meu-mequi', accessedAt: '2026-12-28' };
export const PAO_MAIS: FonteConteudo = { label: 'Pão de Açúcar: programa Pão de Açúcar Mais', url: 'https://www.paodeacucar.com/mais/', accessedAt: '2026-12-28' };
export const AGREGA: FonteConteudo = { label: 'BASF: programa Agrega', url: 'https://agriculture.basf.com/br/pt/protecao-de-cultivos-e-sementes/servicos/agrega', accessedAt: '2026-12-28' };
// Páginas oficiais de atendimento, prazos e clubes, lidas em 29/12/2026.
export const LIVELO_REGULAMENTO: FonteConteudo = { label: 'Livelo: regulamento do programa em vigor desde 8 de outubro de 2026', url: 'https://assets.contentstack.io/v3/assets/blt2aea50371ca8d246/blt31d24450058cc13b/6aa055e82707c5dcee32b4b2/regulamento_Livelo_vf.pdf', accessedAt: '2026-12-29' };
export const LIVELO_REGULAMENTO_ANTERIOR: FonteConteudo = { label: 'Livelo: página do regulamento com a tabela de prazos de crédito', url: 'https://www.livelo.com.br/regulamentos/programa-pontos-livelo', accessedAt: '2026-12-29' };
export const LIVELO_CLUBE_REGULAMENTO: FonteConteudo = { label: 'Livelo: regulamento do Clube em vigor desde 1º de outubro de 2026', url: 'https://assets.contentstack.io/v3/assets/blt2aea50371ca8d246/blt88355539afd9b5b4/6ac39e33d0560233ff280a8a/Regulamento_Clube_2026_vfce300926.pdf', accessedAt: '2026-12-29' };
export const CONSUMIDOR_GOV: FonteConteudo = { label: 'consumidor.gov.br: como funciona e prazos de resposta', url: 'https://www.consumidor.gov.br/pages/conteudo/publico/3', accessedAt: '2026-12-29' };
export const ESFERA_CANAIS: FonteConteudo = { label: 'Esfera: central de atendimento', url: 'https://esfera.zendesk.com/hc/pt-br/articles/54576786796691-Central-de-Atendimento', accessedAt: '2026-12-29' };
export const DOTZ_REGULAMENTO: FonteConteudo = { label: 'Dotz: regulamento do programa', url: 'https://privacidade.dotz.com.br/regulamentodotz', accessedAt: '2026-12-29' };
export const AZUL_CANAIS: FonteConteudo = { label: 'Azul: central de ajuda e telefones do Azul Fidelidade', url: 'https://www.voeazul.com.br/central-de-ajuda', accessedAt: '2026-12-29' };
