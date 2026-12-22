import { ArticleCard } from '@ln/ui';
import Link from 'next/link';
import type { ArticleRef } from '../_lib/types';

/** Lista curta de matérias só com título e data. A patrocinada leva o rótulo. */
export function ListaMaterias({ itens }: { itens: readonly ArticleRef[] }) {
  return (
    <ul className="pt-list">
      {itens.map((m) => (
        <li key={m.slug}>
          {m.sponsored ? <span className="pt-sponsored">Patrocinado</span> : null}
          <ArticleCard title={m.title} href={`/noticia/${m.slug}`} size="compact" publishedAt={m.publishedAt} linkAs={Link} />
        </li>
      ))}
    </ul>
  );
}
