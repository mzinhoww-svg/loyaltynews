// @ln/modelops — Gateway de modelos, roteamento e orçamento.
// Dono: Frente 11 — LN Backend Engineer + FinOps. Código determinístico; sem chamadas reais por padrão.
export const PACKAGE_NAME = '@ln/modelops' as const;

export * from './types';
export { validatePolicy, loadPolicyFile } from './policy';
export { APPROVED_MONTHLY_CAPS_USD, MONTHLY_CAP_OVERRIDES_USD, UNCAPPED_ENV, UNCAPPED_MICRO, uncappedMonths, budgetStepKeys, capForMonth, isUncappedMonth } from './budget-steps';
export { MICRO_PER_USD, usdToMicro, microToUsd, priceToMicroPerMtok, tokensToMicro } from './money';
export { monthKey } from './month';
export { MemoryLedgerStore, checkExternalSpend, replay, spentMicro, type ExternalSpendReader, type LedgerEvent, type LedgerIO, type LedgerStore, type KillState, type ReservationState, type Lane } from './ledger';
// Única porta de escrita do ledger de orçamento em produção (ADR-020): tabelas budget_* de @ln/db.
export { PostgresLedgerStore, OPENBOT_IN_FLIGHT, OPENBOT_RECORDED, openbotSpend, readMonthSnapshot, readMonthSpend, type PostgresLedgerOptions, type SqlDatabase, type SqlRunner } from './budget-pg';
export { BudgetGate, gateConfigFromPolicy, type GateConfig, type ReserveInput, type ReserveResult, type ReserveRefusal, type Snapshot, type CommitResult } from './budget';
export { route, TASK_CATALOG, ESSENTIAL_RITUALS, isEscalation, type RouteRequest, type RouteDecision, type TaskSpec } from './router';
export { estimateMicro, type TokenEstimate } from './pricing';
export { buildRequestBody, checkEvidence, isNoChargeStatus, ProviderRejectedError, type OpenRouterBody, type OpenRouterClient, type OpenRouterResponse, type ChatMessage } from './openrouter';
export { SimulatedOpenRouterClient, type SimulatedOptions } from './openrouter.mock';
export { selectClient, createRealOpenRouterClient, createOpenRouterCreditsReader, enrichBody, normalizeResponse, RealOpenRouterClient, OPENROUTER_URL, OPENROUTER_CREDITS_URL, type ClientConfig, type PriceLookup, type RealClientOptions } from './openrouter-client';
// Política de produção em execução (Fábrica autônoma): ids verificados e reverificação de preço/ZDR a cada ciclo.
export { verifiedModelIds, reverifyPolicy, OPENROUTER_MODELS_URL, OPENROUTER_ZDR_URL, type RuntimeVerification } from './policy-runtime';
export { BalanceGuard, type HoldResult } from './balance';
export { callModel, reconcilePending, type GatewayCall, type GatewayDeps, type GatewayOutcome, type ReconcileProbe, type ReconcileOutcome } from './gateway';
// G4.2: conciliação do ledger com o provedor (`/generation`) e replay mensal com tolerância; G4.3: composição do gateway.
export { createOpenRouterGenerationReader, generationProbe, reconcileMonth, describeReconciliation, OPENROUTER_GENERATION_URL, type GenerationReader, type GenerationRecord, type MonthReconciliation, type ReconcileItem } from './reconcile';
export { buildModelGateway, type ModelGateway, type ModelGatewayEnv, type BuildModelGatewayOptions } from './compose';
// Texto da Fábrica na API da Anthropic (SDK oficial), com o mesmo BudgetGate/ledger.
export {
  ANTHROPIC_PRICES, ANTHROPIC_PROVIDER, DEFAULT_CHECK_MODEL, DEFAULT_DRAFT_MODEL, DEFAULT_TRIAGE_MODEL, INDEPENDENT_CHECK_TASKS, isAnthropicEscalation, anthropicCostUsd, anthropicMaxCostUsd, callAnthropic, createAnthropicMessages,
  type AnthropicCall, type AnthropicCallResult, type AnthropicDeps, type AnthropicMessagesApi, type AnthropicUsage,
} from './anthropic-client';
