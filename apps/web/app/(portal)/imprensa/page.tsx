import { Indicador, LinhaDeIndicadores } from '@ln/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { estudosNoAr } from '@/conteudo';
import { DADOS } from '@/conteudo/dados';
import { LinhasConteudo } from '../_components/conteudo/ListaConteudo';
import { LinkEmail } from '../_components/Email';
import { PaginaLd } from '../_components/PaginaLd';
import { Abertura, TopoSecao } from '../_components/secao/Secao';
import { CONTATO_EMAIL, EMPRESA } from '../_lib/contato';
import { INFO_DOCS } from '../_lib/institutional';
import { ogImagensDaPagina } from '../_lib/seo-source';

export const dynamic = 'force-dynamic';
const LEAD = 'Números sobre pontos, milhas e programas de fidelidade para usar em reportagens, com fonte, planilha e logotipo.';

/** Os estudos com o número mais fácil de usar numa pauta, na ordem da página. Só entra o que já está no ar. */
const PARA_PAUTA = ['caixa-aniversario-bonus-transferencia', 'indice-bonus-transferencia-2026', 'clubes-de-pontos-campanhas-adesao', 'quanto-dura-campanha-transferencia', 'concorrencia-smiles-azul-latam-pass'];

const LOGOS = [
  { arquivo: 'logo-sobre-claro.svg', rotulo: 'Logotipo para fundo claro' },
  { arquivo: 'logo-sobre-escuro.svg', rotulo: 'Logotipo para fundo escuro' },
  { arquivo: 'logo-monocromatico.svg', rotulo: 'Logotipo em uma cor' },
  { arquivo: 'icon-512.png', rotulo: 'Símbolo quadrado, 512 px' },
] as const;

export async function generateMetadata(): Promise<Metadata> {
  const descricao = 'Dados de bônus de transferência, clubes e campanhas de pontos desde 2022 para jornalistas, com planilhas, regra de citação, logotipo e contato.';
  return { title: 'Imprensa', description: descricao, alternates: { canonical: '/imprensa' }, openGraph: { title: 'Imprensa', description: descricao, url: '/imprensa', images: await ogImagensDaPagina() } };
}

export default function ImprensaPage() {
  const noAr = estudosNoAr();
  const itens = PARA_PAUTA.flatMap((slug) => noAr.filter((e) => e.slug === slug));
  return (
    <>
      <PaginaLd nome="Imprensa" path="/imprensa" descricao={LEAD} trilha={[{ label: 'Imprensa' }]} />
      <div className="lnk-tela ct-tela">
        <TopoSecao titulo="Imprensa" lead={LEAD} trilha={[{ label: 'Imprensa' }]} />
        <Abertura resposta={{ rotulo: 'Campanhas analisadas', numero: DADOS.campanhas.toLocaleString('pt-BR'), titulo: 'De janeiro de 2022 a dezembro de 2026', apoio: 'Bônus, compra de pontos, clubes e resgates.' }}>
          <LinhaDeIndicadores rotulo="Números dos estudos">
            <Indicador rotulo="Estudos no ar" valor={String(noAr.length)} />
            <Indicador rotulo="Tabelas abertas" valor={String(new Set(noAr.flatMap((e) => e.tabelas)).size)} />
          </LinhaDeIndicadores>
        </Abertura>
        <div className="ct-grupos ct-grupos--aberta">
          {itens.length ? (
            <section aria-labelledby="imp-numeros">
              <h2 id="imp-numeros">Números para citar</h2>
              <LinhasConteudo secao="estudos" itens={itens} />
              <p className="ct-imprensa__mais"><Link href="/estudos">Ver todos os estudos</Link></p>
            </section>
          ) : null}
          <section className="ct-metodo" aria-labelledby="imp-citar">
            <h2 id="imp-citar">Como citar</h2>
            <p>O uso das tabelas é livre em reportagens, aulas e apresentações, com crédito ao Loyalty News e link para a página do estudo. O link leva o leitor à tabela completa, às fontes e à planilha.</p>
            <p>Os percentuais são os máximos anunciados em cada campanha e muitas vezes valem só para assinantes de clube. A <Link href="/indicadores/metodologia">metodologia</Link> explica como cada campanha é contada.</p>
          </section>
          <section className="ct-metodo" aria-labelledby="imp-contato">
            <h2 id="imp-contato">Contato para imprensa</h2>
            <p>Para pedir um recorte por programa, banco ou período, escreva para <LinkEmail endereco={CONTATO_EMAIL} testId="imprensa-email" /> com “Imprensa” no assunto e o prazo da pauta.</p>
          </section>
          <section className="ct-metodo" aria-labelledby="imp-sobre">
            <h2 id="imp-sobre">Sobre o Loyalty News</h2>
            <p>{INFO_DOCS['sobre']!.lead} O portal é publicado pela {EMPRESA.razaoSocial}, CNPJ {EMPRESA.cnpj}. Leia mais em <Link href="/sobre">Quem somos</Link> e na <Link href="/politica-editorial">Política editorial</Link>.</p>
          </section>
          <section className="ct-metodo" aria-labelledby="imp-logo">
            <h2 id="imp-logo">Logotipo</h2>
            <p>Use o arquivo original, sem mudar cores nem proporção.</p>
            <ul className="ct-imprensa__logos">
              {LOGOS.map((l) => <li key={l.arquivo}><a className="lnk-btn lnk-btn--quieto" href={`/brand/${l.arquivo}`} download>{l.rotulo}</a></li>)}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
