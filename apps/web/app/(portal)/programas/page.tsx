import { logoDoCadastro } from '../indicadores/_proposta/logos';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CartaoPrograma, ChipLink, Indicador, LinhaDeIndicadores, Selo, SeloExemplo, EstadoVazio, EstadoErro } from '@ln/ui';
import { PageHead } from '../_components/ui';
import { jsonLdString } from '../_lib/jsonld';
import { breadcrumbLd } from '../_lib/seo';
import { tituloSeo } from '../_lib/seo-textos';
import { SITE_URL } from '../_lib/site';
import { lerListaProgramas, programasDeExemplo, programasLigados } from '../_lib/programas';
import { EventosLn } from './_components/EventosLn';
import { lerListaCampanhas } from '../_lib/campanhas-ln';
import { ORDENS, ROTULO_ORDEM, ROTULO_TIPO, TIPOS_PROGRAMA, filtrarProgramas, lerFiltros, urlFiltros, type ProgramaPublico } from '@/lib/ln/programas';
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

/** Primeira frase completa da regra de validade: a frase inteira, nunca cortada no meio. O texto completo está na ficha do programa. */
const primeiraFrase = (t: string): string => t.match(/^.*?[.!?](?=\s+\p{Lu}|\s*$)/su)?.[0] ?? t;

function fatos(p: ProgramaPublico): string[] {
  const f: string[] = [];
  if (p.temClube !== null) f.push(p.temClube ? `Clube${p.nomeClube ? `: ${p.nomeClube}` : ''}` : 'Sem clube de assinatura');
  if (p.parceiros.length) f.push(`Transfere para ${p.parceiros.length} ${p.parceiros.length === 1 ? 'parceiro' : 'parceiros'}`);
  if (p.validade) f.push(primeiraFrase(p.validade));
  if (!f.length && p.empresa) f.push(p.empresa);
  return f;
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
  const nomes = Object.fromEntries(d.programas.map((p) => [p.slug, p.nome]));
  const ld = [
    breadcrumbLd([{ nome: 'Início', path: '/' }, { nome: 'Programas' }]),
    { '@context': 'https://schema.org', '@type': 'ItemList', name: 'Programas de fidelidade no Brasil', itemListElement: d.programas.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}/programas/${p.slug}`, name: p.nome })) },
  ];
  return (
    <div data-estilo="ln" className="lnk-tela">
      {exemplo ? null : <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(ld) }} />}
      <EventosLn evento="programas_lista_vista" props={{ filtros_ativos: [f.tipo && `tipo:${f.tipo}`, f.clube && 'clube', f.q && 'busca'].filter(Boolean).join(',') || 'nenhum', ordenacao: f.ordem, n_resultados: lista.length }} />
      <PageHead title="Programas de fidelidade" lead="Regras, clubes, parceiros e mudanças dos programas brasileiros, com a fonte de cada dado." crumbs={[{ label: 'Programas' }]} />
      <div className="lnk-linha" style={{ gap: 8 }}>
        {d.atualizadoEm ? <Selo tipo="atualizado" data={d.atualizadoEm} /> : null}
        {exemplo ? <SeloExemplo /> : null}
      </div>
      <LinhaDeIndicadores rotulo="Números da base">
        <Indicador rotulo="Programas monitorados" valor={String(d.programas.length)} />
        <Indicador rotulo="Mudaram em 30 dias" valor={String(d.mudaram30d)} contexto="regras, parceiros, clube ou validade" />
        {campanhas ? <Indicador rotulo="Campanhas ativas" valor={String(campanhas.contagens.ativas)} contexto={<a href="/campanhas">ver o calendário</a>} /> : null}
      </LinhaDeIndicadores>

      <section aria-labelledby="filtros-titulo" className="lnk-pilha" style={{ gap: 12 }}>
        <h2 id="filtros-titulo" className="lnk-sr">Filtros</h2>
        <nav className="lnk-seg" aria-label="Tipo de programa" style={{ overflowX: 'auto' }}>
          <a className={!f.tipo ? 'lnk-seg__aba is-ativo' : 'lnk-seg__aba'} aria-current={!f.tipo ? 'page' : undefined} href={urlFiltros({ ...f, tipo: null })}>Todos</a>
          {TIPOS_PROGRAMA.filter((t) => d.programas.some((p) => p.tipo === t)).map((t) => (
            <a key={t} className={f.tipo === t ? 'lnk-seg__aba is-ativo' : 'lnk-seg__aba'} aria-current={f.tipo === t ? 'page' : undefined} href={urlFiltros({ ...f, tipo: t })} data-ln-evento="programas_filtro_aplicado" data-ln-props={JSON.stringify({ filtro: 'tipo', valor: t })}>{ROTULO_TIPO[t]}</a>
          ))}
        </nav>
        <form method="get" action="/programas" role="search" aria-label="Buscar programas" className="lnk-linha" style={{ gap: 12, alignItems: 'flex-end' }}>
          {f.tipo ? <input type="hidden" name="tipo" value={f.tipo} /> : null}
          {f.clube ? <input type="hidden" name="clube" value="1" /> : null}
          <div className="lnk-campo" style={{ flex: '1 1 220px' }}>
            <label className="lnk-campo__rotulo" htmlFor="busca-prog">Buscar por nome</label>
            <input id="busca-prog" className="lnk-entrada" type="search" name="q" defaultValue={f.q} maxLength={60} />
          </div>
          <div className="lnk-campo" style={{ flex: '0 1 220px' }}>
            <label className="lnk-campo__rotulo" htmlFor="ordem-prog">Ordenar</label>
            <select id="ordem-prog" className="lnk-entrada" name="ordem" defaultValue={f.ordem}>
              {ORDENS.filter((o) => o !== 'campanhas').map((o) => <option key={o} value={o}>{ROTULO_ORDEM[o]}</option>)}
            </select>
          </div>
          <button className="lnk-btn lnk-btn--acao" type="submit">Aplicar</button>
        </form>
        <div role="group" aria-label="Mais filtros" className="lnk-linha" style={{ gap: 8 }}>
          <ChipLink href={urlFiltros({ ...f, clube: !f.clube })} ativo={f.clube}>Tem clube</ChipLink>
          {f.tipo || f.clube || f.q || f.ordem !== 'az' ? <a className="lnk-chip-limpar" href="/programas">Limpar filtros</a> : null}
        </div>
        <p role="status" aria-live="polite" className="lnk-ajuda">{lista.length} {lista.length === 1 ? 'programa' : 'programas'}</p>
      </section>

      {lista.length === 0 ? (
        <EstadoVazio titulo={d.programas.length ? 'Nenhum programa com esses filtros' : 'A base de programas está começando'} acao={d.programas.length ? <a className="lnk-btn lnk-btn--quieto" href="/programas">Limpar filtros</a> : undefined}>
          {d.programas.length ? 'Tire um filtro ou busque por outro nome.' : 'A redação está conferindo cada programa e suas fontes. Os primeiros entram em breve.'}
        </EstadoVazio>
      ) : (
        <SelecaoComparar nomes={nomes}>
          <div className="lnk-grade-prog">
            {lista.map((p) => (
              <CartaoPrograma key={p.slug} slug={p.slug} nome={p.nome} tipo={ROTULO_TIPO[p.tipo]} logo={logoDoCadastro(p)} fatos={fatos(p)} href={`/programas/${p.slug}`} />
            ))}
          </div>
        </SelecaoComparar>
      )}
    </div>
  );
}
