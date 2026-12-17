import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { BotaoLink, Breadcrumb, Painel, Selo, SeloExemplo, StatusCampanha } from '@ln/ui';
import { AvisosFlutuantes } from '@ln/ui';
import { contaLigada } from '../../_lib/conta-ln';
import { CriarAlerta } from '../../conta/_components/AcoesConta';
import { jsonLdString } from '../../_lib/jsonld';
import { breadcrumbLd } from '../../_lib/seo';
import { SITE_URL } from '../../_lib/site';
import { campanhasDeExemplo, lerDetalheCampanha } from '../../_lib/campanhas-ln';
import { EventosLn } from '../../programas/_components/EventosLn';
import { dataCurta } from '@/lib/ln/programas';
import { ListaCampanhas, PrevisaoCampanha, statusVisual, textoBonus, textoPeriodo, textoPrazo } from '../_components/Campanhas';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const d = await lerDetalheCampanha((await params).slug);
  if (!d) return { title: 'Página não encontrada' };
  const c = d.campanha;
  const bonus = textoBonus(c);
  return {
    title: c.titulo,
    description: `${bonus ? `Bônus ${bonus}, ` : ''}${textoPeriodo(c)}. Condições, fonte oficial e histórico desta campanha.`,
    alternates: { canonical: `/campanhas/${c.slug}` },
    // Encerradas continuam indexáveis (o histórico tem valor de busca). Exemplos nunca.
    ...(campanhasDeExemplo() ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function CampanhaPage({ params }: Props) {
  const d = await lerDetalheCampanha((await params).slug);
  if (!d) notFound();
  const c = d.campanha;
  const exemplo = campanhasDeExemplo();
  const bonus = textoBonus(c);
  const programa = (p: CampanhaProg) => (p ? (p.slug ? <Link href={`/programas/${p.slug}`}>{p.nome}</Link> : p.nome) : null);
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
      <div className="lnk-tela">
        <header className="lnk-pilha" style={{ gap: 10 }}>
          <p className="lnk-ajuda" style={{ margin: 0, fontWeight: 600 }}>{c.tipoRotulo}{c.relampago ? ' · relâmpago' : ''}</p>
          <h1 style={{ margin: 0 }}>{c.titulo}</h1>
          <div className="lnk-linha" style={{ gap: 8, alignItems: 'center' }}>
            <StatusCampanha status={statusVisual(c.status)} />
            <span>{textoPrazo(c)}</span>
            {c.patrocinador ? <Selo tipo="patrocinado" /> : null}
            {exemplo ? <SeloExemplo /> : null}
          </div>
          {contaLigada() ? (
            <AvisosFlutuantes>
              <div className="lnk-linha" style={{ gap: 8 }}>
                <CriarAlerta programa={c.destino?.slug ?? c.origem?.slug ?? null} nomePrograma={c.destino?.slug ? c.destino.nome : c.origem?.slug ? c.origem.nome : null} tipo={c.tipo} />
              </div>
            </AvisosFlutuantes>
          ) : null}
        </header>

        <div className="lnk-grade-2">
          <Painel titulo="A campanha" id="dados">
            <dl className="lnk-dados">
              {bonus ? <div><dt>Bônus</dt><dd className="num">{bonus}</dd></div> : null}
              <div><dt>Período</dt><dd>{textoPeriodo(c)}</dd></div>
              {c.origem ? <div><dt>Origem</dt><dd>{programa(c.origem)}</dd></div> : null}
              {c.destino ? <div><dt>Destino</dt><dd>{programa(c.destino)}</dd></div> : null}
              {c.todosOsParceiros ? <div><dt>Parceiros</dt><dd>Vale para todos os parceiros</dd></div> : null}
              {c.segmentos.length ? <div><dt>Para quem</dt><dd>{c.segmentos.join(', ')}</dd></div> : null}
            </dl>
            <div className="lnk-pilha" style={{ gap: 12 }}>
              <section className="lnk-secao" aria-labelledby="t-condicoes">
                <h3 id="t-condicoes">Condições</h3>
                {c.condicoes ? <p style={{ margin: 0, whiteSpace: 'pre-line' }}>{c.condicoes}</p> : <p className="lnk-ajuda" style={{ margin: 0 }}>Consulte as condições completas na fonte oficial.</p>}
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

          <Painel titulo="Previsão desta combinação" id="previsao" icone="trending-up">
            {d.previsao.existe ? <PrevisaoCampanha p={d.previsao} /> : (
              <p className="lnk-ajuda" style={{ margin: 0 }}>
                {c.status !== 'encerrada' ? 'Sem previsão enquanto esta campanha estiver no ar ou anunciada.' : 'Ainda não há campanhas suficientes desta combinação para estimar a próxima (são precisas 3 ou mais).'}
              </p>
            )}
          </Painel>
        </div>

        <Painel titulo="Histórico desta combinação" id="historico">
          {d.historico.length ? <ListaCampanhas campanhas={d.historico} compacto /> : <p className="lnk-ajuda" style={{ margin: 0 }}>É a primeira campanha desta combinação na base.</p>}
        </Painel>
        <p><Link href="/campanhas">Ver todas as campanhas</Link></p>
      </div>
    </div>
  );
}

type CampanhaProg = { id: string; nome: string; slug: string | null } | null;
