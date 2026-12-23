import type { Metadata } from 'next';
import Link from 'next/link';
import { api, type AuditoriaLinha } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { findModule } from '@/lib/studio/modules';
import { requireModule } from '../../_lib/guard';
import { SemBanco } from '../../_components/SemBanco';
import { QuadroRolavel } from '../../_components/QuadroRolavel';
import { Recarregar } from '../../_components/Recarregar';

export const metadata: Metadata = { title: 'Auditoria' };
export const dynamic = 'force-dynamic';

const LIMITES = ['50', '100', '200'];
/** Atalhos de filtro por área (prefixo da ação gravada na trilha). */
const AREAS: Array<[string, string]> = [
  ['', 'Todas'],
  ['materia.', 'Matérias'],
  ['article.', 'Publicação e correção'],
  ['site.', 'Site, home e SEO'],
  ['radar.', 'Radar'],
  ['orcamento.', 'Orçamento'],
  ['senha.', 'Acesso'],
];

const quando = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Quem fez, em palavras. Linhas antigas da Fábrica ficaram com papel "[valor inválido]" (a trilha não se edita): o ator basta. */
const PAPEIS: Record<string, string> = { admin: 'admin', editor_chefe: 'editor-chefe', editor: 'editor', revisor: 'revisor', comercial: 'comercial' };
function quem(a: AuditoriaLinha): { nome: string; papel: string | null } {
  if (a.actorId === 'servico:fabrica') return { nome: 'Fábrica (automático)', papel: null };
  if (!a.actorId) return { nome: 'Sistema', papel: null };
  return { nome: a.actorNome ?? a.actorId, papel: a.actorRole ? PAPEIS[a.actorRole] ?? a.actorRole : null };
}

export default async function AuditoriaPage({ searchParams }: { searchParams: Promise<{ limit?: string; area?: string; offset?: string }> }) {
  await requireModule(findModule('auditoria')!);
  const b = await searchParams;
  const n = LIMITES.includes(b.limit ?? '') ? b.limit! : '50';
  const area = AREAS.some(([k]) => k === b.area) ? b.area! : '';
  const offset = /^\d+$/.test(b.offset ?? '') ? b.offset! : '0';
  const r = await api.auditoria.listar({ limit: n, offset, ...(area ? { actionPrefix: area } : {}) });
  if (naoConfigurado(r)) {
    return (
      <>
        <h1>Auditoria</h1>
        <SemBanco modulo="A auditoria" />
      </>
    );
  }
  const itens: AuditoriaLinha[] = ehErro(r) ? [] : r.body.data;
  const total = ehErro(r) ? 0 : r.body.total;
  const proximo = Number(offset) + Number(n);
  const qs = (o: number) => `?${new URLSearchParams({ limit: n, ...(area ? { area } : {}), offset: String(o) }).toString()}`;
  return (
    <>
      <h1>Auditoria</h1>
      <p>Quem fez o quê no Studio e na Fábrica, do mais recente ao mais antigo. Cada consulta a esta tela também fica registrada.</p>
      <form className="st-filters" method="get" role="search" aria-label="Filtrar a trilha">
        <div className="st-field">
          <label htmlFor="area">Área</label>
          <select id="area" name="area" defaultValue={area}>
            {AREAS.map(([k, rotulo]) => (
              <option key={k || 'todas'} value={k}>
                {rotulo}
              </option>
            ))}
          </select>
        </div>
        <div className="st-field">
          <label htmlFor="limit">Registros</label>
          <select id="limit" name="limit" defaultValue={n}>
            {LIMITES.map((l) => (
              <option key={l} value={l}>
                últimos {l}
              </option>
            ))}
          </select>
        </div>
        <button className="st-btn sec" type="submit">
          Filtrar
        </button>
      </form>
      {ehErro(r) ? (
        <section className="st-card" role="alert">
          <p>Não foi possível carregar a trilha: {mensagemErro(r)}</p>
          <Recarregar />
        </section>
      ) : itens.length === 0 ? (
        <p className="st-hint">Nenhum registro para este filtro.</p>
      ) : (
        <>
          <QuadroRolavel rotulo="Trilha de auditoria">
          <table className="st-table">
            <caption className="st-hint" style={{ textAlign: 'left' }}>
              {total} registro(s) no total
            </caption>
            <thead>
              <tr>
                <th scope="col">Quando (horário de Brasília)</th>
                <th scope="col">Quem</th>
                <th scope="col">Ação</th>
                <th scope="col">Sobre</th>
              </tr>
            </thead>
            <tbody>
              {itens.map((a) => (
                <tr key={String(a.id)}>
                  <td>{quando(a.at)}</td>
                  <td>
                    {quem(a).nome}
                    {quem(a).papel ? <span className="st-hint"> ({quem(a).papel})</span> : null}
                  </td>
                  <td>{a.action}</td>
                  <td>
                    {a.resource}
                    {a.resourceId ? <span className="st-hint"> · {a.resourceId}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </QuadroRolavel>
          <p className="st-actions">
            {Number(offset) > 0 ? <Link className="st-btn sec" href={qs(Math.max(0, Number(offset) - Number(n)))}>Mais recentes</Link> : null}
            {proximo < total ? <Link className="st-btn sec" href={qs(proximo)}>Mais antigos</Link> : null}
          </p>
        </>
      )}
    </>
  );
}
