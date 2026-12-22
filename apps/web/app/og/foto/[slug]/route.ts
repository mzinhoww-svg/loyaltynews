import { OG_ALTURA, OG_LARGURA } from '../../../(portal)/_lib/seo';
import { getSource } from '../../../(portal)/_lib/source';

/**
 * Foto da matéria servida pelo próprio site para a prévia de compartilhamento (1200×630, JPEG).
 * Alguns portais de origem recusam o robô do LinkedIn (403) e a prévia saía sem foto. O endereço da foto vem
 * sempre da matéria publicada, nunca da requisição; a busca usa o carregador que só aceita https e endereço público.
 * Se a foto não puder ser lida, segue para o endereço original: nunca pior que antes.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { article } = await getSource().getArticle(slug);
  const src = article?.image?.src;
  if (!src || !/^https:\/\//i.test(src)) return new Response('foto não encontrada', { status: 404 });
  try {
    const { fetchPhotoBytes, fotoDeCompartilhamento } = await import('@ln/growth/article-photo');
    const jpeg = await fotoDeCompartilhamento(await fetchPhotoBytes(src), OG_LARGURA, OG_ALTURA);
    return new Response(new Uint8Array(jpeg), {
      headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400' },
    });
  } catch {
    return new Response(null, { status: 302, headers: { Location: src, 'Cache-Control': 'public, max-age=300' } });
  }
}
