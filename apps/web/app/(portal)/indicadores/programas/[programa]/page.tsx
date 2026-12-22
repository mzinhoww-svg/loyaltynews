import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHead } from '../../../_components/ui';
import { CartaoPar, EstadoEspera, SeloFonte } from '../../../_components/market';
import { campanhasPublicasAtivas } from '@/lib/campanhas-publicas';
import { lerCampanhas } from '../../../_lib/campanhas';
import { tituloSeo } from '../../../_lib/seo-textos';
import { propostaDe } from '../../_proposta/ativa';
import { ProgramaProposta } from '../../_proposta/detalhes';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ programa: string }>; searchParams?: Promise<{ proposta?: string }> };
const ID = /^[a-z0-9]{2,30}$/;

async function carregar(id: string) {
  if (!ID.test(id) || !campanhasPublicasAtivas()) return null;
  const d = await lerCampanhas();
  if (!d) return null;
  const como = (e: 'origem' | 'destino') => d.pares.filter((p) => p[e]?.id === id);
  const nome = d.pares.map((p) => (p.origem?.id === id ? p.origem : p.destino?.id === id ? p.destino : null)).find(Boolean)?.nome;
  return nome ? { d, nome, comoOrigem: como('origem'), comoDestino: como('destino') } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = (await params).programa;
  const c = await carregar(id);
  return c
    ? { title: tituloSeo(`Bônus de transferência ${c.nome}: agora e histórico`), description: `Campanhas de transferência com bônus de ${c.nome} nos últimos 12 meses, quando costumam voltar e o link da fonte.`, alternates: { canonical: `/indicadores/programas/${id}` } }
    : { title: 'Página não encontrada' };
}

export default async function ProgramaPage({ params, searchParams }: Props) {
  const id = (await params).programa;
  const c = await carregar(id);
  if (!c) notFound();
  const proposta = propostaDe((await searchParams)?.proposta);
  if (proposta) return <ProgramaProposta p={proposta} d={c.d} id={id} nome={c.nome} />;
  const agora = c.d.atualizadoEm.slice(0, 10);
  const lista = (titulo: string, ps: typeof c.comoDestino, vazio: string) => (
    <section className="mk-grupo" aria-label={titulo}>
      <h2>{titulo}</h2>
      {ps.length ? <ul className="mk-lista">{ps.map((p) => <CartaoPar key={p.chave} p={p} agora={agora} />)}</ul> : <EstadoEspera titulo="Nada registrado">{vazio}</EstadoEspera>}
    </section>
  );
  return (
    <>
      <PageHead
        title={c.nome}
        lead={`Transferências bonificadas que chegam a ${c.nome} e que saem dele, com o bônus de agora contra os últimos 12 meses.`}
        crumbs={[{ label: 'Market Data', href: '/indicadores' }, { label: c.nome }]}
      />
      <SeloFonte em={c.d.atualizadoEm}>Fonte: campanhas dos programas e do mercado</SeloFonte>
      {lista(`Para ${c.nome}`, c.comoDestino, `Nenhuma campanha para ${c.nome} como destino foi registrada em 12 meses.`)}
      {lista(`De ${c.nome}`, c.comoOrigem, `Nenhuma campanha saindo de ${c.nome} foi registrada em 12 meses.`)}
      <p><Link href="/indicadores/transferencias">Ver todos os pares</Link> · <Link href="/indicadores/metodologia">Metodologia</Link></p>
    </>
  );
}
