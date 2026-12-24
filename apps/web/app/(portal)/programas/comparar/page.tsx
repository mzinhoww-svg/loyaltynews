import { logoDoCadastro } from '../../indicadores/_proposta/logos';
import { EventosLn } from '../_components/EventosLn';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EstadoVazio, Selo, SeloExemplo, SeloLogo, TabelaComparativa, linkFiltro } from '@ln/ui';
import { TopoSecao } from '../../_components/secao/Secao';
import { lerListaProgramas, programasDeExemplo, programasLigados } from '../../_lib/programas';
import { MAX_COMPARAR, dataCurta, lerComparar, montarComparacao, type ProgramaPublico } from '@/lib/ln/programas';

export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<{ p?: string | string[]; comparar?: string | string[]; dif?: string }> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  if (!programasLigados()) return { title: 'Página não encontrada' };
  const sp = await searchParams;
  const d = await lerListaProgramas();
  const nomes = lerComparar(sp.p ?? sp.comparar).map((s) => d?.programas.find((p) => p.slug === s)?.nome).filter(Boolean);
  // Combinações infinitas: noindex e canônica para a lista.
  return { title: nomes.length >= 2 ? `Comparar ${nomes.join(' e ')}` : 'Comparar programas', robots: { index: false, follow: true }, alternates: { canonical: '/programas' } };
}

const url = (slugs: string[], dif: boolean) => `/programas/comparar?p=${slugs.join(',')}${dif ? '&dif=1' : ''}`;

export default async function CompararPage({ searchParams }: Props) {
  if (!programasLigados()) notFound();
  const sp = await searchParams;
  const d = await lerListaProgramas();
  if (!d) notFound();
  const slugs = lerComparar(sp.p ?? sp.comparar);
  const ps = slugs.map((s) => d.programas.find((p) => p.slug === s)).filter((p): p is ProgramaPublico => Boolean(p));
  const dif = sp.dif === '1';
  const sel = ps.map((p) => p.slug);
  const faltam = d.programas.filter((p) => !sel.includes(p.slug));
  const linhas = montarComparacao(ps);
  const secoes = [...new Set(linhas.map((l) => l.secao))].map((titulo) => ({ titulo, linhas: linhas.filter((l) => l.secao === titulo).map((l) => ({ rotulo: l.rotulo, valores: l.valores })) }));
  secoes.push({ titulo: 'Fontes', linhas: [{ rotulo: 'Atualizado em', valores: ps.map((p) => dataCurta(p.verificadoEm)) }] });
  return (
    <div data-estilo="ln" className="lnk-tela dd-tela">
      <TopoSecao titulo="Comparar programas" lead="Clube, regras, parceiros e validade lado a lado, em até 4 programas." trilha={[{ label: 'Programas', href: '/programas' }, { label: 'Comparar' }]}>
        {ps.length ? <Selo tipo="atualizado" data={ps.map((p) => p.verificadoEm).sort()[0]!} /> : null}
        {programasDeExemplo() ? <SeloExemplo /> : null}
      </TopoSecao>
      <EventosLn evento="comparacao_vista" props={{ program_slugs: ps.map((p) => p.slug).join(','), n: ps.length }} />
      {ps.length < 2 ? (
        <EstadoVazio titulo="Escolha pelo menos 2 programas" acao={<a className="lnk-btn lnk-btn--acao" href="/programas">Escolher na lista</a>}>
          {ps[0] ? `${ps[0].nome} já está na comparação. Toque em mais um programa abaixo.` : 'Toque nos programas abaixo ou marque "Comparar" na lista de programas.'}
        </EstadoVazio>
      ) : (
        <>
          <div className="lnk-linha">
            <a className={dif ? 'lnk-chip is-ativo' : 'lnk-chip'} aria-current={dif ? 'true' : undefined} {...linkFiltro(url(sel, !dif))} data-ln-evento="so_diferencas_alternado" data-ln-props={JSON.stringify({ ativo: !dif })}>Mostrar só diferenças</a>
            <p className="lnk-ajuda dd-dica">Role a tabela para o lado no celular. A primeira coluna fica fixa.</p>
          </div>
          <div className="dd-comp"><TabelaComparativa
            legenda={`Comparação entre ${ps.map((p) => p.nome).join(', ')}`}
            soDiferencas={dif}
            colunas={ps.map((p) => ({ id: p.slug, nome: p.nome, logo: logoDoCadastro(p), href: `/programas/${p.slug}`, removerHref: url(sel.filter((s) => s !== p.slug), dif) }))}
            secoes={secoes}
          /></div>
        </>
      )}
      {ps.length < MAX_COMPARAR && faltam.length ? (
        <section aria-labelledby="adicionar" className="dd-adicionar">
          <h2 id="adicionar">Adicionar programa</h2>
          <ul className="dd-chips">
            {faltam.map((p) => <li key={p.slug}><a className="lnk-chip" {...linkFiltro(url([...sel, p.slug], dif))}><SeloLogo nome={p.nome} src={logoDoCadastro(p)} />{p.nome}<span aria-hidden="true">+</span></a></li>)}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
