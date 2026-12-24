import { descricaoEvento } from './events';
import { ogDoEvento, ogImagemDaPagina } from './og-dados';
import { SITE_URL } from './site';
import type { EventItem } from './types';

/** Endereço do local: cidade e país lidos do que foi publicado; sem nenhum dos dois, o próprio texto do local. */
function enderecoLd(ev: EventItem): string | Record<string, string> | undefined {
  if (!ev.city && !ev.country) return ev.place;
  return {
    '@type': 'PostalAddress',
    ...(ev.city ? { addressLocality: ev.city } : {}),
    ...(ev.country ? { addressCountry: ev.country } : {}),
  };
}

/**
 * Dados estruturados do evento (schema.org/Event). Só o que a fonte publica: o Search Console também sugere `organizer`, `offers` e
 * `performer`, que são opcionais; organizador só entra quando informado, e preço e palestrantes a agenda não tem.
 */
export function eventoLd(ev: EventItem): Record<string, unknown> {
  const local = ev.place ?? ev.city;
  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: ev.title,
    description: descricaoEvento(ev),
    image: [`${SITE_URL}${ogImagemDaPagina('evento', ev.slug, ogDoEvento(ev)).url}`],
    startDate: ev.startsAt,
    ...(ev.endsAt ? { endDate: ev.endsAt } : {}),
    eventStatus: ev.status === 'cancelado' ? 'https://schema.org/EventCancelled' : 'https://schema.org/EventScheduled',
    ...(ev.onlineDeclared === true ? { eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode' } : {}),
    ...(ev.onlineDeclared === true
      ? ev.officialUrl ? { location: { '@type': 'VirtualLocation', url: ev.officialUrl } } : {}
      : local ? { location: { '@type': 'Place', name: local, address: enderecoLd(ev) } } : {}),
    ...(ev.organizer ? { organizer: { '@type': 'Organization', name: ev.organizer } } : {}),
    ...(ev.officialUrl ? { url: ev.officialUrl } : {}),
  };
}
