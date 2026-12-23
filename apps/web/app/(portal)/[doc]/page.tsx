import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LinkEmail, comEmails } from '../_components/Email';
import { PageHead } from '../_components/ui';
import { CONTATO_EMAIL } from '../_lib/contato';
import { PaginaLd } from '../_components/PaginaLd';
import { descricaoSeo } from '../_lib/corte-texto';
import { ancorasDasPartes } from '../_lib/indice';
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
  // Índice das partes só quando ajuda a achar: cinco ou mais. Em /correcoes o formulário entra na conta.
  const ancoras = ancorasDasPartes(d.sections);
  const indice = [...d.sections.map((s, i) => ({ id: ancoras[i]!, titulo: s.heading })), ...(d.slug === 'correcoes' ? [{ id: 'pedido', titulo: 'Pedir correção ou remoção de um dado' }] : [])];
  const comIndice = indice.length >= 5;
  return (
    <article className={comIndice ? 'pt-article lt-doc lt-doc--indice' : 'pt-article lt-doc'}>
      <PaginaLd tipo={TIPO[d.slug]} nome={d.title} descricao={d.lead} path={`/${d.slug}`} trilha={[{ label: d.title }]} />
      <PageHead title={d.title} lead={d.lead} crumbs={[{ label: d.title }]} />
      {comIndice && (
        <nav className="lt-indice" aria-labelledby="indice-t">
          <h2 id="indice-t">Nesta página</h2>
          <ol>
            {indice.map((i) => <li key={i.id}><a href={`#${i.id}`}>{i.titulo}</a></li>)}
          </ol>
        </nav>
      )}
      <div className="lt-doc__corpo">
      {d.draftNotice && (
        <p className="lt-aviso" role="note" data-testid="draft-notice">
          <strong>Minuta.</strong> {d.draftNotice}
        </p>
      )}
      {d.sections.map((s, i) => (
        <section key={s.heading} id={ancoras[i]}>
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
        <p className="lt-doc__acoes">
          <LinkEmail endereco={CONTATO_EMAIL} rotulo={`Escrever para ${CONTATO_EMAIL}`} className="lnk-btn lnk-btn--acao" testId="contato-email" />
          <Link href="/midia-kit" className="lnk-btn lnk-btn--quieto">Mídia kit</Link>
        </p>
      )}
      {d.slug === 'sobre' && (
        <p className="lt-doc__acoes">
          <Link href="/politica-editorial" className="lnk-btn lnk-btn--quieto">Política editorial</Link>
          <Link href="/correcoes" className="lnk-btn lnk-btn--quieto">Correções</Link>
        </p>
      )}
      {d.slug === 'correcoes' && (
        <section id="pedido" aria-labelledby="pedido-t">
          <h2 id="pedido-t">Pedir correção ou remoção de um dado</h2>
          <noscript>
            <p className="lt-aviso" role="note" data-testid="pedido-noscript">
              Este formulário precisa de JavaScript ligado no navegador. Sem ele, o botão de envio fica desabilitado.
            </p>
          </noscript>
          <PedidoTitularForm />
        </section>
      )}
      {d.slug === 'publicidade' && (
        <p className="lt-doc__acoes"><Link href="/midia-kit" className="lnk-btn lnk-btn--acao">Ver mídia kit</Link></p>
      )}
      </div>
    </article>
  );
}
