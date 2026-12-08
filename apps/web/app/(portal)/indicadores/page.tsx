import type { Metadata } from 'next';
import Link from 'next/link';
import { EmptyState, PageHead } from '../_components/ui';
import { marketDataAtivo } from '@/lib/campanhas-publicas';

export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return {
    title: 'Loyalty Market Data',
    description: 'Indicadores do mercado de fidelização com metodologia, fonte e carimbo de atualização.',
    alternates: { canonical: '/indicadores' },
    robots: marketDataAtivo() ? undefined : { index: false, follow: true },
  };
}

export default function IndicadoresPage() {
  const ativo = marketDataAtivo();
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
            <li><Link href="/indicadores/milheiro">Termômetro do milheiro</Link>: preço por mil milhas citado nas ofertas, por programa.</li>
            <li><Link href="/indicadores/cartoes">Cartões que mais pontuam</Link>: pontos por dólar, conferidos na página de cada emissor.</li>
          </ul>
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
