import { EditoriaBadge, MockBadge, formatDateShortPtBR } from '@ln/ui';
import Link from 'next/link';
import { editoriaName } from '../_lib/editorias';
import { imagemDoCard } from '../_lib/ilustracao';
import { materiaProduzidaComIa, rotulagemIaAtiva } from '../_lib/rotulagem-ia';
import type { Article } from '../_lib/types';
import { IaTag } from './ui';

/** No máximo 4 laterais ao lado da manchete (a coluna acompanha a altura do card principal). */
export const HERO_SIDE_MAX = 4;

/**
 * Coluna lateral dos Destaques: todo item tem a mesma estrutura (miniatura 16:9 + chapéu + título + data), sem resumo.
 * A miniatura é a imagem publicada, senão a ilustração conceitual da editoria (F-04), senão uma placa neutra da marca
 * (verde petróleo + nome da editoria), para a lista nunca ficar com itens de alturas diferentes nem vazios. Nada é inventado:
 * a placa só repete a editoria da própria matéria.
 */
export function HeroSide({ articles }: { articles: Article[] }) {
  const items = articles.slice(0, HERO_SIDE_MAX);
  if (items.length === 0) return null;
  const ia = rotulagemIaAtiva();
  return (
    <ul className="pt-hero-side" data-count={items.length}>
      {items.map((a) => {
        const nome = editoriaName(a.editoriaSlug);
        const img = imagemDoCard(a);
        return (
          <li key={a.slug} className="pt-hs">
            <div className={img?.src ? 'pt-hs__thumb' : 'pt-hs__thumb pt-hs__thumb--brand'} aria-hidden={img?.src ? undefined : true}>
              {img?.src ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={img.src} alt={img.alt ?? ''} loading="lazy" decoding="async" />
              ) : (
                <>
                  <span className="pt-hs__mark">.ln</span>
                  <span className="pt-hs__ed">{nome}</span>
                </>
              )}
            </div>
            <div className="pt-hs__body">
              <div className="ln-card__meta">
                <EditoriaBadge editoria={{ slug: a.editoriaSlug, nome }} />
                {a.mock ? <MockBadge label="" /> : null}
              </div>
              <h3 className="pt-hs__title">
                <Link href={`/noticia/${a.slug}`} className="pt-hs__link">{a.title}</Link>
              </h3>
              <p className="pt-hs__date">
                <time dateTime={a.publishedAt}>{formatDateShortPtBR(a.publishedAt)}</time>
              </p>
              {materiaProduzidaComIa(a, ia) && <IaTag variant="card" />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
