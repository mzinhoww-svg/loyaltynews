import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AvisosFlutuantes, ChipLink, EstadoErro, EstadoVazio, Icone, Indicador, LinhaDeIndicadores, Selo, SeloExemplo, SegmentadoLinks, linkFiltro } from '@ln/ui';
import { contaLigada } from '../_lib/conta-ln';
import { CriarAlerta } from '../conta/_components/AcoesConta';
import { diaSP } from '@ln/intelligence';
import { PageHead } from '../_components/ui';
import { SubmenuCampanhas } from './_components/SubmenuCampanhas';
import { jsonLdString } from '../_lib/jsonld';
import { breadcrumbLd } from '../_lib/seo';
import { tituloSeo } from '../_lib/seo-textos';
import { SITE_URL } from '../_lib/site';
import { campanhasDeExemplo, campanhasLigadas, lerListaCampanhas } from '../_lib/campanhas-ln';
import { EventosLn } from '../programas/_components/EventosLn';
import { ABAS_PUBLICAS, ROTULO_ABA, ROTULO_TIPO, abaDe, filtrar, gradeDoMes, hrefCampanhas, lerFiltros, ordenar, type FiltrosCampanhas } from '@/lib/ln/campanhas';
import { ListaCampanhas, Logos, programasDa, textoPrazo } from './_components/Campanhas';
import { CalendarioMes } from './_components/CalendarioMes';
import { acessoPremium } from '@/lib/ln/acesso-premium';
import { Abertura, CampoLista, Controles, TopoSecao } from '../_components/secao/Secao';

export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const TITULO = 'Calendário de campanhas de pontos e milhas';
const LEAD = 'Promoções de fidelidade com data, histórico e próxima janela prevista.';

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  if (!campanhasLigadas()) return { title: 'Página não encontrada' };
  const f = lerFiltros(await searchParams);
  const filtrada = Boolean(f.programa || f.tipo || f.segmento || f.aba !== 'ativas' || f.vista !== 'lista' || f.mes);
  return {
    title: tituloSeo('Promoções de pontos e milhas: calendário de campanhas'),
    description: 'Bônus de transferência, compra de pontos com desconto e clubes: campanhas ativas, próximas e o histórico de cada programa.',
    alternates: { canonical: '/campanhas' },
    ...(filtrada ? { robots: { index: false, follow: true } } : {}),
  };
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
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
  // Função premium (decisão do dono, 17/12/2026), aberta para todos por enquanto: o corte, quando houver cobrança, entra em acessoPremium.
  const acesso = acessoPremium('campanhas');
  const agora = new Date();
  const filtradas = filtrar(d.campanhas, f);
  const contagens = Object.fromEntries(ABAS_PUBLICAS.map((a) => [a, filtradas.filter((c) => abaDe(c.status) === a).length])) as Record<(typeof ABAS_PUBLICAS)[number], number>;
  const daAba = ordenar(f.aba, filtradas.filter((c) => abaDe(c.status) === f.aba));
  const nFiltros = [f.programa, f.tipo, f.segmento].filter(Boolean).length;
  const com = (x: Partial<FiltrosCampanhas>) => hrefCampanhas({ ...f, ...x });
  const mes = f.mes ?? diaSP(agora).slice(0, 7);
  const grade = f.vista === 'mes' ? gradeDoMes(mes, filtradas, agora) : [];
  const doMes = ordenar('proximas', [...new Map(grade.flat().flatMap((c) => c.campanhas).map((c) => [c.slug, c])).values()]);
  const hoje = diaSP(agora);
  const ativas = d.campanhas.filter((c) => c.status === 'ativa');
  const terminam = ativas.filter((c) => c.prazoDias !== null && c.prazoDias <= 7);
  const semFim = ativas.filter((c) => !c.fim).length;
  const maiorBonus = ativas.filter((c) => c.tipo === 'transfer_bonus' && c.bonus !== null).sort((a, b) => (b.bonus ?? 0) - (a.bonus ?? 0))[0];
  const novas = ativas.filter((c) => agora.getTime() - Date.parse(c.inicio) <= 7 * 86_400_000).length;
  const ld = [
    breadcrumbLd([{ nome: 'Início', path: '/' }, { nome: 'Campanhas' }]),
    { '@context': 'https://schema.org', '@type': 'WebPage', name: TITULO, url: `${SITE_URL}/campanhas`, dateModified: d.atualizadoEm },
  ];

  return (
    <div data-estilo="ln" className="lnk-tela">
      {exemplo ? null : <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(ld) }} />}
      <EventosLn evento="campanhas_lista_vista" props={{ aba: f.aba, visao: f.vista, filtros_ativos: [f.programa && 'programa', f.tipo && `tipo:${f.tipo}`, f.segmento && 'segmento'].filter(Boolean).join(',') || 'nenhum', n_resultados: daAba.length }} />
      <TopoSecao titulo={TITULO} lead={LEAD} trilha={[{ label: 'Campanhas' }]}>
        <Selo tipo="atualizado" data={d.atualizadoEm} />
        {acesso.premium ? (
          <span className="lnc-premium" title="Recurso premium da LoyaltyNews, aberto para todos por enquanto.">
            <Icone nome="star" tamanho={14} />Premium{acesso.motivo === 'aberto' ? <small>· aberto por enquanto</small> : null}
          </span>
        ) : null}
        {exemplo ? <SeloExemplo /> : null}
        {contaLigada() ? (f.tipo
          ? <AvisosFlutuantes><CriarAlerta tipo={f.tipo} /></AvisosFlutuantes>
          : <a className="lnk-btn lnk-btn--quieto" href="/conta#alertas"><Icone nome="bell-ring" tamanho={16} />Criar alerta</a>) : null}
      </TopoSecao>
      <SubmenuCampanhas ativo="calendario" />
      <Abertura resposta={maiorBonus ? {
        rotulo: 'Maior bônus de transferência no ar', antes: 'até', numero: `${maiorBonus.bonus}%`, marca: <Logos c={maiorBonus} />,
        titulo: <a href={`/campanhas/${maiorBonus.slug}`}>{programasDa(maiorBonus).map((p) => p.nome).join(' → ')}</a>, apoio: textoPrazo(maiorBonus),
      } : null}>
      <LinhaDeIndicadores rotulo="Campanhas agora">
        <Indicador rotulo="Ativas agora" valor={String(ativas.length)} />
        <Indicador rotulo="Terminam em 7 dias" valor={String(terminam.length)} contexto={semFim ? `${semFim} sem fim informado` : undefined} />
        {maiorBonus ? null : <Indicador rotulo="Maior bônus de transferência" valor="Nenhum no ar" />}
        <Indicador rotulo="Começaram em 7 dias" valor={String(novas)} />
      </LinhaDeIndicadores>
      </Abertura>

      <Controles
        acao="/campanhas"
        ocultos={{ aba: f.aba !== 'ativas' ? f.aba : null, vista: f.vista === 'mes' ? 'mes' : null, mes: f.mes }}
        ativos={nFiltros}
        evento="campanhas_filtro_aplicado"
        abas={f.vista === 'lista' ? (
          <SegmentadoLinks rotulo="Situação das campanhas" ativa={f.aba}
            abas={ABAS_PUBLICAS.map((a) => ({ id: a, rotulo: ROTULO_ABA[a], contagem: a === 'historico' ? undefined : contagens[a] }))}
            hrefs={Object.fromEntries(ABAS_PUBLICAS.map((a) => [a, com({ aba: a })]))} />
        ) : undefined}
        vista={(
          <SegmentadoLinks rotulo="Forma de ver" ativa={f.vista}
            abas={[{ id: 'lista', rotulo: 'Lista' }, { id: 'mes', rotulo: 'Mês' }]}
            hrefs={{ lista: com({ vista: 'lista', mes: null }), mes: com({ vista: 'mes' }) }} />
        )}
        campos={(
          <>
            <CampoLista id="f-programa" nome="programa" rotulo="Programa" todos="Todos" valor={f.programa} opcoes={d.opcoes.programas.map((p) => ({ valor: p.id, rotulo: p.nome }))} />
            <CampoLista id="f-tipo" nome="tipo" rotulo="Tipo" todos="Todos" valor={f.tipo} opcoes={d.opcoes.tipos.map((t) => ({ valor: t, rotulo: ROTULO_TIPO[t] }))} />
            {d.opcoes.segmentos.length ? <CampoLista id="f-segmento" nome="segmento" rotulo="Segmento" todos="Todos" valor={f.segmento} opcoes={d.opcoes.segmentos.map((x) => ({ valor: x, rotulo: x }))} /> : null}
          </>
        )}
        resultado={f.vista === 'mes' ? <><strong>{doMes.length}</strong> {doMes.length === 1 ? 'campanha' : 'campanhas'} em {nomeMes(mes)}</> : <><strong>{daAba.length}</strong> {daAba.length === 1 ? 'campanha' : 'campanhas'}</>}
        chips={nFiltros ? (
          <span role="group" aria-label="Filtros ativos" className="lnk-linha" style={{ gap: 8 }}>
            {f.programa ? <ChipLink href={com({ programa: null })} ativo>{d.opcoes.programas.find((p) => p.id === f.programa)?.nome ?? f.programa} ✕</ChipLink> : null}
            {f.tipo ? <ChipLink href={com({ tipo: null })} ativo>{ROTULO_TIPO[f.tipo]} ✕</ChipLink> : null}
            {f.segmento ? <ChipLink href={com({ segmento: null })} ativo>{f.segmento} ✕</ChipLink> : null}
          </span>
        ) : undefined}
        limpar={nFiltros ? hrefCampanhas({ aba: f.aba, vista: f.vista, mes: f.mes }) : null}
      />

      {f.vista === 'mes' ? (
        <section aria-labelledby="mes-titulo" className="lnk-pilha" style={{ gap: 12 }}>
          <div className="sec-mes">
            <a className="lnk-btn lnk-btn--quieto lnk-btn--icone" {...linkFiltro(com({ mes: mesVizinho(mes, -1) }))} aria-label={`Mês anterior: ${nomeMes(mesVizinho(mes, -1))}`}><Icone nome="chevron-left" tamanho={16} /></a>
            <h2 id="mes-titulo">{nomeMes(mes)}</h2>
            <a className="lnk-btn lnk-btn--quieto lnk-btn--icone" {...linkFiltro(com({ mes: mesVizinho(mes, 1) }))} aria-label={`Próximo mês: ${nomeMes(mesVizinho(mes, 1))}`}><Icone nome="chevron-right" tamanho={16} /></a>
          </div>
          <CalendarioMes mes={mes} campanhas={filtradas} agora={agora} rotulo={`Campanhas em ${nomeMes(mes)}`} />
          <div className="lnk-so-celular">
            {doMes.length ? <ListaCampanhas campanhas={doMes} mista /> : <p className="lnk-ajuda">Nenhuma campanha em {nomeMes(mes)}.</p>}
          </div>
        </section>
      ) : daAba.length === 0 ? (
        <EstadoVazio
          titulo={nFiltros ? 'Nenhuma campanha com esses filtros' : f.aba === 'ativas' ? 'Nenhuma campanha ativa agora' : f.aba === 'proximas' ? 'Nenhuma campanha anunciada para os próximos dias' : 'Ainda não há histórico'}
          acao={nFiltros ? <a className="lnk-btn lnk-btn--quieto" {...linkFiltro(hrefCampanhas({ aba: f.aba }))}>Limpar filtros</a> : f.aba !== 'historico' ? <a className="lnk-btn lnk-btn--quieto" {...linkFiltro(com({ aba: 'historico' }))}>Ver o histórico</a> : undefined}
        >
          {nFiltros ? 'Tire um filtro para ver mais campanhas.' : 'A redação acompanha os programas todos os dias. Quando uma campanha começar, ela aparece aqui.'}
        </EstadoVazio>
      ) : (
        <section aria-label={ROTULO_ABA[f.aba]}>
          <ListaCampanhas campanhas={daAba} hoje={f.aba === 'historico' ? undefined : hoje} />
        </section>
      )}
    </div>
  );
}
