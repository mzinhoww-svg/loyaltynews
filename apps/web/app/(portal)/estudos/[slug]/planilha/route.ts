import { lerEstudo } from '@/conteudo';
import { planilha } from '@/conteudo/dados';

export const dynamic = 'force-dynamic';

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const e = lerEstudo((await params).slug);
  if (!e) return new Response('Não encontrado\n', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  return new Response(planilha(e.tabelas), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="loyalty-news-${e.slug}.csv"`, 'x-robots-tag': 'noindex' } });
}
