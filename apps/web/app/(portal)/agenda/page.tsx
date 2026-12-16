import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { WithSidebar } from '../_components/Sidebar';
import { ErrorState } from '../_components/states';
import { AdSlot, EmptyState, MockTag, PageHead } from '../_components/ui';
import { eventWhen, eventWhere, isUpcoming, noon } from '../_lib/events';
import { dayOf, formatDate, monthAbbrev } from '../_lib/format';
import { editoriaName } from '../_lib/editorias';
import { casaFiltro, facetas, hrefFiltro, lerFiltro, temFiltro, type FiltroAgenda } from '../_lib/agenda-filtros';
import { getSource } from '../_lib/source';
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
export async function generateMetadata(): Promise<Metadata> {
  return metadadosPagina({
    title: 'Agenda',
    description: 'Eventos do mercado de fidelização: congressos, webinars e fóruns verificados.',
    path: '/agenda',
  });
}

interface AgendaBusca {
  filtro?: string;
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

function Chip({ href, ativo, children, ln }: { href: string; ativo: boolean; children: ReactNode; ln?: boolean }) {
  return (
    <li>
      <Link className={ln ? (ativo ? 'lnk-chip is-ativo' : 'lnk-chip') : 'pt-chip'} href={href} aria-current={ativo ? 'true' : undefined}>
        {children}
      </Link>
    </li>
  );
}

/**
 * Filtros por cidade, modalidade, mês e segmento (R3-04). As opções saem do que os eventos publicam; dado que a
 * fonte não informa não vira palpite — o evento aparece em "Todos" e fica fora do filtro.
 */
function Filtros({ atual, opcoes, ln }: { atual: FiltroAgenda; opcoes: ReturnType<typeof facetas>; ln?: boolean }) {
  const ul = 'pt-chips';
  return (
    <div className={ln ? 'pt-agenda-filtros lnk-pilha' : 'pt-agenda-filtros'} style={ln ? { gap: 10 } : undefined} data-testid="agenda-filtros">
      <ul className={ul} aria-label="Modalidade">
        <Chip ln={ln} href={hrefFiltro(atual, { modalidade: undefined })} ativo={!atual.modalidade}>Todos</Chip>
        {opcoes.modalidades.map((m) => (
          <Chip ln={ln} key={m} href={hrefFiltro(atual, { modalidade: m })} ativo={atual.modalidade === m}>
            {m === 'online' ? 'Online' : 'Presencial'}
          </Chip>
        ))}
      </ul>
      {opcoes.cidades.length > 0 && (
        <ul className={ul} aria-label="Cidade">
          {opcoes.cidades.map((c) => (
            <Chip ln={ln} key={c} href={hrefFiltro(atual, { cidade: atual.cidade === c ? undefined : c })} ativo={atual.cidade === c}>
              {c}
            </Chip>
          ))}
        </ul>
      )}
      {opcoes.meses.length > 0 && (
        <ul className={ul} aria-label="Mês">
          {opcoes.meses.map((m) => (
            <Chip ln={ln} key={m} href={hrefFiltro(atual, { mes: atual.mes === m ? undefined : m })} ativo={atual.mes === m}>
              {rotuloMes(m)}
            </Chip>
          ))}
        </ul>
      )}
      {opcoes.segmentos.length > 0 && (
        <ul className={ul} aria-label="Segmento">
          {opcoes.segmentos.map((s) => (
            <Chip ln={ln} key={s} href={hrefFiltro(atual, { segmento: atual.segmento === s ? undefined : s })} ativo={atual.segmento === s}>
              {editoriaName(s)}
            </Chip>
          ))}
        </ul>
      )}
      {temFiltro(atual) && (
        <p className="pt-meta" data-testid="agenda-filtro-resumo">
          <Link href="/agenda" className={ln ? 'lnk-chip-limpar' : undefined}>Limpar filtros</Link>
        </p>
      )}
    </div>
  );
}

async function AgendaList({ atual, ln }: { atual: FiltroAgenda; ln?: boolean }) {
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
          <Filtros atual={filtro} opcoes={opcoes} ln={ln} />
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
        title="Agenda"
        lead="Eventos do mercado. Só listamos eventos aprovados pela redação, com data e fonte verificadas."
        crumbs={[{ label: 'Agenda' }]}
      />
      <WithSidebar>
        {/* Sem Suspense/esqueleto: sem JavaScript o esqueleto ficava no lugar da lista (decisão do PM sobre a recomendação da UI/UX). */}
        <AgendaList atual={sp} ln={ln} />
      </WithSidebar>
    </div>
  );
}
