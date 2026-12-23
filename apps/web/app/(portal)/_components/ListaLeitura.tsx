import Link from 'next/link';
import type { ReactNode } from 'react';
import { EDITORIAS } from '../_lib/editorias';
import type { Article } from '../_lib/types';
import { ArticleCard } from './ui';

/**
 * Matérias em linhas, com a foto pequena à direita; sem foto, só o texto (nada de placa no lugar).
 * `colunas`: duas linhas lado a lado no computador (listagens). Sem ele, uma linha por matéria com resumo (busca). Estilo em leitura-ln.css.
 */
export function ListaLeitura({ itens, colunas = false, hideEditoria = false }: { itens: Article[]; colunas?: boolean; hideEditoria?: boolean }) {
  const duas = colunas && itens.length > 1;
  return (
    <div className={`pt-grid lt-lista ${duas ? 'lt-lista--duas' : 'lt-lista--uma'}`}>
      {itens.map((a) => <ArticleCard key={a.slug} article={a} headingLevel={2} hideEditoria={hideEditoria} semPlaca />)}
    </div>
  );
}

/** Editorias como atalhos, com o que cada uma cobre. */
export function AtalhosEditorias({ titulo }: { titulo: ReactNode }) {
  return (
    <section className="lt-atalhos" aria-labelledby="atalhos-editorias">
      <h2 id="atalhos-editorias">{titulo}</h2>
      <ul>
        {EDITORIAS.map((e) => (
          <li key={e.slug}>
            <Link href={`/editoria/${e.slug}`}>{e.name}</Link>
            <p>{e.description}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
