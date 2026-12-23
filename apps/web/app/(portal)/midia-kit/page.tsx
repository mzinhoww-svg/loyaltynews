import type { Metadata } from 'next';
import Link from 'next/link';
import { EDITORIAS } from '../_lib/editorias';
import { isUpcoming } from '../_lib/events';
import { formatDateTime } from '../_lib/format';
import { PositionMap } from '../_components/PositionMap';
import { ScrollRegion } from '../_components/ScrollRegion';
import { LinkEmail } from '../_components/Email';
import { MockTag } from '../_components/ui';
import { PaginaLd } from '../_components/PaginaLd';
import { formulariosAtivos } from '../../../lib/portal-formularios';
import { CONTATO_EMAIL } from '../_lib/contato';
import { PropostaForm } from '../_proposta/PropostaForm';
import { SalvarPdf } from '../_proposta/SalvarPdf';
import { PUBLIC_POSITIONS, apiCoverageCards, coverageCards, fetchMediaKit, portalApiBase, ressalvaPublica, type CoverageCard, type MediaKitFormat } from '../_lib/commercial-source';
import { getSource } from '../_lib/source';
import type { MetricValue } from '../_lib/types';
import './midia-kit.css';

// Dinâmica: a fonte api lê o mídia kit em runtime (fetch com revalidate de 5 min no cache de dados). Com revalidate na página o Next congelaria no build a cópia sem API ("Page changed from static to dynamic at runtime").
export const dynamic = 'force-dynamic';
/** Números de acesso (GA4, assinantes, seguidores) ocultos por decisão do dono em 22/12/2026. A coleta e a API seguem iguais; `true` traz a seção de volta. */
const MOSTRAR_AUDIENCIA: boolean = false;
/** Número da seção no título: sem a Audiência (02), as seguintes sobem uma posição. */
const secao = (n: number) => String(MOSTRAR_AUDIENCIA || n < 2 ? n : n - 1).padStart(2, '0');
const TITULO = 'Quem decide o futuro da fidelidade precisa estar bem informado.';
const ABERTURA = 'Conecte sua marca ao público que acompanha programas de fidelidade, bancos, varejo, companhias aéreas e tecnologia.';
export const metadata: Metadata = {
  title: 'Mídia kit — Anuncie',
  description: 'Mídia kit do Loyalty News: cobertura editorial, formatos publicitários, preços de referência e como pedir uma proposta.',
  alternates: { canonical: '/midia-kit' },
};

const STATE_LABEL = { ok: 'Atualizado', unavailable: 'Indisponível', stale: 'Desatualizado' } as const;
const STATUS_LABEL = { disponivel: 'Disponível', sob_consulta: 'Sob consulta', indisponivel: 'Indisponível' } as const;

function bySection(formats: MediaKitFormat[]): [string, MediaKitFormat[]][] {
  const m = new Map<string, MediaKitFormat[]>();
  for (const f of formats) m.set(f.section, [...(m.get(f.section) ?? []), f]);
  return [...m.entries()];
}

function Metric({ m }: { m: MetricValue }) {
  return (
    <div className="pt-metric">
      <small>{m.label}</small>
      <strong>{m.value ?? '—'}</strong>
      <small>
        {m.source}
        {m.window ? ` · ${m.window}` : ''}
        {m.collectedAt ? ` · coletado em ${formatDateTime(m.collectedAt)}` : ''}
      </small>
      {m.state !== 'ok' && <span className="pt-state">{STATE_LABEL[m.state]}</span>}
    </div>
  );
}

const FORMATS = [
  { name: 'Banner topo', size: '1280 × 150', where: 'Todas as páginas, acima do conteúdo; variante mobile' },
  { name: 'Retângulo sidebar', size: '336 × 280', where: 'Barra lateral, até 3 posições distintas' },
  { name: 'Banner entre seções', size: 'Faixa responsiva', where: 'Home, entre blocos de conteúdo' },
  { name: 'Banner dentro do artigo', size: 'Responsivo', where: 'Após parágrafo apropriado, sem quebrar citação' },
  { name: 'Banner rodapé', size: '1280 × 200', where: 'Acima do rodapé' },
  { name: 'Banner na agenda', size: 'Especificar por breakpoint', where: 'Página da agenda' },
  { name: 'Conteúdo patrocinado', size: 'Matéria rotulada', where: 'Sempre com rótulo ostensivo no card, na página, nas redes e na newsletter' },
];

/** Por que anunciar: só fatos de política e de produto já públicos; nenhum número de audiência. */
const MOTIVOS = [
  { t: 'Pauta só de fidelidade', d: 'Programas de pontos e milhas, bancos e cartões, varejo, aviação, hotelaria e tecnologia de relacionamento, todos os dias.' },
  { t: 'Sua marca ao lado da notícia', d: 'Banners, conteúdo de marca, newsletter, eventos e redes no mesmo plano, com uma proposta só.' },
  { t: 'Publicidade sempre rotulada', d: 'Conteúdo pago leva rótulo visível em todo canal. Posições de ranking editorial não são vendidas.' },
  { t: 'Números com origem', d: 'Toda métrica mostra fonte, período e data da coleta. Nada de número estimado ou inventado.' },
];
const PUBLICOS = ['Líderes de loyalty: estratégia e P&L', 'Bancos e fintechs: cartões, pagamentos e benefícios', 'Varejo e travel: retenção e relacionamento', 'Tecnologia e CRM: dados, plataformas e inovação'];
const PASSOS = [
  { t: 'Conte o objetivo', d: 'Diga o que quer divulgar, o público e o período. Pode ser pelo formulário ou por e-mail.' },
  { t: 'Receba a proposta', d: 'Formatos, preços e disponibilidade confirmados por escrito, antes de qualquer compromisso.' },
  { t: 'Aprove o criativo', d: 'Peças e textos passam por revisão e pela sua aprovação antes de entrar no ar.' },
  { t: 'Acompanhe a entrega', d: 'Veiculação nas posições contratadas, com relatório ao fim do período.' },
];

/** Provas do topo: só números reais coletados (nunca demonstração) e a contagem de formatos do catálogo. */
function provas(cards: CoverageCard[], formatos: number): { n: string; l: string }[] {
  const real = (k: string) => cards.find((c) => c.key === k && c.value !== null && !c.mock && !c.stale)?.value ?? null;
  const out: { n: string; l: string }[] = [];
  const a = real('articles'); if (a) out.push({ n: a, l: 'matérias nos últimos 30 dias' });
  const e = real('events'); if (e) out.push({ n: e, l: 'eventos do setor na agenda' });
  const ed = real('editorias'); if (ed) out.push({ n: ed, l: 'editorias especializadas' });
  if (formatos > 0) out.push({ n: String(formatos), l: 'formatos para proposta' });
  return out;
}

export default async function MidiaKitPage() {
  const src = getSource();
  // Formulário de proposta: só aparece com a flag portalFormularios ligada (ADR-022: por ambiente e por decisão registrada). Desligada: nada é coletado e o botão leva à página de contato.
  // Lido em execução a cada requisição (a página é force-dynamic): ligar a flag não exige refazer o build.
  const formulario = formulariosAtivos();
  // Em modo api, audiência e catálogo vêm da API comercial (origem, janela e data em cada número). Falha => estado vazio honesto.
  const kit = src.kind === 'api' ? await fetchMediaKit(portalApiBase()) : null;
  const [audience, latest, events] = await Promise.all([kit ? Promise.resolve(kit.audience) : src.getAudience(), src.getLatest({ pageSize: 1 }), src.listEvents()]);
  const upcoming = events.items.filter((e) => e.status === 'validado' && isUpcoming(e, new Date())).length;
  // "usuários agora" de horas atrás não é tempo real: número desatualizado fica fora da página de vendas
  const agora = audience.realtime.filter((m) => m.state !== 'stale');
  const stamps = [...agora, ...audience.historical].map((m) => m.collectedAt).filter(Boolean) as string[];
  const last = stamps.sort().at(-1);
  // Em modo api a cobertura vem SÓ da coleta da API comercial (origem, janela, data); a contagem ao vivo da listagem não entra: em staging
  // ela inclui o seed de demonstração e métrica comercial só conta conteúdo real.
  const cards = src.kind === 'api' ? apiCoverageCards(kit, EDITORIAS.length) : coverageCards({ kind: src.kind, articles: latest.total, events: upcoming, editorias: EDITORIAS.length });
  const destaques = provas(cards, kit?.formats.length ?? 0);
  const coletaCobertura = cards.map((c) => c.checkedAt).filter(Boolean).sort().at(-1);
  const pacotes = kit?.packages ?? [];
  const contato = formulario ? '#proposta' : '/contato';

  return (
    <>
      <PaginaLd nome={TITULO} descricao={ABERTURA} path="/midia-kit" />
      <section className="pt-hero-band pt-hero-band--mk" aria-labelledby="mk-h">
        <p className="pt-kicker pt-kicker--signal">Mídia kit · Proposta comercial</p>
        <h1 id="mk-h">{TITULO}</h1>
        <p>{ABERTURA}</p>
        <p className="pt-no-print pt-botoes">
          {formulario ? (
            <a href="#proposta" className="ln-btn ln-btn--primary" data-testid="mk-cta-primary">Solicitar proposta</a>
          ) : (
            <Link href="/contato" className="ln-btn ln-btn--primary" data-testid="mk-cta-primary">Solicitar proposta</Link>
          )}{' '}
          <a href="#precos" className="ln-btn ln-btn--ghost" data-testid="mk-cta-secondary">Ver formatos e preços ↓</a>{' '}
          <SalvarPdf />
        </p>
        {destaques.length > 0 && (
          <ul className="pt-mk-provas" data-testid="mk-provas" aria-label="O Loyalty News em números">
            {destaques.map((d) => (
              <li key={d.l}><strong>{d.n}</strong> <span>{d.l}</span></li>
            ))}
          </ul>
        )}
        <p className="pt-mk-nota">
          {coletaCobertura ? `Números do CMS, coletados em ${formatDateTime(coletaCobertura)}. ` : ''}
          {MOSTRAR_AUDIENCIA ? 'Dados de audiência só aparecem quando medidos, com origem, período e data de coleta. ' : ''}
          Sem métricas inventadas.
        </p>
      </section>

      <nav aria-label="Seções do mídia kit" className="pt-chips pt-no-print pt-mk-nav">
        <a className="pt-chip" href="#cobertura">Sobre</a>
        <a className="pt-chip" href="#por-que">Por que anunciar</a>
        {MOSTRAR_AUDIENCIA && <a className="pt-chip" href="#audiencia">Audiência</a>}
        <a className="pt-chip" href="#formatos">Formatos</a>
        <a className="pt-chip" href="#precos">Preços</a>
        <a className="pt-chip" href="#contratar">Como contratar</a>
        {formulario && <a className="pt-chip" href="#proposta">Proposta</a>}
      </nav>

      <section id="cobertura" className="pt-section" aria-labelledby="mk-cob">
        <h2 id="mk-cob">01 · Cobertura</h2>
        {/* Os números já abrem a página; aqui fica a procedência de cada um. Sem números no topo, o bloco nasce aberto. */}
        <details className="pt-fold pt-mk-origem" open={destaques.length < 2}>
        <summary>De onde vêm estes números</summary>
        <div className="pt-metrics">
          {cards.map((c) => (
            <div className="pt-metric" key={c.key} data-testid={`coverage-${c.key}`} data-mock={c.mock ? 'true' : 'false'}>
              <small>{c.label}</small>
              <strong>
                {c.value ?? '—'}
                {c.mock && <> <MockTag /></>}
              </strong>
              <small>
                {c.origin}
                {c.window ? ` · ${c.window}` : ''}
                {c.checkedAt ? ` · coletado em ${formatDateTime(c.checkedAt)}` : ''}
                {c.stale ? ' · desatualizado' : ''}
                {c.value === null && c.key !== 'editorias' ? ' · sem dado real' : ''}
              </small>
            </div>
          ))}
        </div>
        </details>
        <ScrollRegion label="Editorias do portal e escopo">
          <table className="pt-table">
            <thead><tr><th>Editoria</th><th>Escopo</th></tr></thead>
            <tbody>
              {EDITORIAS.map((e) => (
                <tr key={e.slug}><td><Link href={`/editoria/${e.slug}`} className="pt-tap">{e.name}</Link></td><td>{e.description}</td></tr>
              ))}
            </tbody>
          </table>
        </ScrollRegion>
      </section>

      {MOSTRAR_AUDIENCIA && (
        <section id="audiencia" className="pt-section" aria-labelledby="mk-aud">
          <h2 id="mk-aud">02 · Audiência</h2>
          {!last && (
            <p className="pt-mk-aviso" data-testid="mk-aud-aviso">
              <strong>Medição em implantação.</strong> Publicamos audiência só depois de medida, com origem e período. Até lá, cada
              proposta traz o que podemos comprovar na data: publicações, agenda e posições disponíveis.
            </p>
          )}
          <div className="pt-audience" data-testid="audience-groups">
            {agora.length > 0 && (
              <div>
                <h3>Tempo real</h3>
                <div className="pt-metrics">{agora.map((m) => <Metric key={m.label} m={m} />)}</div>
              </div>
            )}
            <div>
              <h3>Histórico</h3>
              <div className="pt-metrics">{audience.historical.map((m) => <Metric key={m.label} m={m} />)}</div>
            </div>
          </div>
          <p className="pt-meta" data-testid="audience-stamp">
            {last ? `Última coleta: ${formatDateTime(last)}.` : 'Atualizado: — · Aguardando integração de medição (GA4). Nenhuma métrica é exibida antes disso.'}
          </p>
        </section>
      )}

      <section id="por-que" className="pt-section" aria-labelledby="mk-dec">
        <h2 id="mk-dec">{secao(3)} · Por que anunciar</h2>
        <ul className="pt-mk-motivos" data-testid="mk-motivos">
          {MOTIVOS.map((m) => (
            <li key={m.t} className="pt-mk-cartao"><h3>{m.t}</h3><p>{m.d}</p></li>
          ))}
        </ul>
        <h3 className="pt-mk-sub">Para quem escrevemos</h3>
        <ul className="pt-mk-publicos">
          {PUBLICOS.map((t) => <li key={t}>{t}</li>)}
        </ul>
        <p className="pt-meta">Perfis que o portal pretende alcançar. O perfil real da audiência será comprovado com dados medidos antes de ser afirmado.</p>
      </section>

      <section id="formatos" className="pt-section" aria-labelledby="mk-for">
        <h2 id="mk-for">{secao(4)} · Formatos e posições</h2>
        <PositionMap positions={kit?.positions.length ? kit.positions : PUBLIC_POSITIONS} />
        <ScrollRegion label="Formatos e posições: dimensão e onde aparece">
          <table className="pt-table">
            <thead><tr><th>Formato</th><th>Dimensão</th><th>Onde aparece</th></tr></thead>
            <tbody>
              {FORMATS.map((f) => <tr key={f.name}><td>{f.name}</td><td>{f.size}</td><td>{f.where}</td></tr>)}
            </tbody>
          </table>
        </ScrollRegion>
        <p className="pt-meta">Conteúdo publicitário é sempre rotulado. Posições de ranking editorial não são vendidas.</p>
      </section>

      <section id="precos" className="pt-section" aria-labelledby="mk-pre">
        <h2 id="mk-pre">{secao(5)} · Preços e disponibilidade</h2>
        <p>
          Preços de referência e disponibilidade de inventário são informados na proposta. Um formato só é vendido quando há capacidade operacional para entregá-lo.{' '}
          <Link href="/contato" style={{ textDecoration: 'underline', fontWeight: 700 }}>Fale com o comercial</Link>: <LinkEmail endereco={CONTATO_EMAIL} sublinhado testId="mk-email" />.
        </p>
        {pacotes.length > 0 && (
          <div data-testid="mk-pacotes">
            <h3 className="pt-mk-sub">Pacotes</h3>
            <ul className="pt-mk-pacotes">
              {pacotes.map((p) => (
                <li key={p.id} className="pt-mk-cartao pt-mk-pacote" data-testid="mk-pacote">
                  <h4>{p.name}</h4>
                  <p className="pt-mk-pacote__preco">{p.price ? <>{p.price}</> : 'Sob proposta'}</p>
                  <p className="pt-mk-pacote__itens">{p.deliverables.split(/\s*\+\s*/).map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join(' · ')}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
        {kit && kit.formats.length > 0 && (
          <div data-testid="mk-precos">
            <h3 className="pt-mk-sub">Tabela por formato</h3>
            <p className="pt-meta">{kit.disclaimer ?? 'Valores de referência por formato, ajustáveis; confirmados na proposta. Um formato só é vendido quando está disponível.'}</p>
            {/* P3-5 (revisão do staging 56e4cdc): a lista de preços passava de metade da página; cada categoria vira um <details> (a primeira aberta). */}
            {bySection(kit.formats).map(([section, rows], i) => (
              <details key={section} className="pt-fold" open={i === 0} data-testid="mk-preco-secao">
                <summary>
                  {section} <span className="pt-meta">({rows.length} {rows.length === 1 ? 'formato' : 'formatos'})</span>
                </summary>
                <ScrollRegion label={`Preços de referência: ${section}`}>
                  <table className="pt-table">
                    <caption className="pt-sr">{section}</caption>
                    <thead><tr><th>Formato</th><th>Referência</th><th>Escopo</th><th>Disponibilidade</th></tr></thead>
                    <tbody>
                      {rows.map((f) => (
                        <tr key={f.id}>
                          <td>{f.name}</td><td>{f.price}</td><td>{f.scope}</td>
                          <td>
                            {/* DP-54: formato liberado para proposta com o canal ainda desligado não é "Disponível" puro.
                                A ressalva vem da API (campo `ressalva`), não é escrita aqui. */}
                            {f.status === 'disponivel' && f.ressalva ? 'Disponível para proposta, com ressalva' : STATUS_LABEL[f.status]}
                            {f.ressalva && (
                              <span className="pt-meta" style={{ display: 'block' }} data-testid="mk-ressalva">{ressalvaPublica(f.ressalva)}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollRegion>
              </details>
            ))}
            {kit.integrityNote && <p className="pt-meta" role="note" data-testid="mk-integridade">{kit.integrityNote}</p>}
          </div>
        )}
      </section>

      <section id="contratar" className="pt-section" aria-labelledby="mk-con">
        <h2 id="mk-con">{secao(6)} · Como contratar</h2>
        <ol className="pt-mk-passos" data-testid="mk-passos">
          {PASSOS.map((p) => (
            <li key={p.t}><h3>{p.t}</h3><p>{p.d}</p></li>
          ))}
        </ol>
        <div className="pt-mk-fecho" data-testid="mk-fecho">
          <div>
            <h3>Vamos montar o seu plano?</h3>
            <p>Fale com o comercial pelo e-mail <LinkEmail endereco={CONTATO_EMAIL} sublinhado testId="mk-email-fecho" /> ou peça a proposta direto por aqui.</p>
          </div>
          <p className="pt-no-print">
            {formulario ? (
              <a href={contato} className="ln-btn ln-btn--primary" data-testid="mk-cta-fecho">Solicitar proposta</a>
            ) : (
              <Link href={contato} className="ln-btn ln-btn--primary" data-testid="mk-cta-fecho">Solicitar proposta</Link>
            )}
          </p>
        </div>
      </section>

      {formulario && (
        <section id="proposta" className="pt-section pt-no-print" aria-labelledby="mk-prop" data-testid="mk-proposta">
          <h2 id="mk-prop">{secao(7)} · Solicitar proposta</h2>
          <p>Conte quem é a empresa e o que você quer divulgar. O comercial responde com a proposta e a disponibilidade confirmada.</p>
          <PropostaForm />
        </section>
      )}
    </>
  );
}
