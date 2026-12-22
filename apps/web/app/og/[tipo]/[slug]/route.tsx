import { OG_CARD, OG_COLORS } from '@/lib/og-card';
import { OG_CAIXA, ehTipoOg, planejarOgPagina, versaoOg, type PlanoOgPagina } from '@/lib/og-pagina';
import { FilaDeOgCheia, desenharPng, irParaPadrao, umaPorChave } from '@/lib/og-render';
import { LEITORES } from './_dados';

/**
 * Imagem de compartilhamento de campanha, evento, par, programa e indicador (1200×630), no molde de /og/noticia/[slug].
 * As rotas fixas `noticia` e `foto` vencem esta. Só desenha página que existe; qualquer falha leva à imagem padrão da marca.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UM_DIA = 'public, max-age=86400, s-maxage=86400';
/** Endereço sem `v` ou com `v` de outra versão: a situação pode mudar sem o endereço mudar, então o cache é curto. */
const CURTO = 'public, max-age=300, s-maxage=300';

const naoExiste = () => new Response('imagem não encontrada', { status: 404, headers: { 'Cache-Control': 'no-store' } });

export async function GET(req: Request, { params }: { params: Promise<{ tipo: string; slug: string }> }) {
  const { tipo, slug: bruto } = await params;
  if (!ehTipoOg(tipo)) return naoExiste();
  let slug: string;
  try { slug = decodeURIComponent(bruto); } catch { return naoExiste(); }
  try {
    const dados = await LEITORES[tipo](slug);
    if (!dados) return naoExiste();
    const v = versaoOg(dados);
    const png = await umaPorChave(`${tipo}:${v}`, async () => desenharPng(<Card p={planejarOgPagina(dados)} />));
    return new Response(png, { headers: { 'Content-Type': 'image/png', 'Cache-Control': new URL(req.url).searchParams.get('v') === v ? UM_DIA : CURTO } });
  } catch (erro) {
    if (erro instanceof FilaDeOgCheia) return irParaPadrao('no-store');
    console.error(`[og] imagem de ${tipo} não gerada: ${erro instanceof Error ? erro.message : 'erro'}`);
    return irParaPadrao('public, max-age=60');
  }
}

function Card({ p }: { p: PlanoOgPagina }) {
  const { background, headline, eyebrow, footer } = OG_COLORS;
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', backgroundColor: background, padding: `64px ${OG_CARD.padding}px 56px`, fontFamily: 'Inter' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div style={{ width: 54, height: 8, backgroundColor: eyebrow }} />
          <div style={{ fontSize: 30, fontWeight: 700, color: headline, letterSpacing: 2 }}>LOYALTY NEWS</div>
        </div>
        {p.situacao ? (
          <div style={{ display: 'flex', fontSize: 22, fontWeight: 700, letterSpacing: 1.5, padding: '10px 22px', borderRadius: 999, border: `2px solid ${footer}`, ...(p.viva ? { backgroundColor: footer, color: background } : { color: footer }) }}>
            {p.situacao}
          </div>
        ) : null}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: p.corpoRotulo, fontWeight: 700, color: eyebrow, letterSpacing: OG_CAIXA.espacoRotulo, whiteSpace: 'nowrap', marginBottom: 20 }}>{p.rotulo}</div>
          {p.titulo.linhas.map((l, i) => (
            <div key={i} style={{ fontSize: p.titulo.corpo, fontWeight: 700, lineHeight: `${p.titulo.altura}px`, color: headline, whiteSpace: 'nowrap' }}>{l}</div>
          ))}
          {p.detalhe ? (
            <div style={{ display: 'flex', flexDirection: 'column', marginTop: 22 }}>
              {p.detalhe.linhas.map((l, i) => (
                <div key={i} style={{ fontSize: p.detalhe!.corpo, lineHeight: `${p.detalhe!.altura}px`, color: eyebrow, whiteSpace: 'nowrap' }}>{l}</div>
              ))}
            </div>
          ) : null}
        </div>
        {p.numero ? <Numero n={p.numero} viva={p.viva} /> : null}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: `1px solid ${footer}`, paddingTop: 20 }}>
        <div style={{ fontSize: 24, color: footer }}>{p.secao}</div>
        <div style={{ fontSize: 24, fontWeight: 700, color: headline }}>loyaltynews.com.br</div>
      </div>
    </div>
  );
}

/** Caixa cheia só para o que está valendo; encerrado, cancelado ou sem bônus fica no contorno. */
function Numero({ n, viva }: { n: NonNullable<PlanoOgPagina['numero']>; viva: boolean }) {
  const { background, eyebrow, footer } = OG_COLORS;
  const cor = viva ? background : footer;
  return (
    <div style={{ width: OG_CAIXA.largura, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: `28px ${OG_CAIXA.respiro - 2}px`, borderRadius: 24, border: `2px solid ${viva ? eyebrow : footer}`, ...(viva ? { backgroundColor: eyebrow } : {}), color: cor }}>
      {n.antes ? <div style={{ fontSize: 30, fontWeight: 700 }}>{n.antes}</div> : null}
      <div style={{ fontSize: n.corpoValor, fontWeight: 700, lineHeight: `${Math.round(n.corpoValor * 1.1)}px`, whiteSpace: 'nowrap' }}>{n.valor}</div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 8 }}>
        {n.depois.linhas.map((l, i) => <div key={i} style={{ fontSize: n.depois.corpo, lineHeight: `${n.depois.altura}px`, whiteSpace: 'nowrap' }}>{l}</div>)}
      </div>
    </div>
  );
}
