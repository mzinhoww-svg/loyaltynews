import { formatDate, formatDateTime } from './format';
import type { EventItem } from './types';
import { descricaoSeo, primeiroQueCabe } from './corte-texto';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Data `YYYY-MM-DD` → instante ao meio-dia de Brasília (evita virar o dia no fuso); ISO com hora fica como está. */
export const noon = (d: string): string => (DATE_ONLY.test(d) ? `${d}T12:00:00-03:00` : d);

/** Fim do evento: para datas sem hora, o fim do último dia (Brasília). */
function endInstant(ev: EventItem): string {
  const end = ev.endsAt ?? ev.startsAt;
  return DATE_ONLY.test(end) ? `${end}T23:59:59-03:00` : end;
}

/** Evento "próximo": com hora, começa daqui para a frente; só com datas, ainda não terminou (evento de hoje conta). */
export function isUpcoming(ev: EventItem, now: Date): boolean {
  return ev.dateOnly ? new Date(endInstant(ev)) >= now : new Date(ev.startsAt) >= now;
}

const DAY = { day: '2-digit', month: 'short', year: 'numeric' } as const;

/** Quando: dia (ou intervalo) para eventos só com data; data e hora com fuso para os demais. Nunca inventa horário. */
export function eventWhen(ev: EventItem): string {
  if (!ev.dateOnly) return `${formatDateTime(ev.startsAt)}${ev.timezone ? ` (${ev.timezone === 'America/Sao_Paulo' ? 'horário de Brasília' : ev.timezone})` : ''}`;
  const a = formatDate(noon(ev.startsAt), DAY);
  const b = ev.endsAt ? formatDate(noon(ev.endsAt), DAY) : a;
  if (a === b) return a;
  // "09 de mar. de 2026 a 11 de mar. de 2026" repetia mês e ano: no mesmo mês fica "09 a 11 de mar. de 2026"; no mesmo ano, só o ano sai.
  const [da, ma, aa] = a.split(' de ');
  const [db, mb, ab] = b.split(' de ');
  if (aa !== ab) return `${a} a ${b}`;
  return ma === mb ? `${da} a ${db} de ${mb} de ${ab}` : `${da} de ${ma} a ${b}`;
}

/** Onde: o local publicado tem prioridade; cidade derivada (filtro) é só reserva. */
export function eventWhere(ev: EventItem): string {
  if (ev.online === true) return 'Online';
  return ev.place ?? ev.city ?? 'Local a confirmar';
}

/** Título de busca do evento: nome, ano (se o nome ainda não traz) e onde. Nome longo dispensa o final e, depois, os parênteses. */
export function tituloEvento(ev: EventItem): string {
  const ano = ev.startsAt.slice(0, 4);
  const nome = ev.title.includes(ano) ? ev.title : `${ev.title} ${ano}`;
  const comOnde = !ev.onlineDeclared && ev.city && !nome.toLowerCase().includes(ev.city.toLowerCase()) ? `${nome} em ${ev.city}` : nome;
  const final = ev.onlineDeclared === true ? ': data e como participar' : ': data e local';
  return primeiroQueCabe([comOnde + final, comOnde, comOnde.replace(/ \([^)]+\)/g, ''), nome]);
}

/** Uma frase com o que a fonte publicou: quando, onde e quem organiza. */
export function resumoEvento(ev: EventItem): string {
  const verbo = ev.status === 'cancelado' ? 'estava previsto para' : isUpcoming(ev, new Date()) ? 'acontece em' : 'aconteceu em';
  const onde = ev.onlineDeclared === true ? ', online' : ev.place ?? ev.city ? `, em ${ev.place ?? ev.city}` : '';
  return `${ev.title} ${verbo} ${eventWhen(ev)}${onde}${ev.organizer ? `. Organização: ${ev.organizer}` : ''}.`;
}

/** Meta description do evento: a frase da página; se ela for curta, diz o que mais a página traz. */
export const descricaoEvento = (ev: EventItem): string => descricaoSeo(resumoEvento(ev), ev.onlineDeclared === true ? 'Veja data e como participar.' : 'Veja data, local e como adicionar ao calendário.');
