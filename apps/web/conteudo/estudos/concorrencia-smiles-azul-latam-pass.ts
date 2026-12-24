import { BASE_CAMPANHAS } from '../fontes';
import type { Estudo } from '../tipos';

export const estudo: Estudo = {
  slug: 'concorrencia-smiles-azul-latam-pass',
  titulo: 'Smiles, Azul e LATAM Pass respondem às campanhas uma da outra? Os dados dizem que quase nunca',
  tituloBusca: 'Smiles, Azul e LATAM Pass: um programa responde ao outro?',
  descricao: 'Comparamos o que cada programa faz nos três dias depois de uma campanha do rival. A resposta quase não difere do acaso. Veja os números de 2026.',
  destaque: { numero: '1 ponto', texto: 'é a diferença entre a chance de a Smiles abrir campanha depois de uma da Azul e a de abrir em um dia qualquer.' },
  publicarEm: '2026-12-24',
  resposta: 'Em 2026, a Smiles abriu campanha em até três dias depois de 65% das campanhas da Azul. Parece reação, mas num dia qualquer a chance já era de 64%. Nos seis pares possíveis entre Smiles, Azul e LATAM Pass, a diferença ficou entre 5 pontos a menos e 9 a mais. O calendário explica quase tudo, e a concorrência, muito pouco.',
  corpo: `
## Por que essa pergunta importa

No mercado de milhas circula a ideia de que os programas se respondem: a Azul abre um bônus alto na segunda-feira, e a Smiles aparece com outro na quarta. Se isso fosse verdade, valeria a pena esperar dois ou três dias depois de cada campanha para ver a resposta.

A ideia é fácil de acreditar porque as campanhas são muitas. Com três programas anunciando o ano todo, quase sempre haverá uma da rival por perto. Para saber se é reação ou coincidência, é preciso comparar com o que aconteceria sem estímulo nenhum.

## O teste: depois de uma campanha e num dia qualquer

Para cada dia em que um programa abriu campanha de transferência em 2026, verificamos se o rival abriu uma naquele dia ou nos três seguintes. Depois fizemos a mesma pergunta para todos os dias do ano, com ou sem campanha. Se houver reação, a primeira porcentagem deve ser bem maior que a segunda.

[[dado:resposta-rival]]

A primeira linha resume o resultado. Depois de uma campanha da Azul, a Smiles abriu outra em até três dias em 65% das vezes. Num dia escolhido ao acaso, a chance era de 64%. A diferença de um ponto não permite falar em resposta.

Na direção contrária o efeito some de vez. Depois de uma campanha da Smiles, a Azul abriu a sua em 74% dos casos, menos que os 79% de um dia comum. A Azul anuncia tanto que qualquer data tem uma campanha dela por perto.

## Onde há algum sinal

A LATAM Pass é a exceção parcial. Depois de uma campanha dela, a Azul abriu outra em 88% das vezes, 9 pontos acima do normal. E a LATAM Pass apareceu depois da Azul em 63%, contra 58% de base.

Mesmo aí cabe cautela. As campanhas dos três programas se concentram nos mesmos dias: 37% começam na segunda-feira, e três em cada quatro saem até quarta. Dois programas que anunciam na segunda parecem se responder, mas só têm o mesmo hábito. O [estudo sobre duração e dia de início](/estudos/quanto-dura-campanha-transferencia) mostra essa concentração.

Uma diferença de 9 pontos, com menos de 70 campanhas da LATAM Pass no ano, equivale a cinco ou seis casos. É pouco para tratar como regra.

## O que muda de fato: o tempo no ar

[[dado:dias-com-campanha]]

A diferença relevante entre os programas está na presença. Em 2026 a Azul teve alguma campanha de transferência aberta em 73% dos dias, contra 64% no ano anterior. A Smiles caiu de 48% em 2024 para 41%. A LATAM Pass caiu de 63% para 51%.

Os três partiram de posições parecidas e se afastaram. Em 2024, a Azul e a LATAM Pass estavam a 4 pontos uma da outra; em 2026, a 22. Se houvesse uma corrida em que cada um cobre o lance do outro, as linhas andariam juntas. Elas andam em sentidos opostos.

O mesmo vale para o valor do bônus. A Azul subiu 14 pontos em um ano enquanto a Smiles e a LATAM Pass caíram, como mostra o [índice de 2026](/estudos/indice-bonus-transferencia-2026). Os programas parecem seguir a própria estratégia: um compra volume com bônus alto e presença constante, os outros dois reservam o bônus para menos dias.

## O que explica as campanhas, se não é o rival

Três fatores aparecem com mais força nos dados do que a reação à concorrência:

- **O calendário comercial.** Setembro, outubro e novembro concentram quase um terço das campanhas do ano nos três programas.
- **O parceiro que paga a conta.** Uma campanha de transferência é negociada com o banco ou com o programa de origem. Quando a Livelo ou o Itaú têm verba, a oferta sai, e a data depende dos dois lados.
- **O aniversário do parceiro.** O maior bônus do ano sai em 12 de janeiro para os três programas ao mesmo tempo, porque é a [data da Caixa](/estudos/caixa-aniversario-bonus-transferencia), e não de uma companhia.

Há um caso em que os três se movem juntos por outro motivo: a mesma origem abre bônus para vários destinos no mesmo dia. Isso parece disputa entre companhias, mas é uma ação do banco.

## Há disputa em outros lugares

O teste mede bônus de transferência, que é a oferta mais visível. A concorrência pode existir onde a data do anúncio não mostra: no preço da passagem em milhas, nas condições do cartão com a marca da companhia, nos benefícios de categoria e nos acordos com varejistas.

O Azul Fidelidade, por exemplo, criou um nível novo no topo em janeiro de 2026, e a Smiles anunciou para 2027 um segundo caminho para a categoria mais alta. São movimentos na mesma direção, com meses de distância. Uma janela de três dias não os capta. As páginas dos [programas](/programas) registram essas mudanças com a data de cada uma.

## O que fazer com essa informação

Para quem transfere pontos, a conclusão economiza tempo:

1. **Não espere a resposta do rival.** Se a campanha de hoje resolve a sua viagem, esperar três dias por uma do concorrente não aumenta a chance de ela aparecer.
2. **Escolha o programa pela rota.** O preço da passagem em milhas difere mais do que o bônus. Veja a mesma viagem nos três antes de transferir.
3. **Use a presença como guia.** Para a Azul, há campanha quase três dias em cada quatro. Para a Smiles, dois em cada cinco. É esse número que diz quanto vale a pena esperar.

Para quem trabalha no setor, há outra leitura. Uma campanha não força o concorrente a reagir no curto prazo, e isso significa que uma janela sem oferta rival é comum. Em 2026, a Smiles não teve campanha em 59% dos dias.

## Limites do teste

O estudo mostra coincidência no tempo, e não intenção. Um programa pode responder com uma mudança que não vira campanha pública, como uma oferta por e-mail para clientes escolhidos. Também pode responder depois de uma semana, e não de três dias. Repetimos o teste só com 2026, o ano mais completo; com outros anos, os percentuais mudam, mas a comparação com o dia comum precisa ser refeita do mesmo jeito.

A outra limitação é o tamanho. São 147 campanhas da Azul, 78 da Smiles e 67 da LATAM Pass, várias no mesmo dia. Diferenças de poucos pontos podem ser só variação normal.

## Como a conta foi feita

Usamos os dias em que cada programa abriu pelo menos uma campanha de transferência entre 1º de janeiro e 16 de dezembro de 2026. A janela de resposta inclui o próprio dia e os três seguintes. A base de comparação é a mesma pergunta aplicada a todos os dias do período. O tempo no ar conta os dias com ao menos uma campanha aberta, da data de início à de fim.
`,
  perguntas: [
    { p: 'A Smiles sempre responde às campanhas da Azul?', r: 'Não. Em 2026 ela abriu campanha em até três dias depois de 65% das campanhas da Azul, mas a chance em qualquer dia do ano já era de 64%.' },
    { p: 'Vale esperar uma campanha do concorrente antes de transferir?', r: 'Pelos dados, não. A chance de o rival abrir uma campanha quase não aumenta nos dias seguintes. Decida pelo preço da passagem em milhas.' },
    { p: 'Qual programa fica mais tempo com bônus no ar?', r: 'O Azul Fidelidade, com alguma campanha aberta em 73% dos dias de 2026. A LATAM Pass teve em 51% e a Smiles em 41%.' },
  ],
  tabelas: ['resposta-rival', 'dias-com-campanha'],
  fontes: [...BASE_CAMPANHAS],
  programas: ['smiles', 'azul-fidelidade', 'latam-pass'],
  relacionados: [
    { rotulo: 'Smiles, LATAM Pass ou Azul: qual programa escolher', href: '/guias/smiles-latam-pass-ou-azul', nota: 'Comparação de regras, validade e bônus.' },
    { rotulo: 'Programas comparados', href: '/programas', nota: 'Clube, parceiros, validade e mudanças de cada um.' },
    { rotulo: 'Bônus de transferência em 2026', href: '/estudos/indice-bonus-transferencia-2026', nota: 'A média do ano, mês a mês.' },
  ],
};
