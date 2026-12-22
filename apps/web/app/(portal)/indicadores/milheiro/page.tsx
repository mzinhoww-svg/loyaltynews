import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EmptyState, PageHead } from '../../_components/ui';
import { PaginaLd } from '../../_components/PaginaLd';
import { campanhasPublicasAtivas } from '@/lib/campanhas-publicas';
import { brlTxt, diaTxt, lerMilheiro } from '../../_lib/campanhas';
import { propostaDe } from '../_proposta/ativa';
import { MilheiroProposta } from '../_proposta/detalhes';

export const dynamic = 'force-dynamic';
const baseMeta: Metadata = {
  title: 'Valor do milheiro por programa de milhas',
  description: 'Preço do milheiro citado em campanhas e publicações do mercado, por programa: mediana, faixa e tendência das últimas semanas.',
  alternates: { canonical: '/indicadores/milheiro' },
};

// enquanto não há dado publicável, a página fica fora dos buscadores (continua acessível, com o estado de espera)
export async function generateMetadata(): Promise<Metadata> {
  const d = campanhasPublicasAtivas() ? await lerMilheiro() : null;
  return d && d.programas.length > 0 ? baseMeta : { ...baseMeta, robots: { index: false, follow: true } };
}

export default async function MilheiroPage({ searchParams }: { searchParams?: Promise<{ proposta?: string }> } = {}) {
  if (!campanhasPublicasAtivas()) notFound();
  const d = await lerMilheiro();
  const proposta = propostaDe((await searchParams)?.proposta);
  const ld = <PaginaLd nome="Termômetro do milheiro" path="/indicadores/milheiro" trilha={[{ label: 'Market Data', href: '/indicadores' }, { label: 'Milheiro' }]} />;
  if (proposta) return <>{ld}<MilheiroProposta p={proposta} d={d} /></>;
  return (
    <>
      {ld}
      <PageHead
        title="Termômetro do milheiro"
        lead="Preço do milheiro citado em campanhas e publicações do mercado. Não é cotação nem preço de venda: é o valor por mil milhas que aparece nas ofertas, por programa."
        crumbs={[{ label: 'Market Data', href: '/indicadores' }, { label: 'Milheiro' }]}
      />
      {!d || d.programas.length === 0 ? <EmptyState title="Ainda sem citações suficientes">Cada programa aparece quando tiver 5 ou mais citações em 30 dias.</EmptyState> : (
        <>
          <p className="pt-meta">Atualizado em {diaTxt(d.atualizadoEm)}. Só programas com 5 ou mais citações em 30 dias.</p>
          <table className="pt-table">
            <thead><tr><th>Programa</th><th>Mediana 7 dias</th><th>Mediana 30 dias</th><th>Faixa em 30 dias</th><th>Citações</th><th>Tendência (4 semanas)</th></tr></thead>
            <tbody>
              {d.programas.map((p) => (
                <tr key={p.programa}><td>{p.programa}</td><td>{brlTxt(p.mediana7d)}</td><td>{brlTxt(p.mediana30d)}</td><td>{brlTxt(p.minimo30d)} a {brlTxt(p.maximo30d)}</td><td>{p.citacoes30d}</td><td>{p.tendencia ?? '—'}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  );
}
