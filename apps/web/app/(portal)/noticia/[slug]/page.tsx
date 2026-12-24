import { theLoyalInscricaoAberta } from '@/lib/portal-formularios';
import { BlocoNewsletter, Breadcrumb } from '@ln/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { materiaQueFicou } from '@/lib/materias-unificadas';
import { Fragment, cache } from 'react';
import { Compartilhar } from '../../_components/Compartilhar';
import { ListaFontes } from '../../_components/ListaFontes';
import { ListaMaterias } from '../../_components/ListaMaterias';
import { MateriasVizinhas } from '../../_components/MateriasVizinhas';
import { NestaMateria, programasCitados } from '../../_components/NestaMateria';
import { TheLoyalForm } from '../../the-loyal/TheLoyalForm';
import { WithSidebar } from '../../_components/Sidebar';
import { ErrorState } from '../../_components/states';
import { comEmails } from '../../_components/Email';
import { AdSlot, ArticleGrid, MockTag, Section } from '../../_components/ui';
import { lerLinksDaMateria } from '../../_lib/acervo';
import { CONTENT_TYPE_LABEL, editoriaName } from '../../_lib/editorias';
import { formatDate } from '../../_lib/format';
import { linkTerms } from '../../_lib/site-config';
import { jsonLdString } from '../../_lib/jsonld';
import { autorLd, breadcrumbLd, ogImagemDaEditoria, ogImagemDaMateria, PUBLISHER_LD } from '../../_lib/seo';
import { regrasDeLink, regrasDoMercado } from '../../_lib/links-materia';
import { falaDeTransferencia, lugarDepoisDoParagrafo, paresDaMateria } from '../../_lib/pares-ligados';
import { lerCampanhas } from '../../_lib/campanhas';
import { BonusDaMateria } from '../../_components/BonusDaMateria';
import { GuiasDaMateria } from '../../_components/conteudo/Chamadas';
import { campanhasPublicasAtivas } from '@/lib/campanhas-publicas';
import { lerListaProgramas, programasDeExemplo } from '../../_lib/programas';
import { tituloSeo } from '../../_lib/seo-textos';
import { descricaoSeo, tituloCurtoMateria } from '../../_lib/corte-texto';
import { ofertaEncerradaEm } from '../../_lib/oferta-encerrada';
import { SITE_URL } from '../../_lib/site';
import { getSource } from '../../_lib/source';

const dataCurta = (iso: string): string => iso.split('-').reverse().join('/');

type Props = { params: Promise<{ slug: string }> };

// Dinâmica: a fonte api lê com cache 'no-store'; com revalidate o Next congelaria no build a cópia sem API ("Page changed from static to dynamic at runtime").
export const dynamic = 'force-dynamic';

/** Uma leitura por requisição (metadados e página compartilham o resultado). */
const loadArticle = cache((slug: string) => getSource().getArticle(slug));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { article: a, unavailable } = await loadArticle(slug);
  if (!a) return { title: unavailable ? 'Matéria indisponível' : 'Matéria não encontrada', robots: { index: false } };
  const url = `/noticia/${a.slug}`;
  const imagem = ogImagemDaMateria(a);
  return {
    title: tituloSeo(tituloCurtoMateria(a.title)),
    description: descricaoSeo(a.summary ?? '', a.subtitle ?? a.body[0]?.text),
    alternates: { canonical: url },
    // Conteúdo MOCK nunca deve ser indexado. Sem `robots` a matéria HERDA o do layout (index,follow + prévia grande em produção indexável; noindex fora):
    // `robots: undefined` sobrescrevia o do layout e a matéria ficava sem a meta.
    ...(a.mock ? { robots: { index: false, follow: false } } : {}),
    openGraph: {
      type: 'article',
      title: a.title,
      description: a.summary,
      url,
      publishedTime: a.publishedAt,
      modifiedTime: a.updatedAt,
      section: editoriaName(a.editoriaSlug),
      tags: a.tags.length ? a.tags : undefined,
      // Sem imagem própria, vale a imagem da editoria (placeholder até a UI/UX entregar os assets): nunca uma matéria sem og:image.
      images: [imagem],
    },
    twitter: { card: 'summary_large_image', title: a.title, description: a.summary, images: [imagem.url] },
  };
}

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params;
  const ficou = materiaQueFicou(slug);
  if (ficou) permanentRedirect(`/noticia/${ficou}`);
  const src = getSource();
  const { article: a, unavailable } = await loadArticle(slug);
  if (!a && unavailable) {
    // A API falhou: não é "matéria inexistente". Página de erro honesta (noindex nos metadados), sem 500 e sem detalhe técnico.
    return (
      <ErrorState title="Não conseguimos carregar esta matéria agora" retryHref={`/noticia/${encodeURIComponent(slug)}`}>
        A matéria não respondeu a tempo. Ela pode existir: tente novamente em instantes ou <Link href="/noticias">veja as últimas notícias</Link>.
      </ErrorState>
    );
  }
  if (!a) notFound();
  const textoCompleto = [a.title, a.subtitle ?? '', a.summary ?? '', ...a.body.map((b) => b.text)].join('\n');
  const [links, programas, site, citados] = await Promise.all([
    lerLinksDaMateria(a),
    programasDeExemplo() ? null : lerListaProgramas(),
    src.getSiteConfig(),
    programasCitados(textoCompleto),
  ]);
  // Links internos: os publicados no Studio e, depois deles, os programas da base citados na matéria. 1ª ocorrência de cada termo vira link (só em parágrafos; nunca em títulos ou citações).
  const paragrafos = a.body.filter((b) => b.type !== 'heading' && b.type !== 'quote').map((b) => b.text);
  const doStudio = site?.internalLinks ?? [];
  const mercadoAtivo = campanhasPublicasAtivas();
  const linkRules = [...regrasDeLink(paragrafos, programas?.programas ?? [], doStudio), ...(mercadoAtivo ? regrasDoMercado(paragrafos, doStudio) : [])];
  // Matéria sobre bônus de transferência: o histórico dos pares citados entra logo depois do 2º parágrafo.
  const pares = mercadoAtivo && !a.sponsored && falaDeTransferencia(paragrafos) ? paresDaMateria({ titulo: a.title, resumo: a.summary ?? '' }, (await lerCampanhas())?.pares ?? []) : [];
  const lugarDosPares = pares.length ? lugarDepoisDoParagrafo(a.body, 2) : -1;
  const linked = new Set<string>();

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: a.title,
    description: a.summary,
    datePublished: a.publishedAt,
    dateModified: a.updatedAt ?? a.publishedAt,
    articleSection: editoriaName(a.editoriaSlug),
    author: autorLd(a.authorLabel),
    publisher: PUBLISHER_LD,
    mainEntityOfPage: { '@type': 'WebPage', '@id': `${SITE_URL}/noticia/${a.slug}` },
    url: `${SITE_URL}/noticia/${a.slug}`,
    inLanguage: 'pt-BR',
    isAccessibleForFree: true, // todo o conteúdo é de leitura gratuita (patrocinado também: a marcação de paywall não se aplica)
    ...(a.tags.length ? { keywords: a.tags.join(', ') } : {}),
    // Rich results de matéria exigem imagem: a da matéria ou, sem ela, a da editoria.
    image: [new URL(a.image ? a.image.src : ogImagemDaEditoria(a.editoriaSlug).url, SITE_URL).toString()],
  };
  const loyalAberta = theLoyalInscricaoAberta();
  const encerrada = ofertaEncerradaEm(a);
  const crumbs = breadcrumbLd([{ nome: 'Início', path: '/' }, { nome: editoriaName(a.editoriaSlug), path: `/editoria/${a.editoriaSlug}` }, { nome: a.title }]);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(crumbs) }} />
      <AdSlot slot="topo" />
      <WithSidebar topo={citados.length ? <NestaMateria citados={citados} /> : undefined} semTheLoyal={loyalAberta}>
        <article className="pt-article">
          <Breadcrumb linkAs={Link} items={[{ label: 'Início', href: '/' }, { label: editoriaName(a.editoriaSlug), href: `/editoria/${a.editoriaSlug}` }, { label: a.title }]} />
          <div className="pt-kicker">
            {a.mock && <MockTag />}
            {CONTENT_TYPE_LABEL[a.contentType]}
            {a.sponsored && (
              <>
                {' '}
                <span className="pt-sponsored">Conteúdo patrocinado</span>
              </>
            )}
          </div>
          <h1>{a.title}</h1>
          {a.subtitle && <p className="pt-article-sub">{a.subtitle}</p>}
          <div className="pt-byline">
            <span>{a.authorLabel}</span>
            <span>
              Publicado em <time dateTime={a.publishedAt}>{formatDate(a.publishedAt)}</time>
            </span>
            {a.updatedAt && (
              <span>
                Atualizado em <time dateTime={a.updatedAt}>{formatDate(a.updatedAt)}</time>
              </span>
            )}
            <span>{a.readingMinutes} min de leitura</span>
          </div>
          <Compartilhar url={`${SITE_URL}/noticia/${a.slug}`} titulo={a.title} />
          {/* "Em resumo" logo abaixo do título (redesenho 16/12): quem só quer o essencial lê antes da imagem. */}
          {a.summary && (
            <aside className="pt-resumo" aria-labelledby="em-resumo">
              <h2 id="em-resumo">Em resumo</h2>
              <p>{a.summary}</p>
            </aside>
          )}
          {encerrada && (
            <aside className="pt-correction" role="note" data-testid="oferta-encerrada">
              <h2>Oferta encerrada</h2>
              <p>O prazo informado nesta matéria terminou em <time dateTime={encerrada}>{dataCurta(encerrada)}</time>. O texto fica no ar como registro.</p>
            </aside>
          )}
          {a.corrections.length > 0 && (
            <aside className="pt-correction" role="note" aria-labelledby="aviso-correcao" data-testid="correction-notice">
              <h2 id="aviso-correcao">Matéria corrigida</h2>
              {a.corrections.map((c) => (
                <p key={c.at + c.text}>
                  <time dateTime={c.at}>{formatDate(c.at)}</time>: {c.text}
                </p>
              ))}
              <p className="pt-meta">
                Veja a <Link href="/correcoes" style={{ textDecoration: 'underline' }}>política de correções</Link>.
              </p>
            </aside>
          )}
          {a.image && (
            <figure className="pt-figure" data-testid="article-image">
              <img src={a.image.src} alt={a.image.alt} width={1200} height={675} fetchPriority="high" />
              <figcaption>
                {a.image.label && (
                  <strong className="pt-img-label" data-testid="image-label">
                    {a.image.label}
                  </strong>
                )}
                {a.image.label ? ' · ' : ''}
                Crédito: {a.image.credit}
                {a.image.link && (
                  <>
                    {' · '}
                    <a href={a.image.link} rel="noopener noreferrer" target="_blank" style={{ textDecoration: 'underline' }}>fonte da imagem</a>
                  </>
                )}
              </figcaption>
            </figure>
          )}
          <div className="pt-body">
            {a.body.map((b, i) => (
              <Fragment key={i}>
                {b.type === 'heading' ? (
                  <h2>{b.text}</h2>
                ) : b.type === 'quote' ? (
                  <blockquote>
                    {comEmails(b.text)}
                    {b.attribution && <footer className="pt-meta">— {b.attribution}</footer>}
                  </blockquote>
                ) : (
                  <p>
                    {linkTerms(b.text, linkRules, linked).map((part, j) =>
                      typeof part === 'string' ? <Fragment key={j}>{comEmails(part)}</Fragment> : <Link key={j} href={part.href} data-testid="internal-link">{part.text}</Link>,
                    )}
                  </p>
                )}
                {i === lugarDosPares && <BonusDaMateria pares={pares} />}
              </Fragment>
            ))}
          </div>
          {!a.sponsored && <GuiasDaMateria slug={a.slug} titulo={a.title} resumo={a.summary ?? ''} />}
          <AdSlot slot="in-article" />
          <section className="pt-sources" aria-labelledby="fontes">
            <h2 id="fontes">Fontes e referências</h2>
            <ListaFontes fontes={a.sources} />
            <h3>Histórico de correções</h3>
            {a.corrections.length ? (
              <ul>
                {a.corrections.map((c) => (
                  <li key={c.at}>
                    <time dateTime={c.at}>{formatDate(c.at)}</time>: {c.text}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pt-meta">Nenhuma correção registrada. Veja a <Link href="/correcoes" style={{ textDecoration: 'underline' }}>política de correções</Link>.</p>
            )}
          </section>
          {loyalAberta && (
            <div className="pt-loyal-materia">
              <BlocoNewsletter
                titulo="The Loyal: inscreva-se antes da estreia"
                descricao="A newsletter do mercado de fidelidade ainda não começou a circular. Deixe seu e-mail e confirme quando a primeira edição sair."
                frequencia="Por e-mail"
                formulario={<TheLoyalForm compacto />}
              />
            </div>
          )}
          {links.relacionadas.length > 0 && (
            <Section title="Continue lendo" id="continue-lendo">
              <ArticleGrid items={links.relacionadas} cols={3} />
            </Section>
          )}
          {links.mais.length > 0 && (
            <Section title={links.mais.every((m) => m.editoriaSlug === a.editoriaSlug) ? 'Mais desta editoria' : 'Leia também'} id="mais-materias">
              <ListaMaterias itens={links.mais} />
            </Section>
          )}
          <MateriasVizinhas anterior={links.anterior} proxima={links.proxima} />
          {links.relacionadas.length + links.mais.length > 0 && (
            <p>
              <Link className="pt-more" href={`/editoria/${a.editoriaSlug}`}>Mais de {editoriaName(a.editoriaSlug)} →</Link>
            </p>
          )}
        </article>
        </WithSidebar>
    </>
  );
}
