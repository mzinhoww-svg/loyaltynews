import { CAMARA_CANCELAMENTO, ESFERA_ASSISTENTE, GOV, GUIA_CLUBE, MELIUZ_NOTA, METODO, PERIODO, RA, outra, serie } from '../reclamacoes';
import { ABEMF_2T26, PL_3083, STJ_HERANCA, STJ_PENHORA } from '../fontes';
import type { Estudo } from '../tipos';

const slug = 'atendimento-na-fidelidade-em-2027';
export const estudo: Estudo = {
  slug,
  titulo: 'Atendimento na fidelidade em 2027: oito direções e o que cada empresa pode fazer já',
  tituloBusca: 'Atendimento na fidelidade em 2027: oito direções',
  descricao: 'Do acesso à conta à saída do clube: oito direções para o atendimento dos programas de fidelidade em 2027, com o sinal que confirma ou desmente cada uma.',
  destaque: { numero: '5 de 7', texto: 'ações que sugerimos às empresas são avisos ou páginas. Nenhuma pede tecnologia nova.' },
  publicarEm: '2027-02-19',
  resposta: 'Em 2027, a reclamação nos programas de fidelidade tende a migrar do atendimento para o acesso, o parceiro e a regra. Medir resposta deixa de bastar, sair do clube deve ficar mais fácil e o encerramento de contas vai exigir processo. A boa notícia: das sete primeiras ações que sugerimos, cinco são simples avisos ou páginas.',
  corpo: `
## Oito direções, cada uma com um sinal

Cada direção parte de um fato de 2026 e aponta onde olhar para saber se estamos errados. É a nossa leitura, e não uma previsão estatística.

### 1. A reclamação migra do atendimento para o acesso

O acesso foi o tema mais comum nas 191 queixas públicas que lemos, com 47. Um segundo meio de verificação deve virar item básico. **O sinal:** mais reclamações com as palavras "login" e "código".

### 2. O agente digital vai errar em público

A Livelo testa um agente que movimenta pontos no lugar do cliente. A primeira disputa sobre uma transferência não reconhecida é questão de tempo. **O sinal:** uma regra escrita para desfazer a operação, antes da abertura para todos.

### 3. Sair do clube fica mais fácil, por vontade ou por lei

Esfera e LATAM Pass já aceitam o pedido digital, e a Câmara aprovou o cancelamento simplificado. A multa do plano anual vira o próximo ponto de atrito. **O sinal:** a votação no Senado e a fatia de queixas de contrato na Smiles, hoje em 22%.

### 4. O parceiro entra na conta da reputação

A crise da Casas Bahia fez o Méliuz reverter R$ 3,8 milhões de cashback. A Amazon saiu de três programas em um dia. **O sinal:** o primeiro programa a publicar, por loja, quantos por cento dos pontos caem no prazo.

### 5. O ponto vira patrimônio

O STJ decidiu sobre penhora e herança em 2026. Encerrar uma conta com saldo passa a exigir processo. **O sinal:** mudança silenciosa nas cláusulas de morte, inatividade e desinteresse comercial.

### 6. O preço em pontos sobe, e o aviso vira diferencial

Quase todas as mudanças de tabela que listamos em 2026 encareceram uso ou acúmulo. Quem avisar com 90 dias deve colher menos queixa que quem avisar com 19. **O sinal:** a distância entre a notícia e a vigência de cada mudança.

### 7. Benefício para poucos, queixa de muitos

As novidades mais fortes do ano foram para as categorias de topo. A queixa vem do clube de entrada e da compra em loja. **O sinal:** investimento em extrato e aviso, que servem a todos.

### 8. Medir resposta deixa de bastar

Cinco dos seis programas com perfil no Reclame Aqui respondem a mais de 96% das queixas. A solução vai de 85% a 50%. **O sinal:** quantos passam de 80%. Hoje são dois.

## Três caminhos

**Conserto na origem.** Os programas mostram a etapa de cada ponto, abrem a saída do clube e dividem o risco com o parceiro. Pode começar por uma empresa só. Quem mostrar primeiro cria uma régua que as outras terão de seguir.

**Mais do mesmo.** O atendimento fica mais rápido, com mais robô na frente e as mesmas regras por trás. Parece o mais provável no curto prazo, porque é o que não exige decisão.

**Correção pela lei.** O Senado aprova os textos, ou as decisões judiciais se multiplicam. Não depende das empresas.

Os três não se excluem. Uma empresa pode anunciar como melhoria, ainda no primeiro semestre, aquilo que a lei exigiria depois.

## Uma ação para cada programa

[[dado:rec-primeira-acao]]

Escolhemos só uma por empresa de propósito. Uma lista de vinte itens vira projeto de um ano. Um aviso que não existia pode ir ao ar em semanas.

As sete usam informação que a empresa já tem: a data da compra, a data da renovação, o bônus de cada conta, a etapa do pedido. A reclamação mais barata de resolver é a que não nasce, porque o cliente já sabia a resposta.

## Os números para acompanhar

[[dado:rec-painel]]

Três ou quatro bastam para uma reunião mensal. O importante é olhar sempre os mesmos, na mesma data. As faixas de sinal e alerta são escolha nossa.

## As medidas que só a empresa tem

Os dados públicos mostram quantos reclamaram, e não quantos usaram. Só a empresa tem o segundo número. Por isso a mesma queda de queixas pode ser melhora real ou só menos campanha.

- **Crédito no prazo:** compras creditadas até a data prometida, divididas por todas as compras válidas, por parceiro. Mostra qual loja gera a fila.
- **Dias até a solução:** da primeira reclamação, em qualquer canal, até o crédito ou a devolução. É o tempo que o cliente viveu.
- **Recusa revertida:** casos negados e depois aceitos, divididos por todos os negados. Revela a regra que só vale para quem insiste.
- **Saída concluída:** cancelamentos terminados no primeiro contato, divididos por todos os pedidos.
- **Falha de verificação:** donos legítimos barrados, divididos por todas as tentativas.

As três primeiras são um bom começo, porque usam registros que o atendimento e o extrato já guardam. E devem chegar à diretoria no mesmo relatório das vendas. Uma campanha que bate a meta e gera o triplo de queixas por adesão não foi um sucesso. Foi um empréstimo.
${METODO}`,
  perguntas: [
    { p: 'O que deve mudar no atendimento dos programas de pontos em 2027?', r: 'A tendência é haver mais queixas de acesso, parceiro e regra, e menos de falta de resposta. A saída do clube deve ficar mais simples, por vontade das empresas ou por lei.' },
    { p: 'Qual indicador de atendimento um programa deve acompanhar primeiro?', r: 'O crédito no prazo por parceiro: compras creditadas até a data prometida, divididas por todas as compras válidas. Ele mostra onde a reclamação nasce.' },
    { p: 'Responder a 100% das reclamações é suficiente?', r: 'Não. Cinco programas respondem a mais de 96%, e a solução entre eles vai de 84,9% a 61,7%.' },
  ],
  tabelas: ['rec-primeira-acao', 'rec-painel'],
  periodo: PERIODO,
  fontes: [...Object.values(RA), ...Object.values(GOV), ABEMF_2T26, STJ_PENHORA, STJ_HERANCA, PL_3083, CAMARA_CANCELAMENTO, ESFERA_ASSISTENTE, MELIUZ_NOTA,
    outra('AEROIN: números da ABEMF para o terceiro trimestre de 2026', 'https://aeroin.net/programas-de-fidelidade-no-brasil-emitem-300-bilhoes-de-pontos-e-milhas-no-3o-trimestre-de-2026/'),
    outra('IT Forum: o agente digital da Livelo', 'https://itforum.com.br/noticias/modo-ia-livelo-um-agente-de-ia-para-cada-cliente')],
  programas: ['livelo', 'smiles', 'latam-pass', 'azul-fidelidade', 'esfera', 'dotz', 'meliuz'],
  relacionados: serie(slug, GUIA_CLUBE),
};
