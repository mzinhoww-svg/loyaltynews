import type { Metadata } from 'next';
import Link from 'next/link';
import { ESTUDOS, estudosNoAr, proximos } from '@/conteudo';
import { DADOS } from '@/conteudo/dados';
import { Calendario, LinhasConteudo } from '../_components/conteudo/ListaConteudo';
import { PaginaLd } from '../_components/PaginaLd';
import { TopoSecao } from '../_components/secao/Secao';
import { ogImagensDaPagina } from '../_lib/seo-source';
import { tituloSeo } from '../_lib/seo-textos';

export const dynamic = 'force-dynamic';
const LEAD = `O que ${DADOS.campanhas.toLocaleString('pt-BR')} campanhas de pontos e milhas, de janeiro de 2022 a dezembro de 2026, mostram sobre bônus, preços e prazos.`;

export async function generateMetadata(): Promise<Metadata> {
  const descricao = 'Estudos com dados próprios sobre bônus de transferência, preço dos pontos, clubes e Black Friday, com tabelas para baixar e método aberto.';
  return { title: tituloSeo('Estudos sobre pontos, milhas e bônus de transferência'), description: descricao, alternates: { canonical: '/estudos' }, openGraph: { title: 'Estudos sobre pontos, milhas e bônus de transferência', description: descricao, url: '/estudos', images: await ogImagensDaPagina() } };
}

export default function EstudosPage() {
  const itens = estudosNoAr();
  return (
    <>
      <PaginaLd tipo="CollectionPage" nome="Estudos" path="/estudos" descricao={LEAD} trilha={[{ label: 'Estudos' }]} itens={itens.map((e) => ({ nome: e.titulo, path: `/estudos/${e.slug}` }))} />
      <div className="lnk-tela ct-tela">
        <TopoSecao titulo="Estudos" lead={LEAD} trilha={[{ label: 'Estudos' }]} />
        <div className="ct-grupos">
          <LinhasConteudo secao="estudos" itens={itens} nivel={2} />
          <Calendario itens={proximos(ESTUDOS)} />
          <section className="ct-metodo" aria-labelledby="ct-metodo-t">
            <h2 id="ct-metodo-t">Como os números são feitos</h2>
            <p>Cada campanha é lida em arquivos públicos, revisada e contada uma vez. Os percentuais são os máximos anunciados, que muitas vezes valem só para assinantes de clube. Todas as tabelas podem ser baixadas e citadas com o link da página. Leia a <Link href="/indicadores/metodologia">metodologia completa</Link>.</p>
          </section>
        </div>
      </div>
    </>
  );
}
