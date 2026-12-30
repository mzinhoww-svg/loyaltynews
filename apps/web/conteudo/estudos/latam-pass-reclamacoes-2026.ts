import { CLUBE_LATAM, CLUBE_LATAM_MIGRACAO, GOV, GUIA_CONTA, LATAM_DADOS, LATAM_PANE, METODO, PERIODO, RA, TABELA_LATAM, outra, serie } from '../reclamacoes';
import type { Estudo } from '../tipos';

const slug = 'latam-pass-reclamacoes-2026';
export const estudo: Estudo = {
  slug,
  titulo: 'LATAM Pass: o ano em que quase tudo mudou, e a solução caiu',
  tituloBusca: 'LATAM Pass: reclamações, clube novo e pane em 2026',
  descricao: 'Clube refeito, tabela reajustada duas vezes, biometria, dados expostos e pane: o ano do LATAM Pass e como ficaram as reclamações, com 65,8% de solução.',
  destaque: { numero: '+57%', texto: 'foi quanto as queixas de dezembro no LATAM Pass passaram da média mensal de junho a novembro.' },
  publicarEm: '2027-01-26',
  resposta: 'O LATAM Pass recebe menos reclamações que Smiles e Azul, 4.698 em 12 meses, mas a solução caiu de 69,5% para 65,8% e fechou o último semestre em 62,9%. Em 2026 o programa mexeu no clube, na tabela de resgate, nos cartões e na segurança. Em dezembro, mês da pane do site e do aplicativo, foram 587 queixas, 57% acima da média.',
  corpo: `
## Pouco volume, solução em queda

[[dado:rec-latam-solucao]]

O perfil próprio do [LATAM Pass](/programas/latam-pass) no Reclame Aqui existe desde outubro de 2024. Antes, as queixas iam para o da companhia. Por isso o primeiro ano da série tem só três meses.

Em 2025 foram 7.479 reclamações. Nos 12 meses mais recentes, 4.698, o menor volume entre os três programas de companhias aéreas. A solução andou para o outro lado.

Pouco volume com solução em queda é um alerta melhor do que muito volume com solução em alta. É a hora em que ainda dá para corrigir barato.

## A queixa daqui é diferente

[[dado:rec-latam-motivos]]

Nos outros programas, o problema mais comum costuma ser o ponto que não caiu. No LATAM Pass, é o benefício que não veio como prometido, com 19,8% dos casos no Reclame Aqui. Combina com um programa que mudou categorias, cartões e clube no mesmo ano.

## Doze meses de mudança

- **Janeiro:** fim do bônus automático de 50% em pontos qualificáveis nas tarifas Premium e Full. Reconhecimento facial para resgatar passagens no Brasil.
- **Fevereiro:** o bônus dos cartões Itaú para assinantes do clube cai de 70% para 50%.
- **Março:** primeiro reajuste da tabela fixa de companhias parceiras. Fim do acúmulo na Amazon.
- **Setembro:** novo clube, com os planos Start, Plus, Pro e Max.
- **Setembro e outubro:** cartões Nubank Ultravioleta e Croma passam a transferir pontos.
- **Novembro:** segundo reajuste da tabela de parceiras, de até 20%.
- **Dezembro:** pontos do programa de hotéis Hilton Honors passam a virar milhas. Assinantes antigos são avisados do fim dos planos.

Na nossa lista, foi o programa que mais mexeu em regras. Também foi o único em que achamos consulta ao cliente antes da mudança: uma pesquisa em março e um teste com 20 mil pessoas em setembro. O que faltou foi folga entre uma novidade e outra.

## O clube: o que o assinante antigo precisa decidir

[[dado:rec-latam-clube]]

Quem assina um plano antigo recebeu o aviso em 14 de dezembro. O plano acaba em 90 dias, o que leva a meados de março. Quem migra mantém o preço por 12 meses. Quem não faz nada é cancelado.

A dúvida mais delicada é a categoria. Segundo a cobertura especializada, a Gold do clube é mantida por 12 meses para quem migra. Depois, no plano Plus, passa a exigir 12 mil pontos qualificáveis por ano. Se você usa a categoria para marcar assento ou despachar mala, leia essa parte antes de clicar.

A saída ficou mais simples. O pedido é feito no site. Quem sai antes de 90 dias paga 10% das mensalidades que faltam para completar esse período. É uma das regras mais leves entre os clubes que comparamos. O regulamento, porém, ainda cita um sexto ciclo de pagamento em outro trecho. É uma contradição que a empresa deveria corrigir.

## Três dias sem site

Em 15 de dezembro, site e aplicativo falharam no Brasil, no Chile, na Colômbia e no Peru. Não dava para comprar, resgatar nem usar os serviços do programa. A empresa disse que os voos seguiam normais e, no dia 18, anunciou que tudo tinha voltado, com contas e milhas protegidas. O presidente do programa assinou o pedido de desculpas.

Os 30 dias até 30 de dezembro somaram 587 queixas, contra uma média de 373 por mês de junho a novembro. O dado não separa quantas são da pane.

Duas perguntas seguem sem resposta pública: qual foi a causa e o que acontece com a oferta ou a milha que venceu naquela semana. Se foi o seu caso, peça a revisão por escrito e guarde o protocolo.

## Os dados de julho

Em 29 de julho, a empresa identificou uma falha que permitiu a terceiros consultar dados de parte dos clientes: contato, endereço, saldo de milhas e parte do número do cartão. O comunicado público saiu em 19 de agosto. Ela disse que senha, código e número completo do cartão não vazaram, e que corrigiu o sistema e avisou os afetados e a autoridade de proteção de dados.

Quem tem essas informações consegue parecer um atendente de verdade. O guia sobre [conta bloqueada e pedidos falsos](/guias/conta-bloqueada-programa-de-pontos) mostra como separar um do outro. Não há indicação pública de ligação entre a falha de julho e a pane de dezembro.

## O teto que começou em janeiro

Desde 1º de janeiro, hotel, carro, seguro e outros serviços vendidos pela LATAM rendem no máximo 50 mil pontos qualificáveis por ano, em até 50 reservas. A regra alcança compras feitas desde 1º de outubro de 2026. Se a sua conta para subir de categoria dependia de hotel, refaça.

## O que falta

1. **Uma página única sobre a pane e a migração do clube**, com prazo estendido para quem foi prejudicado.
2. **Uma tela que compare a categoria de hoje com a de daqui a um ano**, para cada plano.
3. **Uma saída para quem não passa na verificação facial**: outro documento, outro aparelho ou uma pessoa.
4. **Mais prazo na tabela de resgate.** O clube promete 90 dias antes de mudar o preço. A tabela de novembro mudou 19 dias depois da primeira notícia que localizamos.
${METODO}`,
  perguntas: [
    { p: 'O que acontece se eu não migrar do Clube LATAM Pass antigo?', r: 'O plano é cancelado ao fim dos 90 dias contados do aviso de dezembro de 2026, em meados de março de 2027.' },
    { p: 'O LATAM Pass vai compensar quem foi afetado pela pane?', r: 'Até 30 de dezembro de 2026, não havia anúncio de compensação geral. Quem perdeu uma oferta ou milhas deve abrir um pedido com data e capturas de tela.' },
    { p: 'Quanto custa o novo clube?', r: 'Na tabela lida em dezembro: Start, R$ 40,80; Plus, R$ 90,80; Pro, R$ 187,80; Max, R$ 356,80 por mês.' },
    { p: 'O LATAM Pass exige biometria?', r: 'Sim, em resgates de passagem no Brasil desde 26 de janeiro de 2026. Quem está no computador pode fazer pelo celular, lendo um código na tela.' },
  ],
  tabelas: ['rec-latam-solucao', 'rec-latam-motivos', 'rec-latam-clube'],
  periodo: PERIODO,
  fontes: [RA.latam, GOV.latam, CLUBE_LATAM, CLUBE_LATAM_MIGRACAO, LATAM_PANE, LATAM_DADOS, TABELA_LATAM,
    outra('Passageiro de Primeira: teto de pontos qualificáveis em serviços terrestres', 'https://passageirodeprimeira.com/novo-teto-de-pontos-qualificaveis-para-servicos-terrestres-do-latam-pass-comeca-em-janeiro'),
    outra('Passageiro de Primeira: bônus dos cartões LATAM Pass Itaú', 'https://passageirodeprimeira.com/latam-pass-altera-pontuacao-bonus-dos-cartoes-co-branded/'),
    outra('LATAM Pass: biometria facial', 'https://latampass.latam.com/pt_br/biometria-facial'),
    outra('Melhores Cartões: pesquisa sobre o clube, em março', 'https://www.melhorescartoes.com.br/pesquisa-clube-latam-pass-mudancas-mar26.html'),
    outra('Melhores Cartões: teste do novo clube, em setembro', 'https://www.melhorescartoes.com.br/novidades-clube-latam-pass-email-set26.html')],
  programas: ['latam-pass'],
  relacionados: serie(slug, GUIA_CONTA),
};
