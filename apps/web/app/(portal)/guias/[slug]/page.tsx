import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { lerGuia } from '@/conteudo';
import { PaginaConteudo } from '../../_components/conteudo/PaginaConteudo';
import { metadadosDoConteudo } from '../../_lib/conteudo';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string }> };

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => metadadosDoConteudo('guias', lerGuia((await params).slug));

export default async function GuiaPage({ params }: Props) {
  const c = lerGuia((await params).slug);
  if (!c) notFound();
  return <PaginaConteudo secao="guias" c={c} />;
}
