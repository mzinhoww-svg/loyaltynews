// Cliente da API da Anthropic (SDK oficial @anthropic-ai/sdk) para os modelos de TEXTO da Fábrica (decisão do proprietário, 05/12/2026:
// texto na Anthropic; OpenRouter fica como código opcional e para imagem). Mesmo portão de orçamento do gateway do OpenRouter:
//   BudgetGate (teto de US$ 50/mês, verba do provedor `anthropic`, sublimite de escalonamento do Opus, parada persistida e chave de
//   idempotência) → chamada → custo REAL calculado de `response.usage` → commit no ledger (PostgresLedgerStore em produção).
// Custo: input_tokens × preço de entrada + cache_creation_input_tokens × 1,25 × entrada + cache_read_input_tokens × 0,1 × entrada
//        + output_tokens × preço de saída (tabela abaixo, US$ por milhão de tokens). Modelo fora da tabela = custo desconhecido = recusa.
// Requisição: system congelado primeiro, com cache_control ephemeral; sem `thinking` (adaptativo é o padrão nos modelos atuais;
// `disabled`/`budget_tokens` dão 400), sem temperature/top_p; `output_config.effort` explícito. Rascunho longo: streaming + finalMessage().
import Anthropic from '@anthropic-ai/sdk';
import type { BudgetGate } from './budget';
import { isEscalation, TASK_CATALOG } from './router';

export const ANTHROPIC_PROVIDER = 'anthropic';
// DP-116 (05/12/2026): pipeline de texto todo na Anthropic — Sonnet redige, Opus checa e revisa (modelo distinto = independente), Haiku tria.
export const DEFAULT_DRAFT_MODEL = 'claude-sonnet-5-5';
export const DEFAULT_CHECK_MODEL = 'claude-opus-5-5';
export const DEFAULT_TRIAGE_MODEL = 'claude-haiku-5-5';
/**
 * Tarefas de CHECAGEM/REVISÃO independentes: o Opus nelas é o checador padrão (DP-116), não um escalonamento — conta na verba do provedor
 * `anthropic`, nunca no sublimite de escalonamento de US$ 5. O teto mensal total, a parada e a idempotência valem igual.
 */
export const INDEPENDENT_CHECK_TASKS: ReadonlySet<string> = new Set(['fact_check', 'editorial_review']);
export const isAnthropicEscalation = (model: string, task: string, taskClass: Parameters<typeof isEscalation>[1]): boolean =>
  isEscalation(model, taskClass) && !INDEPENDENT_CHECK_TASKS.has(task);

/** US$ por milhão de tokens (preços públicos da Anthropic, conferidos em 05/12/2026). `longInput*`: acima de `longAbove` tokens de entrada. */
export const ANTHROPIC_PRICES: Readonly<Record<string, { input: number; output: number; longAbove?: number; longInput?: number; longOutput?: number }>> = {
  'claude-opus-5-5': { input: 4, output: 20 },
  'claude-sonnet-5-5': { input: 2, output: 10 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5, longAbove: 100_000, longInput: 0.5, longOutput: 2.5 },
};

export type AnthropicUsage = Pick<Anthropic.Usage, 'input_tokens' | 'output_tokens'> & { cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null };

/** Custo real (US$) de uma resposta. null = modelo sem preço conhecido. */
export function anthropicCostUsd(model: string, u: AnthropicUsage): number | null {
  const p = ANTHROPIC_PRICES[model];
  if (!p) return null;
  const cacheW = u.cache_creation_input_tokens ?? 0;
  const cacheR = u.cache_read_input_tokens ?? 0;
  const long = p.longAbove !== undefined && u.input_tokens + cacheW + cacheR > p.longAbove;
  const pin = long ? p.longInput! : p.input;
  const pout = long ? p.longOutput! : p.output;
  return (u.input_tokens * pin + cacheW * pin * 1.25 + cacheR * pin * 0.1 + u.output_tokens * pout) / 1_000_000;
}

/** Teto superior (US$) para a reserva: entrada inteira como escrita de cache (1,25×) + saída máxima. */
export function anthropicMaxCostUsd(model: string, promptTokens: number, maxOutputTokens: number): number | null {
  const p = ANTHROPIC_PRICES[model];
  if (!p) return null;
  const long = p.longAbove !== undefined && promptTokens > p.longAbove;
  return (promptTokens * (long ? p.longInput! : p.input) * 1.25 + maxOutputTokens * (long ? p.longOutput! : p.output)) / 1_000_000;
}

/** Só o que usamos do SDK (testes injetam um falso; produção passa `new Anthropic().messages`). */
export interface AnthropicMessagesApi {
  create(params: Anthropic.MessageCreateParamsNonStreaming): Promise<Anthropic.Message>;
  stream(params: Anthropic.MessageStreamParams): { finalMessage(): Promise<Anthropic.Message> };
}

/** Cliente real: `new Anthropic()` lê ANTHROPIC_API_KEY do ambiente. */
export function createAnthropicMessages(): AnthropicMessagesApi {
  return new Anthropic().messages;
}

export interface AnthropicCall {
  /** Tarefa do catálogo (classification, editorial_draft, fact_check, editorial_review...). */
  task: string;
  model: string;
  /** Prompt de sistema CONGELADO (vai primeiro, com cache_control). */
  system: string;
  user: string;
  /** Opcional: imagem pública (https) enviada junto com o texto do usuário (checagem de relevância da foto da matéria). */
  imageUrl?: string;
  /** Opcional: a imagem já baixada (tem preferência sobre imageUrl; serve para sites que recusam o robô do provedor, como gov.br). */
  imageData?: { mediaType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'; base64: string };
  maxOutputTokens: number;
  /** Estimativa de tokens de entrada (para a reserva). */
  promptTokens: number;
  effort: 'low' | 'medium' | 'high';
  stream: boolean;
  idempotencyKey?: string;
  now: Date;
}

export type AnthropicCallResult =
  | { status: 'ok'; text: string; model: string; usage: AnthropicUsage; costUsd: number; reservationId: string; responseId: string }
  | { status: 'blocked'; reason: string; detail: string; costUsd?: number; reservationId?: string };

export interface AnthropicDeps { messages: AnthropicMessagesApi; gate: BudgetGate }

const label = (e: unknown): string => (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 300);

export async function callAnthropic(deps: AnthropicDeps, call: AnthropicCall): Promise<AnthropicCallResult> {
  const spec = TASK_CATALOG[call.task];
  if (!spec || spec.route === 'deterministic' || spec.lane !== 'text') return { status: 'blocked', reason: 'unknown_class', detail: `tarefa ${call.task} sem rota de texto` };
  const amountUsd = anthropicMaxCostUsd(call.model, call.promptTokens, call.maxOutputTokens);
  if (amountUsd === null) return { status: 'blocked', reason: 'budget_unknown_cost', detail: `modelo ${call.model} sem preço conhecido` };

  const reserve = await deps.gate.reserve({
    taskId: call.task, taskClass: spec.taskClass, lane: 'text', route: spec.route, provider: ANTHROPIC_PROVIDER, model: call.model,
    escalation: isAnthropicEscalation(call.model, call.task, spec.taskClass), amountUsd, at: call.now,
    ...(call.idempotencyKey ? { idempotencyKey: call.idempotencyKey } : {}),
  });
  if (!reserve.ok) return { status: 'blocked', reason: reserve.reason === 'kill_switch' ? 'kill_global' : `budget_${reserve.reason}`, detail: reserve.detail };

  const params: Anthropic.MessageCreateParamsNonStreaming = {
    model: call.model,
    max_tokens: call.maxOutputTokens,
    system: [{ type: 'text', text: call.system, cache_control: { type: 'ephemeral' } }],
    messages: [{
      role: 'user',
      content: call.imageData
        ? [{ type: 'image', source: { type: 'base64', media_type: call.imageData.mediaType, data: call.imageData.base64 } }, { type: 'text', text: call.user }]
        : call.imageUrl
        ? [{ type: 'image', source: { type: 'url', url: call.imageUrl } }, { type: 'text', text: call.user }]
        : call.user,
    }],
    output_config: { effort: call.effort },
  };
  let msg: Anthropic.Message;
  try {
    msg = call.stream ? await deps.messages.stream(params).finalMessage() : await deps.messages.create(params);
  } catch (err) {
    // Erro HTTP da API = requisição não atendida, sem cobrança: libera a reserva. Sem status (conexão caiu, tempo esgotado) = incerto: pendente.
    if (err instanceof Anthropic.RateLimitError) {
      await deps.gate.release(reserve.reservationId, 'HTTP 429 (limite de taxa), sem cobrança', call.now);
      return { status: 'blocked', reason: 'provider_rate_limited', detail: label(err) };
    }
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      await deps.gate.release(reserve.reservationId, `HTTP ${err.status} (credencial), sem cobrança`, call.now);
      return { status: 'blocked', reason: 'provider_auth', detail: 'ANTHROPIC_API_KEY ausente, inválida ou sem permissão' };
    }
    if (err instanceof Anthropic.APIError && typeof err.status === 'number') {
      await deps.gate.release(reserve.reservationId, `HTTP ${err.status}, sem cobrança`, call.now);
      return { status: 'blocked', reason: 'provider_rejected', detail: label(err) };
    }
    await deps.gate.markPending(reserve.reservationId, `resultado incerto: ${label(err)}`, call.now);
    return { status: 'blocked', reason: 'pending_reconciliation', detail: 'resultado incerto depois do envio: reserva pendente', reservationId: reserve.reservationId };
  }

  const costUsd = anthropicCostUsd(msg.model, msg.usage) ?? anthropicCostUsd(call.model, msg.usage) ?? amountUsd;
  await deps.gate.commit(reserve.reservationId, costUsd, call.now, msg.id);
  if (msg.stop_reason === 'refusal') {
    return { status: 'blocked', reason: 'model_refusal', detail: `recusa do modelo${msg.stop_details?.category ? ` (${msg.stop_details.category})` : ''}`, costUsd, reservationId: reserve.reservationId };
  }
  if (msg.stop_reason === 'max_tokens') {
    return { status: 'blocked', reason: 'max_tokens', detail: `saída cortada no limite de ${call.maxOutputTokens} tokens`, costUsd, reservationId: reserve.reservationId };
  }
  const text = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  return { status: 'ok', text, model: msg.model, usage: msg.usage, costUsd, reservationId: reserve.reservationId, responseId: msg.id };
}
