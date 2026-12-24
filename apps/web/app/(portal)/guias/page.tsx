import { Indicador, LinhaDeIndicadores } from '@ln/ui';
import type { Metadata } from 'next';
import { GUIAS, guiasNoAr, minutosDe, proximos } from '@/conteudo';
import { CATEGORIAS_GUIA } from '@/conteudo/tipos';
import { ancora } from '@/conteudo/corpo';
import { Calendario, IndicadorProximo, LinhasConteudo } from '../_components/conteudo/ListaConteudo';
import { PaginaLd } from '../_components/PaginaLd';
import { Abertura, TopoSecao } from '../_components/secao/Secao';
import { ogImagensDaPagina } from '../_lib/seo-source';
import { tituloSeo } from '../_lib/seo-textos';

export const dynamic = 'force-dynamic';
const LEAD = 'Como juntar, transferir, comprar e usar pontos e milhas, com a conta feita e a fonte de cada regra.';

export async function generateMetadata(): Promise<Metadata> {
  const descricao = 'Guias de pontos e milhas: transferência bonificada, valor do milheiro, clubes, validade, imposto de renda e direitos, com exemplos e fontes.';
  return { title: tituloSeo('Guias de pontos, milhas e programas de fidelidade'), description: descricao, alternates: { canonical: '/guias' }, openGraph: { title: 'Guias de pontos, milhas e programas de fidelidade', description: descricao, url: '/guias', images: await ogImagensDaPagina() } };
}

export default function GuiasPage() {
  const guias = guiasNoAr();
  const grupos = CATEGORIAS_GUIA.map((nome) => ({ nome, itens: guias.filter((g) => g.categoria === nome) })).filter((g) => g.itens.length);
  const emBreve = proximos(GUIAS);
  const minutos = guias.map(minutosDe);
  return (
    <>
      <PaginaLd tipo="CollectionPage" nome="Guias" path="/guias" descricao={LEAD} trilha={[{ label: 'Guias' }]} itens={grupos.flatMap((g) => g.itens).map((g) => ({ nome: g.titulo, path: `/guias/${g.slug}` }))} />
      <div className="lnk-tela ct-tela">
        <TopoSecao titulo="Guias" lead={LEAD} trilha={[{ label: 'Guias' }]} />
        <Abertura resposta={guias.length ? { rotulo: 'Guias no ar', numero: String(guias.length), titulo: 'Do primeiro ponto ao imposto de renda', apoio: 'A conta feita e a regra conferida na fonte.' } : null}>
          <LinhaDeIndicadores rotulo="Números dos guias">
            <Indicador rotulo="Assuntos" valor={String(grupos.length)} />
            {minutos.length ? <Indicador rotulo="Leitura média" valor={`${Math.round(minutos.reduce((a, b) => a + b, 0) / minutos.length)} min`} /> : null}
            <IndicadorProximo rotulo="Próximo guia" itens={emBreve} />
          </LinhaDeIndicadores>
        </Abertura>
        <nav className="ct-abas" aria-label="Assuntos dos guias"><ul>{grupos.map((g) => <li key={g.nome}><a href={`#${ancora(g.nome)}`}>{g.nome} <span>{g.itens.length}</span></a></li>)}</ul></nav>
        <div className="ct-grupos">
          {grupos.map((g) => <section key={g.nome} id={ancora(g.nome)} aria-labelledby={`${ancora(g.nome)}-t`}><h2 id={`${ancora(g.nome)}-t`}>{g.nome}</h2><LinhasConteudo secao="guias" itens={g.itens} /></section>)}
          <Calendario itens={emBreve} />
        </div>
      </div>
    </>
  );
}
