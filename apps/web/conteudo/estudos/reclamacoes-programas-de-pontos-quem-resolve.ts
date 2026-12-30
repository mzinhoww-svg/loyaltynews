import { GOV, GUIA_CREDITO, METODO, PERIODO, RA, serie } from '../reclamacoes';
import type { Estudo } from '../tipos';

const slug = 'reclamacoes-programas-de-pontos-quem-resolve';
export const estudo: Estudo = {
  slug,
  titulo: 'Reclamações em programas de pontos: quem responde e quem resolve',
  tituloBusca: 'Reclamações em programas de pontos: quem resolve mais',
  descricao: 'Lemos 86.412 reclamações contra seis programas de fidelidade. Smiles e Livelo resolvem perto de 85%, o Méliuz 62% e a Dotz metade. Veja os números.',
  destaque: { numero: '84,9%', texto: 'das reclamações avaliadas da Smiles foram resolvidas em 12 meses. Na Dotz, 49,9%.' },
  publicarEm: '2027-01-12',
  resposta: 'Smiles e Livelo são os programas que mais resolvem, segundo quem reclamou: 84,9% e 84,4% de solução em 12 meses. Azul Fidelidade vem com 70,8%, LATAM Pass com 65,8%, Méliuz com 61,7% e Dotz com 49,9%. Quase todos respondem. O que separa um do outro é resolver.',
  corpo: `
## Responder ficou fácil, resolver não

De dezembro de 2025 a novembro de 2026, o Reclame Aqui recebeu 86.412 reclamações contra seis programas de fidelidade. Livelo, Smiles e Méliuz somam 77% delas.

Cinco dos seis responderam a mais de 96% das queixas. Há poucos anos isso seria motivo de prêmio. Hoje é o mínimo. A distância aparece na pergunta seguinte, feita a quem reclamou: o problema foi resolvido?

[[dado:rec-solucao]]

A diferença entre a primeira e a última é de 35 pontos percentuais. São empresas que vendem coisas parecidas, com regras parecidas, para um público que muitas vezes é o mesmo.

## Quem recebe mais queixa não é quem trata pior

[[dado:rec-volume]]

A Livelo recebe em média 67 reclamações por dia. A Smiles, 62. São as duas maiores em volume e as duas melhores em solução. Isso enfraquece a desculpa de que uma empresa grande não consegue cuidar de cada caso.

O volume também engana de outro jeito. A Livelo diz ter mais de 60 milhões de clientes, e o Méliuz, 56,6 milhões de contas. A Smiles fala em mais de 31 milhões. Cada empresa conta cliente de uma forma, em data diferente, e nenhuma informa quantos usaram o programa no ano. Por isso não publicamos uma conta de queixas por mil clientes. Ela pareceria exata e premiaria quem tem mais conta esquecida.

A pergunta que mais importa para um programa de fidelidade é outra: a pessoa voltaria a fazer negócio? Oito em cada dez avaliadores da Livelo e da Smiles dizem que sim. Na Dotz, um em cada três.

## A pressa sozinha não resolve

O Méliuz responde em 2 dias, o menor tempo do grupo, e resolve 61,7%. A Livelo leva 14 dias e resolve 84,4%. Rapidez ajuda quando a primeira resposta já traz a solução. Quando ela só repete a regra, o cliente avalia mal do mesmo jeito.

A Dotz é lenta e resolve pouco: 41,8 dias em média, com uma em cada quatro queixas sem resposta. No semestre mais recente, o tempo caiu para cerca de 24 dias.

## Em dois anos, dois programas trocaram de lugar

[[dado:rec-tres-anos]]

**A Livelo subiu 18 pontos.** Saiu da reputação Regular, em 2024, para Ótimo. No mesmo período, organizou representantes do cliente nas equipes de produto. A coincidência é forte, mas não prova a causa.

**A Dotz caiu 33 pontos.** Foi de Ótimo a Não recomendada. Em 2024, tinha a maior solução do grupo.

**A Azul recebe menos queixas e resolve menos.** Foram 19.152 reclamações em 2024 e 11.557 nos últimos 12 meses, uma queda de 40%. A solução recuou 6,7 pontos. Podem ter sobrado os casos difíceis, ou o atendimento pode ter perdido fôlego. Os dados públicos não permitem separar as duas hipóteses.

**O LATAM Pass caiu nos dois anos.** O perfil próprio só existe desde outubro de 2024, e por isso o primeiro ano dele tem três meses. De junho a novembro de 2026, a solução foi de 62,9%.

## No canal do governo, todos resolvem menos

Quem escreve no Consumidor.gov.br costuma já ter tentado falar com a empresa. A solução é menor para todos os cinco programas que aparecem ali.

[[dado:rec-governo]]

A Smiles recebe mais que o dobro da Livelo nesse canal porque ali entram também casos de voo da GOL, como alteração e cancelamento. Mesmo assim, é a que mais resolve.

O motivo da queixa muda conforme o programa. Na Livelo e na Azul, mais de um terço é oferta não cumprida: o ponto prometido que não veio, o bônus menor que o anunciado, a regra escondida. Na Smiles e na Dotz, o primeiro motivo é a cobrança para alterar ou cancelar um contrato.

## Nas redes, o primeiro problema é entrar

Lemos 191 queixas públicas em redes sociais. O tema mais comum foi o acesso à conta, ao aplicativo ou ao site, com 47. Pontos, milhas ou cashback que não caíram vieram depois, com 40.

Faz sentido que os canais mostrem coisas diferentes. A rede social registra o problema de hoje. Os outros dois registram o que ficou sem solução. Uma equipe que só acompanha a rede enxerga a pane e não enxerga a cobrança do clube.

## O que fazer com esses números

**Se você é cliente**, olhe a solução e o "voltaria a fazer negócio" antes de assinar um clube. Eles dizem mais que a nota geral. Quando precisar reclamar, guarde a captura da oferta, o número do pedido e a data.

**Se você cuida de um programa**, separe três medidas que hoje costumam andar juntas: responder, resolver e não receber a mesma queixa de novo. As duas primeiras são públicas. A terceira só você tem, e é a que mostra se a causa sumiu.

E publique um denominador. Queixas por mil resgates ou por mil transferências diriam em uma linha o que nenhuma tabela pública consegue dizer hoje.
${METODO}`,
  perguntas: [
    { p: 'Qual programa de pontos tem mais reclamações?', r: 'No Reclame Aqui, a Livelo, com 24.390 em 12 meses. Ela também é uma das que mais resolvem: 84,4% das avaliadas. O volume não considera o tamanho da base de clientes.' },
    { p: 'Qual programa resolve mais?', r: 'A Smiles, com 84,9% no Reclame Aqui e 72,3% no Consumidor.gov.br. A Livelo fica quase empatada no primeiro canal.' },
    { p: 'Por que a Esfera não aparece na tabela?', r: 'Porque não encontramos perfil próprio dela no Reclame Aqui nem página na compilação do Consumidor.gov.br. As queixas ficam misturadas às do Banco Santander.' },
    { p: 'Responder rápido melhora a avaliação?', r: 'Nem sempre. O Méliuz responde em 2 dias e resolve 61,7%. A Livelo leva 14 dias e resolve 84,4%.' },
  ],
  tabelas: ['rec-solucao', 'rec-volume', 'rec-tres-anos', 'rec-governo'],
  periodo: PERIODO,
  fontes: [...Object.values(RA), ...Object.values(GOV)],
  programas: ['livelo', 'smiles', 'meliuz', 'azul-fidelidade', 'latam-pass', 'dotz'],
  relacionados: serie(slug, GUIA_CREDITO),
};
