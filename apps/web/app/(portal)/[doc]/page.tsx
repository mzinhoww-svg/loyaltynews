import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LinkEmail, comEmails } from '../_components/Email';
import { Arrow, PageHead } from '../_components/ui';
import { CONTATO_EMAIL } from '../_lib/contato';
import { PaginaLd } from '../_components/PaginaLd';
import { descricaoSeo } from '../_lib/corte-texto';
import type { TipoDePagina } from '../_lib/seo';
import { INFO_DOCS, INFO_SLUGS } from '../_lib/institutional';
import { PedidoTitularForm } from '../_titular/PedidoTitularForm';

type Props = { params: Promise<{ doc: string }> };

const TIPO: Readonly<Record<string, TipoDePagina>> = { sobre: 'AboutPage', contato: 'ContactPage' };


export function generateStaticParams() {
  return INFO_SLUGS.map((doc) => ({ doc }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { doc } = await params;
  const d = INFO_DOCS[doc];
  if (!d) return {};
  return { title: d.title, description: descricaoSeo(d.descricao ?? d.lead), alternates: { canonical: `/${d.slug}` } };
}

export default async function InfoPage({ params }: Props) {
  const { doc } = await params;
  const d = INFO_DOCS[doc];
  if (!d) notFound();
  return (
    <article className="pt-article">
      <PaginaLd tipo={TIPO[d.slug]} nome={d.title} descricao={d.lead} path={`/${d.slug}`} trilha={[{ label: d.title }]} />
      <PageHead title={d.title} lead={d.lead} crumbs={[{ label: d.title }]} />
      {d.draftNotice && (
        <p className="pt-panel" role="note" data-testid="draft-notice">
          <strong>Minuta.</strong> {d.draftNotice}
        </p>
      )}
      {d.sections.map((s) => (
        <section key={s.heading} id={s.id} className="pt-section" style={{ margin: '24px 0' }}>
          <h2>{s.heading}</h2>
          {s.paragraphs?.map((p) => <p key={p}>{comEmails(p)}</p>)}
          {s.items && (
            <ul>
              {s.items.map((i) => <li key={i}>{comEmails(i)}</li>)}
            </ul>
          )}
        </section>
      ))}
      {d.slug === 'contato' && (
        <p>
          <LinkEmail endereco={CONTATO_EMAIL} rotulo={`Escrever para ${CONTATO_EMAIL}`} className="ln-btn ln-btn--primary pt-tap" testId="contato-email" />{' '}
          <Link href="/midia-kit" className="pt-more">Mídia kit →</Link>
        </p>
      )}
      {d.slug === 'sobre' && (
        <p>
          <Link href="/politica-editorial" className="pt-more">Política editorial<Arrow /></Link>{' '}
          <Link href="/correcoes" className="pt-more">Correções<Arrow /></Link>
        </p>
      )}
      {d.slug === 'correcoes' && (
        <section id="pedido" className="pt-section" aria-labelledby="pedido-t" style={{ margin: '24px 0' }}>
          <h2 id="pedido-t">Pedir correção ou remoção de um dado</h2>
          <noscript>
            <p className="pt-panel" role="note" data-testid="pedido-noscript">
              Este formulário precisa de JavaScript ligado no navegador. Sem ele, o botão de envio fica desabilitado.
            </p>
          </noscript>
          <PedidoTitularForm />
        </section>
      )}
      {d.slug === 'publicidade' && (
        <p><Link href="/midia-kit" className="ln-btn ln-btn--primary">Ver mídia kit</Link></p>
      )}
    </article>
  );
}
