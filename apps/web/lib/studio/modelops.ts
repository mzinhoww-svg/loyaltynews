// ModelOps/FinOps no Studio sobre @ln/modelops. A política mostrada é a de PRODUÇÃO (`@ln/modelops/policy-producao`), a mesma do
// BudgetGate da Fábrica no worker e da tela de orçamento (fechamento de 11/12/2026; antes era a proposta DP-02 v5 do pacote).
// Nenhuma chamada de modelo sai daqui: só simulação de rota e leitura do orçamento.
import { BudgetGate, PostgresLedgerStore, gateConfigFromPolicy, validatePolicy, type ModelPolicy, type SqlDatabase } from '@ln/modelops';
import policyRaw from '@ln/modelops/policy-producao';
import { getDeps } from '../../app/api/_lib/deps';

export const POLITICA_ROTULO = 'Política de modelos em produção (a mesma da Fábrica)';

export type PoliticaCarregada = { ok: true; policy: ModelPolicy } | { ok: false; erros: string[] };

export function carregarPolitica(): PoliticaCarregada {
  const r = validatePolicy(policyRaw);
  return r.ok && r.policy ? { ok: true, policy: r.policy } : { ok: false, erros: r.errors };
}

export type PortaoCarregado = { ok: true; gate: BudgetGate } | { ok: false; motivo: string };

/**
 * Portão de orçamento sobre o ledger PERSISTENTE (PostgreSQL, `PostgresLedgerStore` de @ln/modelops, ADR-020): o mesmo que o gateway,
 * os workers e as rotas usam. Sem banco configurado NÃO há fallback em memória: o consumo fica indisponível (nunca um zero inventado).
 */
export function getPortao(policy: ModelPolicy): PortaoCarregado {
  const deps = getDeps();
  if (!deps) return { ok: false, motivo: 'Banco de dados não configurado (DATABASE_URL, BETTER_AUTH_SECRET e o TLS do banco): o consumo do mês não pode ser lido.' };
  return { ok: true, gate: new BudgetGate(gateConfigFromPolicy(policy), new PostgresLedgerStore(deps.db as unknown as SqlDatabase)) };
}
