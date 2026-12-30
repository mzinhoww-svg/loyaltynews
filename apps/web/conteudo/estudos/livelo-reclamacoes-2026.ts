import { AMAZON_FIM, GOV, GUIA_CREDITO, LIVELO_PLANOS, LIVELO_VOZ, METODO, PERIODO, PREMIO_RA, RA, outra, serie } from '../reclamacoes';
import { LIVELO_CLUBE_REGULAMENTO, LIVELO_REGULAMENTO, LIVELO_REGULAMENTO_ANTERIOR } from '../fontes';
import type { Estudo } from '../tipos';

const slug = 'livelo-reclamacoes-2026';
export const estudo: Estudo = {
  slug,
  titulo: 'Livelo: como a solução das reclamações subiu de 66% para 84%',
  tituloBusca: 'Livelo: reclamações, solução e o que mudou em 2026',
  descricao: 'A Livelo recebeu 24.390 reclamações em 12 meses e resolveu 84,4% das avaliadas. Veja do que o cliente se queixa, o que a empresa fez e o que falta.',
  destaque: { numero: '+18 pontos', texto: 'foi quanto subiu a solução das reclamações da Livelo desde 2024, de 66,4% para 84,4%.' },
  publicarEm: '2027-01-19',
  resposta: 'A Livelo é o programa com mais reclamações do grupo que acompanhamos e também o que mais melhorou. Foram 24.390 queixas em 12 meses, com 84,4% de solução entre as avaliadas. Em 2024 eram 66,4%. O que ainda falta resolver nasce no parceiro: a loja que demora a confirmar a compra e o pedido que não chega.',
  corpo: `
## A virada em três anos

[[dado:rec-livelo-solucao]]

A curva não parou. De junho a novembro de 2026, a solução chegou a 87,4%, e a nota dada pelo consumidor foi 7,4. Em dezembro, a [Livelo](/programas/livelo) venceu a categoria de pontos e fidelidade para grandes operações do Prêmio Reclame Aqui.

Ela conseguiu isso com mais trabalho, e não com menos. Foram 19.641 queixas em 2024 e 24.390 nos últimos 12 meses, alta de 24%.

O ponto fraco é o tempo. A resposta leva em média 14 dias, mais que o triplo da Smiles. No semestre mais recente caiu para pouco mais de 13.

## O que a empresa mudou por dentro

Em junho, a Livelo contou como organiza a voz do cliente. Cada equipe de produto tem um representante, e uma ferramenta separa os problemas em tempo real para mostrar onde há um padrão. O atendente também recebe apoio digital durante a conversa.

Em julho veio a público um projeto de monitoramento que acompanha mais de 600 ofertas ao mesmo tempo. A ideia é perceber a falha antes do cliente.

Não dá para provar que uma coisa causou a outra. Mas a ordem faz sentido. A tecnologia entrou primeiro para descobrir de onde vêm os problemas, e só depois para conversar com quem reclama. Quando a causa some, o atendimento encolhe sozinho.

## Do que o cliente ainda se queixa

[[dado:rec-livelo-motivos]]

No canal do governo, 36% das queixas são de oferta não cumprida, e quase 800 são de produto que não chegou ou atrasou. No Reclame Aqui, o principal problema é o de pontos não creditados, com 16,7%. Nas redes, os dois temas mais comuns foram os mesmos.

A explicação está no tamanho da rede. São mais de 600 parceiros, e cada um tem o seu prazo e o seu jeito de avisar a compra. A tabela publicada pela empresa fala em 60 dias para a maioria deles, 5 dias úteis para o Bradesco e 10 para o Banco do Brasil. Quem compra em um grande site de vendas pode esperar dois meses para saber se deu certo.

Há também uma dúvida de regra. O regulamento em vigor desde 8 de outubro não traz data limite para reclamar pontos não creditados. Outra página, ainda no ar quando lemos, fala em 30 dias depois do prazo. Trate os 30 dias como regra. O passo a passo está no guia de [pontos que não caíram](/guias/pontos-nao-creditados).

## O clube ficou mais curto

Em outubro, o Clube Livelo passou a ter três planos: Essencial, com 1.000 pontos por R$ 49,90, Especial, com 5.000, e Premium, com 20.000 por R$ 868,42. Quatro opções deixaram de ser vendidas. Antes, a entrada custava R$ 44,90, e o plano de topo, R$ 799,90.

Para sair, o regulamento manda ligar para a central. O plano mensal não tem multa se o pedido for feito 48 horas antes da cobrança. O anual tem multa de dois doze avos do valor. E há uma regra pouco conhecida: quem cancela fica 365 dias fora das promoções de adesão.

Essa trava protege a empresa de quem entra e sai atrás de bônus. Ela também atinge quem saiu por causa de um erro da própria Livelo. Separar os dois casos custaria pouco.

## Mais parceiros, mais promessa

A Livelo perdeu a Amazon em março e respondeu com novas entradas. Vieram os cartões XP One e Rico, os cartões Ultravioleta e Croma do Nubank, o posto com o Premmia e, em dezembro, o Mercado Livre, com 1 ponto a cada R$ 2.

Os pontos também passaram a valer no caixa de lojas físicas e a pagar passagens direto na Smiles. O Pix com pontos ganhou a opção de copiar e colar. Segundo a empresa, os pagamentos com pontos cresceram 25% no ano até outubro.

O movimento tem lógica. A Livelo faturou R$ 6,5 bilhões em 2025 e diz querer chegar a R$ 11 bilhões em 2030, com mais parceiros e mais compras do dia a dia. São exatamente os dois lugares de onde vêm as queixas de crédito e de entrega.

Há ainda uma novidade em teste. Um agente digital, por enquanto só para convidados, monitora ofertas e pode transferir pontos no lugar do cliente. Como a transferência costuma não ter volta, a regra para desfazer um erro precisa vir antes da abertura para todos.

## O que falta

1. **Um acompanhamento por compra**, com a etapa em que o pedido está e a data limite para os pontos caírem.
2. **Um responsável único** pelo produto trocado por pontos, da compra à troca do item com defeito.
3. **O cancelamento no mesmo lugar da assinatura.** Quem entra pelo site deveria poder sair pelo site.
4. **Resposta pública em menos de uma semana.** É o único número em que a empresa ainda destoa.

Os quatro itens usam informação que a Livelo já tem. O que falta é mostrar ao cliente antes que ele pergunte.
${METODO}`,
  perguntas: [
    { p: 'A Livelo é confiável?', r: 'Pelos dados do Reclame Aqui, ela resolve 84,4% das queixas avaliadas e tem reputação Ótimo. Isso mede o atendimento a quem reclamou, e não substitui a leitura da regra de cada oferta.' },
    { p: 'Quanto tempo os pontos da Livelo demoram para cair?', r: 'A tabela da empresa fala em até 60 dias para a maioria dos parceiros. Bradesco e Banco do Brasil têm prazos menores, de 5 e 10 dias úteis.' },
    { p: 'Como cancelar o Clube Livelo?', r: 'Pela Central de Atendimento, com 48 horas de antecedência da cobrança no plano mensal. O plano anual tem multa.' },
    { p: 'Qual é a principal reclamação contra a Livelo?', r: 'Pontos não creditados, no Reclame Aqui, e oferta não cumprida, no Consumidor.gov.br. As duas costumam envolver um parceiro.' },
  ],
  tabelas: ['rec-livelo-solucao', 'rec-livelo-motivos'],
  periodo: PERIODO,
  fontes: [RA.livelo, GOV.livelo, PREMIO_RA, LIVELO_VOZ, LIVELO_REGULAMENTO, LIVELO_REGULAMENTO_ANTERIOR, LIVELO_CLUBE_REGULAMENTO, LIVELO_PLANOS, AMAZON_FIM,
    outra('Stefanini: projeto de monitoramento com a Livelo', 'https://stefanini.com/pt/newsroom/livelo-e-stefanini-data-analytics-usam-ia-e-observabilidade-para-impulsionar-receita-e-reduzir-custos-em-ate-60'),
    outra('Exame: a Livelo como negócio de R$ 6,5 bilhões', 'https://exame.com/negocios/como-a-livelo-deixou-de-ser-um-programa-de-milhas-para-se-tornar-um-negocio-de-r-65-bilhoes'),
    outra('IT Forum: o agente digital da Livelo', 'https://itforum.com.br/noticias/modo-ia-livelo-um-agente-de-ia-para-cada-cliente'),
    outra('Livelo: pagamentos com pontos cresceram 25%', 'https://www.prnewswire.com/br/comunicados-para-a-imprensa/com-o-fim-do-ano-a-vista-brasileiro-transforma-pontos-em-uma-especie-de-14-salario-e-uso-de-solucoes-de-pagamento-com-pontos-cresce-25-302959419.html')],
  programas: ['livelo'],
  relacionados: serie(slug, GUIA_CREDITO),
};
