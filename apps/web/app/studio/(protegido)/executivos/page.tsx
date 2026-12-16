import type { Metadata } from 'next';
import Link from 'next/link';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { findModule } from '@/lib/studio/modules';
import { requireModule } from '../../_lib/guard';
import { Flash } from '../../_components/Flash';
import { SemBanco } from '../../_components/SemBanco';
import { Recarregar } from '../../_components/Recarregar';
import { FotoExecutivo, rotuloSegmento } from './_foto';

export const metadata: Metadata = { title: 'Executivos' };
export const dynamic = 'force-dynamic';

type Busca = { segmento?: string; q?: string; tipo?: string; aviso?: string };

const href = (p: Record<string, string | undefined>) => {
  const q = new URLSearchParams(Object.entries(p).filter((e): e is [string, string] => !!e[1]));
  const s = q.toString();
  return s ? `/studio/executivos?${s}` : '/studio/executivos';
};

export default async function ExecutivosPage({ searchParams }: { searchParams: Promise<Busca> }) {
  await requireModule(findModule('executivos')!);
  const b = await searchParams;
  const q = (b.q ?? '').trim().slice(0, 120);
  const [todos, filtrados] = await Promise.all([api.intelligence.cardsExecutivos(), api.intelligence.cardsExecutivos({ segment: b.segmento, q })]);
  if (naoConfigurado(todos)) return <SemBanco modulo="Os cards de executivos" />;
  if (ehErro(todos) || ehErro(filtrados)) {
    return (
      <div className="st-alert err" role="alert">
        {mensagemErro(ehErro(todos) ? todos : filtrados)}
        <Recarregar />
      </div>
    );
  }
  const base = todos.body.items;
  const itens = filtrados.body.items;
  const segmentos = [...new Set(base.map((c) => rotuloSegmento(c.segment)))].sort();
  const comFoto = base.filter((c) => c.photo).length;
  const comTrajetoria = base.filter((c) => c.career.length > 0).length;
  const pendentes = base.reduce((n, c) => n + c.pendingSignals, 0);
  const grupos = new Map<string, typeof itens>();
  for (const c of itens) {
    const k = rotuloSegmento(c.segment);
    grupos.set(k, [...(grupos.get(k) ?? []), c]);
  }

  return (
    <div className="ln-exec">
      <div className="lx-topo">
        <div>
          <h1>Executivos do setor de fidelidade</h1>
          <p className="lx-nota">
            Programas, aéreas, bancos, varejo e bandeiras. Foto e trajetória vêm do perfil profissional público (DP-138) e o cargo fica &quot;a confirmar&quot; até a
            página oficial da empresa confirmar. Todo mês o motor procura notícias de troca de empresa; nada muda sem revisão.
          </p>
        </div>
        <div className="lx-kpis">
          <div className="lx-kpi"><strong>{base.length}</strong><span>executivos</span></div>
          <div className="lx-kpi"><strong>{comFoto}</strong><span>com foto</span></div>
          <div className="lx-kpi"><strong>{comTrajetoria}</strong><span>com trajetória</span></div>
          <div className="lx-kpi"><strong>{pendentes}</strong><span>sinais a revisar</span></div>
        </div>
      </div>
      <Flash tipo={b.tipo} aviso={b.aviso} />
      <nav className="lx-filtros" aria-label="Filtrar por segmento">
        <Link className="lx-pilula" href={href({ q })} aria-current={!b.segmento ? 'page' : undefined}>Todos</Link>
        {segmentos.map((s) => (
          <Link key={s} className="lx-pilula" href={href({ segmento: s, q })} aria-current={b.segmento === s ? 'page' : undefined}>{s}</Link>
        ))}
        <form className="lx-busca" action="/studio/executivos" role="search">
          {b.segmento ? <input type="hidden" name="segmento" value={b.segmento} /> : null}
          <label className="st-sr" htmlFor="lx-q">Buscar por nome ou empresa</label>
          <input id="lx-q" name="q" defaultValue={q} placeholder="Nome ou empresa" />
          <button type="submit">Buscar</button>
        </form>
      </nav>
      {itens.length === 0 ? (
        <section className="st-empty">
          <h2>Nenhum executivo encontrado</h2>
          <p>{base.length === 0 ? 'A base ainda não foi carregada no Intelligence. O worker carrega o arquivo de executivos no próximo início.' : 'Tente outro nome, empresa ou segmento.'}</p>
        </section>
      ) : (
        [...grupos.entries()].map(([seg, cards]) => (
          <section key={seg} aria-labelledby={`seg-${seg}`}>
            <h2 className="lx-segmento" id={`seg-${seg}`}>{seg} · {cards.length}</h2>
            <ul className="lx-grade">
              {cards.map((c) => (
                <li key={c.id}>
                  <Link className="lx-card" href={`/studio/executivos/${c.id}`}>
                    <FotoExecutivo nome={c.name} foto={c.photo} />
                    <h3>{c.name}</h3>
                    {c.title ? <span className="lx-cargo">{c.title}</span> : null}
                    {c.organization ? <span className="lx-empresa">{c.organization}</span> : null}
                    {c.summary ? <span className="lx-resumo">{c.summary}</span> : null}
                    <span className="lx-selos">
                      {c.certainty === 'inferred' ? <span className="lx-selo">a confirmar</span> : null}
                      {c.pendingSignals > 0 ? <span className="lx-selo lx-selo--aviso">{c.pendingSignals} sinal de mudança</span> : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
