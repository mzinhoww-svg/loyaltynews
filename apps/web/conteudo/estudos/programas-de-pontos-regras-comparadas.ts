import { CAMARA_CANCELAMENTO, CLUBE_LATAM, ESFERA_ASSISTENTE, GUIA_CLUBE, GUIA_CREDITO, LATAM_DADOS, MELIUZ_NOTA, MELIUZ_PRAZOS, METODO, outra, serie } from '../reclamacoes';
import { CDC, CLUBE_SMILES, DOTZ_REGULAMENTO, LIVELO_CLUBE_REGULAMENTO, LIVELO_REGULAMENTO, LIVELO_REGULAMENTO_ANTERIOR } from '../fontes';
import type { Estudo } from '../tipos';

const slug = 'programas-de-pontos-regras-comparadas';
export const estudo: Estudo = {
  slug,
  titulo: 'Os mesmos problemas, sete respostas: prazo, multa e fim de conta em cada programa',
  tituloBusca: 'Programas de pontos: prazo de crédito, multa e conta',
  descricao: 'Compare Livelo, Smiles, LATAM Pass, Azul, Esfera, Dotz e Méliuz no que mais gera queixa: prazo para o ponto cair, multa do clube e encerramento de conta.',
  destaque: { numero: '72 h a 90 dias', texto: 'é a distância entre o prazo mais curto e o mais longo para o ponto ou o cashback cair.' },
  publicarEm: '2027-02-12',
  resposta: 'Os sete programas recebem as mesmas queixas e respondem de jeitos muito diferentes. O ponto pode cair em 72 horas ou em 90 dias. Sair do clube anual pode custar duas ou seis mensalidades. E uma conta pode ser encerrada com 90 dias de aviso ou sem prazo. Nenhum programa tem resposta completa para tudo o que o cliente reclama.',
  corpo: `
## Ponto que não cai

[[dado:rec-prazos]]

O crédito do voo é rápido porque a companhia sabe quem embarcou. O da loja é lento porque o programa espera o fim do prazo de devolução e o aviso do parceiro. O cliente não vê essa diferença. Para ele, a promessa veio da mesma marca.

O ponto mais fraco é a prova. Se o clique não foi registrado, quem comprou não tem como mostrar que passou pelo link. Guarde a captura da oferta, o número do pedido e a nota. O guia de [pontos que não caíram](/guias/pontos-nao-creditados) traz o passo a passo.

O que separaria o atraso normal do erro é simples: mostrar no extrato, no mesmo dia, que a compra foi vista, com uma data prevista. Nenhum dos sete divulga fazer isso para toda compra.

## Sair do clube

[[dado:rec-saida]]

O clube deixou de ser um acessório. Para vários programas, é a receita mais previsível. Isso explica o cuidado com a saída e também a tentação de complicá-la.

Quem já se mexeu: o LATAM Pass aceita o pedido no site, e a Esfera, no assistente virtual. A Smiles cita um canal próprio no site, mas as queixas mostram que muita gente não chega ao fim. A Livelo ainda manda ligar.

Em 2026, a Câmara aprovou uma proposta de cancelamento simplificado de assinaturas. Ela está no Senado e não vale ainda. Se virar lei, na nossa leitura, o clube de pontos entra na regra geral: sair tem de ser tão fácil quanto entrar. Quem consegue sair sem briga pode voltar no próximo bônus. Quem é impedido contesta no cartão e não volta.

## Entrar na própria conta

A segurança subiu, e a porta ficou estreita para o dono. De 191 queixas públicas que lemos, 47 eram de acesso, o tema mais comum.

O LATAM Pass pede o rosto em resgates no Brasil. A Smiles usa um código em duas etapas e pode pedir o rosto. O problema aparece quando a verificação falha. No banco, há agência, gerente e central. No programa de pontos, costuma haver um robô e um prazo de 48 a 72 horas.

O risco é real, e as companhias têm motivo para se proteger. Um desenho que protege sem barrar teria quatro peças:

- dois caminhos de verificação para todo mundo, como rosto ou outro aparelho já conhecido;
- fila rápida para quem viaja em até 72 horas;
- aviso no canal antigo sempre que o e-mail ou o telefone mudar;
- limite de resgate nas primeiras 24 horas depois da troca de senha, no lugar do bloqueio total.

## Perder a conta

[[dado:rec-encerramento]]

Durante anos, os programas trataram ponto como cortesia. O argumento perdeu força em 2026, quando o STJ reconheceu valor econômico em casos de penhora e de herança.

Isso não torna ilegal encerrar uma conta. Torna difícil defender o encerramento sem motivo escrito, sem aviso e sem prazo. Um padrão razoável teria aviso por dois canais, motivo em uma frase, pelo menos 60 dias para usar o saldo e alguém a quem recorrer.

## Quando o parceiro falha

A Amazon encerrou o acúmulo em três programas no mesmo dia. A Casas Bahia pediu recuperação judicial, e o Méliuz reverteu R$ 3,8 milhões de cashback previsto. Shopee e AliExpress são citadas em relatos de pontos que não caem.

Em todos esses casos, a marca que apanha é a do programa. O Código de Defesa do Consumidor é direto: quem participa da venda responde junto. Quem trocou pontos por uma geladeira comprou, mesmo sem pagar em dinheiro. O programa que manda o cliente ao vendedor ganha tempo, não razão.

Para quem negocia parceria, cinco cláusulas evitam a maior parte da fila:

1. Aviso de compra em até 24 horas, com o número do pedido.
2. Prazo máximo para confirmar ou negar, com multa por atraso.
3. Reserva em dinheiro para pagar pontos se o parceiro quebrar ou sair.
4. Aviso de 60 dias antes de encerrar, com regra para compras em andamento.
5. Relatório mensal de queixas por mil pedidos.

## O padrão das respostas

Olhamos sete problemas em sete empresas. A resposta mais comum é a "em parte". A empresa publica uma página de ajuda, cria um botão ou dá um bônus, e a regra que gerou a queixa continua igual. Isso baixa a temperatura sem baixar o volume.

As respostas completas têm algo em comum. A Smiles tem um pedido de crédito de voo no site com prazo claro. A Azul aumentou as promoções de resgate, que era o que se pedia. A Esfera pôs o cancelamento no assistente. Nos dois casos de atendimento, o cliente faz sozinho o que antes precisava pedir.

Os vazios mais caros estão em três temas: parceiro que falha, saída do clube e perda da conta. Doem mais porque envolvem dinheiro já pago. E são os que mais chegam ao governo e à Justiça.

Uma boa pergunta para a próxima reunião: das cinco queixas mais comuns do seu programa, quantas o cliente consegue resolver sem falar com ninguém?
${METODO}
Os prazos e multas foram lidos nas páginas oficiais e regulamentos em 29 e 30 de dezembro de 2026. Se a oferta trouxer outro prazo, vale o da oferta.
`,
  perguntas: [
    { p: 'Qual programa credita os pontos mais rápido?', r: 'Nos voos, Smiles e Azul falam em até 72 horas, e o LATAM Pass, em 1 a 4 dias. Em lojas, os prazos vão de 45 a 90 dias.' },
    { p: 'Qual clube tem a multa mais leve?', r: 'Entre os que comparamos, o LATAM Pass cobra 10% das mensalidades que faltam para completar 90 dias. Os planos mensais de Livelo, Smiles e Azul saem sem multa.' },
    { p: 'O programa pode encerrar a minha conta?', r: 'Pode, nas hipóteses do regulamento. Livelo e Esfera preveem aviso de 90 dias em alguns casos. Peça o motivo por escrito e use o saldo antes do prazo.' },
    { p: 'Quem responde pelo produto trocado por pontos?', r: 'Pelo Código de Defesa do Consumidor, o vendedor e quem participa da venda respondem juntos. O programa não pode apenas mandar você ao vendedor.' },
  ],
  tabelas: ['rec-prazos', 'rec-saida', 'rec-encerramento'],
  periodo: { de: '2025-12-01', ate: '2026-12-30' },
  fontes: [LIVELO_REGULAMENTO, LIVELO_REGULAMENTO_ANTERIOR, LIVELO_CLUBE_REGULAMENTO, CLUBE_SMILES, CLUBE_LATAM, DOTZ_REGULAMENTO, MELIUZ_PRAZOS, MELIUZ_NOTA, ESFERA_ASSISTENTE, CDC, CAMARA_CANCELAMENTO, LATAM_DADOS,
    outra('Smiles: milhas de voos', 'https://www.smiles.com.br/portal/milhas-voos'),
    outra('LATAM: crédito de pontos', 'https://www.latamairlines.com/br/pt/central-ajuda/perguntas/latam-pass/pontos/credito-pontos'),
    outra('Azul: regulamento do clube', 'https://www.voeazul.com.br/br/pt/programa-fidelidade/regulamento-clube'),
    outra('Azul: acúmulo de pontos em voos', 'https://www.voeazul.com.br/br/pt/programa-fidelidade/acumulo-de-pontos/aereo'),
    outra('Esfera: regulamento do programa', 'https://esfera.zendesk.com/hc/pt-br/articles/54971800699283')],
  programas: ['livelo', 'smiles', 'latam-pass', 'azul-fidelidade', 'esfera', 'dotz', 'meliuz'],
  relacionados: serie(slug, GUIA_CLUBE, GUIA_CREDITO),
};
