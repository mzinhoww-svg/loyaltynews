import type { Metadata } from 'next';
import Link from 'next/link';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { checkAccess, findModule } from '@/lib/studio/modules';
import { PAPEIS_RETIRADA } from '@/lib/studio/retirada-view';
import {
  ESTADOS_PUBLICACAO, ORIGENS, POR_PAGINA, ROTULO_ORIGEM, dataHora, estadoDoFiltro, linkSeguro, origemDoFiltro, paginaDoFiltro, resumoDaPagina, rotuloEstado,
} from '@/lib/studio/publicacoes-view';
import { requireModule } from '../../_lib/guard';
import { Flash } from '../../_components/Flash';
import { SemBanco } from '../../_components/SemBanco';
import { QuadroRolavel } from '../../_components/QuadroRolavel';
import { Recarregar } from '../../_components/Recarregar';
import { StatusArtigo } from '../../_components/StatusArtigo';

export const metadata: Metadata = { title: 'Publicações' };
export const dynamic = 'force-dynamic';

export default async function PublicacoesPage({ searchParams }: { searchParams: Promise<{ status?: string; origem?: string; pagina?: string; tipo?: string; aviso?: string }> }) {
  const { session } = await requireModule(findModule('publicacoes')!);
  const b = await searchParams;
  const status = estadoDoFiltro(b.status);
  const origem = origemDoFiltro(b.origem);
  const pagina = paginaDoFiltro(b.pagina);
  const r = await api.publicacoes.listar({ status, origem, limit: String(POR_PAGINA), offset: String((pagina - 1) * POR_PAGINA) });
  const chefia = checkAccess(session, PAPEIS_RETIRADA).ok;
  const qs = (p: number) => new URLSearchParams({ ...(status ? { status } : {}), ...(origem ? { origem } : {}), pagina: String(p) }).toString();
  return (
    <>
      <h1>Publicações</h1>
      <p>
        Matérias que foram ao ar, da publicação mais recente para a mais antiga: as publicadas pela Fábrica sem revisão humana e as publicadas à mão pelo CMS. A origem
        aparece só aqui, no Studio. Abra uma matéria para ver o histórico (recibos, correções e despublicações) e, se você for editor-chefe ou admin, despublicar com motivo.
      </p>
      {chefia ? (
        <p className="st-actions">
          <Link className="st-btn sec" href="/studio/fontes/retirada">
            Retirar item coletado
          </Link>
        </p>
      ) : null}
      <Flash tipo={b.tipo} aviso={b.aviso} />
      <form className="st-filters" method="get" role="search" aria-label="Filtrar publicações">
        <div className="st-field">
          <label htmlFor="status">Estado</label>
          <select id="status" name="status" defaultValue={status ?? ''}>
            <option value="">Todos</option>
            {ESTADOS_PUBLICACAO.map((e) => (
              <option key={e} value={e}>
                {rotuloEstado(e)}
              </option>
            ))}
          </select>
        </div>
        <div className="st-field">
          <label htmlFor="origem">Origem</label>
          <select id="origem" name="origem" defaultValue={origem ?? ''}>
            <option value="">Todas</option>
            {ORIGENS.map((o) => (
              <option key={o} value={o}>
                {ROTULO_ORIGEM[o]}
              </option>
            ))}
          </select>
        </div>
        <button className="st-btn sec" type="submit">
          Filtrar
        </button>
      </form>
      {naoConfigurado(r) ? (
        <SemBanco modulo="O módulo Publicações" />
      ) : ehErro(r) ? (
        <div className="st-alert err" role="alert">
          {mensagemErro(r)}
          <Recarregar />
        </div>
      ) : r.body.data.length === 0 ? (
        <section className="st-empty" aria-labelledby="vazio">
          <h2 id="vazio">Nenhuma publicação</h2>
          <p>{status || origem ? 'Nenhuma publicação com estes filtros.' : 'Nenhuma matéria foi ao ar até agora.'}</p>
        </section>
      ) : (
        (() => {
          const itens = r.body.data;
          const resumo = resumoDaPagina(itens);
          const ultima = pagina * POR_PAGINA >= r.body.total;
          return (
            <>
              <QuadroRolavel rotulo="Lista de publicações">
                <table className="st-table">
                  <caption className="st-hint" style={{ textAlign: 'left' }}>
                    {r.body.total} {r.body.total === 1 ? 'publicação' : 'publicações'}; nesta página, {resumo.fabrica} da Fábrica, {resumo.manual} manuais e {resumo.despublicadas} despublicadas
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Título</th>
                      <th scope="col">Editoria</th>
                      <th scope="col">Fonte</th>
                      <th scope="col">Publicada em</th>
                      <th scope="col">Estado</th>
                      <th scope="col">Link</th>
                      <th scope="col">Origem</th>
                    </tr>
                  </thead>
                  <tbody>
                    {itens.map((p) => {
                      const link = linkSeguro(p.linkCanonico);
                      return (
                        <tr key={p.id} data-publicacao={p.id} data-status={p.status} data-origem={p.origem}>
                          <td>
                            <Link href={`/studio/publicacoes/${encodeURIComponent(p.id)}`}>{p.titulo}</Link>
                          </td>
                          <td>{p.editoria}</td>
                          <td>
                            {p.fonte ? (
                              <a href={p.fonte.url} rel="noopener noreferrer" target="_blank">
                                {p.fonte.nome}
                              </a>
                            ) : (
                              <span className="st-hint">sem fonte nomeada</span>
                            )}
                          </td>
                          <td>{dataHora(p.publicadoEm)}</td>
                          <td>
                            <StatusArtigo status={p.status} />
                          </td>
                          <td>
                            {link ? (
                              <a href={link} rel="noopener noreferrer" target="_blank" data-link-canonico>
                                /noticia/{p.slug}
                              </a>
                            ) : (
                              <code>/noticia/{p.slug}</code>
                            )}
                            {p.status === 'despublicado' ? <div className="st-hint">fora do ar</div> : null}
                          </td>
                          <td data-origem-rotulo>{ROTULO_ORIGEM[p.origem]}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </QuadroRolavel>
              {pagina > 1 || !ultima ? (
                <nav className="st-actions" aria-label="Páginas">
                  {pagina > 1 ? (
                    <Link className="st-btn sec" href={`/studio/publicacoes?${qs(pagina - 1)}`}>
                      Anteriores
                    </Link>
                  ) : null}
                  {!ultima ? (
                    <Link className="st-btn sec" href={`/studio/publicacoes?${qs(pagina + 1)}`}>
                      Mais antigas
                    </Link>
                  ) : null}
                </nav>
              ) : null}
            </>
          );
        })()
      )}
    </>
  );
}
