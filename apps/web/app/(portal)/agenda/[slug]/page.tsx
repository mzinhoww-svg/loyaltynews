import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { cache } from 'react';
import { EventRow } from '../../_components/EventRow';
import { ListaMaterias } from '../../_components/ListaMaterias';
import { WithSidebar } from '../../_components/Sidebar';
import { ErrorState } from '../../_components/states';
import { Arrow, MockTag, PageHead, Section } from '../../_components/ui';
import { materiasDoEvento } from '../../_lib/acervo';
import { descricaoEvento, eventWhen, eventWhere, resumoEvento, tituloEvento } from '../../_lib/events';
import { jsonLdString } from '../../_lib/jsonld';
import { ogDoEvento, ogImagemDaPagina } from '../../_lib/og-dados';
import { lerOutrosEventos } from '../../_lib/outros-eventos';
import { trilhaLd } from '../../_lib/seo';
import { metadadosPagina } from '../../_seo/paginas';
import { getSource } from '../../_lib/source';

type Props = { params: Promise<{ slug: string }> };
// Dinâmica: a fonte api lê com cache 'no-store'; com revalidate o Next congelaria no build a cópia sem API ("Page changed from static to dynamic at runtime").
export const dynamic = 'force-dynamic';

/** Uma leitura por requisição (metadados e página compartilham o resultado). */
const loadEvent = cache((slug: string) => getSource().getEvent(slug));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { event: ev, unavailable } = await loadEvent(slug);
  if (!ev) return { title: unavailable ? 'Agenda' : 'Evento não encontrado', robots: { index: false } };
  return metadadosPagina({
    title: tituloEvento(ev),
    description: descricaoEvento(ev),
    path: `/agenda/${encodeURIComponent(ev.slug)}`,
    noindex: ev.mock,
    imagem: ogImagemDaPagina('evento', ev.slug, ogDoEvento(ev)),
  });
}

export default async function EventPage({ params }: Props) {
  const { slug } = await params;
  const { event: ev, unavailable } = await loadEvent(slug);
  if (!ev && unavailable) {
    return (
      <>
        <PageHead title="Agenda" crumbs={[{ label: 'Agenda', href: '/agenda' }]} />
        <ErrorState title="Não conseguimos carregar este evento agora" retryHref={`/agenda/${encodeURIComponent(slug)}`}>
          A agenda não respondeu. O evento pode existir: tente novamente em instantes ou <Link href="/agenda">volte à agenda</Link>.
        </ErrorState>
      </>
    );
  }
  if (!ev) notFound();
  // endereço antigo (código do evento) ou título que mudou: leva ao endereço legível
  if (slug !== ev.slug && decodeURIComponent(slug) !== ev.slug) permanentRedirect(`/agenda/${encodeURIComponent(ev.slug)}`);

  const [outros, materias] = await Promise.all([lerOutrosEventos(ev), materiasDoEvento(ev)]);

  // Só o que a fonte publica: sem organizador, modalidade ou local inventados.
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: ev.title,
    startDate: ev.startsAt,
    ...(ev.endsAt ? { endDate: ev.endsAt } : {}),
    eventStatus: ev.status === 'cancelado' ? 'https://schema.org/EventCancelled' : 'https://schema.org/EventScheduled',
    ...(ev.onlineDeclared === true ? { eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode' } : {}),
    ...(ev.onlineDeclared === true
      ? ev.officialUrl ? { location: { '@type': 'VirtualLocation', url: ev.officialUrl } } : {}
      : ev.place ?? ev.city ? { location: { '@type': 'Place', name: (ev.place ?? ev.city) as string } } : {}),
    ...(ev.organizer ? { organizer: { '@type': 'Organization', name: ev.organizer } } : {}),
    ...(ev.officialUrl ? { url: ev.officialUrl } : {}),
  };
  const row = { margin: 0 } as const;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(trilhaLd([{ label: 'Agenda', href: '/agenda' }, { label: ev.title }])) }} />
      <PageHead title={ev.title} crumbs={[{ label: 'Agenda', href: '/agenda' }, { label: ev.title }]} />
      <WithSidebar>
        <div>
          {ev.mock && <p><MockTag /> Evento sintético de teste.</p>}
          {ev.status === 'cancelado' && <p className="pt-state">Evento cancelado</p>}
          {ev.sponsored && <p><span className="pt-sponsored" data-testid="event-sponsored">Patrocinado</span> Evento patrocinado: o patrocínio não influencia a seleção editorial.</p>}
          <p className="pt-article-sub pt-evento-resumo">{resumoEvento(ev)}</p>
          <dl className="pt-panel" style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '8px 18px' }}>
            <dt>Quando</dt>
            <dd style={row}><time dateTime={ev.startsAt}>{eventWhen(ev)}</time></dd>
            <dt>Onde</dt>
            <dd style={row}>{eventWhere(ev)}</dd>
            {ev.organizer && (
              <>
                <dt>Organizador</dt>
                <dd style={row}>{ev.organizer}</dd>
              </>
            )}
            {ev.priceNote && (
              <>
                <dt>Preço</dt>
                <dd style={row}>{ev.priceNote}</dd>
              </>
            )}
            {ev.sourceUrl && (
              <>
                <dt>Fonte</dt>
                <dd style={row}><a href={ev.sourceUrl} rel="noopener noreferrer" target="_blank" className="pt-more" style={{ textDecoration: 'underline' }}>Fonte da informação</a></dd>
              </>
            )}
          </dl>
          <p className="pt-botoes" style={{ marginTop: 16 }}>
            {ev.officialUrl && (
              <>
                <a className="ln-btn ln-btn--primary" href={ev.officialUrl} rel="noopener noreferrer" target="_blank">Página oficial do evento</a>{' '}
              </>
            )}
            <a className="ln-btn ln-btn--ghost" href={`/agenda/${encodeURIComponent(ev.slug)}/ics`}>Adicionar ao calendário (.ics)</a>
          </p>
          {materias.length > 0 && (
            <Section title="Leia também" id="materias-do-evento">
              <ListaMaterias itens={materias} />
            </Section>
          )}
          {outros.length > 0 && (
            <Section title="Outros eventos" id="outros-eventos">
              <ul className="pt-list" style={{ gap: 0 }}>
                {outros.map((e) => <EventRow key={e.slug} ev={e} />)}
              </ul>
            </Section>
          )}
          <p><Link href="/agenda" className="pt-more"><Arrow direcao="esquerda" /> Voltar à agenda</Link></p>
        </div>
      </WithSidebar>
    </>
  );
}
