import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SeloLogo } from '@ln/ui';
import { ErrorState } from '../_components/states';
import { EmptyState, PageHead } from '../_components/ui';
import { PaginaLd } from '../_components/PaginaLd';
import { lerExecutivos, type ExecutivoPublico } from '../_lib/executivos';
import { chaveEmpresa, logoEmpresa, senioridade } from '../_lib/executivos-marcas';
import { robotsDoFiltro } from '../_lib/lista-vazia';
import { metadadosPagina } from '../_seo/paginas';
import { Foto } from './_foto';
import s from './executivos.module.css';

// Mostra pessoa: sempre dinâmica (DP-38), para uma remoção pedida pelo titular valer na próxima visita.
export const dynamic = 'force-dynamic';
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const sp = await searchParams;
  const base = await metadadosPagina({
    title: 'Executivos do setor de fidelidade',
    description: 'Quem comanda programas de fidelidade, companhias aéreas, bancos e varejo no Brasil: cargo atual, trajetória e notícias.',
    path: '/executivos',
  });
  return { ...base, ...robotsDoFiltro([sp.q, sp.segmento, sp.empresa]) };
}

const TITULO = 'Executivos do setor de fidelidade';
const LEAD = 'Quem comanda programas de pontos, companhias aéreas, bancos e varejo: cargo atual, trajetória e as notícias da Loyalty News que citam cada um.';
const TRILHA = [{ label: 'Executivos' }];

type Props = { searchParams: Promise<{ q?: string; segmento?: string; empresa?: string }> };

const href = (o: { q?: string; seg?: string; empresa?: string }) => {
  const p = new URLSearchParams();
  if (o.q) p.set('q', o.q);
  if (o.seg) p.set('segmento', o.seg);
  if (o.empresa) p.set('empresa', o.empresa);
  const t = p.toString();
  return t ? `/executivos?${t}` : '/executivos';
};

type Empresa = { chave: string; nome: string; logo: string | null; segmento: string; pessoas: ExecutivoPublico[]; topo: number };

/** Agrupa por empresa; dentro dela, quem comanda primeiro. Empresas com o cargo mais alto e mais gente vêm antes. */
function porEmpresa(xs: ExecutivoPublico[]): Empresa[] {
  const m = new Map<string, Empresa>();
  for (const x of xs) {
    const k = chaveEmpresa(x.empresa);
    const e = m.get(k) ?? { chave: k, nome: x.empresa ?? 'Sem empresa informada', logo: logoEmpresa(x.empresa), segmento: x.segmento ?? 'Outros', pessoas: [], topo: 9 };
    e.pessoas.push(x);
    m.set(k, e);
  }
  const es = [...m.values()];
  for (const e of es) {
    e.pessoas.sort((a, b) => senioridade(a.cargo) - senioridade(b.cargo) || a.nome.localeCompare(b.nome, 'pt-BR'));
    e.topo = senioridade(e.pessoas[0]?.cargo);
  }
  return es.sort((a, b) => Number(!!b.logo) - Number(!!a.logo) || b.pessoas.length - a.pessoas.length || a.nome.localeCompare(b.nome, 'pt-BR'));
}

const POR_EMPRESA = 6; // pessoas por empresa na visão geral; "Ver todos" abre a empresa inteira
const EMPRESAS_POR_SEGMENTO = 6; // empresas por segmento sem filtro; "Ver o segmento" abre todas

function Pessoa({ x, comLogo }: { x: ExecutivoPublico; comLogo: boolean }) {
  return (
    <li>
      <Link className={s.linha} href={`/executivos/${x.id}`}>
        <Foto nome={x.nome} foto={x.foto} pequena logo={comLogo ? logoEmpresa(x.empresa) : null} empresa={x.empresa} />
        <span className={s.linhaTexto}>
          <span className={s.nome}>{x.nome}</span>
          {x.cargo ? <span className={s.cargo}>{x.cargo}</span> : null}
          {comLogo && x.empresa ? <span className={s.empresaLinha}>{x.empresa}</span> : null}
        </span>
        <span className={s.seta} aria-hidden="true">›</span>
      </Link>
    </li>
  );
}

function CartaoEmpresa({ e, limite, q, seg }: { e: Empresa; limite: number | null; q: string; seg: string }) {
  const vis = limite ? e.pessoas.slice(0, limite) : e.pessoas;
  const resto = e.pessoas.length - vis.length;
  return (
    <section className={s.empresa} aria-labelledby={`emp-${e.chave}`}>
      <header className={s.empresaTopo}>
        <SeloLogo nome={e.nome} src={e.logo} />
        <span className={s.empresaNome}>
          <h3 id={`emp-${e.chave}`}>{e.nome}</h3>
          <span>{e.pessoas.length} {e.pessoas.length === 1 ? 'executivo' : 'executivos'} · {e.segmento}</span>
        </span>
      </header>
      <ul className={s.lista} data-testid="executivos-lista">
        {vis.map((x) => <Pessoa key={x.id} x={x} comLogo={false} />)}
      </ul>
      {resto > 0 ? (
        <Link className={s.verTodos} href={href({ q, seg, empresa: e.nome })}>Ver todos os {e.pessoas.length} da {e.nome}</Link>
      ) : null}
    </section>
  );
}

export default async function ExecutivosPage({ searchParams }: Props) {
  const sp = await searchParams;
  const q = (sp.q ?? '').trim().slice(0, 100);
  const seg = (sp.segmento ?? '').trim().slice(0, 80);
  const emp = (sp.empresa ?? '').trim().slice(0, 120);
  const r = await lerExecutivos(q || undefined);
  if (r === null) notFound();
  const todos = r === 'erro' ? [] : r.items;
  const contagem = new Map<string, number>();
  for (const x of todos) contagem.set(x.segmento ?? 'Outros', (contagem.get(x.segmento ?? 'Outros') ?? 0) + 1);
  const segmentos = [...contagem.keys()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const doSeg = seg ? todos.filter((x) => (x.segmento ?? 'Outros') === seg) : todos;
  const visiveis = emp ? doSeg.filter((x) => chaveEmpresa(x.empresa) === chaveEmpresa(emp)) : doSeg;
  const empresas = porEmpresa(visiveis);
  const comLogo = porEmpresa(doSeg).filter((e) => e.logo);
  const filtrado = Boolean(q || seg || emp);

  return (
    <div className={s.raiz}>
      {/* sem itens: a marcação não lista pessoas */}
      <PaginaLd tipo="CollectionPage" nome={TITULO} descricao={LEAD} path="/executivos" trilha={TRILHA} />
      <PageHead
        title={TITULO}
        lead={LEAD}
        crumbs={TRILHA}
      />
      {r === 'erro' ? (
        <ErrorState title="Executivos temporariamente indisponíveis" retryHref={href({ q, seg, empresa: emp })}>
          Não conseguimos carregar os perfis agora. Tente de novo em instantes.
        </ErrorState>
      ) : (
        <>
          <div className={s.barra} role="region" aria-label="Filtros de executivos" data-testid="executivos-filtros">
            <form className={s.busca} action="/executivos" role="search">
              <label htmlFor="busca-exec" className={s.oculto}>Buscar executivo ou empresa</label>
              <svg className={s.lupa} viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6" fill="none" stroke="currentColor" strokeWidth="2" /><path d="m13 13 5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              <input id="busca-exec" name="q" type="search" placeholder="Buscar nome, cargo ou empresa" defaultValue={q} autoComplete="off" enterKeyHint="search" />
              {seg ? <input type="hidden" name="segmento" value={seg} /> : null}
              <button type="submit">Buscar</button>
            </form>
            <nav aria-label="Segmento" className={s.segmentos}>
              <ul>
                <li><Link href={href({ q })} aria-current={!seg ? 'page' : undefined}>Todos <span>{todos.length}</span></Link></li>
                {segmentos.map((x) => (
                  <li key={x}><Link href={href({ q, seg: x })} aria-current={seg === x ? 'page' : undefined}>{x} <span>{contagem.get(x)}</span></Link></li>
                ))}
              </ul>
            </nav>
            {comLogo.length ? (
              <nav aria-label="Empresas" className={s.marcas}>
                <ul>
                  {comLogo.map((e) => (
                    <li key={e.chave}>
                      <Link href={href({ q, seg, empresa: e.nome })} aria-current={chaveEmpresa(emp) === e.chave ? 'page' : undefined} title={e.nome}>
                        <SeloLogo nome={e.nome} src={e.logo} />
                        <span>{e.nome}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
            <p className={s.resumo} data-testid="executivos-resumo" aria-live="polite">
              <strong>{visiveis.length}</strong> {visiveis.length === 1 ? 'executivo' : 'executivos'}
              {emp ? <> na {emp}</> : null}
              {seg ? <> em {seg}</> : null}
              {q ? <> para “{q}”</> : null}
              {filtrado ? <> · <Link href="/executivos" className={s.link}>Limpar filtros</Link></> : null}
            </p>
          </div>

          {visiveis.length === 0 ? (
            <EmptyState title={filtrado ? 'Nenhum executivo com esses filtros' : 'Nenhum executivo publicado'}>
              {filtrado ? <Link href="/executivos" className={s.link}>Limpar filtros e ver todos</Link> : 'Os perfis aparecem aqui assim que forem publicados.'}
            </EmptyState>
          ) : emp || q ? (
            <div className={s.grade}>
              {empresas.map((e) => <CartaoEmpresa key={e.chave} e={e} limite={null} q={q} seg={seg} />)}
            </div>
          ) : seg ? (
            <div className={s.grade}>
              {empresas.map((e) => <CartaoEmpresa key={e.chave} e={e} limite={POR_EMPRESA} q={q} seg={seg} />)}
            </div>
          ) : (
            segmentos.map((g) => {
              const es = empresas.filter((e) => e.segmento === g);
              if (!es.length) return null;
              const mais = es.length - EMPRESAS_POR_SEGMENTO;
              return (
                <section key={g} aria-labelledby={`seg-${g}`} className={s.bloco}>
                  <div className={s.blocoTopo}>
                    <h2 id={`seg-${g}`}>{g}</h2>
                    <Link className={s.link} href={href({ seg: g })}>Ver o segmento ({contagem.get(g)})</Link>
                  </div>
                  <div className={s.grade}>
                    {es.slice(0, EMPRESAS_POR_SEGMENTO).map((e) => <CartaoEmpresa key={e.chave} e={e} limite={POR_EMPRESA} q={q} seg={g} />)}
                  </div>
                  {mais > 0 ? <Link className={s.verTodos} href={href({ seg: g })}>Mais {mais} {mais === 1 ? 'empresa' : 'empresas'} em {g}</Link> : null}
                </section>
              );
            })
          )}
          <p className={s.nota}>
            Dados profissionais de perfis públicos, sem contato pessoal. “A confirmar” indica cargo vindo de base de perfis, ainda sem confirmação
            em fonte oficial. Para corrigir ou remover um perfil, use <Link href="/correcoes" className={s.link}>correções</Link>.
          </p>
        </>
      )}
    </div>
  );
}
