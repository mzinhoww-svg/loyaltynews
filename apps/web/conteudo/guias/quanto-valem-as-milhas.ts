import { BASE_CAMPANHAS } from '../fontes';
import type { Guia } from '../tipos';

export const guia: Guia = {
  slug: 'quanto-valem-as-milhas',
  categoria: 'Usar sem perder',
  titulo: 'Quanto valem as milhas: a conta que mostra se o resgate compensa',
  tituloBusca: 'Quanto valem as milhas: como calcular e quando usar',
  descricao: 'Aprenda a calcular quanto valem as suas milhas em cada resgate, compare com o milheiro de hoje da Livelo, Smiles e Azul e use a calculadora.',
  destaque: { numero: 'R$ 15,47', texto: 'era a mediana de mil milhas Smiles em dezembro de 2026.' },
  publicarEm: '2026-12-24',
  resposta: 'Uma milha não tem preço fixo: ela vale o que você deixa de pagar em dinheiro. Pegue o preço da passagem em reais, tire as taxas que pagaria do mesmo jeito, divida pelas milhas pedidas e multiplique por mil. Se o resultado passa do preço do milheiro, o resgate compensa. Em dezembro de 2026, a mediana era de R$ 15,47 na Smiles e R$ 13,28 na Azul.',
  corpo: `
## A conta em uma linha

Valor de mil milhas = (preço em dinheiro menos taxas do resgate) dividido pelas milhas, vezes mil.

Uma passagem custa R$ 900 ou 45 mil milhas mais R$ 60 de taxas. Usando milhas, você economiza R$ 840. Dividindo por 45 mil e multiplicando por mil, cada mil milhas rende R$ 18,67.

Esse número sozinho não diz se é bom ou ruim. Ele precisa ser comparado com quanto custa conseguir mil milhas do mesmo programa.

[[calc-valor:smiles]]

## Quanto custa mil milhas hoje

O custo de reposição é o preço que você pagaria para ter as mesmas milhas de novo. O mercado chama esse valor de milheiro. A lista abaixo mostra a mediana das ofertas vistas nos últimos 30 dias.

[[milheiro]]

A mediana evita que uma promoção isolada puxe o número. A página do [milheiro](/indicadores/milheiro) tem a evolução ao longo do ano e a faixa de preço de cada programa.

Há três jeitos de conseguir milhas, e cada um tem um custo:

- **Comprar da companhia em promoção.** Smiles e Azul vendem com bônus, e o custo é o preço final do milheiro.
- **Comprar pontos de banco e transferir com bônus.** O custo é o preço do ponto dividido por um mais o bônus. Com pontos Livelo a R$ 24,55 o milheiro e 100% de bônus, sai a R$ 12,28.
- **Ganhar no cartão.** O custo parece zero, mas não é. O ponto que veio do gasto poderia ter ido para outro uso, e o cartão pode cobrar anuidade.

## Como decidir com os dois números

Com o valor do resgate e o custo de reposição na mão, há três situações.

**O resgate vale bem mais que o custo.** Se cada mil milhas rende R$ 25 e custa R$ 15 para repor, use as milhas. Você pagaria R$ 900 pela passagem e está gastando o equivalente a R$ 540.

**Os dois ficam perto.** Quando a diferença é menor que 10% ou 15%, considere o resto: regra de cancelamento, bagagem, pontos que você ganharia pagando em dinheiro e a validade do saldo.

**O resgate vale menos que o custo.** Pague em dinheiro. As milhas renderiam mais em outra viagem, e ainda dá para juntar pontos com o que você gastar.

## Um exemplo completo

Ida e volta entre duas capitais, em um feriado:

| Opção | Dinheiro | Milhas | Taxas | Valor por mil milhas |
| --- | --- | --- | --- | --- |
| Voo da manhã | R$ 1.480 | 62.000 | R$ 70 | R$ 22,74 |
| Voo da noite | R$ 820 | 58.000 | R$ 70 | R$ 12,93 |

Os dois voos pedem quase a mesma quantidade de milhas, mas o da manhã custa 80% a mais em dinheiro. É nele que as milhas rendem. O da noite, com R$ 12,93 por mil, fica abaixo do milheiro da Smiles. Quem só olha a quantidade de milhas escolhe o da noite e perde dinheiro.

Os preços do exemplo são ilustrativos. A lógica se repete em datas de alta procura: o preço em dinheiro dispara, o preço em milhas sobe menos, e a milha vale mais.

## Onde as milhas costumam render mais

- **Datas caras.** Feriados, férias e compras em cima da hora elevam o preço em dinheiro.
- **Cabine executiva.** A diferença de preço em dinheiro entre econômica e executiva costuma ser maior que a diferença em milhas.
- **Voos de companhias parceiras com tabela fixa.** No [LATAM Pass](/programas/latam-pass), voos operados só por parceiras seguem uma tabela por região, sem acompanhar o preço do dia. A tabela foi reajustada em 2 de março de 2026.
- **Trechos com teto.** Clientes Ouro, Diamante e Magno da [Smiles](/programas/smiles) têm a Tarifa Especial, que limita o preço em voos nacionais emitidos com sete dias de antecedência. A [Azul](/programas/azul-fidelidade) tem teto de 120 mil pontos por trecho nacional para Topázio e Safira.

## Onde elas costumam render menos

- **Produtos.** Trocar milhas por eletrodoméstico ou vale-compra raramente chega ao valor de uma passagem. Faça a mesma conta: preço do produto em uma loja comum, dividido pelos pontos, vezes mil.
- **Passagens em promoção.** Quando o voo está barato em dinheiro, as milhas valem pouco.
- **Milhas mais dinheiro.** A opção de completar com dinheiro embute um preço por milha. Divida o valor em reais pelas milhas que ele substitui e compare com o milheiro.

## O valor também muda com o tempo

Uma milha guardada perde valor de duas formas. A primeira é o vencimento, quando ela passa a valer zero. A segunda é mais lenta: os programas ajustam a quantidade cobrada pelas passagens, e o mesmo saldo compra menos.

Isso não quer dizer que se deva gastar por gastar. Quer dizer que juntar sem objetivo tem custo. Uma boa prática é definir uma viagem para os doze meses seguintes e juntar para ela. O guia de [validade de pontos e milhas](/guias/validade-de-pontos-e-milhas) mostra os prazos.

## Valor de uso não é preço de venda

Muita gente chega à pergunta porque viu um anúncio de compra de milhas. O preço que um intermediário paga é menor que o custo de reposição, porque ele precisa ter lucro. E a venda envolve regras: vários programas proíbem no regulamento, e a Justiça já considerou essa cláusula válida. O guia sobre [vender milhas](/guias/vender-milhas-e-permitido) explica o que está em vigor.

Para decidir um resgate, use o custo de reposição. Para decidir uma venda, use o valor oferecido e leia o regulamento antes.

## Três atalhos para o dia a dia

1. **Tenha um número de corte.** Escolha o milheiro médio do seu programa e só resgate acima dele. Em dezembro de 2026, seria perto de R$ 15 na Smiles e R$ 13 na Azul.
2. **Compare a mesma passagem.** Mesmo voo, mesma bagagem, mesma regra de remarcação. Tarifas diferentes distorcem a conta.
3. **Inclua os pontos que você deixa de ganhar.** Pagando em dinheiro, você acumula milhas pelo voo e pelo cartão. Em uma passagem de R$ 900, isso pode valer de R$ 30 a R$ 60.

## E os pontos de banco?

Pontos da Livelo, da Esfera e dos bancos valem o que renderem no melhor destino. Para compará-los, aplique o bônus de transferência antes de fazer a conta. Dez mil pontos que viram 21 mil na Azul e rendem R$ 14 por mil lá valem R$ 294, ou R$ 29,40 por mil pontos. O mesmo lote, com 80% de bônus na Smiles e R$ 17 por mil, vale R$ 306.

O ponto no banco tem ainda uma vantagem difícil de medir: ele pode escolher o destino depois. Por isso vale mantê-lo lá até ter a passagem em vista e uma [campanha aberta](/indicadores/transferencias).
`,
  perguntas: [
    { p: 'Quanto vale 10 mil milhas em dinheiro?', r: 'Pelo custo de reposição de dezembro de 2026, cerca de R$ 155 na Smiles e R$ 133 na Azul. No uso, depende da passagem: em datas caras podem render o dobro; em promoções, menos que isso.' },
    { p: 'Como saber se vale a pena usar milhas ou pagar em dinheiro?', r: 'Tire as taxas do preço em dinheiro, divida pelas milhas pedidas e multiplique por mil. Se o resultado passar do milheiro do programa, use as milhas. Se ficar abaixo, pague em dinheiro.' },
    { p: 'As taxas de embarque entram na conta?', r: 'Entram como desconto. Você paga as taxas nos dois casos, então só a parte que as milhas substituem deve ser dividida.' },
  ],
  fontes: [
    { label: 'Loyalty News: metodologia dos indicadores', url: 'https://www.loyaltynews.com.br/indicadores/metodologia' },
    { label: 'Passageiro de Primeira: reajuste da tabela fixa do LATAM Pass', url: 'https://passageirodeprimeira.com/ultimo-dia-para-emitir-voos-com-a-tabela-fixa-do-latam-pass-antes-do-reajuste' },
    { label: 'Passageiro de Primeira: novidades da Smiles para 2027', url: 'https://passageirodeprimeira.com/smiles-novidades-foco-clientes-mais-frequentes' },
    ...BASE_CAMPANHAS,
  ],
  programas: ['smiles', 'azul-fidelidade'],
  relacionados: [
    { rotulo: 'Milheiro de hoje', href: '/indicadores/milheiro', nota: 'Preço de mil pontos por programa, com histórico.' },
    { rotulo: 'Quando comprar pontos', href: '/guias/quando-comprar-pontos', nota: 'O preço máximo a pagar.' },
    { rotulo: 'Smiles, LATAM Pass ou Azul', href: '/guias/smiles-latam-pass-ou-azul', nota: 'Qual programa combina com a sua rota.' },
  ],
};
