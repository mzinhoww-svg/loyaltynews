import { logoDoCadastro } from '../indicadores/_proposta/logos';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CartaoPrograma, Indicador, LinhaDeIndicadores, Selo, SeloExemplo, SeloLogo, EstadoVazio, EstadoErro } from '@ln/ui';
import { PageHead } from '../_components/ui';
import { Abertura, CampoLista, Controles, TopoSecao } from '../_components/secao/Secao';
import { jsonLdString } from '../_lib/jsonld';
import { breadcrumbLd } from '../_lib/seo';
import { tituloSeo } from '../_lib/seo-textos';
import { SITE_URL } from '../_lib/site';
import { lerListaProgramas, programasDeExemplo, programasLigados } from '../_lib/programas';
import { EventosLn } from './_components/EventosLn';
import { lerListaCampanhas } from '../_lib/campanhas-ln';
import { ORDENS, ROTULO_ORDEM, ROTULO_TIPO, TIPOS_PROGRAMA, filtrarProgramas, lerFiltros, urlFiltros } from '@/lib/ln/programas';
import { colunasDoPrograma } from '@/lib/ln/fatos-programa';
import { SelecaoComparar } from './_components/SelecaoComparar';

export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  if (!programasLigados()) return { title: 'Página não encontrada' };
  const f = lerFiltros(await searchParams);
  const filtrada = Boolean(f.tipo || f.clube || f.q || f.ordem !== 'az');
  return {
    title: tituloSeo('Programas de fidelidade no Brasil: compare regras e parceiros'),
    description: 'Compare os programas de fidelidade brasileiros: clubes, regras de acúmulo e resgate, parceiros e histórico de mudanças.',
    alternates: { canonical: '/programas' },
    ...(filtrada ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function ProgramasPage({ searchParams }: Props) {
  if (!programasLigados()) notFound();
  const sp = await searchParams;
  const f = lerFiltros(sp);
  const [d, campanhas] = await Promise.all([lerListaProgramas(), lerListaCampanhas()]);
  if (!d) {
    // Flag ligada e leitura falhou (banco fora do ar): estado de erro com saída, nunca 404 numa página que existe.
    return (
      <div data-estilo="ln" className="lnk-tela">
        <PageHead title="Programas de fidelidade" lead="Regras, clubes, parceiros e mudanças dos programas brasileiros, com a fonte de cada dado." crumbs={[{ label: 'Programas' }]} />
        <EstadoErro href="/programas">Não foi possível carregar os programas agora. Tente de novo em instantes.</EstadoErro>
      </div>
    );
  }
  const exemplo = programasDeExemplo();
  const lista = filtrarProgramas(d.programas, f);
  const semTipo = filtrarProgramas(d.programas, { ...f, tipo: null }); // contagem das abas: o que cada tipo mostra com os outros filtros
  const nomes = Object.fromEntries(d.programas.map((p) => [p.slug, p.nome]));
  const ld = [
    breadcrumbLd([{ nome: 'Início', path: '/' }, { nome: 'Programas' }]),
    { '@context': 'https://schema.org', '@type': 'ItemList', name: 'Programas de fidelidade no Brasil', itemListElement: d.programas.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}/programas/${p.slug}`, name: p.nome })) },
  ];
  return (
    <div data-estilo="ln" className="lnk-tela">
      {exemplo ? null : <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(ld) }} />}
      <EventosLn evento="programas_lista_vista" props={{ filtros_ativos: [f.tipo && `tipo:${f.tipo}`, f.clube && 'clube', f.q && 'busca'].filter(Boolean).join(',') || 'nenhum', ordenacao: f.ordem, n_resultados: lista.length }} />
      <TopoSecao titulo="Programas de fidelidade" lead="Regras, clubes, parceiros e mudanças dos programas brasileiros, com a fonte de cada dado." trilha={[{ label: 'Programas' }]}>
        {d.atualizadoEm ? <Selo tipo="atualizado" data={d.atualizadoEm} /> : null}
        {exemplo ? <SeloExemplo /> : null}
      </TopoSecao>
      <Abertura resposta={d.programas.length ? {
        rotulo: 'Programas comparados', numero: String(d.programas.length),
        titulo: 'Clube, parceiros e validade lado a lado', apoio: 'Marque até quatro para comparar.',
        grafico: (
          <span className="sec-abre__marcas" aria-hidden="true">
            {d.programas.map((p) => ({ p, logo: logoDoCadastro(p) })).filter((x) => x.logo).slice(0, 10).map(({ p, logo }) => <SeloLogo key={p.slug} nome={p.nome} src={logo} />)}
          </span>
        ),
      } : null}>
      <LinhaDeIndicadores rotulo="Números da base">
        <Indicador rotulo="Com clube de assinatura" valor={String(d.programas.filter((p) => p.temClube).length)} />
        <Indicador rotulo="Mudaram em 30 dias" valor={String(d.mudaram30d)} contexto="regras, parceiros, clube ou validade" />
        {campanhas ? <Indicador rotulo="Campanhas ativas" valor={String(campanhas.contagens.ativas)} contexto={<a href="/campanhas">ver o calendário</a>} /> : null}
      </LinhaDeIndicadores>
      </Abertura>

      <Controles
        acao="/programas"
        buscaRotulo="Buscar programas"
        ocultos={{ tipo: f.tipo }}
        ativos={[f.q, f.clube, f.ordem !== 'az'].filter(Boolean).length}
        abas={(
          <nav className="lnk-seg" aria-label="Tipo de programa">
            <a className={!f.tipo ? 'lnk-seg__aba is-ativo' : 'lnk-seg__aba'} aria-current={!f.tipo ? 'page' : undefined} href={urlFiltros({ ...f, tipo: null })}>Todos <span className="lnk-seg__n">({semTipo.length})</span></a>
            {TIPOS_PROGRAMA.filter((t) => d.programas.some((p) => p.tipo === t)).map((t) => (
              <a key={t} className={f.tipo === t ? 'lnk-seg__aba is-ativo' : 'lnk-seg__aba'} aria-current={f.tipo === t ? 'page' : undefined} href={urlFiltros({ ...f, tipo: t })} data-ln-evento="programas_filtro_aplicado" data-ln-props={JSON.stringify({ filtro: 'tipo', valor: t })}>{ROTULO_TIPO[t]} <span className="lnk-seg__n">({semTipo.filter((p) => p.tipo === t).length})</span></a>
            ))}
          </nav>
        )}
        campos={(
          <>
            <div className="lnk-campo is-larga">
              <label className="lnk-campo__rotulo" htmlFor="busca-prog">Buscar por nome</label>
              <input id="busca-prog" className="lnk-entrada" type="search" name="q" defaultValue={f.q} maxLength={60} />
            </div>
            <CampoLista id="ordem-prog" nome="ordem" rotulo="Ordenar" valor={f.ordem} opcoes={ORDENS.filter((o) => o !== 'campanhas').map((o) => ({ valor: o, rotulo: ROTULO_ORDEM[o] }))} />
            <label className="sec-marca"><input type="checkbox" name="clube" value="1" defaultChecked={f.clube} /> Só com clube</label>
          </>
        )}
        resultado={<><strong>{lista.length}</strong> {lista.length === 1 ? 'programa' : 'programas'}</>}
        limpar={f.tipo || f.clube || f.q || f.ordem !== 'az' ? '/programas' : null}
      />

      {lista.length === 0 ? (
        <EstadoVazio titulo={d.programas.length ? 'Nenhum programa com esses filtros' : 'A base de programas está começando'} acao={d.programas.length ? <a className="lnk-btn lnk-btn--quieto" href="/programas">Limpar filtros</a> : undefined}>
          {d.programas.length ? 'Tire um filtro ou busque por outro nome.' : 'A redação está conferindo cada programa e suas fontes. Os primeiros entram em breve.'}
        </EstadoVazio>
      ) : (
        <SelecaoComparar nomes={nomes}>
          <div className="lnk-grade-prog">
            {lista.map((p) => (
              <CartaoPrograma key={p.slug} slug={p.slug} nome={p.nome} tipo={ROTULO_TIPO[p.tipo]} logo={logoDoCadastro(p)} colunas={colunasDoPrograma(p)} href={`/programas/${p.slug}`} />
            ))}
          </div>
        </SelecaoComparar>
      )}
    </div>
  );
}
