// Seleção do cliente. Padrão: simulado. Real só com a flag modelosHabilitados ligada (@ln/contracts) E chave.
// O cliente real foi exercitado contra a API em 05/12/2026 (teste de rede atrás de LN_TEST_OPENROUTER=1): a resposta do chat traz
// `model`, `provider` (host) e `usage.cost`; não traz `generation`, que é montada aqui a partir desses campos do MESMO corpo.
import { isEnabled, type FlagState } from '@ln/contracts';
import { isNoChargeStatus, ProviderRejectedError, type OpenRouterBody, type OpenRouterClient, type OpenRouterResponse } from './openrouter';
import { SimulatedOpenRouterClient } from './openrouter.mock';
import { realCallsAllowed } from './policy';

export interface ClientConfig {
  policy: { rules: { production_enabled: boolean }; qualification?: { mode?: { enabled?: boolean } } }; // production_enabled e modo de qualificação da política
  /** 'production' (padrão) ou 'qualification' (ADR-021: chamada real com production_enabled=false, só com o modo LIGADO na política). */
  mode?: 'production' | 'qualification';
  apiKey?: string;
  flags?: Partial<FlagState>;
}

export const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
export const OPENROUTER_CREDITS_URL = 'https://openrouter.ai/api/v1/credits';

// Prazo de resposta: estourar o prazo depois do envio é resultado incerto, não falha limpa.
const CHAT_TIMEOUT_MS = 120_000;

/** Vínculo de preço por `openrouter_id` (o cliente só precisa disto da política). */
export interface PriceLookup {
  models: readonly { binding?: { openrouter_id: string; price_usd_per_mtok: { input?: number; output?: number } } }[];
}

export interface RealClientOptions {
  /**
   * Política em uso: com ela, cada chamada leva `provider.max_price` = preço do catálogo do modelo pedido (base), e o OpenRouter
   * recusa (sem cobrança) um host mais caro que o preço reservado. Sem ela, nenhum teto por token é enviado.
   */
  prices?: PriceLookup;
}

/** Corpo enviado: pede a contabilidade de uso (`usage.cost`) e, com a política, o teto por token do modelo pedido. */
export function enrichBody(body: OpenRouterBody, prices?: PriceLookup): OpenRouterBody {
  const out: OpenRouterBody = { ...body, provider: { ...body.provider }, usage: { include: true } };
  const price = prices?.models.find((m) => m.binding?.openrouter_id === body.model)?.binding?.price_usd_per_mtok;
  if (!out.provider.max_price && price && typeof price.input === 'number' && typeof price.output === 'number') {
    out.provider.max_price = { prompt: price.input, completion: price.output };
  }
  return out;
}

/**
 * Evidência por chamada a partir do próprio corpo da resposta do chat: `generation.model` = `model`, `provider_name` = `provider` (host) e
 * `total_cost` = `usage.cost`. Campo ausente continua ausente (a checagem de evidência recusa); nada é inventado.
 */
export function normalizeResponse(json: OpenRouterResponse): OpenRouterResponse {
  if (json.generation) return json;
  const cost = json.usage?.cost;
  if (!json.model || !json.provider || typeof cost !== 'number') return json;
  return { ...json, generation: { model: json.model, provider_name: json.provider, total_cost: cost, ...(json.id ? { upstream_id: json.id } : {}), source: 'chat_response' } };
}

export function createRealOpenRouterClient(key: string, fetchImpl: typeof fetch, opts: RealClientOptions = {}): OpenRouterClient {
  return {
    async chat(body: OpenRouterBody): Promise<OpenRouterResponse> {
      let res: Response;
      try {
        res = await fetchImpl(OPENROUTER_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(enrichBody(body, opts.prices)),
          signal: AbortSignal.timeout(CHAT_TIMEOUT_MS),
        });
      } catch {
        // Erro de rede ou prazo: pode ter sido cobrado. A mensagem não traz a chave nem o corpo.
        throw new Error('OpenRouter: falha de rede ou prazo depois do envio (incerto)');
      }
      if (!res.ok) {
        if (isNoChargeStatus(res.status)) throw new ProviderRejectedError(res.status);
        throw new Error(`OpenRouter respondeu HTTP ${res.status} (incerto)`);
      }
      try {
        return normalizeResponse((await res.json()) as OpenRouterResponse);
      } catch {
        // HTTP aceito e resposta ilegível: houve cobrança possível. Incerto, nunca "sem custo".
        throw new Error('OpenRouter: resposta ilegível após HTTP aceito (incerto)');
      }
    },
  };
}

/**
 * Cliente REAL do OpenRouter com a mesma interface do `SimulatedOpenRouterClient` (`chat(body)`). A chave vem de OPENROUTER_API_KEY; nunca é
 * impressa nem vai a mensagem de erro. Só o portão de saldo (`BalanceGuard`) e o ledger do gateway decidem se a chamada sai.
 */
export class RealOpenRouterClient implements OpenRouterClient {
  private readonly inner: OpenRouterClient;
  constructor(o: { apiKey: string; fetchImpl?: typeof fetch; prices?: PriceLookup }) {
    if (!o.apiKey?.trim()) throw new Error('OPENROUTER_API_KEY ausente');
    this.inner = createRealOpenRouterClient(o.apiKey.trim(), o.fetchImpl ?? fetch, o.prices ? { prices: o.prices } : {});
  }
  static fromEnv(env: Record<string, string | undefined>, o: { fetchImpl?: typeof fetch; prices?: PriceLookup } = {}): RealOpenRouterClient {
    return new RealOpenRouterClient({ apiKey: env['OPENROUTER_API_KEY'] ?? '', ...o });
  }
  chat(body: OpenRouterBody): Promise<OpenRouterResponse> {
    return this.inner.chat(body);
  }
}

// Leitor do saldo (consulta gratuita). Formato da resposta: data.total_credits e data.total_usage.
// Formato ainda não conferido contra a documentação oficial; qualquer desvio falha fechado.
export function createOpenRouterCreditsReader(key: string, fetchImpl: typeof fetch): () => Promise<number> {
  return async () => {
    const res = await fetchImpl(OPENROUTER_CREDITS_URL, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`leitura de saldo: HTTP ${res.status}`);
    const json = (await res.json()) as { data?: { total_credits?: unknown; total_usage?: unknown } };
    const total = json.data?.total_credits;
    const used = json.data?.total_usage;
    if (typeof total !== 'number' || typeof used !== 'number') throw new Error('leitura de saldo: formato inesperado');
    return total - used;
  };
}

// Padrão: simulado. Flag desligada nunca usa a rede. Flag ligada sem chave é erro explícito.
export function selectClient(config: ClientConfig, fetchImpl: typeof fetch = fetch, opts: RealClientOptions = {}): OpenRouterClient {
  const flag = isEnabled('modelosHabilitados', config.flags);
  const allowed = config.mode === 'qualification'
    ? flag && config.policy.rules.production_enabled === false && config.policy.qualification?.mode?.enabled === true
    : realCallsAllowed(config.policy, flag);
  if (!allowed) return new SimulatedOpenRouterClient();
  if (!config.apiKey) throw new Error('chamadas de modelo habilitadas, mas a chave do OpenRouter está ausente');
  return createRealOpenRouterClient(config.apiKey, fetchImpl, opts);
}
