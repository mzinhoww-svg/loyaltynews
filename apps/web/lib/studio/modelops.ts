// ModelOps/FinOps no Studio sobre @ln/modelops. A política mostrada é a de PRODUÇÃO (`@ln/modelops/policy-producao`), a mesma do
// BudgetGate da Fábrica no worker e da tela de orçamento (fechamento de 11/12/2026; antes era a proposta DP-02 v5 do pacote).
// Nenhuma chamada de modelo sai daqui: só simulação de rota e leitura do orçamento.
import { validatePolicy, type ModelPolicy } from '@ln/modelops';
import policyRaw from '@ln/modelops/policy-producao';

export const POLITICA_ROTULO = 'Política de modelos em produção (a mesma da Fábrica)';

export type PoliticaCarregada = { ok: true; policy: ModelPolicy } | { ok: false; erros: string[] };

export function carregarPolitica(): PoliticaCarregada {
  const r = validatePolicy(policyRaw);
  return r.ok && r.policy ? { ok: true, policy: r.policy } : { ok: false, erros: r.errors };
}
