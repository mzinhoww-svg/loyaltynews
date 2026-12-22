import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EmptyState, PageHead } from '../../_components/ui';
import { PaginaLd } from '../../_components/PaginaLd';
import { campanhasPublicasAtivas } from '@/lib/campanhas-publicas';
import { diaTxt, lerCartoes, reaisTxt } from '../../_lib/campanhas';
import { propostaDe } from '../_proposta/ativa';
import { CartoesProposta } from '../_proposta/detalhes';

export const dynamic = 'force-dynamic';
const baseMeta: Metadata = {
  title: 'Cartões que mais pontuam por dólar gasto',
  description: 'Cartões de crédito ordenados por pontos por dólar gasto, com anuidade, renda mínima e o link da página do emissor.',
  alternates: { canonical: '/indicadores/cartoes' },
};

// enquanto não há dado publicável, a página fica fora dos buscadores (continua acessível, com o estado de espera)
export async function generateMetadata(): Promise<Metadata> {
  const d = campanhasPublicasAtivas() ? await lerCartoes() : null;
  return d && d.cartoes.length > 0 ? baseMeta : { ...baseMeta, robots: { index: false, follow: true } };
}

export default async function CartoesPage({ searchParams }: { searchParams?: Promise<{ proposta?: string; programa?: string }> } = {}) {
  if (!campanhasPublicasAtivas()) notFound();
  const d = await lerCartoes();
  const sp = (await searchParams) ?? {};
  const proposta = propostaDe(sp.proposta);
  const ld = <PaginaLd nome="Cartões que mais pontuam" path="/indicadores/cartoes" trilha={[{ label: 'Market Data', href: '/indicadores' }, { label: 'Cartões' }]} />;
  if (proposta) return <>{ld}<CartoesProposta p={proposta} d={d} programa={String(sp.programa ?? '').slice(0, 60)} /></>;
  return (
    <>
      {ld}
      <PageHead
        title="Cartões que mais pontuam"
        lead="Pontos por dólar gasto, conferidos na página de cada emissor. Desempate pela anuidade menor. Confira sempre as condições no site do banco antes de pedir o cartão."
        crumbs={[{ label: 'Market Data', href: '/indicadores' }, { label: 'Cartões' }]}
      />
      {!d || d.cartoes.length === 0 ? <EmptyState title="Ainda sem cartões conferidos">Cada cartão aparece depois de conferido na página do emissor nos últimos 90 dias.</EmptyState> : (
        <table className="pt-table">
          <thead><tr><th>#</th><th>Cartão</th><th>Programa</th><th>Pontos por US$</th><th>Anuidade</th><th>Renda mínima</th><th>Destaques</th><th>Conferido em</th></tr></thead>
          <tbody>
            {d.cartoes.map((c) => (
              <tr key={`${c.emissor}-${c.cartao}`}>
                <td>{c.posicao}</td><td>{c.emissor} {c.cartao}</td><td>{c.programa}</td><td>{c.pontosPorDolar.toLocaleString('pt-BR')}</td><td>{reaisTxt(c.anuidade)}</td><td>{reaisTxt(c.rendaMinima)}</td>
                <td>{c.destaques ?? '—'}</td><td><a href={c.link} target="_blank" rel="noopener noreferrer">{diaTxt(c.conferidoEm)}</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
