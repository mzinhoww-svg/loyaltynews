import { getEditoria } from '../../../(portal)/_lib/editorias';
import { getSource } from '../../../(portal)/_lib/source';
import { OG_COLORS, OgCardRefusal, planejarOgCard } from '../../../../lib/og-card';
import { textoSeguro } from '../../../../lib/og-pagina';
import { FilaDeOgCheia, desenharPng, irParaPadrao, umaPorChave } from '../../../../lib/og-render';

/**
 * OG image por matéria (1200×630, PNG real via next/og), desenhada com os tokens do design system.
 * Fica FORA de app/(portal)/noticia/[slug] de propósito: um opengraph-image.tsx de convenção
 * venceria o metadata.openGraph da página e apagaria a imagem publicada no Studio.
 * A página só aponta para cá quando a matéria não tem imagem própria e a manchete cabe.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { article } = await getSource().getArticle(slug);
  if (!article) return new Response('matéria não encontrada', { status: 404 });

  const editoria = getEditoria(article.editoriaSlug)?.name ?? article.editoriaSlug;
  let plano;
  try {
    // letra fora da fonte faria o desenho buscar outra na rede, sem prazo, com a vaga presa
    plano = planejarOgCard({ title: textoSeguro(article.title), editoria: textoSeguro(editoria), credit: textoSeguro(article.authorLabel), publishedAt: article.publishedAt });
  } catch (erro) {
    if (erro instanceof OgCardRefusal) return new Response(erro.message, { status: 422 });
    throw erro;
  }

  const card = (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: OG_COLORS.background,
          padding: '64px 72px 56px',
          fontFamily: 'Inter',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div style={{ width: 54, height: 8, backgroundColor: OG_COLORS.eyebrow }} />
          <div style={{ fontSize: 30, fontWeight: 700, color: OG_COLORS.headline, letterSpacing: 2 }}>LOYALTY NEWS</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 26, fontWeight: 700, color: OG_COLORS.eyebrow, letterSpacing: 3, marginBottom: 22 }}>{plano.eyebrow}</div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {plano.lines.map((linha, i) => (
              <div key={i} style={{ fontSize: plano.fontSize, fontWeight: 700, lineHeight: `${plano.lineHeight}px`, color: OG_COLORS.headline }}>
                {linha}
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: `1px solid ${OG_COLORS.footer}`, paddingTop: 20 }}>
          <div style={{ fontSize: 24, color: OG_COLORS.footer }}>
            {[plano.credit, plano.dateLabel].filter(Boolean).join(' · ')}
          </div>
          <div style={{ fontSize: 24, fontWeight: 700, color: OG_COLORS.headline }}>{plano.site}</div>
        </div>
      </div>
  );
  try {
    // mesmas vagas dos outros cards (lib/og-render): o limite de desenhos é do processo
    const png = await umaPorChave(`noticia:${JSON.stringify(plano)}`, () => desenharPng(card));
    return new Response(png, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=60' } });
  } catch (erro) {
    return irParaPadrao(erro instanceof FilaDeOgCheia ? 'no-store' : 'public, max-age=60');
  }
}
