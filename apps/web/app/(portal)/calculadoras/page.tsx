import type { Metadata } from 'next';
import { CalculadoraCampanha, CalculadoraEncerramento } from '../_components/conteudo/CalculadorasGestao';
import { PaginaLd } from '../_components/PaginaLd';
import { TopoSecao } from '../_components/secao/Secao';
import { ogImagensDaPagina } from '../_lib/seo-source';
import { tituloSeo } from '../_lib/seo-textos';

export const dynamic = 'force-dynamic';
const TITULO = 'Calculadoras de programas de fidelidade';
const LEAD = 'Duas contas para quem cuida de um programa: se a campanha deu lucro e quanto a empresa arrisca ao encerrar o programa.';

export async function generateMetadata(): Promise<Metadata> {
  const descricao = 'Calcule se a sua campanha de fidelidade se paga e quanto as vendas podem cair antes de o fim do programa dar prejuízo.';
  return { title: tituloSeo(TITULO), description: descricao, alternates: { canonical: '/calculadoras' }, openGraph: { title: TITULO, description: descricao, url: '/calculadoras', images: await ogImagensDaPagina() } };
}

export default function CalculadorasPage() {
  return (
    <>
      <PaginaLd tipo="CollectionPage" nome="Calculadoras" path="/calculadoras" descricao={LEAD} trilha={[{ label: 'Calculadoras' }]} itens={[{ nome: 'Sua campanha se paga?', path: '/calculadoras#campanha' }, { nome: 'Quanto custa encerrar um programa?', path: '/calculadoras#encerramento' }]} />
      <div className="lnk-tela ct-tela">
        <TopoSecao titulo="Calculadoras" lead={LEAD} trilha={[{ label: 'Calculadoras' }]} />
        <div className="ct-contas">
          <section id="campanha" aria-labelledby="campanha-t">
            <h2 id="campanha-t">Sua campanha se paga?</h2>
            <p>Só conta como ganho a venda que não aconteceria sem a campanha. Por isso a conta compara dois grupos do mesmo tamanho: um recebeu a campanha e o outro não. No exemplo, 14% compraram com a campanha e 12% comprariam de qualquer jeito.</p>
            <CalculadoraCampanha />
          </section>
          <section id="encerramento" aria-labelledby="encerramento-t">
            <h2 id="encerramento-t">Quanto custa encerrar um programa?</h2>
            <p>A economia aparece no orçamento, mas a venda perdida não. A conta mostra quanto as compras dos participantes podem cair antes de a economia do primeiro ano sumir.</p>
            <CalculadoraEncerramento />
          </section>
          <p className="ct-contas__aviso">Os números que abrem as calculadoras são exemplos. O que você digita fica no seu aparelho e não é enviado ao Loyalty News.</p>
        </div>
      </div>
    </>
  );
}
