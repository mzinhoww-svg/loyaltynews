import { NextResponse, type NextRequest } from 'next/server';
import { caminhoDoPedido } from './lib/studio/login';
import { NOINDEX_HEADER, indexingBlocked } from './app/(portal)/_lib/indexing';
import { regrasDoEnvelope, regraPara, rotaReservada, type RegraRedirect } from './app/(portal)/_lib/redirects';

/**
 * Redirecionamentos salvos no Studio (P53): a lista vem de `/api/publico/site/redirects`, que tem cache público de
 * 60 s. O proxy guarda a última lista boa pelo mesmo período (15 s quando a API falha) para não consultar a API a
 * cada página. Sem fonte api não há redirecionamentos: a vitrine e os testes MOCK não dependem da API.
 */
const REDIRECT_TTL_MS = 60_000;
const REDIRECT_FALHA_TTL_MS = 15_000;
const REDIRECT_TIMEOUT_MS = 1_500;
let cache: { regras: RegraRedirect[]; at: number; ttl: number } | undefined;

async function regrasDeRedirect(): Promise<RegraRedirect[]> {
  const now = Date.now();
  if (cache && now - cache.at < cache.ttl) return cache.regras;
  const base = (process.env.PORTAL_API_BASE_URL || `http://127.0.0.1:${process.env.PORT || 3000}`).replace(/\/$/, '');
  try {
    const res = await fetch(`${base}/api/publico/site/redirects`, {
      cache: 'no-store',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(REDIRECT_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const regras = regrasDoEnvelope(await res.json());
    cache = { regras, at: now, ttl: REDIRECT_TTL_MS };
    return regras;
  } catch {
    // API fora do ar/lenta: mantém a última lista boa e tenta de novo em 15 s (a página continua servida).
    const regras = cache?.regras ?? [];
    cache = { regras, at: now, ttl: REDIRECT_FALHA_TTL_MS };
    return regras;
  }
}

/**
 * Fora de produção (APP_ENV diferente de "production") ou com fonte MOCK, TODA resposta leva
 * `X-Robots-Tag: noindex, nofollow` (portal, Studio, API, arquivos estáticos).
 * Decidido em tempo de execução: o mesmo build serve staging e produção conforme o ambiente.
 */
export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (process.env.PORTAL_SOURCE === 'api' && !rotaReservada(pathname) && (req.method === 'GET' || req.method === 'HEAD')) {
    const regra = regraPara({ pathname, search }, await regrasDeRedirect());
    if (regra) {
      const res = NextResponse.redirect(new URL(regra.destino, req.url), regra.codigo);
      if (indexingBlocked()) res.headers.set('X-Robots-Tag', NOINDEX_HEADER);
      return res;
    }
  }
  // Studio: o guard das páginas não conhece o caminho; o proxy o entrega num cabeçalho interno (sobrescreve o que o cliente mandou)
  // para a tela de entrada devolver a pessoa ao destino pedido. O destino é revalidado (destinoSeguro) antes de qualquer uso.
  let res: NextResponse;
  if (pathname === '/studio' || pathname.startsWith('/studio/')) {
    const h = new Headers(req.headers);
    h.set('x-ln-studio-path', caminhoDoPedido(pathname, search));
    res = NextResponse.next({ request: { headers: h } });
  } else {
    res = NextResponse.next();
  }
  if (indexingBlocked()) res.headers.set('X-Robots-Tag', NOINDEX_HEADER);
  return res;
}

export const config = { matcher: '/:path*' };
