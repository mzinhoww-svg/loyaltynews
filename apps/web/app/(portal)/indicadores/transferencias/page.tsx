import type { Metadata } from 'next';
import { linkFiltro } from '@ln/ui';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHead } from '../../_components/ui';
import { PaginaLd } from '../../_components/PaginaLd';
import { CartaoPar, EstadoEspera, SeloFonte, diaMes } from '../../_components/market';
import { campanhasPublicasAtivas } from '@/lib/campanhas-publicas';
import { bonusTxt, diaTxt, lerCampanhas } from '../../_lib/campanhas';
import { robotsDoFiltro } from '../../_lib/lista-vazia';
import { tituloSeo } from '../../_lib/seo-textos';
import { propostaDe } from '../_proposta/ativa';
import { TransferenciasProposta, lerFiltrosTransf } from '../_proposta/transferencias';

export const dynamic = 'force-dynamic';
type Props = { searchParams?: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const sp = (await searchParams) ?? {};
  return {
    title: tituloSeo('Bônus de transferência de pontos hoje, por programa'),
    description: 'Transferências bonificadas entre bancos e programas de milhas: o bônus de agora comparado com os últimos 12 meses, quando costuma voltar e a fonte.',
    alternates: { canonical: '/indicadores/transferencias' },
    ...robotsDoFiltro([sp.origem, sp.destino, sp.situacao, sp.ordem]),
  };
}

const contar = (n: number, nome: string): string => `${n} ${nome}${n === 1 ? '' : 's'}`;

export default async function TransferenciasPage({ searchParams }: Props) {
  if (!campanhasPublicasAtivas()) notFound();
  const sp = (await searchParams) ?? {};
  const filtro = String(sp.origem ?? '').slice(0, 30);
  const d = await lerCampanhas();
  const ld = <PaginaLd tipo="CollectionPage" nome="Transferências bonificadas" path="/indicadores/transferencias" trilha={[{ label: 'Market Data', href: '/indicadores' }, { label: 'Transferências' }]} />;
  const proposta = propostaDe(sp.proposta);
  if (proposta && d) {
    const q = new URLSearchParams(Object.entries(sp).filter((e): e is [string, string] => typeof e[1] === 'string' && e[0] !== 'proposta')).toString();
    return <>{ld}<TransferenciasProposta p={proposta} d={d} f={lerFiltrosTransf(sp)} sp={q ? `?${q}` : ''} /></>;
  }
  if (!d) {
    return (
      <>
        {ld}
        <PageHead title="Transferências bonificadas" lead="Para cada par de programas, o bônus de agora comparado com os últimos 12 meses." crumbs={[{ label: 'Market Data', href: '/indicadores' }, { label: 'Transferências' }]} />
        <EstadoEspera titulo="Histórico indisponível no momento">Tente de novo em alguns minutos.</EstadoEspera>
      </>
    );
  }
  const origens = [...new Map(d.pares.filter((p) => p.origem).map((p) => [p.origem!.id, p.origem!.nome])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
  const pares = filtro ? d.pares.filter((p) => p.origem?.id === filtro) : d.pares;
  const noAr = pares.filter((p) => p.vigente).sort((a, b) => (b.vigente?.bonus ?? 0) - (a.vigente?.bonus ?? 0));
  const voltam = pares.filter((p) => !p.vigente && p.veredito.estado !== 'aprendendo').sort((a, b) => b.campanhas12m - a.campanhas12m);
  const aprendendo = pares.filter((p) => !p.vigente && p.veredito.estado === 'aprendendo');
  const agora = diaTxt(d.atualizadoEm);
  return (
    <>
      {ld}
      <PageHead
        title="Transferências bonificadas"
        lead="Para cada par, o bônus de agora comparado com os últimos 12 meses: vale a pena ou é melhor esperar."
        crumbs={[{ label: 'Market Data', href: '/indicadores' }, { label: 'Transferências' }]}
      />
      <SeloFonte em={d.atualizadoEm}>Fonte: campanhas dos programas e do mercado, com link em cada par</SeloFonte>
      <p className="pt-meta"><Link href="/indicadores/metodologia">Como lemos cada campanha</Link>. A chance de novo bônus vem da frequência do próprio par e só aparece com 3 ou mais campanhas em 12 meses.</p>

      {origens.length > 1 ? (
        <nav className="mk-filtros" aria-label="Filtrar por origem">
          <span>Origem:</span>
          <Link className="mk-pilula" href="/indicadores/transferencias" aria-current={!filtro ? 'true' : undefined}>Todas</Link>
          {origens.map(([id, nome]) => <Link key={id} className="mk-pilula" {...linkFiltro(`/indicadores/transferencias?origem=${encodeURIComponent(id)}`)} aria-current={filtro === id ? 'true' : undefined}>{nome}</Link>)}
        </nav>
      ) : null}

      {pares.length === 0 ? (
        <EstadoEspera titulo="Nenhuma campanha para este filtro">Escolha outra origem ou volte a ver todas. Os pares aparecem aqui assim que a primeira campanha for registrada.</EstadoEspera>
      ) : null}

      {noAr.length ? (
        <section className="mk-grupo" aria-label="No ar agora">
          <h2>No ar agora</h2>
          <ul className="mk-lista">{noAr.map((p) => <CartaoPar key={p.chave} p={p} agora={agora} />)}</ul>
        </section>
      ) : null}
      {voltam.length ? (
        <section className="mk-grupo" aria-label="Sem campanha agora">
          <h2>Sem campanha agora</h2>
          <p className="pt-meta">Pares que já tiveram bônus. Abra um para ver quando costuma voltar.</p>
          <ul className="mk-lista">{voltam.map((p) => <CartaoPar key={p.chave} p={p} agora={agora} />)}</ul>
        </section>
      ) : null}
      {aprendendo.length ? (
        <section className="mk-grupo" aria-label="Histórico ainda curto">
          <h2>Histórico ainda curto</h2>
          <p className="pt-meta">Poucas campanhas registradas: ainda não dá para comparar. Mostramos o que existe, sem estimativa.</p>
          <ul className="mk-lista">{aprendendo.map((p) => <CartaoPar key={p.chave} p={p} agora={agora} />)}</ul>
        </section>
      ) : null}

      {d.indice ? (
        <section className="mk-grupo mk-tabela-pares" aria-label="Índice de agressividade">
          <h2>Quem mais ofereceu bônus na semana de {diaTxt(d.indice.semana)}</h2>
          <table className="pt-table">
            <thead><tr><th>#</th><th>Programa</th><th>Índice (100 = semana mais forte das últimas 12)</th><th>Campanhas</th></tr></thead>
            <tbody>{d.indice.linhas.map((l) => <tr key={l.programa}><td>{l.posicao}</td><td>{l.programa}</td><td>{l.indice}</td><td>{l.campanhas}</td></tr>)}</tbody>
          </table>
        </section>
      ) : null}

      {d.mapa.ligacoes.length ? (
        <section className="mk-grupo mk-tabela-pares" aria-label="Mapa de parcerias">
          <h2>Parcerias de transferência</h2>
          <table className="pt-table">
            <thead><tr><th>De</th><th>Para</th><th>Bônus em 12 meses</th><th>Último bônus</th><th>Última vez</th><th>Paridade padrão</th></tr></thead>
            <tbody>
              {d.mapa.ligacoes.map((e) => (
                <tr key={`${e.origem}>${e.destino}`}>
                  <td>{e.origem}</td><td>{e.destino}</td><td>{e.bonus12m}</td><td>{bonusTxt(e.ultimoBonus)}</td><td>{e.ultimaVez ? `${diaMes(e.ultimaVez)}/${e.ultimaVez.slice(0, 4)}` : '—'}</td>
                  <td>{e.paridade ? <a href={e.paridade.fonte} target="_blank" rel="noopener noreferrer">{contar(e.paridade.pontos, 'ponto')} = {contar(e.paridade.milhas, 'milha')}</a> : 'não conferida'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
    </>
  );
}
