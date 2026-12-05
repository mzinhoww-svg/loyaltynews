/**
 * Cliente de geração de imagem pela OpenRouter (POST /api/v1/chat/completions com `modalities: ['image']`; a imagem volta em
 * `choices[0].message.images[].image_url.url` como data URL base64 e o custo em `usage.cost`, em US$).
 *
 * Este pacote não faz rede (isolation.test.ts): o transporte HTTP é INJETADO. Em produção, quem compõe (apps/workers) passa o `fetch`
 * global, que tem exatamente a forma de `ImageHttpPost`. Chave: env OPENROUTER_API_KEY; no sandbox de desenvolvimento um proxy
 * injeta a chave real nas requisições a openrouter.ai, então o valor `proxy-injected` basta.
 */

export const OPENROUTER_CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';

/**
 * Modelo padrão, conferido em GET https://openrouter.ai/api/v1/models?output_modalities=image (05/12/2026):
 * `black-forest-labs/flux.2-klein-4b`, saída só imagem, `pricing.image_output` = US$ 0.00000341796875 por unidade de saída;
 * a BFL cobra por megapixel (4096 unidades/MP), então 1024×1024 ≈ US$ 0.014 por imagem. Reserva no orçamento: teto de US$ 0.03
 * (até ~2 MP); a conciliação usa o `usage.cost` real devolvido pela OpenRouter.
 */
export const DEFAULT_ILLUSTRATION_MODEL = {
  id: 'black-forest-labs/flux.2-klein-4b',
  estimatedUsdPerImage: 0.014,
  maxUsdPerImage: 0.03,
} as const;

export interface IllustrationModel { id: string; estimatedUsdPerImage: number; maxUsdPerImage: number }

/** Forma mínima de `fetch` usada aqui (o `fetch` global encaixa). */
export type ImageHttpPost = (url: string, init: { method: 'POST'; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ status: number; text(): Promise<string> }>;

export type ImageGenResult =
  | { ok: true; bytes: Uint8Array; generationId: string | null; costUsd: number | null; model: string }
  /**
   * `no_charge`: o provedor recusou com status que garante não cobrança (400, 401, 402, 403, 404, 422, 429) ⇒ a reserva pode ser liberada.
   * `uncertain`: falha depois do envio (rede, tempo, 5xx) ⇒ pode ter sido cobrado; a reserva fica pendente de conciliação.
   * `invalid_output`: 200 sem imagem utilizável ⇒ foi cobrado; concilia pelo custo informado.
   */
  | { ok: false; kind: 'no_charge' | 'uncertain' | 'invalid_output'; status: number | null; detail: string; generationId?: string | null; costUsd?: number | null };

export interface ImageModelClient {
  generate(input: { prompt: string; model: string; seed?: number }): Promise<ImageGenResult>;
}

export interface OpenRouterImageClientOptions {
  post: ImageHttpPost;
  /** OPENROUTER_API_KEY; padrão `proxy-injected` (sandbox com proxy que injeta a chave). Nunca é logada nem devolvida em erro. */
  apiKey?: string;
  timeoutMs?: number;
  /** `['image']` para modelos só de imagem; modelos texto+imagem (Gemini) aceitam `['image', 'text']`. */
  modalities?: readonly ('image' | 'text')[];
}

const NO_CHARGE = new Set([400, 401, 402, 403, 404, 422, 429]);
const DATA_URL = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/;

export function createOpenRouterImageClient(opts: OpenRouterImageClientOptions): ImageModelClient {
  const apiKey = opts.apiKey?.trim() || 'proxy-injected';
  const timeoutMs = opts.timeoutMs ?? 90_000;
  return {
    async generate({ prompt, model, seed }) {
      const body = JSON.stringify({
        model,
        modalities: opts.modalities ?? ['image'],
        messages: [{ role: 'user', content: prompt }],
        usage: { include: true },
        ...(seed !== undefined ? { seed } : {}),
      });
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), timeoutMs);
      let status: number;
      let text: string;
      try {
        const r = await opts.post(OPENROUTER_CHAT_URL, { method: 'POST', headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' }, body, signal: ac.signal });
        status = r.status;
        text = await r.text();
      } catch (e) {
        return { ok: false, kind: 'uncertain', status: null, detail: `falha de transporte: ${e instanceof Error ? e.name : 'erro'}` };
      } finally {
        clearTimeout(timer);
      }
      let json: unknown = null;
      try { json = JSON.parse(text); } catch { /* corpo não JSON */ }
      const err = (json as { error?: { message?: unknown; code?: unknown } } | null)?.error;
      if (status !== 200 || err) {
        const code = typeof err?.code === 'number' ? err.code : status;
        const detail = `HTTP ${status}${typeof err?.message === 'string' ? `: ${err.message.slice(0, 200)}` : ''}`;
        return { ok: false, kind: NO_CHARGE.has(code) || NO_CHARGE.has(status) ? 'no_charge' : 'uncertain', status, detail };
      }
      const j = json as { id?: unknown; model?: unknown; usage?: { cost?: unknown }; choices?: { message?: { images?: { image_url?: { url?: unknown } }[] } }[] };
      const generationId = typeof j.id === 'string' ? j.id : null;
      const costUsd = typeof j.usage?.cost === 'number' && Number.isFinite(j.usage.cost) && j.usage.cost >= 0 ? j.usage.cost : null;
      const url = j.choices?.[0]?.message?.images?.[0]?.image_url?.url;
      const m = typeof url === 'string' ? DATA_URL.exec(url) : null;
      if (!m) return { ok: false, kind: 'invalid_output', status, detail: 'resposta sem imagem em data URL base64', generationId, costUsd };
      const bytes = new Uint8Array(Buffer.from(m[2]!.replace(/\s+/g, ''), 'base64'));
      if (bytes.length === 0) return { ok: false, kind: 'invalid_output', status, detail: 'imagem vazia', generationId, costUsd };
      return { ok: true, bytes, generationId, costUsd, model: typeof j.model === 'string' ? j.model : model };
    },
  };
}
