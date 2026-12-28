import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { contasNoAr, type ContaDaPagina } from '@/lib/contas/calendario';
import { CalculadoraCampanha, CalculadoraEncerramento } from '../_components/conteudo/CalculadorasGestao';
import { CalculadoraCaixa } from '../_components/conteudo/contas/Caixa';
import { CalculadoraCampanhaTotais } from '../_components/conteudo/contas/CampanhaTotais';
import { CalculadoraClubeMeta } from '../_components/conteudo/contas/ClubeMeta';
import { CalculadoraJornada } from '../_components/conteudo/contas/Jornada';
import { CalculadoraQuebra } from '../_components/conteudo/contas/Quebra';
import { CalculadoraTransferencia } from '../_components/conteudo/contas/Transferencia';
import { PaginaLd } from '../_components/PaginaLd';
import { TopoSecao } from '../_components/secao/Secao';
import { diaSP } from '../_lib/dia-sp';
import { ogImagensDaPagina } from '../_lib/seo-source';
import { tituloSeo } from '../_lib/seo-textos';

export const dynamic = 'force-dynamic';
const TITULO = 'Calculadoras de programas de fidelidade';
const GRUPOS = [['saldo', 'Para o seu saldo'], ['programa', 'Para o seu programa']] as const;

const leadDe = (contas: readonly ContaDaPagina[]) => (contas.some((c) => c.grupo === 'saldo')
  ? 'Contas para decidir com os seus números: as suas milhas e os seus pontos, ou o programa de fidelidade da sua empresa.'
  : 'Duas contas para quem cuida de um programa: se a campanha deu lucro e quanto a empresa arrisca ao encerrar o programa.');

export async function generateMetadata(): Promise<Metadata> {
  const contas = contasNoAr();
  if (!contas.length) return { title: 'Página não encontrada', robots: { index: false } };
  const descricao = contas.some((c) => c.grupo === 'saldo')
    ? 'Calcule se as milhas de uma transferência chegam a tempo, se a sua campanha de fidelidade se paga e quanto custa encerrar um programa.'
    : 'Calcule se a sua campanha de fidelidade se paga e quanto as vendas podem cair antes de o fim do programa dar prejuízo.';
  return { title: tituloSeo(TITULO), description: descricao, alternates: { canonical: '/calculadoras' }, openGraph: { title: TITULO, description: descricao, url: '/calculadoras', images: await ogImagensDaPagina() } };
}

const conteudoDe = (hoje: string): Record<string, { texto: string; peca: ReactNode }> => ({
  transferencia: { texto: 'O anúncio mostra o bônus cheio. Esta conta aplica o teto, separa o que cai em cada data e diz se dá para emitir no dia que você quer.', peca: <CalculadoraTransferencia hoje={hoje} /> },
  clube: { texto: 'A menor mensalidade nem sempre é o menor gasto. A conta soma tudo o que você paga até juntar os pontos que faltam.', peca: <CalculadoraClubeMeta /> },
  campanha: { texto: 'Só conta como ganho a venda que não aconteceria sem a campanha. Por isso a conta compara dois grupos do mesmo tamanho: um recebeu a campanha e o outro não. No exemplo, 14% compraram com a campanha e 12% comprariam de qualquer jeito.', peca: <CalculadoraCampanha /> },
  'campanha-totais': { texto: 'Para quem já tem a margem e o custo somados. Aceita grupos de tamanhos diferentes e compara 30 dias com 90, porque parte das compras pode ter sido só adiantada.', peca: <CalculadoraCampanhaTotais /> },
  encerramento: { texto: 'A economia aparece no orçamento, mas a venda perdida não. A conta mostra quanto as compras dos participantes podem cair antes de a economia do primeiro ano sumir.', peca: <CalculadoraEncerramento /> },
  caixa: { texto: 'Um programa gasta antes de vender mais. A conta mostra quanto dinheiro a empresa precisa ter guardado e em que mês o gasto volta.', peca: <CalculadoraCaixa /> },
  'primeira-recompensa': { texto: 'Um prêmio distante não muda a compra de ninguém. A conta mostra quantas compras e quantos dias separam o cliente do primeiro prêmio.', peca: <CalculadoraJornada /> },
  'pontos-vencidos': { texto: 'A taxa só faz sentido lote a lote. A conta confere se os registros fecham e mostra o máximo a que ela pode chegar.', peca: <CalculadoraQuebra /> },
});

export default function CalculadorasPage() {
  const agora = new Date();
  const contas = contasNoAr(agora);
  if (!contas.length) notFound();
  const conteudo = conteudoDe(diaSP(agora.toISOString()));
  const grupos = GRUPOS.map(([id, nome]) => ({ id, nome, contas: contas.filter((c) => c.grupo === id) })).filter((g) => g.contas.length);
  const lead = leadDe(contas);
  return (
    <>
      <PaginaLd tipo="CollectionPage" nome="Calculadoras" path="/calculadoras" descricao={lead} trilha={[{ label: 'Calculadoras' }]} itens={contas.map((c) => ({ nome: c.nome, path: `/calculadoras#${c.id}` }))} />
      <div className="lnk-tela ct-tela">
        <TopoSecao titulo="Calculadoras" lead={lead} trilha={[{ label: 'Calculadoras' }]} />
        {contas.length > 2 ? (
          <nav className="ct-sumario" aria-label="Calculadoras desta página">
            {grupos.map((g) => <div key={g.id}><h2>{g.nome}</h2><ul>{g.contas.map((c) => <li key={c.id}><a href={`#${c.id}`}>{c.nome}</a></li>)}</ul></div>)}
          </nav>
        ) : null}
        <div className="ct-contas">
          {grupos.flatMap((g) => g.contas).map((c) => (
            <section key={c.id} id={c.id} className={c.larga ? 'is-larga' : undefined} aria-labelledby={`${c.id}-t`}>
              <h2 id={`${c.id}-t`}>{c.nome}</h2>
              <p>{conteudo[c.id]!.texto}</p>
              {conteudo[c.id]!.peca}
            </section>
          ))}
          <p className="ct-contas__aviso">Os números que abrem as calculadoras são exemplos. O que você digita fica no seu aparelho e não é enviado ao Loyalty News.</p>
        </div>
      </div>
    </>
  );
}
