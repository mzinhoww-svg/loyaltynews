import type { Metadata } from 'next';
import Link from 'next/link';
import { EmptyState, PageHead } from '../_components/ui';
import { marketDataAtivo } from '@/lib/campanhas-publicas';
import { lerCartoes, lerMilheiro } from '../_lib/campanhas';

export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return {
    title: 'Loyalty Market Data',
    description: 'Indicadores do mercado de fidelização com metodologia, fonte e carimbo de atualização.',
    alternates: { canonical: '/indicadores' },
    robots: marketDataAtivo() ? undefined : { index: false, follow: true },
  };
}

export default async function IndicadoresPage() {
  const ativo = marketDataAtivo();
  // produto sem dado publicável não aparece na lista: o leitor não clica em tela vazia
  const [mil, car] = ativo ? await Promise.all([lerMilheiro(), lerCartoes()]) : [null, null];
  return (
    <>
      <PageHead
        title="Loyalty Market Data"
        lead="Indicadores com metodologia, fonte e data de atualização."
        crumbs={[{ label: 'Market Data' }]}
      />
      {ativo ? (
        <>
          <ul className="pt-list">
            <li><Link href="/indicadores/transferencias">Transferências bonificadas</Link>: histórico de bônus por par, mapa de parcerias e próximo bônus provável.</li>
            {mil && mil.programas.length > 0 ? <li><Link href="/indicadores/milheiro">Termômetro do milheiro</Link>: preço por mil milhas citado nas ofertas, por programa.</li> : null}
            {car && car.cartoes.length > 0 ? <li><Link href="/indicadores/cartoes">Cartões que mais pontuam</Link>: pontos por dólar, conferidos na página de cada emissor.</li> : null}
          </ul>
          <p className="pt-meta"><Link href="/indicadores/metodologia">Metodologia</Link>.</p>
          <p className="pt-meta">Cada número traz fonte e data de atualização. Estimativas aparecem como faixa e nunca como valor exato; o índice de agressividade só é publicado depois de quatro semanas de observação.</p>
        </>
      ) : (
        <EmptyState title="Market Data em breve">
          Os indicadores entram no ar com metodologia, fonte e data de atualização. Indicadores estimados nunca são apresentados como reais.
        </EmptyState>
      )}
    </>
  );
}
