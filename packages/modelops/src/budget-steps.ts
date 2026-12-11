// Tetos mensais aprovados e degraus do orçamento de modelos (DP-04, ampliado em 11/12/2026).
/**
 * Tetos mensais aprovados pelo proprietário: 50 (DP-04) e 150 (pedido do proprietário em 11/12/2026, depois de a Fábrica parar no degrau
 * de 40 com 80% do mês gasto). Os degraus ficam nas mesmas frações do teto (70%, 80%, 84%, 100%): 35/40/42/50 e 105/120/126/150.
 */
export const APPROVED_MONTHLY_CAPS_USD = [50, 150] as const;
export function budgetStepKeys(capUsd: number): string[] {
  return [0.7, 0.8, 0.84, 1].map((f) => String(Math.round(capUsd * f * 100) / 100));
}
