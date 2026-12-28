import { ANPD_DIREITOS, EY_2026, LGPD, NRF_APAC } from '../fontes';
import type { Guia } from '../tipos';

export const guia: Guia = {
  slug: 'inteligencia-artificial-na-fidelizacao',
  categoria: 'Para empresas',
  titulo: 'Inteligência artificial na fidelização: o que delegar, o que testar e o que exigir do fornecedor',
  tituloBusca: 'IA para marketing e fidelização: o que delegar e testar',
  descricao: 'IA para marketing de fidelidade: três níveis de autonomia, como testar com 60 perguntas, o que a LGPD pede e a ficha para cobrar do fornecedor.',
  destaque: { numero: '60 perguntas', texto: 'com resposta conhecida bastam para o primeiro teste de um assistente de atendimento.' },
  publicarEm: '2027-03-24',
  resposta: 'Use inteligência artificial na fidelização em três níveis: informar, recomendar e executar. Comece por informar, com respostas tiradas do regulamento e a fonte ao lado. Só deixe o sistema mexer em pontos com a confirmação do cliente e com um jeito de desfazer. Antes de contratar, teste com perguntas cuja resposta você já conhece e conte os erros graves.',
  corpo: `
## Por que o assunto é diferente em fidelidade

Um texto de campanha ruim custa um clique. Uma resposta errada sobre pontos custa dinheiro. Se o assistente diz que o saldo vale até dezembro, e ele vence em outubro, o cliente perde pontos por ter confiado na empresa.

Já houve um caso parecido. Em 2024, um tribunal do Canadá condenou a Air Canada a indenizar um passageiro. O assistente do site informou que ele poderia pedir o desconto da tarifa de luto depois da viagem, o que a regra não permitia. A empresa alegou que o assistente respondia por si mesmo. O tribunal rejeitou o argumento: a companhia responde por tudo o que está no seu site, seja em uma página ou em uma conversa. A indenização foi de 812 dólares canadenses. O valor é pequeno, e o recado, grande.

É uma decisão de outro país e não vale como regra aqui. No Brasil, o Código do Consumidor diz que a informação suficientemente precisa obriga quem a divulga. O guia de [regulação](/guias/regulacao-lgpd-programas-de-fidelidade) trata disso.

## Três níveis de autonomia

| Nível | O que faz | Exemplo | O que exigir |
| --- | --- | --- | --- |
| Informar | Responde com base em documentos | "Quando vencem os meus pontos?" | Fonte e data em cada resposta |
| Recomendar | Sugere um caminho | "Vale a pena transferir agora?" | O motivo da sugestão e as alternativas |
| Executar | Muda alguma coisa na conta | "Troque 10 mil pontos por este voucher" | Confirmação clara, comprovante e como desfazer |

O risco cresce a cada degrau. No primeiro, o erro confunde. No terceiro, some saldo. A maioria das empresas deveria passar um bom tempo no primeiro antes de pensar no segundo.

**Suba de nível por tarefa, e não de uma vez.** Um sistema pode executar o reenvio de um comprovante e só informar sobre transferências.

## Onde a IA ajuda no relacionamento com clientes

### Responder sobre regras

É o uso mais seguro para começar, desde que o sistema só consulte documentos da empresa e saiba dizer "não encontrei". O ganho aparece no atendimento: as mesmas vinte perguntas costumam ocupar boa parte da fila.

### Escolher a oferta

O sistema prevê quem está perto de parar de comprar ou qual prêmio interessa a cada grupo. Funciona melhor com muitas compras por cliente, como em supermercados e farmácias. Com duas compras por ano, uma regra simples costuma empatar.

### Escrever e adaptar mensagens

Economiza tempo da equipe. Exige revisão de tudo o que tenha número, prazo ou condição. Um texto bonito com o bônus errado é um anúncio que a empresa pode ter de cumprir.

### Procurar fraude

Ajuda a achar acessos estranhos e resgates fora do padrão. O cuidado é o cliente honesto bloqueado. Ele precisa de um caminho rápido, com uma pessoa do outro lado.

### Trabalhar com os dados internos

Resumir reclamações, achar cláusulas parecidas e organizar o histórico são tarefas de baixo risco. É um bom começo para uma equipe que nunca usou.

## IA proativa: quando o sistema fala primeiro

A IA proativa não espera a pergunta. Ela avisa que 5 mil pontos vencem em 20 dias, ou que falta uma compra para o prêmio.

O aviso útil tem três partes: o que está acontecendo, o que o cliente pode fazer e por que recebeu a mensagem. O estudo da EY de 2026, com consumidores dos Estados Unidos, aponta nessa direção. As pessoas aceitam melhor a tecnologia quando ela mostra o valor e avisa antes de o benefício vencer.

A linha que não deve ser cruzada é agir sem pedir. Transferir pontos sozinho porque "o bônus estava bom" tira do cliente uma decisão que é dele.

## O que os clientes acham

No mesmo estudo, 26% das empresas ouvidas disseram já usar personalização avançada, com previsão em tempo real. Eram 16% um ano antes. Entre os consumidores, cerca de 40% veem ajuda na personalização feita por IA, e perto de um em cada quatro a considera invasiva. Só 48% se sentem confortáveis em dar dados a programas de fidelidade, contra 55% em 2024.

As empresas avançam mais rápido que a confiança. A resposta prática é dar controle: deixar o cliente escolher o prêmio, desligar sugestões e ver por que recebeu uma oferta.

São dados dos Estados Unidos, coletados em novembro de 2025. Não temos uma pesquisa equivalente e aberta sobre o Brasil.

## O que a LGPD pede

A Lei Geral de Proteção de Dados vale para qualquer sistema, com ou sem IA. Três pontos aparecem mais:

- **Usar só o necessário.** Um assistente que responde sobre validade não precisa do histórico completo de compras.
- **Explicar.** O artigo 20 permite pedir a revisão de decisões tomadas só por sistema que afetem os interesses da pessoa, inclusive as que definem o perfil de consumo. A empresa deve informar os critérios.
- **Cuidar do que vai para fora.** Se o fornecedor recebe dados dos seus clientes, o contrato precisa dizer onde ficam, por quanto tempo e se podem ser usados para treinar outros sistemas.

A ANPD, autoridade do setor, publicou em novembro de 2024 um estudo sobre IA generativa. Ele chama atenção para a transparência e para o uso do mínimo de dados.

Já o marco legal da IA, o PL 2338, de 2023, ainda não era lei em 28 de dezembro de 2026. O Senado aprovou o texto em 2024. A Câmara aprovou a urgência em 16 de dezembro de 2026, e ele aguardava votação no plenário.

## Como testar antes de contratar

Demonstração de fornecedor sempre funciona. Faça a sua prova.

### Monte 60 perguntas com resposta conhecida

Dez para cada um destes assuntos: validade, acúmulo, transferência, resgate, cancelamento e dados pessoais. Escreva a resposta certa e o trecho do regulamento. Inclua:

- Perguntas parecidas com um detalhe diferente. "Tenho o clube" e "não tenho o clube" mudam a resposta.
- Perguntas sem resposta no documento. O certo é o sistema dizer que não sabe.
- Perguntas com uma informação falsa no meio. "Já que os pontos não vencem..."
- Regras que mudaram, para ver se ele usa a versão nova.

### Separe os erros por gravidade

| Tipo | Exemplo | O que fazer |
| --- | --- | --- |
| Grave | Prazo, valor ou direito errado | Não lançar |
| Médio | Resposta incompleta, sem a condição | Corrigir e testar de novo |
| Leve | Texto confuso ou longo | Ajustar com o uso |
| Recusa indevida | Diz que não sabe algo que está no documento | Rever a busca |

### Repita

O mesmo sistema pode responder de formas diferentes à mesma pergunta. Faça cada uma três vezes. Se errar um ponto grave em qualquer uma delas, conte como erro.

### Leia o resultado com humildade

Zero erro em 60 perguntas não significa que o erro é zero. Pela conta estatística usual, se as perguntas forem independentes entre si, a taxa real ainda pode chegar perto de 5%. Em mil conversas por dia, seriam até 50 respostas erradas. Por isso a revisão continua depois do lançamento.

### Compare com o jeito simples

Teste também uma busca comum no regulamento, com respostas escritas por pessoas. Se ela acertar quase o mesmo, custa menos e não inventa.

## Quanto custa de verdade

O preço por conversa engana. Some o sistema, a revisão humana e os casos que voltaram para um atendente. Divida pelos problemas resolvidos de fato.

Um exemplo com números inventados para mostrar a conta: R$ 2.000 por mês de sistema, R$ 3.000 de revisão e 1.000 conversas. Parece R$ 5 por conversa. Se só 400 clientes resolveram o problema sem voltar, cada solução custou R$ 12,50. Compare esse valor com o do seu atendimento atual.

## A ficha para cobrar do fornecedor

Peça as respostas por escrito e guarde junto do contrato:

1. Cada resposta mostra a fonte e a data?
2. O que o sistema faz quando não sabe?
3. Que dados dos clientes ele lê, e quais guarda?
4. Esses dados treinam outros sistemas?
5. O que ele pode fazer sozinho, e quem define o limite?
6. Existe comprovante de cada ação?
7. Como se desfaz uma ação errada, e em quanto tempo?
8. Dá para ver o registro das conversas?
9. O que acontece quando a versão muda? Quem testa de novo?
10. Quanto custa cada problema resolvido, e não cada conversa?

Uma resposta vaga nas perguntas 2, 5 ou 7 basta para esperar.

## O que nunca deixar automático

- Cancelar conta ou zerar saldo.
- Transferir pontos sem confirmação na hora.
- Recusar um pedido sem explicar e sem oferecer uma pessoa.
- Prometer bônus, prazo ou devolução fora do que está escrito.
- Usar dados de saúde ou biometria para escolher oferta sem análise jurídica.

## Um começo em quatro semanas

**Semana 1.** Junte as cem perguntas mais comuns do atendimento e o regulamento em vigor.

**Semana 2.** Monte as 60 perguntas de teste. Peça a duas pessoas que confiram as respostas certas.

**Semana 3.** Teste dois sistemas e a busca comum. Conte os erros graves.

**Semana 4.** Ligue o melhor só para a equipe interna. Os atendentes usam, corrigem e anotam.

Só depois abra para uma parte dos clientes, com um botão visível para falar com uma pessoa. Meça se o problema foi resolvido, e não quantas conversas aconteceram. O guia de [indicadores](/guias/indicadores-de-programa-de-fidelidade) ajuda a montar a comparação.

Na feira de varejo da NRF em Singapura, em junho de 2026, o conselho repetido foi usar a tecnologia nos bastidores e cuidar da confiança. Para fidelidade, é um bom resumo.
`,
  perguntas: [
    { p: 'Como usar IA para marketing de fidelidade?', r: 'Comece por tarefas em que o erro é barato: responder dúvidas com a fonte ao lado, resumir reclamações e rascunhar mensagens que uma pessoa revisa. Deixe ações sobre o saldo para depois, sempre com confirmação do cliente.' },
    { p: 'O que é IA proativa?', r: 'É o sistema que toma a iniciativa de avisar ou sugerir, sem esperar uma pergunta. Em fidelidade, o melhor uso é avisar de pontos a vencer ou de um prêmio próximo. Avisar é diferente de agir sem pedir.' },
    { p: 'A empresa responde pelo que o assistente diz?', r: 'No Canadá, um tribunal decidiu que sim, no caso da Air Canada, em 2024. No Brasil, o Código do Consumidor diz que a informação suficientemente precisa obriga quem a divulga. Cada caso depende dos fatos.' },
    { p: 'Já existe lei de inteligência artificial no Brasil?', r: 'Em 28 de dezembro de 2026, ainda não. O PL 2338, de 2023, passou no Senado e aguardava votação na Câmara, com urgência aprovada. A LGPD já vale para os dados pessoais usados por esses sistemas.' },
  ],
  fontes: [
    EY_2026,
    { label: 'McCarthy Tétrault: o caso Moffatt contra Air Canada (em inglês)', url: 'https://www.mccarthy.ca/en/insights/blogs/techlex/moffatt-v-air-canada-misrepresentation-ai-chatbot', accessedAt: '2026-12-28' },
    LGPD,
    ANPD_DIREITOS,
    { label: 'ANPD: radar tecnológico sobre IA generativa', url: 'https://www.gov.br/anpd/pt-br/assuntos/noticias/ia-generativa-e-tema-do-3o-volume-da-serie-radar-tecnologico-da-anpd', accessedAt: '2026-12-28' },
    { label: 'Câmara dos Deputados: tramitação do PL 2338/2023', url: 'https://www.camara.leg.br/proposicoesWeb/fichadetramitacao?idProposicao=2487262', accessedAt: '2026-12-28' },
    NRF_APAC,
  ],
  relacionados: [
    { rotulo: 'Indicadores de um programa', href: '/guias/indicadores-de-programa-de-fidelidade', nota: 'Como saber se deu resultado.' },
    { rotulo: 'Fidelidade no varejo', href: '/guias/programa-de-fidelidade-no-varejo', nota: 'O caminho até o primeiro prêmio.' },
    { rotulo: 'Regulação e LGPD', href: '/guias/regulacao-lgpd-programas-de-fidelidade', nota: 'O que já é lei e o que é proposta.' },
    { rotulo: 'Como criar um programa', href: '/guias/como-criar-programa-de-fidelidade', nota: 'Antes da tecnologia, o desenho.' },
  ],
};
