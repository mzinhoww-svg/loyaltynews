import Link from 'next/link';
import { LinkEmail, comEmails } from './Email';
import { Arrow, PageHead } from './ui';
import { CONTATO_EMAIL } from '../_lib/contato';
import type { InfoDoc } from '../_lib/institutional';
import { PedidoTitularForm } from '../_titular/PedidoTitularForm';

/** Corpo das páginas institucionais (rota [doc] e /politica-editorial, que lê a flag rotulagemIa em execução). */
export function InfoDocView({ d }: { d: InfoDoc }) {
  return (
    <article className="pt-article">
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
