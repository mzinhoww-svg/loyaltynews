// Endereço legível do evento: nome-do-evento-AAAA-<8 primeiros do código>. O código garante unicidade e permite achar o evento;
// quem não tem código UUID (dados de exemplo) segue com o próprio identificador.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LEGIVEL = /^[a-z0-9]+(?:-[a-z0-9]+)*-\d{4}-([0-9a-f]{8})$/;

const simples = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export function slugEvento(e: { id: string; titulo: string; inicio: string }): string {
  if (!UUID.test(e.id)) return e.id;
  const ano = e.inicio.slice(0, 4);
  // o ano do início vai no fim; se o título já o traz ("NRF 2027"), não repete
  const nome = simples(e.titulo).split('-').filter((x) => x !== ano).join('-').slice(0, 70).replace(/-+$/, '') || 'evento';
  return `${nome}-${ano}-${e.id.slice(0, 8).toLowerCase()}`;
}

/** Os 8 primeiros caracteres do código, quando o texto tem a forma do endereço legível; senão null. */
export const idCurtoDoSlug = (slug: string): string | null => LEGIVEL.exec(slug)?.[1] ?? null;
