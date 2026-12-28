import { ABEMF_2T26, ABEMF_3T25, CPC_47, EY_2026, VOENEWS_3T26 } from '../fontes';
import type { Guia } from '../tipos';

export const guia: Guia = {
  slug: 'breakage-economia-da-fidelizacao',
  categoria: 'Para empresas',
  titulo: 'Breakage em loyalty: o que os pontos vencidos dizem sobre a economia da fidelização',
  tituloBusca: 'Breakage em loyalty: a economia dos pontos vencidos',
  descricao: 'O que é breakage em loyalty, como calcular por lote, por que ponto vencido não é lucro certo e como ler a performance financeira de um programa.',
  destaque: { numero: '10,3%', texto: 'dos pontos venceram sem uso no segundo trimestre de 2026, a menor taxa já registrada pela ABEMF.' },
  publicarEm: '2027-03-25',
  resposta: 'Breakage é a parte dos pontos que vence sem ser usada. No Brasil, ficou em 10,3% no segundo trimestre de 2026, a menor taxa da série da ABEMF. Para calcular a sua, siga cada lote do crédito ao vencimento e separe o que foi usado, o que venceu e o que ainda vale. Taxa alta pode aliviar o custo agora e indicar cliente perdido depois.',
  corpo: `
## O que é breakage

Um programa cria 100 pontos. O cliente usa 85, e 15 passam da validade. O breakage desse lote é de 15%. Em português, a norma contábil chama isso de quebra. Muita gente no setor diz apenas "pontos vencidos".

A palavra carrega uma tentação. Ponto vencido não vira prêmio, e prêmio custa dinheiro. Logo, quanto mais vence, melhor para a empresa. A conta está certa por um mês e errada por um ano. Quem perde pontos costuma parar de se identificar, e o programa perde o motivo de existir.

## Quanto vence no Brasil

A ABEMF, associação das empresas de fidelidade, divulga a taxa a cada trimestre. No terceiro trimestre de 2025 ela foi de 11,6%. No segundo de 2026, chegou a 10,3%, o menor nível já registrado. Para o terceiro trimestre de 2026, a imprensa publicou 10,6%, com a explicação de que o indicador é uma média de 12 meses.

Três cuidados ao usar esses números:

- **É um setor específico.** São 13 empresas grandes, ligadas a bancos, aviação e coalizões. Um programa de loja pode ter uma taxa muito diferente.
- **É uma média de 12 meses.** Uma mudança de regra feita ontem demora a aparecer.
- **Não separa por idade.** Não dá para saber se venceram pontos de cartão, de promoção ou de clube.

Por isso, use o número do mercado como referência de conversa, e nunca como a taxa do seu orçamento.

## Como calcular: um lote por vez

O erro mais comum é dividir os pontos vencidos neste mês pelos criados neste mês. São pontos de épocas diferentes. Se o programa dobrou de tamanho, a taxa cai pela metade sem que nada tenha melhorado.

O certo é seguir o lote. Pegue todos os pontos criados em um mês e acompanhe até o último vencer.

Um exemplo. Em janeiro foram criados 102 mil pontos, e 2 mil foram cancelados por devolução de compra. O lote é de 100 mil. Os clientes usaram 73 mil, mas 3 mil voltaram porque o prêmio não foi entregue. Uso real de 70 mil. Venceram 20 mil. Ainda valem 10 mil.

- 70 mais 20 mais 10 dá 100. **A conta fecha.**
- A taxa até hoje é de 20%.
- Se ninguém usar o que resta, ela chega a 30%.

A taxa final está entre 20% e 30%. Enquanto houver pontos válidos, qualquer número único é um palpite. Diga a faixa.

[[calc-quebra]]

Se a soma não bater, pare. A diferença costuma estar em quatro lugares: estorno registrado duas vezes, prazo estendido sem anotação, pontos de cortesia fora do sistema ou conta encerrada com saldo.

## Economia da fidelização: de onde vem o dinheiro

O breakage é uma das peças. Para entender o resto, siga o dinheiro de um programa que vende pontos a parceiros:

1. O parceiro, como um banco, paga pelos pontos que dá ao cliente.
2. O programa recebe hoje e entrega o prêmio meses depois.
3. No intervalo, o dinheiro fica no caixa.
4. No resgate, o programa compra a passagem ou o produto.
5. O que sobra é a margem, somada ao que nunca foi resgatado.

Em um programa de loja, sem parceiro, a lógica muda. Ninguém paga pelos pontos. Eles saem da margem da venda, e o ganho vem do cliente que volta.

Os dois modelos têm uma coisa em comum: **a venda acontece agora, e o custo aparece depois.** Quem olha só o caixa do mês acha que o programa dá mais lucro do que dá.

## Performance financeira de um programa

Cinco números contam a história para uma diretoria:

| Número | O que mostra | O sinal de alerta |
| --- | --- | --- |
| Pontos em aberto | O tamanho da promessa | Cresce mais rápido que as vendas |
| Custo médio por ponto usado | Quanto custa cumprir | Sobe sem mudança de catálogo |
| Taxa de uso por lote | Se o prêmio interessa | Lotes novos usam menos que os antigos |
| Faixa de pontos vencidos | O que nunca será pedido | A empresa conta com a ponta de cima da faixa |
| Margem adicional | Se vale a pena | Só é positiva por causa dos pontos vencidos |

A última linha é o teste mais duro. **Se o programa só dá lucro porque os clientes esquecem, ele não tem um modelo. Tem uma sorte.** Refaça a conta com a taxa pela metade. Se virar prejuízo, o problema é o prêmio ou a regra.

## O que a contabilidade pede

O CPC 47 é a norma brasileira para receita de contratos com clientes. Três trechos do Apêndice B tratam do assunto:

- **Itens B39 a B43.** Quando a venda dá ao cliente um direito relevante de receber algo depois, parte do preço é separada. A receita dessa parte só entra quando o bem é entregue ou quando a opção vence.
- **Itens B44 e B45.** O valor recebido antes da entrega é um passivo. A norma reconhece que alguns clientes não usam tudo e dá a isso o nome de quebra.
- **Item B46.** Se a empresa espera ter direito a esse valor, reconhece a parte esperada aos poucos, na proporção do que os clientes vão usando. Se não espera, só reconhece quando a chance de uso se torna remota.

Em outras palavras, a empresa não pode registrar como ganho, no primeiro dia, os pontos que imagina que vão vencer. Precisa de histórico para estimar.

Este é um resumo para a conversa com o contador, e não uma orientação para o balanço. O tratamento depende do contrato e de quem é o responsável pelo prêmio. Leve o caso a quem assina as contas.

## Por que os pontos vencem

Antes de mudar a validade, descubra o motivo. Cada um pede um remédio:

- **O cliente não alcança o prêmio.** O saldo é pequeno demais. Crie uma troca menor.
- **O cliente não sabe que tem saldo.** Mostre no cupom, no aplicativo e no caixa.
- **O cliente sabe e não quer.** O catálogo não interessa. Pergunte o que ele trocaria.
- **O cliente tenta e não consegue.** O resgate trava. Procure os pedidos recusados.
- **O cliente foi embora.** O ponto venceu depois da relação. O problema começou antes.

Na pesquisa da EY com consumidores dos Estados Unidos, em 2026, pontos que vencem foram a maior queixa, com 31%. Logo depois vêm as compras demais até o prêmio, com 29%. As duas são o mesmo problema visto de lados diferentes.

## O aviso de vencimento: dar ou não dar

Avisar aumenta o resgate, e portanto o custo. Também traz o cliente de volta. Qual efeito pesa mais? Teste, em vez de discutir.

1. Escolha clientes com pontos a vencer nos próximos 60 dias.
2. Sorteie dois grupos. Um recebe um aviso extra, e o outro segue o fluxo normal, com todos os direitos preservados.
3. Compare a margem dos dois em 90 e em 180 dias. Inclua todos os sorteados, e não só quem abriu a mensagem.
4. Conte também as reclamações.
5. Repita com outro lote antes de transformar em regra.

Combine o critério antes de começar. Se o aviso der mais margem em dois lotes seguidos, ele vira padrão.

Um cuidado com a comunicação: a data de vencimento precisa estar clara desde o início. O aviso extra é um serviço, e não substitui o que o regulamento deve informar.

## Mudar a validade

Encurtar o prazo reduz a obrigação e aumenta a taxa. Alongar faz o contrário. Alguns caminhos do meio:

- **Prazo que se renova com o uso.** Qualquer compra mantém o saldo vivo. Premia quem continua cliente.
- **Validade maior para níveis mais altos.** A Starbucks passou a fazer isso nos Estados Unidos em 2026.
- **Vencimento em datas fixas.** Dois dias por ano são mais fáceis de lembrar que um para cada compra.

Mudança que piora a situação de quem já tem pontos é fonte de conflito. Aplique só aos pontos novos e dê prazo para usar os antigos. O guia de [validade de pontos e milhas](/guias/validade-de-pontos-e-milhas) mostra como os programas brasileiros tratam o prazo.

## O que levar para a próxima reunião

- A faixa de pontos vencidos dos últimos quatro lotes, e não um número só.
- O principal motivo do vencimento, com exemplos de clientes.
- O resultado do programa com a taxa pela metade.
- Um teste de aviso, com data para terminar.

Com esses quatro itens, a conversa deixa de ser sobre quanto a empresa economiza e passa a ser sobre por que o cliente não usa.
`,
  perguntas: [
    { p: 'O que é breakage em um programa de fidelidade?', r: 'É a parte dos pontos emitidos que vence sem ser usada. Se de 100 pontos 15 expiram, o breakage é de 15%.' },
    { p: 'Qual é a taxa de breakage no Brasil?', r: 'Foi de 10,3% no segundo trimestre de 2026, segundo a ABEMF, a menor da série. A imprensa publicou 10,6% para o terceiro trimestre. A medida é uma média de 12 meses das empresas associadas.' },
    { p: 'Breakage é lucro?', r: 'Não de imediato. A norma contábil limita quando a empresa pode reconhecer esse valor. E uma taxa alta costuma indicar clientes que não veem valor no programa.' },
    { p: 'Como calcular a taxa de pontos vencidos?', r: 'Siga um lote: divida os pontos que venceram pelos que foram criados naquele mês, já sem os cancelamentos. Enquanto houver pontos válidos, informe também o máximo a que a taxa pode chegar.' },
  ],
  fontes: [ABEMF_2T26, ABEMF_3T25, VOENEWS_3T26, CPC_47, EY_2026],
  relacionados: [
    { rotulo: 'Calculadora de pontos vencidos', href: '/calculadoras#pontos-vencidos', nota: 'Confere o lote e mostra a faixa.' },
    { rotulo: 'Indicadores de um programa', href: '/guias/indicadores-de-programa-de-fidelidade', nota: 'Os números que decidem.' },
    { rotulo: 'Indicadores do mercado', href: '/guias/indicadores-do-mercado-de-fidelidade', nota: 'Emissão, resgate e faturamento.' },
    { rotulo: 'Validade de pontos e milhas', href: '/guias/validade-de-pontos-e-milhas', nota: 'Quanto dura o saldo em cada programa.' },
  ],
};
