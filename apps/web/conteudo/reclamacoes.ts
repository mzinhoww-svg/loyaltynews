// O que se repete na série sobre reclamações: fontes, método e ligações entre os textos.
import type { FonteConteudo, LinkConteudo } from './tipos';

const lido = '2026-12-30';
const f = (label: string, url: string): FonteConteudo => ({ label, url, accessedAt: lido });

const ra = (nome: string, slug: string) => f(`Reclame Aqui: perfil ${nome}, janela de 1º/12/2025 a 30/11/2026`, `https://www.reclameaqui.com.br/empresa/${slug}/`);
export const RA = { livelo: ra('da Livelo', 'livelo'), smiles: ra('da Smiles', 'smiles'), meliuz: ra('do Méliuz', 'meliuz'), azul: ra('do Azul Fidelidade', 'azul-fidelidade1'), latam: ra('do LATAM Pass', 'latam-pass'), dotz: ra('da Dotz', 'dotz') };
const gov = (nome: string, slug: string) => f(`RadarAlerta: dados abertos do Consumidor.gov.br sobre ${nome}`, `https://radaralerta.com.br/reclamacoes/${slug}`);
export const GOV = { livelo: gov('a Livelo', 'livelo'), smiles: gov('a Smiles', 'smiles'), azul: gov('o Azul Fidelidade', 'azul-fidelidade-antiga-tudo-azul'), latam: gov('o LATAM Pass', 'latam-pass'), dotz: gov('a Dotz', 'dotz') };
export const PREMIO_RA = f('Reclame Aqui: vencedoras do prêmio de 2026', 'https://blog.reclameaqui.com.br/vencedoras-premio-reclame-aqui-2026-lista-completa');
export const DECRETO_SAC = f('Diário Oficial: Decreto 13.135, de 9 de outubro de 2026', 'https://www.in.gov.br/web/dou/-/decreto-n-13.135-de-9-de-outubro-de-2026-737787837');
export const TJMG_AZUL = f('TJMG: decisão sobre uso e cessão de pontos do clube da Azul', 'https://www.tjmg.jus.br/portal-tjmg/noticias/tjmg-libera-consumidor-a-usar-e-ceder-milhas-do-tudoazul-a-terceiros-8ACC82199F906A09019F95B11B183411-00.htm');
export const AMAZON_FIM = f('Pontos pra Voar: fim do acúmulo na Amazon em três programas', 'https://pontospravoar.com/ultimo-dia-amazon-encerra-parceria-acumulo-pontos-esfera-latam-pass-livelo/');
export const LATAM_DADOS = f('Metrópoles: falha no sistema da LATAM expôs dados de clientes', 'https://www.metropoles.com/brasil/falha-sistema-latam-dados-clientes-cartoes');
export const LATAM_PANE = f('Panrotas: LATAM normaliza o sistema', 'https://www.panrotas.com.br/aviacao/empresas/2026/12/latam-normaliza-sistema-e-assegura-protecao-de-contas-e-milhas_234646.html');
export const GOL_DADOS = f('Panrotas: GOL identifica acesso indevido a dados de clientes', 'https://www.panrotas.com.br/aviacao/empresas/2026/12/gol-identifica-invasao-de-sistema-e-alerta-clientes-sobre-exposicao-de-dados-pessoais_234548.html');
export const SMILES_2027 = f('Pontos pra Voar: o que muda na Smiles em 2027', 'https://pontospravoar.com/smiles-muda-qualificacao-acumulo-de-milhas-e-beneficios-em-2027/');
export const CLUBE_LATAM = f('LATAM Pass: regulamento do novo Clube, de setembro de 2026', 'https://d3rwujusajfqlr.cloudfront.net/uploads/c53d0d59-8bcb-4f56-a5dd-206095187755.pdf');
export const CLUBE_LATAM_MIGRACAO = f('Melhores Cartões: migração dos planos antigos do Clube LATAM Pass', 'https://www.melhorescartoes.com.br/migracao-planos-clube-latam-pass-2026.html');
export const LIVELO_VOZ = f('ClienteSA: como a Livelo organiza a voz do cliente', 'https://portal.clientesa.com.br/centralidade-do-cliente-como-estrategia-para-escalar-com-consistencia');
export const LIVELO_PLANOS = f('Passageiro de Primeira: novos planos do Clube Livelo', 'https://passageirodeprimeira.com/clube-livelo-ganha-novos-planos-e-amplia-beneficios-para-assinantes/');
export const ESFERA_ASSISTENTE = f('Esfera: o que o assistente virtual resolve', 'https://esfera.zendesk.com/hc/pt-br/articles/58674566806163');
export const ESFERA_FLYING_BLUE = f('Melhores Cartões: nova conversão da Esfera para o Flying Blue', 'https://www.melhorescartoes.com.br/esfera-flying-blue-muda-conversao-dez26.html');
export const ESFERA_ETIHAD = f('Passageiro de Primeira: Esfera aumenta a paridade para o Etihad Guest', 'https://passageirodeprimeira.com/esfera-vai-aumentar-paridade-de-transferencia-de-pontos-para-o-etihad-guest/');
export const MELIUZ_3T26 = f('Méliuz: resultado do terceiro trimestre de 2026', 'https://ri.meliuz.com.br/Download.aspx?Arquivo=NjwnFh3wkMExxuSRW20S7w==');
export const MELIUZ_NOTA = f('Méliuz: demonstrações financeiras do terceiro trimestre, nota 14', 'https://ri.meliuz.com.br/Download.aspx?Arquivo=dc10Vrt/wfPIXOvomfSjPA==');
export const MELIUZ_PRAZOS = f('Méliuz: prazos do cashback', 'https://www.meliuz.com.br/blog/prazos-do-meliuz');
export const AZUL_TAXA = f('Passageiro de Primeira: taxa de resgate do Azul Fidelidade', 'https://passageirodeprimeira.com/azul-fidelidade-ajusta-taxa-de-resgate-para-passagens-com-pontos/');
export const TABELA_LATAM = f('Passageiro de Primeira: segundo reajuste da tabela de parceiras do LATAM Pass', 'https://passageirodeprimeira.com/valendo-latam-pass-reajusta-tabela-fixa-de-resgate-com-companhias-parceiras/');
export const CAMARA_CANCELAMENTO = f('Câmara dos Deputados: cancelamento simplificado de assinaturas', 'https://www.camara.leg.br/noticias/1332210-retrospectiva-2026-camara-aprovou-cancelamento-simplificado-de-assinaturas-e-medidas-contra-a-obsolescencia-programada');
export const outra = f;

export const PERIODO = { de: '2025-12-01', ate: '2026-11-30' } as const;

/** Fecho comum: de onde vêm os números e o que eles não dizem. */
export const METODO = `
## Como lemos os dados

Os números do Reclame Aqui vão de 1º de dezembro de 2025 a 30 de novembro de 2026 e foram lidos em 30 de dezembro de 2026. "Solução" é a parte das reclamações avaliadas em que o consumidor disse que o problema foi resolvido. O volume não foi ajustado pelo tamanho de cada base de clientes.

Os números do Consumidor.gov.br vêm dos dados abertos do governo federal, compilados pelo RadarAlerta. A compilação não mostra maio de 2026. A solução ali considera só as queixas avaliadas, e por isso não se compara com o índice oficial da plataforma.

As redes sociais entram como amostra: 191 queixas públicas lidas em 29 de dezembro de 2026. Elas mostram os temas, não a frequência nem um ranking. As três fontes nunca são somadas.

As empresas não foram ouvidas para este texto, que usa só informação pública. Se uma delas quiser responder ou corrigir algo, publicamos na mesma página. O caminho está em [correções](/correcoes).

Este texto faz parte de uma série. O estudo completo, com 73 páginas, tem lançamento marcado para 2 de março de 2027 na área de [estudos para baixar](/pro/estudos).
`;

const SERIE: readonly LinkConteudo[] = [
  { rotulo: 'Quem resolve a reclamação do cliente', href: '/estudos/reclamacoes-programas-de-pontos-quem-resolve' },
  { rotulo: 'O que mudou em 2026, mês a mês', href: '/estudos/programas-de-fidelidade-2026-mes-a-mes' },
  { rotulo: 'Livelo: a solução subiu 18 pontos', href: '/estudos/livelo-reclamacoes-2026' },
  { rotulo: 'Smiles: boa nota e fila no clube', href: '/estudos/smiles-reclamacoes-2026' },
  { rotulo: 'LATAM Pass: o ano em que tudo mudou', href: '/estudos/latam-pass-reclamacoes-2026' },
  { rotulo: 'Azul Fidelidade: mais ofertas, menos solução', href: '/estudos/azul-fidelidade-reclamacoes-2026' },
  { rotulo: 'Esfera: a queixa que ninguém mede', href: '/estudos/esfera-reclamacoes-2026' },
  { rotulo: 'Méliuz: resposta rápida, solução parada', href: '/estudos/meliuz-reclamacoes-2026' },
  { rotulo: 'Os mesmos problemas, sete respostas', href: '/estudos/programas-de-pontos-regras-comparadas' },
  { rotulo: 'Oferta relâmpago, Justiça e novo SAC', href: '/estudos/ofertas-relampago-justica-e-sac-na-fidelidade' },
  { rotulo: 'Para onde vai o atendimento em 2027', href: '/estudos/atendimento-na-fidelidade-em-2027' },
  { rotulo: 'Dotz: de 83% a 49,9% de solução', href: '/estudos/dotz-reclamacoes-2026' },
];
/** Os vizinhos na série (o que ainda não saiu fica escondido na página) e, antes deles, guias que já estão no ar. */
export const serie = (slug: string, ...antes: LinkConteudo[]): LinkConteudo[] => {
  const i = SERIE.findIndex((l) => l.href.endsWith(`/${slug}`));
  return [...antes, ...[...SERIE.slice(i + 1), ...SERIE.slice(0, i)].slice(0, 3), ...SERIE.slice(Math.max(0, i - 1), i)].filter((l, k, t) => t.findIndex((x) => x.href === l.href) === k);
};
export const GUIA_CREDITO: LinkConteudo = { rotulo: 'Pontos que não caíram: o que fazer', href: '/guias/pontos-nao-creditados' };
export const GUIA_CLUBE: LinkConteudo = { rotulo: 'Como cancelar o clube de pontos', href: '/guias/como-cancelar-clube-de-pontos' };
export const GUIA_CONTA: LinkConteudo = { rotulo: 'Conta bloqueada: como recuperar', href: '/guias/conta-bloqueada-programa-de-pontos' };
export const GUIA_PRODUTO: LinkConteudo = { rotulo: 'Produto trocado por pontos com defeito', href: '/guias/produto-comprado-com-pontos-defeito-atraso' };
export const GUIA_VALIDADE: LinkConteudo = { rotulo: 'Validade de pontos e milhas', href: '/guias/validade-de-pontos-e-milhas' };
