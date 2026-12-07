import type { ReaderPort, ReaderResult } from './collector';
import type { Source } from '../types';

/**
 * Leitura via Exa (DP-127, segunda reserva, depois de Tavily e Firecrawl). Só entra na cadeia com LN_EXA_API_KEY no ambiente.
 * Documentação oficial (exa.ai/docs, lida em 07/12/2026): POST /search (lite ≈ US$ 4 por mil) com includeDomains; POST /contents
 * (≈ US$ 1 por mil páginas, só texto). Plano gratuito: US$ 10 por mês, renovados. 401 chave inválida; 402 sem crédito; 429 taxa.
 * O Exa devolve o que o próprio índice tem: não desbloqueia páginas.
 */
export interface ExaOptions { apiKey: string; baseUrl?: string; fetchImpl?: typeof fetch; timeoutMs?: number }

type J = Record<string, unknown>;
const isObj = (x: unknown): x is J => typeof x === 'object' && x !== null && !Array.isArray(x);

export function parseExaKey(env: { LN_EXA_API_KEY?: string | undefined }): string | undefined {
  const k = env.LN_EXA_API_KEY?.trim();
  return k ? k : undefined;
}

export class ExaReader implements ReaderPort {
  readonly name = 'exa';
  readonly unlocks = false;
  private readonly base: string;
  private readonly f: typeof fetch;
  private readonly timeout: number;
  constructor(private readonly o: ExaOptions) {
    if (!o.apiKey?.trim()) throw new Error('ExaReader: sem chave (LN_EXA_API_KEY)');
    this.base = (o.baseUrl ?? 'https://api.exa.ai').replace(/\/$/, '');
    this.f = o.fetchImpl ?? fetch;
    this.timeout = o.timeoutMs ?? 60_000;
  }

  private async post(path: string, body: J): Promise<{ status: number; json: J | null; retryAfterSec: number | null }> {
    const res = await this.f(`${this.base}${path}`, {
      method: 'POST', headers: { 'x-api-key': this.o.apiKey, 'content-type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(this.timeout),
    });
    let json: J | null = null;
    try { const j: unknown = JSON.parse(await res.text()); json = isObj(j) ? j : null; } catch { json = null; }
    const ra = Number(res.headers.get('retry-after'));
    return { status: res.status, json, retryAfterSec: Number.isFinite(ra) && ra > 0 ? ra : null };
  }

  async read(url: string): Promise<ReaderResult> {
    const { status, json, retryAfterSec } = await this.post('/contents', { urls: [url], text: true });
    if (status === 401 || status === 402) return { status: 432, body: '', quotaExhausted: true };
    if (status === 429 || status === 503) return { status: 429, body: '', retryAfterSec };
    if (status < 200 || status >= 300) return { status, body: '' };
    const st = Array.isArray(json?.['statuses']) ? (json!['statuses'] as unknown[])[0] : undefined;
    if (isObj(st) && st['status'] === 'error') return { status: 502, body: '', failedUrl: true };
    const r0 = Array.isArray(json?.['results']) ? (json!['results'] as unknown[])[0] : undefined;
    const text = isObj(r0) && typeof r0['text'] === 'string' ? (r0['text'] as string) : '';
    if (!text.trim()) return { status: 502, body: '', failedUrl: true };
    return { status: 200, body: text, format: 'text' };
  }

  /** Páginas recentes da seção da fonte (busca restrita ao domínio), no máximo `limit`. */
  async discover(source: Source, limit: number): Promise<Array<{ url: string; title?: string; publishedAt?: string | null }>> {
    const prefix = source.sitemapPathPrefix ?? source.pathPrefix ?? '';
    const { status, json } = await this.post('/search', {
      query: `${source.name}: novidades, regras e campanhas recentes`, numResults: Math.min(Math.max(limit, 1), 10), type: 'lite', includeDomains: [source.host],
    });
    if (status === 401 || status === 402) throw new Error('cota do serviço esgotada (Exa)');
    if (status === 429 || status === 503) throw new Error('HTTP 429 do Exa na busca');
    if (status < 200 || status >= 300) throw new Error(`HTTP ${status} do Exa na busca`);
    const results = Array.isArray(json?.['results']) ? (json!['results'] as unknown[]) : [];
    return results.filter(isObj).flatMap((r) => {
      const u = typeof r['url'] === 'string' ? r['url'] : '';
      try { const p = new URL(u); if (p.host.toLowerCase() !== source.host.toLowerCase() || !p.pathname.startsWith(prefix || '/')) return []; } catch { return []; }
      const d = typeof r['publishedDate'] === 'string' ? new Date(r['publishedDate']) : null;
      return [{ url: u, ...(typeof r['title'] === 'string' ? { title: r['title'] } : {}), publishedAt: d && !Number.isNaN(d.getTime()) ? d.toISOString() : null }];
    });
  }
}
