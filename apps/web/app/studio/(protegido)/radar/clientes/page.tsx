import type { Metadata } from 'next';
import Link from 'next/link';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { checkAccess, findModule } from '@/lib/studio/modules';
import { programName } from '@ln/intelligence';
import { requireModule } from '../../../_lib/guard';
import { Flash } from '../../../_components/Flash';
import { SemBanco } from '../../../_components/SemBanco';
import { Recarregar } from '../../../_components/Recarregar';
import { FormCliente } from './_form';

export const metadata: Metadata = { title: 'Clientes do piloto' };
export const dynamic = 'force-dynamic';

export default async function ClientesPage({ searchParams }: { searchParams: Promise<{ tipo?: string; aviso?: string }> }) {
  const { session } = await requireModule(findModule('radar')!);
  const b = await searchParams;
  const podeEditar = checkAccess(session, ['admin', 'editor_chefe', 'editor']).ok;
  const r = await api.radar.clientes();
  return (
    <>
      <h1>Clientes do piloto (briefing e painel)</h1>
      <p>
        Cada cliente recebe um briefing semanal e um painel trimestral calculados só com dados públicos do radar, filtrados pelos programas
        dele e pelos concorrentes que ele acompanha. O envio está desligado até o dono decidir preço e contrato. <Link href="/studio/radar/produtos">Produtos do radar</Link>
      </p>
      <Flash tipo={b.tipo} aviso={b.aviso} />
      {naoConfigurado(r) ? <SemBanco modulo="Os clientes do piloto" /> : ehErro(r) ? (
        <div className="st-alert err" role="alert">{mensagemErro(r)}<Recarregar /></div>
      ) : (
        <section className="st-card" aria-label="Clientes">
          {r.body.data.length === 0 ? <p>Nenhum cliente cadastrado.</p> : (
            <ul>
              {r.body.data.map((c) => (
                <li key={c.id}>
                  <Link href={`/studio/radar/clientes/${c.id}`}>{c.nome}</Link>{c.ativo ? '' : ' (pausado)'}: {c.programas.map(programName).join(', ')} contra {c.concorrentes.map(programName).join(', ')}
                  {c.manchete ? <div className="st-muted">Semana {c.semana}: {c.manchete}</div> : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {podeEditar ? <FormCliente /> : null}
    </>
  );
}
