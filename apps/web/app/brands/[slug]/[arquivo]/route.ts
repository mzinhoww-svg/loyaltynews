// Logo público de marca APROVADA (LN 2027, Fase 1). Arquivos versionados em public/brands/<slug>/ têm precedência; este
// handler serve os enviados pelo Studio (armazenamento de arquivos). Marca pendente ou retirada: 404 (o site mostra o monograma).
import { getDeps } from '@/app/api/_lib/deps';
import { getBlobStore } from '@/app/api/_lib/blob';
import { logoPublico } from '@/app/api/_lib/ln-programas';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: { params: Promise<{ slug: string; arquivo: string }> }): Promise<Response> {
  const { slug, arquivo } = await ctx.params;
  const deps = getDeps();
  if (!deps || deps.flags.lnProgramas !== true) return new Response('Não encontrado', { status: 404 });
  return logoPublico(deps.db, deps.blob === undefined ? getBlobStore() : deps.blob, slug, arquivo);
}
