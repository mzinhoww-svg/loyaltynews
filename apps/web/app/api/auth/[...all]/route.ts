// Better Auth atrás do envelope de segurança (rotas permitidas, limite de tentativas, auditoria). Escrita vinda da rede: só do próprio site e em JSON.
import { getRuntime } from '@ln/auth/runtime';
import { apiError } from '@ln/contracts';
import { recusaDeEscrita } from '../../_lib/escrita';

export const dynamic = 'force-dynamic';

async function handle(req: Request): Promise<Response> {
  const rt = getRuntime();
  if (!rt || process.env.APP_MODE === 'nodb') {
    return Response.json(apiError('NOT_CONFIGURED', 'Autenticação não configurada neste ambiente.'), { status: 503 });
  }
  return rt.handle(req);
}

export const GET = handle;

export async function POST(req: Request): Promise<Response> {
  const r = recusaDeEscrita(req);
  if (r) return Response.json(apiError(r.code, r.message), { status: r.status });
  return handle(req);
}
