// LN 2027, Fase 5 (flag lnPro): diretório de fornecedores. Ordem SEMPRE alfabética pelo nome da marca; o destaque pago só mostra o
// selo "Patrocinado" ao lado do nome, nunca sobe na lista.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ChipLink, EstadoErro, EstadoVazio, Selo, SeloLogo } from '@ln/ui';
import { TopoSecao } from '../../_components/secao/Secao';
import { ROTULO_SOLUCAO, SOLUCOES_FORNECEDOR, ehSolucao } from '@/app/api/_lib/ln-fornecedores';
import { fornecedoresLigados, lerFornecedores } from './_dados';
import { ROBOTS_LISTA_VAZIA, robotsDaLista } from '../../_lib/lista-vazia';

export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const TITULO = 'Fornecedores do mercado de fidelidade';
const LEAD = 'Plataformas, dados, cashback, consultorias e agências que atendem programas de fidelidade. Peça uma apresentação direto pelo site.';

const solucaoDe = (v: string | string[] | undefined) => (typeof v === 'string' && ehSolucao(v) ? v : null);

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  if (!fornecedoresLigados()) return { title: 'Página não encontrada' };
  const solucao = solucaoDe((await searchParams).solucao);
  return {
    title: solucao ? `${ROTULO_SOLUCAO[solucao]}: fornecedores do mercado de fidelidade` : TITULO,
    description: LEAD,
    alternates: { canonical: '/pro/fornecedores' },
    // Filtro por solução: sempre noindex. Lista completa sem fornecedor publicado: noindex até o primeiro.
    ...(solucao ? { robots: { ...ROBOTS_LISTA_VAZIA } } : robotsDaLista((await lerFornecedores(null))?.length)),
  };
}

export default async function FornecedoresPage({ searchParams }: Props) {
  if (!fornecedoresLigados()) notFound();
  const solucao = solucaoDe((await searchParams).solucao);
  const lista = await lerFornecedores(solucao);
  const cabeca = <TopoSecao titulo={TITULO} lead={LEAD} trilha={[{ label: 'Pro' }, { label: 'Fornecedores' }]} />;
  if (!lista) {
    return (
      <div data-estilo="ln" className="lnk-tela pes">
        {cabeca}
        <EstadoErro href="/pro/fornecedores">Não foi possível carregar os fornecedores agora. Tente de novo em instantes.</EstadoErro>
      </div>
    );
  }
  return (
    <div data-estilo="ln" className="lnk-tela pes">
      {cabeca}
      {lista.length || solucao ? (<>
      <nav aria-label="Filtrar por solução" className="lnf-filtros">
        <ChipLink href="/pro/fornecedores" ativo={!solucao}>Todas as soluções</ChipLink>
        {SOLUCOES_FORNECEDOR.map((s) => (
          <ChipLink key={s} href={`/pro/fornecedores?solucao=${s}`} ativo={solucao === s}>{ROTULO_SOLUCAO[s]}</ChipLink>
        ))}
      </nav>
      <p role="status" aria-live="polite" className="lnk-ajuda">
        {lista.length} {lista.length === 1 ? 'fornecedor' : 'fornecedores'}{solucao ? ` em ${ROTULO_SOLUCAO[solucao]}` : ''}, em ordem alfabética.
      </p>
      </>) : null}
      {lista.length === 0 ? (
        <EstadoVazio titulo={solucao ? 'Nenhum fornecedor nesta solução' : 'O diretório está começando'} acao={solucao ? <a className="lnk-btn lnk-btn--quieto" href="/pro/fornecedores">Ver todas as soluções</a> : undefined}>
          {solucao ? 'Escolha outra solução ou veja a lista completa.' : 'A equipe está conferindo os primeiros fornecedores. Eles entram em breve.'}
        </EstadoVazio>
      ) : (
        <ul className="lnf-grade">
          {lista.map((f) => (
            <li key={f.slug}>
              <article className={f.patrocinado ? 'lnf-card is-patrocinado' : 'lnf-card'} aria-labelledby={`forn-${f.slug}`}>
                <SeloLogo nome={f.nome} src={f.logo} />
                <div>
                  <div className="lnf-card__topo">
                    <h2 className="lnf-card__nome" id={`forn-${f.slug}`}><a href={`/pro/fornecedores/${f.slug}`}>{f.nome}</a></h2>
                    {f.patrocinado ? <Selo tipo="patrocinado" /> : null}
                  </div>
                  <p className="lnf-card__resumo">{f.resumo}</p>
                </div>
                <ul className="lnf-solucoes" aria-label="Soluções">
                  {f.solucoes.map((s) => <li key={s}>{ROTULO_SOLUCAO[s]}</li>)}
                </ul>
              </article>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
