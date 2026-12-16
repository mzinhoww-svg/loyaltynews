import { SeloLogo } from '@ln/ui';
import Link from 'next/link';
import { lerListaProgramas } from '../_lib/programas';

/** Nome sem o sufixo "(exemplo)" das fichas fictícias, para casar com o texto. */
const semSufixo = (nome: string) => nome.replace(/\s*\([^)]*\)\s*$/, '').trim();
const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * "Nesta matéria": programas da base (Fase 1) citados no texto, com o logo aprovado no módulo Marcas (ou monograma).
 * Só aparece com a base de programas ligada e quando a matéria cita ao menos um programa.
 */
export async function NestaMateria({ texto }: { texto: string }) {
  const lista = await lerListaProgramas();
  if (!lista) return null;
  const citados = lista.programas.filter((p) => {
    const nome = semSufixo(p.nome);
    return nome.length >= 3 && new RegExp(`(^|[^\\p{L}\\p{N}])${escapar(nome)}($|[^\\p{L}\\p{N}])`, 'iu').test(texto);
  }).slice(0, 6);
  if (citados.length === 0) return null;
  return (
    <section className="pt-panel pt-nesta" aria-labelledby="nesta-materia" data-testid="nesta-materia">
      <h2 id="nesta-materia" className="pt-panel-title">Nesta matéria</h2>
      <ul>
        {citados.map((p) => (
          <li key={p.slug}>
            <Link href={`/programas/${p.slug}`}>
              <SeloLogo nome={p.marca?.nome ?? p.nome} src={p.marca?.logo ?? null} />
              <span>{p.nome}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
