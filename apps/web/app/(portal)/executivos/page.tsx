import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ErrorState } from '../_components/states';
import { FiltroGrupo, FiltroResumo, Filtros } from '../_components/Filtros';
import { EmptyState, PageHead } from '../_components/ui';
import { lerExecutivos, type ExecutivoPublico } from '../_lib/executivos';
import { metadadosPagina } from '../_seo/paginas';
import { Foto } from './_foto';
import s from './executivos.module.css';

// Mostra pessoa: sempre dinâmica (DP-38), para uma remoção pedida pelo titular valer na próxima visita.
export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  return metadadosPagina({
    title: 'Executivos do setor de fidelidade',
    description: 'Quem comanda programas de fidelidade, companhias aéreas, bancos e varejo no Brasil: cargo atual, trajetória e notícias.',
    path: '/executivos',
  });
}

type Props = { searchParams: Promise<{ q?: string; segmento?: string }> };

const href = (q: string, seg?: string) => {
  const p = new URLSearchParams();
  if (q) p.set('q', q);
  if (seg) p.set('segmento', seg);
  const t = p.toString();
  return t ? `/executivos?${t}` : '/executivos';
};

export default async function ExecutivosPage({ searchParams }: Props) {
  const sp = await searchParams;
  const q = (sp.q ?? '').trim().slice(0, 100);
  const seg = (sp.segmento ?? '').trim().slice(0, 80);
  const r = await lerExecutivos(q || undefined);
  if (r === null) notFound();
  const todos = r === 'erro' ? [] : r.items;
  const segmentos = [...new Set(todos.map((x) => x.segmento ?? 'Outros'))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const contagem = new Map<string, number>();
  for (const x of todos) contagem.set(x.segmento ?? 'Outros', (contagem.get(x.segmento ?? 'Outros') ?? 0) + 1);
  const visiveis = seg ? todos.filter((x) => (x.segmento ?? 'Outros') === seg) : todos;
  const grupos = new Map<string, ExecutivoPublico[]>();
  for (const x of visiveis) grupos.set(x.segmento ?? 'Outros', [...(grupos.get(x.segmento ?? 'Outros') ?? []), x]);
  const ordem = [...grupos.keys()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  return (
    <div className={s.raiz}>
      <PageHead
        title="Executivos do setor de fidelidade"
        lead="Quem comanda programas de pontos, companhias aéreas, bancos e varejo: cargo atual, trajetória profissional e as notícias da Loyalty News que citam cada um."
        crumbs={[{ label: 'Executivos' }]}
      />
      {r === 'erro' ? (
        <ErrorState title="Executivos temporariamente indisponíveis" retryHref={href(q, seg)}>
          Não conseguimos carregar os perfis agora. Tente de novo em instantes.
        </ErrorState>
      ) : (
        <>
          <Filtros rotulo="Filtros de executivos" testId="executivos-filtros">
            <form className="lnf-busca" action="/executivos" role="search">
              <label htmlFor="busca-exec" className="lnf-oculto">Buscar executivo ou empresa</label>
              <input id="busca-exec" name="q" type="search" placeholder="Buscar nome ou empresa" defaultValue={q} autoComplete="off" />
              {seg ? <input type="hidden" name="segmento" value={seg} /> : null}
              <button type="submit">Buscar</button>
            </form>
            <FiltroGrupo
              rotulo="Segmento"
              opcoes={[
                { rotulo: 'Todos', href: href(q), ativo: !seg, padrao: true, n: todos.length },
                ...segmentos.map((x) => ({ rotulo: x, href: href(q, x), ativo: seg === x, n: contagem.get(x) ?? 0 })),
              ]}
            />
            <FiltroResumo limparHref={q || seg ? '/executivos' : null} testId="executivos-resumo">
              <strong>{visiveis.length}</strong> {visiveis.length === 1 ? 'executivo' : 'executivos'}
              {seg ? <> em {seg}</> : null}
              {q ? <> para “{q}”</> : null}
            </FiltroResumo>
          </Filtros>
          {visiveis.length === 0 ? (
            <EmptyState title={q || seg ? `Nenhum executivo${q ? ` para “${q}”` : ''}${seg ? ` em ${seg}` : ''}` : 'Nenhum executivo publicado'}>
              {q || seg ? <Link href="/executivos" className={s.link}>Limpar filtros e ver todos</Link> : 'Os perfis aparecem aqui assim que forem publicados.'}
            </EmptyState>
          ) : (
            ordem.map((g) => (
              <section key={g} aria-labelledby={`seg-${g}`}>
                <h2 id={`seg-${g}`} className={s.segmento}>{g} <span className={s.segmentoN}>{grupos.get(g)!.length}</span></h2>
                <ul className={s.grade} data-testid="executivos-lista">
                  {grupos.get(g)!.map((x) => (
                    <li key={x.id}>
                      <Link className={s.card} href={`/executivos/${x.id}`}>
                        <Foto nome={x.nome} foto={x.foto} />
                        <h3>{x.nome}</h3>
                        {x.cargo ? <span className={s.cargo}>{x.cargo}</span> : null}
                        {x.empresa ? <span className={s.empresa}>{x.empresa}</span> : null}
                        {x.resumo ? <span className={s.resumo}>{x.resumo}</span> : null}
                        {x.aConfirmar ? <span className={s.selo}>cargo a confirmar</span> : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
          <p className={s.nota} style={{ marginTop: 28 }}>
            Dados profissionais de perfis públicos, sem contato pessoal. “Cargo a confirmar” indica que o cargo veio de base de perfis e ainda não foi confirmado por
            fonte oficial. Para corrigir ou remover um perfil, use <Link href="/correcoes" className={s.link}>correções</Link>.
          </p>
        </>
      )}
    </div>
  );
}
