import type { ReaderPort, ReaderResult } from './collector';
import type { Source } from '../types';

/**
 * Leitura via Firecrawl (DP-127, reserva da Tavily). Só é usada se o worker montar a cadeia de provedores com LN_FIRECRAWL_API_KEY.
 * Documentação oficial (docs.firecrawl.dev, lida em 07/12/2026): POST /v1/scrape = 1 crédito por página (markdown, sem JSON);
 * POST /v1/search = 2 créditos por 10 resultados. Plano gratuito: 1.000 créditos por mês. 401 chave inválida; 402 sem crédito;
 * 429 limite de taxa (ou de crédito, quando o corpo fala de crédito). Proxy "stealth" (desbloqueio) NÃO é usado.
 */
export interface FirecrawlOptions { apiKey: string; baseUrl?: string; fetchImpl?: typeof fetch; timeoutMs?: number }

type J = Record<string, unknown>;
const isObj = (x: unknown): x is J => typeof x === 'object' && x !== null && !Array.isArray(x);
const CREDIT = /(credit|cr[ée]dito|quota|insufficient|payment)/i;

export function parseFirecrawlKey(env: { LN_FIRECRAWL_API_KEY?: string | undefined }): string | undefined {
  const k = env.LN_FIRECRAWL_API_KEY?.trim();
  return k ? k : undefined;
}

export class FirecrawlReader implements ReaderPort {
  readonly name = 'firecrawl';
  readonly unlocks = false;
  private readonly base: string;
  private readonly f: typeof fetch;
  private readonly timeout: number;
  constructor(private readonly o: FirecrawlOptions) {
    if (!o.apiKey?.trim()) throw new Error('FirecrawlReader: sem chave (LN_FIRECRAWL_API_KEY)');
    this.base = (o.baseUrl ?? 'https://api.firecrawl.dev').replace(/\/$/, '');
    this.f = o.fetchImpl ?? fetch;
    this.timeout = o.timeoutMs ?? 90_000;
  }

  private async post(path: string, body: J): Promise<{ status: number; json: J | null; text: string; retryAfterSec: number | null }> {
    const res = await this.f(`${this.base}${path}`, {
      method: 'POST', headers: { authorization: `Bearer ${this.o.apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(this.timeout),
    });
    const text = await res.text();
    let json: J | null = null;
    try { const j: unknown = JSON.parse(text); json = isObj(j) ? j : null; } catch { json = null; }
    const ra = Number(res.headers.get('retry-after'));
    return { status: res.status, json, text, retryAfterSec: Number.isFinite(ra) && ra > 0 ? ra : null };
  }

  private static quota(status: number, text: string): boolean { return status === 402 || status === 401 || (status === 429 && CREDIT.test(text)); }

  async read(url: string): Promise<ReaderResult> {
    const { status, json, text, retryAfterSec } = await this.post('/v1/scrape', { url, formats: ['markdown'], onlyMainContent: true, timeout: 60_000 });
    if (FirecrawlReader.quota(status, text)) return { status: 432, body: '', quotaExhausted: true };
    if (status === 429) return { status: 429, body: '', retryAfterSec };
    if (status < 200 || status >= 300) return { status, body: '' };
    const data = isObj(json?.['data']) ? (json!['data'] as J) : null;
    const md = typeof data?.['markdown'] === 'string' ? (data['markdown'] as string) : '';
    const meta = isObj(data?.['metadata']) ? (data!['metadata'] as J) : {};
    const page = Number(meta['statusCode'] ?? 200) || 200;
    if (!md.trim() || page >= 400) return { status: 502, body: '', failedUrl: true };
    return { status: 200, body: md, format: 'text' };
  }

  /** Páginas recentes da seção da fonte (busca restrita ao site), no máximo `limit`. */
  async discover(source: Source, limit: number): Promise<Array<{ url: string; title?: string; publishedAt?: string | null }>> {
    const prefix = source.sitemapPathPrefix ?? source.pathPrefix ?? '';
    const { status, json, text } = await this.post('/v1/search', { query: `site:${source.host}${prefix} ${source.name}`, limit: Math.min(Math.max(limit, 1), 10), tbs: 'qdr:m' });
    if (FirecrawlReader.quota(status, text)) throw new Error('cota do serviço esgotada (Firecrawl)');
    if (status === 429) throw new Error('HTTP 429 do Firecrawl na busca');
    if (status < 200 || status >= 300) throw new Error(`HTTP ${status} do Firecrawl na busca`);
    const results = Array.isArray(json?.['data']) ? (json!['data'] as unknown[]) : [];
    return results.filter(isObj).flatMap((r) => {
      const u = typeof r['url'] === 'string' ? r['url'] : '';
      try { const p = new URL(u); if (p.host.toLowerCase() !== source.host.toLowerCase() || !p.pathname.startsWith(prefix || '/')) return []; } catch { return []; }
      return [{ url: u, ...(typeof r['title'] === 'string' ? { title: r['title'] } : {}), publishedAt: null }];
    });
  }
}
