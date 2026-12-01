// Escrita com a sessão do Studio: o pedido tem de vir do PRÓPRIO site e no tipo de conteúdo esperado. Vale para todo método que não seja de leitura.
// A única exceção é a ponte do próprio servidor (lib/studio/backend.ts), que monta o pedido em memória: ela é reconhecida pelo OBJETO, nunca por cabeçalho,
// então nada vindo da rede consegue se passar por ela. As ações de servidor que a usam têm a conferência de origem do Next.

const CHAVE = Symbol.for('ln.pedido-interno');
// o Next pode carregar este módulo mais de uma vez no mesmo processo: o conjunto é um só
const internos = (): WeakSet<Request> => ((globalThis as { [CHAVE]?: WeakSet<Request> })[CHAVE] ??= new WeakSet<Request>());

/** Só para a ponte do servidor. Não usar em rota. */
export function marcarPedidoInterno(req: Request): Request {
  internos().add(req);
  return req;
}

/** O Origin precisa ter o mesmo host da requisição (Host ou X-Forwarded-Host do proxy). Sem Origin, ou com `null`, não é o próprio site. */
export function mesmaOrigem(headers: Headers): boolean {
  const origin = headers.get('origin');
  if (!origin) return false;
  let host: string;
  try {
    host = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }
  const candidatos = [headers.get('host'), ...(headers.get('x-forwarded-host') ?? '').split(',')].map((h) => (h ?? '').trim().toLowerCase()).filter(Boolean);
  return host !== '' && candidatos.includes(host);
}

export type CorpoEsperado = 'json' | 'multipart';
const TIPO: Record<CorpoEsperado, string> = { json: 'application/json', multipart: 'multipart/form-data' };
const LEITURA = new Set(['GET', 'HEAD', 'OPTIONS']);

export function tipoEsperado(headers: Headers, esperado: CorpoEsperado): boolean {
  return (headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase() === TIPO[esperado];
}

export interface Recusa {
  status: 403 | 415;
  code: 'FORBIDDEN_ORIGIN' | 'UNSUPPORTED_MEDIA_TYPE';
  message: string;
}

/** null quando o pedido pode seguir. Só olha método e cabeçalhos: não lê o corpo nem o banco. */
export function recusaDeEscrita(req: Request, esperado: CorpoEsperado = 'json'): Recusa | null {
  const metodo = req.method.toUpperCase();
  if (LEITURA.has(metodo) || internos().has(req)) return null;
  if (!mesmaOrigem(req.headers)) return { status: 403, code: 'FORBIDDEN_ORIGIN', message: 'Origem não permitida.' };
  // DELETE sem corpo não declara tipo; com tipo ou com corpo, vale a regra
  const semCorpo = metodo === 'DELETE' && !req.headers.has('content-type') && !req.headers.has('transfer-encoding') && (req.headers.get('content-length') ?? '0') === '0';
  if (!semCorpo && !tipoEsperado(req.headers, esperado)) return { status: 415, code: 'UNSUPPORTED_MEDIA_TYPE', message: `Envie o conteúdo como ${TIPO[esperado]}.` };
  return null;
}
