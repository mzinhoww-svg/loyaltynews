// Compras e dias até a primeira recompensa.

export interface EntradaJornada { meta: number; ganho: number; intervalo: number; credito: number; entrega: number; validadeDias: number | null }
export function primeiraRecompensa({ meta, ganho, intervalo, credito, entrega, validadeDias }: EntradaJornada): { compras: number; dias: number } | null {
  if (!(meta > 0) || !(ganho > 0) || !(intervalo > 0)) return null;
  const n = Math.ceil(meta / ganho - 1e-9);
  // Ganho constante: os n lotes usados são os últimos; o mais antigo nasce (n − 1) intervalos antes.
  if (validadeDias !== null && (n - 1) * intervalo > validadeDias) return null;
  return { compras: n, dias: (n - 1) * intervalo + credito + entrega };
}
