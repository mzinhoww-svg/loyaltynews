import type { Metadata } from 'next';
import Link from 'next/link';
import { EmptyState } from '@ln/ui';
import { EDITORIAS } from '@ln/contracts';
import { checkAccess } from '@/lib/studio/modules';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { CMS_READ } from '@/lib/studio/cms/roles';
import { dataHoraBrasilia } from '@/lib/studio/datas';
import { requireStudio } from '../../../_lib/guard';
import { Flash } from '../../../_components/Flash';
import { QuadroRolavel } from '../../../_components/QuadroRolavel';
import { Recarregar } from '../../../_components/Recarregar';
import { SemBanco } from '../../../_components/SemBanco';
import { Seta } from '../../../_components/Seta';
import { decidirReavaliacaoAction, subirPlanilhaReavaliacaoAction } from './actions';

export const metadata: Metadata = { title: 'Recuperação de barradas' };
export const dynamic = 'force-dynamic';

const FAIXAS = [
  { v: 'alta', r: 'Alta (85+)' }, { v: 'relevante', r: 'Relevante (70–84)' }, { v: 'monitoramento', r: 'Monitoramento (40–69)' }, { v: 'descarte', r: 'Descarte (0–39)' },
] as const;
const PROPOSTAS = [
  { v: 'reentrada', r: 'Voltar à Fábrica' }, { v: 'revisao', r: 'Revisão humana' }, { v: 'monitorar', r: 'Monitorar' }, { v: 'descartar', r: 'Descartar' },
] as const;
const MOTIVOS: Record<string, string> = {
  antiga: 'Antiga (mais de 7 dias)', fora_do_tema: 'Fora do tema', sem_ancora: 'Blog sem fonte oficial', triagem_recusou: 'Recusada na triagem',
  duplicata: 'Duplicata', falha_tecnica: 'Falha técnica', outro: 'Outro',
};
const DECISOES: Record<string, string> = {
  pendente: 'Pendente', aprovar: 'Aprovada', recusar: 'Recusada', monitorar: 'Monitorar', reentrou: 'Voltou à Fábrica', reentrada_falhou: 'Reentrada falhou',
};
const nomeEditoria = (s: string) => EDITORIAS.find((e) => e.slug === s)?.nome ?? s;
const POR_PAGINA = 50;

type Busca = { faixa?: string; proposta?: string; editoria?: string; motivo?: string; fonte?: string; decisao?: string; q?: string; pagina?: string; tipo?: string; aviso?: string };

export default async function ReavaliacaoPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const { session } = await requireStudio(CMS_READ);
  const sp = await searchParams;
  const pagina = Math.max(1, Math.floor(Number(sp.pagina)) || 1);
  const filtros = { faixa: sp.faixa, proposta: sp.proposta, editoria: sp.editoria, motivo: sp.motivo, fonte: sp.fonte, decisao: sp.decisao ?? 'pendente', q: sp.q };
  const limpos = Object.fromEntries(Object.entries(filtros).filter(([, v]) => v)) as Record<string, string>;
  const r = await api.editorial.reavaliacao({ ...limpos, limit: String(POR_PAGINA), offset: String((pagina - 1) * POR_PAGINA) });
  if (naoConfigurado(r)) {
    return (
      <>
        <h1>Recuperação de barradas</h1>
        <SemBanco modulo="A reavaliação das matérias barradas" />
      </>
    );
  }
  const podeDecidir = checkAccess(session, ['admin', 'editor_chefe', 'revisor']).ok;
  const link = (extra: Record<string, string | undefined>) => {
    const q = new URLSearchParams(Object.entries({ ...limpos, ...extra }).filter(([, v]) => v) as Array<[string, string]>).toString();
    return `/studio/cms/reavaliacao${q ? `?${q}` : ''}`;
  };
  const volta = `?${new URLSearchParams({ ...limpos, ...(pagina > 1 ? { pagina: String(pagina) } : {}) }).toString()}`;
  return (
    <>
      <p>
        <Link href="/studio/cms"><Seta direcao="esquerda" /> CMS editorial</Link>
      </p>
      <h1>Recuperação de barradas</h1>
      <p>
        Toda matéria que a Fábrica barrou (antiga, fora do tema, blog sem fonte oficial, recusada na triagem) recebe aqui uma <strong>nota de 0 a 100</strong>, calculada
        sem modelo e com a justificativa de cada critério: fidelidade 30, editorias 20, impacto 20, novidade 15, Brasil 10 e fonte 5. O registro original não muda.
        Aprovar <strong>não publica</strong>: a matéria volta à Fábrica, que refaz a triagem, a checagem e a revisão, dentro do teto do dia.
      </p>
      <Flash tipo={sp.tipo} aviso={sp.aviso} />

      <section className="st-card" aria-label="Planilha de validação" data-planilha style={{ marginBottom: 16 }}>
        <h2 style={{ marginTop: 0 }}>Planilha de validação</h2>
        <p>
          Baixe a lista inteira, com a coluna <strong>Sistema aprova?</strong> (sim, revisar ou não). Preencha a coluna <strong>Sua decisão</strong> com aprovar,
          recusar ou monitorar (também valem sim e não), salve como CSV e suba de volta. Linha em branco não muda nada.
        </p>
        <div className="st-actions">
          <a className="st-btn" href="/studio/cms/reavaliacao/planilha" download>Baixar planilha completa</a>
          <a className="st-btn sec" href={`/studio/cms/reavaliacao/planilha${volta}`} download>Baixar só o filtro atual</a>
        </div>
        {podeDecidir ? (
          <form action={subirPlanilhaReavaliacaoAction} className="st-actions" style={{ marginTop: 12 }} aria-label="Subir planilha preenchida">
            <input type="file" name="planilha" accept=".csv,text/csv" aria-label="Planilha preenchida (CSV)" />
            <button className="st-btn sec" type="submit">Aplicar minhas decisões</button>
          </form>
        ) : null}
      </section>

      {ehErro(r) ? (
        <EmptyState kind="error" headingLevel={2} title="Não foi possível carregar" description={mensagemErro(r)} action={<Recarregar />} />
      ) : (
        <Corpo r={r.body} filtros={filtros} link={link} volta={volta} pagina={pagina} podeDecidir={podeDecidir} />
      )}
    </>
  );
}

function Corpo({ r, filtros, link, volta, pagina, podeDecidir }: {
  r: import('@/lib/studio/rotas-api').RespostaReavaliacao; filtros: Record<string, string | undefined>; link: (e: Record<string, string | undefined>) => string;
  volta: string; pagina: number; podeDecidir: boolean;
}) {
  const ind = r.indicadores;
  const totalPaginas = Math.max(1, Math.ceil(r.total / POR_PAGINA));
  const recuperaveis = (ind.porFaixa['alta'] ?? 0) + (ind.porFaixa['relevante'] ?? 0);
  return (
    <>
      <h2>Indicadores</h2>
      {ind.total === 0 ? (
        <EmptyState headingLevel={3} title="Nada reavaliado ainda" description="O worker reavalia as barradas na subida e a cada 6 horas. Volte depois da próxima rodada." />
      ) : (
        <>
          <div className="st-grid" data-indicadores>
            <div className="st-card"><p className="st-hint">Barradas reavaliadas</p><p className="st-stat" data-total>{ind.total}</p><p className="st-hint">classificador {ind.versao}</p></div>
            <div className="st-card"><p className="st-hint">Recuperáveis (nota 60+)</p><p className="st-stat" data-recuperaveis>{recuperaveis}</p><p className="st-hint">{ind.porProposta['reentrada'] ?? 0} prontas para voltar à Fábrica</p></div>
            <div className="st-card"><p className="st-hint">Em monitoramento (40–69)</p><p className="st-stat">{ind.porFaixa['monitoramento'] ?? 0}</p><p className="st-hint">nunca publicam sozinhas</p></div>
            <div className="st-card"><p className="st-hint">Decisões</p><p className="st-stat">{ind.porDecisao['pendente'] ?? 0}</p><p className="st-hint">pendentes · {ind.porDecisao['aprovar'] ?? 0} aprovadas · {ind.porDecisao['reentrou'] ?? 0} já voltaram</p></div>
          </div>
          <div className="st-grid" style={{ marginTop: 14 }}>
            <Contagem titulo="Por faixa" dados={ind.porFaixa} rotulo={(k) => FAIXAS.find((f) => f.v === k)?.r ?? k} href={(k) => link({ faixa: k, pagina: undefined })} />
            <Contagem titulo="Por motivo original" dados={ind.porMotivo} rotulo={(k) => MOTIVOS[k] ?? k} href={(k) => link({ motivo: k, pagina: undefined })} />
            <Contagem titulo="Por editoria principal" dados={ind.porEditoria} rotulo={nomeEditoria} href={(k) => link({ editoria: k, pagina: undefined })} />
            <div className="st-card">
              <h3 style={{ marginTop: 0 }}>Fontes com mais recuperáveis</h3>
              <ul className="st-issues">
                {ind.porFonte.slice(0, 10).map((f) => (
                  <li key={f.sourceId}><Link href={link({ fonte: f.sourceId, pagina: undefined })}>{f.sourceId}</Link>: {f.recuperaveis} de {f.total}</li>
                ))}
              </ul>
            </div>
          </div>
        </>
      )}

      <h2 style={{ marginTop: 24 }}>Fila</h2>
      <form method="get" className="st-row" aria-label="Filtros da fila" style={{ alignItems: 'end', flexWrap: 'wrap' }}>
        <Seletor nome="decisao" rotulo="Decisão" valor={filtros['decisao']} opcoes={Object.entries(DECISOES).map(([v, r]) => ({ v, r }))} vazio="Todas" />
        <Seletor nome="faixa" rotulo="Faixa" valor={filtros['faixa']} opcoes={FAIXAS} vazio="Todas" />
        <Seletor nome="proposta" rotulo="Proposta" valor={filtros['proposta']} opcoes={PROPOSTAS} vazio="Todas" />
        <Seletor nome="editoria" rotulo="Editoria" valor={filtros['editoria']} opcoes={EDITORIAS.map((e) => ({ v: e.slug, r: e.nome }))} vazio="Todas" />
        <Seletor nome="motivo" rotulo="Motivo original" valor={filtros['motivo']} opcoes={Object.entries(MOTIVOS).map(([v, r]) => ({ v, r }))} vazio="Todos" />
        <div className="st-field">
          <label htmlFor="q">Título contém</label>
          <input id="q" name="q" type="search" defaultValue={filtros['q'] ?? ''} />
        </div>
        {filtros['fonte'] ? <input type="hidden" name="fonte" value={filtros['fonte']} /> : null}
        <button className="st-btn sec" type="submit">Filtrar</button>
      </form>

      {r.items.length === 0 ? (
        <EmptyState headingLevel={3} title="Nada com esses filtros" description="Troque a decisão para “Aprovada” ou limpe os filtros para ver o resto da fila." />
      ) : (
        <form action={decidirReavaliacaoAction} aria-label="Decidir em lote">
          <input type="hidden" name="volta" value={volta} />
          {podeDecidir ? (
            <div className="st-actions" style={{ margin: '12px 0' }} data-acoes-lote>
              <input name="motivo" type="text" placeholder="Motivo (opcional)" aria-label="Motivo da decisão" maxLength={500} />
              <button className="st-btn" type="submit" name="decisao" value="aprovar">Aprovar marcadas</button>
              <button className="st-btn sec" type="submit" name="decisao" value="monitorar">Monitorar</button>
              <button className="st-btn sec" type="submit" name="decisao" value="recusar">Recusar</button>
            </div>
          ) : (
            <p className="st-hint">Seu papel acompanha a fila; quem decide é o revisor, o editor-chefe e o admin.</p>
          )}
          <QuadroRolavel rotulo="Matérias reavaliadas">
            <table className="st-table" aria-label="Matérias reavaliadas">
              <caption className="st-hint" style={{ textAlign: 'left' }}>
                {r.total} matéria(s), da maior nota para a menor · página {pagina} de {totalPaginas}
              </caption>
              <thead>
                <tr>
                  {podeDecidir ? <th scope="col" aria-label="Marcar" /> : null}
                  <th scope="col">Nota</th>
                  <th scope="col">Matéria</th>
                  <th scope="col">Editorias</th>
                  <th scope="col">Por que foi barrada</th>
                  <th scope="col">Justificativa da nota</th>
                  <th scope="col">Decisão</th>
                </tr>
              </thead>
              <tbody>
                {r.items.map((i) => (
                  <tr key={i.articleId} data-reavaliacao={i.articleId} data-faixa={i.faixa}>
                    {podeDecidir ? (
                      <td><input type="checkbox" name="ids" value={i.articleId} aria-label={`Marcar ${i.titulo}`} /></td>
                    ) : null}
                    <td data-label="Nota">
                      <strong>{i.nota}</strong>
                      <div className="st-hint">{FAIXAS.find((f) => f.v === i.faixa)?.r ?? i.faixa}</div>
                    </td>
                    <th scope="row" className="st-col-titulo">
                      <a href={i.url} target="_blank" rel="noopener noreferrer">{i.titulo || i.url}</a>
                      <div className="st-hint">
                        {i.fonte} · {i.publicadoNaFonte ? dataHoraBrasilia(i.publicadoNaFonte) : 'sem data'} · {i.oportunidade.replace(/_/g, ' ')}
                        {i.provisoria ? ' · provisória (só trecho)' : ''}
                      </div>
                    </th>
                    <td data-label="Editorias">
                      {nomeEditoria(i.editoria)}
                      {i.secundarias.length ? <div className="st-hint">+ {i.secundarias.map(nomeEditoria).join(', ')}</div> : null}
                    </td>
                    <td data-label="Por que foi barrada">{MOTIVOS[i.motivoOriginal] ?? i.motivoOriginal}</td>
                    <td data-label="Justificativa da nota" className="st-hint" style={{ maxWidth: 420 }}>{i.justificativa}</td>
                    <td data-label="Decisão">
                      {DECISOES[i.decisao ?? 'pendente'] ?? i.decisao}
                      {i.decididoEm ? <div className="st-hint">{dataHoraBrasilia(i.decididoEm)} · {i.decididoPor}</div> : null}
                      <div className="st-hint">proposta: {PROPOSTAS.find((p) => p.v === i.proposta)?.r ?? i.proposta}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </QuadroRolavel>
        </form>
      )}
      {totalPaginas > 1 ? (
        <nav className="st-actions" aria-label="Páginas" style={{ marginTop: 12 }}>
          {pagina > 1 ? <Link className="st-btn sec" href={link({ pagina: String(pagina - 1) })}>Anterior</Link> : null}
          {pagina < totalPaginas ? <Link className="st-btn sec" href={link({ pagina: String(pagina + 1) })}>Próxima</Link> : null}
        </nav>
      ) : null}
    </>
  );
}

function Contagem({ titulo, dados, rotulo, href }: { titulo: string; dados: Record<string, number>; rotulo: (k: string) => string; href: (k: string) => string }) {
  const linhas = Object.entries(dados).sort((a, b) => b[1] - a[1]);
  return (
    <div className="st-card">
      <h3 style={{ marginTop: 0 }}>{titulo}</h3>
      <ul className="st-issues">
        {linhas.map(([k, n]) => (
          <li key={k}><Link href={href(k)}>{rotulo(k)}</Link>: {n}</li>
        ))}
      </ul>
    </div>
  );
}

function Seletor({ nome, rotulo, valor, opcoes, vazio }: { nome: string; rotulo: string; valor?: string; opcoes: ReadonlyArray<{ v: string; r: string }>; vazio?: string }) {
  return (
    <div className="st-field">
      <label htmlFor={`f-${nome}`}>{rotulo}</label>
      <select id={`f-${nome}`} name={nome} defaultValue={valor ?? ''}>
        {vazio ? <option value="">{vazio}</option> : null}
        {opcoes.map((o) => (
          <option key={o.v} value={o.v}>{o.r}</option>
        ))}
      </select>
    </div>
  );
}
