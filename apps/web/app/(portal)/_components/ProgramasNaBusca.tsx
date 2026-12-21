import { logoDoCadastro } from '../indicadores/_proposta/logos';
import { SeloLogo } from '@ln/ui';
import Link from 'next/link';
import { lerListaProgramas } from '../_lib/programas';

const normal = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Busca (redesenho 16/12): programas da base cujo nome contém o termo, acima das matérias. Só com a base de programas ligada. */
export async function ProgramasNaBusca({ q }: { q: string }) {
  if (q.length < 2) return null;
  const lista = await lerListaProgramas();
  if (!lista) return null;
  const t = normal(q);
  const achados = lista.programas.filter((p) => normal(p.nome).includes(t)).slice(0, 4);
  if (achados.length === 0) return null;
  return (
    <section className="pt-busca-grupo" aria-labelledby="busca-programas" data-testid="busca-programas">
      <h2 id="busca-programas" className="pt-panel-title">Programas</h2>
      <ul className="pt-nesta">
        {achados.map((p) => (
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
