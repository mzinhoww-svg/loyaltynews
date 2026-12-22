import Link from 'next/link';
import type { ArticleRef } from '../_lib/types';

/** Matéria anterior (mais antiga) e próxima (mais recente) da mesma editoria: o caminho para o acervo antigo. */
export function MateriasVizinhas({ anterior, proxima }: { anterior: ArticleRef | null; proxima: ArticleRef | null }) {
  if (!anterior && !proxima) return null;
  return (
    <nav className="pt-vizinhas" aria-label="Matérias vizinhas da editoria">
      {([['Matéria anterior', anterior], ['Próxima matéria', proxima]] as const).map(([rotulo, m]) => m && (
        <Link key={rotulo} href={`/noticia/${m.slug}`}>
          <span className="pt-meta">{rotulo}{m.sponsored ? ' · Patrocinado' : ''}</span>
          {m.title}
        </Link>
      ))}
    </nav>
  );
}
