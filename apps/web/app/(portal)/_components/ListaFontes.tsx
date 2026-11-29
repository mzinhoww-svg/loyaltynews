import { formatDate } from '../_lib/format';
import type { ArticleSource } from '../_lib/types';

const legivel = (trecho: string): string => {
  try {
    return decodeURIComponent(trecho);
  } catch {
    return trecho;
  }
};

/** Domínio e último trecho do endereço: distingue duas fontes do mesmo órgão. */
export function enderecoCurto(url: string): string | null {
  try {
    const u = new URL(url);
    const trecho = u.pathname.split('/').filter(Boolean).at(-1);
    return [u.hostname.replace(/^www\./, ''), trecho && legivel(trecho)].filter(Boolean).join(' · ');
  } catch {
    return null;
  }
}

/** Lista pública de fontes da matéria: assinatura da fonte (vinda do servidor) no link; endereço, data de acesso e autoria quando houver. */
export function ListaFontes({ fontes }: { fontes: readonly ArticleSource[] }) {
  if (!fontes.length) return <p className="pt-meta">Fontes não informadas.</p>;
  return (
    <ul>
      {fontes.map((s) => {
        const endereco = enderecoCurto(s.url);
        return (
          <li key={s.url}>
            <a href={s.url} rel="noopener noreferrer" target="_blank">{s.label}</a>
            {endereco && <span className="pt-meta">{endereco}</span>}
            {s.accessedAt && (
              <span className="pt-meta">Acessado em <time dateTime={s.accessedAt}>{formatDate(s.accessedAt)}</time></span>
            )}
            {s.author && <span className="pt-meta">Autoria: {s.author}</span>}
          </li>
        );
      })}
    </ul>
  );
}
