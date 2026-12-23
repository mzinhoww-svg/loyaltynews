import { EditoriaBadge, formatDateShortPtBR, semQuebraEmValores } from '@ln/ui';
import Link from 'next/link';
import { editoriaName } from '../_lib/editorias';
import { imagemDoCard } from '../_lib/ilustracao';
import type { Article } from '../_lib/types';
import { ArticleGrid } from './ui';

const COM_FOTO = 3;

/**
 * Últimas notícias da home: até três com foto em cartões e as outras em lista de títulos. Matéria sem foto vai para a lista, em vez de
 * repetir a placa verde da marca lado a lado. Dentro de cada parte a ordem publicada não muda, e nenhuma matéria some.
 */
export function UltimasNoticias({ items }: { items: Article[] }) {
  const cartoes = items.filter((a) => imagemDoCard(a)?.src).slice(0, COM_FOTO);
  const lista = items.filter((a) => !cartoes.includes(a));
  return (
    <>
      {cartoes.length ? <ArticleGrid items={cartoes} cols={3} /> : null}
      {lista.length ? (
        <ul className="pt-titulos">
          {lista.map((a) => (
            <li key={a.slug}>
              <div className="ln-card__meta"><EditoriaBadge editoria={{ slug: a.editoriaSlug, nome: editoriaName(a.editoriaSlug) }} /></div>
              <h3 className="ln-card__title"><Link href={`/noticia/${a.slug}`}>{semQuebraEmValores(a.title)}</Link></h3>
              <p><time dateTime={a.publishedAt}>{formatDateShortPtBR(a.publishedAt)}</time></p>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
