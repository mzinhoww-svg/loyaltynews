import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { BotaoLink, Breadcrumb, Indicador, LinhaDeIndicadores, Painel, Selo, SeloExemplo, SeloLogo, StatusCampanha } from '@ln/ui';
import { AvisosFlutuantes } from '@ln/ui';
import { contaLigada } from '../../_lib/conta-ln';
import { CriarAlerta } from '../../conta/_components/AcoesConta';
import { jsonLdString } from '../../_lib/jsonld';
import { breadcrumbLd } from '../../_lib/seo';
import { compartilhar, ogDaCampanha } from '../../_lib/og-dados';
import { campanhasNoIndice, nomesDoPar, tituloCampanha, tituloDoPar, tituloSeo } from '../../_lib/seo-textos';
import { descricaoSeo } from '../../_lib/corte-texto';
import { SITE_URL } from '../../_lib/site';
import { campanhasDeExemplo, lerDetalheCampanha, lerListaCampanhas } from '../../_lib/campanhas-ln';
import { outrasCampanhas } from '../../_lib/outras-campanhas';
import { Abertura } from '../../_components/secao/Secao';
import { EventosLn } from '../../programas/_components/EventosLn';
import { dataCurta } from '@/lib/ln/programas';
import { distanciaDaMedia } from '@/lib/ln/destaques';
import type { CampanhaPublica } from '@/lib/ln/campanhas';
import { HistoricoCampanhas, ListaCampanhas, Logos, PrevisaoCampanha, diaMes, logoDoPrograma, statusVisual, textoBonus, textoPeriodo, textoPrazo } from '../_components/Campanhas';
import { campanhasPublicasAtivas } from '@/lib/campanhas-publicas';
import { pairSlug } from '@ln/intelligence';
import type { ContextoCampanha } from '@/app/api/_lib/ln-campanhas';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const d = await lerDetalheCampanha((await params).slug);
  if (!d) return { title: 'Página não encontrada' };
  const c = d.campanha;
  const bonus = textoBonus(c);
  return {
    title: tituloSeo(tituloCampanha(c, (await lerListaCampanhas())?.campanhas ?? d.historico)),
    description: descricaoSeo(`${c.titulo}: ${bonus ? `bônus ${bonus}, ` : ''}${textoPeriodo(c)}. Condições, fonte e histórico desta combinação.`),
    alternates: { canonical: `/campanhas/${c.slug}` },
    ...compartilhar('campanha', c.slug, `/campanhas/${c.slug}`, ogDaCampanha(c, campanhasDeExemplo())),
    // Encerradas continuam indexáveis (o histórico tem valor de busca). Exemplos nunca.
    // LN_SEO_CAMPANHAS_REPETIDAS=noindex deixa só a encerrada mais recente de cada combinação (seo-textos).
    ...(campanhasDeExemplo() ? { robots: { index: false, follow: false } } : campanhasNoIndice([c, ...d.historico]).some((x) => x.slug === c.slug) ? {} : { robots: { index: false, follow: true } }),
  };
}

export default async function CampanhaPage({ params }: Props) {
  const d = await lerDetalheCampanha((await params).slug);
  if (!d) notFound();
  const c = d.campanha;
  const outras = outrasCampanhas(c, (await lerListaCampanhas())?.campanhas ?? [], new Set(d.historico.map((h) => h.slug)));
  const exemplo = campanhasDeExemplo();
  // página do par (todas as campanhas da mesma transferência), quando o Market Data está no ar
  const par = !exemplo && c.tipo === 'transfer_bonus' && c.destino && campanhasPublicasAtivas() ? pairSlug(c.chave) : null;
  const bonus = textoBonus(c);
  const programa = (p: CampanhaProg) => (p ? <span className="lnk-linha" style={{ gap: 8, alignItems: 'center', flexWrap: 'nowrap' }}><SeloLogo nome={p.nome} src={logoDoPrograma(p)} />{p.slug ? <Link href={`/programas/${p.slug}`}>{p.nome}</Link> : p.nome}</span> : null);
  const ld = [
    breadcrumbLd([{ nome: 'Início', path: '/' }, { nome: 'Campanhas', path: '/campanhas' }, { nome: c.titulo }]),
    {
      '@context': 'https://schema.org', '@type': 'WebPage', name: c.titulo, url: `${SITE_URL}/campanhas/${c.slug}`, dateModified: c.verificadaEm ?? c.vistaEm,
      about: [c.origem, c.destino].filter(Boolean).map((p) => ({ '@type': 'Organization', name: p!.nome, ...(p!.slug ? { url: `${SITE_URL}/programas/${p!.slug}` } : {}) })),
    },
  ];
  return (
    <div data-estilo="ln">
      {exemplo ? null : <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(ld) }} />}
      <EventosLn evento="campanha_aberta" props={{ campaign_slug: c.slug, status: c.status, tipo: c.tipo, patrocinado: Boolean(c.patrocinador) }} />
      <Breadcrumb linkAs={Link} items={[{ label: 'Início', href: '/' }, { label: 'Campanhas', href: '/campanhas' }, { label: c.titulo }]} />
      <div className="lnk-tela dd-tela">
        <header className="sec-topo dd-topo">
          <div className="pt-pagehead">
            <p className="dd-tipo">{c.tipoRotulo}{c.relampago ? ' · relâmpago' : ''}</p>
            <div className="dd-titulo">
              <Logos c={c} />
              <h1>{c.titulo}</h1>
            </div>
          </div>
          <div className="sec-topo__lado">
            <StatusCampanha status={statusVisual(c.status)} />
            {c.patrocinador ? <Selo tipo="patrocinado" /> : null}
            {exemplo ? <SeloExemplo /> : null}
            {contaLigada() ? (
              <AvisosFlutuantes>
                <CriarAlerta programa={c.destino?.slug ?? c.origem?.slug ?? null} nomePrograma={c.destino?.slug ? c.destino.nome : c.origem?.slug ? c.origem.nome : null} tipo={c.tipo} />
              </AvisosFlutuantes>
            ) : null}
          </div>
        </header>

        <Abertura resposta={respostaDaCampanha(c, d.contexto)}>{d.contexto ? <NumerosDoContexto x={d.contexto} /> : null}</Abertura>

        <div className="dd-duas is-iguais is-campanha">
          <Painel titulo="A campanha" id="dados">
            <dl className="lnk-dados">
              {bonus ? <div><dt>Bônus</dt><dd>{bonus}</dd></div> : null}
              <div><dt>Período</dt><dd>{textoPeriodo(c)}</dd></div>
              {c.origem ? <div><dt>Origem</dt><dd>{programa(c.origem)}</dd></div> : null}
              {c.destino ? <div><dt>Destino</dt><dd>{programa(c.destino)}</dd></div> : null}
              {c.todosOsParceiros ? <div><dt>Parceiros</dt><dd>Vale para todos os parceiros</dd></div> : null}
              {c.segmentos.length ? <div><dt>Para quem</dt><dd>{c.segmentos.join(', ')}</dd></div> : null}
            </dl>
            <div className="lnk-pilha" style={{ gap: 12 }}>
              <section className="lnk-secao" aria-labelledby="t-condicoes">
                <h3 id="t-condicoes">Condições</h3>
                {c.condicoes ? <p style={{ margin: 0, whiteSpace: 'pre-line' }}>{c.condicoes}</p> : (
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {bonus && c.tipo === 'transfer_bonus' ? <li>{`"${bonus}" é o teto da campanha: o percentual de cada pessoa sai das faixas do regulamento (clube, categoria ou cartão).`}</li> : null}
                    {c.fim ? <li>Vale até {dataCurta(c.fim)}, pelo que a fonte informou.</li> : <li>A fonte não informou a data de fim: confira no regulamento antes de transferir.</li>}
                    {c.todosOsParceiros ? <li>Vale para todos os parceiros do programa.</li> : null}
                    <li>Regras completas (mínimo, limite e quem participa) estão no regulamento do programa, pelo link da fonte abaixo.</li>
                  </ul>
                )}
              </section>
              <section className="lnk-secao" aria-labelledby="t-como">
                <h3 id="t-como">Como participar</h3>
                <div className="lnk-linha" style={{ gap: 8 }}>
                  {c.comoParticipar ? <BotaoLink href={c.comoParticipar} variante="acao" icone="external-link">Página oficial da campanha</BotaoLink> : null}
                  <BotaoLink href={c.fonte.url} variante="quieto" icone="link-2">Fonte</BotaoLink>
                </div>
              </section>
              <p className="lnk-ajuda" style={{ margin: 0 }}>
                {c.verificadaEm ? `Verificada pela redação em ${dataCurta(c.verificadaEm)}.` : `Vista na fonte em ${dataCurta(c.vistaEm)}.`}
                {c.fonte.confirmadaPeloPrograma ? ' Confirmada pelo programa.' : ''}
              </p>
            </div>
          </Painel>

          <Painel titulo="Previsão desta combinação" id="previsao">
            {d.previsao.existe ? <PrevisaoCampanha p={d.previsao} chave={c.slug} /> : (
              <p className="lnk-ajuda" style={{ margin: 0 }}>
                {c.status !== 'encerrada' ? 'Sem previsão enquanto esta campanha estiver no ar ou anunciada.' : 'Ainda não há campanhas suficientes desta combinação para estimar a próxima (são precisas 3 ou mais).'}
              </p>
            )}
          </Painel>

          {d.contexto ? <Contexto x={d.contexto} bonus={c.bonus} /> : null}

          <Painel titulo="Histórico desta combinação" id="historico">
            {d.historico.length ? <HistoricoCampanhas campanhas={d.historico} /> : <p className="lnk-ajuda" style={{ margin: 0 }}>É a primeira campanha desta combinação na base.</p>}
          </Painel>
        </div>
        {outras.length ? (
          <Painel titulo="Outras campanhas" id="outras">
            <ListaCampanhas campanhas={outras} compacto mista />
          </Painel>
        ) : null}
        <p className="dd-links">
          {par ? <Link href={`/indicadores/transferencias/${par}`}>{tituloDoPar(nomesDoPar({ chave: c.chave, rotulo: `${c.origem?.nome ?? ''} → ${c.destino?.nome ?? ''}` }))}</Link> : null}
          <Link href="/campanhas">Ver todas as campanhas</Link>
        </p>
      </div>
    </div>
  );
}

type CampanhaProg = { id: string; nome: string; slug: string | null } | null;

const pctTxt = (v: number | null) => (v === null ? null : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`);
const POSICAO = { acima: 'acima da média', na_media: 'na média', abaixo: 'abaixo da média' } as const;
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const mesAno = (iso: string) => { const d = new Date(Date.parse(iso) - 3 * 3_600_000); return `${MESES[d.getUTCMonth()]}/${d.getUTCFullYear()}`; };

const maiuscula = (t: string) => t[0]!.toUpperCase() + t.slice(1);

/** A resposta da página: o bônus ou, sem percentual, a data que mais importa (fim conhecido ou início). */
function respostaDaCampanha(c: CampanhaPublica, x: ContextoCampanha | null | undefined) {
  const prazo = textoPrazo(c);
  if (c.bonus !== null) {
    const media = x?.media12m != null ? distanciaDaMedia(c.bonus, x.media12m) : null;
    return { rotulo: c.status === 'encerrada' ? 'Bônus desta campanha, já encerrada' : 'Bônus desta campanha', antes: 'até', numero: pctTxt(c.bonus), titulo: maiuscula(prazo), apoio: [textoPeriodo(c), media ? `${media} de 12 meses` : null].filter(Boolean).join(', ') };
  }
  const usaFim = Boolean(c.fim) && c.status !== 'proxima';
  const rotulo = usaFim ? (c.status === 'encerrada' ? 'Terminou em' : 'Termina em') : c.status === 'proxima' ? 'Começa em' : 'Começou em';
  return { rotulo, numero: diaMes(usaFim ? c.fim! : c.inicio), titulo: maiuscula(prazo), apoio: textoPeriodo(c) };
}

function NumerosDoContexto({ x }: { x: ContextoCampanha }) {
  const desde = mesAno(x.desde);
  const nada = <span className="dd-txt">Sem percentual</span>;
  return (
    <LinhaDeIndicadores rotulo="Contexto da combinação">
      <Indicador rotulo={`Campanhas desde ${desde}`} valor={String(x.total)} />
      <Indicador rotulo="Média em 12 meses" valor={pctTxt(x.media12m) ?? nada} />
      <Indicador rotulo={`Média desde ${desde}`} valor={pctTxt(x.mediaTotal) ?? nada} />
      <Indicador rotulo={`Maior desde ${desde}`} valor={pctTxt(x.maiorTotal) ?? nada} />
    </LinhaDeIndicadores>
  );
}

/** Contexto desde 2022: quantas vezes a combinação apareceu, bônus médio e maior, posição deste bônus e as campanhas anteriores. */
function Contexto({ x, bonus }: { x: ContextoCampanha; bonus: number | null }) {
  const ultima = x.anteriores[0];
  return (
    <Painel titulo={`Contexto desde ${mesAno(x.desde)}`} id="contexto">
      <div className="lnk-pilha" style={{ gap: 12 }}>
        <p style={{ margin: 0 }}>
          {bonus !== null && x.posicao && x.media12m !== null ? <>Este bônus de <strong>{pctTxt(bonus)}</strong> está <strong>{POSICAO[x.posicao]}</strong> dos últimos 12 meses ({pctTxt(x.media12m)}, {x.n12m} {x.n12m === 1 ? 'campanha' : 'campanhas'}). </> : null}
          {ultima ? <>A campanha anterior começou em {dataCurta(ultima.inicio)}{ultima.bonus !== null ? <> com {pctTxt(ultima.bonus)}</> : null}{ultima.todosOsParceiros ? ' (todos os parceiros)' : ''}.</> : 'É a primeira campanha desta combinação desde 2022.'}
        </p>
        {x.anteriores.length ? (
          <div className="lnk-tabela-rolagem" tabIndex={0} role="region" aria-label="Campanhas anteriores desta combinação">
            <table className="lnk-tabela">
              <thead><tr><th scope="col">Início</th><th scope="col">Fim</th><th scope="col">Bônus</th><th scope="col">Fonte</th></tr></thead>
              <tbody>
                {x.anteriores.map((a) => (
                  <tr key={`${a.inicio}${a.link}`}>
                    <td>{dataCurta(a.inicio)}</td>
                    <td className={a.fim ? undefined : 'is-vazio'}>{a.fim ? dataCurta(a.fim) : 'Não informado'}</td>
                    <td><strong>{pctTxt(a.bonus) ?? 'Não informado'}</strong>{a.todosOsParceiros ? <small>todos os parceiros</small> : null}</td>
                    <td><a href={a.link} target="_blank" rel="noopener noreferrer">Abrir</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        <p className="lnk-ajuda" style={{ margin: 0 }}>Base LN: campanhas lidas desde jan/2022 em Passageiro de Primeira, Pontos pra Voar e Mestre das Milhas, mais o radar ao vivo. <Link href="/campanhas/pro">Ver no Campanhas Pro</Link>.</p>
      </div>
    </Painel>
  );
}
