import { logoDoCadastro } from '../../indicadores/_proposta/logos';
import { EventosLn } from '../_components/EventosLn';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { Breadcrumb } from '@ln/ui';
import { jsonLdString } from '../../_lib/jsonld';
import { breadcrumbLd } from '../../_lib/seo';
import { compartilhar, ogDoPrograma } from '../../_lib/og-dados';
import { SITE_URL } from '../../_lib/site';
import { getSource } from '../../_lib/source';
import { tituloSeo } from '../../_lib/seo-textos';
import { lerDetalhePrograma, programasDeExemplo } from '../../_lib/programas';
import { PaginaPrograma } from '../_components/PaginaPrograma';
import { lerCampanhasDoPrograma } from '../../_lib/campanhas-ln';
import { contaLigada } from '../../_lib/conta-ln';
import { campanhasPublicasAtivas } from '@/lib/campanhas-publicas';
import { lerCampanhas } from '../../_lib/campanhas';
import { hrefCampanhas } from '@/lib/ln/campanhas';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const d = await lerDetalhePrograma((await params).slug);
  if (!d) return { title: 'Página não encontrada' };
  const n = d.programa.nome;
  return {
    title: tituloSeo(`${n}: regras, clube, parceiros e mudanças`),
    description: `Tudo sobre o ${n}: clube, acúmulo, resgate, parceiros de transferência e o histórico de mudanças, com as fontes citadas.`,
    alternates: { canonical: `/programas/${d.programa.slug}` },
    ...compartilhar('programa', d.programa.slug, `/programas/${d.programa.slug}`, ogDoPrograma(d.programa, programasDeExemplo())),
  };
}

export default async function ProgramaPage({ params }: Props) {
  const d = await lerDetalhePrograma((await params).slug);
  if (!d) notFound();
  const p = d.programa;
  const src = getSource();
  const exemplo = programasDeExemplo();
  const lerNoticias = async () => (await Promise.all(d.noticias.slice(0, 12).map(async (slug) => {
    const r = await src.getArticle(slug).catch(() => null);
    return r && 'article' in r && r.article ? { titulo: r.article.title, href: `/noticia/${r.article.slug}`, data: r.article.publishedAt } : null;
  }))).filter((x): x is { titulo: string; href: string; data: string } => x !== null).sort((a, b) => b.data.localeCompare(a.data));
  const [noticias, resumo, mercado] = await Promise.all([
    lerNoticias(),
    lerCampanhasDoPrograma({ slug: p.slug, motorId: d.motorId ?? null }),
    !exemplo && campanhasPublicasAtivas() ? lerCampanhas() : null,
  ]);
  const idMotor = d.motorId ?? resumo?.ativas.flatMap((c) => [c.origem, c.destino]).find((x) => x?.slug === p.slug)?.id ?? null;
  // atalho para os bônus de transferência do programa, só quando a página existe (programa aparece em algum par público)
  const pares = idMotor ? mercado?.pares ?? [] : [];
  const transferencias = pares.some((x) => x.origem?.id === idMotor || x.destino?.id === idMotor) ? `/indicadores/programas/${idMotor}` : null;
  const campanhas = resumo ? { ...resumo, calendario: hrefCampanhas({ programa: idMotor }), transferencias } : null;
  const ld = [
    breadcrumbLd([{ nome: 'Início', path: '/' }, { nome: 'Programas', path: '/programas' }, { nome: p.nome }]),
    {
      '@context': 'https://schema.org', '@type': 'WebPage', name: `${p.nome}: regras, clube, parceiros e mudanças`, url: `${SITE_URL}/programas/${p.slug}`, dateModified: p.verificadoEm,
      about: { '@type': 'Organization', name: p.empresa ?? p.nome, ...(p.site ? { url: p.site } : {}), ...(logoDoCadastro(p) ? { logo: `${SITE_URL}${logoDoCadastro(p)}` } : {}) },
    },
  ];
  return (
    <div data-estilo="ln">
      {exemplo ? null : <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(ld) }} />}
      <Breadcrumb linkAs={Link} items={[{ label: 'Início', href: '/' }, { label: 'Programas', href: '/programas' }, { label: p.nome }]} />
      <EventosLn evento="programa_aberto" props={{ program_slug: p.slug }} comOrigem />
      <PaginaPrograma p={p} mudancas={d.mudancas} noticias={noticias} exemplo={exemplo} campanhas={campanhas} conta={contaLigada()} />
    </div>
  );
}
