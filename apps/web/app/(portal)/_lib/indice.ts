/** Âncora de cada parte de uma página institucional: o id do texto ou o título sem acento, número e pontuação. Nunca repete. */
export function ancorasDasPartes(partes: readonly { heading: string; id?: string }[]): string[] {
  const usadas = new Map<string, number>();
  return partes.map((p) => {
    const base = p.id ?? (p.heading.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/^\d+\.\s*/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'parte');
    const n = (usadas.get(base) ?? 0) + 1;
    usadas.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  });
}
