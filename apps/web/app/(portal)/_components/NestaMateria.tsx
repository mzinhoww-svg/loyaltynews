import { logoDoCadastro } from '../indicadores/_proposta/logos';
import { SeloLogo } from '@ln/ui';
import Link from 'next/link';
import type { ListaPublica } from '@/app/api/_lib/ln-programas';

type ProgramaPublico = ListaPublica['programas'][number];
import { lerListaProgramas } from '../_lib/programas';

/** Nome sem o sufixo "(exemplo)" das fichas fictícias, para casar com o texto. */
const semSufixo = (nome: string) => nome.replace(/\s*\([^)]*\)\s*$/, '').trim();
const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * "Nesta matéria": programas da base (Fase 1) citados no texto, com o logo aprovado no módulo Marcas (ou monograma).
 * Só aparece com a base de programas ligada e quando a matéria cita ao menos um programa.
 */
export async function programasCitados(texto: string): Promise<ProgramaPublico[]> {
  const lista = await lerListaProgramas();
  if (!lista) return [];
  return lista.programas.filter((p) => {
    const nome = semSufixo(p.nome);
    return nome.length >= 3 && new RegExp(`(^|[^\\p{L}\\p{N}])${escapar(nome)}($|[^\\p{L}\\p{N}])`, 'iu').test(texto);
  }).slice(0, 6);
}

/** Recebe a lista já calculada: a página só monta a lateral quando há programa citado (sem coluna vazia). */
export function NestaMateria({ citados }: { citados: ProgramaPublico[] }) {
  if (citados.length === 0) return null;
  return (
    <section className="pt-panel pt-nesta" aria-labelledby="nesta-materia" data-testid="nesta-materia">
      <h2 id="nesta-materia" className="pt-panel-title">Nesta matéria</h2>
      <ul>
        {citados.map((p) => (
          <li key={p.slug}>
            <Link href={`/programas/${p.slug}`}>
              <SeloLogo nome={p.marca?.nome ?? p.nome} src={logoDoCadastro(p)} />
              <span>{p.nome}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
