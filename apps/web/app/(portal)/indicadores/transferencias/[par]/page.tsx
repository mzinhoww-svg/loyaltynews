import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHead } from '../../../_components/ui';
import { campanhasPublicasAtivas } from '@/lib/campanhas-publicas';
import { bonusTxt, diaTxt, lerPar } from '../../../_lib/campanhas';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ par: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const chave = decodeURIComponent((await params).par);
  const d = campanhasPublicasAtivas() ? await lerPar(chave) : null;
  return d ? { title: `${d.rotulo}: histórico de campanhas`, alternates: { canonical: `/indicadores/transferencias/${encodeURIComponent(chave)}` } } : { title: 'Página não encontrada' };
}

const SITUACAO = { vigente: 'vigente', vigente_estimada: 'vigente (prazo não informado)', encerrada: 'encerrada' } as const;

export default async function ParPage({ params }: Props) {
  if (!campanhasPublicasAtivas()) notFound();
  const d = await lerPar(decodeURIComponent((await params).par));
  if (!d) notFound();
  return (
    <>
      <PageHead
        title={d.rotulo}
        lead="Todas as campanhas registradas deste par nos últimos 24 meses, da mais recente para a mais antiga, com o link da fonte."
        crumbs={[{ label: 'Market Data', href: '/indicadores' }, { label: 'Transferências', href: '/indicadores/transferencias' }, { label: d.rotulo }]}
      />
      <table className="pt-table">
        <thead><tr><th>Vista em</th><th>Bônus</th><th>Até</th><th>Situação</th><th>Nota da oferta</th><th>Fonte</th></tr></thead>
        <tbody>
          {d.campanhas.map((c) => (
            <tr key={`${c.vistaEm}${c.link}`}>
              <td>{diaTxt(c.vistaEm)}</td>
              <td>{bonusTxt(c.bonus)}{c.todosOsParceiros ? ', todos os parceiros' : ''}{c.relampago ? ', relâmpago' : ''}</td>
              <td>{c.ate ? diaTxt(c.ate) : '—'}</td>
              <td>{SITUACAO[c.situacao]}{c.confirmadaPeloPrograma ? ', confirmada pelo programa' : ''}</td>
              <td>{c.nota ?? '—'}</td>
              <td><a href={c.link} target="_blank" rel="noopener noreferrer">abrir</a></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p><Link href="/indicadores/transferencias">Ver todos os pares</Link></p>
    </>
  );
}
