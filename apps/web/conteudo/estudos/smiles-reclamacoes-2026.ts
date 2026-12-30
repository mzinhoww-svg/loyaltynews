import { GOL_DADOS, GOV, GUIA_CLUBE, METODO, PERIODO, RA, SMILES_2027, outra, serie } from '../reclamacoes';
import { CLUBE_SMILES, STJ_HERANCA } from '../fontes';
import type { Estudo } from '../tipos';

const slug = 'smiles-reclamacoes-2026';
export const estudo: Estudo = {
  slug,
  titulo: 'Smiles: a melhor solução do setor e a maior fila de cancelamento',
  tituloBusca: 'Smiles: reclamações, clube e o que muda em 2027',
  descricao: 'A Smiles resolve 84,9% das reclamações, a maior taxa do grupo. Mas contrato e cancelamento somam mais de 3.500 queixas no canal do governo em 12 meses.',
  destaque: { numero: '22%', texto: 'das queixas contra a Smiles no Consumidor.gov.br são de alterar ou cancelar contrato.' },
  publicarEm: '2027-01-21',
  resposta: 'A Smiles tem a maior solução entre os seis programas com perfil no Reclame Aqui: 84,9% em 12 meses, com resposta em 4,4 dias. O problema que volta todo mês é o clube. No Consumidor.gov.br, 22% das queixas são de alterar ou cancelar contrato, mais de 3.500 casos. O segundo nó é o acesso à conta.',
  corpo: `
## O atendimento mais estável do grupo

[[dado:rec-smiles-solucao]]

A [Smiles](/programas/smiles) recebeu 22.731 reclamações em 12 meses, um volume parecido com o de 2024 e o de 2025. A solução ficou acima de 82% em todos os períodos. Nenhum outro programa do grupo manteve esse padrão por tanto tempo.

No canal do governo, ela também é a que mais resolve entre os cinco com dados, com 72,3%. E é a que mais recebe: 15.791 queixas. Parte disso vem da GOL, porque ali entram casos de voo, como cancelamento e alteração.

## O mesmo problema chega todo mês

[[dado:rec-smiles-motivos]]

Some a cobrança para alterar ou cancelar com o pedido de alteração ou cancelamento. São 3.518 casos em 12 meses, cerca de 290 por mês. No histórico do Reclame Aqui, os rótulos "cancelamento" e "não consigo cancelar" somam quase 31 mil.

O motivo está na regra. O plano mensal sai sem multa. O anual exige 6 meses de permanência, ou 10 no plano de 20 mil milhas, e cobra as parcelas que faltam. Ele também se renova sozinho.

Quem assina durante uma promoção com muitas milhas de bônus costuma olhar para o bônus. A permanência só vira assunto na hora de sair. O guia de [como cancelar o clube](/guias/como-cancelar-clube-de-pontos) mostra o que conferir antes.

Há até contradição no texto. No regulamento da promoção do clube de 26 de outubro, um item promete o último bônus no 11º mês e outro, no 12º. Quem reclamar em qualquer um dos dois terá um argumento.

## A porta ficou mais estreita

Desde maio de 2025, GOL e Smiles usam a mesma senha, com verificação em duas etapas. Faz sentido: o roubo de contas para levar milhas é um problema real.

O efeito colateral aparece nas redes. Dos 46 relatos sobre a Smiles que lemos, 11 eram de acesso. Código que chega vencido, trava depois de várias tentativas, pedido de reconhecimento facial em um computador sem câmera.

Nas respostas públicas, a saída mais comum é a mesma. A empresa desliga por um tempo a segunda etapa para a pessoa atualizar o cadastro, com prazo de 48 a 72 horas. Para quem viaja amanhã, é tarde.

## Um ano de benefícios para quem voa muito

- **Março:** hotéis no aplicativo, com 1,5 milhão de opções, e pagamento de passagens com pontos Livelo, sem transferência.
- **Junho:** novo acúmulo em voos internacionais, por dólar gasto. Quem compra tarifa barata junta menos.
- **Julho:** upgrade por créditos, com regra diferente para cada categoria.
- **Dezembro:** categoria vitalícia para quem acumulou 750 mil ou 1 milhão de milhas qualificáveis. Cerca de 700 pessoas entram, segundo a cobertura especializada. No fim do mês, compras no site da Magalu passaram a render 1 milha por real.

Os benefícios mais fortes são para poucos. As queixas mais comuns são de quem assina o plano de entrada. São dois públicos, e o segundo é o que lota o canal do governo.

## O que muda em 5 de abril

A tarifa especial sobe de 35 mil para 45 mil milhas para Diamante e Magno, e de 50 mil para 55 mil para Ouro.

A outra mudança é mais silenciosa. As milhas de bônus de Prata e Ouro e o saldo excedente da categoria deixam de ser automáticos. O cliente terá de ativar na conta. Para o excedente, o prazo vai até 31 de dezembro. Quem esquecer perde. É uma reclamação com data marcada, e a empresa ainda pode evitá-la com um aviso na tela inicial.

Pelo lado bom, o pacote foi anunciado com quase quatro meses de antecedência. Foi um dos avisos mais longos que vimos no ano.

## A cláusula que ficou para trás

Em 1º de dezembro, o STJ manteve decisão que permite aos herdeiros receber milhas, em um caso da GOL. O colegiado considerou abusiva a regra que apagava o saldo.

O regulamento da Smiles que lemos em 30 de dezembro ainda cancela o saldo quando o titular morre, no item 5.6. A versão já publicada para abril de 2027 repete a regra. A decisão vale para aquele processo, mas serve de orientação para os próximos.

## Dados expostos

Em 10 de dezembro, a GOL identificou acesso indevido a nome, CPF, contato e dados de reserva de clientes. Disse que não há sinal de senha ou cartão expostos e que as contas não foram invadidas. O risco para o cliente é o golpe com informação verdadeira. Se alguém ligar citando a sua viagem, desligue e procure a empresa pelo canal oficial.

## O que falta

1. **Mostrar o custo de sair antes da assinatura**, em reais, e avisar 30 dias antes da renovação do plano anual.
2. **Outro meio de verificação na hora**, para quem tem viagem marcada.
3. **Um protocolo só para GOL e Smiles.** Há relatos de cliente repassado de uma para a outra.
4. **Atendimento digital de dia inteiro para todos.** Hoje, o WhatsApp de 24 horas é de Diamante e Magno, e o telefone é um 0300, com custo de ligação.

A Smiles atende bem o que chega. O próximo passo é fazer chegar menos.
${METODO}`,
  perguntas: [
    { p: 'Como cancelar o Clube Smiles?', r: 'O regulamento cita um canal próprio no site. O plano mensal sai sem multa. O anual exige 6 meses de permanência, ou 10 no plano de 20 mil milhas, e cobra as parcelas que faltam.' },
    { p: 'O que muda na Smiles em abril de 2027?', r: 'A tarifa especial fica mais cara, e o bônus de categoria e o saldo excedente passam a exigir ativação na conta a partir de 5 de abril.' },
    { p: 'A Smiles resolve as reclamações?', r: 'Entre as avaliadas no Reclame Aqui em 12 meses, 84,9% foram resolvidas, a maior taxa entre os seis programas com perfil próprio.' },
    { p: 'As milhas da Smiles passam para os herdeiros?', r: 'O regulamento diz que não, mas o STJ considerou abusiva uma regra assim em dezembro de 2026, em um caso da GOL. Vale pedir por escrito e procurar orientação jurídica.' },
  ],
  tabelas: ['rec-smiles-solucao', 'rec-smiles-motivos'],
  periodo: PERIODO,
  fontes: [RA.smiles, GOV.smiles, CLUBE_SMILES, SMILES_2027, GOL_DADOS, STJ_HERANCA,
    outra('Smiles: regulamento da promoção do clube de 26 de outubro de 2026', 'https://www.smiles.com.br/portal/campanha/clubesmiles/assineja/bau-20261026'),
    outra('Smiles: regulamento em vigor', 'https://www.smiles.com.br/portal/regulamento-do-programa-smiles-1706'),
    outra('Smiles: regulamento que vale a partir de 5 de abril de 2027', 'https://www.smiles.com.br/portal/regulamento-do-programa-smiles-050427'),
    outra('Smiles: acesso único com a GOL', 'https://www.smiles.com.br/acesso-unico'),
    outra('Passageiro de Primeira: mudança no acúmulo em voos internacionais', 'https://passageirodeprimeira.com/smiles-muda-acumulo-de-milhas-em-voos-internacionais/'),
    outra('GOL: hotéis no aplicativo da Smiles', 'https://www.voegol.com.br/w/sobre-a-gol/imprensa/com-15-milhao-de-hoteis-smiles-lanca-funcionalidade-que-permite-reserva-diretamente-no-aplicativo'),
    outra('Passageiro de Primeira: milhas Smiles na Magalu', 'https://passageirodeprimeira.com/smiles-agora-oferece-milhas-em-compras-na-magalu-fora-do-shopping-smiles/')],
  programas: ['smiles'],
  relacionados: serie(slug, GUIA_CLUBE),
};
