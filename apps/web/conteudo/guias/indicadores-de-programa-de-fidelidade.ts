import { ABEMF_2T26, EY_2026 } from '../fontes';
import type { Guia } from '../tipos';

export const guia: Guia = {
  slug: 'indicadores-de-programa-de-fidelidade',
  categoria: 'Para empresas',
  titulo: 'Como medir a fidelização de clientes: os indicadores que decidem e os que só enfeitam',
  tituloBusca: 'Indicadores de programa de fidelidade: como medir',
  descricao: 'Como medir a fidelização de clientes: venda adicional, churn, share of wallet, resgate e custo, com contas prontas e 15 testes para o seu programa.',
  destaque: { numero: '15 testes', texto: 'para descobrir se o seu programa cumpre o que promete e consegue provar o resultado.' },
  publicarEm: '2027-02-11',
  resposta: 'Meça a fidelização pelo que o cliente faz a mais por causa do programa. O indicador principal é a margem adicional: compare quem recebeu a oferta com um grupo parecido que não recebeu, desconte todos os custos e veja se sobra. Recompra, churn, share of wallet e resgate ajudam a explicar o resultado. Número de cadastros não diz quase nada.',
  corpo: `
## O erro mais comum

"Os participantes gastam 40% a mais que os outros clientes." Essa frase aparece em quase toda apresentação de programa, e não prova nada. Quem já compra muito é quem mais se cadastra. A diferença existia antes do primeiro ponto.

Medir fidelização é responder a outra pergunta: **o que aconteceu que não aconteceria sem o programa?** Para isso é preciso ter com quem comparar. O resto deste guia parte daí.

## Os indicadores, do mais importante ao menos

| Indicador | A pergunta que responde | Como calcular |
| --- | --- | --- |
| Margem adicional | O programa trouxe dinheiro? | Margem de quem recebeu menos a do grupo de comparação |
| Retorno | Cada real gasto voltou? | O que sobrou dividido pelo que foi gasto |
| Recompra | O cliente voltou? | Clientes que compraram de novo no prazo dividido pelo total |
| Churn | Quantos foram embora? | Clientes que pararam dividido pelos ativos no início |
| Share of wallet | Que parte do gasto é minha? | Gasto com você dividido pelo gasto total na categoria |
| Resgate | O prêmio interessa? | Pontos usados dividido pelos pontos criados no mesmo lote |
| Atividade | O cadastro está vivo? | Participantes com compra no período dividido pelo total |
| Cadastros | Quantos entraram? | Contagem simples |

Os dois primeiros decidem se o programa continua. Os cinco seguintes ajudam a achar o defeito. O último só serve para saber o tamanho da lista.

## Margem adicional: a conta que decide

Separe os clientes por sorteio antes de enviar a oferta. Uma parte recebe, a outra segue como estava. No fim do prazo, compare.

Os grupos não precisam ter o mesmo tamanho. Um exemplo com 8 mil pessoas que receberam e 4 mil que não receberam, em 30 dias:

- A margem de quem recebeu foi de R$ 88 mil. A do outro grupo, R$ 40 mil.
- Como o primeiro grupo é o dobro do segundo, os R$ 40 mil viram R$ 80 mil na comparação.
- A margem adicional é de R$ 8 mil.
- Os prêmios custaram R$ 6 mil em um grupo e R$ 500 no outro. Ajustado o tamanho, são R$ 5 mil a mais. Com R$ 2 mil de custo fixo, o gasto é de R$ 7 mil.
- Sobrou R$ 1 mil, ou 14,3% do que foi gasto.

Um resultado bom, até olhar o mês seguinte. Em 90 dias, as margens foram de R$ 259 mil e R$ 128 mil. A diferença caiu para R$ 3 mil, e a campanha passou a dever R$ 4 mil. Parte da compra não era nova. Só foi adiantada.

[[calc-campanha]]

Quatro cuidados evitam a maior parte dos enganos:

1. **Sorteie antes.** Escolher depois quem entra na comparação permite achar o resultado que se quer.
2. **Conte todos.** Quem recebeu a mensagem e não abriu continua no grupo. Tirar essa pessoa infla o ganho.
3. **Espere o fim do prazo.** Incluindo trocas e devoluções.
4. **Confira a proporção.** Se o sorteio era de dois para um e os grupos saíram diferentes disso, algo quebrou no envio ou no registro.

## Taxa de churn e fidelização

Churn é a parte dos clientes que foi embora. Em uma assinatura é fácil: o cliente cancelou. Numa loja, ninguém avisa que não volta mais. É preciso definir um prazo.

Use o intervalo entre compras. Se a maioria volta em até 30 dias, quem está há 90 dias sem aparecer provavelmente saiu. Em uma ótica, 90 dias não significam nada. Escreva a regra e não mude no meio do ano.

A conta: 10 mil clientes ativos em janeiro, e 1.200 deles sem compra no prazo definido. O churn é de 12%. Quem entrou depois de janeiro fica fora, ou vai esconder a perda.

Para saber se o programa reduz o churn, compare de novo com o grupo que ficou de fora. Se os dois perderam 12%, ele não segurou ninguém.

## Share of wallet

É a fatia do gasto do cliente que fica com você. Uma pessoa gasta R$ 1.000 por mês em supermercado, e R$ 350 na sua loja. O seu share of wallet é de 35%.

O gasto total é a parte difícil, porque acontece fora da sua loja. Há três formas de estimar:

- **Perguntar.** Uma pesquisa curta com uma amostra. As pessoas erram o valor, mas a direção costuma servir.
- **Usar as categorias.** Quem compra carne e nunca compra limpeza provavelmente compra limpeza em outro lugar.
- **Comparar com casas parecidas.** O gasto médio de famílias do mesmo tamanho dá um teto razoável.

Trate o resultado como estimativa e acompanhe a mudança, e não o número exato. O indicador é útil para escolher a próxima oferta: quem tem fatia baixa e compra com frequência tem mais espaço para crescer do que quem já gasta tudo com você.

## Resgate e pontos vencidos

Pouco resgate parece economia. Na prática, é cliente que não viu valor. No mercado brasileiro, 10,3% dos pontos venceram sem uso no segundo trimestre de 2026, a menor taxa já registrada pela associação do setor.

Meça sempre por lote: dos pontos criados em janeiro, quantos foram usados, quantos venceram e quantos ainda valem. Dividir os pontos usados neste mês pelos criados neste mês mistura épocas diferentes e engana quando o programa cresce.

Acompanhe também o tempo até o primeiro prêmio. Nos Estados Unidos, 29% dos consumidores ouvidos pela EY reclamam de precisar de compras demais para resgatar.

## Com que frequência olhar

| Quando | O que olhar | Para decidir |
| --- | --- | --- |
| Toda semana | Créditos atrasados, resgates recusados, reclamações | O que consertar já |
| Todo mês | Recompra, atividade, resgate por lote | Que oferta mudar |
| A cada trimestre | Margem adicional e retorno, em 30 e 90 dias | Continuar, mudar ou parar |
| Uma vez por ano | Share of wallet, custo total, regras | O desenho do programa |

Um painel com 40 números não é lido. Comece com seis, dê um responsável a cada um e escreva o que acontece se ele piorar.

## Quinze testes para o seu programa

Os indicadores mostram o resultado. Estes testes mostram se dá para confiar neles e se o programa cumpre o que promete. São uma orientação para uso interno, e não um selo.

| Área | Primeiro teste | Segundo teste | Terceiro teste |
| --- | --- | --- | --- |
| Regra | O regulamento em vigor é achado em um minuto, com quem aprovou | Um caso comum dá o resultado que a regra promete | Uma recusa é explicada com o trecho da regra |
| Saldo | Cada lote tem origem e vencimento | Um estorno é refeito do começo ao fim | O extrato bate com o regulamento em uma amostra |
| Entrega | O pedido tem prazo e comprovante | Uma disputa é resolvida por outro canal | Um erro foi reaberto ou devolvido, com prova |
| Dados | Está escrito para que serve cada dado e por quanto tempo fica | Há outra forma de se identificar além da biometria | Um pedido do cliente sobre os dados dele foi respondido |
| Medição | Os grupos foram definidos antes da oferta | A proporção do sorteio foi conferida | O financeiro refaz a margem e chega ao mesmo número |

### Como dar nota

Peça uma prova dos últimos 90 dias para cada teste e dê de 0 a 3:

- **0.** Falhou.
- **1.** Existe um processo descrito.
- **2.** Foi executado, com registro.
- **3.** É repetido, e um erro encontrado foi corrigido e testado.

Sem prova, não dê zero. Escreva "sem prova" e deixe fora da soma. Um exemplo: de 15 testes, 12 têm prova e somam 27 pontos. O máximo desses 12 é 36, então a nota é 75. A cobertura é de 80%, porque três ficaram em branco. Se eles valessem zero, a nota seria 60. Se valessem três, 80. Diga os três números, e não só o melhor.

Com menos de 80% de cobertura, a nota geral não significa nada. Procure as provas que faltam.

### Quatro falhas que vêm primeiro

Não importa a média. Se uma destas aparecer, ela é a prioridade:

- Saldo sumiu e ninguém sabe explicar.
- Dados de clientes ficaram expostos.
- Um cliente teve o resgate recusado e não tem a quem recorrer.
- Pontos foram debitados sem entrega nem devolução.

## Um plano de 90 dias

**Semanas 1 e 2.** Resolva as falhas críticas. Junte as provas dos 15 testes.

**Semanas 3 a 8.** Escolha três lacunas. Cada uma ganha um responsável, um prazo e uma frase dizendo como saber que acabou.

**Semanas 9 a 12.** Refaça os testes da área mais fraca. Compare com a primeira nota.

Ao final, você terá menos números e mais confiança neles. Se ainda não tem um programa, o guia de [como criar um](/guias/como-criar-programa-de-fidelidade) ajuda a nascer medindo. Se já tem e pensa em parar, a [calculadora de encerramento](/calculadoras#encerramento) mostra quanto as vendas podem cair antes de o corte dar prejuízo.
`,
  perguntas: [
    { p: 'Como medir a fidelização de clientes?', r: 'Compare a margem de quem participa ou recebe a oferta com a de um grupo sorteado que ficou de fora, descontando prêmios e custos. Complete com recompra, churn e resgate por lote.' },
    { p: 'Quais são os principais indicadores de um programa de fidelidade?', r: 'Margem adicional, retorno, recompra, churn, share of wallet, taxa de resgate e atividade. O número de cadastros sozinho não mostra resultado.' },
    { p: 'O que é share of wallet?', r: 'É a parte do gasto do cliente em uma categoria que fica com a sua empresa. Quem gasta R$ 350 de R$ 1.000 com você tem share of wallet de 35%.' },
    { p: 'Qual é uma boa taxa de churn?', r: 'Não há um número único, porque depende do setor e do prazo escolhido para considerar o cliente perdido. Compare com o seu próprio histórico e com um grupo fora do programa.' },
    { p: 'Preciso de um grupo de controle?', r: 'Sim, para saber o que o programa causou. Sem ele, dá para descrever o que aconteceu, mas não para dizer que foi por causa da campanha.' },
  ],
  fontes: [
    ABEMF_2T26,
    EY_2026,
    { label: 'NIST: planejamento de experimentos (em inglês)', url: 'https://www.itl.nist.gov/div898/handbook/pri/section4/pri43.htm', accessedAt: '2026-12-28' },
  ],
  relacionados: [
    { rotulo: 'Calculadora de campanha com totais', href: '/calculadoras#campanha-totais', nota: 'Dois grupos, 30 e 90 dias.' },
    { rotulo: 'Como criar um programa de fidelidade', href: '/guias/como-criar-programa-de-fidelidade', nota: 'Modelo, custo e teste antes de abrir.' },
    { rotulo: 'Indicadores do mercado', href: '/guias/indicadores-do-mercado-de-fidelidade', nota: 'Números do setor para comparar.' },
    { rotulo: 'Glossário de fidelidade', href: '/guias/glossario-de-fidelidade', nota: 'O que cada termo quer dizer.' },
  ],
};
