import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SeloLogo, linkFiltro } from '@ln/ui';
import { ErrorState } from '../_components/states';
import { EmptyState } from '../_components/ui';
import { CampoLista, Controles, TopoSecao } from '../_components/secao/Secao';
import { PaginaLd } from '../_components/PaginaLd';
import { lerExecutivos, type ExecutivoPublico } from '../_lib/executivos';
import { chaveEmpresa, logoEmpresa, senioridade } from '../_lib/executivos-marcas';
import { robotsDoFiltro } from '../_lib/lista-vazia';
import { executivoNoSitemap } from '@/lib/executivos-indice';
import { metadadosPagina } from '../_seo/paginas';
import { Foto } from './_foto';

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

type Empresa = { chave: string; nome: string; logo: string | null; segmento: string; pessoas: ExecutivoPublico[] };

/** ID de título sem espaço nem acento (aria-labelledby separa por espaço). */
const idDe = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');

const SEM_EMPRESA = 'Sem empresa informada';

/** Agrupa por empresa; dentro dela, quem comanda primeiro. Empresas com logo e com mais gente vêm antes. */
function porEmpresa(xs: ExecutivoPublico[]): Empresa[] {
  const m = new Map<string, Empresa>();
  for (const x of xs) {
    const k = chaveEmpresa(x.empresa);
    const e = m.get(k) ?? { chave: k, nome: x.empresa ?? SEM_EMPRESA, logo: logoEmpresa(x.empresa), segmento: x.segmento ?? 'Outros', pessoas: [] };
    e.pessoas.push(x);
    m.set(k, e);
  }
  const es = [...m.values()];
  for (const e of es) e.pessoas.sort((a, b) => senioridade(a.cargo) - senioridade(b.cargo) || a.nome.localeCompare(b.nome, 'pt-BR'));
  return es.sort((a, b) => Number(!!b.logo) - Number(!!a.logo) || b.pessoas.length - a.pessoas.length || a.nome.localeCompare(b.nome, 'pt-BR'));
}

const NA_VISAO_GERAL = 3; // pessoas por empresa sem filtro: uma linha no computador; "Ver" abre a empresa inteira
const NO_SEGMENTO = 6; // pessoas por empresa no segmento e na busca
const EMPRESAS_POR_SEGMENTO = 6; // empresas por segmento sem filtro; o link do fim abre todas

const n = (v: number) => v.toLocaleString('pt-BR');
const conta = (v: number, um: string, muitos: string) => `${n(v)} ${v === 1 ? um : muitos}`;

function Pessoa({ x, comEmpresa = false }: { x: ExecutivoPublico; comEmpresa?: boolean }) {
  return (
    <li>
      <Link className="ex-pessoa" href={`/executivos/${x.id}`} prefetch={false}>
        <Foto nome={x.nome} foto={x.foto} />
        <span>
          <strong>{x.nome}</strong>
          {x.cargo ? <span>{x.cargo}</span> : null}
          {comEmpresa ? <small>{x.empresa ?? SEM_EMPRESA}</small> : null}
        </span>
      </Link>
    </li>
  );
}

/** Uma empresa por linha: marca, nome e contagem à esquerda; as pessoas em colunas à direita. */
function Grupo({ e, limite, q, seg, nivel = 3 }: { e: Empresa; limite: number | null; q: string; seg: string; nivel?: 2 | 3 }) {
  const vis = limite ? e.pessoas.slice(0, limite) : e.pessoas;
  const total = conta(e.pessoas.length, 'executivo', 'executivos');
  const H = `h${nivel}` as const;
  return (
    <section className="ex-grupo" aria-labelledby={`emp-${idDe(e.chave)}`}>
      <header>
        <SeloLogo nome={e.nome} src={e.logo} />
        <div>
          <H id={`emp-${idDe(e.chave)}`}>{e.nome}</H>
          {/* no celular aparece a metade (pessoas-ln.css): o link existe sempre que alguém pode ficar fora da vista */}
          {limite && e.pessoas.length > Math.ceil(limite / 2)
            ? <Link {...linkFiltro(href({ q, seg, empresa: e.nome }))} prefetch={false}>Ver os {total}<span className="lnk-sr"> de {e.nome}</span></Link>
            : <span>{total}</span>}
        </div>
      </header>
      <ul className="ex-pessoas" data-testid="executivos-lista">{vis.map((x) => <Pessoa key={x.id} x={x} />)}</ul>
    </section>
  );
}

/** Lista de um segmento ou de uma busca: empresas com duas pessoas ou mais em grupos; as de uma pessoa só, juntas no fim. */
function Grupos({ empresas, q, seg }: { empresas: Empresa[]; q: string; seg: string }) {
  const grupos = empresas.filter((e) => e.pessoas.length > 1);
  const sos = empresas.filter((e) => e.pessoas.length === 1);
  return (
    <>
      {grupos.length ? <div className="ex-grupos is-curta">{grupos.map((e) => <Grupo key={e.chave} e={e} limite={NO_SEGMENTO} q={q} seg={seg} nivel={2} />)}</div> : null}
      {sos.length ? (
        <section className="ex-outros" aria-labelledby="ex-outros">
          <h2 id="ex-outros" className={grupos.length ? undefined : 'lnk-sr'}>{grupos.length ? 'Outras empresas' : 'Executivos'}</h2>
          <ul className="ex-pessoas" data-testid="executivos-lista">{sos.map((e) => <Pessoa key={e.chave} x={e.pessoas[0]!} comEmpresa />)}</ul>
        </section>
      ) : null}
    </>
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
  const empChave = emp === SEM_EMPRESA ? chaveEmpresa(null) : chaveEmpresa(emp);
  const visiveis = emp ? doSeg.filter((x) => chaveEmpresa(x.empresa) === empChave) : doSeg;
  const empresas = porEmpresa(visiveis);
  // na lista de escolha: empresas com logo ou com duas pessoas ou mais (as outras se acham pela busca)
  const doSegEmpresas = porEmpresa(doSeg);
  const escolhida = emp ? doSegEmpresas.find((e) => e.chave === empChave) : undefined;
  const opcoes = doSegEmpresas.filter((e) => e.logo || e.pessoas.length > 1 || e === escolhida).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const filtrado = Boolean(q || seg || emp);
  // os perfis que estão no índice dos buscadores: sem esta lista, só se chegava a eles por link de filtro, que o robô não segue
  const confirmados = filtrado ? [] : todos.filter((x) => executivoNoSitemap(x)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  return (
    <div data-estilo="ln" className="lnk-tela pes">
      {/* sem itens: a marcação não lista pessoas */}
      <PaginaLd tipo="CollectionPage" nome={TITULO} descricao={LEAD} path="/executivos" trilha={TRILHA} />
      <TopoSecao titulo={TITULO} lead={LEAD} trilha={TRILHA} />
      {r === 'erro' ? (
        <ErrorState title="Executivos temporariamente indisponíveis" retryHref={href({ q, seg, empresa: emp })}>
          Não conseguimos carregar os perfis agora. Tente de novo em instantes.
        </ErrorState>
      ) : (
        <>
          <Controles
            rotulo="Filtros de executivos"
            testId="executivos-filtros"
            acao="/executivos"
            buscaRotulo="Buscar executivos"
            ocultos={{ segmento: seg }}
            ativos={[q, emp].filter(Boolean).length}
            abas={segmentos.length ? (
              <nav className="lnk-seg" aria-label="Segmento">
                <Link className={seg ? 'lnk-seg__aba' : 'lnk-seg__aba is-ativo'} {...linkFiltro(href({ q }))} aria-current={!seg ? 'page' : undefined}>Todos <span className="lnk-seg__n">({n(todos.length)})</span></Link>
                {segmentos.map((x) => (
                  <Link key={x} className={seg === x ? 'lnk-seg__aba is-ativo' : 'lnk-seg__aba'} {...linkFiltro(href({ q, seg: x }))} aria-current={seg === x ? 'page' : undefined}>{x} <span className="lnk-seg__n">({n(contagem.get(x)!)})</span></Link>
                ))}
              </nav>
            ) : undefined}
            campos={(
              <>
                <div className="lnk-campo is-larga">
                  <label className="lnk-campo__rotulo" htmlFor="busca-exec">Nome ou empresa</label>
                  <input id="busca-exec" className="lnk-entrada" name="q" type="search" defaultValue={q} autoComplete="off" enterKeyHint="search" />
                </div>
                <CampoLista id="empresa-exec" nome="empresa" rotulo="Empresa" valor={escolhida?.nome} todos="Todas" opcoes={opcoes.map((e) => ({ valor: e.nome, rotulo: e.nome, n: e.pessoas.length }))} />
              </>
            )}
            resultado={(
              <span data-testid="executivos-resumo">
                <strong>{n(visiveis.length)}</strong> {visiveis.length === 1 ? 'executivo' : 'executivos'}
                {emp ? ` de ${escolhida?.nome ?? emp}` : empresas.length ? ` em ${conta(empresas.length, 'empresa', 'empresas')}` : ''}
                {seg ? `, segmento ${seg}` : ''}
                {q ? ` para “${q}”` : ''}
              </span>
            )}
            limpar={filtrado ? '/executivos' : null}
          />

          {visiveis.length === 0 ? (
            <EmptyState title={filtrado ? 'Nenhum executivo com esses filtros' : 'Nenhum executivo publicado'}>
              {filtrado ? 'Tire um filtro ou busque por outro nome ou empresa.' : 'Os perfis aparecem aqui assim que forem publicados.'}
            </EmptyState>
          ) : emp ? (
            <div className="ex-grupos">{empresas.map((e) => <Grupo key={e.chave} e={e} limite={null} q={q} seg={seg} nivel={2} />)}</div>
          ) : q || seg ? (
            <Grupos empresas={empresas} q={q} seg={seg} />
          ) : (
            segmentos.map((g) => {
              const es = empresas.filter((e) => e.segmento === g);
              if (!es.length) return null;
              return (
                <section key={g} aria-labelledby={`seg-${idDe(g)}`} className="ex-bloco">
                  <div className="ex-bloco__topo">
                    <h2 id={`seg-${idDe(g)}`}>{g}</h2>
                    <Link {...linkFiltro(href({ seg: g }))}>{es.length > EMPRESAS_POR_SEGMENTO ? `Ver as ${n(es.length)} empresas` : `Ver os ${conta(contagem.get(g)!, 'executivo', 'executivos')}`}<span className="lnk-sr"> de {g}</span></Link>
                  </div>
                  {/* sem o segmento no link: a empresa pode ter gente em mais de um, e a contagem é da empresa inteira */}
                  <div className="ex-grupos is-geral">
                    {es.slice(0, EMPRESAS_POR_SEGMENTO).map((e) => <Grupo key={e.chave} e={e} limite={NA_VISAO_GERAL} q={q} seg="" />)}
                  </div>
                </section>
              );
            })
          )}
          {confirmados.length ? (
            <section className="ex-outros" aria-labelledby="ex-confirmados">
              <h2 id="ex-confirmados">Perfis com cargo confirmado</h2>
              <ul className="ex-pessoas">{confirmados.map((x) => <Pessoa key={x.id} x={x} comEmpresa />)}</ul>
            </section>
          ) : null}
          <p className="pes-nota">
            Dados profissionais de perfis públicos, sem contato pessoal. “A confirmar” indica cargo vindo de base de perfis, ainda sem confirmação
            em fonte oficial. Para corrigir ou remover um perfil, use <Link href="/correcoes">correções</Link>.
          </p>
        </>
      )}
    </div>
  );
}
