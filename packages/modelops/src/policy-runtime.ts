// Política de PRODUÇÃO em execução (Fábrica autônoma): o que foi verificado na política (bloco `verification`) e a reverificação a cada
// ciclo contra o catálogo público do OpenRouter. Falha fechada: preço acima do catálogo, modelo fora da listagem ou endpoint ZDR ausente
// = o modelo NÃO é renovado (o preço vence em `price_expiry_days` e o roteador bloqueia) e NÃO entra como ZDR verificado.
import type { ModelPolicy } from './types';

export const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models';
export const OPENROUTER_ZDR_URL = 'https://openrouter.ai/api/v1/endpoints/zdr';

/** Ids (da política) qualificados e com ZDR verificado, como declarados no bloco `verification`. Só ids que existem em `models`. */
export function verifiedModelIds(policy: ModelPolicy): { qualifiedModelIds: string[]; zdrVerifiedModelIds: string[] } {
  const v = (policy as { verification?: { qualified_model_ids?: unknown; zdr_verified_model_ids?: unknown } }).verification;
  const ids = new Set(policy.models.map((m) => m.id));
  const list = (x: unknown): string[] => (Array.isArray(x) ? x.filter((i): i is string => typeof i === 'string' && ids.has(i)) : []);
  return { qualifiedModelIds: list(v?.qualified_model_ids), zdrVerifiedModelIds: list(v?.zdr_verified_model_ids) };
}

interface ListingPricing { prompt?: string; completion?: string }
interface ListingModel { id?: string; canonical_slug?: string; pricing?: ListingPricing }
interface ZdrEndpoint { model_id?: string; pricing?: ListingPricing; supported_parameters?: string[] }

/** USD por token (texto da listagem) → micro-USD por milhão de tokens (inteiro, sem erro de ponto flutuante). */
const perTokenToMicroPerMtok = (s: string | undefined): number | null => {
  const n = Number(s);
  return s !== undefined && Number.isFinite(n) && n >= 0 ? Math.round(n * 1e12) : null;
};
const usdPerMtokToMicro = (n: number | undefined): number | null => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.round(n * 1e6) : null);

const withinCatalog = (p: ListingPricing | undefined, input: number | undefined, output: number | undefined): boolean => {
  const li = perTokenToMicroPerMtok(p?.prompt);
  const lo = perTokenToMicroPerMtok(p?.completion);
  const ci = usdPerMtokToMicro(input);
  const co = usdPerMtokToMicro(output);
  return li !== null && lo !== null && ci !== null && co !== null && li <= ci && lo <= co;
};

export interface RuntimeVerification {
  /** Cópia da política com `price_as_of` renovado SÓ nos modelos cujo preço de catálogo ainda cobre a listagem. */
  policy: ModelPolicy;
  qualifiedModelIds: string[];
  /** Declarados na política E com endpoint ZDR vivo dentro do preço do catálogo e que aceita max_tokens. */
  zdrVerifiedModelIds: string[];
  refreshed: string[];
  problems: string[];
}

async function getJson(fetchImpl: typeof fetch, url: string): Promise<unknown> {
  const res = await fetchImpl(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/**
 * Reverifica preços e ZDR na listagem pública (sem chave). Erro de rede = nada renovado e nenhum ZDR confirmado (as chamadas que exigem ZDR
 * ficam bloqueadas até a próxima leitura boa). Nunca BAIXA o preço do catálogo nem acrescenta modelo: só confirma o que a política já diz.
 */
export async function reverifyPolicy(policy: ModelPolicy, fetchImpl: typeof fetch, now: Date): Promise<RuntimeVerification> {
  const declared = verifiedModelIds(policy);
  const problems: string[] = [];
  let listing: ListingModel[] = [];
  let zdr: ZdrEndpoint[] = [];
  try {
    listing = ((await getJson(fetchImpl, OPENROUTER_MODELS_URL)) as { data?: ListingModel[] }).data ?? [];
    if (!Array.isArray(listing) || listing.length === 0) throw new Error('listagem vazia');
  } catch (e) {
    problems.push(`listagem de modelos indisponível (${e instanceof Error ? e.message : 'erro'}): preços não renovados`);
    listing = [];
  }
  try {
    zdr = ((await getJson(fetchImpl, OPENROUTER_ZDR_URL)) as { data?: ZdrEndpoint[] }).data ?? [];
    if (!Array.isArray(zdr)) throw new Error('formato inesperado');
  } catch (e) {
    problems.push(`listagem ZDR indisponível (${e instanceof Error ? e.message : 'erro'}): nenhum ZDR confirmado neste ciclo`);
    zdr = [];
  }
  const asOf = now.toISOString();
  const refreshed: string[] = [];
  const models = policy.models.map((m) => {
    const b = m.binding;
    if (!b || listing.length === 0) return m;
    const l = listing.find((x) => x.id === b.openrouter_id);
    if (!l) { problems.push(`${m.id}: ${b.openrouter_id} fora da listagem`); return m; }
    if (b.canonical_slug && l.canonical_slug && l.canonical_slug !== b.canonical_slug) {
      problems.push(`${m.id}: versão mudou (${b.canonical_slug} → ${l.canonical_slug})`);
      return m;
    }
    if (!withinCatalog(l.pricing, b.price_usd_per_mtok.input, b.price_usd_per_mtok.output)) {
      problems.push(`${m.id}: preço da listagem acima do catálogo`);
      return m;
    }
    refreshed.push(m.id);
    return { ...m, binding: { ...b, price_as_of: asOf, price_source: `${OPENROUTER_MODELS_URL} (reverificado em execução)` } };
  });
  const zdrVerifiedModelIds = declared.zdrVerifiedModelIds.filter((id) => {
    const b = policy.models.find((m) => m.id === id)?.binding;
    if (!b) return false;
    const ok = zdr.some((e) => e.model_id === b.openrouter_id && (e.supported_parameters ?? []).includes('max_tokens') && withinCatalog(e.pricing, b.price_usd_per_mtok.input, b.price_usd_per_mtok.output));
    if (!ok && zdr.length) problems.push(`${id}: sem endpoint ZDR dentro do preço do catálogo`);
    return ok;
  });
  return { policy: { ...policy, models }, qualifiedModelIds: declared.qualifiedModelIds, zdrVerifiedModelIds, refreshed, problems };
}
