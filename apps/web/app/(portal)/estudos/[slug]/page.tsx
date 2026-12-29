import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { atualizadoDe, lerEstudo } from '@/conteudo';
import { DADOS, tabelaDe } from '@/conteudo/dados';
import { PaginaConteudo } from '../../_components/conteudo/PaginaConteudo';
import { metadadosDoConteudo } from '../../_lib/conteudo';
import { datasetLd } from '../../_lib/seo';
import { SITE_URL } from '../../_lib/site';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string }> };

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => metadadosDoConteudo('estudos', lerEstudo((await params).slug));

export default async function EstudoPage({ params }: Props) {
  const c = lerEstudo((await params).slug);
  if (!c) notFound();
  const planilha = `/estudos/${c.slug}/planilha`;
  const ld = {
    ...datasetLd({ nome: c.titulo, descricao: c.descricao, path: `/estudos/${c.slug}`, de: (c.periodo ?? DADOS).de, ate: (c.periodo ?? DADOS).ate, medidas: c.tabelas.map((id) => tabelaDe(id)?.titulo).filter((x): x is string => Boolean(x)), fontes: c.fontes.map((f) => f.url) }),
    dateModified: atualizadoDe(c),
    distribution: [{ '@type': 'DataDownload', encodingFormat: 'text/csv', contentUrl: `${SITE_URL}${planilha}` }],
  };
  return (
    <PaginaConteudo secao="estudos" c={c} extrasLd={[ld]}
      abertura={<p className="ct-numero"><strong>{c.destaque.numero}</strong><span>{c.destaque.texto}</span></p>}
      fecho={(
        <section className="ct-citar" aria-labelledby="ct-citar-t">
          <h2 id="ct-citar-t">Use estes dados</h2>
          <p>As tabelas podem ser usadas em reportagens, aulas e apresentações, com o crédito e o link: Loyalty News, “{c.titulo}”, {SITE_URL.replace(/^https?:\/\/(www\.)?/, '')}/estudos/{c.slug}.</p>
          <a className="lnk-btn" href={planilha} download rel="nofollow">Baixar a planilha</a>
        </section>
      )} />
  );
}
