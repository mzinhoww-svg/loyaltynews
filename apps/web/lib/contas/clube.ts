// Custo de chegar a uma meta de pontos por um clube de assinatura.

export interface Credito { mes: number; pontos: number; validadeMeses?: number | null }
export interface Plano { id: string; mensal: number; entrada: number; prazoMinimo: number; multa: number; creditos: Credito[] }
export interface CustoMeta { alcanca: boolean; mes: number | null; custo: number | null; custoPorMil: number | null; sobra: number | null }

export function custoDaMeta(p: Plano, meta: number, meses: number, saldo = 0): CustoMeta {
  const falta = meta - saldo;
  if (falta <= 0) return { alcanca: true, mes: 0, custo: 0, custoPorMil: null, sobra: -falta };
  for (let n = 1; n <= meses; n++) {
    const tem = p.creditos.reduce((s, c) => s + (c.mes <= n && (c.validadeMeses == null || n - c.mes < c.validadeMeses) ? c.pontos : 0), 0);
    if (tem < falta) continue;
    const custo = p.entrada + p.mensal * Math.max(n, p.prazoMinimo) + (n < p.prazoMinimo ? 0 : p.multa);
    return { alcanca: true, mes: n, custo, custoPorMil: (1000 * custo) / falta, sobra: tem - falta };
  }
  return { alcanca: false, mes: null, custo: null, custoPorMil: null, sobra: null };
}

/** Custo de cada mil pontos a mais ao subir de plano; null quando não há ponto a mais. */
export const custoDoDegrau = (atual: { mensal: number; pontos: number }, novo: { mensal: number; pontos: number }): number | null =>
  novo.pontos > atual.pontos ? (1000 * (novo.mensal - atual.mensal)) / (novo.pontos - atual.pontos) : null;
