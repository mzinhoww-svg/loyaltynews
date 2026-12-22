import type { Metadata } from 'next';
import Link from 'next/link';
import { WithSidebar } from '../_components/Sidebar';
import { ErrorState } from '../_components/states';
import { AdSlot, EmptyState, MockTag, PageHead } from '../_components/ui';
import { PaginaLd } from '../_components/PaginaLd';
import { eventWhen, eventWhere, isUpcoming, noon } from '../_lib/events';
import { dayOf, formatDate, monthAbbrev } from '../_lib/format';
import { editoriaName } from '../_lib/editorias';
import { FiltroGrupo, FiltroResumo, Filtros } from '../_components/Filtros';
import { SelectFiltro } from '../_components/SelectFiltro';
import { casaFiltro, facetas, hrefFiltro, lerFiltro, temFiltro, type FiltroAgenda } from '../_lib/agenda-filtros';
import { getSource } from '../_lib/source';
import { robotsDoFiltro } from '../_lib/lista-vazia';
import { metadadosPagina } from '../_seo/paginas';
import type { EventItem } from '../_lib/types';
import { BlocoData, EstadoErro, EstadoVazio, Selo } from '@ln/ui';
import { diaSP } from '@ln/intelligence';
import { runtimeFlags } from '@/lib/runtime-flags';

/**
 * LN-2.12: Agenda no visual LN 2027 (cabeçalho, chips, item com bloco de data e estados) junto com /campanhas (flag lnCampanhas).
 * Muda só a aparência: as URLs, os filtros, a ordem, os textos e os data-testid são os mesmos nos dois visuais.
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

function EventRow({ ev, ln }: { ev: EventItem; ln?: boolean }) {
  if (ln) {
    return (
      <li data-testid="event-row">
        <article className="lnk-item">
          <BlocoData iso={diaSP(noon(ev.startsAt))} />
          <div className="lnk-item__corpo">
            <h3 className="lnk-item__titulo">
              {ev.mock && <MockTag />}
              <Link href={`/agenda/${encodeURIComponent(ev.slug)}`}>{ev.title}</Link>
            </h3>
            <div className="lnk-item__meta">
              <time dateTime={ev.startsAt}>{eventWhen(ev)}</time><span aria-hidden="true">·</span><span>{eventWhere(ev)}</span>
              {ev.organizer ? <><span aria-hidden="true">·</span><span>{ev.organizer}</span></> : null}
              {ev.sponsored ? <Selo tipo="patrocinado" /> : null}
            </div>
          </div>
        </article>
      </li>
    );
  }
  return (
    <li className="pt-event" data-testid="event-row">
      <div className="pt-date" aria-hidden="true">
        <b>{dayOf(noon(ev.startsAt))}</b>
        <span>{monthAbbrev(noon(ev.startsAt))}</span>
      </div>
      <div>
        <h3 style={{ marginBottom: 4 }}>
          {ev.mock && <MockTag />}
          <Link href={`/agenda/${encodeURIComponent(ev.slug)}`}>{ev.title}</Link>
        </h3>
        <div className="pt-meta">
          <time dateTime={ev.startsAt}>{eventWhen(ev)}</time> · {eventWhere(ev)}
          {ev.organizer ? <> · {ev.organizer}</> : null}
          {ev.sponsored ? <> · <span className="pt-sponsored">Patrocinado</span></> : null}
        </div>
      </div>
    </li>
  );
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

async function AgendaList({ atual, ln }: { atual: AgendaBusca; ln?: boolean }) {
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
      {list.unavailable && ln ? (
        <EstadoErro href={hrefFiltro(filtro, {})}>
          <strong>Não conseguimos carregar a agenda agora.</strong> A agenda não respondeu. Isso não significa que não haja eventos: tente novamente em instantes.
        </EstadoErro>
      ) : list.unavailable ? (
        <ErrorState title="Não conseguimos carregar a agenda agora" retryHref={hrefFiltro(filtro, {})}>
          A agenda não respondeu. Isso não significa que não haja eventos: tente novamente em instantes.
        </ErrorState>
      ) : (
        <>
          <FiltrosAgenda atual={filtro} opcoes={opcoes} todos={all} total={escolhidos.length} />
          <section aria-labelledby="proximos">
            <h2 id="proximos">Próximos eventos</h2>
            {upcoming.length ? (
              <ul className={ln ? 'lnk-lista-camp' : 'pt-list'} style={ln ? undefined : { gap: 0 }}>
                {upcoming.map((e) => <EventRow key={e.slug} ev={e} ln={ln} />)}
              </ul>
            ) : ln ? (
              <EstadoVazio titulo={temFiltro(filtro) ? (past.length ? 'Nenhum próximo evento com esses filtros' : 'Nenhum evento com esses filtros') : 'Nenhum evento verificado por enquanto'}>
                {temFiltro(filtro) ? (
                  <>Não há evento publicado que atenda a estes filtros. {past.length > 0 ? 'Os eventos passados que atendem estão abaixo. ' : null}<Link href="/agenda">Veja todos os eventos.</Link></>
                ) : (
                  'A agenda começa vazia de propósito: eventos só entram depois de aprovação da redação. Organizadores poderão sugerir eventos para moderação quando o cadastro for ativado.'
                )}
              </EstadoVazio>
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
              <ul className={ln ? 'lnk-lista-camp' : 'pt-list'} style={ln ? undefined : { gap: 0 }}>
                {past.map((e) => <EventRow key={e.slug} ev={e} ln={ln} />)}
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
      <PageHead
        title={TITULO}
        lead={LEAD}
        crumbs={TRILHA}
      />
      <WithSidebar>
        {/* Sem Suspense/esqueleto: sem JavaScript o esqueleto ficava no lugar da lista (decisão do PM sobre a recomendação da UI/UX). */}
        <AgendaList atual={sp} ln={ln} />
      </WithSidebar>
    </div>
  );
}
