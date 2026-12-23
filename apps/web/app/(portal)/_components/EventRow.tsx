import { BlocoData, Selo } from '@ln/ui';
import { diaSP } from '@ln/intelligence';
import Link from 'next/link';
import { eventWhen, eventWhere, noon } from '../_lib/events';
import { dayOf, monthAbbrev } from '../_lib/format';
import type { EventItem } from '../_lib/types';
import { MockTag } from './ui';

/** Linha de evento da agenda e do bloco "Outros eventos"; `ln` = visual LN 2027. */
export function EventRow({ ev, ln, nivel = 3 }: { ev: EventItem; ln?: boolean; /** Nível do título (4 dentro de um grupo de mês). */ nivel?: 3 | 4 }) {
  if (ln) {
    const T = `h${nivel}` as 'h3' | 'h4';
    return (
      <li data-testid="event-row">
        <article className="lnk-item">
          <BlocoData iso={diaSP(noon(ev.startsAt))} />
          <div className="lnk-item__corpo">
            <T className="lnk-item__titulo">
              {ev.mock && <MockTag />}
              <Link href={`/agenda/${encodeURIComponent(ev.slug)}`}>{ev.title}</Link>
            </T>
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
