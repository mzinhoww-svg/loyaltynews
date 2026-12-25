import { lerChaveIndexNow } from '@/lib/blog/leitura';

export const dynamic = 'force-dynamic';

/** Responde se `?chave=` é a chave do IndexNow em uso. Nunca informa qual é: quem pergunta precisa já saber. */
export async function GET(req: Request) {
  const pedida = new URL(req.url).searchParams.get('chave');
  const vale = pedida !== null && pedida === (await lerChaveIndexNow());
  return new Response(vale ? pedida : null, { status: vale ? 200 : 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
}
