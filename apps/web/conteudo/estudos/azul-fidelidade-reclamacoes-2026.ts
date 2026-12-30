import { AZUL_TAXA, GOV, GUIA_CREDITO, METODO, PERIODO, RA, TJMG_AZUL, outra, serie } from '../reclamacoes';
import { BASE_CAMPANHAS } from '../fontes';
import type { Estudo } from '../tipos';

const slug = 'azul-fidelidade-reclamacoes-2026';
export const estudo: Estudo = {
  slug,
  titulo: 'Azul Fidelidade: 463 campanhas no ano e menos problemas resolvidos',
  tituloBusca: 'Azul Fidelidade: reclamações e mudanças em 2026',
  descricao: 'O Azul Fidelidade fez 463 campanhas em 12 meses e responde a todas as queixas, mas a solução caiu de 77,5% para 70,8%. Veja o que mudou e o que falta.',
  destaque: { numero: '463', texto: 'campanhas em 12 meses, uma a cada 19 horas. A Azul foi a única dos cinco programas a aumentar o ritmo.' },
  publicarEm: '2027-01-29',
  resposta: 'O Azul Fidelidade responde a 100% das reclamações, mas a solução caiu de 77,5% em 2024 para 70,8% nos últimos 12 meses. O programa fez 463 campanhas no período, 35% a mais, e 37% das queixas no Consumidor.gov.br são de oferta não cumprida. Quem promete mais vezes por semana precisa de mais cuidado com cada promessa.',
  corpo: `
## Reclama-se menos, resolve-se menos

[[dado:rec-azul-solucao]]

O [Azul Fidelidade](/programas/azul-fidelidade) recebeu 19.152 reclamações em 2024 e 11.557 nos últimos 12 meses. É uma queda de 40%, a maior do grupo. Todas foram respondidas, em 6,3 dias na média.

Só que uma parte maior de quem reclama sai sem solução. No Consumidor.gov.br a diferença aparece com mais força: 51,1%, a segunda pior taxa entre os cinco programas com dados.

Há duas leituras possíveis. Podem ter sobrado os casos difíceis, depois que os fáceis deixaram de acontecer. Ou o atendimento perdeu fôlego. Os números públicos não separam uma da outra.

## Uma campanha a cada 19 horas

[[dado:rec-campanhas]]

Enquanto os outros quatro programas prometeram menos, a Azul prometeu mais. O bônus máximo médio de transferência passou de 97,7% para 111,9%. As promoções de resgate subiram de 79 para 136, alta de 72%.

As promoções de resgate respondem a um pedido antigo: pagar menos pontos pela passagem. O outro lado aparece no canal do governo, onde 2.352 das 6.348 queixas são de oferta não cumprida.

Com cinco programas não dá para falar em regra estatística. Mas a Azul e a Livelo são as que mais fazem campanhas e as que têm a maior fatia desse tipo de queixa. Cada bônus com teto, prazo e exigência de clube é uma chance de o cliente entender errado.

## Uma frase rara

Em janeiro, o presidente da Azul abriu um evento com clientes dizendo que eles não tinham sido tratados como mereciam. Foi a frase mais franca do setor no ano. Vale medir 2026 por ela.

**O que melhorou para quem fica.** O programa criou um bônus permanente nas transferências por tempo de clube, de 5%, 10%, 20% ou 30%, e subiu o teto de bônus de 20 mil para 100 mil pontos. O shopping passou a aceitar pontos e dinheiro na mesma compra. Em dezembro, a passagem cortesia voltou a aceitar emissão com pontos.

**O que melhorou para poucos.** O nível Diamante Unique exige 26 mil pontos qualificáveis e 26 trechos, ou R$ 50 mil gastos. O grupo Azul One é por convite.

**O que ficou mais caro.** Desde 22 de junho, resgates nacionais a menos de 120 dias da viagem pagam taxa: R$ 39,90 com o titular a bordo e R$ 69,90 sem ele. Em outubro, até o cliente Diamante Unique passou a pagar para emitir para terceiros. Os cartões Azul Itaú reduziram em até 36% o bônus de adesão.

## O caso de Minas

Um cliente pagava o clube e comprava pontos. A conta foi suspensa. Em decisão divulgada em 24 de julho, a 9ª Câmara Cível do Tribunal de Justiça de Minas Gerais considerou nulas, por maioria, as cláusulas que limitavam a cinco os beneficiários e exigiam 60 dias para trocar nomes.

O argumento central interessa a qualquer programa: pontos pagos não são presente. A decisão vale só para aquele processo. Ela serve de argumento para outros clientes, e o caminho mais barato para a empresa seria escrever um critério claro. Quantas emissões configuram uso comercial, em quanto tempo e com que prova.

## Quando os pontos devem cair

No voo da Azul, o crédito sai em até 72 horas. Se não cair, o pedido pode ser feito no site em até 365 dias. É um dos prazos mais generosos que encontramos.

No bônus de transferência e no clube, a clareza é menor. Em dezembro, a empresa admitiu em público uma "inconsistência" no bônus de mudança de plano e creditou os pontos. O cliente avaliou com nota 9. É a prova de que resolver ainda rende boa avaliação.

Antes de transferir, guarde a tela da oferta com o percentual, o teto e a exigência de clube. O guia de [pontos que não caíram](/guias/pontos-nao-creditados) mostra o que anexar ao pedido.

## A saída do clube é das mais pesadas

No plano anual, quem sai antes do sexto pagamento paga multa equivalente a seis mensalidades e devolve bônus. O plano mensal não tem multa, mas também prevê a devolução de bônus de quem sai antes de seis meses. Leia essa parte antes de olhar para o bônus de entrada.

## O que esperar de 2027

A Azul disse que os resgates internacionais com companhias parceiras cresceram quase 40% e que quer dobrá-los em 2027. Mais destinos é uma boa notícia. Também é mais dependência do sistema de outra empresa, e o cliente vai cobrar da marca que vendeu.

## O que falta

1. **Mostrar o bônus que cabe a cada cliente antes de ele transferir**, com o clube e o teto já aplicados.
2. **Uma data prevista de crédito na tela** para toda transferência com bônus.
3. **Uma faixa de preço por rota**, para o cliente saber o que é caro.
4. **Um critério escrito para uso comercial**, com aviso prévio e direito de defesa antes da suspensão.
${METODO}
As campanhas vêm da base da Loyalty News, que reúne o noticiado por três veículos especializados. O período vai de 17 de dezembro de 2025 a 16 de dezembro de 2026, contra os 12 meses anteriores.
`,
  perguntas: [
    { p: 'Quanto tempo os pontos Azul levam para cair?', r: 'Em voos da Azul, até 72 horas. Se não caírem, o pedido pode ser feito pelo site em até 365 dias. Parceiros têm prazos próprios.' },
    { p: 'A Azul cobra taxa para emitir passagem com pontos?', r: 'Sim, em resgates nacionais a menos de 120 dias da viagem: R$ 39,90 com o titular a bordo e R$ 69,90 sem ele, segundo a regra de junho de 2026.' },
    { p: 'Qual é a multa para sair do Clube Azul?', r: 'No plano anual, o equivalente a seis mensalidades para quem sai antes do sexto pagamento, além da devolução de bônus.' },
    { p: 'A Azul pode limitar para quem eu emito passagens?', r: 'O regulamento traz limites. A Justiça de Minas anulou esses limites no caso de um cliente que pagava pelos pontos, mas a decisão não vale para todos.' },
  ],
  tabelas: ['rec-azul-solucao', 'rec-campanhas'],
  periodo: PERIODO,
  fontes: [RA.azul, GOV.azul, TJMG_AZUL, AZUL_TAXA, ...BASE_CAMPANHAS,
    outra('Folha de S.Paulo: fala do presidente da Azul sobre os clientes', 'https://www1.folha.uol.com.br/turismo/2026/01/nao-tratavamos-os-clientes-como-mereciam-diz-ceo-da-azul-ao-anunciar-novas-categorias-de-fidelidade.shtml'),
    outra('Passageiro de Primeira: bônus fixo do Clube Azul nas transferências', 'https://passageirodeprimeira.com/novo-beneficio-fixo-do-clube-azul-oferece-ate-30-de-bonus-extra-nas-transferencias-de-pontos/'),
    outra('Pontos pra Voar: regra de resgate do Diamante Unique', 'https://pontospravoar.com/azul-fidelidade-altera-regra-de-resgate-para-clientes-diamante-unique/'),
    outra('Mercado e Eventos: plano internacional do Azul Fidelidade', 'https://www.mercadoeeventos.com.br/feiras-e-eventos/azul-fidelidade-quer-dobrar-operacao-internacional-e-reforca-parcerias-com-companhias-aereas'),
    outra('Azul: regulamento do clube', 'https://www.voeazul.com.br/br/pt/programa-fidelidade/regulamento-clube'),
    outra('Azul: acúmulo de pontos em voos', 'https://www.voeazul.com.br/br/pt/programa-fidelidade/acumulo-de-pontos/aereo')],
  programas: ['azul-fidelidade'],
  relacionados: serie(slug, GUIA_CREDITO),
};
