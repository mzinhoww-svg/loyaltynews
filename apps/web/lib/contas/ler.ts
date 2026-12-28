/** Número em português; null quando vazio ou inválido. Aceita negativo. */
export function lerNumero(s: string): number | null {
  const t = s.replace(/\s|R\$|%/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
/** Quantidade ou valor que não pode ser negativo. */
export const lerPositivo = (s: string): number | null => { const n = lerNumero(s); return n !== null && n >= 0 ? n : null; };
