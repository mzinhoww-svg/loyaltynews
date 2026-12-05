// Contrato do cliente OpenRouter (DP-05): único acesso a modelos. Só o corpo e a checagem de evidência ficam aqui.
// Nenhuma chamada sai deste arquivo.

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OpenRouterBody {
  model: string;
  messages: ChatMessage[];
  max_tokens: number;
  provider: {
    data_collection: 'deny'; // obrigatório em toda chamada
    require_parameters: true;
    zdr?: true; // exigido em trabalho editorial não publicado
    allow_fallbacks?: false; // modo qualification: o OpenRouter não troca de provedor
    /** Teto por token (USD por milhão) no endpoint escolhido: impede que o OpenRouter roteie para um host mais caro que o catálogo. */
    max_price?: { prompt: number; completion: number };
  };
  /** Contabilidade de uso do OpenRouter: garante `usage.cost` na resposta (custo real gravado no ledger). */
  usage?: { include: true };
  // Proibidos pela política: lista de modelos (fallback silencioso) e plugins de busca web.
  models?: never;
  plugins?: never;
}

export interface OpenRouterResponse {
  id?: string;
  model?: string;
  choices?: { message?: { content?: string } }[];
  usage?: {
    cost?: number;
    prompt_tokens?: number;
    completion_tokens?: number;
    prompt_tokens_details?: { cached_tokens?: number };
  };
  generation?: {
    model?: string;
    provider_name?: string;
    total_cost?: number;
    upstream_id?: string;
    /** De onde veio a evidência: o próprio corpo da resposta do chat (cliente real) ou `GET /generation` (conciliação). */
    source?: 'chat_response' | 'generation_endpoint';
  };
  /** Host que atendeu (campo de topo do OpenRouter, ex.: "Google", "OpenAI"). */
  provider?: string;
}

export interface OpenRouterClient {
  chat(body: OpenRouterBody): Promise<OpenRouterResponse>;
}

export function buildRequestBody(p: {
  openrouterId: string;
  messages: ChatMessage[];
  maxTokens: number;
  zdrRequired: boolean;
  /** false = o OpenRouter não pode trocar de provedor (modo qualification: allow_fallbacks=false). */
  allowFallbacks?: boolean;
}): OpenRouterBody {
  const body: OpenRouterBody = {
    model: p.openrouterId,
    messages: p.messages,
    max_tokens: p.maxTokens,
    provider: { data_collection: 'deny', require_parameters: true },
  };
  if (p.zdrRequired) body.provider.zdr = true;
  if (p.allowFallbacks === false) body.provider.allow_fallbacks = false;
  return body;
}

// Evidências exigidas pela política (review_evidence). Qualquer campo faltando invalida a saída.
export function checkEvidence(r: OpenRouterResponse): string[] {
  const missing: string[] = [];
  if (!r.id) missing.push('id');
  if (!r.model) missing.push('model');
  if (typeof r.usage?.cost !== 'number') missing.push('usage.cost');
  if (typeof r.usage?.prompt_tokens !== 'number') missing.push('usage.prompt_tokens');
  if (typeof r.usage?.completion_tokens !== 'number') missing.push('usage.completion_tokens');
  if (!r.generation) {
    missing.push('generation');
  } else {
    if (!r.generation.model || r.generation.model !== r.model) missing.push('generation.model');
    if (!r.generation.provider_name) missing.push('generation.provider_name');
    if (typeof r.generation.total_cost !== 'number') missing.push('generation.total_cost');
  }
  return missing;
}

// Status que garantem que a chamada NÃO foi cobrada. Qualquer outro erro depois do envio é incerto.
const NO_CHARGE_STATUSES: readonly number[] = [400, 401, 402, 403, 404, 422, 429];

export function isNoChargeStatus(status: number): boolean {
  return NO_CHARGE_STATUSES.includes(status);
}

// Rejeição com status sem cobrança: a reserva pode ser liberada e o fallback é seguro.
export class ProviderRejectedError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`provedor rejeitou com HTTP ${status} (sem cobrança)`);
    this.name = 'ProviderRejectedError';
    this.status = status;
  }
}
