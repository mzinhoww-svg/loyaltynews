import type { Metadata } from 'next';
import { EmptyState, PageHead } from '../_components/ui';
import Link from 'next/link';
import { flags } from '../_lib/flags';
import { campanhasPublicasAtivas } from '@/lib/campanhas-publicas';

export const metadata: Metadata = {
  title: 'Loyalty Market Data',
  description: 'Indicadores do mercado de fidelização com metodologia, fonte e carimbo de atualização.',
  alternates: { canonical: '/indicadores' },
  robots: flags.marketData ? undefined : { index: false, follow: true },
};

export default function IndicadoresPage() {
  return (
    <>
      <PageHead
        title="Loyalty Market Data"
        lead="Indicadores com metodologia, fonte e data de atualização."
        crumbs={[{ label: 'Market Data' }]}
      />
      {campanhasPublicasAtivas() ? (
        <p><Link href="/indicadores/transferencias">Transferências bonificadas: histórico por par, parcerias e quem mais ofereceu bônus</Link> · <Link href="/indicadores/milheiro">Termômetro do milheiro</Link> · <Link href="/indicadores/cartoes">Cartões que mais pontuam</Link></p>
      ) : null}
      <EmptyState title="Market Data em breve (fase 2)">
        Nenhum índice ou preço de milheiro é exibido antes de haver cesta, pesos, fontes licenciadas e metodologia validados. Indicadores estimados nunca são apresentados como reais.
      </EmptyState>
    </>
  );
}
