/**
 * Redirecionamentos do site (P53): o Studio grava `site_redirects` e a API pública os expõe em
 * `/api/publico/site/redirects`; aqui o portal PASSA a aplicá-los, no proxy, antes de qualquer página.
 *
 * Regras de segurança:
 *  - só caminho interno (`/...`) ou URL http(s) vira destino; qualquer outro valor é descartado;
 *  - destino igual à origem não redireciona (laço);
 *  - rotas do Studio, da API e arquivos internos do Next nunca são interceptados;
 *  - a API fora do ar ou lenta deixa o portal servir a página normalmente (nunca 500, nunca laço).
 */

export interface RegraRedirect {
  origem: string;
  destino: string;
  codigo: 301 | 302;
}

/** Prefixos que nunca são redirecionados: painel, API, estáticos e arquivos de infraestrutura. */
const RESERVADOS = ['/studio', '/api', '/_next', '/_vercel', '/favicon.ico', '/robots.txt', '/sitemap.xml'];

/** Rota que o portal não intercepta (inclusive a própria consulta de redirects: consultá-la pelo proxy seria laço). */
export function rotaReservada(pathname: string): boolean {
  return RESERVADOS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function caminhoDe(u: string): string {
  return u.split(/[?#]/)[0] ?? u;
}

function destinoSeguro(destino: string): string | undefined {
  if (destino.startsWith('/') && !destino.startsWith('//')) return destino;
  try {
    const u = new URL(destino);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

export function regraValida(v: unknown): v is RegraRedirect {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  if (typeof r.origem !== 'string' || !r.origem.startsWith('/') || r.origem.startsWith('//')) return false;
  if (typeof r.destino !== 'string' || destinoSeguro(r.destino) === undefined) return false;
  if (r.codigo !== 301 && r.codigo !== 302) return false;
  const origem = r.origem;
  if (caminhoDe(origem) === caminhoDe(r.destino)) return false;
  return !RESERVADOS.some((p) => origem === p || origem.startsWith(`${p}/`));
}

/**
 * O pedido entra num ciclo quando, seguindo só as regras internas, volta ao mesmo caminho antes de sair (ou passa
 * de 10 saltos). Um ciclo A->B->A entre duas regras válidas gira o navegador; aqui ele é descartado e a página serve.
 */
function entraEmCiclo(inicio: string, regras: RegraRedirect[]): boolean {
  const mapa = new Map<string, string>();
  for (const r of regras) {
    if (r.destino.startsWith('/') && !r.destino.startsWith('//')) mapa.set(caminhoDe(r.origem), caminhoDe(r.destino));
  }
  let at = inicio;
  for (let i = 0; i < 10; i++) {
    const proximo = mapa.get(at);
    if (!proximo) return false;
    if (proximo === inicio) return true;
    at = proximo;
  }
  return true;
}

/** Regra do pedido: caminho com consulta tem prioridade sobre o caminho puro; ciclo entre regras não é aplicado. */
export function regraPara(pedido: { pathname: string; search: string }, regras: RegraRedirect[]): RegraRedirect | undefined {
  const { pathname, search } = pedido;
  if (rotaReservada(pathname)) return undefined;
  const comConsulta = search ? regras.find((r) => r.origem === `${pathname}${search}`) : undefined;
  const regra = comConsulta ?? regras.find((r) => r.origem === pathname);
  if (!regra) return undefined;
  if (regra.destino.startsWith('/') && !regra.destino.startsWith('//') && entraEmCiclo(caminhoDe(pathname), regras)) return undefined;
  return regra;
}

/** Extrai as regras do envelope público (`{ data: [...] }`), descartando item malformado. */
export function regrasDoEnvelope(corpo: unknown): RegraRedirect[] {
  const data = (corpo as { data?: unknown } | null)?.data;
  return Array.isArray(data) ? data.filter(regraValida) : [];
}
