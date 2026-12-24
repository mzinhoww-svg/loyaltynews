// Linhas das páginas /guias e /estudos e o calendário do que vem.
import Link from 'next/link';
import { minutosDe, atualizadoDe, type Secao } from '@/conteudo';
import type { Conteudo, Estudo } from '@/conteudo/tipos';
import { formatDate } from '../../_lib/format';

const curta = (d: string) => formatDate(`${d}T12:00:00-03:00`, { day: '2-digit', month: 'short' });

export function LinhasConteudo({ secao, itens, nivel = 3 }: { secao: Secao; itens: readonly Conteudo[]; nivel?: 2 | 3 }) {
  const H = `h${nivel}` as const;
  return (
    <ul className="ct-linhas">
      {itens.map((c) => {
        const d = (c as Partial<Estudo>).destaque;
        return (
          <li key={c.slug} className={d ? 'tem-numero' : undefined}>
            {d ? <p className="ct-linhas__num"><strong>{d.numero}</strong><span>{d.texto}</span></p> : null}
            <div><H><Link href={`/${secao}/${c.slug}`}>{c.titulo}</Link></H><p>{c.descricao}</p></div>
            <p className="ct-linhas__lado"><span>{minutosDe(c)} min</span><time dateTime={atualizadoDe(c)}>{curta(atualizadoDe(c))}</time></p>
          </li>
        );
      })}
    </ul>
  );
}

export function Calendario({ itens }: { itens: readonly Conteudo[] }) {
  if (!itens.length) return null;
  return (
    <section className="ct-calendario" aria-labelledby="ct-proximos">
      <h2 id="ct-proximos">Próximas publicações</h2>
      <ol>{itens.map((c) => <li key={c.slug}><time dateTime={c.publicarEm}>{curta(c.publicarEm)}</time><span>{c.titulo}</span></li>)}</ol>
    </section>
  );
}
