import { formatDate } from '../_lib/format';
import type { ArticleSource } from '../_lib/types';

/** Lista pública de fontes da matéria: assinatura da fonte (vinda do servidor), autoria quando houver, data de acesso e link. */
export function ListaFontes({ fontes }: { fontes: readonly ArticleSource[] }) {
  if (!fontes.length) return <p className="pt-meta">Fontes não informadas.</p>;
  return (
    <ul>
      {fontes.map((s) => (
        <li key={s.url}>
          <a href={s.url} rel="noopener noreferrer" target="_blank">{s.label}</a>
          {s.author && <span className="pt-meta"> · Autoria: {s.author}</span>}
          {s.accessedAt && (
            <span className="pt-meta"> · acessado em <time dateTime={s.accessedAt}>{formatDate(s.accessedAt)}</time></span>
          )}
        </li>
      ))}
    </ul>
  );
}
