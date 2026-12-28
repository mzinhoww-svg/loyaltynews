import { ANPD_DIREITOS, ANPD_FARMACIAS, CDC, FAZENDA_59, LGPD, PL_3083, STJ_HERANCA, STJ_PENHORA } from '../fontes';
import type { Guia } from '../tipos';

export const guia: Guia = {
  slug: 'regulacao-lgpd-programas-de-fidelidade',
  categoria: 'Regras, impostos e direitos',
  titulo: 'Regulação de programas de fidelidade: o que já é lei, o que é proposta e o que diz a LGPD',
  tituloBusca: 'Regulação de programas de fidelidade e a LGPD',
  descricao: 'Regulação de programas de fidelidade no Brasil: o que dizem o Código do Consumidor, a LGPD e o STJ, o que propõe o PL 3083 e como pedir pontos de volta.',
  destaque: { numero: '12 meses', texto: 'é o prazo que o PL 3083 prevê para as regras valerem, se for aprovado. Hoje ele é só uma proposta.' },
  publicarEm: '2027-04-08',
  resposta: 'O Brasil ainda não tem uma lei só para programas de fidelidade. Hoje valem o Código de Defesa do Consumidor, a Lei Geral de Proteção de Dados e as decisões da Justiça. O PL 3083, de 2026, passou na Câmara e estava no Senado na última leitura. Ele trata de venda de pontos, conversão em dinheiro e biometria. Enquanto não virar lei, não obriga ninguém.',
  corpo: `
## Como ler este guia

Separamos o que vale hoje do que é proposta. Quando citamos uma lei, as palavras entre aspas são as do texto oficial, com o artigo ao lado. A leitura foi feita em 28 de dezembro de 2026, e cada fonte está no fim da página.

Não explicamos como um juiz decidiria o seu caso, porque isso depende dos fatos e das provas. Para uma disputa de valor alto, procure um advogado, a Defensoria Pública ou o Procon.

## O que vale hoje e o que é proposta

| Tema | O que vale hoje | O que o PL 3083 propõe |
| --- | --- | --- |
| Lei própria do setor | Não existe | Cria regras para todos os programas |
| Vender pontos a terceiros | Vale o regulamento, e o STJ já aceitou a proibição | Proibir só seria possível com conversão oficial em dinheiro |
| Trocar pontos por dinheiro | Só se o programa oferecer | Obrigatório para quem vende pontos ao cliente |
| Biometria | A LGPD trata como dado sensível | Não poderia ser condição para usar os pontos, em programas sem conversão oficial |
| Limite de beneficiários | Vale o regulamento | Limitado nos programas sem conversão oficial |
| Oferta anunciada | Obriga a empresa, pelo artigo 30 do Código do Consumidor | Não muda |
| Dados pessoais | LGPD | Não muda |

## O Código de Defesa do Consumidor

A lei de 1990 não fala em pontos nem em milhas. Mesmo assim, cinco artigos aparecem com frequência em conflitos de fidelidade.

### A oferta obriga

O artigo 30 diz que toda informação ou publicidade "suficientemente precisa" obriga o fornecedor que a divulgar "e integra o contrato que vier a ser celebrado". Um anúncio de "100% de bônus até domingo" é diferente de "bônus incríveis". O primeiro tem número e prazo.

### Quando a empresa não cumpre

Pelo artigo 35, se o fornecedor recusar cumprimento à oferta, o consumidor pode escolher entre três caminhos:

1. "exigir o cumprimento forçado da obrigação, nos termos da oferta";
2. "aceitar outro produto ou prestação de serviço equivalente";
3. "rescindir o contrato, com direito à restituição de quantia eventualmente antecipada, monetariamente atualizada, e a perdas e danos".

A escolha é do consumidor, segundo o texto.

### Regra escondida

O artigo 46 diz que os contratos não obrigam o consumidor "se não lhes for dada a oportunidade de tomar conhecimento prévio de seu conteúdo", ou se forem escritos de modo a dificultar a compreensão. O artigo 54 pede destaque para as cláusulas que limitam direitos.

### Dúvida sobre a regra

O artigo 47 é uma frase só: "As cláusulas contratuais serão interpretadas de maneira mais favorável ao consumidor."

### Mudança no meio do caminho

O artigo 51 lista cláusulas nulas. O inciso XIII trata das que "autorizem o fornecedor a modificar unilateralmente o conteúdo ou a qualidade do contrato, após sua celebração". Se uma mudança de tabela de pontos cabe nesse inciso é uma discussão que depende do regulamento e do caso.

## O que o STJ já decidiu

O Superior Tribunal de Justiça julgou três questões que interessam a quem tem saldo:

- **Venda de milhas.** No REsp 2.011.456, noticiado em junho de 2024, o tribunal aceitou que o programa proíba a venda a terceiros.
- **Penhora.** No REsp 2.198.485, noticiado em setembro de 2026, admitiu a penhora de milhas e pontos. Um saldo que não pode ser vendido ainda pode ter valor e responder por uma dívida.
- **Herança.** No REsp 2.106.293, julgado em 1º de dezembro de 2026, decidiu que milhas com valor econômico entram na herança, tanto as compradas quanto as recebidas como bonificação.

As três são da Terceira Turma e tratam de regulamentos e fatos específicos. O guia sobre [venda de milhas](/guias/vender-milhas-e-permitido) conta o que mudou na prática.

## O PL 3083, de 2026

O projeto passou na Câmara dos Deputados em 13 de agosto de 2026 e chegou ao Senado em 1º de setembro. Em 22 de dezembro, a página do Senado registrava que ele continua a tramitar e aguarda despacho.

A ideia central é uma troca. O programa pode restringir a venda de pontos **ou** pode não oferecer conversão em dinheiro, mas não as duas coisas.

- **Com liquidez oficial.** Se o cliente puder converter pontos em dinheiro, por um operador independente e de forma contínua, o programa poderia proibir a venda a terceiros e limitar beneficiários. É o artigo 4º.
- **Sem liquidez oficial.** O programa não poderia restringir a venda nem punir quem vende. Também não poderia exigir biometria para o uso dos pontos. É o artigo 5º.
- **Quem vende pontos.** Pelo artigo 6º, o programa que vende pontos ao cliente, inclusive em clubes de assinatura, teria de oferecer a conversão.
- **Quando valeria.** Doze meses depois da publicação, pelo artigo 11.

Se o texto passar assim, muda o modelo de quase todos os grandes programas, que vendem pontos e proíbem a revenda. O Senado pode alterar, e nesse caso ele volta à Câmara. Nenhuma decisão de hoje deve contar com ele.

## A LGPD e o mercado de fidelização

Um programa de fidelidade é, em boa parte, um cadastro com histórico de compras. Por isso a Lei Geral de Proteção de Dados pesa mais aqui que em outros setores.

### Os seus direitos

O artigo 18 permite pedir à empresa, a qualquer momento:

- a confirmação de que ela trata os seus dados e o acesso a eles;
- a correção do que está errado;
- a eliminação de dados desnecessários ou tratados em desacordo com a lei;
- a informação sobre com quem os dados foram compartilhados;
- a retirada do consentimento.

A autoridade de proteção de dados, a ANPD, explica que a confirmação e o acesso devem ser imediatos. Pedidos sobre a origem dos dados e os critérios usados têm prazo de até 15 dias. O atendimento é gratuito.

### Decisões tomadas por sistema

O artigo 20 dá o direito de pedir "a revisão de decisões tomadas unicamente com base em tratamento automatizado de dados pessoais que afetem seus interesses", inclusive as que definem o perfil de consumo. A empresa deve informar os critérios quando for perguntada, respeitado o segredo comercial.

Em um programa, isso pode aparecer em uma conta bloqueada por suspeita de fraude ou em uma oferta que some para um cliente.

### Biometria e dados de saúde

Biometria e informações de saúde são dados sensíveis, com regras mais rígidas no artigo 11. Em fevereiro de 2025, a ANPD concluiu uma fiscalização em redes de farmácias. Mandou a RaiaDrogasil oferecer uma alternativa à biometria em um programa de benefícios e facilitar a informação sobre por quanto tempo guarda os dados. Abriu também um processo sobre perfis criados com dados sensíveis. O caso da Stix foi arquivado. É o retrato daquela data, e o andamento pode ter mudado.

## Confiança digital: o que uma empresa deve mostrar

Confiança digital é o cliente acreditar que o saldo e os dados dele estão seguros e que alguém responde quando algo dá errado. Um programa mostra isso com ações simples de conferir:

- O regulamento em vigor está em um endereço fixo, com data.
- As versões antigas continuam disponíveis.
- O extrato mostra cada entrada, cada saída e cada vencimento.
- Há mais de uma forma de provar a identidade.
- O pedido sobre dados tem um canal próprio, com protocolo.
- Toda recusa vem com o motivo e com o caminho para contestar.

## Precisa de autorização do governo?

O Ministério da Fazenda respondeu a essa pergunta na sua página de dúvidas, atualizada em setembro de 2026. Programas de fidelidade, descontos e benefícios oferecidos a todos os clientes que cumpram condições definidas antes "não se enquadram, em regra, no conceito de promoção comercial sujeito à autorização prévia".

A resposta muda quando há sorteio, vale-brinde, concurso ou algo parecido. A existência de sorte, de competição entre participantes ou de estoque limitado de prêmios leva o caso para as regras de promoção comercial.

## Como pedir pontos de volta

Comprou com pontos e o pedido foi cancelado? O caminho abaixo organiza a cobrança. Os prazos de cada empresa estão no regulamento dela.

1. **Guarde a prova do pedido.** Número, data, quantidade de pontos e valor em dinheiro, se houve.
2. **Guarde a prova do cancelamento.** Mensagem, e-mail ou tela com data.
3. **Separe as duas devoluções.** Pontos voltam para o programa. Dinheiro volta para o cartão ou para a conta. Às vezes quem responde por uma não é quem responde pela outra.
4. **Descubra a validade dos pontos devolvidos.** Pergunte se eles voltam com o prazo original ou com um novo, e peça por escrito.
5. **Abra o chamado e anote o protocolo.** Peça o prazo de resposta.
6. **Confira o extrato.** Os pontos precisam aparecer como devolução, e não como crédito de cortesia.
7. **Suba um degrau se não resolver.** Ouvidoria, consumidor.gov.br e Procon, nessa ordem, levando os protocolos.

O mesmo roteiro serve para bônus de transferência que não caiu. Nesse caso, a prova mais importante é a tela da campanha, com o percentual e a data, e a confirmação do seu cadastro.

## Para quem cuida de um programa

Uma lista curta para revisar com o jurídico nesta semana:

- Cada anúncio com número e prazo tem alguém que confere se ele será cumprido.
- As limitações do regulamento estão em destaque, e não no fim do texto.
- A última mudança de regra teve aviso, data e tratamento para os pontos antigos.
- Existe uma alternativa à biometria.
- Está escrito para que serve cada dado e quando ele é apagado.
- A equipe sabe o que fazer com um pedido de revisão de bloqueio.
- Alguém acompanha o PL 3083 e sabe dizer o que mudaria na operação.

O guia de [como criar um programa](/guias/como-criar-programa-de-fidelidade) traz os dez pontos que um regulamento precisa responder.
`,
  perguntas: [
    { p: 'Existe uma lei para programas de fidelidade no Brasil?', r: 'Ainda não há uma lei específica. Valem o Código de Defesa do Consumidor, a LGPD e o regulamento de cada programa. O PL 3083, de 2026, foi aprovado na Câmara e aguardava despacho no Senado em 22 de dezembro de 2026.' },
    { p: 'O programa pode mudar as regras dos pontos?', r: 'Os regulamentos costumam prever mudanças. O Código do Consumidor considera nulas as cláusulas que autorizam a empresa a modificar sozinha o contrato depois de assinado. Se isso se aplica a uma mudança específica depende do caso.' },
    { p: 'O que a LGPD garante a quem participa de um programa de pontos?', r: 'Saber se a empresa tem os seus dados, ter acesso a eles, corrigir, pedir a eliminação do que for desnecessário, saber com quem foram compartilhados e retirar o consentimento.' },
    { p: 'O programa pode exigir reconhecimento facial?', r: 'A biometria é dado sensível, com regras mais rígidas na LGPD. Em 2025, a ANPD mandou uma rede de farmácias oferecer uma alternativa em um programa de benefícios. O PL 3083 limita a exigência, mas ainda não é lei.' },
  ],
  fontes: [
    CDC, LGPD, PL_3083, FAZENDA_59, ANPD_DIREITOS, ANPD_FARMACIAS, STJ_HERANCA, STJ_PENHORA,
    { label: 'Lex: decisão da Terceira Turma sobre a venda de milhas (REsp 2.011.456)', url: 'https://www.lex.com.br/companhias-aereas-podem-proibir-venda-de-milhas-em-programas-de-fidelidade-define-terceira-turma/' },
  ],
  relacionados: [
    { rotulo: 'Vender milhas é permitido?', href: '/guias/vender-milhas-e-permitido', nota: 'O que diz o STJ e o que muda com o PL.' },
    { rotulo: 'Validade de pontos e milhas', href: '/guias/validade-de-pontos-e-milhas', nota: 'O prazo em cada programa.' },
    { rotulo: 'Milhas e imposto de renda', href: '/guias/milhas-imposto-de-renda', nota: 'Quando declarar.' },
    { rotulo: 'Como criar um programa', href: '/guias/como-criar-programa-de-fidelidade', nota: 'O regulamento em dez pontos.' },
  ],
};
