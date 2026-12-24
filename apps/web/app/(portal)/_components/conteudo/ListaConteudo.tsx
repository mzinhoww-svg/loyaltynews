// Linhas das páginas /guias e /estudos e o calendário do que vem.
import { Indicador } from '@ln/ui';
import Link from 'next/link';
import { minutosDe, atualizadoDe, type Secao } from '@/conteudo';
import type { Conteudo, Estudo, Guia } from '@/conteudo/tipos';
import { formatDate } from '../../_lib/format';

const curta = (d: string) => formatDate(`${d}T12:00:00-03:00`, { day: '2-digit', month: 'short' });

export function LinhasConteudo({ secao, itens, nivel = 3 }: { secao: Secao; itens: readonly (Guia | Estudo)[]; nivel?: 2 | 3 }) {
  const H = `h${nivel}` as const;
  return (
    <ul className="ct-linhas">
      {itens.map((c) => {
        const d = c.destaque;
        return (
          <li key={c.slug} className="tem-numero">
            <p className="ct-linhas__num"><strong>{d.numero}</strong><span>{d.texto}</span></p>
            <div><H><Link href={`/${secao}/${c.slug}`}>{c.titulo}</Link></H><p>{c.descricao}</p></div>
            <p className="ct-linhas__lado"><span>{minutosDe(c)} min</span><time dateTime={atualizadoDe(c)}>{curta(atualizadoDe(c))}</time></p>
          </li>
        );
      })}
    </ul>
  );
}

/** Último número da abertura: quando sai o próximo texto. Some quando não há nada agendado. */
export function IndicadorProximo({ rotulo, itens }: { rotulo: string; itens: readonly Conteudo[] }) {
  const c = itens[0];
  return c ? <Indicador rotulo={rotulo} valor={`${c.publicarEm.slice(8)}/${c.publicarEm.slice(5, 7)}`} /> : null;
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
