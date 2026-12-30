import { GUIA_CREDITO, MELIUZ_3T26, MELIUZ_NOTA, MELIUZ_PRAZOS, METODO, PERIODO, RA, outra, serie } from '../reclamacoes';
import type { Estudo } from '../tipos';

const slug = 'meliuz-reclamacoes-2026';
export const estudo: Estudo = {
  slug,
  titulo: 'Méliuz: a resposta mais rápida do setor ainda não resolve',
  tituloBusca: 'Méliuz: reclamações de cashback e o caso Casas Bahia',
  descricao: 'O Méliuz responde às reclamações em 2 dias, mas só 61,7% são resolvidas. Entenda por que o cashback não cai e o que aconteceu no caso Casas Bahia.',
  destaque: { numero: '2 dias', texto: 'é o tempo médio de resposta do Méliuz, o menor do grupo. A solução é de 61,7%.' },
  publicarEm: '2027-02-05',
  resposta: 'O Méliuz responde a 100% das reclamações em 2 dias, o melhor tempo entre os seis programas que comparamos. Mesmo assim, só 61,7% das avaliadas são resolvidas. O motivo está na regra do cashback: ele só é pago se a loja confirmar a venda e pagar a comissão. O risco de a loja falhar fica com o cliente.',
  corpo: `
## Rápido, mas parado

[[dado:rec-meliuz-solucao]]

O [Méliuz](/programas/meliuz) recebeu 19.684 reclamações em 12 meses, perto do volume dos anos anteriores. A solução subiu 11 pontos em 2025 e desde então recuou. A reputação saiu de Ruim, em 2024, para Regular. A nota média do cliente é 5,4.

É o melhor exemplo da diferença entre responder e resolver. Quem reclama ouve em dois dias que não vai receber. A explicação chega depressa, e a decepção também.

## Por que a queixa daqui é mais direta

O Méliuz não dá pontos. Devolve parte do valor da compra. Quando algo falha, o cliente não perde uma milha que talvez usasse um dia. Perde dinheiro que já tinha contado.

Na página do Reclame Aqui, 22,6% dos casos estão no rótulo de propaganda enganosa. É ali que o consumidor registra o cashback prometido e não pago. O rótulo é do site e não significa que houve irregularidade.

Dos 24 relatos que lemos nas redes, 13 eram de cashback que não veio. Um deles tratava de uma compra de fevereiro, ainda pendente em dezembro. Não verificamos os casos com a empresa.

## O caminho do cashback, e onde ele quebra

1. **O clique.** Você entra na loja pelo Méliuz. Se outro site, cupom ou extensão interferir, a loja pode não reconhecer a origem.
2. **A venda.** A loja confirma que o pedido foi pago, entregue e não devolvido. O prazo vai até 90 dias.
3. **A comissão.** A loja paga o Méliuz, que divide com você.
4. **O saque.** O mínimo é de R$ 20. A página atual fala em vencimento em 365 dias, ou 182 para conta parada.

Se a etapa 2 ou a 3 falhar, o cashback é cancelado. Está nos termos. O ponto mais frágil é o primeiro, porque o cliente pode descobrir até 90 dias depois que o clique não foi registrado.

Por isso, guarde a tela com o percentual, a confirmação de ativação e o número do pedido. A análise pode ser pedida até 30 dias depois do prazo da loja.

## O caso Casas Bahia

Em agosto, a Casas Bahia pediu recuperação judicial, e a parceria foi suspensa. O balanço do Méliuz conta o resto. A empresa reservou R$ 14 milhões para uma possível perda e reverteu R$ 3,8 milhões de cashback que estava previsto para clientes. Segundo ela, os termos do programa permitem.

O cliente comprou, a loja vendeu, a comissão não veio e o cashback foi cancelado. É a melhor explicação do modelo. Está no contrato, e não estava na cabeça de quem clicou.

O episódio deixa uma pergunta para todo o setor: se um parceiro entra em crise, a vitrine deveria avisar? Hoje, quem decide comprar com cashback de uma loja em recuperação judicial não vê esse risco na tela.

## O negócio está mudando

[[dado:rec-meliuz-receita]]

A receita do terceiro trimestre caiu 22,3% em um ano. No comércio eletrônico, a queda foi de 35,3%. Os outros serviços, como o envio de notas fiscais, parecem estáveis na tabela, mas o número de 2025 junta três trimestres por uma mudança contábil. Na base comparável, seriam R$ 16,4 milhões, e a alta, de 23,8%.

O gasto com cashback no trimestre foi de R$ 40,3 milhões, contra R$ 51,4 milhões um ano antes. No mesmo período, as contas cresceram 23% e chegaram a 56,6 milhões. Mais contas com menos cashback significam menos dinheiro por pessoa, na média.

Em outubro, o aplicativo encerrou a compra e venda de bitcoin para clientes, citando novas exigências do Banco Central. O bitcoin da própria empresa continua no balanço, e ele explica boa parte do lucro de R$ 113,7 milhões no trimestre: R$ 78,5 milhões são efeito contábil.

Houve novidade boa. O Mercado Livre entrou como loja parceira, e em dezembro o cashback passou a virar pontos da Azul com até 60% de bônus.

## Quem deveria correr o risco

No cashback, o risco de a loja não pagar pode ficar com o site ou com o cliente. Hoje fica com o cliente. Um programa que assumisse os casos pequenos, abaixo de um valor fixo e com comprovante claro, reduziria a fila e teria o que anunciar.

Quanto custaria? Não dá para calcular de fora. A empresa não divulga quanto cashback é cancelado pelas lojas. Publicado, esse dado seria o primeiro indicador de confiança do cashback no Brasil.

## O que falta

1. **Avisar no mesmo dia que o clique não foi registrado.** É a ação mais barata e a que evita mais queixa.
2. **Mostrar na compra a data final** para a loja confirmar, e avisar quando ela passar.
3. **Um fundo próprio** para casos pequenos com comprovante.
4. **Um aviso em destaque** nas lojas em recuperação judicial.
5. **Um botão para falar com uma pessoa** quando o assunto é dinheiro que não veio.

As compras da última Black Friday vencem entre janeiro e março. É quando esses cinco itens fazem mais falta.
${METODO}`,
  perguntas: [
    { p: 'Quanto tempo o cashback do Méliuz demora para cair?', r: 'A loja tem até 90 dias para confirmar ou cancelar. Depois desse prazo, você tem 30 dias para pedir a análise.' },
    { p: 'Por que o Méliuz cancelou o meu cashback?', r: 'Em geral, porque a loja não confirmou a venda, não reconheceu o clique ou não pagou a comissão. Os termos do programa preveem o cancelamento nesses casos.' },
    { p: 'Quem comprou na Casas Bahia vai receber?', r: 'Segundo o balanço do terceiro trimestre de 2026, a empresa reverteu R$ 3,8 milhões de cashback ligados à varejista. Compras não pagas pela loja podem não gerar o valor.' },
    { p: 'Qual é o valor mínimo para sacar?', r: 'R$ 20, na página lida em dezembro de 2026.' },
  ],
  tabelas: ['rec-meliuz-solucao', 'rec-meliuz-receita'],
  periodo: PERIODO,
  fontes: [RA.meliuz, MELIUZ_3T26, MELIUZ_NOTA, MELIUZ_PRAZOS,
    outra('Valor: fim da compra e venda de bitcoin no aplicativo', 'https://valor.globo.com/financas/criptomoedas/noticia/2026/10/07/mliuz-pausa-compra-e-venda-de-bitcoin-no-app-mas-mantm-tesouraria-no-ativo.ghtml'),
    outra('Loyalty News: cashback do Méliuz vira pontos da Azul', 'https://www.loyaltynews.com.br/noticia/azul-fidelidade-e-meliuz-dao-ate-60-de-bonus-na-troca-de-cashback')],
  programas: ['meliuz'],
  relacionados: serie(slug, GUIA_CREDITO),
};
