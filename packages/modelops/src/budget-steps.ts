// Tetos mensais aprovados e degraus do orçamento de modelos (DP-04, ampliado em 11/12/2026).
/**
 * Tetos mensais aprovados pelo proprietário: 50 (DP-04) e 150 (pedido do proprietário em 11/12/2026, depois de a Fábrica parar no degrau
 * de 40 com 80% do mês gasto). Os degraus ficam nas mesmas frações do teto (70%, 80%, 84%, 100%): 35/40/42/50 e 105/120/126/150.
 */
export const APPROVED_MONTHLY_CAPS_USD = [50, 150] as const;
export function budgetStepKeys(capUsd: number): string[] {
  return [0.7, 0.8, 0.84, 1].map((f) => String(Math.round(capUsd * f * 100) / 100));
}

/**
 * Teto maior só num mês (decisão do proprietário no card de 17/12/2026: "Sim, US$ 180 em janeiro"): janeiro de 2027 vai de US$ 150 a
 * US$ 180 para os US$ 30 do acervo retroativo não saírem da verba das notícias do dia. Os US$ 30 a mais entram na verba anthropic e os
 * degraus somam a mesma diferença (135/150/156/180; dez/2026: 115/130/136/160). Só sobe, nunca desce, e só sobre o teto de 150. Mês = calendário de São Paulo.
 */
// 2026-12 = 160: card do proprietário de 17/12/2026 14:18Z ("Somar US$ 10 em dezembro" para publicar as 117 do acervo aprovadas pela régua 2.0).
export const MONTHLY_CAP_OVERRIDES_USD: Readonly<Record<string, number>> = { '2026-12': 160, '2027-01': 180 };
export function capForMonth(baseCapUsd: number, month: string): number {
  const o = MONTHLY_CAP_OVERRIDES_USD[month];
  return baseCapUsd === 150 && o !== undefined && o > baseCapUsd ? o : baseCapUsd;
}
