import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { InfoDocView } from '../_components/InfoDocView';
import { INFO_DOCS, INFO_SLUGS } from '../_lib/institutional';

type Props = { params: Promise<{ doc: string }> };


/** /politica-editorial tem rota própria (dinâmica: a seção de IA depende da flag rotulagemIa, lida em execução). */
export function generateStaticParams() {
  return INFO_SLUGS.filter((doc) => doc !== 'politica-editorial').map((doc) => ({ doc }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { doc } = await params;
  const d = INFO_DOCS[doc];
  if (!d) return {};
  return { title: d.title, description: d.lead, alternates: { canonical: `/${d.slug}` } };
}

export default async function InfoPage({ params }: Props) {
  const { doc } = await params;
  const d = INFO_DOCS[doc];
  if (!d) notFound();
  return <InfoDocView d={d} />;
}
