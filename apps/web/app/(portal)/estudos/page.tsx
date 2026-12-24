import { Indicador, LinhaDeIndicadores } from '@ln/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ESTUDOS, estudosNoAr, proximos } from '@/conteudo';
import { DADOS } from '@/conteudo/dados';
import { Calendario, IndicadorProximo, LinhasConteudo } from '../_components/conteudo/ListaConteudo';
import { PaginaLd } from '../_components/PaginaLd';
import { Abertura, TopoSecao } from '../_components/secao/Secao';
import { ogImagensDaPagina } from '../_lib/seo-source';
import { tituloSeo } from '../_lib/seo-textos';

export const dynamic = 'force-dynamic';
const LEAD = 'O que o histórico de campanhas mostra sobre bônus, preços e prazos, com planilha para baixar em cada estudo.';

export async function generateMetadata(): Promise<Metadata> {
  const descricao = 'Estudos com dados próprios sobre bônus de transferência, preço dos pontos, clubes e Black Friday, com tabelas para baixar e método aberto.';
  return { title: tituloSeo('Estudos sobre pontos, milhas e bônus de transferência'), description: descricao, alternates: { canonical: '/estudos' }, openGraph: { title: 'Estudos sobre pontos, milhas e bônus de transferência', description: descricao, url: '/estudos', images: await ogImagensDaPagina() } };
}

export default function EstudosPage() {
  const itens = estudosNoAr();
  const emBreve = proximos(ESTUDOS);
  return (
    <>
      <PaginaLd tipo="CollectionPage" nome="Estudos" path="/estudos" descricao={LEAD} trilha={[{ label: 'Estudos' }]} itens={itens.map((e) => ({ nome: e.titulo, path: `/estudos/${e.slug}` }))} />
      <div className="lnk-tela ct-tela">
        <TopoSecao titulo="Estudos" lead={LEAD} trilha={[{ label: 'Estudos' }]} />
        <Abertura resposta={{ rotulo: 'Campanhas analisadas', numero: DADOS.campanhas.toLocaleString('pt-BR'), titulo: 'De janeiro de 2022 a dezembro de 2026', apoio: 'Bônus, compra de pontos, clubes e resgates.' }}>
          <LinhaDeIndicadores rotulo="Números dos estudos">
            <Indicador rotulo="Estudos no ar" valor={String(itens.length)} />
            <Indicador rotulo="Tabelas abertas" valor={String(new Set(itens.flatMap((e) => e.tabelas)).size)} />
            <IndicadorProximo rotulo="Próximo estudo" itens={emBreve} />
          </LinhaDeIndicadores>
        </Abertura>
        <div className="ct-grupos ct-grupos--aberta">
          <LinhasConteudo secao="estudos" itens={itens} nivel={2} />
          <Calendario itens={emBreve} />
          <section className="ct-metodo" aria-labelledby="ct-metodo-t">
            <h2 id="ct-metodo-t">Como os números são feitos</h2>
            <p>Cada campanha é lida em arquivos públicos, revisada e contada uma vez. Os percentuais são os máximos anunciados, que muitas vezes valem só para assinantes de clube. Todas as tabelas podem ser baixadas e citadas com o link da página. Leia a <Link href="/indicadores/metodologia">metodologia completa</Link>.</p>
          </section>
        </div>
      </div>
    </>
  );
}
