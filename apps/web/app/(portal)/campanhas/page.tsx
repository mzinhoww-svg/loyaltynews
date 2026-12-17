import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AvisosFlutuantes, ChipLink, EstadoErro, EstadoVazio, Icone, Selo, SeloExemplo, SegmentadoLinks } from '@ln/ui';
import { contaLigada } from '../_lib/conta-ln';
import { CriarAlerta } from '../conta/_components/AcoesConta';
import { diaSP } from '@ln/intelligence';
import { PageHead } from '../_components/ui';
import { jsonLdString } from '../_lib/jsonld';
import { breadcrumbLd } from '../_lib/seo';
import { SITE_URL } from '../_lib/site';
import { campanhasDeExemplo, campanhasLigadas, lerListaCampanhas } from '../_lib/campanhas-ln';
import { EventosLn } from '../programas/_components/EventosLn';
import { ABAS_PUBLICAS, ROTULO_ABA, ROTULO_TIPO, abaDe, filtrar, gradeDoMes, hrefCampanhas, lerFiltros, ordenar, type FiltrosCampanhas } from '@/lib/ln/campanhas';
import { ListaCampanhas, statusVisual } from './_components/Campanhas';
import { GavetaFiltros } from './_components/GavetaFiltros';

export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const TITULO = 'Calendário de campanhas de pontos e milhas';
const LEAD = 'Promoções de fidelidade com data, histórico e próxima janela prevista.';

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  if (!campanhasLigadas()) return { title: 'Página não encontrada' };
  const f = lerFiltros(await searchParams);
  const filtrada = Boolean(f.programa || f.tipo || f.segmento || f.aba !== 'ativas' || f.vista !== 'lista' || f.mes);
  return {
    title: TITULO,
    description: 'Bônus de transferência, compra de pontos com desconto e clubes: campanhas ativas, próximas e o histórico de cada programa.',
    alternates: { canonical: '/campanhas' },
    ...(filtrada ? { robots: { index: false, follow: true } } : {}),
  };
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DIAS_LONGOS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
function mesVizinho(mes: string, d: number): string {
  const [y, m] = mes.split('-').map(Number) as [number, number];
  const t = new Date(Date.UTC(y, m - 1 + d, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`;
}
const nomeMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;

export default async function CampanhasPage({ searchParams }: Props) {
  if (!campanhasLigadas()) notFound();
  const f = lerFiltros(await searchParams);
  const d = await lerListaCampanhas();
  if (!d) {
    return (
      <div data-estilo="ln" className="lnk-tela">
        <PageHead title={TITULO} lead={LEAD} crumbs={[{ label: 'Campanhas' }]} />
        <EstadoErro href="/campanhas">Não foi possível carregar as campanhas agora. Tente de novo em instantes.</EstadoErro>
      </div>
    );
  }
  const exemplo = campanhasDeExemplo();
  const agora = new Date();
  const filtradas = filtrar(d.campanhas, f);
  const contagens = Object.fromEntries(ABAS_PUBLICAS.map((a) => [a, filtradas.filter((c) => abaDe(c.status) === a).length])) as Record<(typeof ABAS_PUBLICAS)[number], number>;
  const daAba = ordenar(f.aba, filtradas.filter((c) => abaDe(c.status) === f.aba));
  const nFiltros = [f.programa, f.tipo, f.segmento].filter(Boolean).length;
  const com = (x: Partial<FiltrosCampanhas>) => hrefCampanhas({ ...f, ...x });
  const mes = f.mes ?? diaSP(agora).slice(0, 7);
  const grade = f.vista === 'mes' ? gradeDoMes(mes, filtradas, agora) : [];
  const doMes = ordenar('proximas', [...new Map(grade.flat().flatMap((c) => c.campanhas).map((c) => [c.slug, c])).values()]);
  const ld = [
    breadcrumbLd([{ nome: 'Início', path: '/' }, { nome: 'Campanhas' }]),
    { '@context': 'https://schema.org', '@type': 'WebPage', name: TITULO, url: `${SITE_URL}/campanhas`, dateModified: d.atualizadoEm },
  ];

  return (
    <div data-estilo="ln" className="lnk-tela">
      {exemplo ? null : <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(ld) }} />}
      <EventosLn evento="campanhas_lista_vista" props={{ aba: f.aba, visao: f.vista, filtros_ativos: [f.programa && 'programa', f.tipo && `tipo:${f.tipo}`, f.segmento && 'segmento'].filter(Boolean).join(',') || 'nenhum', n_resultados: daAba.length }} />
      <PageHead title={TITULO} lead={LEAD} crumbs={[{ label: 'Campanhas' }]} />
      <div className="lnk-linha" style={{ gap: 8, alignItems: 'center' }}>
        <Selo tipo="atualizado" data={d.atualizadoEm} />
        {exemplo ? <SeloExemplo /> : null}
        {contaLigada() ? (f.tipo
          ? <AvisosFlutuantes><CriarAlerta tipo={f.tipo} /></AvisosFlutuantes>
          : <a className="lnk-btn lnk-btn--quieto" href="/conta#alertas"><Icone nome="bell-ring" tamanho={16} />Criar alerta</a>) : null}
      </div>

      <div className="lnk-linha" style={{ gap: 12, justifyContent: 'space-between', alignItems: 'center' }}>
        {f.vista === 'lista' ? (
          <SegmentadoLinks rotulo="Situação das campanhas" ativa={f.aba}
            abas={ABAS_PUBLICAS.map((a) => ({ id: a, rotulo: ROTULO_ABA[a], contagem: a === 'historico' ? undefined : contagens[a] }))}
            hrefs={Object.fromEntries(ABAS_PUBLICAS.map((a) => [a, com({ aba: a })]))} />
        ) : <span />}
        <SegmentadoLinks rotulo="Forma de ver" ativa={f.vista}
          abas={[{ id: 'lista', rotulo: 'Lista' }, { id: 'mes', rotulo: 'Mês' }]}
          hrefs={{ lista: com({ vista: 'lista', mes: null }), mes: com({ vista: 'mes' }) }} />
      </div>

      <section aria-labelledby="filtros-titulo">
        <h2 id="filtros-titulo" className="lnk-sr">Filtros</h2>
        <GavetaFiltros ativos={nFiltros}>
          <form method="get" action="/campanhas" className="lnk-linha" style={{ gap: 12, alignItems: 'flex-end' }}>
            {f.aba !== 'ativas' ? <input type="hidden" name="aba" value={f.aba} /> : null}
            {f.vista === 'mes' ? <input type="hidden" name="vista" value="mes" /> : null}
            {f.mes ? <input type="hidden" name="mes" value={f.mes} /> : null}
            <div className="lnk-campo" style={{ flex: '1 1 180px' }}>
              <label className="lnk-campo__rotulo" htmlFor="f-programa">Programa</label>
              <select id="f-programa" className="lnk-entrada" name="programa" defaultValue={f.programa ?? ''}>
                <option value="">Todos</option>
                {d.opcoes.programas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </select>
            </div>
            <div className="lnk-campo" style={{ flex: '1 1 180px' }}>
              <label className="lnk-campo__rotulo" htmlFor="f-tipo">Tipo</label>
              <select id="f-tipo" className="lnk-entrada" name="tipo" defaultValue={f.tipo ?? ''}>
                <option value="">Todos</option>
                {d.opcoes.tipos.map((t) => <option key={t} value={t}>{ROTULO_TIPO[t]}</option>)}
              </select>
            </div>
            {d.opcoes.segmentos.length ? (
              <div className="lnk-campo" style={{ flex: '1 1 180px' }}>
                <label className="lnk-campo__rotulo" htmlFor="f-segmento">Segmento</label>
                <select id="f-segmento" className="lnk-entrada" name="segmento" defaultValue={f.segmento ?? ''}>
                  <option value="">Todos</option>
                  {d.opcoes.segmentos.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            ) : null}
            <button className="lnk-btn lnk-btn--acao" type="submit" data-ln-evento="campanhas_filtro_aplicado" data-ln-props={JSON.stringify({ filtro: 'formulario' })}>Ver resultados</button>
          </form>
        </GavetaFiltros>
        {nFiltros ? (
          <div role="group" aria-label="Filtros ativos" className="lnk-linha" style={{ gap: 8, marginTop: 12 }}>
            {f.programa ? <ChipLink href={com({ programa: null })} ativo>{d.opcoes.programas.find((p) => p.id === f.programa)?.nome ?? f.programa} ✕</ChipLink> : null}
            {f.tipo ? <ChipLink href={com({ tipo: null })} ativo>{ROTULO_TIPO[f.tipo]} ✕</ChipLink> : null}
            {f.segmento ? <ChipLink href={com({ segmento: null })} ativo>{f.segmento} ✕</ChipLink> : null}
            <a className="lnk-chip-limpar" href={hrefCampanhas({ aba: f.aba, vista: f.vista, mes: f.mes })}>Limpar filtros</a>
          </div>
        ) : null}
      </section>

      {f.vista === 'mes' ? (
        <section aria-labelledby="mes-titulo" className="lnk-pilha" style={{ gap: 12 }}>
          <div className="lnk-linha" style={{ gap: 8, alignItems: 'center' }}>
            <a className="lnk-btn lnk-btn--quieto" href={com({ mes: mesVizinho(mes, -1) })} aria-label={`Mês anterior: ${nomeMes(mesVizinho(mes, -1))}`}><Icone nome="chevron-left" tamanho={16} /></a>
            <h2 id="mes-titulo" style={{ margin: 0, minWidth: 200, textAlign: 'center' }}>{nomeMes(mes)}</h2>
            <a className="lnk-btn lnk-btn--quieto" href={com({ mes: mesVizinho(mes, 1) })} aria-label={`Próximo mês: ${nomeMes(mesVizinho(mes, 1))}`}><Icone nome="chevron-right" tamanho={16} /></a>
          </div>
          <div className="lnk-cal-bloco">
            <table className="lnk-cal">
              <caption className="lnk-sr">Campanhas em {nomeMes(mes)}</caption>
              <thead><tr>{DIAS.map((x, i) => <th key={x} scope="col"><abbr title={DIAS_LONGOS[i]}>{x}</abbr></th>)}</tr></thead>
              <tbody>
                {grade.map((sem, i) => (
                  <tr key={i}>
                    {sem.map((cel, j) => cel.dia ? (
                      <td key={cel.dia} className={cel.hoje ? 'is-hoje' : undefined}>
                        <span className="lnk-cal__dia">{Number(cel.dia.slice(8))}{cel.hoje ? <span className="lnk-sr"> (hoje)</span> : null}</span>
                        {cel.campanhas.slice(0, 3).map((c) => (
                          <a key={c.slug} className={`lnk-cal__item is-${statusVisual(c.status)}`} href={`/campanhas/${c.slug}`} title={c.titulo}>{c.titulo}</a>
                        ))}
                        {cel.campanhas.length > 3 ? <span className="lnk-cal__mais">+{cel.campanhas.length - 3}</span> : null}
                      </td>
                    ) : <td key={`v${j}`} className="is-vazio" aria-hidden="true" />)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="lnk-so-celular">
            {doMes.length ? <ListaCampanhas campanhas={doMes} /> : <p className="lnk-ajuda">Nenhuma campanha em {nomeMes(mes)}.</p>}
          </div>
        </section>
      ) : daAba.length === 0 ? (
        <EstadoVazio
          titulo={nFiltros ? 'Nenhuma campanha com esses filtros' : f.aba === 'ativas' ? 'Nenhuma campanha ativa agora' : f.aba === 'proximas' ? 'Nenhuma campanha anunciada para os próximos dias' : 'Ainda não há histórico'}
          acao={nFiltros ? <a className="lnk-btn lnk-btn--quieto" href={hrefCampanhas({ aba: f.aba })}>Limpar filtros</a> : f.aba !== 'historico' ? <a className="lnk-btn lnk-btn--quieto" href={com({ aba: 'historico' })}>Ver o histórico</a> : undefined}
        >
          {nFiltros ? 'Tire um filtro para ver mais campanhas.' : 'A redação acompanha os programas todos os dias. Quando uma campanha começar, ela aparece aqui.'}
        </EstadoVazio>
      ) : (
        <section aria-label={ROTULO_ABA[f.aba]}>
          <p role="status" aria-live="polite" className="lnk-ajuda" style={{ marginTop: 0 }}>{daAba.length} {daAba.length === 1 ? 'campanha' : 'campanhas'}</p>
          <ListaCampanhas campanhas={daAba} />
        </section>
      )}
    </div>
  );
}
