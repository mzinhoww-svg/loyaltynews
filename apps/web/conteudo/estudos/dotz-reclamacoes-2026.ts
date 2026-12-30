import { GOV, GUIA_CONTA, METODO, PERIODO, RA, outra, serie } from '../reclamacoes';
import { DOTZ_REGULAMENTO, STJ_HERANCA } from '../fontes';
import type { Estudo } from '../tipos';

const slug = 'dotz-reclamacoes-2026';
export const estudo: Estudo = {
  slug,
  titulo: 'Dotz: a solução das reclamações caiu de 83% para 49,9% em dois anos',
  tituloBusca: 'Dotz: reclamações, contas encerradas e o que diz a regra',
  descricao: 'A Dotz resolvia 83% das reclamações em 2024 e hoje resolve 49,9%. Veja o que mudou, o que a empresa respondeu sobre contas encerradas e o regulamento.',
  destaque: { numero: '49,9%', texto: 'das reclamações avaliadas da Dotz foram resolvidas em 12 meses. Em 2024 eram 83%.' },
  publicarEm: '2027-02-26',
  resposta: 'A Dotz teve a maior queda de solução entre os seis programas que comparamos: de 83% em 2024 para 49,9% nos últimos 12 meses. O tempo médio de resposta foi de 41,8 dias. O semestre mais recente mostra alguma recuperação. A queixa do momento é de contas encerradas com perda dos pontos, que a empresa atribuiu, em respostas públicas, a "desinteresse comercial".',
  corpo: `
## De referência a não recomendada

[[dado:rec-dotz-solucao]]

Em 2024, a [Dotz](/programas/dotz) resolvia 83% das reclamações avaliadas e tinha reputação Ótimo no Reclame Aqui. Nos 12 meses até novembro de 2026, foram 3.352 queixas, com 49,9% de solução. Uma em cada quatro não foi respondida.

Há sinais de recuperação. No semestre mais recente, o tempo de resposta caiu para cerca de 24 dias, a parte respondida subiu para 81% e a solução chegou a 55,5%. Ainda é longe do que a empresa já fez.

No Consumidor.gov.br, a solução foi de 33,7%, e a satisfação, de 2,1 em 5.

[[dado:rec-dotz-motivos]]

Chama a atenção o quinto motivo: 100 pedidos de eliminação de dados. É gente que quer sair de vez.

## As contas encerradas

Lemos 13 relatos sobre a Dotz nas redes. Sete eram de conta bloqueada ou encerrada, desde o fim de novembro.

No Reclame Aqui, a empresa respondeu em público a casos assim em 27 de novembro, 1º e 2 de dezembro. Disse que a conta "foi descontinuada pela Dotz por motivo de desinteresse comercial" e que "todos os pontos vinculados à conta foram excluídos", sem possibilidade de recuperar.

Três respostas com a mesma frase indicam um texto padrão. Elas não dizem quantas contas foram encerradas nem com que critério. É a pergunta mais importante que esta série deixa aberta.

## O que o regulamento diz

[[dado:rec-dotz-regra]]

Lemos a versão publicada, atualizada em setembro de 2022. Não encontramos nela a hipótese de encerrar uma conta individual por desinteresse comercial. Pode existir outra versão ou um aviso individual que não vimos. Se existir, a resposta ao cliente é o lugar certo para citá-lo.

A comparação ajuda. A Esfera tem essa hipótese escrita no regulamento dela e, por isso mesmo, promete aviso de pelo menos 90 dias. A própria Dotz promete 60 dias para usar o saldo quando o programa inteiro acaba.

## Um negócio que mudou de centro

Os documentos para investidores mostram uma empresa diferente da que muita gente conheceu no supermercado.

- **O crédito virou o foco.** O resultado operacional de nove meses, antes de juros, impostos e depreciação, foi de R$ 92,7 milhões, contra R$ 40,7 milhões um ano antes.
- **O lucro voltou.** Foram R$ 23,5 milhões em nove meses, contra prejuízo de R$ 2,3 milhões. No terceiro trimestre sozinho houve prejuízo de R$ 6,7 milhões.
- **A troca de pontos encolheu.** O custo com resgate de pontos Dotz caiu de R$ 37,9 milhões para R$ 33,2 milhões.
- **A conta digital acabou.** Em 30 de setembro, a empresa informou ao Banco Central que não mantém mais contas de pagamento.

O fim da conta digital e o encerramento de contas de pontos são coisas diferentes. O balanço trata do primeiro. As respostas no Reclame Aqui tratam do segundo. As datas são próximas, mas não encontramos documento que ligue um ao outro.

A empresa também passou a servir o setor de outro jeito. Desde fevereiro, a tecnologia dela permite usar pontos Livelo no caixa de lojas físicas.

## Convite de um lado, porta fechada do outro

De 6 a 15 de novembro, uma campanha deu até 70% de bônus para quem levasse pontos do Banco do Brasil, do BRB e da Caixa para a Dotz. No fim do mesmo mês começaram os relatos de contas encerradas.

Não há indicação de que as duas coisas envolvam os mesmos clientes. Mas o conjunto passa uma mensagem ruim. Um programa de pontos vale enquanto o cliente acredita que o saldo é dele.

## Se a sua conta foi encerrada

1. **Peça o motivo por escrito** e o trecho do regulamento em que ele se apoia.
2. **Guarde a prova do saldo:** extrato, e-mails e capturas de tela.
3. **Liste as trocas em andamento.** O que já foi pago com pontos precisa ser entregue ou devolvido.
4. **Registre no Consumidor.gov.br** se a resposta não vier. O canal é do governo e tem prazo.
5. **Desconfie de e-mail que peça documentos.** Dois relatos citam mensagens assim. Abra o atendimento você mesmo, pelo canal oficial. O guia sobre [conta bloqueada](/guias/conta-bloqueada-programa-de-pontos) mostra como.

Se o valor for alto, procure orientação jurídica. Em dezembro, o STJ considerou abusiva uma regra que apagava milhas com a morte do titular, em um caso da GOL. O regulamento da Dotz tem regra parecida para esse caso.

## O que falta

1. **Uma posição pública** sobre quantas contas foram encerradas, por que motivo e com que critério.
2. **Prazo de 60 dias para usar o saldo**, o mesmo que o regulamento já prevê para o fim do programa.
3. **Conclusão das trocas em andamento** antes de fechar qualquer conta.
4. **Uma página com o que está fora do ar.** Em julho, uma resposta pública dizia que a troca por passagens estava parada, sem previsão de volta.
5. **Resposta em menos de 15 dias.** Em 2025, a média era de 12.

Cancelar contas sem prazo de uso resolve um custo pequeno e atinge a confiança de quem ficou. A parte boa é que quase tudo nessa lista depende só de uma decisão.
${METODO}`,
  perguntas: [
    { p: 'A Dotz pode encerrar a minha conta e apagar os pontos?', r: 'O regulamento lido prevê exclusão por descumprir regra, falta de decoro ou suspeita de fraude. Não encontramos nele a hipótese de desinteresse comercial em uma conta individual.' },
    { p: 'A Dotz vai acabar?', r: 'Não encontramos anúncio nesse sentido. O que acabou foi a conta digital de pagamento. Se o programa inteiro terminar, o regulamento dá 60 dias para usar o saldo.' },
    { p: 'Quanto tempo a Dotz demora para responder?', r: 'A média foi de 41,8 dias em 12 meses no Reclame Aqui, e de cerca de 24 dias no semestre mais recente.' },
    { p: 'Quando os pontos Dotz devem cair?', r: 'Em compras em lojas, até 45 dias. Depois disso você tem 6 meses para reclamar, e a resposta pode levar 30 dias.' },
  ],
  tabelas: ['rec-dotz-solucao', 'rec-dotz-motivos', 'rec-dotz-regra'],
  periodo: PERIODO,
  fontes: [RA.dotz, GOV.dotz, DOTZ_REGULAMENTO, STJ_HERANCA,
    outra('Dotz: demonstrações financeiras do terceiro trimestre de 2026', 'https://filemanager-cdn.mziq.com/published/93e23770-d891-4a7f-92f7-d2d19b6125d2/c308e42e-907b-43c6-b977-c0ed70a6c08e'),
    outra('Dotz: apresentação do resultado de nove meses', 'https://filemanager-cdn.mziq.com/published/93e23770-d891-4a7f-92f7-d2d19b6125d2/550bf124-afe9-4ae2-8793-e5ef534c77e0'),
    outra('Dotz: regulamento da campanha de novembro de 2026', 'https://mkt.dotz.com.br/black-friday-2026regulamento/'),
    outra('ClienteSA: pontos Livelo no caixa com tecnologia da Dotz', 'https://portal.clientesa.com.br/dotz-e-livelo-se-unem-para-ampliar-uso-de-pontos-no-varejo'),
    outra('Esfera: regulamento do programa', 'https://esfera.zendesk.com/hc/pt-br/articles/54971800699283')],
  programas: ['dotz'],
  relacionados: serie(slug, GUIA_CONTA),
};
