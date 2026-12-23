import type { Metadata } from 'next';
import Link from 'next/link';
import { WithSidebar } from '../_components/Sidebar';
import { ErrorState } from '../_components/states';
import { EventRow } from '../_components/EventRow';
import { PaginaLd } from '../_components/PaginaLd';
import { AdSlot, EmptyState, PageHead } from '../_components/ui';
import { eventWhere, isUpcoming, noon } from '../_lib/events';
import { formatDate } from '../_lib/format';
import { editoriaName } from '../_lib/editorias';
import { FiltroGrupo, FiltroResumo, Filtros } from '../_components/Filtros';
import { Abertura, CampoLista, Colunas, Controles, TopoSecao } from '../_components/secao/Secao';
import { SelectFiltro } from '../_components/SelectFiltro';
import { casaFiltro, facetas, hrefFiltro, lerFiltro, temFiltro, type FiltroAgenda } from '../_lib/agenda-filtros';
import { getSource } from '../_lib/source';
import { robotsDoFiltro } from '../_lib/lista-vazia';
import { metadadosPagina } from '../_seo/paginas';
import type { EventItem } from '../_lib/types';
import { EstadoErro, EstadoVazio, Indicador, LinhaDeIndicadores, SegmentadoLinks } from '@ln/ui';
import { diaSP } from '@ln/intelligence';
import { runtimeFlags } from '@/lib/runtime-flags';

/**
 * LN-2.12: Agenda no visual LN 2027 (cabeçalho, chips, item com bloco de data e estados) junto com /campanhas (flag lnCampanhas).
 * As URLs, os filtros, a ordem e os data-testid são os mesmos nos dois visuais; o LN usa o padrão das cinco seções (_components/secao).
 */
const visualLn = () => runtimeFlags().lnCampanhas === true;

// Dinâmica: a fonte api lê com cache 'no-store'; com revalidate o Next congelaria no build a cópia sem API ("Page changed from static to dynamic at runtime").
export const dynamic = 'force-dynamic';
export async function generateMetadata({ searchParams }: { searchParams: Promise<AgendaBusca> }): Promise<Metadata> {
  const sp = await searchParams;
  const base = await metadadosPagina({
    title: 'Agenda de eventos de fidelidade, viagens e varejo',
    description: 'Congressos, feiras e fóruns de fidelidade, viagens, varejo e pagamentos no Brasil e no exterior, com data, local e link da fonte.',
    path: '/agenda',
  });
  return { ...base, ...robotsDoFiltro([sp.filtro, sp.regiao, sp.cidade, sp.mes, sp.segmento]) };
}

const TITULO = 'Agenda';
const LEAD = 'Eventos do mercado de fidelidade, viagens, varejo e pagamentos, com data, local e link da fonte.';
const TRILHA = [{ label: TITULO }];

interface AgendaBusca {
  filtro?: string;
  regiao?: string;
  cidade?: string;
  mes?: string;
  segmento?: string;
}

/** Rótulo de mês do filtro: "2026-12" -> "Dez 2026". */
const rotuloMes = (mes: string) => `${formatDate(noon(`${mes}-01`), { month: 'short' }).replace('.', '').replace(/^./, (c) => c.toUpperCase())} ${mes.slice(0, 4)}`;

/**
 * Filtros da agenda (R3-04), revistos com os eventos reais (17/12: a cidade virou uma parede de ~60 botões).
 * Ordem do que mais se usa: onde (Brasil/exterior), quando (mês), assunto (segmento); cidade numa lista agrupada por país;
 * modalidade só aparece quando há eventos online e presenciais. Cada contagem já considera os outros filtros ativos e
 * opção sem evento some (o leitor nunca cai em resultado vazio por um clique).
 * As opções saem do que os eventos publicam; dado que a fonte não informa não vira palpite: o evento aparece em "Todos".
 */
function FiltrosAgenda({ atual, opcoes, todos, total }: { atual: FiltroAgenda; opcoes: ReturnType<typeof facetas>; todos: EventItem[]; total: number }) {
  const conta = (f: FiltroAgenda) => todos.filter((e) => casaFiltro(e, f)).length;
  const comN = <T,>(lista: T[], chave: keyof FiltroAgenda, rotulo: (v: T) => string) =>
    lista
      .map((v) => ({ v, n: conta({ ...atual, [chave]: v }) }))
      .filter((x) => x.n > 0 || atual[chave] === x.v)
      .map(({ v, n }) => ({ rotulo: rotulo(v), href: hrefFiltro(atual, { [chave]: atual[chave] === v ? undefined : v }), ativo: atual[chave] === v, n }));
  // "Todos" sem número: a contagem do conjunto já está no resumo; repetida em cada grupo só fazia ruído.
  const todosDe = (chave: keyof FiltroAgenda, rotulo: string) => ({ rotulo, href: hrefFiltro(atual, { [chave]: undefined }), ativo: !atual[chave], padrao: true });

  // Cidades agrupadas por país (Brasil primeiro), só as que têm evento com os outros filtros.
  const porPais = new Map<string, { valor: string; rotulo: string; n: number }[]>();
  for (const c of opcoes.cidades) {
    const n = conta({ ...atual, cidade: c });
    if (!n && atual.cidade !== c) continue;
    const pais = opcoes.paisDaCidade[c] ?? 'Outros locais';
    porPais.set(pais, [...(porPais.get(pais) ?? []), { valor: c, rotulo: c, n }]);
  }
  const paises = [...porPais.keys()].sort((x, y) => (x === 'Brasil' ? -1 : y === 'Brasil' ? 1 : x.localeCompare(y, 'pt-BR')));

  return (
    <Filtros rotulo="Filtros da agenda" testId="agenda-filtros">
      <FiltroGrupo
        rotulo="Onde"
        rotuloLista="Região"
        atual="true"
        opcoes={[todosDe('regiao', 'Todos'), ...comN(opcoes.regioes, 'regiao', (r) => (r === 'brasil' ? 'Brasil' : 'Exterior'))]}
      />
      <FiltroGrupo rotulo="Quando" rotuloLista="Mês" atual="true" opcoes={[todosDe('mes', 'Todos'), ...comN(opcoes.meses, 'mes', rotuloMes)]} />
      <FiltroGrupo rotulo="Segmento" atual="true" opcoes={[todosDe('segmento', 'Todos'), ...comN(opcoes.segmentos, 'segmento', editoriaName)]} />
      <FiltroGrupo
        rotulo="Modalidade"
        atual="true"
        opcoes={[todosDe('modalidade', 'Todos'), ...comN(opcoes.modalidades, 'modalidade', (m) => (m === 'online' ? 'Online' : 'Presencial'))]}
      />
      {opcoes.cidades.length > 1 && (
        <SelectFiltro
          id="agenda-cidade"
          acao="/agenda"
          nome="cidade"
          rotulo="Cidade"
          todos="Todas as cidades"
          valor={atual.cidade}
          ocultos={{ filtro: atual.modalidade, regiao: atual.regiao, mes: atual.mes, segmento: atual.segmento }}
          grupos={paises.map((p) => ({ rotulo: p, opcoes: porPais.get(p)! }))}
        />
      )}
      <FiltroResumo limparHref={temFiltro(atual) ? '/agenda' : null} testId="agenda-filtro-resumo">
        <strong>{total}</strong> {total === 1 ? 'evento' : 'eventos'}
        {atual.cidade ? <> em {atual.cidade}</> : null}
      </FiltroResumo>
    </Filtros>
  );
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** "em 15 dias", "amanhã", "hoje" ou "em andamento", em dias de São Paulo. */
function faltam(inicio: string, agora: Date): string {
  const n = Math.round((Date.parse(noon(inicio.slice(0, 10))) - Date.parse(noon(diaSP(agora)))) / 86_400_000);
  return n < 0 ? 'em andamento' : n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`;
}
const nomeMes = (m: string) => formatDate(noon(`${m}-01`), { month: 'long', year: 'numeric' });

/** Eventos em grupos de mês, na ordem em que vieram. */
function PorMes({ eventos }: { eventos: EventItem[] }) {
  const grupos = new Map<string, EventItem[]>();
  for (const e of eventos) { const m = e.startsAt.slice(0, 7); grupos.set(m, [...(grupos.get(m) ?? []), e]); }
  return (
    <>
      {[...grupos].map(([m, evs]) => (
        <div key={m} className="sec-grupo">
          <h3 className="sec-grupo__t">{cap(nomeMes(m))} <span>({evs.length})</span></h3>
          <ul className="lnk-lista-camp">{evs.map((e) => <EventRow key={e.slug} ev={e} ln nivel={4} />)}</ul>
        </div>
      ))}
    </>
  );
}

/** Agenda no padrão das cinco seções: números, colunas por mês (que também filtram), controles e lista por mês. */
async function AgendaLn({ atual }: { atual: AgendaBusca }) {
  const list = await getSource().listEvents();
  const all = list.items.filter((e) => e.status === 'validado').sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const opcoes = facetas(all);
  const f = lerFiltro(atual, opcoes);
  const now = new Date();
  const ld = (itens: EventItem[]) => <PaginaLd tipo="CollectionPage" nome={TITULO} descricao={LEAD} path="/agenda" trilha={TRILHA} itens={itens.map((e) => ({ nome: e.title, path: `/agenda/${encodeURIComponent(e.slug)}` }))} />;
  if (list.unavailable) {
    return (
      <>
        {ld([])}
        <EstadoErro href={hrefFiltro(f, {})}>
          <strong>Não conseguimos carregar a agenda agora.</strong> A agenda não respondeu. Isso não significa que não haja eventos: tente novamente em instantes.
        </EstadoErro>
      </>
    );
  }
  const escolhidos = all.filter((e) => casaFiltro(e, f));
  const proximos = escolhidos.filter((e) => isUpcoming(e, now));
  const passados = escolhidos.filter((e) => !isUpcoming(e, now)).reverse();
  const futuros = all.filter((e) => isUpcoming(e, now));
  const em30 = futuros.filter((e) => Date.parse(noon(e.startsAt)) - now.getTime() <= 30 * 86_400_000).length;
  const conta = (x: FiltroAgenda) => all.filter((e) => casaFiltro(e, x)).length;
  const op = <T extends string>(lista: T[], chave: keyof FiltroAgenda, rotulo: (v: T) => string) =>
    lista.map((v) => ({ valor: v as string, rotulo: rotulo(v), n: conta({ ...f, [chave]: v }) })).filter((x) => x.n > 0 || f[chave] === x.valor);
  const cidades = op(opcoes.cidades, 'cidade', (c) => c);
  const paisDe = (c: string) => opcoes.paisDaCidade[c] ?? 'Outros locais';
  const paises = [...new Set(cidades.map((c) => paisDe(c.valor)))].sort((x, y) => (x === 'Brasil' ? -1 : y === 'Brasil' ? 1 : x.localeCompare(y, 'pt-BR')));
  const campos = [f.mes, f.segmento, f.modalidade, f.cidade].filter(Boolean).length;
  // Doze meses a partir do atual (ou do mês escolhido, se já passou): a janela em que a agenda é usada.
  const mesAtual = diaSP(now).slice(0, 7);
  const inicio = f.mes && f.mes < mesAtual ? f.mes : mesAtual;
  const doze = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(Number(inicio.slice(0, 4)), Number(inicio.slice(5)) - 1 + i, 1)).toISOString().slice(0, 7));
  const temMes = doze.map((m) => conta({ ...f, mes: m }));

  return (
    <>
      {ld([...proximos, ...passados])}
      {all.length ? (
        <>
          <Abertura resposta={futuros[0] ? {
            rotulo: 'Próximo evento', numero: formatDate(noon(futuros[0].startsAt), { day: 'numeric' }), antes: formatDate(noon(futuros[0].startsAt), { month: 'short' }).replace('.', ''),
            titulo: <Link href={`/agenda/${encodeURIComponent(futuros[0].slug)}`}>{futuros[0].title}</Link>,
            apoio: [eventWhere(futuros[0]), faltam(futuros[0].startsAt, now)].filter(Boolean).join(', '),
          } : null}>
          <LinhaDeIndicadores rotulo="Números da agenda">
            <Indicador rotulo="Próximos eventos" valor={String(futuros.length)} />
            <Indicador rotulo="Nos próximos 30 dias" valor={String(em30)} />
            <Indicador rotulo="No Brasil" valor={String(futuros.filter((e) => e.country === 'Brasil').length)} />
            <Indicador rotulo="No exterior" valor={String(futuros.filter((e) => e.country && e.country !== 'Brasil').length)} />
          </LinhaDeIndicadores>
          </Abertura>
          <Controles
            rotulo="Filtros da agenda"
            testId="agenda-filtros"
            acao="/agenda"
            ocultos={{ regiao: f.regiao }}
            ativos={campos}
            abas={opcoes.regioes.length > 1 || f.regiao ? (
              <SegmentadoLinks
                rotulo="Região"
                ativa={f.regiao ?? 'todos'}
                abas={[{ id: 'todos', rotulo: 'Todos', contagem: conta({ ...f, regiao: undefined }) }, ...opcoes.regioes.map((r) => ({ id: r as string, rotulo: r === 'brasil' ? 'Brasil' : 'Exterior', contagem: conta({ ...f, regiao: r }) }))]}
                hrefs={{ todos: hrefFiltro(f, { regiao: undefined }), brasil: hrefFiltro(f, { regiao: 'brasil' }), exterior: hrefFiltro(f, { regiao: 'exterior' }) }}
              />
            ) : undefined}
            campos={(
              <>
                <CampoLista id="agenda-mes" nome="mes" rotulo="Mês" todos="Todos os meses" valor={f.mes} opcoes={op(opcoes.meses, 'mes', rotuloMes)} />
                {opcoes.segmentos.length > 1 || f.segmento ? <CampoLista id="agenda-segmento" nome="segmento" rotulo="Segmento" todos="Todos os segmentos" valor={f.segmento} opcoes={op(opcoes.segmentos, 'segmento', editoriaName)} /> : null}
                {opcoes.modalidades.length > 1 || f.modalidade ? <CampoLista id="agenda-modalidade" nome="filtro" rotulo="Modalidade" todos="Todas" valor={f.modalidade} opcoes={op(opcoes.modalidades, 'modalidade', (m) => (m === 'online' ? 'Online' : 'Presencial'))} /> : null}
                {opcoes.cidades.length > 1 || f.cidade ? <CampoLista id="agenda-cidade" nome="cidade" rotulo="Cidade" todos="Todas as cidades" valor={f.cidade} grupos={paises.map((p) => ({ rotulo: p, opcoes: cidades.filter((c) => paisDe(c.valor) === p) }))} /> : null}
              </>
            )}
            resultado={<><strong>{escolhidos.length}</strong> {escolhidos.length === 1 ? 'evento' : 'eventos'}{f.cidade ? <> em {f.cidade}</> : null}{passados.length && proximos.length ? `, ${proximos.length} ${proximos.length === 1 ? 'próximo' : 'próximos'}` : null}</>}
            limpar={temFiltro(f) ? '/agenda' : null}
          />
          {temMes.filter(Boolean).length > 1 || f.mes ? (
            <Colunas
              rotulo="Eventos por mês"
              unidade={['evento', 'eventos']}
              itens={doze.map((m, i) => ({ id: m, rotulo: formatDate(noon(`${m}-01`), { month: 'short' }).replace('.', ''), nome: nomeMes(m), valor: temMes[i]!, href: hrefFiltro(f, { mes: f.mes === m ? undefined : m }), ativa: f.mes === m, passada: m < mesAtual }))}
              legenda={f.mes ? 'Toque no mês marcado para voltar a ver todos.' : 'Eventos por mês, com os filtros. Toque num mês para ver só ele.'}
            />
          ) : null}
        </>
      ) : null}
      <WithSidebar>
        <div className="sec-lista">
          <section aria-labelledby="proximos">
            <h2 id="proximos">Próximos eventos</h2>
            {proximos.length ? <PorMes eventos={proximos} /> : (
              <EstadoVazio titulo={temFiltro(f) ? (passados.length ? 'Nenhum próximo evento com esses filtros' : 'Nenhum evento com esses filtros') : 'Nenhum evento verificado por enquanto'}>
                {temFiltro(f) ? (
                  <>Não há evento publicado que atenda a estes filtros. {passados.length > 0 ? 'Os eventos passados que atendem estão abaixo. ' : null}<Link href="/agenda">Veja todos os eventos.</Link></>
                ) : (
                  'A agenda começa vazia de propósito: eventos só entram depois de aprovação da redação. Organizadores poderão sugerir eventos para moderação quando o cadastro for ativado.'
                )}
              </EstadoVazio>
            )}
          </section>
          {passados.length > 0 ? (
            <section aria-labelledby="passados" className="sec-passados">
              <h2 id="passados">Eventos passados</h2>
              <PorMes eventos={passados} />
            </section>
          ) : null}
        </div>
      </WithSidebar>
    </>
  );
}

/** Visual anterior (flag lnCampanhas desligada). */
async function AgendaList({ atual }: { atual: AgendaBusca }) {
  const list = await getSource().listEvents();
  const all = list.items.filter((e) => e.status === 'validado').sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const opcoes = facetas(all);
  const filtro = lerFiltro(atual, opcoes);
  const now = new Date();
  const escolhidos = all.filter((e) => casaFiltro(e, filtro));
  const upcoming = escolhidos.filter((e) => isUpcoming(e, now));
  const past = escolhidos.filter((e) => !isUpcoming(e, now)).reverse();

  return (
    <div>
      <PaginaLd tipo="CollectionPage" nome={TITULO} descricao={LEAD} path="/agenda" trilha={TRILHA} itens={list.unavailable ? [] : [...upcoming, ...past].map((e) => ({ nome: e.title, path: `/agenda/${encodeURIComponent(e.slug)}` }))} />
      {list.unavailable ? (
        <ErrorState title="Não conseguimos carregar a agenda agora" retryHref={hrefFiltro(filtro, {})}>
          A agenda não respondeu. Isso não significa que não haja eventos: tente novamente em instantes.
        </ErrorState>
      ) : (
        <>
          <FiltrosAgenda atual={filtro} opcoes={opcoes} todos={all} total={escolhidos.length} />
          <section aria-labelledby="proximos">
            <h2 id="proximos">Próximos eventos</h2>
            {upcoming.length ? (
              <ul className="pt-list" style={{ gap: 0 }}>
                {upcoming.map((e) => <EventRow key={e.slug} ev={e} />)}
              </ul>
            ) : (
              <EmptyState title={temFiltro(filtro) ? (past.length ? 'Nenhum próximo evento com esses filtros' : 'Nenhum evento com esses filtros') : 'Nenhum evento verificado por enquanto'}>
                {temFiltro(filtro) ? (
                  <>Não há evento publicado que atenda a estes filtros. {past.length > 0 ? 'Os eventos passados que atendem estão abaixo. ' : null}<Link href="/agenda">Veja todos os eventos.</Link></>
                ) : (
                  'A agenda começa vazia de propósito: eventos só entram depois de aprovação da redação. Organizadores poderão sugerir eventos para moderação quando o cadastro for ativado.'
                )}
              </EmptyState>
            )}
          </section>
          {past.length > 0 && (
            <section aria-labelledby="passados" style={{ marginTop: 32 }}>
              <h2 id="passados">Eventos passados</h2>
              <ul className="pt-list" style={{ gap: 0 }}>
                {past.map((e) => <EventRow key={e.slug} ev={e} />)}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

export default async function AgendaPage({ searchParams }: { searchParams: Promise<AgendaBusca> }) {
  const sp = await searchParams;
  const ln = visualLn();
  return (
    <div data-estilo={ln ? 'ln' : undefined} style={{ display: 'contents' }}>
      <AdSlot slot="topo" />
      {ln ? (
        <div className="lnk-tela">
          <TopoSecao titulo={TITULO} lead={LEAD} trilha={TRILHA} />
          <AgendaLn atual={sp} />
        </div>
      ) : (
        <>
          <PageHead title={TITULO} lead={LEAD} crumbs={TRILHA} />
          {/* Sem Suspense/esqueleto: sem JavaScript o esqueleto ficava no lugar da lista (decisão do PM sobre a recomendação da UI/UX). */}
          <WithSidebar><AgendaList atual={sp} /></WithSidebar>
        </>
      )}
    </div>
  );
}
