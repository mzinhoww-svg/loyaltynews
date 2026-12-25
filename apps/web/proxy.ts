import { NextResponse, type NextRequest } from 'next/server';
import { caminhoDoPedido } from './lib/studio/login';
import { CABECALHO_ARTIGO, chaveDoArquivo, slugDoCaminho } from './lib/blog/tipos';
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

const baseDaApi = () => (process.env.PORTAL_API_BASE_URL || `http://127.0.0.1:${process.env.PORT || 3000}`).replace(/\/$/, '');

/** `/<chave>.txt` do IndexNow (webhook do blog): só a chave em uso responde aqui; qualquer outro .txt segue como sempre. */
async function arquivoDoIndexNow(pathname: string): Promise<NextResponse | null> {
  const chave = chaveDoArquivo(pathname);
  if (!chave) return null;
  try {
    const r = await fetch(`${baseDaApi()}/api/sorank/indexnow?chave=${chave}`, { cache: 'no-store', signal: AbortSignal.timeout(REDIRECT_TIMEOUT_MS) });
    return r.ok ? new NextResponse(await r.text(), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } }) : null;
  } catch {
    return null;
  }
}

async function regrasDeRedirect(): Promise<RegraRedirect[]> {
  const now = Date.now();
  if (cache && now - cache.at < cache.ttl) return cache.regras;
  try {
    const res = await fetch(`${baseDaApi()}/api/publico/site/redirects`, {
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
  const leitura = req.method === 'GET' || req.method === 'HEAD';
  const chaveNoAr = leitura ? await arquivoDoIndexNow(pathname) : null;
  if (chaveNoAr) return chaveNoAr;
  if (process.env.PORTAL_SOURCE === 'api' && !rotaReservada(pathname) && leitura) {
    const regra = regraPara({ pathname, search }, await regrasDeRedirect());
    if (regra) {
      const res = NextResponse.redirect(new URL(regra.destino, req.url), regra.codigo);
      if (indexingBlocked()) res.headers.set('X-Robots-Tag', NOINDEX_HEADER);
      return res;
    }
  }
  // Studio: o guard das páginas não conhece o caminho; o proxy o entrega num cabeçalho interno (sobrescreve o que o cliente mandou)
  // para a tela de entrada devolver a pessoa ao destino pedido. O destino é revalidado (destinoSeguro) antes de qualquer uso.
  // Artigo do blog: o layout raiz também não conhece o caminho e precisa do idioma e dos dados estruturados do artigo.
  let res: NextResponse;
  const artigo = slugDoCaminho(pathname);
  if (pathname === '/studio' || pathname.startsWith('/studio/')) {
    const h = new Headers(req.headers);
    h.set('x-ln-studio-path', caminhoDoPedido(pathname, search));
    res = NextResponse.next({ request: { headers: h } });
  } else if (artigo || req.headers.has(CABECALHO_ARTIGO)) {
    const h = new Headers(req.headers);
    if (artigo) h.set(CABECALHO_ARTIGO, artigo);
    else h.delete(CABECALHO_ARTIGO);
    res = NextResponse.next({ request: { headers: h } });
  } else {
    res = NextResponse.next();
  }
  if (indexingBlocked()) res.headers.set('X-Robots-Tag', NOINDEX_HEADER);
  return res;
}

export const config = { matcher: '/:path*' };
