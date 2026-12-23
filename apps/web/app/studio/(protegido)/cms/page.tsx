import type { Metadata } from 'next';
import { EmptyState } from '@ln/ui';
import Link from 'next/link';
import { EDITORIAS } from '@ln/contracts';
import { checkAccess } from '@/lib/studio/modules';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { CMS_EDIT, CMS_READ, CMS_REVIEW } from '@/lib/studio/cms/roles';
import { STATUS_LABEL } from '@/lib/studio/cms/status';
import { requireStudio } from '../../_lib/guard';
import { SemBanco } from '../../_components/SemBanco';
import { QuadroRolavel } from '../../_components/QuadroRolavel';
import { StatusArtigo } from '../../_components/StatusArtigo';
import { Recarregar } from '../../_components/Recarregar';
import { dataHoraBrasilia } from '@/lib/studio/datas';

export const metadata: Metadata = { title: 'CMS editorial' };
export const dynamic = 'force-dynamic';

const STATUSES = ['rascunho', 'em_checagem', 'bloqueado', 'aprovado', 'publicado'] as const;

export default async function CmsList({ searchParams }: { searchParams: Promise<{ status?: string; editoria?: string; q?: string }> }) {
  const { session } = await requireStudio(CMS_READ);
  const { status = '', editoria = '', q = '' } = await searchParams;
  const r = await api.materias.listar({ status, editoria, q });
  if (naoConfigurado(r)) {
    return (
      <>
        <h1>CMS editorial</h1>
        <SemBanco modulo="O CMS editorial" />
      </>
    );
  }
  const podeEditar = checkAccess(session, CMS_EDIT).ok;
  const podeRevisar = checkAccess(session, CMS_REVIEW).ok;
  // P2-04: o que espera ESTE papel (revisão e publicação), sem filtrar na mão
  const podePublicar = checkAccess(session, ['admin', 'editor_chefe']).ok;
  const contar = async (st: 'em_checagem' | 'aprovado') => {
    const x = await api.materias.listar({ status: st });
    return ehErro(x) ? null : x.body.total;
  };
  const [paraRevisar, paraPublicar] = await Promise.all([podeRevisar ? contar('em_checagem') : null, podePublicar ? contar('aprovado') : null]);
  // 400 = filtro recusado (a pessoa ajusta); qualquer outro erro é falha de leitura (a tela oferece tentar de novo).
  const filtroInvalido = ehErro(r) && r.status === 400;
  const falhaLeitura = ehErro(r) && r.status !== 400;
  const lista = ehErro(r) ? [] : r.body.data;
  const total = ehErro(r) ? 0 : r.body.total;
  return (
    <>
      <h1>CMS editorial</h1>
      <div className="st-actions" style={{ marginBottom: 14 }}>
        {podeEditar ? (
          <Link className="st-btn" href="/studio/cms/nova">
            Nova matéria
          </Link>
        ) : null}
        {podeRevisar || podeEditar ? (
          <Link className="st-btn sec" href="/studio/cms/checagem">
            Fila de checagem
          </Link>
        ) : null}
        <Link className="st-btn sec" href="/studio/cms/correcoes">
          Correções e direito de resposta
        </Link>
        {podeRevisar || podeEditar ? (
          <Link className="st-btn sec" href="/studio/cms/reavaliacao">
            Recuperação de barradas
          </Link>
        ) : null}
      </div>

      {paraRevisar !== null || paraPublicar !== null ? (
        <nav aria-label="Para mim" className="st-actions" style={{ marginBottom: 14 }} data-para-mim>
          {paraRevisar !== null ? (
            <Link className="st-btn sec" href="/studio/cms?status=em_checagem" data-para-mim-revisar={paraRevisar}>
              Para revisar ({paraRevisar})
            </Link>
          ) : null}
          {paraPublicar !== null ? (
            <Link className="st-btn sec" href="/studio/cms?status=aprovado" data-para-mim-publicar={paraPublicar}>
              Para publicar ({paraPublicar})
            </Link>
          ) : null}
        </nav>
      ) : null}

      <form className="st-filters" method="get" role="search" aria-label="Filtrar matérias">
        <div className="st-field">
          <label htmlFor="q">Buscar no título</label>
          <input id="q" name="q" type="search" defaultValue={q} />
        </div>
        <div className="st-field">
          <label htmlFor="status">Estado</label>
          <select id="status" name="status" defaultValue={status}>
            <option value="">Todos</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        <div className="st-field">
          <label htmlFor="editoria">Editoria</label>
          <select id="editoria" name="editoria" defaultValue={editoria}>
            <option value="">Todas</option>
            {EDITORIAS.map((e) => (
              <option key={e.slug} value={e.slug}>
                {e.nome}
              </option>
            ))}
          </select>
        </div>
        <button className="st-btn sec" type="submit">
          Filtrar
        </button>
      </form>

      {falhaLeitura ? (
        <div className="st-alert err" role="alert">
          Não foi possível carregar a fila editorial: {mensagemErro(r)}
          <Recarregar />
        </div>
      ) : filtroInvalido ? (
        <div className="st-alert err" role="alert">
          Filtro inválido: {mensagemErro(r)}
        </div>
      ) : lista.length === 0 ? (
        <EmptyState
          title={status || editoria || q ? 'Nenhuma matéria com esses filtros' : 'Nenhuma matéria ainda'}
          description={status || editoria || q ? 'Ajuste os filtros para ver outras matérias.' : 'A fila editorial está vazia. As matérias chegam pela Fábrica editorial ou são criadas aqui. Nada foi simulado.'}
          action={
            !status && !editoria && !q && podeEditar ? (
              <Link className="st-btn" href="/studio/cms/nova">
                Criar a primeira matéria
              </Link>
            ) : undefined
          }
        />
      ) : (
        <QuadroRolavel rotulo="Matérias">
<table className="st-table">
          <caption className="st-hint" style={{ textAlign: 'left' }}>
            {total} matéria(s)
          </caption>
          <thead>
            <tr>
              <th scope="col">Título</th>
              <th scope="col">Editoria</th>
              <th scope="col">Estado</th>
              <th scope="col">Versão</th>
              <th scope="col">Criada</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((a) => (
              <tr key={a.id}>
                <th scope="row" className="st-col-titulo">
                  <Link href={`/studio/cms/${a.id}`}>{a.titulo}</Link>
                </th>
                <td data-label="Editoria">{EDITORIAS.find((e) => e.slug === a.editoria)?.nome ?? a.editoria}</td>
                <td data-label="Estado">
                  <StatusArtigo status={a.status as keyof typeof STATUS_LABEL} />
                </td>
                <td data-label="Versão">v{a.versao}</td>
                <td data-label="Criada">{dataHoraBrasilia(a.criadoEm)}</td>
              </tr>
            ))}
          </tbody>
        </table>
</QuadroRolavel>
      )}
      <p className="st-hint">Publicação no portal: pela rota oficial, com recibo válido da versão e a publicação no portal ligada nesta fase, para quem tem permissão de publicar (editor-chefe, admin). Quem aprova e quem publica podem ser a mesma pessoa.</p>
    </>
  );
}
