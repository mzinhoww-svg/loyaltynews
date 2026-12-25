import { GuiasDoPrograma } from '../../_components/conteudo/Chamadas';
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
import { materiasDoPrograma, materiasPorSlug } from '../../_lib/acervo';
import { descricaoSeo, primeiroQueCabe } from '../../_lib/corte-texto';
import { transferenciasDoPrograma } from '../../_lib/transferencias-programa';
import { outrosProgramas } from '../../_lib/outros-programas';
import { lerDetalhePrograma, lerListaProgramas, programasDeExemplo } from '../../_lib/programas';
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
    title: tituloSeo(primeiroQueCabe([`${n}: regras, clube, parceiros e mudanças`, `${n}: regras, clube e parceiros`, `${n}: regras e parceiros`, n])),
    description: descricaoSeo(`Tudo sobre o ${n}: clube, acúmulo, resgate, parceiros de transferência e o histórico de mudanças, com as fontes citadas.`),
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
  const lerNoticias = async () => {
    const slugs = d.noticias.slice(0, 12);
    const itens = (await materiasPorSlug(slugs)) ?? (await src.getCards(slugs)) ?? [];
    return itens.map((m) => ({ titulo: m.title, href: `/noticia/${m.slug}`, data: m.publishedAt })).sort((x, y) => y.data.localeCompare(x.data));
  };
  const [confirmadas, citam, lista, resumo, mercado] = await Promise.all([
    lerNoticias(),
    materiasDoPrograma(p.slug),
    lerListaProgramas(),
    lerCampanhasDoPrograma({ slug: p.slug, motorId: d.motorId ?? null }),
    !exemplo && campanhasPublicasAtivas() ? lerCampanhas() : null,
  ]);
  // primeiro as confirmadas pela redação; as que só citam o programa completam até 6
  const noticias = [...confirmadas, ...citam.map((m) => ({ titulo: m.title, href: `/noticia/${m.slug}`, data: m.publishedAt })).filter((m) => !confirmadas.some((x) => x.href === m.href)).slice(0, Math.max(0, 6 - confirmadas.length))];
  const outros = outrosProgramas(p, lista?.programas ?? [], new Set(p.parceiros.flatMap((x) => (x.slug ? [x.slug] : []))));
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
      <PaginaPrograma p={p} mudancas={d.mudancas} noticias={noticias} exemplo={exemplo} campanhas={campanhas} transferencias={transferenciasDoPrograma(idMotor, p.nome, pares)} outros={outros} conta={contaLigada()} />
      {exemplo ? null : <GuiasDoPrograma slug={p.slug} nome={p.nome} />}
    </div>
  );
}
