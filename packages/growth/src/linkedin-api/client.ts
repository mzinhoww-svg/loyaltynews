// Publicação DIRETA na página Loyalty News pela API do LinkedIn (Posts API + Images API, versão 2026-11), usada só pelo auto-post do
// LinkedIn (`pipeline/linkedin-autopost.ts`) para que as menções a empresas funcionem (a mLabs publica o little text cru). Não é
// exportado por nenhuma entrada pública do pacote. Só UMA página: `urn:li:organization:<LN_LINKEDIN_ORG_ID>`, padrão a Loyalty News.
// Token: OAuth de 3 pernas de um admin da página, escopo `w_organization_social` (produto Community Management API). Vale 60 dias.

export const LOYALTY_NEWS_LINKEDIN_ORG_ID = '145482856';
export const LINKEDIN_API_BASE = 'https://api.linkedin.com/rest';
export const LINKEDIN_API_VERSION_DEFAULT = '202611';

export interface LinkedInDirectConfig {
  accessToken: string;
  orgId: string;
  apiVersion: string;
  fetchImpl: typeof fetch;
  /** Tempo máximo de cada chamada. */
  timeoutMs: number;
}

/** Erro com o momento em que aconteceu: `antes_do_post` = nada foi publicado (pode cair na mLabs); `post_incerto` = pode ter saído. */
export class LinkedInApiError extends Error {
  constructor(
    readonly stage: 'imagem_inicio' | 'imagem_envio' | 'post',
    readonly status: number | null,
    readonly certainNotPublished: boolean,
  ) {
    super(`linkedin_api:${stage}:${status ?? 'rede'}`);
    this.name = 'LinkedInApiError';
  }
  /** Código curto para registro/log. */
  get reason(): string {
    return `${this.stage}:${this.status ?? 'rede'}`;
  }
}

function headers(cfg: LinkedInDirectConfig, json = true): Record<string, string> {
  return {
    Authorization: `Bearer ${cfg.accessToken}`,
    'LinkedIn-Version': cfg.apiVersion,
    'X-Restli-Protocol-Version': '2.0.0',
    ...(json ? { 'Content-Type': 'application/json' } : {}),
  };
}

async function call(cfg: LinkedInDirectConfig, url: string, init: RequestInit): Promise<Response> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), cfg.timeoutMs);
  try {
    return await cfg.fetchImpl(url, { ...init, signal: ac.signal });
  } finally {
    clearTimeout(t);
  }
}

/** Sobe o PNG do card e devolve o `urn:li:image:…`. Qualquer falha aqui = nada publicado. */
export async function uploadCardImage(cfg: LinkedInDirectConfig, png: Uint8Array): Promise<string> {
  const owner = `urn:li:organization:${cfg.orgId}`;
  let res: Response;
  try {
    res = await call(cfg, `${LINKEDIN_API_BASE}/images?action=initializeUpload`, {
      method: 'POST', headers: headers(cfg), body: JSON.stringify({ initializeUploadRequest: { owner } }),
    });
  } catch {
    throw new LinkedInApiError('imagem_inicio', null, true);
  }
  if (!res.ok) throw new LinkedInApiError('imagem_inicio', res.status, true);
  const body = (await res.json().catch(() => null)) as { value?: { uploadUrl?: string; image?: string } } | null;
  const uploadUrl = body?.value?.uploadUrl;
  const image = body?.value?.image;
  if (!uploadUrl || !image || !/^urn:li:image:[A-Za-z0-9_-]+$/.test(image) || !/^https:\/\/[a-z0-9.-]+\.linkedin\.com\//i.test(uploadUrl)) {
    throw new LinkedInApiError('imagem_inicio', res.status, true);
  }
  let put: Response;
  try {
    put = await call(cfg, uploadUrl, { method: 'PUT', headers: { Authorization: `Bearer ${cfg.accessToken}`, 'Content-Type': 'application/octet-stream' }, body: png as unknown as BodyInit });
  } catch {
    throw new LinkedInApiError('imagem_envio', null, true);
  }
  if (!put.ok) throw new LinkedInApiError('imagem_envio', put.status, true);
  return image;
}

/**
 * Cria o post (imagem + texto em little text) na página. Devolve o URN do post (`x-restli-id`). 4xx = recusado, nada publicado;
 * falha de rede ou 5xx = incerto (pode ter saído): quem chama NÃO deve repetir pela mLabs.
 */
export async function createImagePost(cfg: LinkedInDirectConfig, commentary: string, imageUrn: string, altText: string): Promise<string> {
  const body = {
    author: `urn:li:organization:${cfg.orgId}`,
    commentary,
    visibility: 'PUBLIC',
    distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
    content: { media: { id: imageUrn, altText: altText.slice(0, 4086) } },
    lifecycleState: 'PUBLISHED',
    isReshareDisabledByAuthor: false,
  };
  let res: Response;
  try {
    res = await call(cfg, `${LINKEDIN_API_BASE}/posts`, { method: 'POST', headers: headers(cfg), body: JSON.stringify(body) });
  } catch {
    throw new LinkedInApiError('post', null, false);
  }
  if (res.status >= 400 && res.status < 500) throw new LinkedInApiError('post', res.status, true);
  if (!res.ok) throw new LinkedInApiError('post', res.status, false);
  const id = res.headers.get('x-restli-id') ?? res.headers.get('x-linkedin-id');
  if (!id || !/^urn:li:(share|ugcPost):\d+$/.test(id)) throw new LinkedInApiError('post', res.status, false);
  return id;
}

/** Configuração a partir do ambiente. Sem token ou com `LN_LINKEDIN_DIRECT=0`: `null` (o post segue pela mLabs, como antes). */
export function linkedinDirectFromEnv(env: Record<string, string | undefined>, fetchImpl?: typeof fetch): LinkedInDirectConfig | null {
  const accessToken = env.LN_LINKEDIN_ACCESS_TOKEN?.trim();
  if (!accessToken || env.LN_LINKEDIN_DIRECT?.trim() === '0') return null;
  const orgId = env.LN_LINKEDIN_ORG_ID?.trim() || LOYALTY_NEWS_LINKEDIN_ORG_ID;
  if (orgId !== LOYALTY_NEWS_LINKEDIN_ORG_ID) return null; // só a página Loyalty News; outra página exige mudança de código revisada
  const apiVersion = /^\d{6}$/.test(env.LN_LINKEDIN_API_VERSION?.trim() ?? '') ? env.LN_LINKEDIN_API_VERSION!.trim() : LINKEDIN_API_VERSION_DEFAULT;
  return { accessToken, orgId, apiVersion, fetchImpl: fetchImpl ?? fetch, timeoutMs: 30_000 };
}

/**
 * Dias até o token vencer, se `LN_LINKEDIN_TOKEN_EXPIRES_AT` (ISO) estiver definido. Serve ao aviso no log (7 dias antes).
 */
export function tokenDaysLeft(env: Record<string, string | undefined>, now: Date): number | null {
  const at = Date.parse(env.LN_LINKEDIN_TOKEN_EXPIRES_AT?.trim() ?? '');
  if (!Number.isFinite(at)) return null;
  return Math.floor((at - now.getTime()) / 86_400_000);
}
