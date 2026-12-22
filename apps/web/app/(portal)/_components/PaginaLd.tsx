import { jsonLdString } from '../_lib/jsonld';
import { colecaoLd, paginaLd, trilhaLd, type DadosDaPagina, type ItemDeLista, type Migalha } from '../_lib/seo';

/** Um bloco JSON-LD por objeto, sempre por `jsonLdString`. */
export const DadosEstruturados = ({ ld }: { ld: readonly object[] }) => (
  <>
    {ld.map((o, i) => (
      <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(o) }} />
    ))}
  </>
);

/** Página e trilha (schema.org). `trilha` é a mesma do PageHead; sem trilha visível, não se passa. */
export function PaginaLd({ trilha, itens, ...pagina }: DadosDaPagina & { trilha?: readonly Migalha[]; itens?: readonly ItemDeLista[] }) {
  const principal = pagina.tipo === 'CollectionPage' ? colecaoLd({ ...pagina, itens }) : paginaLd(pagina);
  return <DadosEstruturados ld={trilha ? [principal, trilhaLd(trilha)] : [principal]} />;
}
