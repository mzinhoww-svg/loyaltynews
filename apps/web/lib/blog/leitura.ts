// Leitura do blog (banco do site).
import { desc, eq, sql } from 'drizzle-orm';
import { schema } from '@ln/db';
import { getDeps } from '@/app/api/_lib/deps';
import { comCache, esquecerCache } from '@/lib/cache-leitura';

export type Artigo = typeof schema.blogArtigos.$inferSelect;
export type ArtigoResumo = Pick<Artigo, 'slug' | 'title' | 'metaDescription' | 'publishedAt' | 'updatedAt'>;

/** Sem cache: o artigo aparece no instante em que é gravado. Lança se o banco falhar (a página não pode dizer "não existe"). */
export async function lerArtigo(slug: string): Promise<Artigo | null> {
  const deps = getDeps();
  if (!deps || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return null;
  const [r] = await deps.db.select().from(schema.blogArtigos).where(eq(schema.blogArtigos.slug, slug));
  return r ?? null;
}

/** Mais novos primeiro; null = leitura falhou. */
export async function listarArtigos(): Promise<ArtigoResumo[] | null> {
  const deps = getDeps();
  if (!deps) return [];
  try {
    const t = schema.blogArtigos;
    return await deps.db
      .select({ slug: t.slug, title: t.title, metaDescription: t.metaDescription, publishedAt: t.publishedAt, updatedAt: t.updatedAt })
      .from(t).orderBy(desc(t.publishedAt), t.slug);
  } catch { return null; }
}

/** O blog só ganha link no rodapé quando tem artigo. */
export async function blogTemArtigo(): Promise<boolean> {
  const deps = getDeps();
  if (!deps) return false;
  try {
    const r = await comCache('blog:tem-artigo', async () => ({ tem: (await deps.db.select({ n: sql<number>`1` }).from(schema.blogArtigos).limit(1)).length > 0 }));
    return r?.tem ?? false;
  } catch { return false; }
}

export async function lerChaveIndexNow(): Promise<string | null> {
  const deps = getDeps();
  if (!deps) return null;
  const t = schema.blogEstado;
  try { return (await deps.db.select().from(t).where(eq(t.chave, 'indexnow')))[0]?.valor ?? null; } catch { return null; }
}

/** Depois de gravar: o rodapé acompanha na hora. */
export const esquecerBlog = (): void => esquecerCache('blog:');
