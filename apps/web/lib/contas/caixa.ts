// Caixa de um programa, mês a mês.

export interface Caixa { acumulado: number[]; reserva: number; retorno: number | null; vpl: number | null; nominal: number }
/** fluxos[0] é o mês zero; o custo de saída entra no mês em que ocorre. */
export function contaCaixa(fluxos: number[], taxaAnual: number): Caixa {
  let s = 0; const acumulado = fluxos.map((x) => (s += x));
  let retorno: number | null = null;
  for (let t = acumulado.length - 1; t >= 0 && acumulado[t]! >= 0; t--) retorno = t;
  const j = taxaAnual > -1 ? (1 + taxaAnual) ** (1 / 12) - 1 : null;
  return { acumulado, reserva: Math.max(0, -Math.min(...acumulado)), retorno, vpl: j === null ? null : fluxos.reduce((v, x, t) => v + x / (1 + j) ** t, 0), nominal: s };
}
