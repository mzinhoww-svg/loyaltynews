import { CAMARA_CANCELAMENTO, DECRETO_SAC, GOV, GUIA_CREDITO, METODO, TJMG_AZUL, outra, serie } from '../reclamacoes';
import { BASE_CAMPANHAS, CDC, PL_3083, STJ_HERANCA, STJ_PENHORA } from '../fontes';
import type { Estudo } from '../tipos';

const slug = 'ofertas-relampago-justica-e-sac-na-fidelidade';
export const estudo: Estudo = {
  slug,
  titulo: 'Oferta de um dia, Justiça e novo SAC: o que pressiona os programas de fidelidade',
  tituloBusca: 'Ofertas relâmpago, Justiça e novo SAC na fidelidade',
  descricao: 'Na Livelo, 61% das ofertas duram um dia ou menos. Veja como a oferta curta vira reclamação e o que a Justiça e o novo decreto do SAC já mudaram.',
  destaque: { numero: '61%', texto: 'das ofertas da Livelo com data de fim conhecida duraram um dia ou menos em 12 meses.' },
  publicarEm: '2027-02-16',
  resposta: 'Duas forças empurram a reclamação antes de ela chegar ao atendimento. A primeira é o ritmo das campanhas: na Livelo, 61% das ofertas duram um dia ou menos, e o cliente decide sem ler a regra. A segunda é a lei. Em 2026, a Justiça tratou pontos como patrimônio e um novo decreto mudou o que as empresas precisam oferecer no SAC.',
  corpo: `
## Ótima para vender, difícil de cumprir

[[dado:rec-um-dia]]

A oferta curta funciona. Ela cria urgência e concentra as vendas. O preço aparece depois. O cliente decide com pressa, não lê o teto nem a lista de exclusões e só descobre o detalhe quando o ponto não cai, semanas mais tarde. A essa altura, a página da campanha já saiu do ar.

Sem captura de tela, a conversa vira a palavra de um contra a do outro.

## A oferta e a queixa, lado a lado

[[dado:rec-oferta-queixa]]

Livelo e Azul são as que mais fazem campanhas e as que têm a maior fatia de queixa por oferta não cumprida no canal do governo. São só cinco programas, e isso não prova uma regra. Mas quem promete mais vezes por semana precisa de mais cuidado com cada promessa.

O setor como um todo prometeu menos em 2026. Foram 1.532 campanhas em 12 meses, contra 1.656 no período anterior. As de pontos por real em lojas encolheram em quatro dos cinco programas. É o tipo de campanha que mais depende do aviso do parceiro.

O Código de Defesa do Consumidor resolve a dúvida a favor de quem comprou. A oferta divulgada faz parte do contrato. Se a empresa se recusa a cumprir, o cliente pode exigir o prometido, aceitar algo equivalente ou desfazer o negócio. São os artigos 30 e 35.

### Cinco cuidados que cabem em qualquer campanha

1. Teto, público e data de crédito na primeira tela, não no rodapé.
2. Página guardada no ar por 180 dias, com o regulamento da época.
3. Confirmação por e-mail com a regra que valia no momento da adesão.
4. Aviso automático no dia em que os pontos deveriam cair, tenham caído ou não.
5. Um número interno por campanha: quantas queixas para cada mil adesões.

A campanha termina à meia-noite. A reclamação dela começa 45 ou 60 dias depois.

## Em 2026, o ponto virou patrimônio

[[dado:rec-justica]]

O fio comum das decisões é o valor. Se o saldo pode ser penhorado e herdado, fica mais difícil dizer que ele é um brinde que a empresa cancela quando quer.

A decisão de Goiás é a menos conhecida e talvez a de maior alcance no dia a dia. Transferir pontos para a companhia aérea é um dos atos mais comuns do setor e sempre foi tratado como sem volta. A turma recursal entendeu que o prazo de sete dias para desistir de compras pela internet também vale ali, e que a dificuldade de desfazer com o parceiro é risco da empresa. Milhas já usadas são descontadas. Não ligamos a página do processo porque ela expõe o nome de quem entrou com a ação.

Nenhuma dessas decisões acaba com as regras dos programas, e as de tribunal estadual e turma recursal não obrigam outros juízes. Elas mudam quem precisa se explicar. O cliente informado já chega citando.

Uma saída própria custaria menos que a próxima condenação. Um prazo de desistência de 24 horas para transferências, oferecido por vontade da empresa, evitaria boa parte da briga.

## O novo SAC já vale

O Decreto 13.135 está em vigor desde 2 de novembro de 2026. Vale para empresas de setores regulados pelo governo federal, conforme critério de cada agência, e para quem presta serviço financeiro, de pagamento ou de crédito por meio digital. O texto não menciona programas de pontos, e o enquadramento de cada um depende de análise jurídica.

[[dado:rec-sac]]

Um detalhe costuma ser mal lido. Em novembro, a Secretaria Nacional do Consumidor recomendou que os Procons passassem 90 dias dando prioridade a orientar as empresas. Isso terminou no começo de fevereiro. Nunca foi carência: a regra já valia, e o cliente já podia reclamar.

O robô pode ficar. O decreto aceita atendimento automático na triagem e até na solução. O que ele proíbe é que o robô impeça o caminho até uma pessoa.

## O que ainda está no Congresso

Dois projetos aprovados na Câmara estavam no Senado quando fechamos esta leitura, em 30 de dezembro. Nenhum estava em vigor.

- **PL 3083/2026.** A empresa só pode restringir a venda de pontos se oferecer um meio oficial de trocá-los por dinheiro. Sem essa opção, não pode bloquear conta, limitar beneficiários nem exigir reconhecimento facial no resgate. As empresas dizem que isso abre caminho para golpes. Os dois lados têm razão em parte.
- **Cancelamento simplificado.** O pedido de cancelar um contrato com renovação automática tem efeito na hora e suspende as cobranças futuras.

Mesmo que nada seja votado em 2027, os dois textos servem de lista. Eles descrevem, quase item por item, as queixas que lemos.

## O que fazer agora

**Cliente:** antes de aderir a uma oferta de um dia, faça três capturas: a página, a regra e a confirmação. Leva um minuto e decide o caso.

**Empresa:** não espere a lei. Mudar o botão de cancelar e guardar a página da campanha são decisões de semanas, não de um projeto de um ano.
${METODO}
As campanhas vêm da base da Loyalty News, que reúne o noticiado por três veículos especializados, de 17 de dezembro de 2025 a 16 de dezembro de 2026. Dotz e Méliuz não têm cobertura nela. Este texto é jornalístico e não substitui orientação jurídica.
`,
  perguntas: [
    { p: 'A empresa é obrigada a cumprir a oferta de pontos?', r: 'Sim. Pelos artigos 30 e 35 do Código de Defesa do Consumidor, a oferta divulgada integra o contrato. Guarde a captura da página com a regra.' },
    { p: 'Posso desistir de uma transferência de pontos?', r: 'Os programas dizem que não. Uma turma recursal de Goiás decidiu, em outubro de 2026, que o prazo de 7 dias vale para quem transferiu pela internet. A decisão não obriga outros juízes.' },
    { p: 'O novo decreto do SAC vale para programas de pontos?', r: 'O texto não os menciona. Ele alcança setores regulados e serviços financeiros digitais. O enquadramento de cada programa depende de análise jurídica.' },
    { p: 'Quanto tempo o SAC tem para responder?', r: 'Até 7 dias corridos, pelo decreto em vigor desde novembro de 2026. Cobrança indevida deve ser suspensa na hora e resolvida em 48 horas.' },
  ],
  tabelas: ['rec-um-dia', 'rec-oferta-queixa', 'rec-justica', 'rec-sac'],
  periodo: { de: '2025-12-17', ate: '2026-12-16' },
  fontes: [...BASE_CAMPANHAS, ...Object.values(GOV), CDC, STJ_PENHORA, STJ_HERANCA, TJMG_AZUL, DECRETO_SAC, PL_3083, CAMARA_CANCELAMENTO,
    outra('Ministério da Justiça: o que muda com o novo decreto do SAC', 'https://www.gov.br/mj/pt-br/assuntos/noticias/novo-decreto-do-sac-amplia-protecao-ao-consumidor-e-estabelece-regras-de-atendimento'),
    outra('Senacon: Nota Técnica 43/2026, com a orientação aos Procons', 'https://www.gov.br/mj/pt-br/assuntos/seus-direitos/consumidor/defesadoconsumidor/Biblioteca/notas-juridicas-upload/dpdc/nota-tecnica-no-43_2026_gab-dpdc_dpdc_senacon_mj.pdf')],
  programas: ['livelo', 'azul-fidelidade', 'smiles', 'latam-pass'],
  relacionados: serie(slug, GUIA_CREDITO),
};
