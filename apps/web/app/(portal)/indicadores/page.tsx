import type { Metadata } from 'next';
import Link from 'next/link';
import { EmptyState, PageHead } from '../_components/ui';
import { PaginaLd } from '../_components/PaginaLd';
import { marketDataAtivo } from '@/lib/campanhas-publicas';
import { lerCampanhas, lerCartoes, lerMilheiro } from '../_lib/campanhas';
import { CartaoPar, SeloFonte } from '../_components/market';
import { tituloSeo } from '../_lib/seo-textos';
import { propostaDe } from './_proposta/ativa';
import { HubA, HubB, HubC } from './_proposta/hub';

export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return {
    title: tituloSeo('Market Data: bônus de pontos, milheiro e cartões'),
    description: 'Bônus de transferência por programa, valor do milheiro e cartões que mais pontuam, com metodologia, fonte e data de atualização.',
    alternates: { canonical: '/indicadores' },
    robots: marketDataAtivo() ? undefined : { index: false, follow: true },
  };
}

type Props = { searchParams?: Promise<{ proposta?: string }> };

export default async function IndicadoresPage({ searchParams }: Props) {
  const ativo = marketDataAtivo();
  // produto sem dado publicável não aparece na lista: o leitor não clica em tela vazia
  const [mil, car, camp] = ativo ? await Promise.all([lerMilheiro(), lerCartoes(), lerCampanhas()]) : [null, null, null];
  const proposta = ativo ? propostaDe((await searchParams)?.proposta) : null;
  const ld = <PaginaLd tipo="CollectionPage" nome="Loyalty Market Data" path="/indicadores" trilha={[{ label: 'Market Data' }]} />;
  if (proposta) {
    const H = { a: HubA, b: HubB, c: HubC }[proposta];
    return <>{ld}<H camp={camp} mil={mil} car={car} /></>;
  }
  const noAr = (camp?.pares ?? []).filter((p) => p.vigente).sort((a, b) => (b.vigente?.bonus ?? 0) - (a.vigente?.bonus ?? 0)).slice(0, 6);
  const programas = [...new Map((camp?.pares ?? []).flatMap((p) => [p.origem, p.destino]).filter((x): x is { id: string; nome: string } => !!x).map((x) => [x.id, x.nome])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
  return (
    <>
      {ld}
      <PageHead
        title="Loyalty Market Data"
        lead="Indicadores com metodologia, fonte e data de atualização."
        crumbs={[{ label: 'Market Data' }]}
      />
      {ativo ? (
        <>
          <section className="mk-grupo" aria-label="No ar agora">
            <h2>No ar agora</h2>
            {noAr.length ? (
              <>
                <ul className="mk-lista">{noAr.map((p) => <CartaoPar key={p.chave} p={p} agora={camp!.atualizadoEm.slice(0, 10)} />)}</ul>
                <SeloFonte em={camp!.atualizadoEm}>Fonte: campanhas dos programas e do mercado</SeloFonte>
                <p><Link href="/indicadores/transferencias">Ver todos os pares</Link></p>
              </>
            ) : <p className="pt-meta">Nenhuma transferência bonificada registrada no ar neste momento. Veja o histórico por par para saber quando costuma voltar.</p>}
          </section>
          {programas.length ? (
            <nav className="mk-filtros" aria-label="Ver por programa">
              <span>Por programa:</span>
              {programas.map(([id, nome]) => <Link key={id} className="mk-pilula" href={`/indicadores/programas/${id}`}>{nome}</Link>)}
            </nav>
          ) : null}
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
